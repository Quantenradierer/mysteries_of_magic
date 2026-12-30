//! T-068: settlers found outposts (CTY-01), outposts grow and shrink by rolls and become cities at
//! ten houses (CTY-02), and a settler build costs the city population (CTY-05). Built from test
//! content through the real session host (design to design).

use mysteries_core::debug::DebugOp;
use mysteries_core::state::OWNER;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_rules_core::setup::{FARMERS, HOUSES, POPULATION, STOCK, UNIT_TYPE};
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_scenarios::Scenario;
use mysteries_std::ids::{CityId, WizardId};
use mysteries_std::value::Value;

use crate::common::{city_value, end_turn, int};

const SEED: u64 = 11;
const SETTLERS: &str = "test:unit/settlers";
const PLAINSFOLK: &str = "test:race/plainsfolk";
const PLAIN_ID: &str = "test:terrain/plain";
const OCEAN_ID: &str = "test:terrain/ocean";

fn capital(s: &Scenario) -> u32 {
    s.state().cities.iter().next().map(|(id, _)| id.0).unwrap()
}

fn wizard_of_city(s: &Scenario, city: u32) -> WizardId {
    match city_value(s, city, OWNER) {
        Some(Value::Int(n)) => WizardId(u32::try_from(n).expect("wizard ID")),
        other => panic!("city {city} has no owner: {other:?}"),
    }
}

/// A one-seat debug game whose capital is of the plainsfolk race.
fn one_seat(s: &mut Scenario) -> u32 {
    s.with_test_content().new_debug_game(SEED, 1);
    let city = capital(s);
    s.debug(
        0,
        DebugOp::SetCityText {
            city,
            key: RACE_KEY.into(),
            value: PLAINSFOLK.into(),
        },
    );
    city
}

/// The tile `steps` squares from `from` along x (negative: west), if on the map.
fn step_x(
    s: &Scenario,
    from: mysteries_map::TileRef,
    steps: i32,
) -> Option<mysteries_map::TileRef> {
    s.state().map.step(from, steps, 0)
}

fn centre_of(s: &Scenario, city: u32) -> mysteries_map::TileRef {
    let row = s
        .state()
        .cities
        .get(&CityId(city))
        .expect("the city exists");
    mysteries_map::TileRef {
        plane: 0,
        x: row.x,
        y: row.y,
    }
}

/// A settler of the capital's wizard on a plain tile, spawned through the real command so it
/// carries its movement like any in-game unit (founding needs movement points, ), then
/// typed and owned through debug commands.
fn settler_at(s: &mut Scenario, tile: mysteries_map::TileRef, wizard: WizardId) -> u32 {
    let plain = s.terrain_code(PLAIN_ID);
    s.set_terrain(0, tile.x, tile.y, plain);
    let msg = s.submit(
        0,
        Command::Spawn {
            x: tile.x,
            y: tile.y,
        },
    );
    let unit = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("the settler was spawned");
    s.debug(
        0,
        DebugOp::SetUnitType {
            unit,
            record: SETTLERS.into(),
        },
    );
    s.debug(
        0,
        DebugOp::SetUnitOwner {
            unit,
            wizard: wizard.0,
        },
    );
    unit
}

fn settlers_on(state: &GameState, x: u16, y: u16) -> usize {
    state
        .units
        .iter()
        .filter(|(_, u)| u.x == x && u.y == y)
        .filter(|(_, u)| matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if t == SETTLERS))
        .count()
}

/// Founds an outpost four squares from the capital and returns its city ID.
fn found_outpost(s: &mut Scenario, city: u32) -> u32 {
    let wizard = wizard_of_city(s, city);
    let centre = centre_of(s, city);
    let far = step_x(s, centre, 4)
        .or_else(|| step_x(s, centre, -4))
        .expect("a tile four squares away is on the map");
    let settler = settler_at(s, far, wizard);
    let msg = s.submit(0, Command::UnitFoundCity { unit: settler });
    msg.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::OutpostFounded { city } => Some(city),
            _ => None,
        })
        .expect("founding raises OutpostFounded")
}

