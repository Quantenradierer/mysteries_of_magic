//! T-023 core: a `SysPhase` runs one registered rule function, raises `phase.<name>`, and visits
//! wizards in ascending ID. Rejected phases change nothing.

use mom_core::state::SeatController;
use mom_core::{Command, CommandEnvelope, EventKind, GameState, Reject, Visibility};
use mom_std::ids::SeatId;

fn env(seat: u32, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: 1,
        client_ref: None,
        cmd,
    }
}

/// Seats 0 and 1 are humans, each with a wizard (wizard IDs 1 and 2).
fn two_wizards() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    for seat in [0, 1] {
        s.apply_envelope(&env(
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        ))
        .unwrap();
        s.apply_envelope(&env(seat, Command::CreateWizard { seat: SeatId(seat) }))
            .unwrap();
    }
    s
}

fn sys_phase(phase: &str, rule: &str) -> Command {
    Command::SysPhase {
        phase: phase.into(),
        rule: rule.into(),
    }
}

#[test]
fn a_sys_phase_runs_its_rule_and_raises_phase_event_to_everyone() {
    let mut s = two_wizards();
    let before = s.meta().counter;
    let out = s
        .apply(&sys_phase("test:phase/counter", "test:counter"))
        .unwrap();
    assert_eq!(out.events.len(), 1, "one phase, one event");
    assert_eq!(
        out.events[0].kind,
        EventKind::PhaseRaised {
            phase: "test:phase/counter".into()
        }
    );
    assert_eq!(out.events[0].vis, Visibility::All);
    assert_ne!(s.meta().counter, before, "the counter rule changed state");
    assert_eq!(out.hash, s.hash());
}

#[test]
fn a_counter_rule_visits_wizards_in_ascending_id_order() {
    // counter = counter * 10 + wizard ID, per wizard in ascending ID: (0*10+1)*10+2 = 12.
    let mut s = two_wizards();
    s.apply(&sys_phase("test:phase/counter", "test:counter"))
        .unwrap();
    assert_eq!(s.meta().counter, 12);
}

#[test]
fn a_noop_rule_still_raises_its_phase_and_changes_no_state() {
    let mut s = two_wizards();
    let before = s.hash();
    let out = s.apply(&sys_phase("test:phase/noop", "test:noop")).unwrap();
    assert_eq!(out.events.len(), 1);
    assert_eq!(out.hash, before);
}

#[test]
fn an_unregistered_rule_is_rejected_and_changes_nothing() {
    let mut s = two_wizards();
    let before = s.hash();
    assert_eq!(
        s.apply(&sys_phase("test:phase/ghost", "test:ghost"))
            .map(|_| ()),
        Err(Reject::UnknownPhaseRule("test:ghost".into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn a_counter_overflow_is_rejected_and_rolled_back() {
    let mut s = two_wizards();
    // A counter this large overflows when multiplied by ten.
    s.meta.get_mut(&()).unwrap().counter = i64::MAX / 2;
    let before = s.hash();
    assert_eq!(
        s.apply(&sys_phase("test:phase/counter", "test:counter"))
            .map(|_| ()),
        Err(Reject::Overflow)
    );
    assert_eq!(s.hash(), before);
}
