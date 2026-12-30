//! T-066: upkeep, the gold shortfall, food deficits and the reserve cap at end of turn (ECO-03,
//! ECO-06, ECO-13, SYS-06; design to design). Built from test content through the real session
//! host. The capital is population 4 with 3 farmers and 1 gold of tax per citizen (4 a turn); its
//! starting units have no record, so they cost nothing. Typed units are spawned and given a record.

use mysteries_core::debug::DebugOp;
use mysteries_core::state::OWNER;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_rules_core::setup::{FARMERS, POPULATION, UNIT_TYPE};
use mysteries_scenarios::Scenario;
use mysteries_std::ids::{CityId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::common::{buildings, city_value, end_turn, int};

const SEED: u64 = 17;
const SPEARMAN: &str = "test:unit/spearman";
const SWORDSMAN: &str = "test:unit/swordsman";
const BARRACKS: &str = "test:building/barracks";

/// Barracks cost 5 a turn; the spearman costs 3 a turn (its record sets it).
const BARRACKS_UPKEEP: &str = r#"[
  {"target":"test:building/barracks","patch":[{"op":"add","path":"/upkeep","value":5}]},
  {"target":"test:unit/spearman","patch":[{"op":"add","path":"/upkeepGold","value":3}]}
]"#;

/// Spearmen cost 10 gold a turn; swordsmen are heroes, which a shortfall never disbands. A unit
/// type is set only for a record with a combat profile, so the swordsman is given one.
const HEAVY_UPKEEP: &str = r#"[
  {"target":"test:unit/spearman","patch":[{"op":"add","path":"/upkeepGold","value":10}]},
  {"target":"test:unit/swordsman","patch":[
    {"op":"add","path":"/class","value":"hero"},
    {"op":"add","path":"/combat","value":{"figures":1,"hits":1,"melee":1,"defence":0}}
  ]}
]"#;

/// A one-seat game on the test content with `patch` after it. Returns the capital and its owner.
fn one_seat(s: &mut Scenario, patch: Option<&str>) -> (u32, WizardId) {
    match patch {
        Some(p) => s.with_test_content_patch(p),
        None => s.with_test_content(),
    };
    s.new_debug_game(SEED, 1);
    let city = s
        .state()
        .cities
        .iter()
        .next()
        .map(|(id, _)| id.0)
        .expect("the capital");
    let wizard = match city_value(s, city, OWNER) {
        Some(Value::Int(n)) => WizardId(u32::try_from(n).expect("wizard ID")),
        other => panic!("city {city} has no owner: {other:?}"),
    };
    (city, wizard)
}

fn gold(s: &Scenario, wizard: WizardId) -> i64 {
    s.state().wizards.get(&wizard).expect("wizard").gold
}

fn city_xy(state: &GameState, city: u32) -> (u16, u16) {
    let row = state.cities.get(&CityId(city)).expect("city");
    (row.x, row.y)
}

/// Spawns a unit on the city's tile and gives it `record`. Returns its ID.
fn spawn_typed(s: &mut Scenario, city: u32, record: &str) -> u32 {
    let (x, y) = city_xy(s.state(), city);
    let msg = s.submit(0, Command::Spawn { x, y });
    let unit = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event");
    s.debug(
        0,
        DebugOp::SetUnitType {
            unit,
            record: record.into(),
        },
    );
    unit
}

fn unit_alive(s: &Scenario, unit: u32) -> bool {
    s.state().units.get(&UnitId(unit)).is_some()
}

fn unit_type(s: &Scenario, unit: u32) -> Option<Value> {
    s.state()
        .units
        .get(&UnitId(unit))
        .and_then(|u| u.c.get(UNIT_TYPE).cloned())
}

#[test]
fn building_and_unit_upkeep_come_out_of_the_reserve() {
    // AT-ECO-03: building upkeep 5 and unit upkeep 3 take 8 from the reserve, on top of the tax
    // (4) and the capital's other upkeep (none: its starting units have no record).
    let mut s = Scenario::new("AT-ECO-03");
    let (city, wizard) = one_seat(&mut s, Some(BARRACKS_UPKEEP));
    assert!(buildings(&s, city).contains(&BARRACKS.to_string()));
    spawn_typed(&mut s, city, SPEARMAN);
    s.give_gold(0, wizard.0, 100);
    end_turn(&mut s);
    assert_eq!(gold(&s, wizard), 100 + 4 - 5 - 3, "tax 4, less 5 and 3");
    s.expect_identical_replay();
}

