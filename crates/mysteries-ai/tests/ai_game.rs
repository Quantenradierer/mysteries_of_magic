//! T-098a acceptance: AI seats run in the host's AI window, an AI-only game is reproducible on
//! work-unit budgets, the AI views advance only by filtered batches, and the wall-clock deadline
//! ends a seat's turn. Lives here (not in mysteries-session) because the runner is the AI harness's.

use std::cell::{Cell, RefCell};
use std::collections::BTreeMap;
use std::rc::Rc;

use mysteries_ai::runner::{AiGame, AiLimits, RunError, StallKind};
use mysteries_ai::{AiError, AiPlayer, AiSetup, AiView, Budget, Passive};
use mysteries_core::state::SeatController;
use mysteries_core::{Command, Event, GameState};
use mysteries_session::battle_view::BattleView;
use mysteries_session::filter::ViewPatch;
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::view::{project, ViewScope};
use mysteries_session::{ControllerKind, Input, SessionHost};
use mysteries_std::ids::SeatId;

const NOOP: &str = "test:phase/noop";
const WINDOW: &str = "test:phase/ai-window";

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

/// One no-op phase, then the AI window after it: the AI seats act inside the window, and the turn
/// ends after the no-op runs.
fn window_pipeline() -> TurnPipeline {
    let base = PhaseDef {
        id: NOOP.into(),
        rule: "test:noop".into(),
        window: false,
        before: None,
        after: None,
    };
    let window = PhaseDef {
        id: WINDOW.into(),
        rule: String::new(),
        window: true,
        before: None,
        after: Some(NOOP.into()),
    };
    TurnPipeline::build(&[base], &[window]).expect("valid pipeline")
}

/// A host whose seats 0 to `n - 1` are AI seats, each with a wizard (set up in turn 1).
fn ai_host(n: u32) -> SessionHost {
    let controllers: BTreeMap<SeatId, ControllerKind> =
        (0..n).map(|s| (seat(s), ControllerKind::Ai)).collect();
    let mut host = SessionHost::sequential(GameState::new(7, 60, 40), controllers)
        .with_pipeline(window_pipeline());
    for s in 0..n {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::AiProfile {
                    profile: "test:ai".into(),
                },
            },
        )
        .expect("seat set up");
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .expect("wizard created");
    }
    host
}

fn players(n: u32, make: impl Fn() -> Box<dyn AiPlayer>) -> Vec<(SeatId, Box<dyn AiPlayer>)> {
    (0..n).map(|s| (seat(s), make())).collect()
}

fn limits() -> AiLimits {
    AiLimits::work(100)
}

fn no_clock() -> impl FnMut() -> u64 {
    || 0
}

/// A `Passive` that keeps its seeds and batch sizes for the test to read.
#[derive(Clone)]
struct Recorder {
    inner: Rc<RefCell<Passive>>,
    seeds: Rc<RefCell<Vec<u128>>>,
    batches: Rc<RefCell<Vec<usize>>>,
}

impl AiPlayer for Recorder {
    fn id(&self) -> &'static str {
        "recorder"
    }
    fn init(&mut self, setup: &AiSetup) -> Result<(), AiError> {
        self.inner.borrow_mut().init(setup)
    }
    fn observe(&mut self, events: &[Event], patch: &ViewPatch) -> Result<(), AiError> {
        self.batches.borrow_mut().push(patch.ops.len());
        self.inner.borrow_mut().observe(events, patch)
    }
    fn begin_turn(&mut self, turn_seed: u128) {
        self.seeds.borrow_mut().push(turn_seed);
        self.inner.borrow_mut().begin_turn(turn_seed);
    }
    fn next_command(&mut self, budget: &mut Budget) -> Option<Command> {
        self.inner.borrow_mut().next_command(budget)
    }
    fn decide(&mut self, d: &mysteries_core::state::Decision, budget: &mut Budget) -> String {
        self.inner.borrow_mut().decide(d, budget)
    }
    fn next_battle_action(&mut self, v: &BattleView, budget: &mut Budget) -> Option<Command> {
        self.inner.borrow_mut().next_battle_action(v, budget)
    }
}

