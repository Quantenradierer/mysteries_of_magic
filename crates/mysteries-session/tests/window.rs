//! T-023a acceptance: a window phase waits for the AI seats it names instead of running one
//! `SysPhase`. The phases after it wait for it to close, every window entry is logged once with a
//! hash checkpoint, and the log replays to the same hashes.

use crate::common::{base, end_turns, phase_ids, seat, COUNTER, NOOP};
use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState};
use mysteries_session::pipeline::{PhaseDef, PipelineError, TurnPipeline};
use mysteries_session::{ControllerKind, Input, LogEntry, SessionError, SessionHost};
use mysteries_std::ids::SeatId;

const WINDOW: &str = "test:phase/ai-window";

/// Seats 0 and 1 are human and act in turn order; seats 2 and 3 are AI seats that act only in the
/// window.
fn controllers(with_ai: bool) -> BTreeMap<SeatId, ControllerKind> {
    let mut kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    if with_ai {
        kinds.insert(seat(2), ControllerKind::Ai);
        kinds.insert(seat(3), ControllerKind::Ai);
    }
    kinds
}

/// A window phase: no rule, just the window flag and its anchor.
fn window(id: &str, before: Option<&str>, after: Option<&str>) -> PhaseDef {
    PhaseDef {
        id: id.into(),
        rule: String::new(),
        window: true,
        before: before.map(Into::into),
        after: after.map(Into::into),
    }
}

/// Each seat gets a wizard through the host, then the turn is open.
fn game_with(mods: &[PhaseDef], with_ai: bool) -> SessionHost {
    let pipeline = TurnPipeline::build(&base(), mods).expect("valid pipeline");
    game_on(pipeline, with_ai)
}

