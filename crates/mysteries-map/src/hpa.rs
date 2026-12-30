//! Hierarchical Pathfinding A* (HPA*) with 16 × 16 wrap-aware clusters and portals
//! (T-117, architecture §9 "Search", §14 Performance targets).
//!
//! Each plane is partitioned into `CLUSTER_SIZE × CLUSTER_SIZE` (16 × 16) clusters. A cluster's
//! abstract nodes are its passable perimeter tiles that touch a passable tile in another cluster,
//! plus any valid portal endpoints lying in the cluster. Intra-cluster edges record exact
//! shortest paths through the cluster's interior (computed in O(1) for uniform clusters without
//! storing edges, and via a 256-tile stack-allocated Dijkstra for mixed clusters). Because every
//! path crossing between clusters must pass through these boundary/portal nodes, the abstract
//! shortest-path cost is mathematically identical to full A* on every map, terrain weighting,
//! wrap setting and portal graph.
//!
//! `no_std` + `alloc`, integer-only, zero `BTreeMap`/`BTreeSet`/`sort_unstable` overhead so the
//! WASM `view` module stays compact; deterministic tie-breaking by flat tile index.

use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use crate::map::MapState;
use crate::path::{
    find_path_astar, guide, lower_bound, min_step_cost, neighbours_of, plane_metas, tie_break_dist,
    valid_links, CostLayer, PlaneMeta, PortalLink, IMPASSABLE,
};
use crate::plane::TileRef;

/// Cluster side length in tiles (architecture §9: 16 × 16 clusters).
pub const CLUSTER_SIZE: u16 = 16;

/// Maps with strictly more tiles than this use HPA* automatically in `find_path` /
/// `find_path_with_portals`. Core `2 × 60 × 40 = 4,800` stays on direct A*, leaving every
/// core path and golden hash unchanged.
pub const HPA_TILE_THRESHOLD: u32 = 8_192;

const MAX_CLUSTER_TILES: usize = (CLUSTER_SIZE as usize) * (CLUSTER_SIZE as usize);
const NO_PARENT_U16: u16 = u16::MAX;
const NO_NODE: u32 = u32::MAX;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct PlaneClusters {
    meta: PlaneMeta,
    cx_count: u16,
    cy_count: u16,
    cluster_offset: u32,
}

impl PlaneClusters {
    fn cluster_of(&self, x: u16, y: u16) -> u32 {
        let cx = u32::from(x / CLUSTER_SIZE);
        let cy = u32::from(y / CLUSTER_SIZE);
        self.cluster_offset + cy * u32::from(self.cx_count) + cx
    }

