//! Movement costs and shortest paths (architecture §9, WLD-06, WLD-19).
//!
//! Costs are in half movement points, one `u8` per terrain per profile. A `CostLayer` is the
//! derived per-tile cost of one profile, rebuilt from terrain or refreshed on the tiles a patch
//! touched. Search is A* over the eight neighbours plus portal links, with an admissible
//! heuristic that routes through the portal ends. Ties are broken by flat tile index, so the same
//! inputs always give the same path. Portal links are passed in by the caller; this module reads
//! no sites.

use alloc::collections::{BTreeMap, BinaryHeap};
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use serde::{Deserialize, Serialize};

use crate::hpa::HpaGraph;
use crate::map::MapState;
use crate::plane::TileRef;

/// A cost no unit can pay: the tile is closed to the profile.
pub const IMPASSABLE: u8 = u8::MAX;

/// A portal as a search edge: standing on `from` moves a unit to `to` for the profile's portal
/// cost. The edge runs one way only.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct PortalLink {
    pub from: TileRef,
    pub to: TileRef,
}

/// Movement costs by profile key and terrain, in half points. Terrain not set is impassable.
/// A profile with no portal cost cannot use portals (its portal cost is `IMPASSABLE`).
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CostTable {
    profiles: BTreeMap<String, Vec<u8>>,
    portals: BTreeMap<String, u8>,
}

impl CostTable {
    pub fn set(&mut self, profile: &str, terrain: u8, cost: u8) {
        let row = self
            .profiles
            .entry(String::from(profile))
            .or_insert_with(|| vec![IMPASSABLE; 256]);
        row[usize::from(terrain)] = cost;
    }

    /// Whether the table has a cost row for `profile`. A profile with no row closes every tile
    /// (`cost` answers `IMPASSABLE`), so a caller may use this to tell "closed" from "unknown".
    pub fn has_profile(&self, profile: &str) -> bool {
        self.profiles.contains_key(profile)
    }

    pub fn cost(&self, profile: &str, terrain: u8) -> u8 {
        self.profiles
            .get(profile)
            .map_or(IMPASSABLE, |row| row[usize::from(terrain)])
    }

    /// Set the cost of one portal jump for a profile, in half points.
    pub fn set_portal_cost(&mut self, profile: &str, cost: u8) {
        self.portals.insert(String::from(profile), cost);
    }

    pub fn portal_cost(&self, profile: &str) -> u8 {
        self.portals.get(profile).copied().unwrap_or(IMPASSABLE)
    }

    /// All profile cost rows (`profile -> cost by terrain code`).
    pub fn profiles(&self) -> &BTreeMap<String, Vec<u8>> {
        &self.profiles
    }
}

/// The cost of entering each tile for one profile, indexed as `MapState` indexes tiles, and the
/// profile's cost of one portal jump. Serialised when it is kept as state (WLD-08, T-012b).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CostLayer {
    profile: String,
    costs: Vec<u8>,
    portal: u8,
}

impl CostLayer {
    pub fn build(map: &MapState, table: &CostTable, profile: &str) -> Self {
        let costs = match table.profiles.get(profile) {
            Some(row) => map
                .terrain
                .iter()
                .map(|&terrain| row[usize::from(terrain)])
                .collect(),
            None => vec![IMPASSABLE; map.terrain.len()],
        };
        Self {
            profile: String::from(profile),
            costs,
            portal: table.portal_cost(profile),
        }
    }

    /// Recompute the listed indices from current terrain. Indices off the map are ignored.
    pub fn refresh(&mut self, map: &MapState, table: &CostTable, touched: &[u32]) {
        for &index in touched {
            let i = index as usize;
            if let (Some(slot), Some(&terrain)) = (self.costs.get_mut(i), map.terrain.get(i)) {
                *slot = table.cost(&self.profile, terrain);
            }
        }
    }

    pub fn profile(&self) -> &str {
        &self.profile
    }

    /// Number of tiles the layer covers.
    pub fn tiles(&self) -> usize {
        self.costs.len()
    }

    /// Cost of one portal jump; `IMPASSABLE` if the profile cannot use portals.
    pub fn portal_cost(&self) -> u8 {
        self.portal
    }

    /// Sets the cost of one portal jump on this layer.
    pub fn set_portal(&mut self, cost: u8) {
        self.portal = cost;
    }