/// `game_with` for a pipeline the caller built (with its window's neutral rule, design).
fn game_on(pipeline: TurnPipeline, with_ai: bool) -> SessionHost {
    let mut host = SessionHost::sequential(GameState::new(7, 60, 40), controllers(with_ai))
        .with_pipeline(pipeline);
    let mut setup: Vec<(u32, SeatController)> = vec![
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ];
    if with_ai {
        setup.push((
            2,
            SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        ));
        setup.push((
            3,
            SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        ));
    }
    for (s, controller) in setup {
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

/// The pipeline `[NOOP, WINDOW, COUNTER]`: the window sits between the two base phases.
fn window_between_base_phases() -> Vec<PhaseDef> {
    vec![window(WINDOW, None, Some(NOOP))]
}

#[test]
fn the_window_waits_for_its_seats_and_the_phases_after_it_wait_for_it_to_close() {
    let mut host = game_with(&window_between_base_phases(), true);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert_eq!(phase_ids(&host), [NOOP], "the window opens; COUNTER waits");
    assert!(host.window_open());

    host.submit(seat(2), Command::Roll { sides: 6 }).unwrap();
    host.window_done(seat(2)).unwrap();
    assert!(host.window_open(), "seat 3 has not finished yet");
    assert_eq!(host.run_end_of_turn().map(|msgs| msgs.len()), Ok(0));
    assert_eq!(phase_ids(&host), [NOOP]);

    host.window_done(seat(3)).unwrap();
    assert!(!host.window_open(), "the window closes with its last seat");
    assert_eq!(phase_ids(&host), [NOOP], "closing does not run COUNTER");

    host.run_end_of_turn().unwrap();
    assert_eq!(phase_ids(&host), [NOOP, COUNTER]);
}

#[test]
fn the_window_refuses_seats_it_does_not_wait_for_and_seats_that_are_done() {
    let mut host = game_with(&window_between_base_phases(), true);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    let before = host.log().len();

    assert_eq!(
        host.submit(seat(0), Command::Roll { sides: 6 }).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.window_done(seat(0)).map(|_| ()),
        Err(SessionError::NotInWindow)
    );
    host.window_done(seat(2)).unwrap();
    assert_eq!(
        host.submit(seat(2), Command::Roll { sides: 6 }).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "a seat that is done acts no more in the window"
    );
    assert_eq!(
        host.window_done(seat(2)).map(|_| ()),
        Err(SessionError::NotInWindow)
    );
    assert_eq!(
        host.log().len(),
        before + 1,
        "only seat 2's done was logged"
    );
}

#[test]
fn every_window_entry_is_logged_once_with_a_hash_checkpoint_and_the_log_replays() {
    let mods = window_between_base_phases();
    let mut host = game_with(&mods, true);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    let roll = host.submit(seat(2), Command::Roll { sides: 6 }).unwrap();
    let done2 = host.window_done(seat(2)).unwrap();
    let done3 = host.window_done(seat(3)).unwrap();
    host.run_end_of_turn().unwrap();

    let window_entries: Vec<&LogEntry> = host
        .log()
        .iter()
        .skip_while(|e| {
            !matches!(
                e.input,
                Input::Command {
                    cmd: Command::SysPhase { .. }
                }
            )
        })
        .skip(1)
        .take(3)
        .collect();
    assert_eq!(window_entries.len(), 3);
    assert_eq!(
        window_entries[0].input,
        Input::Command {
            cmd: Command::Roll { sides: 6 }
        }
    );
    assert_eq!(window_entries[0].seat, seat(2));
    assert_eq!(window_entries[1].input, Input::WindowDone);
    assert_eq!(window_entries[2].input, Input::WindowDone);
    assert_eq!(window_entries[2].seat, seat(3));
    assert_eq!(window_entries[0].hash, roll.hash);
    assert_eq!(window_entries[1].hash, done2.hash);
    assert_eq!(window_entries[2].hash, done3.hash);
    let done_count = host
        .log()
        .iter()
        .filter(|e| e.input == Input::WindowDone)
        .count();
    assert_eq!(done_count, 2, "one entry per seat's close, none extra");

    let pipeline = TurnPipeline::build(&base(), &mods).unwrap();
    let replayed = SessionHost::replay_with(
        GameState::new(7, 60, 40),
        controllers(true),
        pipeline,
        host.log(),
    )
    .expect("the log with its window replays");
    assert_eq!(replayed.log(), host.log());
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn a_window_with_no_ai_seats_has_nothing_to_wait_for_and_is_passed() {
    let mut host = game_with(&window_between_base_phases(), false);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert!(!host.window_open());
    assert_eq!(phase_ids(&host), [NOOP, COUNTER]);
}

#[test]
fn a_window_phase_with_a_rule_is_refused() {
    let mut def = window(WINDOW, None, Some(NOOP));
    def.rule = "test:noop".into();
    assert_eq!(
        TurnPipeline::build(&base(), &[def]).map(|_| ()),
        Err(PipelineError::WindowRule(WINDOW.into()))
    );
}

/// The window of `window_between_base_phases`, with the test counter as its neutral rule.
fn neutral_pipeline() -> TurnPipeline {
    TurnPipeline::build(&base(), &window_between_base_phases())
        .unwrap()
        .with_neutral(WINDOW, "test:counter")
        .expect("the window takes a neutral rule")
}

#[test]
fn the_neutral_step_runs_inside_the_window_after_the_ai_seats_and_the_log_replays() {
    let mut host = game_on(neutral_pipeline(), true);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    host.submit(seat(2), Command::Roll { sides: 6 }).unwrap();
    host.window_done(seat(2)).unwrap();
    host.window_done(seat(3)).unwrap();

    assert!(host.window_open(), "the neutral step keeps the window open");
    assert!(host.awaiting_neutral());
    assert!(host.awaiting_window().is_empty(), "no AI seat is left");
    assert_eq!(phase_ids(&host), [NOOP]);
    assert_eq!(host.run_end_of_turn().map(|msgs| msgs.len()), Ok(0));

    host.neutral_turn().unwrap();
    assert!(
        !host.window_open(),
        "the window closes after its neutral step"
    );
    assert_eq!(
        phase_ids(&host),
        [NOOP, format!("{WINDOW}:neutral").as_str()]
    );
    host.run_end_of_turn().unwrap();
    assert_eq!(phase_ids(&host).last().map(String::as_str), Some(COUNTER));

    let replayed = SessionHost::replay_with(
        GameState::new(7, 60, 40),
        controllers(true),
        neutral_pipeline(),
        host.log(),
    )
    .expect("the log with its neutral step replays");
    assert_eq!(replayed.log(), host.log());
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn the_neutral_step_waits_for_the_ai_seats_and_runs_once() {
    let mut host = game_on(neutral_pipeline(), true);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert_eq!(
        host.neutral_turn().map(|_| ()),
        Err(SessionError::NotInWindow),
        "the AI seats act first"
    );
    host.window_done(seat(2)).unwrap();
    host.window_done(seat(3)).unwrap();
    host.neutral_turn().unwrap();
    let before = host.log().len();
    assert_eq!(
        host.neutral_turn().map(|_| ()),
        Err(SessionError::NotInWindow),
        "the step runs once"
    );
    assert_eq!(host.log().len(), before);
}

#[test]
fn a_window_with_neutral_rule_and_no_ai_seats_still_runs_its_neutral_step() {
    let mut host = game_on(neutral_pipeline(), false);
    end_turns(&mut host);
    host.run_end_of_turn().unwrap();
    assert!(host.window_open(), "no AI seat, but the neutral step waits");
    host.neutral_turn().unwrap();
    assert_eq!(
        phase_ids(&host),
        [NOOP, format!("{WINDOW}:neutral").as_str()]
    );
}

#[test]
fn a_neutral_rule_names_a_window_and_a_registered_rule() {
    let plain = TurnPipeline::build(&base(), &[]).unwrap();
    assert_eq!(
        plain.with_neutral(NOOP, "test:counter").map(|_| ()),
        Err(PipelineError::NotAWindow(NOOP.into()))
    );
    let rules = GameState::new(1, 60, 40).phase_rules().clone();
    let bad = TurnPipeline::build(&base(), &window_between_base_phases())
        .unwrap()
        .with_neutral(WINDOW, "core:ghost")
        .unwrap();
    assert_eq!(
        bad.check_rules(&rules),
        Err(PipelineError::UnknownRule {
            phase: WINDOW.into(),
            rule: "core:ghost".into(),
        })
    );
    assert_eq!(neutral_pipeline().check_rules(&rules), Ok(()));
}