#[test]
fn a_settler_founds_an_outpost_only_four_squares_from_a_city() {
    // AT-CTY-01: refused at 3 squares; at 4 an outpost of the settlers' race is founded, with
    // 3 houses, and the settler is used up.
    let mut s = Scenario::new("T-068");
    let city = one_seat(&mut s);
    let wizard = wizard_of_city(&s, city);
    let centre = centre_of(&s, city);
    let near = step_x(&s, centre, 3)
        .or_else(|| step_x(&s, centre, -3))
        .expect("a tile three squares away is on the map");
    let settler_near = settler_at(&mut s, near, wizard);
    s.expect_refused(0, Command::UnitFoundCity { unit: settler_near });

    let far = step_x(&s, centre, 4)
        .or_else(|| step_x(&s, centre, -4))
        .expect("a tile four squares away is on the map");
    let settler = settler_at(&mut s, far, wizard);
    let msg = s.submit(0, Command::UnitFoundCity { unit: settler });
    let outpost = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::OutpostFounded { city } => Some(city),
            _ => None,
        })
        .expect("founding raises OutpostFounded");

    let row = s
        .state()
        .cities
        .get(&CityId(outpost))
        .expect("the outpost exists");
    assert_eq!((row.x, row.y), (far.x, far.y));
    assert_eq!(
        int(&s, outpost, HOUSES),
        3,
        "an outpost starts with 3 houses"
    );
    assert_eq!(
        city_value(&s, outpost, RACE_KEY),
        Some(Value::Text(PLAINSFOLK.into())),
        "the outpost takes the settlers' race"
    );
    assert_eq!(
        city_value(&s, outpost, OWNER),
        Some(Value::Int(i64::from(wizard.0)))
    );
    assert!(
        city_value(&s, outpost, POPULATION).is_none(),
        "an outpost has no population"
    );
    assert_eq!(
        settlers_on(s.state(), far.x, far.y),
        0,
        "the settler is used up"
    );
    s.expect_identical_replay();
}

#[test]
fn a_settler_cannot_found_a_city_on_water() {
    let mut s = Scenario::new("T-068");
    let city = one_seat(&mut s);
    let wizard = wizard_of_city(&s, city);
    let centre = centre_of(&s, city);
    let far = step_x(&s, centre, 4)
        .or_else(|| step_x(&s, centre, -4))
        .expect("a tile four squares away is on the map");
    let settler = settler_at(&mut s, far, wizard);
    let ocean = s.terrain_code(OCEAN_ID);
    s.set_terrain(0, far.x, far.y, ocean);
    s.expect_refused(0, Command::UnitFoundCity { unit: settler });
}

#[test]
fn an_outpost_changes_houses_by_rolls_and_becomes_a_city_at_ten() {
    // AT-CTY-02: each turn the houses change by the growth and shrink rolls; at ten houses the
    // outpost becomes a city of population 1. The counter phase saturates (T-145), so the test
    // runs on the rolls alone and needs no debug write to the houses.
    let mut s = Scenario::new("T-068");
    let city = one_seat(&mut s);
    let outpost = found_outpost(&mut s, city);
    // The outpost's chance to grow is half its food in percent: plain squares make it large.
    s.plain_catchment(0, outpost);

    let mut changed = 0;
    for _ in 0..6 {
        let events = end_turn(&mut s);
        assert!(
            !events
                .iter()
                .any(|k| matches!(k, EventKind::OutpostLost { city } if *city == outpost)),
            "the outpost should not be lost under this seed"
        );
        changed += events
            .iter()
            .filter(|k| matches!(k, EventKind::OutpostChanged { city, .. } if *city == outpost))
            .count();
    }
    assert!(changed > 0, "the rolls changed the houses at least once");
    assert!(
        city_value(&s, outpost, POPULATION).is_none(),
        "still an outpost"
    );

    let mut became_city = false;
    for _ in 0..40 {
        let events = end_turn(&mut s);
        if events
            .iter()
            .any(|k| matches!(k, EventKind::CityGrew { city, population: 1 } if *city == outpost))
        {
            became_city = true;
            break;
        }
    }
    assert!(became_city, "the outpost reached ten houses");
    assert_eq!(
        int(&s, outpost, POPULATION),
        1,
        "a new city has population 1"
    );
    assert_eq!(int(&s, outpost, FARMERS), 1);
    assert!(
        city_value(&s, outpost, HOUSES).is_none(),
        "a city has no houses"
    );
    s.expect_identical_replay();
}

