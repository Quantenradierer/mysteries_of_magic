//! Movement costs and shortest paths (architecture §9, WLD-06, WLD-19).
//!
//! Costs are in half movement points, one `u8` per terrain per profile. A `CostLayer` is the
//! derived per-tile cost of one profile, rebuilt from terrain or refreshed on the tiles a patch
//! touched. Search is A* over the eight neighbours plus portal links, with an admissible
//! heuristic that routes through the portal ends. Ties are broken by flat tile index, so the same
//! inputs always give the same path. Portal links are passed in by the caller; this module reads
//! no sites (ADR-0080, ADR-0240).

use alloc::collections::{BTreeMap, BinaryHeap};
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use serde::{Deserialize, Serialize};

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
        let costs = map
            .terrain
            .iter()
            .map(|&terrain| table.cost(profile, terrain))
            .collect();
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

    /// Cost of entering the tile at `index`; `IMPASSABLE` if off the layer.
    pub fn cost_at(&self, index: u32) -> u8 {
        self.costs
            .get(index as usize)
            .copied()
            .unwrap_or(IMPASSABLE)
    }
}

const NO_PARENT: u32 = u32::MAX;

/// Lower bound on the cost from `a` to `b` in half points. Zero across planes.
fn lower_bound(map: &MapState, min_step: u32, a: TileRef, b: TileRef) -> u32 {
    let Some(plane) = map.plane(a.plane) else {
        return 0;
    };
    if a.plane != b.plane {
        return 0;
    }
    let axis = |p: u16, q: u16, size: u16, wrap: bool| {
        let d = u32::from(p.abs_diff(q));
        if wrap {
            d.min(u32::from(size) - d)
        } else {
            d
        }
    };
    let dx = axis(a.x, b.x, plane.width, plane.wrap_x);
    let dy = axis(a.y, b.y, plane.height, plane.wrap_y);
    dx.max(dy) * min_step
}

/// The portal links this layer can use: the profile has a portal cost, both ends are on the
/// map, and the landing tile is one the profile can enter. Sorted and without duplicates, so
/// the result does not depend on the caller's order.
fn valid_links(map: &MapState, layer: &CostLayer, portals: &[PortalLink]) -> Vec<PortalLink> {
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
fn guide(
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
/// cost. Costs `O(links²)` once per call for the heuristic, then `O(links)` per expansion.
pub fn find_path_with_portals(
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
    let min_step = layer
        .costs
        .iter()
        .copied()
        .filter(|&c| c != IMPASSABLE)
        .min()
        .map_or(0, u32::from);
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

    let total = map.total_tiles() as usize;
    let mut g = vec![u32::MAX; total];
    let mut parent = vec![NO_PARENT; total];
    g[start as usize] = 0;
    // Entries are (f, index, g at push). The index breaks ties.
    let mut open = BinaryHeap::new();
    open.push(Reverse((heuristic(from), start, 0u32)));
    while let Some(Reverse((_f, index, g_here))) = open.pop() {
        if g_here > g[index as usize] {
            continue;
        }
        if index == goal {
            return Some(rebuild(map, &parent, start, goal));
        }
        let here = map.tile_at(index)?;
        // Moves out of `here` as (landing index, landing tile, step cost).
        let mut moves: Vec<(u32, TileRef, u32)> = Vec::new();
        for next in map.neighbours(here) {
            let Ok(ni) = map.index(next) else { continue };
            let step = layer.cost_at(ni);
            if step != IMPASSABLE {
                moves.push((ni, next, u32::from(step)));
            }
        }
        if let Some(landings) = exits.get(&index) {
            for &(ni, landing) in landings {
                moves.push((ni, landing, portal));
            }
        }
        for (ni, next, step) in moves {
            let ng = g_here + step;
            if ng < g[ni as usize] {
                g[ni as usize] = ng;
                parent[ni as usize] = index;
                open.push(Reverse((ng + heuristic(next), ni, ng)));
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
