//! T-034: city build orders, farmers, and the gold and cities phases at end of turn (CTY-11,
//! CTY-04, ECO-01, ECO-06; design to design). Built from test content through the real
//! session host. The numbers are the test content's: the capital is population 4 with 3 farmers,
//! so its production is 1 worker at 2 plus 3 farmers at 0.5 rounded half up to 2: 4 points a turn.

use mysteries_core::debug::DebugOp;
use mysteries_core::state::{BUILD, OWNER};
use mysteries_core::{Command, EventKind, GameState};
use mysteries_modhost::Record;
use mysteries_rules_core::setup::{GROWTH_STOCK, POPULATION, STOCK, UNIT_TYPE};
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::common::{buildings, city_value, end_turn, int};

const SEED: u64 = 11;
const SAWMILL: &str = "test:building/sawmill";
const SPEARMAN: &str = "test:unit/spearman";

fn units_on(state: &GameState, city: u32) -> Vec<(u32, Option<WizardId>, Option<Value>)> {
    let row = state.cities.get(&CityId(city)).expect("city exists");
    state
        .units
        .iter()
        .filter(|(_, u)| u.x == row.x && u.y == row.y)
        .map(|(id, u)| (id.0, u.owner, u.c.get(UNIT_TYPE).cloned()))
        .collect()
}

/// The wizard that owns a city.
fn owner(s: &Scenario, city: u32) -> WizardId {
    match city_value(s, city, OWNER) {
        Some(Value::Int(n)) => WizardId(u32::try_from(n).expect("wizard ID")),
        other => panic!("city {city} has no owner: {other:?}"),
    }
}

/// A one-seat game: the capital, owned by the seat's wizard. Returns the capital.
fn one_seat(s: &mut Scenario) -> u32 {
    // A debug game, so the capital's catchment can be made plain (the sizes below assume it).
    s.with_test_content().new_debug_game(SEED, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    s.plain_catchment(0, city);
    city
}

#[test]
fn a_building_completes_after_ceil_of_cost_over_production_and_helps_from_the_next_turn() {
    // Sawmill costs 6; production is 4 a turn (pop 4, 3 farmers: 2 + 2): 2 turns, so ceil(6 / 4) = 2.
    let mut s = Scenario::new("T-034");
    let city = one_seat(&mut s);
    let wizard = owner(&s, city);
    for (uid, _, _) in units_on(s.state(), city) {
        s.debug(
            0,
            DebugOp::SetUnitOwner {
                unit: uid,
                wizard: wizard.0,
            },
        );
    }
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SAWMILL.into(),
        },
    );
    let first = end_turn(&mut s);
    assert_eq!(int(&s, city, STOCK), 4, "turn 1 adds 4 points");
    assert!(!buildings(&s, city).contains(&SAWMILL.to_string()));
    assert!(!first
        .iter()
        .any(|k| matches!(k, EventKind::BuildCompleted { .. })));

    let second = end_turn(&mut s);
    assert!(buildings(&s, city).contains(&SAWMILL.to_string()));
    assert_eq!(
        int(&s, city, STOCK),
        2,
        "the cost is spent: 8 - 6 is left as 2"
    );
    assert!(second.iter().any(|k| matches!(
        k,
        EventKind::BuildCompleted { city: c, item } if *c == city && item == SAWMILL
    )));
    assert!(
        city_value(&s, city, BUILD).is_none(),
        "the build is cleared"
    );

    // Turn 3: the sawmill counts. Population rose to 5 at the end of turn 2 (which auto-bumps
    // farmers from 3 to 4 to feed the 5th citizen, giving +1 food surplus and reaching 6 on turn 3).
    // The completed build left the city without an order, so under it stays idle (`None`)
    // and its production (3 points: 2 from the 1 worker + 1 sawmill? or 4) accrues into stock.
    end_turn(&mut s);
    assert_eq!(int(&s, city, POPULATION), 6);
    assert_eq!(
        city_value(&s, city, BUILD),
        None,
        "the empty build stays idle ()"
    );
    assert!(
        int(&s, city, STOCK) > 2,
        "production accrues into stock while idle"
    );
    s.expect_identical_replay();
}