#[test]
fn a_settler_build_costs_a_population_three_city_one_citizen() {
    // AT-CTY-05: population 3 completes settlers and is left at 2. The stock is set just short of
    // the cost of 30, so the build completes on the first turn, before any growth can add a citizen.
    let mut s = Scenario::new("T-068");
    let city = one_seat(&mut s);
    let wizard = wizard_of_city(&s, city);
    s.set_city_int(0, city, POPULATION, 3);
    s.set_city_int(0, city, STOCK, 29);
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SETTLERS.into(),
        },
    );
    let events = end_turn(&mut s);
    assert!(
        events.iter().any(
            |k| matches!(k, EventKind::BuildCompleted { city: c, item } if *c == city && item == SETTLERS)
        ),
        "the settler build completes this turn"
    );
    assert_eq!(int(&s, city, POPULATION), 2, "population 3 becomes 2");
    assert!(int(&s, city, FARMERS) <= 2, "farmers fit the population");
    let centre = centre_of(&s, city);
    let settler = s
        .state()
        .units
        .iter()
        .find(|(_, u)| u.x == centre.x && u.y == centre.y && u.owner == Some(wizard))
        .map(|(_, u)| u.c.get(UNIT_TYPE).cloned());
    assert_eq!(settler, Some(Some(Value::Text(SETTLERS.into()))));
    s.expect_identical_replay();
}

#[test]
fn finishing_settlers_at_one_citizen_destroys_the_city() {
    // T-068a3: a city at 1 that finishes Settlers loses its last citizen, so it is
    // destroyed. The settler is still built on its tile. The city is an outpost grown to a city,
    // so it is not a fortress.
    let mut s = Scenario::new("T-068a3");
    let city = one_seat(&mut s);
    let outpost = found_outpost(&mut s, city);
    s.plain_catchment(0, outpost);
    for _ in 0..40 {
        let events = end_turn(&mut s);
        if events
            .iter()
            .any(|k| matches!(k, EventKind::CityGrew { city, population: 1 } if *city == outpost))
        {
            break;
        }
    }
    assert_eq!(int(&s, outpost, POPULATION), 1, "the outpost became a city");
    let wizard = wizard_of_city(&s, outpost);
    let centre = centre_of(&s, outpost);
    // Keep the pop-1 city from growing to pop 2 on the same turn the settler completes.
    s.barren_catchment(0, outpost);
    s.set_city_int(0, outpost, POPULATION, 1);
    s.set_city_int(0, outpost, STOCK, 30);
    s.submit(
        0,
        Command::CitySetBuild {
            city: outpost,
            item: SETTLERS.into(),
        },
    );
    let events = end_turn(&mut s);
    assert!(
        events
            .iter()
            .any(|k| matches!(k, EventKind::CityDestroyed { city } if *city == outpost)),
        "a city at zero population is destroyed"
    );
    assert!(
        s.state().cities.get(&CityId(outpost)).is_none(),
        "the city row is gone"
    );
    assert_eq!(
        s.state()
            .units
            .iter()
            .filter(|(_, u)| u.x == centre.x && u.y == centre.y && u.owner == Some(wizard))
            .filter(|(_, u)| matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if t == SETTLERS))
            .count(),
        1,
        "the settler is still built on the city's tile"
    );
    s.expect_identical_replay();
}

#[test]
fn a_fortress_city_at_one_citizen_does_not_build_settlers() {
    // T-068a3: the capital is a wizard's fortress city. At one citizen the settler is
    // not built, the city keeps its citizen and the build stays set.
    let mut s = Scenario::new("T-068a3");
    let city = one_seat(&mut s);
    let wizard = wizard_of_city(&s, city);
    let centre = centre_of(&s, city);
    s.set_city_int(0, city, POPULATION, 1);
    s.set_city_int(0, city, STOCK, 29);
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SETTLERS.into(),
        },
    );
    let events = end_turn(&mut s);
    assert!(
        !events.iter().any(
            |k| matches!(k, EventKind::BuildCompleted { city: c, item } if *c == city && item == SETTLERS)
        ),
        "the settler build does not complete"
    );
    assert_eq!(
        int(&s, city, POPULATION),
        1,
        "the fortress keeps its citizen"
    );
    assert!(
        s.state().cities.get(&CityId(city)).is_some(),
        "the city stands"
    );
    assert_eq!(
        settlers_on(s.state(), centre.x, centre.y),
        0,
        "no settler is built"
    );
    assert_eq!(
        city_value(&s, city, mysteries_core::state::BUILD),
        Some(Value::Text(SETTLERS.into())),
        "the build stays set"
    );
    assert!(s.state().units.iter().all(|(_, u)| u.owner != Some(wizard)
        || !matches!(u.c.get(UNIT_TYPE), Some(Value::Text(t)) if t == SETTLERS)));
    s.expect_identical_replay();
}

