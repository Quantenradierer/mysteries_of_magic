//! T-102b: the event's type pick and victim lottery (EVT-01, EVT-04, EVT-05; AT-EVT-03). The
//! lottery runs on the `events` stream, like the check, so a test on a fixed game is repeatable.

use std::collections::BTreeMap;

use mysteries_core::state::{GameState, MetaWriter, RuleProfile, Wizard};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind, Reject};
use mysteries_rules_core::event_pick::{
    applies, pick_type, pick_victim, victim_weight, EventType, Running,
};
use mysteries_rules_core::events::{EventRules, Strength, EVENTS, LAST_EVENT};
use mysteries_std::ids::{SeatId, WizardId};

fn event(id: &str, weight: u32, good: bool, victim: bool) -> EventType {
    EventType {
        id: id.into(),
        weight,
        good,
        picks_victim: victim,
        exclusivity_group: None,
        minimum_turn: 0,
        effects: Vec::new(),
        end: None,
    }
}

/// A fresh game with no wizards, its state ready for `transact`.
fn empty_game() -> GameState {
    GameState::new(11, 20, 20)
}

#[test]
fn at_evt_03_the_strongest_wizard_is_the_most_frequent_bad_event_victim() {
    // AT-EVT-03: three wizards, one far ahead (700 against 100 and 100). 1,000 forced bad events.
    // The strongest should take about 700 / 900 of them, and every other wizard far fewer.
    let mut counts: BTreeMap<WizardId, u32> = BTreeMap::new();
    let candidates = [(WizardId(0), 100), (WizardId(1), 100), (WizardId(2), 700)];
    let mut s = empty_game();
    transact(&mut s, |tx| {
        for _ in 0..1_000 {
            let victim = pick_victim(tx, &candidates, false).expect("weights are not all zero");
            *counts.entry(victim).or_default() += 1;
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    let strongest = counts[&WizardId(2)];
    assert!(counts.values().all(|c| *c <= strongest), "{counts:?}");
    // Expected 778 with 1-in-900 per draw; a wide band around it.
    assert!(
        (700..=850).contains(&strongest),
        "strongest took {strongest}"
    );
}

#[test]
fn a_good_event_favours_the_trailing_wizard() {
    // Good weights are 600 - total: the 100 wizard (weight 500) beats the 700 one (weight 0).
    assert_eq!(victim_weight(true, 100), 500);
    let candidates = [(WizardId(0), 100), (WizardId(1), 700)];
    let mut s = empty_game();
    transact(&mut s, |tx| {
        for _ in 0..200 {
            assert_eq!(pick_victim(tx, &candidates, true), Some(WizardId(0)));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn no_victim_when_every_weight_is_zero() {
    let candidates = [(WizardId(0), 0), (WizardId(1), 0)];
    let mut s = empty_game();
    transact(&mut s, |tx| {
        assert_eq!(pick_victim(tx, &candidates, false), None);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn a_type_that_does_not_apply_is_retried() {
    // The first type is weight 1000, the second weight 1; a draw that lands on the first is
    // retried. With the first held by a running event, only the second can ever be picked.
    let types = vec![
        event("ev:held", 1000, false, false),
        event("ev:free", 1, false, false),
    ];
    let running = [Running {
        id: "ev:held".into(),
        group: None,
    }];
    let mut s = empty_game();
    transact(&mut s, |tx| {
        for _ in 0..50 {
            let picked = pick_type(tx, &types, 10, &running).map(|e| e.id.clone());
            // Five tries at a 1000 in 1001 chance of the held type leave a 1 in 1001^5 chance
            // of drawing the free one, so most picks give no event at all.
            assert!(picked.is_none() || picked.as_deref() == Some("ev:free"));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn minimum_turn_and_exclusivity_group_gate_a_type() {
    let mut moon = event("ev:moon", 1, false, false);
    moon.exclusivity_group = Some("group:moon".into());
    moon.minimum_turn = 5;
    assert!(!applies(&moon, 4, &[]), "before its minimum turn");
    assert!(applies(&moon, 5, &[]));
    let rival = Running {
        id: "ev:conjunction".into(),
        group: Some("group:moon".into()),
    };
    assert!(!applies(&moon, 9, &[rival]), "a group member is running");
}

/// A game with `n` wizards (IDs 0..n), and the events phase registered with `types`. The
/// Astrologer total of wizard `i` is `totals[i]`.
fn events_game(types: Vec<EventType>, totals: &[i64]) -> (GameState, Strength) {
    let mut s = empty_game();
    let rules = EventRules {
        die_sides: 512,
        chance_pct: [100; 5],
        types,
        racial: Default::default(),
    };
    let table: Vec<i64> = totals.to_vec();
    let strength: Strength =
        std::sync::Arc::new(move |_, w: WizardId| table.get(w.0 as usize).copied().unwrap_or(0));
    mysteries_rules_core::events::register(s.phase_rules_mut(), rules, strength.clone());
    transact(&mut s, |tx| {
        for seat in 0..totals.len() {
            tx.create_wizard(wizard(seat as u32, RuleProfile::Human));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    (s, strength)
}

/// Runs the events phase at turn 600 with no event ever fired: at 100% the check always fires (600 >= 512).
fn run_phase(s: &mut GameState) -> Vec<EventKind> {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(600);
        MetaWriter::new(tx, ()).set_accumulators(BTreeMap::from([(LAST_EVENT.to_string(), 0i64)]));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: 600,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: EVENTS.into(),
            rule: EVENTS.into(),
        },
    };
    s.apply_envelope(&env)
        .expect("the events phase runs")
        .events
        .into_iter()
        .map(|e| e.kind)
        .collect()
}

#[test]
fn a_fired_check_raises_the_chosen_event_with_its_victim() {
    let (mut s, _) = events_game(vec![event("ev:plague", 1, false, true)], &[10, 900]);
    let kinds = run_phase(&mut s);
    let chosen = kinds
        .iter()
        .find_map(|k| match k {
            EventKind::EventChosen { event, victim, .. } => Some((event.clone(), *victim)),
            _ => None,
        })
        .expect("a type applies");
    assert_eq!(chosen.0, "ev:plague");
    assert_eq!(
        chosen.1,
        Some(1),
        "the 900 wizard is the only weighted bad victim"
    );
}

#[test]
fn no_records_means_a_fired_check_picks_nothing() {
    let (mut s, _) = events_game(Vec::new(), &[10, 20]);
    let kinds = run_phase(&mut s);
    assert!(kinds
        .iter()
        .any(|k| matches!(k, EventKind::EventFired { .. })));
    assert!(!kinds
        .iter()
        .any(|k| matches!(k, EventKind::EventChosen { .. })));
}

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}
