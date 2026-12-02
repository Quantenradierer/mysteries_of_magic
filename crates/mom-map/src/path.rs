//! Movement costs and shortest paths (architecture §9, WLD-06).
//!
//! Costs are in half movement points, one `u8` per terrain per profile. A `CostLayer` is the
//! derived per-tile cost of one profile, rebuilt from terrain or refreshed on the tiles a patch
//! touched. Search is A* over the eight neighbours, with a wrap-aware heuristic. Ties are broken
//! by flat tile index, so the same inputs always give the same path. Portal edges come later
//! (T-012a).

use alloc::collections::{BTreeMap, BinaryHeap};
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use crate::map::MapState;
use crate::plane::TileRef;

/// A cost no unit can pay: the tile is closed to the profile.
pub const IMPASSABLE: u8 = u8::MAX;

/// Movement costs by profile key and terrain, in half points. Terrain not set is impassable.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CostTable {
    profiles: BTreeMap<String, Vec<u8>>,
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
}

/// The cost of entering each tile for one profile, indexed as `MapState` indexes tiles.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CostLayer {
    profile: String,
    costs: Vec<u8>,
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

/// Shortest path from `from` to `to` for the layer's profile, as the list of tiles including
/// both ends. `None` if the goal is unreachable or closed to the profile.
pub fn find_path(
    map: &MapState,
    layer: &CostLayer,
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
    // The cheapest step on the layer: a lower bound for every grid step, so the straight-line
    // distance in steps is admissible.
    let min_step = layer
        .costs
        .iter()
        .copied()
        .filter(|&c| c != IMPASSABLE)
        .min()
        .map_or(0, u32::from);
    let heuristic = |t: TileRef| lower_bound(map, min_step, t, to);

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
        for next in map.neighbours(here) {
            let Ok(ni) = map.index(next) else { continue };
            let step = layer.cost_at(ni);
            if step == IMPASSABLE {
                continue;
            }
            let ng = g_here + u32::from(step);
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
/// impassable tile, or the path is empty.
pub fn path_cost(map: &MapState, layer: &CostLayer, path: &[TileRef]) -> Option<u32> {
    let (&first, rest) = path.split_first()?;
    map.index(first).ok()?;
    let mut total = 0u32;
    let mut here = first;
    for &next in rest {
        if !map.neighbours(here).contains(&next) {
            return None;
        }
        let step = layer.cost_at(map.index(next).ok()?);
        if step == IMPASSABLE {
            return None;
        }
        total += u32::from(step);
        here = next;
    }
    Some(total)
}