    fn cluster_bounds(&self, local_cid: u32) -> (u16, u16, u16, u16) {
        let cx_count = u32::from(self.cx_count);
        let cx = (local_cid % cx_count) as u16;
        let cy = (local_cid / cx_count) as u16;
        let x0 = cx * CLUSTER_SIZE;
        let y0 = cy * CLUSTER_SIZE;
        let w = (self.meta.width - x0).min(CLUSTER_SIZE);
        let h = (self.meta.height - y0).min(CLUSTER_SIZE);
        (x0, y0, w, h)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct ClusterNode {
    local: u8,
    lx: u8,
    ly: u8,
    global_idx: u32,
    tile: TileRef,
    node_id: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
struct ClusterData {
    plane: u8,
    x0: u16,
    y0: u16,
    w: u16,
    h: u16,
    nodes: Vec<ClusterNode>,
    intra_built: bool,
    uniform_cost: Option<u8>,
    intra_offsets: Vec<u32>,
    intra_edges: Vec<(u32, u32)>,
}

/// Precomputed 16 × 16 cluster HPA* index for one `(MapState, CostLayer, &[PortalLink])`.
///
/// Build once and reuse across many queries; call [`refresh_tiles`](Self::refresh_tiles) when
/// tile costs change to rebuild only the affected clusters.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HpaGraph {
    planes: Vec<PlaneClusters>,
    clusters: Vec<ClusterData>,
    tile_to_node: Vec<u32>,
    node_cluster: Vec<u32>,
    node_local_pos: Vec<u16>,
    node_global: Vec<u32>,
    node_tile: Vec<TileRef>,
    inter_offsets: Vec<u32>,
    inter_edges: Vec<(u32, u32)>,
    links: Vec<PortalLink>,
    min_step: u32,
    portal_cost: u32,
}

impl HpaGraph {
    /// Build an HPA* index with no portals.
    pub fn for_map(map: &MapState, layer: &CostLayer) -> Self {
        Self::build(map, layer, &[])
    }

    /// Build an HPA* index for `map`, `layer` and `portals`.
    pub fn build(map: &MapState, layer: &CostLayer, portals: &[PortalLink]) -> Self {
        let (planes, total_clusters) = build_plane_clusters(map);
        let links = valid_links(map, layer, portals);
        let portal_tiles = collect_portal_tiles(map, &links);
        let min_step = min_step_cost(layer);
        let portal_cost = u32::from(layer.portal_cost());

        let mut clusters = Vec::with_capacity(total_clusters);
        for (p_idx, pc) in planes.iter().enumerate() {
            let plane_clusters = u32::from(pc.cx_count) * u32::from(pc.cy_count);
            for local_cid in 0..plane_clusters {
                let cid = pc.cluster_offset + local_cid;
                clusters.push(build_cluster_nodes(
                    &planes,
                    p_idx as u8,
                    cid,
                    local_cid,
                    layer,
                    &portal_tiles,
                ));
            }
        }

        let mut graph = Self {
            planes,
            clusters,
            tile_to_node: Vec::new(),
            node_cluster: Vec::new(),
            node_local_pos: Vec::new(),
            node_global: Vec::new(),
            node_tile: Vec::new(),
            inter_offsets: Vec::new(),
            inter_edges: Vec::new(),
            links,
            min_step,
            portal_cost,
        };
        graph.assign_node_ids(map.total_tiles() as usize);
        for cid in 0..graph.clusters.len() {
            build_cluster_intra_edges(
                &graph.planes,
                &mut graph.clusters[cid],
                layer,
                &portal_tiles,
            );
        }
        graph.rebuild_inter_edges(map, layer);
        graph
    }

    /// Number of 16 × 16 clusters across all planes.
    pub fn cluster_count(&self) -> usize {
        self.clusters.len()
    }

    /// Number of abstract boundary/portal nodes in the graph.
    pub fn node_count(&self) -> usize {
        self.node_global.len()
    }

    /// Incrementally refresh the clusters affected by `touched` tile indices (and their adjacent
    /// border clusters). Keeps every untouched cluster's precomputed intra-cluster edges intact.
    pub fn refresh_tiles(
        &mut self,
        map: &MapState,
        layer: &CostLayer,
        portals: &[PortalLink],
        touched: &[u32],
    ) {
        let links = valid_links(map, layer, portals);
        let portal_cost = u32::from(layer.portal_cost());
        // Portal-set changes (a tower built or cleared, e.g.) never dirty tiles, so compare the
        // valid links and portal cost directly ().
        let portals_changed = links != self.links || portal_cost != self.portal_cost;
        if touched.is_empty() && !portals_changed {
            return;
        }
        self.links = links;
        self.min_step = min_step_cost(layer);
        self.portal_cost = portal_cost;
        let portal_tiles = collect_portal_tiles(map, &self.links);

        let mut is_dirty = vec![false; self.clusters.len()];
        for &idx in touched {
            let Some(tile) = tile_from_planes(&self.planes, idx) else {
                continue;
            };
            let pc = self.planes[usize::from(tile.plane)];
            is_dirty[pc.cluster_of(tile.x, tile.y) as usize] = true;
            let (nb, nlen) = neighbours_of(&pc.meta, tile.x, tile.y);
            for &(nx, ny, _) in &nb[..nlen] {
                is_dirty[pc.cluster_of(nx, ny) as usize] = true;
            }
        }
        if portals_changed {
            // Rebuild the clusters holding portal endpoints so added/removed portal tiles become
            // (or stop being) abstract nodes and `rebuild_inter_edges` regenerates the edges.
            for link in &self.links {
                for end in [link.from, link.to] {
                    let Ok(idx) = map.index(end) else {
                        continue;
                    };
                    let Some(tile) = tile_from_planes(&self.planes, idx) else {
                        continue;
                    };
                    let pc = self.planes[usize::from(tile.plane)];
                    is_dirty[pc.cluster_of(tile.x, tile.y) as usize] = true;
                }
            }
        }

        let old_node_global = self.node_global.clone();
        for (cid, &dirty) in is_dirty.iter().enumerate() {
            if !dirty {
                continue;
            }
            let plane = self.clusters[cid].plane;
            let pc = self.planes[usize::from(plane)];
            let local_cid = cid as u32 - pc.cluster_offset;
            self.clusters[cid] = build_cluster_nodes(
                &self.planes,
                plane,
                cid as u32,
                local_cid,
                layer,
                &portal_tiles,
            );
        }
        self.assign_node_ids(map.total_tiles() as usize);

        for (cid, &dirty) in is_dirty.iter().enumerate() {
            if dirty {
                build_cluster_intra_edges(
                    &self.planes,
                    &mut self.clusters[cid],
                    layer,
                    &portal_tiles,
                );
            } else if self.clusters[cid].uniform_cost.is_none() {
                for (target, _cost) in &mut self.clusters[cid].intra_edges {
                    let gidx = old_node_global[*target as usize];
                    *target = self.tile_to_node[gidx as usize];
                }
            }
        }
        self.rebuild_inter_edges(map, layer);
    }

    fn assign_node_ids(&mut self, total_tiles: usize) {
        self.tile_to_node.clear();
        self.tile_to_node.resize(total_tiles, NO_NODE);
        self.node_cluster.clear();
        self.node_local_pos.clear();
        self.node_global.clear();
        self.node_tile.clear();

        for (cid, cluster) in self.clusters.iter_mut().enumerate() {
            for (pos, node) in cluster.nodes.iter_mut().enumerate() {
                let nid = self.node_global.len() as u32;
                node.node_id = nid;
                self.tile_to_node[node.global_idx as usize] = nid;
                self.node_cluster.push(cid as u32);
                self.node_local_pos.push(pos as u16);
                self.node_global.push(node.global_idx);
                self.node_tile.push(node.tile);
            }
        }
    }

    fn rebuild_inter_edges(&mut self, map: &MapState, layer: &CostLayer) {
        let n = self.node_global.len();
        self.inter_offsets.clear();
        self.inter_offsets.reserve(n + 1);
        self.inter_edges.clear();

        let portal_pairs = collect_portal_pairs(map, &self.links);

        for nid in 0..n {
            self.inter_offsets.push(self.inter_edges.len() as u32);
            let gidx = self.node_global[nid];
            let cid = self.node_cluster[nid];
            let tile = self.node_tile[nid];
            let pc = self.planes[usize::from(tile.plane)];

            if layer.cost_at(gidx) != IMPASSABLE {
                let (nb, nlen) = neighbours_of(&pc.meta, tile.x, tile.y);
                for &(nx, ny, nidx) in &nb[..nlen] {
                    if pc.cluster_of(nx, ny) != cid {
                        let step = layer.cost_at(nidx);
                        if step != IMPASSABLE {
                            let target_nid = self.tile_to_node[nidx as usize];
                            if target_nid != NO_NODE {
                                self.inter_edges.push((target_nid, u32::from(step)));
                            }
                        }
                    }
                }
            }

            for &(fi, ti) in &portal_pairs {
                if fi == gidx {
                    let target_nid = self.tile_to_node[ti as usize];
                    if target_nid != NO_NODE {
                        self.inter_edges.push((target_nid, self.portal_cost));
                    }
                }
            }
        }
        self.inter_offsets.push(self.inter_edges.len() as u32);
    }

    fn cluster_of_tile(&self, tile: TileRef) -> Option<u32> {
        let pc = self.planes.get(usize::from(tile.plane))?;
        if tile.x >= pc.meta.width || tile.y >= pc.meta.height {
            return None;
        }
        Some(pc.cluster_of(tile.x, tile.y))
    }

    /// Shortest path from `from` to `to` using this HPA* index. Guaranteed to match A* in cost.
    pub fn find_path(
        &self,
        map: &MapState,
        layer: &CostLayer,
        portals: &[PortalLink],
        from: TileRef,
        to: TileRef,
    ) -> Option<Vec<TileRef>> {
        let start = map.index(from).ok()?;
        let goal = map.index(to).ok()?;
        if from == to {
            return Some(vec![from]);
        }
        if layer.cost_at(goal) == IMPASSABLE {
            return None;
        }
        if layer.cost_at(start) == IMPASSABLE {
            return find_path_astar(map, layer, portals, from, to);
        }

        let cs = self.cluster_of_tile(from)?;
        let cg = self.cluster_of_tile(to)?;

        let mut direct_path: Option<(u32, Vec<TileRef>)> = None;
        if cs == cg {
            if let Some((cost, path)) =
                local_cluster_path(&self.planes, &self.clusters[cs as usize], layer, from, to)
            {
                // `lower_bound` is grid-only: with any portal link a cheaper in-cluster portal
                // route may exist, so the shortcut only applies without links ().
                let lb = lower_bound(map, self.min_step, from, to);
                if cost <= lb && self.links.is_empty() {
                    return Some(path);
                }
                direct_path = Some((cost, path));
            }
        }

        let start_node = self.tile_to_node[start as usize];
        let goal_node = self.tile_to_node[goal as usize];

        let start_entries: Vec<(u32, u32)> = if start_node != NO_NODE {
            vec![(start_node, 0)]
        } else {
            local_forward_to_border(&self.planes, &self.clusters[cs as usize], layer, from)
        };

        let goal_entries: Vec<(u32, u32)> = if goal_node != NO_NODE {
            vec![(goal_node, 0)]
        } else {
            local_reverse_from_border(&self.planes, &self.clusters[cg as usize], layer, to)
        };

        if start_entries.is_empty() || goal_entries.is_empty() {
            return direct_path.map(|(_, p)| p);
        }

        let n = self.node_global.len();
        let goal_virtual = n as u32;
        let mut g = vec![u32::MAX; n + 1];
        let mut parent = vec![NO_NODE; n + 1];
        let mut h_cache = vec![u32::MAX; n];

        let g_guide = guide(map, self.min_step, self.portal_cost, &self.links, to);
        let mut heuristic_of = |v: u32| -> u32 {
            let slot = &mut h_cache[v as usize];
            if *slot == u32::MAX {
                *slot = guide_heuristic(map, self.min_step, &g_guide, self.node_tile[v as usize]);
            }
            *slot
        };

        let mut open = BinaryHeap::new();
        if let Some((dcost, _)) = &direct_path {
            g[goal_virtual as usize] = *dcost;
            open.push(Reverse((*dcost, 0, 0, goal_virtual, *dcost)));
        }

        for &(nid, dist) in &start_entries {
            if dist < g[nid as usize] {
                g[nid as usize] = dist;
                let h = heuristic_of(nid);
                let (cheb, man) = tie_break_dist(map, self.node_tile[nid as usize], to);
                open.push(Reverse((dist.saturating_add(h), cheb, man, nid, dist)));
            }
        }

        let mut found_abstract = false;
        while let Some(Reverse((_f, _cheb, _man, u, g_here))) = open.pop() {
            if g_here > g[u as usize] {
                continue;
            }
            if u == goal_virtual {
                found_abstract = parent[goal_virtual as usize] != NO_NODE;
                break;
            }

            if self.node_cluster[u as usize] == cg {
                if let Some(&(_, to_goal)) = goal_entries.iter().find(|&&(nid, _)| nid == u) {
                    let ng = g_here.saturating_add(to_goal);
                    if ng < g[goal_virtual as usize] {
                        g[goal_virtual as usize] = ng;
                        parent[goal_virtual as usize] = u;
                        open.push(Reverse((ng, 0, 0, goal_virtual, ng)));
                    }
                }
            }

            let cid = self.node_cluster[u as usize] as usize;
            let cluster = &self.clusters[cid];
            if let Some(ucost) = cluster.uniform_cost {
                let pos = usize::from(self.node_local_pos[u as usize]);
                let unode = cluster.nodes[pos];
                let step = u32::from(ucost);
                for vnode in &cluster.nodes {
                    if vnode.node_id == u {
                        continue;
                    }
                    let d = u32::from(unode.lx.abs_diff(vnode.lx).max(unode.ly.abs_diff(vnode.ly)))
                        * step;
                    let ng = g_here.saturating_add(d);
                    let v = vnode.node_id;
                    if ng < g[v as usize] {
                        g[v as usize] = ng;
                        parent[v as usize] = u;
                        let h = heuristic_of(v);
                        let (cheb, man) = tie_break_dist(map, self.node_tile[v as usize], to);
                        open.push(Reverse((ng.saturating_add(h), cheb, man, v, ng)));
                    }
                }
            } else {
                let pos = usize::from(self.node_local_pos[u as usize]);
                let e0 = cluster.intra_offsets[pos] as usize;
                let e1 = cluster.intra_offsets[pos + 1] as usize;
                for &(v, cost) in &cluster.intra_edges[e0..e1] {
                    let ng = g_here.saturating_add(cost);
                    if ng < g[v as usize] {
                        g[v as usize] = ng;
                        parent[v as usize] = u;
                        let h = heuristic_of(v);
                        let (cheb, man) = tie_break_dist(map, self.node_tile[v as usize], to);
                        open.push(Reverse((ng.saturating_add(h), cheb, man, v, ng)));
                    }
                }
            }

            let i0 = self.inter_offsets[u as usize] as usize;
            let i1 = self.inter_offsets[u as usize + 1] as usize;
            for &(v, cost) in &self.inter_edges[i0..i1] {
                let ng = g_here.saturating_add(cost);
                if ng < g[v as usize] {
                    g[v as usize] = ng;
                    parent[v as usize] = u;
                    let h = heuristic_of(v);
                    let (cheb, man) = tie_break_dist(map, self.node_tile[v as usize], to);
                    open.push(Reverse((ng.saturating_add(h), cheb, man, v, ng)));
                }
            }
        }

        if g[goal_virtual as usize] == u32::MAX {
            return None;
        }
        if !found_abstract {
            return direct_path.map(|(_, p)| p);
        }

        let mut chain = Vec::new();
        let mut cur = parent[goal_virtual as usize];
        while cur != NO_NODE {
            chain.push(cur);
            cur = parent[cur as usize];
        }
        chain.reverse();

        let mut full = vec![from];
        let first_tile = self.node_tile[chain[0] as usize];
        if from != first_tile {
            let (_, seg) = local_cluster_path(
                &self.planes,
                &self.clusters[cs as usize],
                layer,
                from,
                first_tile,
            )?;
            full.extend_from_slice(&seg[1..]);
        }

        for pair in chain.windows(2) {
            let u = pair[0];
            let v = pair[1];
            let tu = self.node_tile[u as usize];
            let tv = self.node_tile[v as usize];
            let cu = self.node_cluster[u as usize];
            let cv = self.node_cluster[v as usize];
            if cu != cv
                || is_direct_step_or_portal(
                    &self.planes,
                    &self.links,
                    layer,
                    tu,
                    tv,
                    g[v as usize] - g[u as usize],
                )
            {
                full.push(tv);
            } else {
                let (_, seg) =
                    local_cluster_path(&self.planes, &self.clusters[cu as usize], layer, tu, tv)?;
                full.extend_from_slice(&seg[1..]);
            }
        }

        let last_tile = self.node_tile[*chain.last()? as usize];
        if last_tile != to {
            let (_, seg) = local_cluster_path(
                &self.planes,
                &self.clusters[cg as usize],
                layer,
                last_tile,
                to,
            )?;
            full.extend_from_slice(&seg[1..]);
        }

        Some(full)
    }

    /// Shortest path cost from `from` to `to` without exposing intermediate tiles.
    pub fn find_path_cost(
        &self,
        map: &MapState,
        layer: &CostLayer,
        portals: &[PortalLink],
        from: TileRef,
        to: TileRef,
    ) -> Option<u32> {
        let path = self.find_path(map, layer, portals, from, to)?;
        crate::path::path_cost_with_portals(map, layer, portals, &path)
    }
}

#[derive(Clone, Copy)]
struct LazyNode {
    g: u32,
    parent: u32,
    h: u32,
    cluster: u32,
    local_pos: u16,
    global_idx: u32,
    tile: TileRef,
}

fn ensure_lazy_cluster(
    planes: &[PlaneClusters],
    layer: &CostLayer,
    portal_tiles: &[u32],
    cid: u32,
    cache: &mut [Option<ClusterData>],
    nodes: &mut Vec<LazyNode>,
) {
    if cache[cid as usize].is_some() {
        return;
    }
    let (plane, local_cid) = locate_cluster(planes, cid);
    let mut data = build_cluster_nodes(planes, plane, cid, local_cid, layer, portal_tiles);
    for (pos, node) in data.nodes.iter_mut().enumerate() {
        let nid = nodes.len() as u32;
        node.node_id = nid;
        nodes.push(LazyNode {
            g: u32::MAX,
            parent: NO_NODE,
            h: u32::MAX,
            cluster: cid,
            local_pos: pos as u16,
            global_idx: node.global_idx,
            tile: node.tile,
        });
    }
    cache[cid as usize] = Some(data);
}

type HeapEntry = Reverse<(u32, u32, u32, u32, u32)>;

#[allow(clippy::too_many_arguments)]
fn relax_lazy(
    map: &MapState,
    min_step: u32,
    g_guide: &[(TileRef, u32)],
    nodes: &mut [LazyNode],
    open: &mut BinaryHeap<HeapEntry>,
    u: u32,
    v: u32,
    ng: u32,
    to: TileRef,
) {
    let slot = &mut nodes[v as usize];
    if ng < slot.g {
        slot.g = ng;
        slot.parent = u;
        if slot.h == u32::MAX {
            slot.h = guide_heuristic(map, min_step, g_guide, slot.tile);
        }
        let (cheb, man) = tie_break_dist(map, slot.tile, to);
        open.push(Reverse((ng.saturating_add(slot.h), cheb, man, v, ng)));
    }
}

/// Stateless large-map HPA* entry point used automatically by `find_path_with_portals` when
/// `map.total_tiles() > HPA_TILE_THRESHOLD`.
pub(crate) fn find_path_hpa_lazy(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    from: TileRef,
    to: TileRef,
) -> Option<Vec<TileRef>> {
    let start = map.index(from).ok()?;
    let goal = map.index(to).ok()?;
    if from == to {
        return Some(vec![from]);
    }
    if layer.cost_at(goal) == IMPASSABLE {
        return None;
    }
    if layer.cost_at(start) == IMPASSABLE {
        return find_path_astar(map, layer, portals, from, to);
    }

    let (planes, total_clusters) = build_plane_clusters(map);
    let links = valid_links(map, layer, portals);
    let portal_tiles = collect_portal_tiles(map, &links);
    let portal_pairs = collect_portal_pairs(map, &links);
    let min_step = min_step_cost(layer);
    let portal_cost = u32::from(layer.portal_cost());

    let cs = planes[usize::from(from.plane)].cluster_of(from.x, from.y);
    let cg = planes[usize::from(to.plane)].cluster_of(to.x, to.y);

    let goal_virtual = 0u32;
    let mut cache: Vec<Option<ClusterData>> = vec![None; total_clusters];
    let mut nodes = vec![LazyNode {
        g: u32::MAX,
        parent: NO_NODE,
        h: 0,
        cluster: u32::MAX,
        local_pos: 0,
        global_idx: u32::MAX,
        tile: to,
    }];

    ensure_lazy_cluster(&planes, layer, &portal_tiles, cs, &mut cache, &mut nodes);

    let mut direct_path: Option<(u32, Vec<TileRef>)> = None;
    if cs == cg {
        if let Some((cost, path)) = local_cluster_path(
            &planes,
            cache[cs as usize].as_ref().unwrap(),
            layer,
            from,
            to,
        ) {
            // Grid-only bound: with portal links a cheaper in-cluster route may exist ().
            let lb = lower_bound(map, min_step, from, to);
            if cost <= lb && links.is_empty() {
                return Some(path);
            }
            direct_path = Some((cost, path));
        }
    } else {
        ensure_lazy_cluster(&planes, layer, &portal_tiles, cg, &mut cache, &mut nodes);
    }

    let start_entries: Vec<(u32, u32)> = {
        let cl = cache[cs as usize].as_ref().unwrap();
        if let Some(n) = cl.nodes.iter().find(|n| n.global_idx == start) {
            vec![(n.node_id, 0)]
        } else {
            local_forward_to_border(&planes, cl, layer, from)
        }
    };

    let goal_entries: Vec<(u32, u32)> = {
        let cl = cache[cg as usize].as_ref().unwrap();
        if let Some(n) = cl.nodes.iter().find(|n| n.global_idx == goal) {
            vec![(n.node_id, 0)]
        } else {
            local_reverse_from_border(&planes, cl, layer, to)
        }
    };

    if start_entries.is_empty() || goal_entries.is_empty() {
        return direct_path.map(|(_, p)| p);
    }

    let g_guide = guide(map, min_step, portal_cost, &links, to);
    let mut open = BinaryHeap::new();
    if let Some((dcost, _)) = &direct_path {
        nodes[goal_virtual as usize].g = *dcost;
        open.push(Reverse((*dcost, 0, 0, goal_virtual, *dcost)));
    }
    for &(nid, dist) in &start_entries {
        relax_lazy(
            map, min_step, &g_guide, &mut nodes, &mut open, NO_NODE, nid, dist, to,
        );
    }

    let mut found_abstract = false;
    while let Some(Reverse((_f, _cheb, _man, u, g_here))) = open.pop() {
        if g_here > nodes[u as usize].g {
            continue;
        }
        if u == goal_virtual {
            found_abstract = nodes[goal_virtual as usize].parent != NO_NODE;
            break;
        }

        let unode_meta = nodes[u as usize];
        let cu = unode_meta.cluster;
        if cu == cg {
            if let Some(&(_, to_goal)) = goal_entries.iter().find(|&&(nid, _)| nid == u) {
                relax_lazy(
                    map,
                    min_step,
                    &g_guide,
                    &mut nodes,
                    &mut open,
                    u,
                    goal_virtual,
                    g_here.saturating_add(to_goal),
                    to,
                );
            }
        }

        {
            let cl = cache[cu as usize].as_mut().unwrap();
            if !cl.intra_built {
                build_cluster_intra_edges(&planes, cl, layer, &portal_tiles);
            }
        }

        // 1. Intra-cluster edges.
        let pos = usize::from(unode_meta.local_pos);
        let cl = cache[cu as usize].as_ref().unwrap();
        if let Some(ucost) = cl.uniform_cost {
            let unode = cl.nodes[pos];
            let step = u32::from(ucost);
            for vnode in &cl.nodes {
                if vnode.node_id == u {
                    continue;
                }
                let d =
                    u32::from(unode.lx.abs_diff(vnode.lx).max(unode.ly.abs_diff(vnode.ly))) * step;
                relax_lazy(
                    map,
                    min_step,
                    &g_guide,
                    &mut nodes,
                    &mut open,
                    u,
                    vnode.node_id,
                    g_here.saturating_add(d),
                    to,
                );
            }
        } else {
            let e0 = cl.intra_offsets[pos] as usize;
            let e1 = cl.intra_offsets[pos + 1] as usize;
            for &(v, cost) in &cl.intra_edges[e0..e1] {
                relax_lazy(
                    map,
                    min_step,
                    &g_guide,
                    &mut nodes,
                    &mut open,
                    u,
                    v,
                    g_here.saturating_add(cost),
                    to,
                );
            }
        }

        // 2. Inter-cluster grid edges.
        let ugidx = unode_meta.global_idx;
        let tu = unode_meta.tile;
        let pc = planes[usize::from(tu.plane)];
        if layer.cost_at(ugidx) != IMPASSABLE {
            let (nb, nlen) = neighbours_of(&pc.meta, tu.x, tu.y);
            for &(nx, ny, nidx) in &nb[..nlen] {
                let ncid = pc.cluster_of(nx, ny);
                if ncid == cu {
                    continue;
                }
                let step = layer.cost_at(nidx);
                if step == IMPASSABLE {
                    continue;
                }
                ensure_lazy_cluster(&planes, layer, &portal_tiles, ncid, &mut cache, &mut nodes);
                let ncl = cache[ncid as usize].as_ref().unwrap();
                if let Some(target) = ncl.nodes.iter().find(|n| n.global_idx == nidx) {
                    relax_lazy(
                        map,
                        min_step,
                        &g_guide,
                        &mut nodes,
                        &mut open,
                        u,
                        target.node_id,
                        g_here.saturating_add(u32::from(step)),
                        to,
                    );
                }
            }
        }

        // 3. Portal edges.
        for &(fi, ti) in &portal_pairs {
            if fi != ugidx {
                continue;
            }
            let Some(tv) = tile_from_planes(&planes, ti) else {
                continue;
            };
            let ncid = planes[usize::from(tv.plane)].cluster_of(tv.x, tv.y);
            ensure_lazy_cluster(&planes, layer, &portal_tiles, ncid, &mut cache, &mut nodes);
            let ncl = cache[ncid as usize].as_ref().unwrap();
            if let Some(target) = ncl.nodes.iter().find(|n| n.global_idx == ti) {
                relax_lazy(
                    map,
                    min_step,
                    &g_guide,
                    &mut nodes,
                    &mut open,
                    u,
                    target.node_id,
                    g_here.saturating_add(portal_cost),
                    to,
                );
            }
        }
    }

    if nodes[goal_virtual as usize].g == u32::MAX {
        return None;
    }
    if !found_abstract {
        return direct_path.map(|(_, p)| p);
    }

    let mut chain = Vec::new();
    let mut cur = nodes[goal_virtual as usize].parent;
    while cur != NO_NODE {
        chain.push(cur);
        cur = nodes[cur as usize].parent;
    }
    chain.reverse();

    let mut full = vec![from];
    let first_tile = nodes[chain[0] as usize].tile;
    if from != first_tile {
        let (_, seg) = local_cluster_path(
            &planes,
            cache[cs as usize].as_ref()?,
            layer,
            from,
            first_tile,
        )?;
        full.extend_from_slice(&seg[1..]);
    }
    for pair in chain.windows(2) {
        let u = pair[0];
        let v = pair[1];
        let nu = nodes[u as usize];
        let nv = nodes[v as usize];
        if nu.cluster != nv.cluster
            || is_direct_step_or_portal(&planes, &links, layer, nu.tile, nv.tile, nv.g - nu.g)
        {
            full.push(nv.tile);
        } else {
            let (_, seg) = local_cluster_path(
                &planes,
                cache[nu.cluster as usize].as_ref()?,
                layer,
                nu.tile,
                nv.tile,
            )?;
            full.extend_from_slice(&seg[1..]);
        }
    }
    let last_tile = nodes[*chain.last()? as usize].tile;
    if last_tile != to {
        let (_, seg) =
            local_cluster_path(&planes, cache[cg as usize].as_ref()?, layer, last_tile, to)?;
        full.extend_from_slice(&seg[1..]);
    }

    Some(full)
}

fn guide_heuristic(map: &MapState, min_step: u32, g_guide: &[(TileRef, u32)], t: TileRef) -> u32 {
    let mut best = u32::MAX;
    for &(node, d) in g_guide {
        let h = lower_bound(map, min_step, t, node).saturating_add(d);
        if h < best {
            best = h;
        }
    }
    if best == u32::MAX {
        0
    } else {
        best
    }
}

fn build_plane_clusters(map: &MapState) -> (Vec<PlaneClusters>, usize) {
    let metas = plane_metas(map);
    let mut planes = Vec::with_capacity(metas.len());
    let mut cluster_offset = 0u32;
    for meta in metas {
        let cx_count = meta.width.div_ceil(CLUSTER_SIZE);
        let cy_count = meta.height.div_ceil(CLUSTER_SIZE);
        planes.push(PlaneClusters {
            meta,
            cx_count,
            cy_count,
            cluster_offset,
        });
        cluster_offset += u32::from(cx_count) * u32::from(cy_count);
    }
    (planes, cluster_offset as usize)
}

fn locate_cluster(planes: &[PlaneClusters], cid: u32) -> (u8, u32) {
    for (p, pc) in planes.iter().enumerate() {
        let count = u32::from(pc.cx_count) * u32::from(pc.cy_count);
        if cid >= pc.cluster_offset && cid < pc.cluster_offset + count {
            return (p as u8, cid - pc.cluster_offset);
        }
    }
    unreachable!("cluster id in range")
}

fn tile_from_planes(planes: &[PlaneClusters], idx: u32) -> Option<TileRef> {
    for (p, pc) in planes.iter().enumerate() {
        let tiles = u32::from(pc.meta.width) * u32::from(pc.meta.height);
        if idx >= pc.meta.offset && idx < pc.meta.offset + tiles {
            let local = idx - pc.meta.offset;
            let w = u32::from(pc.meta.width);
            return Some(TileRef {
                plane: p as u8,
                x: (local % w) as u16,
                y: (local / w) as u16,
            });
        }
    }
    None
}

fn collect_portal_tiles(map: &MapState, links: &[PortalLink]) -> Vec<u32> {
    let mut out = Vec::with_capacity(links.len() * 2);
    for link in links {
        if let Ok(fi) = map.index(link.from) {
            if !out.contains(&fi) {
                out.push(fi);
            }
        }
        if let Ok(ti) = map.index(link.to) {
            if !out.contains(&ti) {
                out.push(ti);
            }
        }
    }
    out
}

fn collect_portal_pairs(map: &MapState, links: &[PortalLink]) -> Vec<(u32, u32)> {
    let mut out = Vec::with_capacity(links.len());
    for link in links {
        if let (Ok(fi), Ok(ti)) = (map.index(link.from), map.index(link.to)) {
            out.push((fi, ti));
        }
    }
    out
}

fn is_direct_step_or_portal(
    planes: &[PlaneClusters],
    links: &[PortalLink],
    layer: &CostLayer,
    a: TileRef,
    b: TileRef,
    cost: u32,
) -> bool {
    if links.contains(&PortalLink { from: a, to: b }) && u32::from(layer.portal_cost()) == cost {
        return true;
    }
    if a.plane != b.plane {
        return false;
    }
    let pc = &planes[usize::from(a.plane)];
    let (nb, nlen) = neighbours_of(&pc.meta, a.x, a.y);
    nb[..nlen]
        .iter()
        .any(|&(nx, ny, nidx)| nx == b.x && ny == b.y && u32::from(layer.cost_at(nidx)) == cost)
}

fn build_cluster_nodes(
    planes: &[PlaneClusters],
    plane: u8,
    cid: u32,
    local_cid: u32,
    layer: &CostLayer,
    portal_tiles: &[u32],
) -> ClusterData {
    let pc = planes[usize::from(plane)];
    let (x0, y0, w, h) = pc.cluster_bounds(local_cid);
    let mut nodes = Vec::new();
    let meta = pc.meta;

    for ly in 0..h {
        let y = y0 + ly;
        let row_off = meta.offset + u32::from(y) * u32::from(meta.width);
        for lx in 0..w {
            let x = x0 + lx;
            let gidx = row_off + u32::from(x);
            let on_perimeter = lx == 0 || lx + 1 == w || ly == 0 || ly + 1 == h;
            let mut is_border = portal_tiles.contains(&gidx);
            if !is_border && on_perimeter && layer.cost_at(gidx) != IMPASSABLE {
                let (nb, nlen) = neighbours_of(&meta, x, y);
                for &(nx, ny, nidx) in &nb[..nlen] {
                    if pc.cluster_of(nx, ny) != cid && layer.cost_at(nidx) != IMPASSABLE {
                        is_border = true;
                        break;
                    }
                }
            }
            if is_border {
                nodes.push(ClusterNode {
                    local: (ly * w + lx) as u8,
                    lx: lx as u8,
                    ly: ly as u8,
                    global_idx: gidx,
                    tile: TileRef { plane, x, y },
                    node_id: NO_NODE,
                });
            }
        }
    }

    ClusterData {
        plane,
        x0,
        y0,
        w,
        h,
        nodes,
        intra_built: false,
        uniform_cost: None,
        intra_offsets: Vec::new(),
        intra_edges: Vec::new(),
    }
}

fn build_cluster_intra_edges(
    planes: &[PlaneClusters],
    cluster: &mut ClusterData,
    layer: &CostLayer,
    portal_tiles: &[u32],
) {
    cluster.intra_built = true;
    cluster.uniform_cost = None;
    cluster.intra_offsets.clear();
    cluster.intra_edges.clear();

    if cluster.nodes.len() <= 1 {
        cluster.intra_offsets.resize(cluster.nodes.len() + 1, 0);
        return;
    }

    let pc = planes[usize::from(cluster.plane)];
    let meta = pc.meta;

    let can_self_wrap = (pc.cx_count == 1 && meta.wrap_x) || (pc.cy_count == 1 && meta.wrap_y);
    if !can_self_wrap {
        let first_idx =
            meta.offset + u32::from(cluster.y0) * u32::from(meta.width) + u32::from(cluster.x0);
        let first_cost = layer.cost_at(first_idx);
        if first_cost != IMPASSABLE {
            let mut uniform = true;
            'check: for ly in 0..cluster.h {
                let y = cluster.y0 + ly;
                let row_off = meta.offset + u32::from(y) * u32::from(meta.width);
                for lx in 0..cluster.w {
                    let gidx = row_off + u32::from(cluster.x0 + lx);
                    if layer.cost_at(gidx) != first_cost {
                        uniform = false;
                        break 'check;
                    }
                    let interior = lx > 0 && lx + 1 < cluster.w && ly > 0 && ly + 1 < cluster.h;
                    if interior && portal_tiles.contains(&gidx) {
                        uniform = false;
                        break 'check;
                    }
                }
            }
            if uniform {
                cluster.uniform_cost = Some(first_cost);
                return;
            }
        }
    }

    let w = cluster.w;
    let h = cluster.h;
    let count = usize::from(w) * usize::from(h);
    let mut local_cost = [IMPASSABLE; MAX_CLUSTER_TILES];
    let mut is_border = [false; MAX_CLUSTER_TILES];
    for ly in 0..h {
        let row_off = meta.offset + u32::from(cluster.y0 + ly) * u32::from(meta.width);
        let lrow = usize::from(ly) * usize::from(w);
        for lx in 0..w {
            local_cost[lrow + usize::from(lx)] =
                layer.cost_at(row_off + u32::from(cluster.x0 + lx));
        }
    }
    for node in &cluster.nodes {
        is_border[usize::from(node.local)] = true;
    }

    let cid = pc.cluster_of(cluster.x0, cluster.y0);
    cluster.intra_offsets.reserve(cluster.nodes.len() + 1);
    let mut heap: BinaryHeap<Reverse<(u32, u32, u32)>> = BinaryHeap::with_capacity(count);

    for src in &cluster.nodes {
        cluster.intra_offsets.push(cluster.intra_edges.len() as u32);
        let mut dist = [u32::MAX; MAX_CLUSTER_TILES];
        let src_li = usize::from(src.local);
        dist[src_li] = 0;
        heap.clear();
        heap.push(Reverse((0u32, u32::from(src.local), 0u32)));

        while let Some(Reverse((d, li, _))) = heap.pop() {
            let li_us = li as usize;
            if d > dist[li_us] {
                continue;
            }
            if li_us != src_li && is_border[li_us] {
                continue;
            }
            let lx = (li_us % usize::from(w)) as u16;
            let ly = (li_us / usize::from(w)) as u16;
            let (nb, nlen) = neighbours_of(&meta, cluster.x0 + lx, cluster.y0 + ly);

            for &(nx, ny, _) in &nb[..nlen] {
                if pc.cluster_of(nx, ny) != cid {
                    continue;
                }
                let nli =
                    usize::from(ny - cluster.y0) * usize::from(w) + usize::from(nx - cluster.x0);
                let step = local_cost[nli];
                if step == IMPASSABLE {
                    continue;
                }
                let nd = d + u32::from(step);
                if nd < dist[nli] {
                    dist[nli] = nd;
                    if !is_border[nli] {
                        heap.push(Reverse((nd, nli as u32, 0u32)));
                    }
                }
            }
        }

        for dst in &cluster.nodes {
            if dst.local == src.local {
                continue;
            }
            let d = dist[usize::from(dst.local)];
            if d != u32::MAX {
                cluster.intra_edges.push((dst.node_id, d));
            }
        }
    }
    cluster.intra_offsets.push(cluster.intra_edges.len() as u32);
}

fn local_forward_to_border(
    planes: &[PlaneClusters],
    cluster: &ClusterData,
    layer: &CostLayer,
    from: TileRef,
) -> Vec<(u32, u32)> {
    let pc = planes[usize::from(cluster.plane)];
    let meta = pc.meta;
    let w = cluster.w;
    let h = cluster.h;
    let cid = pc.cluster_of(cluster.x0, cluster.y0);

    let mut is_border = [false; MAX_CLUSTER_TILES];
    for node in &cluster.nodes {
        is_border[usize::from(node.local)] = true;
    }

    let start_li =
        usize::from(from.y - cluster.y0) * usize::from(w) + usize::from(from.x - cluster.x0);
    let mut dist = [u32::MAX; MAX_CLUSTER_TILES];
    dist[start_li] = 0;

    let mut heap: BinaryHeap<Reverse<(u32, u32, u32)>> =
        BinaryHeap::with_capacity(usize::from(w) * usize::from(h));
    heap.push(Reverse((0u32, start_li as u32, 0u32)));

    while let Some(Reverse((d, li, _))) = heap.pop() {
        let li_us = li as usize;
        if d > dist[li_us] {
            continue;
        }
        if li_us != start_li && is_border[li_us] {
            continue;
        }
        let lx = (li_us % usize::from(w)) as u16;
        let ly = (li_us / usize::from(w)) as u16;
        let (nb, nlen) = neighbours_of(&meta, cluster.x0 + lx, cluster.y0 + ly);
        for &(nx, ny, nidx) in &nb[..nlen] {
            if pc.cluster_of(nx, ny) != cid {
                continue;
            }
            let step = layer.cost_at(nidx);
            if step == IMPASSABLE {
                continue;
            }
            let nli = usize::from(ny - cluster.y0) * usize::from(w) + usize::from(nx - cluster.x0);
            let nd = d + u32::from(step);
            if nd < dist[nli] {
                dist[nli] = nd;
                if !is_border[nli] {
                    heap.push(Reverse((nd, nli as u32, 0u32)));
                }
            }
        }
    }

    cluster
        .nodes
        .iter()
        .filter_map(|n| {
            let d = dist[usize::from(n.local)];
            (d != u32::MAX).then_some((n.node_id, d))
        })
        .collect()
}

fn local_reverse_from_border(
    planes: &[PlaneClusters],
    cluster: &ClusterData,
    layer: &CostLayer,
    to: TileRef,
) -> Vec<(u32, u32)> {
    let pc = planes[usize::from(cluster.plane)];
    let meta = pc.meta;
    let w = cluster.w;
    let h = cluster.h;
    let cid = pc.cluster_of(cluster.x0, cluster.y0);

    let mut is_border = [false; MAX_CLUSTER_TILES];
    for node in &cluster.nodes {
        is_border[usize::from(node.local)] = true;
    }

    let goal_li = usize::from(to.y - cluster.y0) * usize::from(w) + usize::from(to.x - cluster.x0);
    let mut dist = [u32::MAX; MAX_CLUSTER_TILES];
    dist[goal_li] = 0;
    let mut heap: BinaryHeap<Reverse<(u32, u32, u32)>> =
        BinaryHeap::with_capacity(usize::from(w) * usize::from(h));
    heap.push(Reverse((0u32, goal_li as u32, 0u32)));

    while let Some(Reverse((d, li, _))) = heap.pop() {
        let li_us = li as usize;
        if d > dist[li_us] {
            continue;
        }
        if li_us != goal_li && is_border[li_us] {
            continue;
        }
        let lx = (li_us % usize::from(w)) as u16;
        let ly = (li_us / usize::from(w)) as u16;
        let gx = cluster.x0 + lx;
        let gy = cluster.y0 + ly;
        let gidx = meta.offset + u32::from(gy) * u32::from(meta.width) + u32::from(gx);
        let enter_cost = layer.cost_at(gidx);
        if enter_cost == IMPASSABLE {
            continue;
        }
        let nd = d + u32::from(enter_cost);
        let (nb, nlen) = neighbours_of(&meta, gx, gy);

        for &(px, py, pidx) in &nb[..nlen] {
            if pc.cluster_of(px, py) != cid {
                continue;
            }
            let pli = usize::from(py - cluster.y0) * usize::from(w) + usize::from(px - cluster.x0);
            if nd < dist[pli] {
                dist[pli] = nd;
                if !is_border[pli] && layer.cost_at(pidx) != IMPASSABLE {
                    heap.push(Reverse((nd, pli as u32, 0u32)));
                }
            }
        }
    }

    cluster
        .nodes
        .iter()
        .filter_map(|n| {
            let d = dist[usize::from(n.local)];
            (d != u32::MAX).then_some((n.node_id, d))
        })
        .collect()
}

fn local_cluster_path(
    planes: &[PlaneClusters],
    cluster: &ClusterData,
    layer: &CostLayer,
    from: TileRef,
    to: TileRef,
) -> Option<(u32, Vec<TileRef>)> {
    if from == to {
        return Some((0, vec![from]));
    }
    let pc = planes[usize::from(cluster.plane)];
    let meta = pc.meta;
    let w = cluster.w;
    let h = cluster.h;
    let cid = pc.cluster_of(cluster.x0, cluster.y0);

    let start_li =
        usize::from(from.y - cluster.y0) * usize::from(w) + usize::from(from.x - cluster.x0);
    let goal_li = usize::from(to.y - cluster.y0) * usize::from(w) + usize::from(to.x - cluster.x0);

    let mut dist = [u32::MAX; MAX_CLUSTER_TILES];
    let mut parent = [NO_PARENT_U16; MAX_CLUSTER_TILES];
    dist[start_li] = 0;

    let goal_lx = to.x - cluster.x0;
    let goal_ly = to.y - cluster.y0;
    let tie = |x: u16, y: u16| -> (u32, u32) {
        let dx = u32::from((x - cluster.x0).abs_diff(goal_lx));
        let dy = u32::from((y - cluster.y0).abs_diff(goal_ly));
        (dx.max(dy), dx + dy)
    };

    let mut heap: BinaryHeap<Reverse<(u32, u32, u32, u32)>> =
        BinaryHeap::with_capacity(usize::from(w) * usize::from(h));
    let (sc, sm) = tie(from.x, from.y);
    heap.push(Reverse((0u32, sc, sm, start_li as u32)));

    while let Some(Reverse((d, _, _, li))) = heap.pop() {
        let li_us = li as usize;
        if d > dist[li_us] {
            continue;
        }
        if li_us == goal_li {
            let mut path = Vec::new();
            let mut cur = goal_li;
            loop {
                let lx = (cur % usize::from(w)) as u16;
                let ly = (cur / usize::from(w)) as u16;
                path.push(TileRef {
                    plane: cluster.plane,
                    x: cluster.x0 + lx,
                    y: cluster.y0 + ly,
                });
                if cur == start_li {
                    break;
                }
                cur = usize::from(parent[cur]);
            }
            path.reverse();
            return Some((d, path));
        }

        let lx = (li_us % usize::from(w)) as u16;
        let ly = (li_us / usize::from(w)) as u16;
        let (nb, nlen) = neighbours_of(&meta, cluster.x0 + lx, cluster.y0 + ly);

        for &(nx, ny, nidx) in &nb[..nlen] {
            if pc.cluster_of(nx, ny) != cid {
                continue;
            }
            let step = layer.cost_at(nidx);
            if step == IMPASSABLE {
                continue;
            }
            let nli = usize::from(ny - cluster.y0) * usize::from(w) + usize::from(nx - cluster.x0);
            let nd = d + u32::from(step);
            if nd < dist[nli] {
                dist[nli] = nd;
                parent[nli] = li as u16;
                let (cheb, man) = tie(nx, ny);
                heap.push(Reverse((nd, cheb, man, nli as u32)));
            }
        }
    }

    None
}