    /// Makes the tile at `index` impassable for this layer's profile, as if it were closed. Indices
    /// off the layer are ignored. A path preview closes the tiles a seat has not explored (T-043).
    pub fn close(&mut self, index: u32) {
        if let Some(slot) = self.costs.get_mut(index as usize) {
            *slot = IMPASSABLE;
        }
    }

    /// Sets the cost of entering the tile at `index`. Indices off the layer are ignored. Used to
    /// overlay roads on the terrain costs.
    pub fn set_cost(&mut self, index: u32, cost: u8) {
        if let Some(slot) = self.costs.get_mut(index as usize) {
            *slot = cost;
        }
    }

    /// Cost of entering the tile at `index`; `IMPASSABLE` if off the layer.
    pub fn cost_at(&self, index: u32) -> u8 {
        self.costs
            .get(index as usize)
            .copied()
            .unwrap_or(IMPASSABLE)
    }
}

const NO_PARENT: u32 = u32::MAX;

/// Compact per-plane geometry for zero-allocation neighbour and index math.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct PlaneMeta {
    pub offset: u32,
    pub width: u16,
    pub height: u16,
    pub wrap_x: bool,
    pub wrap_y: bool,
}

pub(crate) fn plane_metas(map: &MapState) -> Vec<PlaneMeta> {
    let mut out = Vec::with_capacity(map.planes.len());
    let mut offset = 0u32;
    for plane in &map.planes {
        out.push(PlaneMeta {
            offset,
            width: plane.width,
            height: plane.height,
            wrap_x: plane.wrap_x,
            wrap_y: plane.wrap_y,
        });
        offset += plane.tiles();
    }
    out
}

/// Returns up to eight valid neighbours `(nx, ny, flat_index)` of `(x, y)` in the fixed order
/// (N, NE, E, SE, S, SW, W, NW), matching `MapState::neighbours` with zero heap allocation and
/// no generic closure monomorphization.
pub(crate) fn neighbours_of(meta: &PlaneMeta, x: u16, y: u16) -> ([(u16, u16, u32); 8], usize) {
    const DIRS: [(i8, i8); 8] = [
        (0, -1),
        (1, -1),
        (1, 0),
        (1, 1),
        (0, 1),
        (-1, 1),
        (-1, 0),
        (-1, -1),
    ];
    let w = meta.width;
    let h = meta.height;
    let w32 = u32::from(w);
    let mut out = [(0u16, 0u16, 0u32); 8];
    let mut len = 0usize;
    for (dx, dy) in DIRS {
        let nx = match dx {
            0 => x,
            1 => {
                if x + 1 < w {
                    x + 1
                } else if meta.wrap_x {
                    0
                } else {
                    continue;
                }
            }
            _ => {
                if x > 0 {
                    x - 1
                } else if meta.wrap_x {
                    w - 1
                } else {
                    continue;
                }
            }
        };
        let ny = match dy {
            0 => y,
            1 => {
                if y + 1 < h {
                    y + 1
                } else if meta.wrap_y {
                    0
                } else {
                    continue;
                }
            }
            _ => {
                if y > 0 {
                    y - 1
                } else if meta.wrap_y {
                    h - 1
                } else {
                    continue;
                }
            }
        };
        let idx = meta.offset + u32::from(ny) * w32 + u32::from(nx);
        out[len] = (nx, ny, idx);
        len += 1;
    }
    (out, len)
}

/// Cheapest passable tile cost on `layer` (0 if all tiles are impassable or an enchanted road
/// costs 0).
pub(crate) fn min_step_cost(layer: &CostLayer) -> u32 {
    layer
        .costs
        .iter()
        .copied()
        .filter(|&c| c != IMPASSABLE)
        .min()
        .map_or(0, u32::from)
}

/// Wrap-aware `(dx, dy)` axis distances between `a` and `b` on the same plane, or `None`
/// across planes.
pub(crate) fn axis_deltas(map: &MapState, a: TileRef, b: TileRef) -> Option<(u32, u32)> {
    map.axis_deltas(a, b)
        .map(|(dx, dy)| (u32::from(dx), u32::from(dy)))
}

/// Lower bound on the cost from `a` to `b` in half points. Zero across planes.
pub(crate) fn lower_bound(map: &MapState, min_step: u32, a: TileRef, b: TileRef) -> u32 {
    axis_deltas(map, a, b).map_or(0, |(dx, dy)| dx.max(dy) * min_step)
}

