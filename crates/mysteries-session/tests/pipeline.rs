//! T-023 acceptance: the end-of-turn pipeline is data. Mods insert phases by anchor, each phase is
//! one logged `SysPhase` with one hash checkpoint, and the log replays to the same hashes.

use crate::common::{base, end_turns, phase_ids, seat, COUNTER, NOOP};
use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, GameState};
use mysteries_session::pipeline::{PhaseDef, PipelineError, TurnPipeline};
use mysteries_session::{ControllerKind, Input, ReplayError, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

fn controllers() -> BTreeMap<SeatId, ControllerKind> {
    [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect()
}

fn phase(id: &str, rule: &str, before: Option<&str>, after: Option<&str>) -> PhaseDef {
    PhaseDef {
        id: id.into(),
        rule: rule.into(),
        window: false,
        before: before.map(Into::into),
        after: after.map(Into::into),
    }
}

/// Seat 0 and seat 1 each get a wizard (IDs 1 and 2), then the turn is open.
fn game_with(mods: &[PhaseDef]) -> SessionHost {
    let pipeline = TurnPipeline::build(&base(), mods).expect("valid pipeline");
    let mut host =
        SessionHost::sequential(GameState::new(7, 60, 40), controllers()).with_pipeline(pipeline);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

const TALLY: &str = "test:phase/mod-tally";

#[test]
fn a_mod_phase_inserted_after_another_runs_in_that_position() {
    let mods = [phase(TALLY, "test:counter", None, Some(NOOP))];
    let mut host = game_with(&mods);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert_eq!(phase_ids(&host), [NOOP, TALLY, COUNTER]);
}

#[test]
fn a_mod_phase_inserted_before_another_runs_in_that_position() {
    let mods = [phase(TALLY, "test:counter", Some(COUNTER), None)];
    let mut host = game_with(&mods);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert_eq!(phase_ids(&host), [NOOP, TALLY, COUNTER]);
}

#[test]
fn each_phase_produces_exactly_one_log_entry_and_hash_checkpoint() {
    let mut host = game_with(&[]);
    end_turns(&mut host);
    let before = host.log().len();
    let msgs = host.run_end_of_turn().unwrap();
    let added = &host.log()[before..];
    let phases: Vec<&_> = added
        .iter()
        .filter(|e| {
            matches!(
                e.input,
                Input::Command {
                    cmd: Command::SysPhase { .. }
                }
            )
        })
        .collect();
    assert_eq!(phases.len(), 2, "two base phases, one entry each");
    assert_eq!(
        added.len(),
        phases.len() + 1,
        "the run's only other entry is its TurnEnd"
    );
    assert_eq!(added[0].input, Input::TurnEnd, "TurnEnd comes first");
    assert_eq!(msgs.len(), added.len());
    for (entry, msg) in added.iter().zip(&msgs).skip(1) {
        assert_eq!(entry.hash, msg.hash, "the checkpoint is the batch's hash");
        assert_eq!(msg.seq, entry.seq);
        let raised = msg
            .events
            .iter()
            .filter(|e| matches!(e.kind, EventKind::PhaseRaised { .. }))
            .count();
        assert_eq!(raised, 1, "each phase raises its event once");
    }
    assert_eq!(added.last().unwrap().hash, host.state().hash());
}

#[test]
fn the_pipeline_cannot_run_while_a_seat_has_not_ended_its_turn() {
    let mut host = game_with(&[]);
    host.turn_ready(seat(0)).unwrap();
    let before = host.log().len();
    assert_eq!(
        host.run_end_of_turn().map(|_| ()),
        Err(SessionError::TurnOpen)
    );
    assert_eq!(host.log().len(), before);
}

#[test]
fn a_client_cannot_submit_a_sys_phase() {
    let mut host = game_with(&[]);
    end_turns(&mut host);
    let hash = host.state().hash();
    let cmd = Command::SysPhase {
        phase: NOOP.into(),
        rule: "test:noop".into(),
    };
    assert_eq!(
        host.submit(seat(0), cmd).map(|_| ()),
        Err(SessionError::SystemOnly)
    );
    assert_eq!(host.state().hash(), hash);
}

#[test]
fn the_log_with_its_phases_replays_to_the_same_hashes() {
    let mods = [phase(TALLY, "test:counter", None, Some(NOOP))];
    let mut host = game_with(&mods);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    let pipeline = TurnPipeline::build(&base(), &mods).unwrap();
    let replayed = SessionHost::replay_with(
        GameState::new(7, 60, 40),
        controllers(),
        pipeline,
        host.log(),
    )
    .expect("the log replays");
    assert_eq!(replayed.log(), host.log());
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn a_phase_out_of_pipeline_order_does_not_replay() {
    let mut host = game_with(&[]);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    let mut log = host.log().to_vec();
    let n = log.len();
    log.swap(n - 2, n - 1);
    let pipeline = TurnPipeline::build(&base(), &[]).unwrap();
    let err =
        SessionHost::replay_with(GameState::new(7, 60, 40), controllers(), pipeline, &log).err();
    assert_eq!(
        err,
        Some(ReplayError::Rejected {
            index: n - 2,
            error: SessionError::NotNextPhase,
        })
    );
}

#[test]
fn a_phase_that_the_host_knows_nothing_about_is_not_replayed_as_a_turn() {
    // With no pipeline, a logged phase is not the next phase of anything.
    let mut host = game_with(&[]);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    let empty = TurnPipeline::build(&[], &[]).unwrap();
    let result =
        SessionHost::replay_with(GameState::new(7, 60, 40), controllers(), empty, host.log());
    assert!(matches!(result, Err(ReplayError::Rejected { .. })));
}

#[test]
fn a_base_phase_with_an_anchor_is_refused() {
    let base = [phase(NOOP, "test:noop", Some(COUNTER), None)];
    assert_eq!(
        TurnPipeline::build(&base, &[]).map(|_| ()),
        Err(PipelineError::AnchoredBase(NOOP.into()))
    );
}

#[test]
fn a_mod_phase_needs_exactly_one_anchor() {
    let none = [phase(TALLY, "test:counter", None, None)];
    assert_eq!(
        TurnPipeline::build(&base(), &none).map(|_| ()),
        Err(PipelineError::BadAnchor(TALLY.into()))
    );
    let both = [phase(TALLY, "test:counter", Some(NOOP), Some(COUNTER))];
    assert_eq!(
        TurnPipeline::build(&base(), &both).map(|_| ()),
        Err(PipelineError::BadAnchor(TALLY.into()))
    );
}

#[test]
fn an_anchor_that_is_not_in_the_pipeline_is_refused() {
    let mods = [phase(
        TALLY,
        "test:counter",
        None,
        Some("test:phase/missing"),
    )];
    assert_eq!(
        TurnPipeline::build(&base(), &mods).map(|_| ()),
        Err(PipelineError::UnknownAnchor {
            phase: TALLY.into(),
            anchor: "test:phase/missing".into(),
        })
    );
}

#[test]
fn a_duplicate_phase_id_is_refused() {
    let mods = [phase(NOOP, "test:noop", None, Some(COUNTER))];
    assert_eq!(
        TurnPipeline::build(&base(), &mods).map(|_| ()),
        Err(PipelineError::Duplicate(NOOP.into()))
    );
}

#[test]
fn a_pipeline_naming_an_unregistered_rule_is_a_load_error() {
    let rules = mysteries_core::GameState::new(1, 60, 40)
        .phase_rules()
        .clone();
    let ok = TurnPipeline::build(&[phase(NOOP, "test:noop", None, None)], &[]).unwrap();
    assert_eq!(ok.check_rules(&rules), Ok(()));
    let bad = TurnPipeline::build(
        &[phase("test:phase/ghost", "core:ghost", None, None)],
        &[],
    )
    .unwrap();
    assert_eq!(
        bad.check_rules(&rules),
        Err(PipelineError::UnknownRule {
            phase: "test:phase/ghost".into(),
            rule: "core:ghost".into(),
        })
    );
}

#[test]
fn a_window_phase_names_no_rule_to_check() {
    let rules = mysteries_core::GameState::new(1, 60, 40)
        .phase_rules()
        .clone();
    let window = PhaseDef {
        id: "test:phase/ai".into(),
        rule: String::new(),
        window: true,
        before: None,
        after: None,
    };
    let pipeline = TurnPipeline::build(&[window], &[]).unwrap();
    assert_eq!(pipeline.check_rules(&rules), Ok(()));
}

#[test]
fn the_counter_phase_runs_for_more_than_thirty_turns() {
    // T-145: the counter folds ten times per wizard per turn, so it used to overflow i64 after a
    // couple of dozen turns and rejected the turn. It saturates now, so the pipeline runs on.
    let mut host = game_with(&[]);
    for turn in 1..=40 {
        end_turns(&mut host);
        host.run_end_of_turn()
            .unwrap_or_else(|e| panic!("turn {turn}: the end-of-turn pipeline failed: {e:?}"));
    }
    assert_eq!(
        host.state().meta().counter,
        i64::MAX,
        "the counter ran for forty turns and sits at its saturated value"
    );
}