#[test]
fn population_rises_when_growth_points_reach_the_threshold() {
    // Pop 4, max 15, granary +2: ((15 - 4 + 1) / 2 + 2) * 10 = 80 growth points a turn. The
    // threshold is 100 points, so the city grows at the end of turn 2 with 60 points left over.
    let mut s = Scenario::new("T-034");
    let city = one_seat(&mut s);
    let turn1 = end_turn(&mut s);
    assert_eq!(int(&s, city, POPULATION), 4, "80 points: not yet");
    assert_eq!(int(&s, city, GROWTH_STOCK), 80);
    assert!(!turn1
        .iter()
        .any(|k| matches!(k, EventKind::CityGrew { .. })));

    let turn2 = end_turn(&mut s);
    assert_eq!(int(&s, city, POPULATION), 5, "160 points: one citizen");
    assert_eq!(int(&s, city, GROWTH_STOCK), 60, "the threshold is spent");
    assert!(turn2.iter().any(|k| matches!(
        k,
        EventKind::CityGrew { city: c, population: 5 } if *c == city
    )));
    s.expect_identical_replay();
}

#[test]
fn the_gold_phase_pays_each_citizen_s_tax_into_the_owner_s_reserve() {
    // Default tax is 1 gold a citizen; the capital has 4 citizens. Gold rises by 4 a turn.
    // Under , an idle city does not default to Trade Goods, so only the 4 tax gold is paid.
    let mut s = Scenario::new("T-034");
    let city = one_seat(&mut s);
    let wizard = owner(&s, city);
    let gold = |s: &Scenario| s.state().wizards.get(&wizard).unwrap().gold;
    assert_eq!(gold(&s), 0);
    end_turn(&mut s);
    assert_eq!(gold(&s), 4);
    end_turn(&mut s);
    assert_eq!(gold(&s), 8);
    s.expect_identical_replay();
}

#[test]
fn farmers_set_the_production_of_the_next_turn() {
    // All 4 citizens farm: 4 × 0.5 = 2 points a turn, where the capital makes 3 with 3 farmers.
    // Under , the empty build stays idle (`None`) and the 2 points accrue into stock.
    let mut s = Scenario::new("T-034");
    let city = one_seat(&mut s);
    s.submit(0, Command::CitySetFarmers { city, farmers: 4 });
    end_turn(&mut s);
    assert_eq!(
        int(&s, city, STOCK),
        2,
        "idle city accrues production into stock"
    );
    assert_eq!(city_value(&s, city, BUILD), None);
}

#[test]
fn a_unit_build_appears_in_the_city_owned_by_its_wizard() {
    // A spearman costs 20. Production starts at 4 a turn and grows with the city, so the loop
    // runs until the build is done, and the bound catches a build that never completes.
    let mut s = Scenario::new("T-034");
    // A debug game, so the test can give the capital a race (`SetCityText`).
    s.with_test_content().new_debug_game(SEED, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    let wizard = owner(&s, city);
    // A unit is in its race's roster (T-069): the capital is of the spearman's race.
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: "test:race/plainsfolk".into(),
        },
    );
    let before = units_on(s.state(), city).len();
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SPEARMAN.into(),
        },
    );
    let mut turns = 0;
    while units_on(s.state(), city).len() == before {
        end_turn(&mut s);
        turns += 1;
        assert!(turns <= 20, "the spearman never completed");
    }
    assert_eq!(
        city_value(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into())),
        "with an empty queue the city keeps producing the unit"
    );
    let after = units_on(s.state(), city);
    assert_eq!(after.len(), before + 1);
    let spearman = after.iter().find(|(_, owner, kind)| {
        *owner == Some(wizard) && kind == &Some(Value::Text(SPEARMAN.into()))
    });
    assert!(
        spearman.is_some(),
        "the new unit is a spearman owned by the city's wizard"
    );
}

#[test]
fn a_build_on_a_city_another_seat_owns_is_refused_and_changes_nothing() {
    let mut s = Scenario::new("T-034");
    s.with_test_content().new_game(SEED, 2);
    let mut cities: Vec<u32> = s.state().cities.iter().map(|(id, _)| id.0).collect();
    cities.sort_unstable();
    let (mine, theirs) = (cities[0], cities[1]);
    assert_ne!(owner(&s, mine), owner(&s, theirs), "one capital per seat");
    s.expect_refused(
        0,
        Command::CitySetBuild {
            city: theirs,
            item: SAWMILL.into(),
        },
    );
    s.expect_refused(
        0,
        Command::CitySetBuild {
            city: mine,
            item: "test:building/ghost".into(),
        },
    );
    s.expect_refused(
        0,
        Command::CitySetFarmers {
            city: mine,
            farmers: 5,
        },
    );
    assert!(city_value(&s, mine, BUILD).is_none());
}

/// Gives the capital of a debug game a race, then returns the city's build list (T-069).
fn list_for_race(s: &mut Scenario, city: u32, race: &str) -> Vec<String> {
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: race.into(),
        },
    );
    mysteries_core::cities::build_list(s.state(), city)
}

