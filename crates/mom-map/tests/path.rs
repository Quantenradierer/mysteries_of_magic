//! T-012 tests: movement costs in half points (AT-WLD-05), A* with wrap, and the same path
//! natively and in WASM (pinned hash, see `tests/wasm.rs`).

mod common;

use common::*;
use mom_map::path::{find_path, path_cost, CostLayer, IMPASSABLE};
use mom_map::{MapState, TileRef};

#[test]
fn at_wld_05_walking_unit_pays_one_two_three_mp_by_terrain() {
    let mut map = grass_map(10, 10, false);
    set_terrain(&mut map, t(0, 1, 0), FOREST);
    set_terrain(&mut map, t(0, 2, 0), MOUNTAIN);
    let layer = CostLayer::build(&map, &table(), WALK);
    // Grass, forest, mountain: 1 MP = 2 half points, 2 MP = 4, 3 MP = 6.
    assert_eq!(path_cost(&map, &layer, &[t(0, 0, 0), t(0, 0, 1)]), Some(2));
    assert_eq!(path_cost(&map, &layer, &[t(0, 0, 0), t(0, 1, 0)]), Some(4));
    assert_eq!(path_cost(&map, &layer, &[t(0, 1, 0), t(0, 2, 0)]), Some(6));
}

#[test]
fn forester_profile_pays_one_mp_in_forest() {
    let mut map = grass_map(10, 10, false);
    set_terrain(&mut map, t(0, 1, 0), FOREST);
    let c = table();
    let walk = CostLayer::build(&map, &c, WALK);
    let forester = CostLayer::build(&map, &c, FOREST_WALK);
    let step = [t(0, 0, 0), t(0, 1, 0)];
    assert_eq!(path_cost(&map, &walk, &step), Some(4));
    assert_eq!(path_cost(&map, &forester, &step), Some(2));
}

#[test]
fn an_impassable_tile_a_jump_or_an_empty_path_is_not_a_valid_path() {
    let mut map = grass_map(10, 10, false);
    set_terrain(&mut map, t(0, 1, 0), OCEAN);
    let layer = CostLayer::build(&map, &table(), WALK);
    assert_eq!(layer.cost_at(map.index(t(0, 1, 0)).unwrap()), IMPASSABLE);
    assert_eq!(path_cost(&map, &layer, &[t(0, 0, 0), t(0, 1, 0)]), None);
    assert_eq!(path_cost(&map, &layer, &[t(0, 0, 0), t(0, 0, 2)]), None);
    assert_eq!(path_cost(&map, &layer, &[]), None);
}

#[test]
fn straight_line_on_grass_costs_two_per_step() {
    let map = grass_map(10, 10, false);
    let layer = CostLayer::build(&map, &table(), WALK);
    let path = find_path(&map, &layer, t(0, 0, 0), t(0, 3, 0)).unwrap();
    assert_eq!(path, vec![t(0, 0, 0), t(0, 1, 0), t(0, 2, 0), t(0, 3, 0)]);
    assert_eq!(path_cost(&map, &layer, &path), Some(6));
}

#[test]
fn the_search_goes_round_a_wall_and_pays_for_every_step() {
    // A wall of ocean (closed to walking) on column 3, rows 0..=5; the only gap is row 6.
    // Twelve steps are needed (six to reach the gap, six back up), each onto grass: 24 half
    // points.
    let mut map = grass_map(7, 7, false);
    for y in 0..6 {
        set_terrain(&mut map, t(0, 3, y), OCEAN);
    }
    let layer = CostLayer::build(&map, &table(), WALK);
    let path = find_path(&map, &layer, t(0, 0, 0), t(0, 6, 0)).unwrap();
    assert_eq!(path.len(), 13);
    assert!(path.iter().all(|tile| tile.x != 3 || tile.y == 6));
    assert_eq!(path_cost(&map, &layer, &path), Some(24));
}

#[test]
fn an_unreachable_goal_has_no_path() {
    let mut map = grass_map(5, 5, false);
    for y in 0..5 {
        set_terrain(&mut map, t(0, 2, y), OCEAN);
    }
    let layer = CostLayer::build(&map, &table(), WALK);
    assert_eq!(find_path(&map, &layer, t(0, 0, 0), t(0, 4, 0)), None);
}

#[test]
fn a_path_wraps_across_the_seam_when_the_plane_wraps() {
    let map = grass_map(60, 40, true);
    let layer = CostLayer::build(&map, &table(), WALK);
    let path = find_path(&map, &layer, t(0, 59, 0), t(0, 1, 0)).unwrap();
    assert_eq!(path, vec![t(0, 59, 0), t(0, 0, 0), t(0, 1, 0)]);
}

#[test]
fn refreshing_touched_tiles_matches_a_full_rebuild() {
    let mut map = grass_map(8, 8, false);
    let c = table();
    let mut layer = CostLayer::build(&map, &c, WALK);
    let i = map.index(t(0, 4, 4)).unwrap();
    set_terrain(&mut map, t(0, 4, 4), MOUNTAIN);
    layer.refresh(&map, &c, &[i]);
    assert_eq!(layer, CostLayer::build(&map, &c, WALK));
    assert_eq!(layer.cost_at(i), 6);
}

#[test]
fn a_seeded_random_map_gives_a_pinned_path_hash() {
    let (map, layer) = random_map(0x5EED_0012);
    let path = find_path(&map, &layer, t(0, 0, 0), t(0, 10, 6)).unwrap();
    assert_eq!(path_hash(&path), PINNED_PATH_HASH);
}

/// Brute-force Dijkstra over the same moves, with no heuristic. A* must find the same optimal
/// cost on random maps.
fn dijkstra_cost(map: &MapState, layer: &CostLayer, from: TileRef, to: TileRef) -> Option<u32> {
    let n = map.total_tiles() as usize;
    let mut dist = vec![u32::MAX; n];
    let mut done = vec![false; n];
    dist[map.index(from).unwrap() as usize] = 0;
    loop {
        let next = (0..n)
            .filter(|&i| !done[i] && dist[i] != u32::MAX)
            .min_by_key(|&i| (dist[i], i))?;
        let here = map.tile_at(next as u32).unwrap();
        let d = dist[next];
        if here == to {
            return Some(d);
        }
        done[next] = true;
        for step in map.neighbours(here) {
            let ni = map.index(step).unwrap();
            let cost = layer.cost_at(ni);
            if cost != IMPASSABLE && !done[ni as usize] && d + u32::from(cost) < dist[ni as usize] {
                dist[ni as usize] = d + u32::from(cost);
            }
        }
    }
}

#[test]
fn astar_cost_matches_brute_force_dijkstra_on_random_maps() {
    for seed in 1..=4u128 {
        let (map, layer) = random_map(seed);
        for goal in [t(0, 10, 6), t(0, 19, 11), t(0, 3, 1)] {
            let want = dijkstra_cost(&map, &layer, t(0, 0, 0), goal);
            let got =
                find_path(&map, &layer, t(0, 0, 0), goal).and_then(|p| path_cost(&map, &layer, &p));
            assert_eq!(got, want, "seed {seed} goal {goal:?}");
        }
    }
}

#[test]
fn the_same_inputs_give_the_same_path_every_time() {
    let map = grass_map(12, 12, true);
    let layer = CostLayer::build(&map, &table(), WALK);
    let first = find_path(&map, &layer, t(0, 0, 0), t(0, 6, 6));
    assert!(first.is_some());
    assert_eq!(find_path(&map, &layer, t(0, 0, 0), t(0, 6, 6)), first);
}
