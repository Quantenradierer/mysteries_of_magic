//! The `base` map generator (T-058, architecture §9, WLD-22, WLD-23, design, design).
//!
//! Three steps run on every plane, in the order WLD-23 gives: landmasses, base terrain, climate
//! terrain. Each step runs over all planes before the next starts. Draws come only from the
//! `mapgen` stream. Terrain codes and weights come from the caller's `BaseTables`,
//! which the caller reads from content; no table is written here.

use alloc::string::{String, ToString};
use alloc::vec;
use alloc::vec::Vec;

use mysteries_core::Tx;
use mysteries_map::{LayerKey, PlaneDef, TileRef};
use mysteries_rules::Rules;
use schemars::JsonSchema;
use serde::Deserialize;
use serde_json::Value;

use crate::mapgen::{GenError, MapGenerator, MAPGEN_STREAM};

/// Step names, in the order they run (WLD-23). `BaseGenerator::steps` returns them.
pub const STEP_LANDMASSES: &str = "landmasses";
pub const STEP_BASE_TERRAIN: &str = "base terrain";
pub const STEP_CLIMATE_TERRAIN: &str = "climate terrain";
pub const STEPS: [&str; 3] = [STEP_LANDMASSES, STEP_BASE_TERRAIN, STEP_CLIMATE_TERRAIN];

/// Key of the one `mapgen` stream.
const MAPGEN_KEY: u64 = 0;
/// Orthogonal neighbor offsets.
const ORTHO: [(i32, i32); 4] = [(0, -1), (1, 0), (0, 1), (-1, 0)];
/// Eight-way neighbor offsets.
const EIGHT: [(i32, i32); 8] = [
    (-1, -1),
    (0, -1),
    (1, -1),
    (-1, 0),
    (1, 0),
    (-1, 1),
    (0, 1),
    (1, 1),
];

/// Parameters of the `base` generator: the land share of every plane, in percent, from the
/// setup's land size (`SetupPlan::land_pct`, SET-04, ruleConstants `landSmallPct` and friends).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct BaseParams {
    /// Land share of each plane, 1 to 100 per cent of its squares.
    pub land_pct: u8,
}

/// The terrain tables the steps read. Codes are the map's terrain codes; weights are
/// relative draws. The caller fills them from content.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct BaseTables {
    /// The ocean code. Ocean is never a land terrain.
    pub ocean: u8,
    /// Base terrain: each land square takes one code drawn by weight.
    pub base: Vec<(u8, u32)>,
    /// Climate terrain for polar land squares, by weight. Empty means no climate terrain.
    pub polar: Vec<(u8, u32)>,
    /// A polar land square takes climate terrain when a draw of 1 to 100 is at most this.
    pub polar_pct: u8,
    /// Rows from the top and bottom edge that count as polar.
    pub polar_rows: u16,
    /// Most squares of each code per plane. Extra squares take the first base terrain.
    pub caps: Vec<(u8, u32)>,
}

/// The `base` generator. Build it with `new`, which checks the tables.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BaseGenerator {
    tables: BaseTables,
}

fn weights_ok(list: &[(u8, u32)], ocean: u8) -> bool {
    list.iter().all(|&(code, w)| code != ocean && w > 0)
}

fn total_weight(list: &[(u8, u32)]) -> Option<u32> {
    list.iter()
        .try_fold(0u32, |sum, &(_, w)| sum.checked_add(w))
}

/// The code a weighted draw picks, for a draw in `1..=total`.
fn pick(list: &[(u8, u32)], mut draw: u32) -> u8 {
    for &(code, weight) in list {
        if draw <= weight {
            return code;
        }
        draw -= weight;
    }
    list.last().map_or(0, |&(code, _)| code)
}

impl BaseGenerator {
    /// Checks the tables: base terrain is not empty, every weight is above zero, no table names
    /// the ocean code, and the polar chance is a percentage.
    pub fn new(tables: BaseTables) -> Result<Self, GenError> {
        let ok = !tables.base.is_empty()
            && weights_ok(&tables.base, tables.ocean)
            && weights_ok(&tables.polar, tables.ocean)
            && tables.caps.iter().all(|&(code, _)| code != tables.ocean)
            && tables.polar_pct <= 100
            && total_weight(&tables.base).is_some()
            && total_weight(&tables.polar).is_some();
        if !ok {
            return Err(GenError::Terrains);
        }
        Ok(Self { tables })
    }

