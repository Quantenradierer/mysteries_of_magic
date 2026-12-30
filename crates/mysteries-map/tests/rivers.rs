//! tests: HPA* cache invalidation correctness.
//!
//! 1. A terrain mutation must invalidate *every* cached profile, not just the first queried.
//! 2. Changing the `portals` slice must invalidate the endpoint clusters and update the
//!    inter-cluster portal edges (a tower built or cleared never dirties a tile).
//! 3. Same-cluster HPA* pathfinding must match A* optimality when a cheaper portal exists
//!    within the cluster.
//! 4. `MapState::square` must deduplicate wrapped tiles and avoid redundant full-map passes.
#![allow(clippy::disallowed_methods)]

use crate::common::{grass_map, plane, set_terrain, t, GRASS, MOUNTAIN, WALK};
use mysteries_map::map::GLOBAL_DIRTY_KEY;
use mysteries_map::path::{
    find_path_astar, find_path_with_portals, find_path_with_portals_cached, path_cost_with_portals,
    CostLayer, CostTable, PortalLink,
};
use mysteries_map::{MapState, TileRef};

const FLY: &str = "test:move/flying";

/// A single wrap-x plane above the HPA* tile threshold (128 × 72 = 9,216 > 8,192).
fn big_grass_map() -> MapState {
    grass_map(128, 72, true)
}

fn cost_of(
    map: &MapState,
    layer: &CostLayer,
    portals: &[PortalLink],
    path: &Option<Vec<TileRef>>,
) -> Option<u32> {
    path.as_ref()
        .and_then(|p| path_cost_with_portals(map, layer, portals, p))
}

fn unique(len_hint: usize, out: &[TileRef]) -> bool {
    let mut sorted = out.to_vec();
    sorted.sort();
    let before = sorted.len();
    sorted.dedup();
    sorted.len() == before && before == len_hint
}

/// A terrain mutation recorded under the global dirty key must survive the first profile's
/// query so every other cached profile refreshes too (, issue 1).
#[test]
fn terrain_mutation_invalidates_every_cached_profile() {
    let mut map = big_grass_map();
    let mut table = CostTable::default();
    table.set(WALK, GRASS, 4);
    table.set(FLY, GRASS, 1);
    table.set_portal_cost(WALK, 3);
    table.set_portal_cost(FLY, 3);
    let mut walk = CostLayer::build(&map, &table, WALK);
    let mut fly = CostLayer::build(&map, &table, FLY);

    let from = t(0, 4, 4);
    let to = t(0, 100, 60);

    // Warm one cached graph per profile.
    let w0 = find_path_with_portals_cached(&mut map, &walk, &[], from, to);
    let f0 = find_path_with_portals_cached(&mut map, &fly, &[], from, to);
    assert!(cost_of(&map, &walk, &[], &w0).is_some());
    assert_eq!(
        cost_of(&map, &fly, &[], &f0),
        cost_of(
            &map,
            &fly,
            &[],
            &find_path_with_portals(&map, &fly, &[], from, to)
        )
    );

    // An impassable full-width barrier at y = 40 separates the endpoints (wrap_y is false).
    for x in 0..128u16 {
        set_terrain(&mut map, t(0, x, 40), MOUNTAIN);
        let idx = map.index(t(0, x, 40)).unwrap();
        walk.close(idx);
        fly.close(idx);
    }
    // Terrain writes dirty the global key; closing tiles mutates the fly layer directly.

    // The first profile's query must not wipe the pending global invalidations.
    let w1 = find_path_with_portals_cached(&mut map, &walk, &[], from, to);
    assert!(
        map.dirty_tiles().contains_key(GLOBAL_DIRTY_KEY),
        "global dirty entries must survive a query for another profile"
    );
    assert_eq!(
        cost_of(&map, &walk, &[], &w1),
        cost_of(
            &map,
            &walk,
            &[],
            &find_path_with_portals(&map, &walk, &[], from, to)
        )
    );

    // The second profile now sees the barrier: stale graph would answer `Some`.
    let f1 = find_path_with_portals_cached(&mut map, &fly, &[], from, to);
    assert_eq!(
        cost_of(&map, &fly, &[], &f1),
        cost_of(
            &map,
            &fly,
            &[],
            &find_path_with_portals(&map, &fly, &[], from, to)
        ),
        "flying profile must refresh after a terrain mutation"
    );
    assert!(f1.is_none(), "the barrier blocks the flying profile");
}

