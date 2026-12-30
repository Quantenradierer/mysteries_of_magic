//! T-117 tests: 16 × 16 cluster HPA* (wrap-aware, portals, incremental refresh, threshold
//! dispatch) produces costs identical to A* across 1,000 random queries and edge cases.

use crate::common::*;
use mysteries_map::hpa::{HpaGraph, HPA_TILE_THRESHOLD};
use mysteries_map::path::{
    find_path_astar, find_path_with_portals, path_cost_with_portals, CostLayer, PortalLink,
    IMPASSABLE,
};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_std::rng::Rng;

const ROAD_COST: u8 = 1;
const ENCHANTED_ROAD_COST: u8 = 0;

fn two_plane_world(
    seed: u128,
    width: u16,
    height: u16,
    wrap_x: bool,
    wrap_y: bool,
) -> (MapState, CostLayer, Vec<PortalLink>) {
    let planes = vec![
        PlaneDef {
            id: 0,
            key: "test:plane/0".into(),
            width,
            height,
            wrap_x,
            wrap_y,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "test:plane/1".into(),
            width,
            height,
            wrap_x,
            wrap_y,
            temporary: false,
        },
    ];
    let mut map = MapState::new(planes).unwrap();
    let mut rng = Rng::from_seed(seed);
    for i in 0..map.total_tiles() {
        let terrain = match rng.below(10) {
            0 | 1 => OCEAN,
            2 | 3 => MOUNTAIN,
            4..=6 => FOREST,
            _ => GRASS,
        };
        map.write(LayerKey::Terrain, i, u32::from(terrain)).unwrap();
    }

    let mut costs = table();
    costs.set_portal_cost(WALK, 3);
    let mut layer = CostLayer::build(&map, &costs, WALK);

    // Sprinkle normal roads (cost 1) and enchanted roads (cost 0) so asymmetric and zero-cost
    // edges are thoroughly exercised.
    for _ in 0..(map.total_tiles() / 20) {
        let idx = rng.below(map.total_tiles());
        if layer.cost_at(idx) != IMPASSABLE {
            let cost = if rng.below(3) == 0 {
                ENCHANTED_ROAD_COST
            } else {
                ROAD_COST
            };
            layer.set_cost(idx, cost);
        }
    }

    // Add both cross-plane two-way towers and a one-way same-plane portal.
    let mut portals = Vec::new();
    let tower_coords = [
        (width / 4, height / 3),
        (width * 3 / 4, height * 2 / 3),
        (width - 1, height / 2),
    ];
    for (tx, ty) in tower_coords {
        let a = t(0, tx, ty);
        let b = t(1, tx, ty);
        layer.set_cost(map.index(a).unwrap(), 2);
        layer.set_cost(map.index(b).unwrap(), 2);
        portals.push(PortalLink { from: a, to: b });
        portals.push(PortalLink { from: b, to: a });
    }
    let warp_from = t(0, 2, 2);
    let warp_to = t(0, width - 3, height - 3);
    layer.set_cost(map.index(warp_from).unwrap(), 2);
    layer.set_cost(map.index(warp_to).unwrap(), 2);
    portals.push(PortalLink {
        from: warp_from,
        to: warp_to,
    });

    (map, layer, portals)
}

fn random_tile(rng: &mut Rng, planes: u8, width: u16, height: u16) -> TileRef {
    TileRef {
        plane: rng.below(u32::from(planes)) as u8,
        x: rng.below(u32::from(width)) as u16,
        y: rng.below(u32::from(height)) as u16,
    }
}