    /// Runs the three steps and returns their names in the order they ran. `progress` gets
    /// percent values that never go back and end at 100.
    pub fn steps(
        &self,
        params: &Value,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<Vec<&'static str>, GenError> {
        let p = BaseParams::deserialize(params).map_err(|e| GenError::Params(e.to_string()))?;
        if p.land_pct == 0 || p.land_pct > 100 {
            return Err(GenError::Params(String::from("landPct must be 1 to 100")));
        }
        let planes: Vec<PlaneDef> = tx.state().map.planes.clone();
        let mut land = vec![false; tx.state().map.total_tiles() as usize];
        let mut log = Vec::with_capacity(STEPS.len());

        progress(0);
        log.push(STEP_LANDMASSES);
        for plane in &planes {
            self.landmass(plane, p.land_pct, tx, &mut land)?;
        }
        progress(33);

        log.push(STEP_BASE_TERRAIN);
        for plane in &planes {
            self.base_terrain(plane, tx, &land)?;
        }
        progress(66);

        log.push(STEP_CLIMATE_TERRAIN);
        for plane in &planes {
            self.climate_terrain(plane, tx)?;
        }
        progress(100);
        Ok(log)
    }

    /// Fills the plane with ocean, then grows spaced continents and a few minor islands to reach
    /// the land share with organic coastlines. Each land square is marked in `land` and written
    /// with the first base code until step two.
    fn landmass(
        &self,
        plane: &PlaneDef,
        land_pct: u8,
        tx: &mut Tx,
        land: &mut [bool],
    ) -> Result<(), GenError> {
        let ocean = u32::from(self.tables.ocean);
        let first = u32::from(self.tables.base[0].0);
        let width = usize::from(plane.width);
        let height = usize::from(plane.height);
        let tiles = plane.tiles() as usize;
        let target = (plane.tiles() * u32::from(land_pct) / 100).min(plane.tiles());

        let mut local_land = vec![false; tiles];
        let mut count = 0u32;

        if target == plane.tiles() {
            local_land.fill(true);
        } else if target > 0 {
            let base_continents = (plane.tiles() / 750).clamp(2, 5);
            let jitter = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 2) - 1;
            let n_continents =
                ((base_continents + jitter) as usize).min((target as usize / 12).max(1));

            let island_target = if target >= 80 && u32::from(land_pct) < 70 {
                (target / 8).min(60 * (plane.tiles() / 2400).max(1))
            } else {
                0
            };
            let continent_target = target - island_target;

            let margin_y = if !plane.wrap_y && height >= 8 {
                (height / 8).min(3)
            } else {
                0
            };
            let y_span = (height - 2 * margin_y).max(1) as u32;

            // Place continent seeds with best-of-16 spacing so continents spread across oceans.
            let mut centers: Vec<(u16, u16)> = Vec::with_capacity(n_continents);
            for _ in 0..n_continents {
                let mut best = (0u16, margin_y as u16);
                let mut best_dist = 0u32;
                for k in 0..16 {
                    let cx =
                        (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width)) - 1) as u16;
                    let cy = (margin_y as u32 + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, y_span) - 1)
                        as u16;
                    let min_d = centers
                        .iter()
                        .map(|&c| wrap_dist_sq(plane, (cx, cy), c))
                        .min()
                        .unwrap_or(u32::MAX);
                    if k == 0 || min_d > best_dist {
                        best = (cx, cy);
                        best_dist = min_d;
                    }
                }
                centers.push(best);
            }

            // Proportional land budgets per continent.
            let mut weights: Vec<u32> = Vec::with_capacity(n_continents);
            let mut w_sum = 0u32;
            for _ in 0..n_continents {
                let w = 1 + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4);
                weights.push(w);
                w_sum += w;
            }
            let mut assigned_c = 0u32;
            for (ci, &(cx, cy)) in centers.iter().enumerate() {
                let c_target = if ci + 1 == n_continents {
                    continent_target.saturating_sub(assigned_c)
                } else {
                    let share = continent_target * weights[ci] / w_sum.max(1);
                    assigned_c += share;
                    share
                };
                if c_target == 0 || count >= target {
                    continue;
                }
                grow_continent(
                    plane,
                    (cx, cy),
                    c_target,
                    target,
                    tx,
                    &mut local_land,
                    &mut count,
                );
            }

            // Grow a few smaller islands in open ocean.
            if island_target > 0 && count < target {
                let n_islands = (1 + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 3)) as usize;
                let per_island = (island_target / n_islands as u32).max(4);
                for _ in 0..n_islands {
                    if count >= target {
                        break;
                    }
                    let mut best_idx = None;
                    let mut best_score = 0u32;
                    for _ in 0..16 {
                        let ix = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.width))
                            - 1) as usize;
                        let iy = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, u32::from(plane.height))
                            - 1) as usize;
                        let idx = iy * width + ix;
                        if local_land[idx] {
                            continue;
                        }
                        // Prefer ocean tiles not immediately touching existing land.
                        let near_land = EIGHT
                            .iter()
                            .filter_map(|&(dx, dy)| step_idx(plane, idx, dx, dy))
                            .filter(|&n| local_land[n])
                            .count() as u32;
                        let score = 9 - near_land;
                        if best_idx.is_none() || score > best_score {
                            best_idx = Some(idx);
                            best_score = score;
                            if near_land == 0 {
                                break;
                            }
                        }
                    }
                    if let Some(seed_idx) = best_idx {
                        grow_frontier_patch(
                            plane,
                            seed_idx,
                            per_island.min(target - count),
                            tx,
                            &mut local_land,
                            &mut count,
                        );
                    }
                }
            }

            // Smooth 1-tile pinholes and isolated 1-tile specks.
            if tiles >= 100 && target >= 20 && target + 20 <= plane.tiles() {
                let prev = local_land.clone();
                for idx in 0..tiles {
                    let n8 = EIGHT
                        .iter()
                        .filter_map(|&(dx, dy)| step_idx(plane, idx, dx, dy))
                        .filter(|&n| prev[n])
                        .count();
                    if !prev[idx] && n8 >= 6 {
                        local_land[idx] = true;
                        count += 1;
                    } else if prev[idx] && n8 <= 1 {
                        local_land[idx] = false;
                        count -= 1;
                    }
                }
            }

            // Adjust along existing coastlines to hit `target` exactly.
            adjust_to_target(plane, target, tx, &mut local_land, &mut count);

            // Eliminate any 1-tile specks left by trimming and reattach their budget to coasts.
            if tiles >= 100 && target >= 10 {
                let mut removed = 0u32;
                for idx in 0..tiles {
                    if local_land[idx]
                        && !ORTHO
                            .iter()
                            .filter_map(|&(dx, dy)| step_idx(plane, idx, dx, dy))
                            .any(|n| local_land[n])
                    {
                        local_land[idx] = false;
                        count -= 1;
                        removed += 1;
                    }
                }
                if removed > 0 {
                    adjust_to_target(plane, target, tx, &mut local_land, &mut count);
                }
            }
        }

        let offset = tx
            .state()
            .map
            .offset(plane.id)
            .ok_or(GenError::Unreachable)? as usize;
        for (i, &is_land) in local_land.iter().enumerate() {
            land[offset + i] = is_land;
            tx.set_tile(
                tile_of(plane, i as u32),
                LayerKey::Terrain,
                if is_land { first } else { ocean },
            )?;
        }
        Ok(())
    }

    /// Draws coherent terrain regions for land squares by weight.
    fn base_terrain(&self, plane: &PlaneDef, tx: &mut Tx, land: &[bool]) -> Result<(), GenError> {
        let total = total_weight(&self.tables.base).unwrap_or(1);
        let tiles = plane.tiles() as usize;
        let offset = tx
            .state()
            .map
            .offset(plane.id)
            .ok_or(GenError::Unreachable)? as usize;
        let mut assigned = vec![false; tiles];
        for i in 0..tiles {
            if !land[offset + i] {
                assigned[i] = true;
            }
        }
        let mut frontier: Vec<usize> = Vec::new();
        for i in 0..tiles {
            if assigned[i] {
                continue;
            }
            let code = pick(
                &self.tables.base,
                tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, total),
            );
            let patch_target = 2 + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 6);
            assigned[i] = true;
            tx.set_tile(tile_of(plane, i as u32), LayerKey::Terrain, u32::from(code))?;
            let mut written = 1u32;
            frontier.clear();
            for &(dx, dy) in &ORTHO {
                if let Some(n) = step_idx(plane, i, dx, dy) {
                    if !assigned[n] {
                        frontier.push(n);
                    }
                }
            }
            while written < patch_target && !frontier.is_empty() {
                let pick_i =
                    (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, frontier.len() as u32) - 1) as usize;
                let cur = frontier.swap_remove(pick_i);
                if assigned[cur] {
                    continue;
                }
                assigned[cur] = true;
                tx.set_tile(
                    tile_of(plane, cur as u32),
                    LayerKey::Terrain,
                    u32::from(code),
                )?;
                written += 1;
                for &(dx, dy) in &ORTHO {
                    if let Some(n) = step_idx(plane, cur, dx, dy) {
                        if !assigned[n] {
                            frontier.push(n);
                        }
                    }
                }
            }
        }
        Ok(())
    }

    /// Polar land squares take climate terrain on a 1 to 100 draw. Then each capped code is cut
    /// to its cap, the extra squares taking the first base terrain.
    fn climate_terrain(&self, plane: &PlaneDef, tx: &mut Tx) -> Result<(), GenError> {
        let rows = u32::from(self.tables.polar_rows);
        let height = u32::from(plane.height);
        let polar_total = total_weight(&self.tables.polar).unwrap_or(0);
        for i in 0..plane.tiles() {
            let y = i / u32::from(plane.width);
            let polar = y < rows || y + rows >= height;
            if !polar || polar_total == 0 {
                continue;
            }
            let index = plane_index(tx, plane, i)?;
            if tx.state().map.get(LayerKey::Terrain, index) == Some(u32::from(self.tables.ocean)) {
                continue;
            }
            if tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 100) > u32::from(self.tables.polar_pct) {
                continue;
            }
            let code = pick(
                &self.tables.polar,
                tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, polar_total),
            );
            tx.set_tile(tile_of(plane, i), LayerKey::Terrain, u32::from(code))?;
        }
        let fallback = u32::from(self.tables.base[0].0);
        for &(code, max) in &self.tables.caps {
            let mut seen = 0u32;
            for i in 0..plane.tiles() {
                let index = plane_index(tx, plane, i)?;
                if tx.state().map.get(LayerKey::Terrain, index) != Some(u32::from(code)) {
                    continue;
                }
                seen += 1;
                if seen > max {
                    tx.set_tile(tile_of(plane, i), LayerKey::Terrain, fallback)?;
                }
            }
        }
        Ok(())
    }
}

