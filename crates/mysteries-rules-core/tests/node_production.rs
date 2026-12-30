//! T-142a1: node squares and terrain ranges add to a city's production percent (CTY-10, WLD-06,
//! WLD-10). Hand-made maps, so each number is worked out here. Mountain and hills squares use the
//! terrain `productionPct` (already read by the catchment); the node squares are sites.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, Site, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_map::{LayerKey, TileRef};
use mysteries_rules_core::catchment::{self, CatchmentRules, Landscape};
use mysteries_rules_core::nodes::NODE_KIND;
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_rules_core::site_mapgen::{KIND_KEY, NODE_TYPE_KEY};
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const CHAOS: &str = "core:realm/chaos";
const NATURE: &str = "core:realm/nature";
const SORCERY: &str = "core:realm/sorcery";
const MOUNTAIN: u8 = 3;

fn values() -> BTreeMap<String, i64> {
    [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

/// Chaos +5 and Nature +3 (the base values; Gaia's Blessing is T-084a), mountains +5.
fn landscape() -> Landscape {
    Landscape {
        production_pct: [(MOUNTAIN, 5i64)].into_iter().collect(),
        node_production_pct: [(CHAOS.to_string(), 5i64), (NATURE.to_string(), 3i64)]
            .into_iter()
            .collect(),
        ..Default::default()
    }
}

fn game(at: &[(u16, u16)]) -> (GameState, Vec<CityId>) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    };
    let ids = at
        .iter()
        .map(|&(x, y)| {
            let (id, _) = transact(&mut s, |tx| {
                let mut c = Components::new();
                c.insert(POPULATION.into(), Value::Int(4));
                c.insert(FARMERS.into(), Value::Int(2));
                c.insert(BUILDINGS.into(), Value::List(Vec::new()));
                c.insert(STOCK.into(), Value::Int(0));
                c.insert(OWNER.into(), Value::Int(1));
                Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
            })
            .unwrap();
            CityId(id)
        })
        .collect();
    (s, ids)
}

/// A node of `realm` on the square (x, y).
fn node(s: &mut GameState, x: u16, y: u16, realm: &str) {
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(KIND_KEY.into(), Value::Text(NODE_KIND.into()));
        c.insert(NODE_TYPE_KEY.into(), Value::Text(realm.into()));
        tx.create_site(Site {
            x,
            y,
            plane: 0,
            portal_to: None,
            c,
        })
    })
    .unwrap();
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, code: u8) {
    let index = s.map.index(TileRef { plane: 0, x, y }).unwrap();
    s.map
        .write(LayerKey::Terrain, index, u32::from(code))
        .unwrap();
}

fn production(s: &GameState, city: CityId, land: &Landscape) -> i64 {
    let rules = CatchmentRules::from_values(&values()).unwrap();
    catchment::read(s, city, &rules, land)
        .expect("the city is there")
        .production_pct
}

#[test]
fn a_chaos_node_on_the_city_square_gives_five_percent() {
    let (mut s, ids) = game(&[(10, 10)]);
    node(&mut s, 10, 10, CHAOS);
    assert_eq!(production(&s, ids[0], &landscape()), 5);
}

#[test]
fn a_nature_node_in_the_catchment_gives_three_percent() {
    let (mut s, ids) = game(&[(10, 10)]);
    node(&mut s, 11, 10, NATURE);
    assert_eq!(production(&s, ids[0], &landscape()), 3);
}

#[test]
fn a_node_outside_the_catchment_gives_nothing() {
    // Radius 2 with corners cut: x = 16 is three squares from x = 10 (outside the 5 × 5).
    let (mut s, ids) = game(&[(10, 10)]);
    node(&mut s, 16, 10, CHAOS);
    assert_eq!(production(&s, ids[0], &landscape()), 0);
}

#[test]
fn a_node_on_a_shared_square_gives_half_rounded_down() {
    // Cities at (10, 10) and (11, 10) both hold (10, 11). A Chaos node there: 5 halved is 2.
    let (mut s, ids) = game(&[(10, 10), (11, 10)]);
    node(&mut s, 10, 11, CHAOS);
    assert_eq!(production(&s, ids[0], &landscape()), 2);
    assert_eq!(production(&s, ids[1], &landscape()), 2);
}

#[test]
fn a_shared_nature_node_gives_one_percent() {
    // Nature 3 halved, rounded down, is 1.
    let (mut s, ids) = game(&[(10, 10), (11, 10)]);
    node(&mut s, 10, 11, NATURE);
    assert_eq!(production(&s, ids[0], &landscape()), 1);
}

#[test]
fn a_realm_missing_from_the_table_gives_nothing() {
    // Sorcery nodes give no production (WLD-06 lists Chaos and Nature only).
    let (mut s, ids) = game(&[(10, 10)]);
    node(&mut s, 10, 10, SORCERY);
    assert_eq!(production(&s, ids[0], &landscape()), 0);
}

#[test]
fn a_mountain_square_and_a_chaos_node_add_in_one_group() {
    // Mountain 5 from the terrain record, Chaos 5 from the node: 10 in total.
    let (mut s, ids) = game(&[(10, 10)]);
    set_terrain(&mut s, 10, 11, MOUNTAIN);
    node(&mut s, 9, 10, CHAOS);
    assert_eq!(production(&s, ids[0], &landscape()), 10);
}

#[test]
fn a_shared_mountain_gives_half_as_a_single_tile() {
    // Only the terrain bonus on a shared square: 5 halved, rounded down, is 2.
    let (mut s, ids) = game(&[(10, 10), (11, 10)]);
    set_terrain(&mut s, 10, 11, MOUNTAIN);
    assert_eq!(production(&s, ids[0], &landscape()), 2);
}