/// Wrap-aware `(chebyshev, manhattan)` distance from `a` to `b` on the same plane, used to
/// break equal-cost A* ties in favour of direct straight-line paths. Returns
/// `(u32::MAX, u32::MAX)` across planes.
pub(crate) fn tie_break_dist(map: &MapState, a: TileRef, b: TileRef) -> (u32, u32) {
    axis_deltas(map, a, b).map_or((u32::MAX, u32::MAX), |(dx, dy)| (dx.max(dy), dx + dy))
}

/// The portal links this layer can use: the profile has a portal cost, both ends are on the
/// map, and the landing tile is one the profile can enter. Sorted and without duplicates, so
/// the result does not depend on the caller's order.
pub(crate) fn valid_links(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
) -> Vec<PortalLink> {
    if layer.portal == IMPASSABLE {
        return Vec::new();
    }
    let mut links: Vec<PortalLink> = portals
        .iter()
        .copied()
        .filter(|link| {
            map.index(link.from).is_ok()
                && map
                    .index(link.to)
                    .is_ok_and(|i| layer.cost_at(i) != IMPASSABLE)
        })
        .collect();
    links.sort();
    links.dedup();
    links
}

/// Remaining-cost guide for the heuristic: for each portal end and the goal, a lower bound on
/// the cost from that node to the goal. Any route is a chain of grid legs (each at least the
/// straight-line bound) and portal jumps (each exactly the portal cost), so a shortest path over
/// these nodes never overestimates. With no links the guide is just the goal.
pub(crate) fn guide(
    map: &MapState,
    min_step: u32,
    portal: u32,
    links: &[PortalLink],
    goal: TileRef,
) -> Vec<(TileRef, u32)> {
    let mut nodes = vec![goal];
    for link in links {
        nodes.push(link.from);
        nodes.push(link.to);
    }
    nodes.sort();
    nodes.dedup();
    let n = nodes.len();
    let mut dist = vec![u32::MAX; n];
    let mut done = vec![false; n];
    if let Ok(g) = nodes.binary_search(&goal) {
        dist[g] = 0;
    }
    while let Some(u) = (0..n)
        .filter(|&i| !done[i] && dist[i] != u32::MAX)
        .min_by_key(|&i| (dist[i], i))
    {
        done[u] = true;
        let d = dist[u];
        for m in 0..n {
            if !done[m] {
                let grid = d.saturating_add(lower_bound(map, min_step, nodes[u], nodes[m]));
                dist[m] = dist[m].min(grid);
            }
        }
        // A link leads from its `from` end to its `to` end, so `to` relaxes `from`.
        for link in links.iter().filter(|link| link.to == nodes[u]) {
            if let Ok(m) = nodes.binary_search(&link.from) {
                if !done[m] {
                    dist[m] = dist[m].min(d.saturating_add(portal));
                }
            }
        }
    }
    nodes
        .into_iter()
        .zip(dist)
        .filter(|&(_, d)| d != u32::MAX)
        .collect()
}

/// Shortest path from `from` to `to` for the layer's profile, as the list of tiles including
/// both ends. `None` if the goal is unreachable or closed to the profile. No portals; see
/// `find_path_with_portals`.
pub fn find_path(
    map: &MapState,
    layer: &CostLayer,
    from: TileRef,
    to: TileRef,
) -> Option<Vec<TileRef>> {
    find_path_with_portals(map, layer, &[], from, to)
}

/// Shortest path as `find_path`, also using `portals` as one-way edges of the layer's portal
/// cost. Maps above [`HPA_TILE_THRESHOLD`](crate::hpa::HPA_TILE_THRESHOLD) automatically route
/// through 16 × 16 cluster HPA* with identical optimal cost; smaller maps run direct A*.
///
/// This is the stateless reference route: it rebuilds HPA* clusters on every call. Production
/// callers that hold a mutable `MapState` should prefer
/// [`find_path_with_portals_cached`](Self::find_path_with_portals_cached), which reuses a
/// persistent per-profile `HpaGraph` and refreshes it incrementally (T-833).
pub fn find_path_with_portals(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    from: TileRef,
    to: TileRef,
) -> Option<Vec<TileRef>> {
    if map.total_tiles() > crate::hpa::HPA_TILE_THRESHOLD {
        return crate::hpa::find_path_hpa_lazy(map, layer, portals, from, to);
    }
    find_path_astar(map, layer, portals, from, to)
}

