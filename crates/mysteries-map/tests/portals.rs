//! T-012a tests: portal links as search edges (WLD-19). A portal is taken for its portal cost,
//! only from its `from` end, and may lead to another plane. A* with portal edges matches a
//! brute-force Dijkstra on seeded random maps.

use crate::common::*;
use mysteries_map::path::{
    find_path, find_path_with_portals, path_cost_with_portals, CostLayer, CostTable, PortalLink,
    IMPASSABLE,
};
use mysteries_map::{LayerKey, MapState, TileRef};
use mysteries_std::rng::Rng;

/// Walking table with a portal cost of 3 MP (6 half points).
fn portal_table() -> CostTable {
    let mut c = table();
    c.set_portal_cost(WALK, 6);
    c
}

fn link(from: TileRef, to: TileRef) -> PortalLink {
    PortalLink { from, to }
}

/// Two planes of grass, neither wrapping; plane 1 is a separate world for walking.
fn two_planes(width: u16, height: u16) -> MapState {
    MapState::new(vec![
        plane(0, width, height, false),
        plane(1, width, height, false),
    ])
    .unwrap()
}

#[test]
fn a_portal_is_taken_for_its_portal_cost_and_lands_on_its_to_end() {
    let map = two_planes(10, 10);
    let layer = CostLayer::build(&map, &portal_table(), WALK);
    let portals = [link(t(0, 5, 5), t(1, 2, 2))];
    // Walk to the portal (5 grass steps = 10 half points), jump for 6, land free.
    let path = find_path_with_portals(&map, &layer, &portals, t(0, 0, 0), t(1, 2, 2)).unwrap();
    assert_eq!(path.last(), Some(&t(1, 2, 2)));
    assert!(path.contains(&t(0, 5, 5)));
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &path),
        Some(10 + 6)
    );
    // The landing tile is not charged: the jump alone costs the portal cost.
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(0, 5, 5), t(1, 2, 2)]),
        Some(6)
    );
}

#[test]
fn a_portal_is_usable_only_from_its_from_end() {
    let map = two_planes(10, 10);
    let layer = CostLayer::build(&map, &portal_table(), WALK);
    let portals = [link(t(0, 5, 5), t(1, 2, 2))];
    // Plane 1 has no link back: nothing leads from the landing to plane 0.
    assert_eq!(
        find_path_with_portals(&map, &layer, &portals, t(1, 2, 2), t(0, 0, 0)),
        None
    );
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(1, 2, 2), t(0, 5, 5)]),
        None
    );
    // Stepping onto the from end does not take the portal.
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(0, 5, 5), t(1, 2, 2)]),
        Some(6)
    );
    assert_eq!(find_path(&map, &layer, t(1, 2, 2), t(0, 5, 5)), None);
}

#[test]
fn a_portal_is_not_a_path_when_the_profile_has_no_portal_cost() {
    let map = two_planes(10, 10);
    let layer = CostLayer::build(&map, &table(), WALK);
    assert_eq!(layer.portal_cost(), IMPASSABLE);
    let portals = [link(t(0, 5, 5), t(1, 2, 2))];
    assert_eq!(
        find_path_with_portals(&map, &layer, &portals, t(0, 0, 0), t(1, 2, 2)),
        None
    );
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(0, 5, 5), t(1, 2, 2)]),
        None
    );
}

#[test]
fn a_portal_cannot_land_on_a_tile_the_profile_cannot_enter() {
    let mut map = two_planes(10, 10);
    set_terrain(&mut map, t(1, 2, 2), OCEAN);
    let layer = CostLayer::build(&map, &portal_table(), WALK);
    let portals = [link(t(0, 5, 5), t(1, 2, 2))];
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(0, 5, 5), t(1, 2, 2)]),
        None
    );
    assert_eq!(
        find_path_with_portals(&map, &layer, &portals, t(0, 0, 0), t(1, 2, 2)),
        None
    );
}

#[test]
fn the_search_uses_a_portal_when_it_is_the_shortest_way() {
    // The wall on plane 0 forces a long walk round it; the portal jumps over it.
    let mut map = two_planes(20, 3);
    for y in 0..3 {
        set_terrain(&mut map, t(0, 10, y), OCEAN);
    }
    let layer = CostLayer::build(&map, &portal_table(), WALK);
    let portals = [link(t(0, 9, 1), t(0, 11, 1))];
    let path = find_path_with_portals(&map, &layer, &portals, t(0, 0, 1), t(0, 19, 1)).unwrap();
    assert!(path.contains(&t(0, 9, 1)) && path.contains(&t(0, 11, 1)));
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &path),
        find_path_with_portals(&map, &layer, &portals, t(0, 0, 1), t(0, 19, 1))
            .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p))
    );
    // Without the portal the goal is unreachable on this map.
    assert_eq!(find_path(&map, &layer, t(0, 0, 1), t(0, 19, 1)), None);
}

