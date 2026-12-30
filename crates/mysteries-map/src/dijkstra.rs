//! Multi-target Dijkstra maps for AI-wide queries (T-117b, architecture §9 "Search", §14).
//!
//! One reverse Dijkstra pass from a target (or set of targets) computes the exact shortest-path
//! cost and deterministic next step from every tile on the map to the nearest target, handling
//! asymmetric per-tile entry costs, plane wrapping, 0-cost enchanted roads and one-way portal
//! links. Every query then answers in O(1), with costs mathematically identical to A*.
//!
//! `no_std` + `alloc`, integer-only, deterministic tie-breaking by flat tile index.

use alloc::collections::BinaryHeap;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use crate::map::MapState;
use crate::path::{
    neighbours_of, plane_metas, valid_links, CostLayer, PlaneMeta, PortalLink, IMPASSABLE,
};
use crate::plane::TileRef;

const NO_NEXT: u32 = u32::MAX;

/// A goal-distance field computed from one or more target tiles across all planes.
///
/// For any tile `t`, [`cost_from`](Self::cost_from) returns the exact minimum movement cost to
/// reach the closest target in `targets`, matching `min_{g in targets} A*(t, g)`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DijkstraMap {
    dist: Vec<u32>,
    next_hop: Vec<u32>,
    reachable: usize,
}

impl DijkstraMap {
    /// Build a Dijkstra map for a single target with no portals.
    pub fn to_target(map: &MapState, layer: &CostLayer, target: TileRef) -> Self {
        Self::build(map, layer, &[], &[target], None)
    }

    /// Build a Dijkstra map for one or more targets with no portals.
    pub fn to_targets(map: &MapState, layer: &CostLayer, targets: &[TileRef]) -> Self {
        Self::build(map, layer, &[], targets, None)
    }

    /// Build a Dijkstra map to `targets`, allowing one-way `portals` and an optional `max_cost`
    /// ceiling (tiles strictly costlier than `max_cost` are left unreachable).
    pub fn build(
        map: &MapState,
        layer: &CostLayer,
        portals: &[PortalLink],
        targets: &[TileRef],
        max_cost: Option<u32>,
    ) -> Self {
        let total = map.total_tiles() as usize;
        let mut dist = vec![u32::MAX; total];
        let mut next_hop = vec![NO_NEXT; total];
        let metas = plane_metas(map);
        let links = valid_links(map, layer, portals);
        let portal_cost = u32::from(layer.portal_cost());

        // Reverse portal pairs `(to_idx, from_idx)`, sorted by `to_idx`.
        let mut portal_entries: Vec<(u32, u32)> = Vec::with_capacity(links.len());
        for link in &links {
            if let (Ok(fi), Ok(ti)) = (map.index(link.from), map.index(link.to)) {
                portal_entries.push((ti, fi));
            }
        }
        portal_entries.sort_unstable();

        let mut open = BinaryHeap::new();
        let mut reachable = 0usize;
        for &target in targets {
            let Ok(idx) = map.index(target) else {
                continue;
            };
            if layer.cost_at(idx) == IMPASSABLE {
                continue;
            }
            if dist[idx as usize] == u32::MAX {
                dist[idx as usize] = 0;
                next_hop[idx as usize] = idx;
                reachable += 1;
                open.push(Reverse((0u32, idx)));
            }
        }

        let limit = max_cost.unwrap_or(u32::MAX);

        while let Some(Reverse((d, x))) = open.pop() {
            if d > dist[x as usize] {
                continue;
            }
            if d > limit {
                break;
            }
            let Some((meta, gx, gy)) = locate_tile(&metas, x) else {
                continue;
            };

            // A forward grid step `u -> x` enters `x`, so it pays `layer.cost_at(x)`.
            let enter_x = layer.cost_at(x);
            if enter_x != IMPASSABLE {
                let nd = d.saturating_add(u32::from(enter_x));
                if nd <= limit {
                    let (nb, nlen) = neighbours_of(&meta, gx, gy);
                    for &(_ux, _uy, u) in &nb[..nlen] {
                        // Strict `<` guarantees `next_hop` forms a strict DAG rooted at targets,
                        // preventing cycles even on 0-cost enchanted roads.
                        if nd < dist[u as usize] {
                            if dist[u as usize] == u32::MAX {
                                reachable += 1;
                            }
                            dist[u as usize] = nd;
                            next_hop[u as usize] = x;
                            if layer.cost_at(u) != IMPASSABLE {
                                open.push(Reverse((nd, u)));
                            }
                        }
                    }
                }
            }

            // Reverse portal jumps: forward `u -> x` pays `portal_cost`.
            let mut pi = portal_entries.partition_point(|&(ti, _)| ti < x);
            if pi < portal_entries.len() && portal_entries[pi].0 == x {
                let nd = d.saturating_add(portal_cost);
                if nd <= limit {
                    while pi < portal_entries.len() && portal_entries[pi].0 == x {
                        let u = portal_entries[pi].1;
                        if nd < dist[u as usize] {
                            if dist[u as usize] == u32::MAX {
                                reachable += 1;
                            }
                            dist[u as usize] = nd;
                            next_hop[u as usize] = x;
                            if layer.cost_at(u) != IMPASSABLE {
                                open.push(Reverse((nd, u)));
                            }
                        }
                        pi += 1;
                    }
                }
            }
        }

        Self {
            dist,
            next_hop,
            reachable,
        }
    }