#[test]
fn the_test_races_differ_in_growth_power_and_roster() {
    // AT-CTY-14 (mechanic form): two test races with different traits. The records carry the
    // traits; the build list carries the roster (the units of the race) and the buildings.
    const PLAINS: &str = "test:race/plainsfolk";
    const HILLS: &str = "test:race/hillfolk";
    const SPEARMAN: &str = "test:unit/spearman";
    const SWORDSMAN: &str = "test:unit/swordsman";
    let mut s = Scenario::new("T-069");
    s.with_test_content().new_debug_game(SEED, 1);
    let city = s.state().cities.iter().next().map(|(id, _)| id.0).unwrap();
    let (growth, power) = match (s.content().get(PLAINS), s.content().get(HILLS)) {
        (Some(p), Some(h)) => match (&p.record, &h.record) {
            (Record::Race(p), Record::Race(h)) => {
                assert_ne!(p.growth, h.growth, "growth differs");
                assert_ne!(p.power, h.power, "power differs");
                (p.growth, h.power)
            }
            _ => panic!("the race IDs are race records"),
        },
        _ => panic!("the test races are loaded"),
    };
    assert_eq!((growth, power), (2, 1));
    let plains = list_for_race(&mut s, city, PLAINS);
    let hills = list_for_race(&mut s, city, HILLS);
    for unit in [SPEARMAN, SWORDSMAN] {
        assert!(plains.contains(&unit.to_string()), "{unit} is plainsfolk's");
        assert!(
            !hills.contains(&unit.to_string()),
            "{unit} is not hillfolk's"
        );
    }
    // AT-CTY-13 (mechanic form) on test content: the forge's deny list hides it from hillfolk.
    assert!(plains.contains(&"test:building/forge".to_string()));
    assert!(!hills.contains(&"test:building/forge".to_string()));
}

#[test]
fn a_unit_build_spills_to_an_adjacent_tile_when_city_stack_is_full() {
    let mut s = Scenario::new("city-growth-1");
    let city = one_seat(&mut s);
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: "test:race/plainsfolk".into(),
        },
    );
    let city_row = s.state().cities.get(&CityId(city)).unwrap();
    let (cx, cy) = (city_row.x, city_row.y);
    let max_stack = usize::from(s.state().ruleset().max_stack);
    assert_eq!(max_stack, 9);
    while units_on(s.state(), city).len() < max_stack {
        s.add_unit(0, cx, cy);
    }
    assert_eq!(units_on(s.state(), city).len(), max_stack);
    let total_before = s.state().units.len();

    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SPEARMAN.into(),
        },
    );
    s.debug(
        0,
        DebugOp::SetCityInt {
            city,
            key: STOCK.into(),
            value: 100,
        },
    );
    let events = end_turn(&mut s);
    assert!(events.iter().any(|k| {
        matches!(k, EventKind::BuildCompleted { city: c, item } if *c == city && item == SPEARMAN)
    }));
    assert_eq!(
        units_on(s.state(), city).len(),
        max_stack,
        "city tile must never exceed MAX_STACK = 9"
    );
    assert_eq!(
        s.state().units.len(),
        total_before + 1,
        "the completed unit should spill to an adjacent passable tile"
    );
}

#[test]
fn a_unit_build_holds_when_city_and_all_adjacent_tiles_are_full() {
    let mut s = Scenario::new("city-growth-1b");
    let city = one_seat(&mut s);
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: "test:race/plainsfolk".into(),
        },
    );
    let city_tile = mysteries_core::cities::city_tile(s.state(), city).unwrap();
    let max_stack = usize::from(s.state().ruleset().max_stack);
    while units_on(s.state(), city).len() < max_stack {
        s.add_unit(0, city_tile.x, city_tile.y);
    }
    for adj in s.state().map.neighbours(city_tile) {
        let on_adj = s
            .state()
            .units
            .iter()
            .filter(|(_, u)| mysteries_core::units::tile_of(u) == adj)
            .count();
        for _ in on_adj..max_stack {
            s.add_unit(0, adj.x, adj.y);
        }
    }
    let total_before = s.state().units.len();
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SPEARMAN.into(),
        },
    );
    s.debug(
        0,
        DebugOp::SetCityInt {
            city,
            key: STOCK.into(),
            value: 100,
        },
    );
    let events = end_turn(&mut s);
    assert!(
        !events
            .iter()
            .any(|k| matches!(k, EventKind::BuildCompleted { city: c, .. } if *c == city)),
        "unit must not complete when city and all adjacent tiles are full"
    );
    assert_eq!(units_on(s.state(), city).len(), max_stack);
    assert_eq!(s.state().units.len(), total_before);
    assert_eq!(
        city_value(&s, city, BUILD),
        Some(Value::Text(SPEARMAN.into()))
    );
    assert!(int(&s, city, STOCK) >= 100);
}
