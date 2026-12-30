//! Contact between wizards (T-095, DIP-01; AT-DIP-01). A wizard's sight that holds another
//! wizard's unit or city sets the contact pair; diplomacy is refused before contact and allowed
//! after. Commands go through `apply_envelope`, so each check is a real command.

use crate::common::{moves, run, spawn, two_seat_game, wizard};
use mysteries_core::diplomacy::in_contact;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{City, Components};
use mysteries_core::tx::transact;
use mysteries_core::{units, Command, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_std::ids::WizardId;

const PLAIN: u32 = 0;

/// Plain costs 2 half points; enough points for a 19-step walk in one turn; sight of 2 tiles.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 40,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// The seat's wizard asks to parley with the wizard of seat `with_seat`.
fn parley(s: &mut GameState, seat: u32, with_seat: u32) -> Result<mysteries_core::Outcome, Reject> {
    let with = wizard(s, with_seat).0;
    run(s, seat, Command::Parley { wizard: with })
}

/// Seat 0's unit walks from `from` to `to` along the row y = 10.
fn walk(s: &mut GameState, unit: u32, from: u16, to: u16) {
    let path: Vec<(u16, u16)> = (from..=to).map(|x| (x, 10)).collect();
    moves(s, 0, &[unit], &path).unwrap();
}

#[test]
fn diplomacy_is_refused_before_the_units_meet_and_changes_nothing() {
    let mut s = two_seat_game(ruleset());
    spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 30, 10);
    let before = s.hash();
    let (w0, w1) = (wizard(&s, 0).0, wizard(&s, 1).0);
    assert_eq!(parley(&mut s, 0, 1).map(|_| ()), Err(Reject::NoContact(w1)));
    assert_eq!(parley(&mut s, 1, 0).map(|_| ()), Err(Reject::NoContact(w0)));
    assert_eq!(
        s.hash(),
        before,
        "a refused command leaves the state as it was"
    );
    assert!(!in_contact(&s, WizardId(w0), WizardId(w1)));
}

#[test]
fn diplomacy_is_available_once_a_unit_walks_into_sight() {
    let mut s = two_seat_game(ruleset());
    let a = spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 30, 10);
    // Sight 2 from (28, 10) reaches (30, 10); from (27, 10) it does not.
    walk(&mut s, a, 10, 27);
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));
    assert_eq!(
        parley(&mut s, 0, 1).map(|_| ()),
        Err(Reject::NoContact(w1.0))
    );
    walk(&mut s, a, 27, 28);
    let out = parley(&mut s, 0, 1).expect("contact made by the move");
    assert!(out.events.iter().any(|e| e.kind
        == EventKind::DiplomacyOpened {
            wizard: w0.0,
            with: w1.0
        }));
    assert!(in_contact(&s, w0, w1));
    assert!(
        parley(&mut s, 1, 0).is_ok(),
        "contact is shared by both wizards"
    );
}

#[test]
fn a_unit_moving_next_to_another_wizards_unit_makes_contact() {
    let mut s = two_seat_game(ruleset());
    spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 11, 10);
    // Seat 1 spawned in seat 0's sight: the contact is set by the spawn.
    assert!(parley(&mut s, 1, 0).is_ok());
    assert!(parley(&mut s, 0, 1).is_ok());
}

#[test]
fn a_city_in_sight_makes_contact() {
    let mut s = two_seat_game(ruleset());
    let a = spawn(&mut s, 0, 10, 10);
    let (city, _) = transact(&mut s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City {
            x: 20,
            y: 10,
            c: Components::new(),
        }))
    })
    .unwrap();
    let w1 = wizard(&s, 1).0;
    run(&mut s, 1, Command::SetCityOwner { city, wizard: w1 }).unwrap();
    walk(&mut s, a, 10, 17);
    assert_eq!(parley(&mut s, 0, 1).map(|_| ()), Err(Reject::NoContact(w1)));
    walk(&mut s, a, 17, 18);
    assert!(
        parley(&mut s, 0, 1).is_ok(),
        "the city at (20, 10) is in sight from (18, 10)"
    );
}

#[test]
fn diplomacy_names_only_other_known_wizards() {
    let mut s = two_seat_game(ruleset());
    spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 11, 10);
    let w0 = wizard(&s, 0).0;
    assert_eq!(parley(&mut s, 0, 0).map(|_| ()), Err(Reject::NoContact(w0)));
    assert_eq!(
        run(&mut s, 0, Command::Parley { wizard: 99 }).map(|_| ()),
        Err(Reject::UnknownWizard(99))
    );
}

/// AT-DIP-01 (DIP-01): two wizards who never met cannot open diplomacy; after their units meet
/// (here: one walks into the other's sight) it is available.
#[test]
fn at_dip_01_diplomacy_is_not_available_before_contact_and_is_after() {
    let mut s = two_seat_game(ruleset());
    let a = spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 30, 10);
    let w1 = wizard(&s, 1);
    assert_eq!(
        parley(&mut s, 0, 1).map(|_| ()),
        Err(Reject::NoContact(w1.0)),
        "never seen: not available"
    );
    walk(&mut s, a, 10, 28);
    assert!(parley(&mut s, 0, 1).is_ok(), "available after contact");
}