/// An AI that always offers a command. It counts its calls, and the host refuses or accepts it.
struct Busy {
    calls: Rc<Cell<u32>>,
}

impl AiPlayer for Busy {
    fn id(&self) -> &'static str {
        "busy"
    }
    fn init(&mut self, _setup: &AiSetup) -> Result<(), AiError> {
        Ok(())
    }
    fn observe(&mut self, _events: &[Event], _patch: &ViewPatch) -> Result<(), AiError> {
        Ok(())
    }
    fn begin_turn(&mut self, _turn_seed: u128) {}
    fn next_command(&mut self, _budget: &mut Budget) -> Option<Command> {
        self.calls.set(self.calls.get() + 1);
        Some(Command::Spawn { x: 0, y: 0 })
    }
    fn decide(&mut self, d: &mysteries_core::state::Decision, _budget: &mut Budget) -> String {
        d.default.clone()
    }
    fn next_battle_action(&mut self, _v: &BattleView, _budget: &mut Budget) -> Option<Command> {
        None
    }
}

fn run_trivial(turns: u32) -> (u64, usize) {
    let mut game = AiGame::new(
        ai_host(2),
        players(2, || Box::new(Passive::default())),
        4,
        limits(),
    )
    .expect("runner builds");
    game.run(turns, &mut no_clock()).expect("game runs");
    (game.host().state().hash(), game.host().log().len())
}

#[test]
fn an_ai_only_game_of_20_turns_runs_to_the_same_hash_twice() {
    let first = run_trivial(20);
    let second = run_trivial(20);
    assert_eq!(first, second);
}

#[test]
fn every_turn_runs_the_ai_window_once_per_ai_seat() {
    let mut game = AiGame::new(
        ai_host(2),
        players(2, || Box::new(Passive::default())),
        4,
        limits(),
    )
    .expect("runner builds");
    game.run(5, &mut no_clock()).expect("game runs");
    let windows = game
        .host()
        .log()
        .iter()
        .filter(|entry| matches!(entry.input, Input::WindowDone))
        .count();
    assert_eq!(windows, 5 * 2);
}

#[test]
fn the_ai_view_matches_the_seat_projection_after_the_game() {
    let shared = Rc::new(RefCell::new(Passive::default()));
    let seeds = Rc::new(RefCell::new(Vec::new()));
    let batches = Rc::new(RefCell::new(Vec::new()));
    let rec = Recorder {
        inner: shared.clone(),
        seeds: seeds.clone(),
        batches: batches.clone(),
    };
    let mut game = AiGame::new(
        ai_host(1),
        vec![(seat(0), Box::new(rec) as Box<dyn AiPlayer>)],
        4,
        limits(),
    )
    .expect("runner builds");
    game.run(3, &mut no_clock()).expect("game runs");
    let view: AiView = shared.borrow().view().expect("view built").clone();
    assert_eq!(
        project(view.state(), ViewScope::Seat(seat(0))),
        project(game.host().state(), ViewScope::Seat(seat(0)))
    );
    assert!(
        !batches.borrow().is_empty(),
        "the AI was told about its batches"
    );
}

#[test]
fn the_per_turn_seed_comes_from_the_host_and_repeats_on_replay() {
    let run = || {
        let seeds = Rc::new(RefCell::new(Vec::new()));
        let rec = Recorder {
            inner: Rc::new(RefCell::new(Passive::default())),
            seeds: seeds.clone(),
            batches: Rc::new(RefCell::new(Vec::new())),
        };
        let mut game = AiGame::new(
            ai_host(1),
            vec![(seat(0), Box::new(rec) as Box<dyn AiPlayer>)],
            4,
            limits(),
        )
        .expect("runner builds");
        game.run(3, &mut no_clock()).expect("game runs");
        let out = seeds.borrow().clone();
        out
    };
    let first = run();
    assert_eq!(first.len(), 3);
    assert_eq!(first, run());
    assert_ne!(first[0], first[1], "each turn has its own seed");
}