/// The square `i` of `plane`, counted row by row from the plane's first square.
fn tile_of(plane: &PlaneDef, i: u32) -> TileRef {
    TileRef {
        plane: plane.id,
        x: (i % u32::from(plane.width)) as u16,
        y: (i / u32::from(plane.width)) as u16,
    }
}

/// Steps from `idx` by `(dx, dy)` respecting the plane's wrapping rules.
fn step_idx(plane: &PlaneDef, idx: usize, dx: i32, dy: i32) -> Option<usize> {
    let w = i32::from(plane.width);
    let h = i32::from(plane.height);
    let mut x = (idx % usize::from(plane.width)) as i32 + dx;
    let mut y = (idx / usize::from(plane.width)) as i32 + dy;
    if plane.wrap_x {
        x = x.rem_euclid(w);
    } else if x < 0 || x >= w {
        return None;
    }
    if plane.wrap_y {
        y = y.rem_euclid(h);
    } else if y < 0 || y >= h {
        return None;
    }
    Some((y as usize) * usize::from(plane.width) + (x as usize))
}

/// Squared distance between two tiles, accounting for plane wrapping.
fn wrap_dist_sq(plane: &PlaneDef, a: (u16, u16), b: (u16, u16)) -> u32 {
    let mut dx = u32::from(a.0.abs_diff(b.0));
    if plane.wrap_x {
        dx = dx.min(u32::from(plane.width) - dx);
    }
    let mut dy = u32::from(a.1.abs_diff(b.1));
    if plane.wrap_y {
        dy = dy.min(u32::from(plane.height) - dy);
    }
    dx * dx + dy * dy
}

