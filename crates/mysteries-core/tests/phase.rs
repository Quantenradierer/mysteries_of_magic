//! T-023 core: a `SysPhase` runs one registered rule function, raises `phase.<name>`, and visits
//! wizards in ascending ID. Rejected phases change nothing.

use mysteries_core::state::SeatController;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Reject, Visibility};
use mysteries_std::ids::SeatId;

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
fn a_counter_that_would_overflow_saturates_at_the_top() {
    // T-145: the counter saturates instead of rejecting the phase, so a long game keeps running.
    let mut s = two_wizards();
    // A counter this large overflows when multiplied by ten.
    s.meta.get_mut(&()).unwrap().counter = i64::MAX / 2;
    s.apply(&sys_phase("test:phase/counter", "test:counter"))
        .unwrap();
    assert_eq!(s.meta().counter, i64::MAX);
}

fn add_five(tx: &mut mysteries_core::Tx) -> Result<(), Reject> {
    let next = tx
        .state()
        .meta()
        .counter
        .checked_add(5)
        .ok_or(Reject::Overflow)?;
    mysteries_core::state::MetaWriter::new(tx, ()).set_counter(next);
    Ok(())
}

fn do_nothing(_tx: &mut mysteries_core::Tx) -> Result<(), Reject> {
    Ok(())
}

#[test]
fn a_rule_registered_by_name_runs_in_a_sys_phase() {
    let mut s = two_wizards();
    s.phase_rules_mut().register("test:add-five", add_five);
    s.apply(&sys_phase("test:phase/add", "test:add-five"))
        .unwrap();
    assert_eq!(s.meta().counter, 5);
}

#[test]
fn registering_a_rule_changes_no_state_and_no_hash() {
    let mut s = two_wizards();
    let before = s.hash();
    assert!(s.phase_rules_mut().register("test:do-nothing", do_nothing));
    assert_eq!(
        s.hash(),
        before,
        "the registry is runtime wiring, not state"
    );
}

#[test]
fn a_name_is_registered_once() {
    let mut s = two_wizards();
    assert!(s.phase_rules_mut().register("test:add-five", add_five));
    assert!(!s.phase_rules_mut().register("test:add-five", do_nothing));
    s.apply(&sys_phase("test:phase/add", "test:add-five"))
        .unwrap();
    assert_eq!(s.meta().counter, 5, "the first registration still runs");
}

#[test]
fn the_core_registers_only_its_test_rules_by_default() {
    let s = GameState::new(1, 60, 40);
    assert!(s.phase_rules().get("test:noop").is_some());
    assert!(s.phase_rules().get("test:counter").is_some());
    assert!(s.phase_rules().get("core:turnStart").is_none());
}

#[test]
fn a_registration_survives_a_clone_but_not_a_snapshot_round_trip() {
    let mut s = GameState::new(7, 60, 40);
    s.phase_rules_mut().register("test:add-five", add_five);
    assert!(s.clone().phase_rules().get("test:add-five").is_some());
    // A snapshot carries state, not wiring: the loader must register again.
    let bytes = postcard::to_allocvec(&s).unwrap();
    let back: GameState = postcard::from_bytes(&bytes).unwrap();
    assert!(back.phase_rules().get("test:add-five").is_none());
    assert_eq!(back.hash(), s.hash());
}
