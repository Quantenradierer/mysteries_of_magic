//! T-102a: the events phase's fire chance (EVT-01, EVT-03, EVT-08; AT-EVT-01, AT-EVT-02). Test
//! harness only: the numbers are the Core `random-events` record's, and the phase is run as a
//! `SysPhase` command like the turn pipeline does.

use std::collections::BTreeMap;

use mysteries_core::options::{set_game_option, OptionValue, RANDOM_EVENTS_OFF};
use mysteries_core::state::{GameState, MetaWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind};
use mysteries_rules_core::events::{fires, EventRules, EVENTS, LAST_EVENT};
use mysteries_rules_core::outpost::DIFFICULTY_OPTION;
use mysteries_std::ids::SeatId;

const IMPOSSIBLE: i64 = 4;
const NORMAL: i64 = 2;

fn values() -> BTreeMap<String, i64> {
    [
        ("eventDieSides", 512),
        ("eventChancePct0", 50),
        ("eventChancePct1", 67),
        ("eventChancePct2", 75),
        ("eventChancePct3", 80),
        ("eventChancePct4", 100),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn game(difficulty: i64) -> GameState {
    let mut s = GameState::new(11, 20, 20);
    mysteries_rules_core::install(&mut s);
    let numbers = EventRules::from_values(&values()).expect("the record is whole");
    let no_strength: mysteries_rules_core::events::Strength = std::sync::Arc::new(|_, _| 0);
    mysteries_rules_core::events::register(s.phase_rules_mut(), numbers, no_strength);
    set_game_option(&mut s, DIFFICULTY_OPTION, OptionValue::Int(difficulty));
    s
}

/// Sets the turn and the stored clock (`None`: no event has fired yet).
fn set_clock(s: &mut GameState, turn: u32, last: Option<i64>) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        let mut all = BTreeMap::new();
        if let Some(last) = last {
            all.insert(LAST_EVENT.to_string(), last);
        }
        MetaWriter::new(tx, ()).set_accumulators(all);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
}

/// Runs the events phase once; true when its check fired.
fn run_events(s: &mut GameState) -> bool {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: EVENTS.into(),
            rule: EVENTS.into(),
        },
    };
    let outcome = s.apply_envelope(&env).expect("the events phase runs");
    outcome
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::EventFired { .. }))
}

#[test]
fn at_evt_01_normal_twenty_turns_after_the_last_event_fires_about_15_in_512() {
    // AT-EVT-01: 10,000 checks at Normal (75%) with 20 turns since the last event. Each check
    // starts from the same clock, so a fire does not move the next one.
    let mut s = game(NORMAL);
    let mut fired = 0;
    for _ in 0..10_000 {
        set_clock(&mut s, 20, Some(0));
        if run_events(&mut s) {
            fired += 1;
        }
    }
    // Expected 10,000 x 15 / 512 = 293; a 3-sigma band around it.
    assert!((240..=350).contains(&fired), "fired {fired} times");
}

#[test]
fn at_evt_02_no_event_fires_in_the_first_five_turns() {
    // AT-EVT-02: a game (or a game loaded from a save) in its first five turns, at the most
    // generous difficulty. Nothing fires, and the check draws nothing, so the hash does not move.
    let mut s = game(IMPOSSIBLE);
    for turn in 1..=5 {
        set_clock(&mut s, turn, None);
        let quiet = s.hash();
        for _ in 0..200 {
            assert!(!run_events(&mut s), "fired on turn {turn}");
        }
        assert_eq!(quiet, s.hash(), "a quiet check writes nothing");
    }
    // A game whose last event was turn 3 is still quiet through turn 8.
    set_clock(&mut s, 8, Some(3));
    for _ in 0..200 {
        assert!(!run_events(&mut s), "fired within five turns of turn 3");
    }
}

#[test]
fn the_check_is_eligible_from_turn_six_on() {
    // Control for the quiet window: at Impossible (100%) turn 6 is 6 in 512 per check, so 2,000
    // checks fire at least once.
    let mut s = game(IMPOSSIBLE);
    let mut fired = 0;
    for _ in 0..2_000 {
        set_clock(&mut s, 6, None);
        if run_events(&mut s) {
            fired += 1;
        }
    }
    assert!(fired > 0, "turn 6 is eligible");
}

#[test]
fn a_fire_stores_the_turn_and_restarts_the_clock() {
    // At Impossible (100%) and 100 turns since the start, a check fires with 100 in 512 chance.
    let mut s = game(IMPOSSIBLE);
    set_clock(&mut s, 100, None);
    let mut fired = false;
    for _ in 0..200 {
        if run_events(&mut s) {
            fired = true;
            break;
        }
    }
    assert!(fired, "a fire within 200 checks at 100 turns");
    assert_eq!(s.meta().accumulators.get(LAST_EVENT).copied(), Some(100));
    // The next check counts from the fire: one turn later it is quiet.
    set_clock(&mut s, 101, Some(100));
    for _ in 0..200 {
        assert!(!run_events(&mut s), "one turn after a fire is quiet");
    }
}

#[test]
fn random_events_off_never_fires_and_draws_nothing() {
    // EVT-08: with the option off no check runs, at any difficulty or distance from the last event.
    let mut s = game(IMPOSSIBLE);
    set_game_option(&mut s, RANDOM_EVENTS_OFF, OptionValue::Bool(true));
    set_clock(&mut s, 100, None);
    let before = s.hash();
    for _ in 0..1_000 {
        assert!(!run_events(&mut s));
    }
    assert_eq!(before, s.hash(), "no draw, no write");
}

#[test]
fn the_chance_rises_with_turns_and_rounds_down() {
    // EVT-03: 1d512 <= turns x chance%. Twenty turns at 75% is 15.
    assert!(fires(15, 20, 75));
    assert!(!fires(16, 20, 75));
    // Six turns at 50% is 3.
    assert!(fires(3, 6, 50));
    assert!(!fires(4, 6, 50));
    // Five turns at 67% is 3.35, rounded down to 3.
    assert!(!fires(4, 5, 67));
}

#[test]
fn the_numbers_come_from_the_record_and_clamp_the_difficulty() {
    let rules = EventRules::from_values(&values()).expect("whole record");
    assert_eq!(rules.die_sides, 512);
    assert_eq!(rules.chance(0), 50);
    assert_eq!(rules.chance(NORMAL), 75);
    assert_eq!(rules.chance(9), 100);
    assert_eq!(rules.chance(-1), 50);
    let mut short = values();
    short.remove("eventChancePct3");
    assert!(EventRules::from_values(&short).is_none());
}