#[test]
fn hpa_costs_equal_astar_on_1000_random_queries() {
    // 2 × 48 × 32 = 3,072 tiles (12 clusters of 16 × 16), east-west wrap, mixed terrain,
    // enchanted roads and cross-plane + same-plane portals.
    let (width, height) = (48, 32);
    let (map, layer, portals) = two_plane_world(0x0117_0001, width, height, true, false);
    let hpa = HpaGraph::build(&map, &layer, &portals);
    assert_eq!(hpa.cluster_count(), 12);
    assert!(hpa.node_count() > 0);

    let mut rng = Rng::from_seed(0x0117_1000);
    let queries: Vec<(TileRef, TileRef)> = (0..1000)
        .map(|_| {
            (
                random_tile(&mut rng, 2, width, height),
                random_tile(&mut rng, 2, width, height),
            )
        })
        .collect();

    // Run in parallel chunks so 1,000 full A* vs HPA* verifications finish quickly even in debug.
    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(1);
    let chunk_size = queries.len().div_ceil(threads);
    std::thread::scope(|s| {
        for (chunk_idx, chunk) in queries.chunks(chunk_size).enumerate() {
            let map = &map;
            let layer = &layer;
            let portals = &portals;
            let hpa = &hpa;
            s.spawn(move || {
                for (offset, &(from, to)) in chunk.iter().enumerate() {
                    let q = chunk_idx * chunk_size + offset;
                    let astar = find_path_astar(map, layer, portals, from, to);
                    let got = hpa.find_path(map, layer, portals, from, to);
                    let astar_cost = astar
                        .as_deref()
                        .map(|p| path_cost_with_portals(map, layer, portals, p).unwrap());
                    let got_cost = got.as_deref().map(|p| {
                        assert_eq!(p.first().copied(), Some(from), "query {q}: bad start");
                        assert_eq!(p.last().copied(), Some(to), "query {q}: bad goal");
                        path_cost_with_portals(map, layer, portals, p)
                            .expect("HPA* path must be valid step-by-step")
                    });
                    assert_eq!(
                        got_cost, astar_cost,
                        "query {q}: {from:?} -> {to:?}: HPA* cost {got_cost:?} != A* cost {astar_cost:?}"
                    );
                }
            });
        }
    });
}

#[test]
fn stateless_find_path_above_threshold_uses_hpa_and_matches_astar() {
    // 2 × 96 × 64 = 12,288 tiles > HPA_TILE_THRESHOLD (8,192).
    let (width, height) = (96, 64);
    let (map, layer, portals) = two_plane_world(0x0117_0002, width, height, true, false);
    assert!(map.total_tiles() > HPA_TILE_THRESHOLD);

    let mut rng = Rng::from_seed(0x0117_2000);
    let queries: Vec<(TileRef, TileRef)> = (0..40)
        .map(|_| {
            (
                random_tile(&mut rng, 2, width, height),
                random_tile(&mut rng, 2, width, height),
            )
        })
        .collect();

    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(1);
    let chunk_size = queries.len().div_ceil(threads);
    std::thread::scope(|s| {
        for (chunk_idx, chunk) in queries.chunks(chunk_size).enumerate() {
            let map = &map;
            let layer = &layer;
            let portals = &portals;
            s.spawn(move || {
                for (offset, &(from, to)) in chunk.iter().enumerate() {
                    let q = chunk_idx * chunk_size + offset;
                    let got = find_path_with_portals(map, layer, portals, from, to);
                    let astar = find_path_astar(map, layer, portals, from, to);
                    let got_cost = got
                        .as_deref()
                        .map(|p| path_cost_with_portals(map, layer, portals, p).unwrap());
                    let astar_cost = astar
                        .as_deref()
                        .map(|p| path_cost_with_portals(map, layer, portals, p).unwrap());
                    assert_eq!(
                        got_cost, astar_cost,
                        "query {q}: {from:?} -> {to:?}: threshold HPA* {got_cost:?} != A* {astar_cost:?}"
                    );
                }
            });
        }
    });
}

#[test]
fn hpa_handles_non_multiple_of_16_and_tiny_wrapping_planes() {
    // Non-multiple of 16 (35 × 25) with both X and Y wrapping, plus a tiny 10 × 10 wrapping plane.
    for &(w, h, wx, wy) in &[
        (35, 25, true, true),
        (10, 10, true, true),
        (60, 40, true, false),
    ] {
        let (map, layer, portals) = two_plane_world(0x0117_0003 ^ u128::from(w), w, h, wx, wy);
        let hpa = HpaGraph::build(&map, &layer, &portals);
        let mut rng = Rng::from_seed(0x0117_3000 ^ u128::from(w));
        for q in 0..60 {
            let from = random_tile(&mut rng, 2, w, h);
            let to = random_tile(&mut rng, 2, w, h);
            let astar = find_path_astar(&map, &layer, &portals, from, to)
                .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
            let got = hpa
                .find_path(&map, &layer, &portals, from, to)
                .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
            assert_eq!(got, astar, "plane {w}x{h} query {q}: {from:?} -> {to:?}");
        }
    }
}

