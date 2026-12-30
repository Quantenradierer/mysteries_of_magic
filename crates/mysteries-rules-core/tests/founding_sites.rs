//! T-068a3: founding refuses an intact lair, a node and a tower (WLD-16, WLD-26; design), and the
//! spacing gap wraps across the east-west edge of a plane that wraps (CTY-01, WLD-02). Commands go
//! through the real handler on a bare game state, so each refusal is the rule itself.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::{Build, CityKeys, FoundingRules, Ruleset};
use mysteries_core::state::{City, Components, SeatController, Site, Unit, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, PlaneDef};
use mysteries_rules_core::site_mapgen::KIND_KEY;
use mysteries_std::ids::{SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

const UNIT_TYPE: &str = "core:unit/type";
const SETTLERS: &str = "test:unit/settlers";
const RACE: &str = "test:race/plainsfolk";
const LAIR: &str = "test:site/lair";
const TOWER: &str = "test:site/tower";
const NODE: &str = "test:site/node";
const PLANE_KEY: &str = "test:city/plane";
const HOUSES: &str = "test:city/houses";

fn set(items: &[&str]) -> BTreeSet<String> {
    items.iter().map(|s| s.to_string()).collect()
}

fn ruleset() -> Ruleset {
    let mut builds = BTreeMap::new();
    builds.insert(
        SETTLERS.to_string(),
        Build {
            cost: 30,
            unit: true,
            founds_city: true,
            population_cost: 1,
            races: set(&[RACE]),
            ..Default::default()
        },
    );
    let mut move_costs = CostTable::default();
    move_costs.set("walking", 0, 2);
    Ruleset {
        unit_type_key: UNIT_TYPE.into(),
        move_points: 2,
        max_stack: 9,
        vision_radius: 2,
        builds,
        city_keys: CityKeys {
            houses: HOUSES.into(),
            plane: PLANE_KEY.into(),
            race: "test:city/race".into(),
            ..Default::default()
        },
        city_spacing: 4,
        outpost_start: 3,
        move_costs,
        founding: FoundingRules {
            kind_key: KIND_KEY.into(),
            node: NODE.into(),
            lairs: set(&[LAIR]),
            towers: set(&[TOWER]),
        },
        ..Default::default()
    }
}

fn plane(id: u8, wrap_x: bool) -> PlaneDef {
    PlaneDef {
        id,
        key: format!("test:plane/{id}"),
        width: 60,
        height: 40,
        wrap_x,
        wrap_y: false,
        temporary: false,
    }
}

/// One seat with a wizard on two planes of 60 by 40, plane 0 wrapping east-west when `wrap`.
fn game(wrap: bool) -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(vec![plane(0, wrap), plane(1, wrap)], 1).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    run(
        &mut s,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn run(s: &mut GameState, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

fn wizard(s: &GameState) -> WizardId {
    s.wizards
        .iter()
        .next()
        .map(|(id, _)| *id)
        .expect("the seat has a wizard")
}

fn add_city(s: &mut GameState, x: u16, y: u16, plane_id: u8) {
    let owner = wizard(s);
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
    c.insert(HOUSES.into(), Value::Int(3));
    if plane_id != 0 {
        c.insert(PLANE_KEY.into(), Value::Int(i64::from(plane_id)));
    }
    transact(s, |tx| {
        tx.create_city(City { x, y, c });
        Ok(())
    })
    .unwrap();
}

fn add_site(s: &mut GameState, x: u16, y: u16, plane_id: u8, kind: &str, cleared: bool) {
    let mut c = Components::new();
    c.insert(KIND_KEY.into(), Value::Text(kind.into()));
    if cleared {
        c.insert(CLEARED.into(), Value::Bool(true));
    }
    transact(s, |tx| {
        tx.create_site(Site {
            x,
            y,
            plane: plane_id,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
}

fn add_settler(s: &mut GameState, x: u16, y: u16, plane_id: u8) -> u32 {
    let owner = wizard(s);
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(SETTLERS.into()));
    if plane_id != 0 {
        c.insert(
            mysteries_core::units::PLANE.into(),
            Value::Int(i64::from(plane_id)),
        );
    }
    let mut id: Option<UnitId> = None;
    transact(s, |tx| {
        id = Some(tx.create_unit(Unit {
            x,
            y,
            c,
            owner: Some(owner),
            moves_left: 2,
        }));
        Ok(())
    })
    .unwrap();
    id.unwrap().0
}

fn cities(s: &GameState) -> usize {
    s.cities.len()
}

#[test]
fn an_intact_lair_on_the_square_refuses_a_city() {
    let mut s = game(true);
    add_site(&mut s, 10, 10, 0, LAIR, false);
    let settler = add_settler(&mut s, 10, 10, 0);
    let before = cities(&s);
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::FoundingBlocked(settler))
    );
    assert_eq!(cities(&s), before, "a refused founding changes nothing");
}

#[test]
fn a_cleared_lair_does_not_refuse_a_city() {
    let mut s = game(true);
    add_site(&mut s, 10, 10, 0, LAIR, true);
    let settler = add_settler(&mut s, 10, 10, 0);
    let before = cities(&s);
    run(&mut s, Command::UnitFoundCity { unit: settler }).unwrap();
    assert_eq!(cities(&s), before + 1);
}

#[test]
fn a_lair_on_the_other_plane_does_not_refuse_a_city() {
    let mut s = game(true);
    add_site(&mut s, 10, 10, 1, LAIR, false);
    let settler = add_settler(&mut s, 10, 10, 0);
    run(&mut s, Command::UnitFoundCity { unit: settler }).unwrap();
}

#[test]
fn a_node_on_the_square_refuses_a_city() {
    let mut s = game(true);
    add_site(&mut s, 10, 10, 0, NODE, false);
    let settler = add_settler(&mut s, 10, 10, 0);
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::FoundingBlocked(settler))
    );
}

#[test]
fn a_tower_refuses_a_city_on_either_plane() {
    let mut s = game(true);
    add_site(&mut s, 10, 10, 1, TOWER, false);
    let settler = add_settler(&mut s, 10, 10, 0);
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::FoundingBlocked(settler)),
        "a tower on the other plane at the same square refuses"
    );
    let mut t = game(true);
    add_site(&mut t, 10, 10, 0, TOWER, true);
    let settler = add_settler(&mut t, 10, 10, 0);
    assert_eq!(
        run(&mut t, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::FoundingBlocked(settler)),
        "a cleared tower refuses too"
    );
}

