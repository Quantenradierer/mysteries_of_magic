//! (CTY-01): `UnitFoundCity` invariants — a settler with no movement points left cannot
//! found, and founding removes the settler and closes any open `encounter.enter` decision that
//! names it. Commands go through `apply_envelope`, so each check is a real command.

use crate::common::{run, two_seat_game, wizard};
use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::Components;
use mysteries_core::state::Unit;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_std::ids::{DecisionId, UnitId};
use mysteries_std::value::Value;

const PLAIN: u32 = 0;
const UNIT_TYPE: &str = "core:unit/type";
const HOUSES: &str = "test:component/houses";
const SETTLER: &str = "test:unit/settler";

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN as u8, 2);
    let mut builds = std::collections::BTreeMap::new();
    builds.insert(
        SETTLER.to_string(),
        Build {
            cost: 10,
            unit: true,
            founds_city: true,
            ..Default::default()
        },
    );
    Ruleset {
        move_costs: costs,
        builds,
        max_stack: 9,
        vision_radius: 2,
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        unit_type_key: UNIT_TYPE.into(),
        city_keys: CityKeys {
            houses: HOUSES.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    }
}

/// Two seats with a wizard each, on a 60 × 40 map.
fn game() -> GameState {
    two_seat_game(ruleset())
}

/// Creates a settler of seat 0's wizard at `(x, y)` with the given movement points.
fn settler(s: &mut GameState, x: u16, y: u16, moves_left: u16) -> u32 {
    let owner = wizard(s, 0);
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(SETTLER.into()));
    let (unit, _) = mysteries_core::tx::transact(s, |tx| {
        Ok::<UnitId, Reject>(tx.create_unit(Unit {
            x,
            y,
            c,
            owner: Some(owner),
            moves_left,
        }))
    })
    .unwrap();
    unit.0
}

/// a settler with no movement points left cannot found — the command is refused and
/// changes nothing.
#[test]
fn a_zero_mp_settler_cannot_found_a_city() {
    let mut s = game();
    let settler = settler(&mut s, 5, 5, 0);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, Command::UnitFoundCity { unit: settler }).map(|_| ()),
        Err(Reject::NoMovePoints)
    );
    assert_eq!(s.hash(), before, "a refused founding changes nothing");
    assert!(s.cities.is_empty());
    assert!(s.units.get(&UnitId(settler)).is_some(), "the settler stays");
}

/// An undead settler founds no city (standard): refused, nothing changes.
#[test]
fn an_undead_settler_cannot_found_a_city() {
    let mut s = game();
    s.ruleset_mut().undead_ability = "test:ability/undead".into();
    s.ruleset_mut().granted_abilities_key = "test:component/abilities".into();
    let unit = settler(&mut s, 5, 5, 2);
    mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(unit)).set_component(
            "test:component/abilities".into(),
            Value::List(vec![Value::Text("test:ability/undead".into())]),
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, Command::UnitFoundCity { unit }).map(|_| ()),
        Err(Reject::Incapable(unit))
    );
    assert_eq!(s.hash(), before, "a refused founding changes nothing");
    assert!(s.cities.is_empty());
}

/// founding removes the settler, so any open `encounter.enter` decision naming it is
/// closed with "no" and its row is gone.
#[test]
fn founding_closes_an_open_encounter_decision_naming_the_settler() {
    use mysteries_core::encounter::{ENCOUNTER_KIND, NO};
    use mysteries_core::state::Site;
    use mysteries_core::tx::transact;

    let mut s = game();
    s.ruleset_mut().move_points = 10;
    // A guardian on an encounter site at (6, 5): owner-less, so it blocks like an enemy (T-063a).
    transact(&mut s, |tx| {
        tx.create_site(Site {
            x: 6,
            y: 5,
            plane: 0,
            portal_to: None,
            c: Components::new(),
        })?;
        tx.create_unit(Unit {
            x: 6,
            y: 5,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let settler = settler(&mut s, 5, 5, 10);

    // Walking into the guardian stops the stack before it and opens the enter prompt.
    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![settler],
            path: vec![t(5, 5), t(6, 5)],
        },
    )
    .expect("the move toward the guardian is accepted");
    let decision = out
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(*decision)
            }
            _ => None,
        })
        .expect("the move opens an encounter prompt");
    assert!(s.decisions.get(&DecisionId(decision)).is_some());

    // Founding removes the settler: the stale prompt closes with "no" and leaves no row behind.
    let out = run(&mut s, 0, Command::UnitFoundCity { unit: settler })
        .expect("a fresh settler may found");
    assert!(
        out.events.iter().any(|e| matches!(
            &e.kind,
            EventKind::DecisionResolved { decision: d, option } if *d == decision && option == NO
        )),
        "the stale prompt closes with no"
    );
    assert!(s.decisions.get(&DecisionId(decision)).is_none());
    assert!(s.units.get(&UnitId(settler)).is_none(), "the settler left");
    assert_eq!(s.cities.len(), 1, "the city stands on the settler's tile");
}

/// The tile helper, kept local so the founding tests read like the move tests.
fn t(x: u16, y: u16) -> mysteries_map::TileRef {
    mysteries_map::TileRef { plane: 0, x, y }
}