#[test]
fn a_shortfall_disbands_the_newest_normal_units_and_keeps_buildings_and_heroes() {
    // AT-ECO-13: no gold, and 4 of tax against 21 of upkeep. The two spearmen (10 each) are
    // disbanded newest first, and the hero (swordsman, 1 gold) and the barracks stay.
    let mut s = Scenario::new("AT-ECO-13");
    let (city, wizard) = one_seat(&mut s, Some(HEAVY_UPKEEP));
    let older = spawn_typed(&mut s, city, SPEARMAN);
    let newer = spawn_typed(&mut s, city, SPEARMAN);
    let hero = spawn_typed(&mut s, city, SWORDSMAN);
    assert_eq!(gold(&s, wizard), 0);

    let events = end_turn(&mut s);

    assert!(!unit_alive(&s, newer), "the newest spearman is disbanded");
    assert!(
        !unit_alive(&s, older),
        "then the older one, which covers the rest"
    );
    assert!(unit_alive(&s, hero), "heroes are kept");
    assert_eq!(unit_type(&s, hero), Some(Value::Text(SWORDSMAN.into())));
    assert!(
        buildings(&s, city).contains(&BARRACKS.to_string()),
        "no building is sold"
    );
    assert_eq!(
        gold(&s, wizard),
        3,
        "4 of tax less the 1 the hero still costs"
    );

    let disbanded: Vec<u32> = events
        .iter()
        .filter_map(|k| match k {
            EventKind::UnitDisbanded {
                unit,
                wizard: w,
                shortfall: true,
            } if *w == wizard.0 => Some(*unit),
            _ => None,
        })
        .collect();
    assert_eq!(
        disbanded,
        [newer, older],
        "one loss reported per unit, newest first"
    );
    s.expect_identical_replay();
}

#[test]
fn a_food_deficit_shrinks_the_city_at_growth_of_deficit_times_five() {
    // AT-ECO-06: food is 6 against 4 citizens and 8 units on the tile: a deficit of 6. Growth is 6 × 5 = 30 points lost a turn, against a threshold of 100, so the fourth turn
    // takes a citizen and the stock is left at -20 (-120 + 100).
    let mut s = Scenario::new("AT-ECO-06");
    let (city, wizard) = one_seat(&mut s, None);
    let (x, y) = {
        let row = s
            .state()
            .cities
            .get(&mysteries_std::ids::CityId(city))
            .expect("city");
        (row.x, row.y)
    };
    let starting_units: Vec<u32> = s
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.x == x && u.y == y)
        .map(|(id, _)| id.0)
        .collect();
    for unit in starting_units {
        s.debug(
            0,
            DebugOp::SetUnitOwner {
                unit,
                wizard: wizard.0,
            },
        );
    }
    // Three farmers feed the four citizens and the two units (CTY-06 minimum). Six more units on
    // the tile then cost 6 food more than the farmers make: the deficit of 6.
    s.submit(0, Command::CitySetFarmers { city, farmers: 3 });
    for _ in 0..6 {
        s.add_unit(0, x, y);
    }
    let tile_units: Vec<u32> = s
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.x == x && u.y == y && u.owner.is_none())
        .map(|(id, _)| id.0)
        .collect();
    for unit in tile_units {
        s.debug(
            0,
            DebugOp::SetUnitOwner {
                unit,
                wizard: wizard.0,
            },
        );
    }
    let units_before = s.state().units.iter().count();
    let mut shrank_on = None;
    for turn in 1..=6 {
        let events = end_turn(&mut s);
        if events
            .iter()
            .any(|k| matches!(k, EventKind::CityShrank { city: c, .. } if *c == city))
        {
            shrank_on = Some(turn);
            break;
        }
    }
    assert_eq!(shrank_on, Some(4), "the fourth turn takes a citizen");
    assert_eq!(int(&s, city, POPULATION), 3);
    assert_eq!(int(&s, city, FARMERS), 3);
    assert_eq!(
        s.state().units.iter().count(),
        units_before,
        "no unit starved"
    );
    s.expect_identical_replay();
}

#[test]
fn gold_above_the_reserve_cap_is_cut_to_the_cap_at_end_of_turn() {
    // SYS-06: 29,996 plus 4 of tax is exactly 30,000, which stays. 29,999 plus 4 is cut to 30,000.
    let mut s = Scenario::new("SYS-06");
    let (_, wizard) = one_seat(&mut s, None);
    s.give_gold(0, wizard.0, 29_996);
    end_turn(&mut s);
    assert_eq!(gold(&s, wizard), 30_000);

    let mut s = Scenario::new("SYS-06");
    let (_, wizard) = one_seat(&mut s, None);
    s.give_gold(0, wizard.0, 29_999);
    end_turn(&mut s);
    assert_eq!(gold(&s, wizard), 30_000, "the cap clips the surplus");
    s.expect_identical_replay();
}