/// Grows one continent from `center` using branching random walks plus coastal accretion.
fn grow_continent(
    plane: &PlaneDef,
    center: (u16, u16),
    c_target: u32,
    plane_target: u32,
    tx: &mut Tx,
    local_land: &mut [bool],
    count: &mut u32,
) {
    let width = usize::from(plane.width);
    let seed_idx = usize::from(center.1) * width + usize::from(center.0);
    let mut added = 0u32;
    let mut frontier: Vec<usize> = Vec::new();
    let push_neighbors = |idx: usize, local_land: &[bool], frontier: &mut Vec<usize>| {
        for &(dx, dy) in &ORTHO {
            if let Some(n) = step_idx(plane, idx, dx, dy) {
                if !local_land[n] {
                    frontier.push(n);
                }
            }
        }
    };

    for dy in -1..=1 {
        for dx in -1..=1 {
            if added >= c_target || *count >= plane_target {
                break;
            }
            if let Some(n) = step_idx(plane, seed_idx, dx, dy) {
                if !local_land[n] {
                    local_land[n] = true;
                    *count += 1;
                    added += 1;
                    push_neighbors(n, local_land, &mut frontier);
                }
            }
        }
    }

    let arms = 2 + tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 2);
    let arm_steps = (c_target / (arms * 4)).clamp(2, 14);
    for _ in 0..arms {
        if added >= c_target || *count >= plane_target {
            break;
        }
        let bias = ORTHO[(tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4) - 1) as usize];
        let mut cur = seed_idx;
        for _ in 0..arm_steps {
            if added >= c_target || *count >= plane_target {
                break;
            }
            if !local_land[cur] {
                local_land[cur] = true;
                *count += 1;
                added += 1;
                push_neighbors(cur, local_land, &mut frontier);
            }
            // Stamp 1-2 orthogonal neighbors for body width rather than 1-tile filaments.
            let brush = tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 2);
            for _ in 0..brush {
                if added >= c_target || *count >= plane_target {
                    break;
                }
                let (dx, dy) = ORTHO[(tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4) - 1) as usize];
                if let Some(n) = step_idx(plane, cur, dx, dy) {
                    if !local_land[n] {
                        local_land[n] = true;
                        *count += 1;
                        added += 1;
                        push_neighbors(n, local_land, &mut frontier);
                    }
                }
            }
            let (dx, dy) = if tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 2) == 1 {
                bias
            } else {
                ORTHO[(tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, 4) - 1) as usize]
            };
            if let Some(next) = step_idx(plane, cur, dx, dy) {
                cur = next;
            }
        }
    }

    // Fill remaining continent budget along its coastal frontier.
    while added < c_target && *count < plane_target && !frontier.is_empty() {
        let pick_i = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, frontier.len() as u32) - 1) as usize;
        let idx = frontier.swap_remove(pick_i);
        if local_land[idx] {
            continue;
        }
        local_land[idx] = true;
        *count += 1;
        added += 1;
        push_neighbors(idx, local_land, &mut frontier);
    }
}