    /// Number of tiles that can reach at least one target.
    pub fn reachable_count(&self) -> usize {
        self.reachable
    }

    /// Exact shortest-path cost from flat tile index `index` to the nearest target, or `None` if
    /// unreachable. O(1).
    pub fn cost_at(&self, index: u32) -> Option<u32> {
        let d = *self.dist.get(index as usize)?;
        (d != u32::MAX).then_some(d)
    }

    /// Exact shortest-path cost from `from` to the nearest target, or `None` if unreachable. O(1).
    pub fn cost_from(&self, map: &MapState, from: TileRef) -> Option<u32> {
        let idx = map.index(from).ok()?;
        self.cost_at(idx)
    }

    /// Next tile along an optimal path from `from` toward the nearest target, or `None` if `from`
    /// is unreachable or already at a target (cost 0 with `next_hop == self`).
    pub fn next_step(&self, map: &MapState, from: TileRef) -> Option<TileRef> {
        let idx = map.index(from).ok()?;
        let next = *self.next_hop.get(idx as usize)?;
        if next == NO_NEXT || next == idx {
            return None;
        }
        map.tile_at(next)
    }

    /// Full optimal path from `from` to a nearest target (inclusive of both ends), or `None` if
    /// unreachable.
    pub fn path_from(&self, map: &MapState, from: TileRef) -> Option<Vec<TileRef>> {
        let start = map.index(from).ok()?;
        if self.dist.get(start as usize).copied()? == u32::MAX {
            return None;
        }
        let mut path = vec![from];
        let mut cur = start;
        loop {
            let next = self.next_hop[cur as usize];
            if next == NO_NEXT || next == cur {
                break;
            }
            path.push(map.tile_at(next)?);
            cur = next;
        }
        Some(path)
    }

    /// Among `sources`, returns the tile with the lowest cost to any target (ties broken by
    /// earliest flat tile index, then input order), in O(|sources|).
    pub fn best_from(&self, map: &MapState, sources: &[TileRef]) -> Option<(TileRef, u32)> {
        let mut best: Option<(u32, u32, TileRef)> = None;
        for &src in sources {
            let Ok(idx) = map.index(src) else {
                continue;
            };
            let Some(cost) = self.cost_at(idx) else {
                continue;
            };
            if best.is_none_or(|(bc, bi, _)| (cost, idx) < (bc, bi)) {
                best = Some((cost, idx, src));
            }
        }
        best.map(|(cost, _, tile)| (tile, cost))
    }
}

fn locate_tile(metas: &[PlaneMeta], index: u32) -> Option<(PlaneMeta, u16, u16)> {
    for &meta in metas {
        let tiles = u32::from(meta.width) * u32::from(meta.height);
        if index >= meta.offset && index < meta.offset + tiles {
            let local = index - meta.offset;
            let w = u32::from(meta.width);
            return Some((meta, (local % w) as u16, (local / w) as u16));
        }
    }
    None
}