/// Cached production route (T-833): like [`find_path_with_portals`], but for maps above
/// [`HPA_TILE_THRESHOLD`](crate::hpa::HPA_TILE_THRESHOLD) it reuses a persistent per-profile
/// `HpaGraph` stored on `MapState::hpa_cache`. The graph is built lazily on first use and refreshed
/// incrementally via [`HpaGraph::refresh_tiles`] from `MapState::dirty_tiles` whenever tiles have
/// changed, instead of rebuilding every cluster on each call. Returns the same optimal cost as the
/// stateless route. Below the threshold it falls through to direct A* (no cache benefit).
///
/// The cache is keyed by the cost layer's profile and is not serialised; a deserialized `MapState`
/// rebuilds it identically on the first query.
pub fn find_path_with_portals_cached(
    map: &mut MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    from: TileRef,
    to: TileRef,
) -> Option<Vec<TileRef>> {
    if map.total_tiles() <= crate::hpa::HPA_TILE_THRESHOLD {
        return find_path_astar(map, layer, portals, from, to);
    }

    let profile = String::from(layer.profile());
    let global_len = map
        .dirty_tiles
        .get(crate::map::GLOBAL_DIRTY_KEY)
        .map_or(0, Vec::len);

    if let Some(mut graph) = map.hpa_cache.remove(&profile) {
        // Only the global entries this graph has not applied yet (): pending
        // invalidations for other cached profiles must survive this query.
        let consumed = map
            .hpa_dirty_consumed
            .get(&profile)
            .copied()
            .unwrap_or(0)
            .min(global_len);
        let mut dirty: Vec<u32> = Vec::new();
        if let Some(global) = map.dirty_tiles.get(crate::map::GLOBAL_DIRTY_KEY) {
            dirty.extend_from_slice(&global[consumed..]);
        }
        if let Some(profile_dirty) = map.dirty_tiles.get(&profile) {
            dirty.extend_from_slice(profile_dirty);
        }
        // `refresh_tiles` also detects portal-set changes even when no tile is dirty.
        graph.refresh_tiles(map, layer, portals, &dirty);
        map.hpa_dirty_consumed.insert(profile.clone(), global_len);
        map.dirty_tiles.remove(&profile);
        map.hpa_cache.insert(profile.clone(), graph);
    } else {
        // A fresh build reads the current map state, absorbing every pending entry.
        map.hpa_dirty_consumed.insert(profile.clone(), global_len);
        map.hpa_cache
            .insert(profile.clone(), HpaGraph::build(map, layer, portals));
        map.dirty_tiles.remove(&profile);
    }
    trim_consumed_global_dirty(map);

    let graph = map.hpa_cache.get(&profile).unwrap();
    graph.find_path(map, layer, portals, from, to)
}

/// Drop the leading `"__global__"` dirty entries every cached profile has already applied
/// (). Entries not yet consumed by some profile are kept, so no invalidation is lost.
fn trim_consumed_global_dirty(map: &mut MapState) {
    let Some(global) = map.dirty_tiles.get_mut(crate::map::GLOBAL_DIRTY_KEY) else {
        return;
    };
    if global.is_empty() {
        map.dirty_tiles.remove(crate::map::GLOBAL_DIRTY_KEY);
        return;
    }
    let global_len = global.len();
    let mut min_consumed = usize::MAX;
    for profile in map.hpa_cache.keys() {
        let consumed = map
            .hpa_dirty_consumed
            .get(profile)
            .copied()
            .unwrap_or(0)
            .min(global_len);
        min_consumed = min_consumed.min(consumed);
    }
    if min_consumed == usize::MAX || min_consumed == 0 {
        return;
    }
    global.drain(..min_consumed);
    for consumed in map.hpa_dirty_consumed.values_mut() {
        *consumed = consumed.saturating_sub(min_consumed);
    }
    if global.is_empty() {
        map.dirty_tiles.remove(crate::map::GLOBAL_DIRTY_KEY);
    }
}

