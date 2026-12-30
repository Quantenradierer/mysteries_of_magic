//! T-117b tests: Dijkstra maps per target for AI-wide queries produce costs identical to A*
//! across 1,000 random queries, multi-target queries, wrapping planes, portals and 0-cost roads.

use crate::common::*;
use mysteries_map::dijkstra::DijkstraMap;
use mysteries_map::path::{
    find_path_astar, path_cost_with_portals, CostLayer, PortalLink, IMPASSABLE,
};
use mysteries_map::{LayerKey, MapState, PlaneDef, TileRef};
use mysteries_std::rng::Rng;

fn two_plane_world(
    seed: u128,
    width: u16,
    height: u16,
    wrap_x: bool,
) -> (MapState, CostLayer, Vec<PortalLink>) {
    let planes = vec![
        PlaneDef {
            id: 0,
            key: "test:plane/0".into(),
            width,
            height,
            wrap_x,
            wrap_y: false,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "test:plane/1".into(),
            width,
            height,
            wrap_x,
            wrap_y: false,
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

    for _ in 0..(map.total_tiles() / 20) {
        let idx = rng.below(map.total_tiles());
        if layer.cost_at(idx) != IMPASSABLE {
            layer.set_cost(idx, if rng.below(3) == 0 { 0 } else { 1 });
        }
    }

    let mut portals = Vec::new();
    for &(tx, ty) in &[(width / 4, height / 3), (width * 3 / 4, height * 2 / 3)] {
        let a = t(0, tx, ty);
        let b = t(1, tx, ty);
        layer.set_cost(map.index(a).unwrap(), 2);
        layer.set_cost(map.index(b).unwrap(), 2);
        portals.push(PortalLink { from: a, to: b });
        portals.push(PortalLink { from: b, to: a });
    }
    // One-way portal to verify directionality in reverse Dijkstra.
    let one_from = t(0, 2, 2);
    let one_to = t(1, width - 3, height - 3);
    layer.set_cost(map.index(one_from).unwrap(), 2);
    layer.set_cost(map.index(one_to).unwrap(), 2);
    portals.push(PortalLink {
        from: one_from,
        to: one_to,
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
fn dijkstra_costs_equal_astar_on_1000_random_queries() {
    // 20 random targets × 50 random sources = 1,000 queries on a 2-plane wrapping map with
    // asymmetric terrain costs, 0-cost enchanted roads and one-way + two-way portals.
    let (width, height) = (48, 32);
    let (map, layer, portals) = two_plane_world(0x0117_B001, width, height, true);

    let mut rng = Rng::from_seed(0x0117_B100);
    let target_batches: Vec<(TileRef, Vec<TileRef>)> = (0..20)
        .map(|_| {
            let target = random_tile(&mut rng, 2, width, height);
            let sources = (0..50)
                .map(|_| random_tile(&mut rng, 2, width, height))
                .collect();
            (target, sources)
        })
        .collect();

    let threads = std::thread::available_parallelism()
        .map(|n| n.get().min(8))
        .unwrap_or(1);
    let chunk_size = target_batches.len().div_ceil(threads);
    std::thread::scope(|s| {
        for chunk in target_batches.chunks(chunk_size) {
            let map = &map;
            let layer = &layer;
            let portals = &portals;
            s.spawn(move || {
                for (target, sources) in chunk {
                    let dmap = DijkstraMap::build(map, layer, portals, &[*target], None);
                    for &from in sources {
                        let astar_cost = find_path_astar(map, layer, portals, from, *target)
                            .and_then(|p| path_cost_with_portals(map, layer, portals, &p));
                        let got_cost = dmap.cost_from(map, from);
                        assert_eq!(
                            got_cost, astar_cost,
                            "{from:?} -> {target:?}: DijkstraMap {got_cost:?} != A* {astar_cost:?}"
                        );
                        let path = dmap.path_from(map, from);
                        match (got_cost, path) {
                            (Some(expected), Some(p)) => {
                                assert_eq!(p.first().copied(), Some(from));
                                assert_eq!(p.last().copied(), Some(*target));
                                assert_eq!(
                                    path_cost_with_portals(map, layer, portals, &p),
                                    Some(expected),
                                    "reconstructed path cost mismatch for {from:?} -> {target:?}"
                                );
                            }
                            (None, None) => {}
                            (c, p) => panic!(
                                "cost/path mismatch for {from:?} -> {target:?}: {c:?} vs {p:?}"
                            ),
                        }
                    }
                }
            });
        }
    });
}

#[test]
fn dijkstra_multi_target_matches_min_astar_and_best_from() {
    let (width, height) = (40, 24);
    let (map, layer, portals) = two_plane_world(0x0117_B002, width, height, true);
    let targets = [t(0, 4, 4), t(0, 35, 18), t(1, 10, 10), t(1, 28, 16)];
    let dmap = DijkstraMap::build(&map, &layer, &portals, &targets, None);

    let mut rng = Rng::from_seed(0x0117_B200);
    let mut sources = Vec::new();
    for _ in 0..40 {
        let src = random_tile(&mut rng, 2, width, height);
        sources.push(src);
        let expected = targets
            .iter()
            .filter_map(|&tgt| {
                find_path_astar(&map, &layer, &portals, src, tgt)
                    .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p))
            })
            .min();
        assert_eq!(
            dmap.cost_from(&map, src),
            expected,
            "multi-target from {src:?}"
        );
    }

    let expected_best = sources
        .iter()
        .filter_map(|&src| {
            let cost = dmap.cost_from(&map, src)?;
            let idx = map.index(src).ok()?;
            Some((cost, idx, src))
        })
        .min_by_key(|&(cost, idx, _)| (cost, idx))
        .map(|(cost, _, src)| (src, cost));
    assert_eq!(dmap.best_from(&map, &sources), expected_best);
}

#[test]
fn dijkstra_handles_zero_cost_roads_without_cycles_and_max_cost_cap() {
    let map = grass_map(20, 20, true);
    let mut layer = CostLayer::build(&map, &table(), WALK);
    // A 6 × 6 patch of 0-cost enchanted roads: must never cycle in path_from.
    for y in 2..8 {
        for x in 2..8 {
            layer.set_cost(map.index(t(0, x, y)).unwrap(), 0);
        }
    }
    let target = t(0, 5, 5);
    let dmap = DijkstraMap::to_target(&map, &layer, target);
    for y in 2..8 {
        for x in 2..8 {
            let src = t(0, x, y);
            assert_eq!(dmap.cost_from(&map, src), Some(0));
            let path = dmap.path_from(&map, src).unwrap();
            assert_eq!(path.first().copied(), Some(src));
            assert_eq!(path.last().copied(), Some(target));
            assert_eq!(path_cost_with_portals(&map, &layer, &[], &path), Some(0));
        }
    }

    // `max_cost = Some(6)` excludes tiles strictly costlier than 6.
    let capped = DijkstraMap::build(&map, &layer, &[], &[t(0, 15, 15)], Some(6));
    assert_eq!(capped.cost_from(&map, t(0, 15, 15)), Some(0));
    assert_eq!(capped.cost_from(&map, t(0, 18, 15)), Some(6));
    assert_eq!(capped.cost_from(&map, t(0, 19, 15)), None);
}

#[test]
fn dijkstra_handles_impassable_target_and_impassable_start() {
    let mut map = grass_map(12, 12, false);
    set_terrain(&mut map, t(0, 5, 5), OCEAN);
    set_terrain(&mut map, t(0, 2, 2), OCEAN);
    let layer = CostLayer::build(&map, &table(), WALK);

    // Impassable target has 0 reachable tiles.
    let closed = DijkstraMap::to_target(&map, &layer, t(0, 5, 5));
    assert_eq!(closed.reachable_count(), 0);
    assert_eq!(closed.cost_from(&map, t(0, 0, 0)), None);

    // Standing on an impassable tile can still step onto an adjacent passable tile, matching A*.
    let dmap = DijkstraMap::to_target(&map, &layer, t(0, 4, 2));
    let astar = find_path_astar(&map, &layer, &[], t(0, 2, 2), t(0, 4, 2))
        .and_then(|p| path_cost_with_portals(&map, &layer, &[], &p));
    assert_eq!(dmap.cost_from(&map, t(0, 2, 2)), astar);
    assert_eq!(dmap.next_step(&map, t(0, 4, 2)), None);
    assert!(dmap.next_step(&map, t(0, 2, 2)).is_some());
}

#[test]
fn dijkstra_is_deterministic() {
    let (map, layer, portals) = two_plane_world(0x0117_B003, 32, 24, true);
    let a = DijkstraMap::build(&map, &layer, &portals, &[t(0, 5, 5), t(1, 20, 12)], None);
    let b = DijkstraMap::build(&map, &layer, &portals, &[t(0, 5, 5), t(1, 20, 12)], None);
    assert_eq!(a, b);
}