#[test]
fn hpa_handles_zero_cost_roads_and_impassable_start() {
    let mut map = grass_map(32, 32, true);
    let mut layer = CostLayer::build(&map, &table(), WALK);
    // Zero-cost enchanted road belt crossing cluster borders and wrap seam.
    for x in 0..32 {
        layer.set_cost(map.index(t(0, x, 15)).unwrap(), 0);
        layer.set_cost(map.index(t(0, x, 16)).unwrap(), 0);
    }
    // Stand on an impassable island tile surrounded by grass.
    set_terrain(&mut map, t(0, 3, 3), OCEAN);
    layer.close(map.index(t(0, 3, 3)).unwrap());

    let hpa = HpaGraph::for_map(&map, &layer);
    for (from, to) in [
        (t(0, 0, 15), t(0, 25, 16)),
        (t(0, 3, 3), t(0, 20, 20)),
        (t(0, 31, 15), t(0, 2, 16)),
    ] {
        let astar = find_path_astar(&map, &layer, &[], from, to)
            .and_then(|p| path_cost_with_portals(&map, &layer, &[], &p));
        let got = hpa
            .find_path(&map, &layer, &[], from, to)
            .and_then(|p| path_cost_with_portals(&map, &layer, &[], &p));
        assert_eq!(got, astar, "{from:?} -> {to:?}");
    }
}

#[test]
fn hpa_incremental_refresh_matches_fresh_build_and_astar() {
    let (mut map, mut layer, portals) = two_plane_world(0x0117_0004, 48, 32, true, false);
    let mut hpa = HpaGraph::build(&map, &layer, &portals);

    // Carve an ocean wall across column 16 (on the cluster boundary!) and punch a 0-cost road
    // across row 8.
    let mut touched = Vec::new();
    for y in 0..32 {
        let idx = map.index(t(0, 16, y)).unwrap();
        if y != 8 {
            set_terrain(&mut map, t(0, 16, y), OCEAN);
            layer.close(idx);
        } else {
            set_terrain(&mut map, t(0, 16, y), GRASS);
            layer.set_cost(idx, 0);
        }
        touched.push(idx);
    }
    for x in 10..24 {
        let idx = map.index(t(0, x, 8)).unwrap();
        set_terrain(&mut map, t(0, x, 8), GRASS);
        layer.set_cost(idx, 0);
        touched.push(idx);
    }

    hpa.refresh_tiles(&map, &layer, &portals, &touched);
    let fresh = HpaGraph::build(&map, &layer, &portals);

    let mut rng = Rng::from_seed(0x0117_4000);
    for q in 0..100 {
        let from = random_tile(&mut rng, 2, 48, 32);
        let to = random_tile(&mut rng, 2, 48, 32);
        let astar = find_path_astar(&map, &layer, &portals, from, to)
            .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
        let refreshed = hpa
            .find_path(&map, &layer, &portals, from, to)
            .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
        let rebuilt = fresh
            .find_path(&map, &layer, &portals, from, to)
            .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
        assert_eq!(refreshed, astar, "refreshed query {q}: {from:?} -> {to:?}");
        assert_eq!(refreshed, rebuilt, "rebuilt query {q}: {from:?} -> {to:?}");
    }
}

#[test]
fn hpa_is_deterministic_across_repeated_builds() {
    let (map, layer, portals) = two_plane_world(0x0117_0005, 48, 32, true, false);
    let first = HpaGraph::build(&map, &layer, &portals);
    let second = HpaGraph::build(&map, &layer, &portals);
    let p1 = first.find_path(&map, &layer, &portals, t(0, 2, 3), t(1, 40, 25));
    let p2 = second.find_path(&map, &layer, &portals, t(0, 2, 3), t(1, 40, 25));
    assert_eq!(p1, p2);
}