/// Direct A* shortest path (regardless of map size), with wrap-aware admissible heuristic and
/// one-way `portals`. Costs `O(links²)` once per call for the heuristic, then `O(links)` per
/// expansion.
pub fn find_path_astar(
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
    let links = valid_links(map, layer, portals);
    // The cheapest step on the layer: a lower bound for every grid step, so the straight-line
    // distance in steps is admissible.
    let min_step = min_step_cost(layer);
    let portal = u32::from(layer.portal);
    let guide = guide(map, min_step, portal, &links, to);
    let heuristic = |t: TileRef| {
        guide
            .iter()
            .map(|&(node, d)| lower_bound(map, min_step, t, node).saturating_add(d))
            .min()
            .unwrap_or(0)
    };

    // Portal landings by flat index of their `from` end.
    let mut exits: BTreeMap<u32, Vec<(u32, TileRef)>> = BTreeMap::new();
    for link in &links {
        if let (Ok(fi), Ok(ti)) = (map.index(link.from), map.index(link.to)) {
            exits.entry(fi).or_default().push((ti, link.to));
        }
    }

    let metas = plane_metas(map);
    let total = map.total_tiles() as usize;
    let mut g = vec![u32::MAX; total];
    let mut parent = vec![NO_PARENT; total];
    g[start as usize] = 0;
    // Entries are (f, chebyshev, manhattan, index, g at push). Distance to `to` breaks
    // equal-cost ties in favour of direct paths instead of drifting off-axis by tile index.
    let mut open = BinaryHeap::new();
    let (start_cheb, start_man) = tie_break_dist(map, from, to);
    open.push(Reverse((
        heuristic(from),
        start_cheb,
        start_man,
        start,
        0u32,
    )));
    while let Some(Reverse((_f, _cheb, _man, index, g_here))) = open.pop() {
        if g_here > g[index as usize] {
            continue;
        }
        if index == goal {
            return Some(rebuild(map, &parent, start, goal));
        }
        let here = map.tile_at(index)?;
        let meta = metas[usize::from(here.plane)];
        let (nb, nlen) = neighbours_of(&meta, here.x, here.y);
        for &(nx, ny, ni) in &nb[..nlen] {
            let step = layer.cost_at(ni);
            if step == IMPASSABLE {
                continue;
            }
            let ng = g_here + u32::from(step);
            if ng < g[ni as usize] {
                g[ni as usize] = ng;
                parent[ni as usize] = index;
                let next = TileRef {
                    plane: here.plane,
                    x: nx,
                    y: ny,
                };
                let (cheb, man) = tie_break_dist(map, next, to);
                open.push(Reverse((ng + heuristic(next), cheb, man, ni, ng)));
            }
        }
        if let Some(landings) = exits.get(&index) {
            for &(ni, landing) in landings {
                let ng = g_here + portal;
                if ng < g[ni as usize] {
                    g[ni as usize] = ng;
                    parent[ni as usize] = index;
                    let (cheb, man) = tie_break_dist(map, landing, to);
                    open.push(Reverse((ng + heuristic(landing), cheb, man, ni, ng)));
                }
            }
        }
    }
    None
}

fn rebuild(map: &MapState, parent: &[u32], start: u32, goal: u32) -> Vec<TileRef> {
    let mut indices = vec![goal];
    let mut at = goal;
    while at != start {
        at = parent[at as usize];
        indices.push(at);
    }
    indices.reverse();
    indices.into_iter().filter_map(|i| map.tile_at(i)).collect()
}

/// Cost of walking `path` in order, or `None` if any step is not to a neighbour, enters an
/// impassable tile, or the path is empty. No portals; see `path_cost_with_portals`.
pub fn path_cost(map: &MapState, layer: &CostLayer, path: &[TileRef]) -> Option<u32> {
    path_cost_with_portals(map, layer, &[], path)
}

/// Cost of walking `path` in order, where a step is a neighbour or a usable portal link (a
/// portal step costs the portal cost, a grid step the cost of the tile entered). When both
/// apply, the cheaper is charged, as in the search. `None` if any step is neither, or the path
/// is empty.
pub fn path_cost_with_portals(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    path: &[TileRef],
) -> Option<u32> {
    let (&first, rest) = path.split_first()?;
    map.index(first).ok()?;
    let links = valid_links(map, layer, portals);
    let mut total = 0u32;
    let mut here = first;
    for &next in rest {
        let ni = map.index(next).ok()?;
        let grid = if map.neighbours(here).contains(&next) {
            let c = layer.cost_at(ni);
            (c != IMPASSABLE).then(|| u32::from(c))
        } else {
            None
        };
        let jump = links
            .binary_search(&PortalLink {
                from: here,
                to: next,
            })
            .ok()
            .map(|_| u32::from(layer.portal));
        total += [grid, jump].into_iter().flatten().min()?;
        here = next;
    }
    Some(total)
}