#[test]
fn a_tower_on_a_neighbouring_square_does_not_refuse() {
    let mut s = game(true);
    add_site(&mut s, 11, 10, 0, TOWER, false);
    let settler = add_settler(&mut s, 10, 10, 0);
    run(&mut s, Command::UnitFoundCity { unit: settler }).unwrap();
}

#[test]
fn the_spacing_gap_wraps_across_the_east_west_edge() {
    // A city at x 58 and a settler at x 1 are 3 squares apart across the edge: refused. At x 2
    // they are 4 apart across the edge: allowed.
    let mut s = game(true);
    add_city(&mut s, 58, 10, 0);
    let near = add_settler(&mut s, 1, 10, 0);
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: near }).err(),
        Some(Reject::TooCloseToCity(near))
    );
    let far = add_settler(&mut s, 2, 10, 0);
    run(&mut s, Command::UnitFoundCity { unit: far }).unwrap();
}

#[test]
fn the_spacing_gap_does_not_wrap_on_a_plane_that_does_not_wrap() {
    let mut s = game(false);
    add_city(&mut s, 58, 10, 0);
    let settler = add_settler(&mut s, 1, 10, 0);
    run(&mut s, Command::UnitFoundCity { unit: settler }).unwrap();
}

#[test]
fn the_wrapped_gap_applies_to_a_city_near_the_west_edge() {
    // A city at x 1 and a settler at x 58: 3 apart across the edge.
    let mut s = game(true);
    add_city(&mut s, 1, 10, 0);
    let settler = add_settler(&mut s, 58, 10, 0);
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::TooCloseToCity(settler))
    );
}

/// a settler with no movement points left cannot found a city.
#[test]
fn a_zero_mp_settler_cannot_found() {
    let mut s = game(true);
    let settler = add_settler(&mut s, 10, 10, 0);
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(settler)).set_moves_left(0);
        Ok(())
    })
    .unwrap();
    let before = (s.hash(), cities(&s));
    assert_eq!(
        run(&mut s, Command::UnitFoundCity { unit: settler }).err(),
        Some(Reject::NoMovePoints)
    );
    assert_eq!(
        (s.hash(), cities(&s)),
        before,
        "a refused founding changes nothing"
    );
}

/// founding closes any open `encounter.enter` decision naming the settler, as leaving
/// the world with the settler does.
#[test]
fn founding_closes_an_open_encounter_decision_naming_the_settler() {
    let mut s = game(true);
    let settler = add_settler(&mut s, 10, 10, 0);
    let mut c = Components::new();
    c.insert(
        mysteries_core::encounter::UNITS_KEY.into(),
        Value::List(vec![Value::Int(i64::from(settler))]),
    );
    transact(&mut s, |tx| {
        tx.create_decision(mysteries_core::state::Decision {
            seat: SeatId(0),
            kind: mysteries_core::encounter::ENCOUNTER_KIND.into(),
            options: vec![
                mysteries_core::encounter::NO.into(),
                mysteries_core::encounter::YES.into(),
            ],
            default: mysteries_core::encounter::NO.into(),
            deadline: 0,
            c,
        });
        Ok(())
    })
    .unwrap();
    assert_eq!(s.decisions.len(), 1);
    run(&mut s, Command::UnitFoundCity { unit: settler }).unwrap();
    assert_eq!(
        s.decisions.len(),
        0,
        "the founding closed the stale decision"
    );
}