#[test]
fn a_wizard_with_gold_to_spare_loses_no_unit_and_keeps_the_reserve() {
    // Upkeep is paid from the reserve: with enough gold no unit is disbanded.
    let mut s = Scenario::new("ECO-13");
    let (city, wizard) = one_seat(&mut s, Some(HEAVY_UPKEEP));
    let unit = spawn_typed(&mut s, city, SPEARMAN);
    s.give_gold(0, wizard.0, 50);
    let events = end_turn(&mut s);
    assert!(unit_alive(&s, unit));
    assert!(!events
        .iter()
        .any(|k| matches!(k, EventKind::UnitDisbanded { .. })));
    assert_eq!(gold(&s, wizard), 50 + 4 - 10);
}

#[test]
fn at_sys_04_gold_is_capped_at_30000_at_end_of_turn() {
    // AT-SYS-04: gold 29,990, income 50 -> 30,000. A capital of population 61 pays 50 of income
    // at end of turn (probed: 60 pays 49, 62 pays 51), so the surplus is clipped to the cap.
    let mut s = Scenario::new("AT-SYS-04");
    let (city, wizard) = one_seat(&mut s, None);
    s.set_city_int(0, city, POPULATION, 61);
    s.give_gold(0, wizard.0, 29_990);
    end_turn(&mut s);
    assert_eq!(gold(&s, wizard), 30_000);
    s.expect_identical_replay();
}

#[test]
fn disbanding_transport_on_mana_shortfall_emits_disbanded_for_drowned_passenger() {
    let frozen = mysteries_scenarios::core_wizards::core_frozen();
    let mut s = Scenario::new("ECO-13-DROWN");
    s.with_content(frozen.content().clone());
    s.hotseat(SEED, 1);
    let wizard = s
        .state()
        .wizards
        .iter()
        .next()
        .map(|(id, _)| *id)
        .expect("wizard");
    let ocean = s.terrain_code("core:terrain/ocean");
    let grass = s.terrain_code("core:terrain/grassland");
    s.set_terrain(0, 10, 5, grass);
    s.set_terrain(0, 11, 5, ocean);

    let spawn_core = |s: &mut Scenario, x: u16, y: u16, record: &str| -> u32 {
        s.add_unit(0, x, y);
        let unit = s
            .state()
            .units
            .iter()
            .map(|(id, _)| id.0)
            .max()
            .expect("added unit");
        s.debug(
            0,
            DebugOp::SetUnitOwner {
                unit,
                wizard: wizard.0,
            },
        );
        s.debug(
            0,
            DebugOp::SetUnitType {
                unit,
                record: record.into(),
            },
        );
        unit
    };

    // Give gold so the passenger isn't disbanded for gold, and put 0% power into mana so the
    // sky-isle disbands on mana shortfall.
    s.give_gold(0, wizard.0, 100);
    s.submit(
        0,
        Command::MagicSetSplit {
            wizard: wizard.0,
            slider: "mana".into(),
            share: 0,
        },
    );

    let passenger = spawn_core(&mut s, 10, 5, "core:unit/human-spearmen");
    // Advance one turn so the newly spawned spearman receives its movement points.
    end_turn(&mut s);

    let island = spawn_core(&mut s, 11, 5, "core:unit/sky-isle");
    s.submit(
        0,
        Command::UnitMove {
            units: vec![passenger],
            path: vec![
                mysteries_map::TileRef {
                    plane: 0,
                    x: 10,
                    y: 5,
                },
                mysteries_map::TileRef {
                    plane: 0,
                    x: 11,
                    y: 5,
                },
            ],
        },
    );
    assert_eq!(
        mysteries_core::transport::passengers(s.state(), UnitId(island)),
        vec![UnitId(passenger)]
    );

    let events = end_turn(&mut s);

    assert!(!unit_alive(&s, island), "sky-isle disbands");
    assert!(!unit_alive(&s, passenger), "carried land unit drowns");

    let disbanded: Vec<u32> = events
        .iter()
        .filter_map(|k| match k {
            EventKind::UnitDisbanded {
                unit,
                wizard: w,
                shortfall: true,
            } if *w == wizard.0 => Some(*unit),
            _ => None,
        })
        .collect();
    assert!(
        disbanded.contains(&island),
        "sky-isle should emit UnitDisbanded, got {disbanded:?}"
    );
    assert!(
        disbanded.contains(&passenger),
        "drowned passenger should emit UnitDisbanded, got {disbanded:?}"
    );
    s.expect_identical_replay();
}