#[test]
fn a_portal_between_neighbours_is_charged_its_cheaper_cost() {
    // Walking the one step costs 2; the portal costs 1 and is charged instead.
    let mut c = table();
    c.set_portal_cost(WALK, 1);
    let map = grass_map(6, 6, false);
    let layer = CostLayer::build(&map, &c, WALK);
    let portals = [link(t(0, 2, 2), t(0, 3, 2))];
    assert_eq!(
        path_cost_with_portals(&map, &layer, &portals, &[t(0, 2, 2), t(0, 3, 2)]),
        Some(1)
    );
}

#[test]
fn a_seeded_map_with_portals_matches_brute_force_dijkstra() {
    for seed in 1..=8u128 {
        let (map, layer, portals) = random_map_with_portals(seed);
        for goal in [t(0, 10, 6), t(1, 19, 11), t(1, 3, 1), t(0, 3, 1)] {
            let want = dijkstra_cost_with_portals(&map, &layer, &portals, t(0, 0, 0), goal);
            let got = find_path_with_portals(&map, &layer, &portals, t(0, 0, 0), goal)
                .and_then(|p| path_cost_with_portals(&map, &layer, &portals, &p));
            assert_eq!(got, want, "seed {seed} goal {goal:?}");
        }
    }
}

#[test]
fn portals_do_not_change_a_search_without_portals() {
    let (map, layer, _) = random_map_with_portals(3);
    let plain = find_path(&map, &layer, t(0, 0, 0), t(0, 10, 6));
    assert_eq!(
        find_path_with_portals(&map, &layer, &[], t(0, 0, 0), t(0, 10, 6)),
        plain
    );
}

/// Random terrain on two planes (plane 0 wraps in x), a few random portal links between them,
/// grass at the start. Links are drawn from the same seeded stream as the terrain.
fn random_map_with_portals(seed: u128) -> (MapState, CostLayer, Vec<PortalLink>) {
    let mut map = MapState::new(vec![plane(0, 20, 12, true), plane(1, 20, 12, false)]).unwrap();
    let mut rng = Rng::from_seed(seed);
    for i in 0..map.total_tiles() {
        let terrain = match rng.below(10) {
            0 => OCEAN,
            1 | 2 => MOUNTAIN,
            3..=5 => FOREST,
            _ => GRASS,
        };
        map.write(LayerKey::Terrain, i, u32::from(terrain)).unwrap();
    }
    set_terrain(&mut map, t(0, 0, 0), GRASS);
    let mut portals = Vec::new();
    for _ in 0..4 {
        let mut pick = || {
            let plane = rng.below(2) as u8;
            let x = rng.below(20) as u16;
            let y = rng.below(12) as u16;
            t(plane, x, y)
        };
        portals.push(link(pick(), pick()));
    }
    let mut c = table();
    c.set_portal_cost(WALK, 3);
    let layer = CostLayer::build(&map, &c, WALK);
    (map, layer, portals)
}

/// Brute-force Dijkstra over grid steps and usable portal links, with no heuristic.
fn dijkstra_cost_with_portals(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    from: TileRef,
    to: TileRef,
) -> Option<u32> {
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
        let mut edges: Vec<(TileRef, u32)> = Vec::new();
        for step in map.neighbours(here) {
            let cost = layer.cost_at(map.index(step).unwrap());
            if cost != IMPASSABLE {
                edges.push((step, u32::from(cost)));
            }
        }
        for p in portals.iter().filter(|p| p.from == here) {
            let landing = map.index(p.to).unwrap();
            let pc = layer.portal_cost();
            if pc != IMPASSABLE && layer.cost_at(landing) != IMPASSABLE {
                edges.push((p.to, u32::from(pc)));
            }
        }
        for (step, cost) in edges {
            let ni = map.index(step).unwrap() as usize;
            if !done[ni] && d + cost < dist[ni] {
                dist[ni] = d + cost;
            }
        }
    }
}
