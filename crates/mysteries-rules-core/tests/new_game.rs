//! T-030a: `new_game` generates the map and places one capital per requested slot, through one
//! transaction. Capitals sit on land, at least the minimum distance apart (wrapping east–west),
//! and each carries the capital spec: fortress, population, farmers, buildings and two units.
//! Terrain codes and the spec are test values; the real ones come from data/test-content in
//! `spec_matches_test_content`.

use mysteries_core::state::{City, Components};
use mysteries_core::GameState;
use mysteries_rules::Rules;
use mysteries_rules_core::mapgen::SliceGenerator;
use mysteries_rules_core::setup::{new_game, CapitalSpec, NewGame, SetupError};
use mysteries_std::value::Value;
use serde_json::Value as Json;

const PLAIN: u8 = 0;
const OCEAN: u8 = 3;

fn spec() -> CapitalSpec {
    CapitalSpec {
        units_by_race: Default::default(),
        population: 4,
        farmers: 3,
        fortress: true,
        buildings: vec![
            "test:building/barracks".into(),
            "test:building/granary".into(),
        ],
        units: vec!["test:unit/spearman".into(), "test:unit/swordsman".into()],
    }
}

fn setup(seed: u64, capitals: u8) -> NewGame {
    NewGame {
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
        seed,
        width: 30,
        height: 20,
        ocean: OCEAN,
        capitals,
        min_distance: 10,
        map_params: serde_json::json!({}),
        capital: spec(),
    }
}

fn generator() -> SliceGenerator {
    SliceGenerator::new(OCEAN, vec![PLAIN, 1, 2]).expect("valid terrains")
}

fn build(setup: &NewGame) -> Result<GameState, SetupError> {
    new_game(&generator(), &Rules::new(), setup)
}

fn cities(s: &GameState) -> Vec<&City> {
    s.cities.iter().map(|(_, c)| c).collect()
}

fn component<'a>(c: &'a Components, key: &str) -> Option<&'a Value> {
    c.get(key)
}

#[test]
fn places_the_requested_number_of_capitals() {
    let s = build(&setup(5, 4)).expect("setup builds");
    assert_eq!(cities(&s).len(), 4);
}

#[test]
fn every_capital_is_on_land() {
    let s = build(&setup(9, 3)).expect("setup builds");
    for city in cities(&s) {
        let index = s
            .map
            .index(mysteries_map::TileRef {
                plane: 0,
                x: city.x,
                y: city.y,
            })
            .unwrap();
        assert_ne!(
            s.map.get(mysteries_map::LayerKey::Terrain, index),
            Some(u32::from(OCEAN))
        );
    }
}

#[test]
fn capitals_keep_the_minimum_distance_across_the_wrap() {
    for seed in 1..=10 {
        let s = build(&setup(seed, 3)).expect("setup builds");
        let list = cities(&s);
        for (i, a) in list.iter().enumerate() {
            for b in &list[i + 1..] {
                let dx = a.x.abs_diff(b.x);
                let dx = dx.min(30 - dx);
                let dy = a.y.abs_diff(b.y);
                assert!(
                    dx.max(dy) >= 10,
                    "seed {seed}: capitals {a:?} and {b:?} too close"
                );
            }
        }
    }
}

#[test]
fn each_capital_has_the_spec() {
    let s = build(&setup(2, 2)).expect("setup builds");
    for (id, city) in s.cities.iter() {
        assert_eq!(
            component(&city.c, "core:component/fortress"),
            Some(&Value::Bool(true)),
            "{id:?}"
        );
        assert_eq!(
            component(&city.c, "core:component/population"),
            Some(&Value::Int(4))
        );
        assert_eq!(
            component(&city.c, "core:component/farmers"),
            Some(&Value::Int(3))
        );
        let buildings: Vec<&str> = match component(&city.c, "core:component/buildings") {
            Some(Value::List(items)) => items
                .iter()
                .filter_map(|v| match v {
                    Value::Text(t) => Some(t.as_str()),
                    _ => None,
                })
                .collect(),
            other => panic!("buildings are not a list: {other:?}"),
        };
        assert_eq!(
            buildings,
            ["test:building/barracks", "test:building/granary"]
        );
    }
}

/// Every key a capital's city or starting unit stores is Core-namespaced (T-140, design):
/// no `test:` key reaches saves from the base ruleset. The owner key is engine-owned,
/// so it is not written here.
#[test]
fn capital_keys_are_core_namespaced() {
    let s = build(&setup(2, 2)).expect("setup builds");
    for (_, city) in s.cities.iter() {
        for key in city.c.keys() {
            assert!(key.starts_with("core:component/"), "city key {key}");
        }
    }
    for (_, unit) in s.units.iter() {
        for key in unit.c.keys() {
            assert!(key.starts_with("core:component/"), "unit key {key}");
        }
    }
    assert!(!s.cities.is_empty());
}

#[test]
fn each_capital_has_two_starting_units_on_its_tile() {
    let s = build(&setup(4, 2)).expect("setup builds");
    for city in cities(&s) {
        let here: Vec<&mysteries_core::state::Unit> = s
            .units
            .iter()
            .map(|(_, u)| u)
            .filter(|u| u.x == city.x && u.y == city.y)
            .collect();
        assert_eq!(here.len(), 2);
    }
    assert_eq!(s.units.iter().count(), 4);
}

#[test]
fn same_seed_gives_the_same_capitals() {
    let a = build(&setup(12, 3)).expect("setup builds");
    let b = build(&setup(12, 3)).expect("setup builds");
    assert_eq!(a.hash(), b.hash());
}

#[test]
fn refuses_when_no_site_fits_and_changes_nothing() {
    let mut tight = setup(3, 3);
    tight.min_distance = 40;
    assert_eq!(build(&tight).err(), Some(SetupError::NoCapitalSite));
}

#[test]
fn spec_matches_test_content() {
    let dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let text = std::fs::read_to_string(dir.join("content/startingCity.json")).expect("file");
    let value: Json = serde_json::from_str(&text).expect("json");
    let record = &value.as_array().expect("array")[0];
    assert_eq!(record["population"], 4);
    assert_eq!(record["farmers"], 3);
    assert_eq!(record["fortress"], true);
    assert_eq!(record["units"].as_array().map(Vec::len), Some(2));
}

/// T-805: a capital asked for on a plane the world does not have is refused, and plane 0 asked
/// for explicitly builds the same game as no plane list (the golden hashes stay).
#[test]
fn a_capital_plane_the_world_lacks_is_refused() {
    let mut asked = setup(5, 2);
    asked.capital_planes = vec![0, 1];
    assert!(matches!(build(&asked), Err(SetupError::NoCapitalSite)));
    let mut zero = setup(5, 2);
    zero.capital_planes = vec![0, 0];
    assert_eq!(
        build(&zero).unwrap().hash(),
        build(&setup(5, 2)).unwrap().hash()
    );
}
