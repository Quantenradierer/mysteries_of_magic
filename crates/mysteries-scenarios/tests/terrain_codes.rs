//! T-144: the terrain codes the scenario harness writes on the map are the interned content
//! indices that `content_ruleset` reads. Before the fix the generator wrote codes 0 to
//! 3, so a new game's land tiles had codes the walking table did not know.

use mysteries_core::units::WALKING;
use mysteries_map::path::IMPASSABLE;
use mysteries_map::LayerKey;
use mysteries_scenarios::Scenario;

const SEED: u64 = 7;
const LAND: [&str; 3] = [
    "test:terrain/plain",
    "test:terrain/forest",
    "test:terrain/mountain",
];
const OCEAN: &str = "test:terrain/ocean";

#[test]
fn a_new_games_map_codes_are_the_interned_terrain_indices() {
    let mut s = Scenario::new("T-144");
    s.with_test_content().new_game(SEED, 1);
    let content = s.content();
    let expected: Vec<u32> = LAND
        .iter()
        .chain(std::iter::once(&OCEAN))
        .map(|id| s.terrain_code(id))
        .collect();
    let state = s.state();
    let total = state.map.total_tiles();
    let mut seen = std::collections::BTreeSet::new();
    for index in 0..total {
        let code = state
            .map
            .get(LayerKey::Terrain, index)
            .expect("every tile has a terrain code");
        assert!(
            expected.contains(&code),
            "tile {index} has code {code}, not one of the terrain indices {expected:?}"
        );
        seen.insert(code);
    }
    // Every land terrain the generator can write is walkable at its interned code.
    for id in LAND {
        let code = u8::try_from(s.terrain_code(id)).expect("fits a byte");
        assert_ne!(
            state.ruleset().move_costs.cost(WALKING, code),
            IMPASSABLE,
            "{id} is walkable under its map code"
        );
    }
    assert!(content.index_of(OCEAN).is_some());
    assert!(!seen.is_empty(), "the map has tiles");
}

#[test]
fn the_plain_code_is_the_one_the_walking_table_reads() {
    let mut s = Scenario::new("T-144");
    s.with_test_content().new_game(SEED, 1);
    let plain = s.terrain_code("test:terrain/plain");
    let plain = u8::try_from(plain).expect("fits a byte");
    assert_eq!(
        s.state().ruleset().move_costs.cost(WALKING, plain),
        2,
        "plain costs one full point, in half points"
    );
}