#[test]
fn a_work_budget_stops_an_ai_seat_and_its_turn_still_ends() {
    let calls = Rc::new(Cell::new(0));
    let tight = AiLimits::work(3);
    let mut game = AiGame::new(
        ai_host(1),
        vec![(
            seat(0),
            Box::new(Busy {
                calls: calls.clone(),
            }) as Box<dyn AiPlayer>,
        )],
        4,
        tight,
    )
    .expect("runner builds");
    game.run(2, &mut no_clock()).expect("game still runs");
    // Each planning call spends one unit, so at most three calls per window.
    assert!(calls.get() <= 3 * 2, "calls {}", calls.get());
}

#[test]
fn the_wall_clock_deadline_stops_an_ai_seat() {
    let calls = Rc::new(Cell::new(0));
    let timed = AiLimits {
        ms_per_turn: Some(2),
        ..AiLimits::work(1_000)
    };
    // The clock moves one millisecond per read, so a 2 ms window allows a couple of reads only.
    let ticks = Cell::new(0u64);
    let mut clock = || {
        let t = ticks.get();
        ticks.set(t + 1);
        t
    };
    let mut game = AiGame::new(
        ai_host(1),
        vec![(
            seat(0),
            Box::new(Busy {
                calls: calls.clone(),
            }) as Box<dyn AiPlayer>,
        )],
        4,
        timed,
    )
    .expect("runner builds");
    game.run(1, &mut clock).expect("game runs");
    assert!(calls.get() <= 3, "calls {}", calls.get());
}

#[test]
fn a_seat_without_a_player_is_refused() {
    let err = AiGame::new(
        ai_host(2),
        players(1, || Box::new(Passive::default())),
        4,
        limits(),
    )
    .err()
    .expect("refused");
    assert!(matches!(err, RunError::Seats(_)));
}

/// A seat that never finishes: its work budget never runs out and the host accepts every command.
fn never_finishing(limits: AiLimits) -> (AiGame, Rc<Cell<u32>>) {
    let calls = Rc::new(Cell::new(0));
    let game = AiGame::new(
        ai_host(1),
        vec![(
            seat(0),
            Box::new(Busy {
                calls: calls.clone(),
            }) as Box<dyn AiPlayer>,
        )],
        4,
        limits,
    )
    .expect("runner builds");
    (game, calls)
}

#[test]
fn a_never_finishing_player_fails_at_the_window_step_bound() {
    let (mut game, calls) = never_finishing(AiLimits {
        steps_per_window: 50,
        ..AiLimits::work(u64::MAX)
    });
    let err = game
        .run(3, &mut no_clock())
        .expect_err("a stuck seat ends the run");
    let RunError::Stalled(stall) = &err else {
        panic!("expected a stall, got {err:?}");
    };
    assert_eq!(stall.kind, StallKind::WindowSteps);
    assert_eq!(stall.seat, Some(seat(0)));
    assert!(stall.last_input.is_some(), "the last input is named");
    assert_eq!(calls.get(), 51, "50 commands sent, the 51st offer stalls");
    let msg = err.to_string();
    assert!(
        msg.contains("seat 0") && msg.contains(&format!("turn {}", stall.turn)),
        "{msg}"
    );
}

#[test]
fn a_turn_past_its_input_bound_fails_instead_of_running_on() {
    let (mut game, _) = never_finishing(AiLimits {
        steps_per_window: 1_000,
        inputs_per_turn: 20,
        ..AiLimits::work(u64::MAX)
    });
    let err = game.run(1, &mut no_clock()).expect_err("bounded");
    let RunError::Stalled(stall) = &err else {
        panic!("expected a stall, got {err:?}");
    };
    assert_eq!(stall.kind, StallKind::TurnInputs);
    assert_eq!(stall.seat, Some(seat(0)));
    assert!(err.to_string().contains("turn input bound"), "{err}");
}