/// Changing the `portals` slice between queries must invalidate the affected endpoint clusters
/// and regenerate the inter-cluster portal edges (, issue 2).
#[test]
fn portal_set_changes_invalidate_cached_graph() {
    let mut map = big_grass_map();
    let mut table = CostTable::default();
    table.set(WALK, GRASS, 10);
    table.set_portal_cost(WALK, 3);
    let layer = CostLayer::build(&map, &table, WALK);

    let from = t(0, 8, 8);
    let to = t(0, 120, 68);
    let link = PortalLink { from, to };

    // Warm the cache with no portals.
    let none0 = find_path_with_portals_cached(&mut map, &layer, &[], from, to);
    let base = cost_of(&map, &layer, &[], &none0);
    assert!(base.is_some());
    assert_eq!(
        base,
        cost_of(
            &map,
            &layer,
            &[],
            &find_path_with_portals(&map, &layer, &[], from, to)
        )
    );

    // Add the portal: the cached graph must route through it (one jump, cost 3).
    let with1 = find_path_with_portals_cached(&mut map, &layer, &[link], from, to);
    assert_eq!(
        cost_of(&map, &layer, &[link], &with1),
        Some(3),
        "a same-cost portal jump must be used once the link exists"
    );
    assert_eq!(
        cost_of(&map, &layer, &[link], &with1),
        cost_of(
            &map,
            &layer,
            &[link],
            &find_path_with_portals(&map, &layer, &[link], from, to)
        )
    );

    // Remove the portal again: back to the plain grid cost.
    let none1 = find_path_with_portals_cached(&mut map, &layer, &[], from, to);
    assert_eq!(
        cost_of(&map, &layer, &[], &none1),
        base,
        "removing the portal must restore the grid-optimal cost"
    );
    assert_eq!(
        cost_of(&map, &layer, &[], &none1),
        cost_of(
            &map,
            &layer,
            &[],
            &find_path_with_portals(&map, &layer, &[], from, to)
        )
    );
}

/// A same-cluster query must not take the grid-only lower-bound shortcut when a cheaper portal
/// lies inside the cluster (, issue 3).
#[test]
fn same_cluster_portal_matches_astar_optimality() {
    let mut map = big_grass_map();
    let mut table = CostTable::default();
    table.set(WALK, GRASS, 10);
    table.set_portal_cost(WALK, 3);
    let layer = CostLayer::build(&map, &table, WALK);

    let from = t(0, 2, 2);
    let to = t(0, 10, 10); // same 16 × 16 cluster; grid cost 8 × 10 = 80, portal cost 3.
    let link = PortalLink { from, to };

    assert_eq!(
        cost_of(
            &map,
            &layer,
            &[link],
            &find_path_astar(&map, &layer, &[link], from, to)
        ),
        Some(3)
    );
    assert_eq!(
        cost_of(
            &map,
            &layer,
            &[link],
            &find_path_with_portals(&map, &layer, &[link], from, to)
        ),
        Some(3),
        "stateless HPA* lazy route"
    );
    for _ in 0..2 {
        let got = find_path_with_portals_cached(&mut map, &layer, &[link], from, to);
        assert_eq!(
            cost_of(&map, &layer, &[link], &got),
            Some(3),
            "cached HPA* route"
        );
    }
}

/// `MapState::square` returns each tile exactly once even when the radius wraps a whole axis,
/// and does not walk the wrapped plane many times over (, issue 4).
#[test]
fn square_deduplicates_wrapped_tiles() {
    let map = grass_map(20, 12, true);

    // Radius covering both axes: exactly width × height tiles, each once.
    let full = map.square(t(0, 0, 0), 15);
    assert_eq!(full.len(), 20 * 12);
    assert!(unique(20 * 12, &full));

    let full2 = map.square(t(0, 10, 6), 12);
    assert_eq!(full2.len(), 20 * 12);
    assert!(unique(20 * 12, &full2));

    // A normal radius away from the edges stays a (2r+1)² square.
    let small = map.square(t(0, 5, 5), 2);
    assert_eq!(small.len(), 25);
    assert!(unique(25, &small));

    // Centre on a non-wrapping axis edge: out-of-range rows drop, the rest stay unique.
    let edge0 = map.square(t(0, 0, 0), 2);
    assert_eq!(edge0.len(), 15);
    assert!(unique(15, &edge0));

    // A non-wrapping plane drops out-of-range steps.
    let flat = MapState::new(vec![plane(0, 10, 10, false)]).unwrap();
    let edge = flat.square(t(0, 5, 5), 20);
    assert_eq!(edge.len(), 100);
    assert!(unique(100, &edge));
}
