//! T-023a acceptance: a window phase waits for the AI seats it names instead of running one
//! `SysPhase`. The phases after it wait for it to close, every window entry is logged once with a
//! hash checkpoint, and the log replays to the same hashes.

use std::collections::BTreeMap;

use mom_core::state::SeatController;
use mom_core::{Command, GameState};
use mom_session::pipeline::{PhaseDef, PipelineError, TurnPipeline};
use mom_session::{ControllerKind, Input, LogEntry, SessionError, SessionHost};
use mom_std::ids::SeatId;

const NOOP: &str = "test:phase/noop";
const COUNTER: &str = "test:phase/counter";
const WINDOW: &str = "test:phase/ai-window";

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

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

/// The base list of the test content (`test:turnPipeline/classic`, data/test-content/content).
fn base() -> Vec<PhaseDef> {
    vec![
        PhaseDef {
            id: NOOP.into(),
            rule: "test:noop".into(),
            window: false,
            before: None,
            after: None,
        },
        PhaseDef {
            id: COUNTER.into(),
            rule: "test:counter".into(),
            window: false,
            before: None,
            after: None,
        },
    ]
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

/// Both human seats end their turn; the end of turn is then due.
fn end_turns(host: &mut SessionHost) {
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
}

fn phase_ids(host: &SessionHost) -> Vec<String> {
    host.log()
        .iter()
        .filter_map(|entry| match &entry.input {
            Input::Command {
                cmd: Command::SysPhase { phase, .. },
            } => Some(phase.clone()),
            _ => None,
        })
        .collect()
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