/// Grows a compact island patch of up to `budget` tiles from `seed_idx`.
fn grow_frontier_patch(
    plane: &PlaneDef,
    seed_idx: usize,
    budget: u32,
    tx: &mut Tx,
    local_land: &mut [bool],
    count: &mut u32,
) {
    if budget == 0 || local_land[seed_idx] {
        return;
    }
    local_land[seed_idx] = true;
    *count += 1;
    let mut added = 1u32;
    let mut frontier: Vec<usize> = Vec::new();
    for &(dx, dy) in &ORTHO {
        if let Some(n) = step_idx(plane, seed_idx, dx, dy) {
            if !local_land[n] {
                frontier.push(n);
            }
        }
    }
    while added < budget && !frontier.is_empty() {
        let pick_i = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, frontier.len() as u32) - 1) as usize;
        let idx = frontier.swap_remove(pick_i);
        if local_land[idx] {
            continue;
        }
        local_land[idx] = true;
        *count += 1;
        added += 1;
        for &(dx, dy) in &ORTHO {
            if let Some(n) = step_idx(plane, idx, dx, dy) {
                if !local_land[n] {
                    frontier.push(n);
                }
            }
        }
    }
}

/// Expands or trims along existing coastlines so the plane hits `target` land tiles.
fn adjust_to_target(
    plane: &PlaneDef,
    target: u32,
    tx: &mut Tx,
    local_land: &mut [bool],
    count: &mut u32,
) {
    let tiles = local_land.len();
    if *count < target {
        let mut in_frontier = vec![false; tiles];
        let mut frontier: Vec<usize> = Vec::new();
        for idx in 0..tiles {
            if !local_land[idx]
                && ORTHO
                    .iter()
                    .filter_map(|&(dx, dy)| step_idx(plane, idx, dx, dy))
                    .any(|n| local_land[n])
            {
                in_frontier[idx] = true;
                frontier.push(idx);
            }
        }
        while *count < target {
            if frontier.is_empty() {
                if let Some(any_ocean) = local_land.iter().position(|&l| !l) {
                    in_frontier[any_ocean] = true;
                    frontier.push(any_ocean);
                } else {
                    break;
                }
            }
            let pick_i =
                (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, frontier.len() as u32) - 1) as usize;
            let idx = frontier.swap_remove(pick_i);
            if local_land[idx] {
                continue;
            }
            local_land[idx] = true;
            *count += 1;
            for &(dx, dy) in &ORTHO {
                if let Some(n) = step_idx(plane, idx, dx, dy) {
                    if !local_land[n] && !in_frontier[n] {
                        in_frontier[n] = true;
                        frontier.push(n);
                    }
                }
            }
        }
    } else if *count > target {
        let mut in_coast = vec![false; tiles];
        let mut coast: Vec<usize> = Vec::new();
        for idx in 0..tiles {
            if local_land[idx]
                && ORTHO
                    .iter()
                    .filter_map(|&(dx, dy)| step_idx(plane, idx, dx, dy))
                    .any(|n| !local_land[n])
            {
                in_coast[idx] = true;
                coast.push(idx);
            }
        }
        while *count > target {
            if coast.is_empty() {
                if let Some(any_land) = local_land.iter().position(|&l| l) {
                    in_coast[any_land] = true;
                    coast.push(any_land);
                } else {
                    break;
                }
            }
            let pick_i = (tx.draw_die(MAPGEN_STREAM, MAPGEN_KEY, coast.len() as u32) - 1) as usize;
            let idx = coast.swap_remove(pick_i);
            if !local_land[idx] {
                continue;
            }
            local_land[idx] = false;
            *count -= 1;
            for &(dx, dy) in &ORTHO {
                if let Some(n) = step_idx(plane, idx, dx, dy) {
                    if local_land[n] && !in_coast[n] {
                        in_coast[n] = true;
                        coast.push(n);
                    }
                }
            }
        }
    }
}

/// The global map index of square `i` of `plane`.
fn plane_index(tx: &Tx, plane: &PlaneDef, i: u32) -> Result<u32, GenError> {
    let offset = tx
        .state()
        .map
        .offset(plane.id)
        .ok_or(GenError::Unreachable)?;
    Ok(offset + i)
}

impl MapGenerator for BaseGenerator {
    fn id(&self) -> &'static str {
        "base"
    }

    fn params_schema(&self) -> schemars::Schema {
        schemars::schema_for!(BaseParams)
    }

    fn generate(
        &self,
        params: &Value,
        _rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<(), GenError> {
        self.steps(params, tx, progress).map(|_| ())
    }

    fn generate_steps(
        &self,
        params: &Value,
        _rules: &Rules,
        tx: &mut Tx,
        progress: &mut dyn FnMut(u8),
    ) -> Result<Vec<&'static str>, GenError> {
        self.steps(params, tx, progress)
    }
}