#[test]
fn a_fortress_city_at_two_citizens_builds_settlers_and_keeps_one() {
    // T-068a3: the fortress rule only refuses when the city would be left empty.
    let mut s = Scenario::new("T-068a3");
    let city = one_seat(&mut s);
    let centre = centre_of(&s, city);
    s.set_city_int(0, city, POPULATION, 2);
    s.set_city_int(0, city, STOCK, 29);
    s.submit(
        0,
        Command::CitySetBuild {
            city,
            item: SETTLERS.into(),
        },
    );
    let events = end_turn(&mut s);
    assert!(events.iter().any(
        |k| matches!(k, EventKind::BuildCompleted { city: c, item } if *c == city && item == SETTLERS)
    ));
    assert_eq!(int(&s, city, POPULATION), 1);
    assert_eq!(settlers_on(s.state(), centre.x, centre.y), 1);
    s.expect_identical_replay();
}

#[test]
fn an_outpost_with_no_houses_left_is_removed() {
    // T-068b: an outpost on barren ground has no growth chance, so its houses only shrink. Under
    // this seed it loses its last house and is removed (OutpostLost), with its city row gone.
    let mut s = Scenario::new("T-068b");
    let city = one_seat(&mut s);
    let outpost = found_outpost(&mut s, city);
    s.barren_catchment(0, outpost);
    let mut lost = false;
    for _ in 0..200 {
        let events = end_turn(&mut s);
        if events
            .iter()
            .any(|k| matches!(k, EventKind::OutpostLost { city } if *city == outpost))
        {
            assert!(
                events.iter().any(|k| matches!(
                    k,
                    EventKind::CityLost { city, destroyed: true, .. } if *city == outpost
                )),
                "the owner is told whatever removed the outpost"
            );
            lost = true;
            break;
        }
    }
    assert!(lost, "the barren outpost lost its houses and was removed");
    assert!(
        s.state().cities.get(&CityId(outpost)).is_none(),
        "the city row is gone"
    );
    s.expect_identical_replay();
}

// T-844: city names (CTY-01).

const NAMES: [&str; 3] = ["Alderford", "Brightwell", "Cinderby"];

fn named_game(s: &mut Scenario) -> u32 {
    s.with_state_edit(|st| {
        st.ruleset_mut().city_names = NAMES.iter().map(|n| (*n).to_string()).collect();
    });
    one_seat(s)
}

fn name_of(s: &Scenario, city: u32) -> Option<Value> {
    city_value(s, city, mysteries_core::state::NAME)
}

#[test]
fn a_founded_outpost_has_a_default_name_from_the_list() {
    let mut s = Scenario::new("T-844");
    let city = named_game(&mut s);
    let outpost = found_outpost(&mut s, city);
    match name_of(&s, outpost) {
        Some(Value::Text(n)) => assert!(NAMES.contains(&n.as_str()), "unexpected name {n}"),
        other => panic!("the outpost has no name: {other:?}"),
    }
    assert_ne!(
        name_of(&s, outpost),
        name_of(&s, city),
        "names are not reused"
    );
    s.expect_identical_replay();
}

#[test]
fn rename_sets_a_valid_name_and_refuses_bad_ones() {
    let mut s = Scenario::new("T-844");
    let city = named_game(&mut s);
    let outpost = found_outpost(&mut s, city);
    s.submit(
        0,
        Command::CityRename {
            city: outpost,
            name: "  Newtown ".into(),
        },
    );
    assert_eq!(name_of(&s, outpost), Some(Value::Text("Newtown".into())));
    for bad in ["", "   ", "Thirteenchars"] {
        s.expect_refused(
            0,
            Command::CityRename {
                city: outpost,
                name: bad.into(),
            },
        );
    }
    s.submit(
        0,
        Command::CityRename {
            city: outpost,
            name: "Twelve chars".into(),
        },
    );
    assert_eq!(
        name_of(&s, outpost),
        Some(Value::Text("Twelve chars".into()))
    );
    s.expect_identical_replay();
}
