//! The Summoning Circle, its relocation and summons (T-085; UNT-10, DIP-11, AT-UNT-10).

use std::collections::BTreeMap;

use mysteries_core::state::{City, Components, GameState, SeatController};
use mysteries_core::tx::transact;
use mysteries_core::{Command, Reject, Tx};
use mysteries_rules::{ActionSink, Applied, ContentId, Holder};
use mysteries_rules_core::combat::SUMMONED;
use mysteries_rules_core::setup::{FORTRESS, UNIT_TYPE};
use mysteries_rules_core::summoning::{circle_city, relocate, summon, SummonSink};
use mysteries_rules_core::world_mapgen::PLANE_KEY;
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const WIZARD: WizardId = WizardId(1);
const HELL_HOUNDS: &str = "test:unit/hell-hounds";

/// One wizard with a fortress city A at (2, 2) and a second city B at (9, 4).
fn game() -> (GameState, CityId, CityId) {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let city = |x: u16, y: u16, fortress: bool| {
        let mut c = Components::new();
        c.insert(String::from(mysteries_core::state::OWNER), Value::Int(1));
        if fortress {
            c.insert(String::from(FORTRESS), Value::Bool(true));
        }
        City { x, y, c }
    };
    let ((a, b), _) = transact(&mut s, |tx: &mut Tx| {
        let a = CityId(tx.create_city(city(2, 2, true)));
        let b = CityId(tx.create_city(city(9, 4, false)));
        Ok((a, b))
    })
    .unwrap();
    (s, a, b)
}

#[test]
fn the_circle_starts_at_the_fortress() {
    let (s, a, _) = game();
    assert_eq!(circle_city(&s, WIZARD), Some(a));
}

#[test]
fn at_unt_10_after_relocating_the_circle_to_city_b_a_summon_appears_in_b() {
    let (mut s, _, b) = game();
    transact(&mut s, |tx| {
        relocate(tx, WIZARD, b)?;
        summon(tx, WIZARD, HELL_HOUNDS).map(|_| ())
    })
    .unwrap();
    assert_eq!(circle_city(&s, WIZARD), Some(b));
    let hounds: Vec<_> = s.units.iter().collect();
    assert_eq!(hounds.len(), 1);
    let (_, unit) = hounds[0];
    assert_eq!((unit.x, unit.y), (9, 4));
    assert_eq!(unit.owner, Some(WIZARD));
    assert_eq!(
        unit.c.get(UNIT_TYPE),
        Some(&Value::Text(HELL_HOUNDS.into()))
    );
    assert_eq!(unit.c.get(PLANE_KEY), Some(&Value::Int(0)));
    assert!(unit.c.contains_key(SUMMONED));
}

#[test]
fn relocating_moves_the_marker_and_leaves_the_fortress_unmarked() {
    let (mut s, a, b) = game();
    transact(&mut s, |tx| relocate(tx, WIZARD, b)).unwrap();
    transact(&mut s, |tx| relocate(tx, WIZARD, a)).unwrap();
    assert_eq!(circle_city(&s, WIZARD), Some(a));
    let marked = s
        .cities
        .iter()
        .filter(|(_, c)| c.c.contains_key("core:component/summoning-circle"))
        .count();
    assert_eq!(marked, 1);
}

#[test]
fn a_city_the_wizard_does_not_own_cannot_hold_the_circle() {
    let (mut s, a, _) = game();
    let (foreign, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(String::from(mysteries_core::state::OWNER), Value::Int(2));
        Ok(CityId(tx.create_city(City { x: 30, y: 30, c })))
    })
    .unwrap();
    let before = s.clone();
    let err = transact(&mut s, |tx| relocate(tx, WIZARD, foreign)).unwrap_err();
    assert_eq!(err, Reject::NotYourCity(foreign.0));
    assert_eq!(s, before);
    assert_eq!(circle_city(&s, WIZARD), Some(a));
}

#[test]
fn a_wizard_with_no_city_cannot_summon() {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let before = s.clone();
    let err = transact(&mut s, |tx| summon(tx, WIZARD, HELL_HOUNDS).map(|_| ())).unwrap_err();
    assert!(matches!(err, Reject::MissingRequirement(_)));
    assert_eq!(s, before);
}

#[test]
fn a_spawn_unit_action_summons_at_the_holders_circle() {
    let (mut s, _, b) = game();
    let units: BTreeMap<ContentId, String> = [(ContentId(7), HELL_HOUNDS.to_string())]
        .into_iter()
        .collect();
    transact(&mut s, |tx| {
        relocate(tx, WIZARD, b)?;
        let mut sink = SummonSink { tx, units: &units };
        sink.apply(Holder::Wizard(WIZARD), Applied::SpawnUnit(ContentId(7)))
            .map_err(|_| Reject::NoRules)
    })
    .unwrap();
    let (_, unit) = s.units.iter().next().expect("one summon");
    assert_eq!((unit.x, unit.y), (9, 4));
}

#[test]
fn a_spawn_unit_action_with_an_unknown_record_is_refused() {
    let (mut s, _, _) = game();
    let units = BTreeMap::new();
    let before = s.clone();
    let err = transact(&mut s, |tx| {
        let mut sink = SummonSink { tx, units: &units };
        sink.apply(Holder::Wizard(WIZARD), Applied::SpawnUnit(ContentId(9)))
            .map_err(|_| Reject::NoRules)
    });
    assert!(err.is_err());
    assert_eq!(s, before);
}
