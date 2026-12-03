//! Scenario runner for the acceptance tests (architecture §13, T-027). std and test-only: nothing
//! here is linked into the shipped core or the WASM build.
//!
//! A scenario is a `scenario!` registration in `suite.rs`; its body builds a game with
//! `Scenario::hotseat`, submits commands through a real `SessionHost` and checks the results.
//! `coverage` checks that every AT ID in `docs/spec/09-acceptance-tests.md` has a scenario or an
//! entry in `excluded.toml`.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use mom_core::state::SeatController;
use mom_core::{Command, EventKind, GameState};
use mom_map::MapState;
use mom_modhost::{
    build_content, load_mods, turn_pipeline_phases, Content, ModFiles, ModSource, TurnPhase,
};
use mom_session::pipeline::{PhaseDef, TurnPipeline};
use mom_session::{ControllerKind, HostMsg, LogEntry, SessionHost};
use mom_std::ids::SeatId;
use semver::Version;

pub mod coverage;
pub mod suite;

/// One registered scenario: the AT it tests, the requirement IDs it covers, and its body.
pub struct ScenarioDef {
    pub at: &'static str,
    pub covers: &'static [&'static str],
    pub run: fn(&mut Scenario),
}

impl ScenarioDef {
    /// Runs the body on a fresh scenario. Panics, naming the AT, when a check fails.
    pub fn execute(&self) {
        let mut scenario = Scenario::new(self.at);
        (self.run)(&mut scenario);
    }
}

/// Registers a scenario as a `const ScenarioDef`. The body gets `&mut Scenario` as `$s`.
#[macro_export]
macro_rules! scenario {
    ($name:ident, $at:literal, covers = [$($req:literal),* $(,)?], |$s:ident| $body:block) => {
        pub const $name: $crate::ScenarioDef = $crate::ScenarioDef {
            at: $at,
            covers: &[$($req),*],
            run: |$s: &mut $crate::Scenario| $body,
        };
    };
}

/// The builder a scenario body uses. Every check panics with the AT ID in the message.
pub struct Scenario {
    at: &'static str,
    /// The game before any input, its seat controllers and turn pipeline: what a replay starts from.
    start: Option<(GameState, BTreeMap<SeatId, ControllerKind>, TurnPipeline)>,
    host: Option<SessionHost>,
    content: Option<Content>,
}

impl Scenario {
    pub fn new(at: &'static str) -> Self {
        Self {
            at,
            start: None,
            host: None,
            content: None,
        }
    }

    /// A debug game on a 60 × 40 plane with `seats` human seats, each with a wizard. The setup
    /// commands go through the host, so they are part of the log. The turn pipeline is the test
    /// content's, if `with_test_content` ran first; otherwise it is empty.
    pub fn hotseat(&mut self, seed: u64, seats: u8) -> &mut Self {
        let mut state = GameState::new_debug(seed, 60, 40);
        state.map = MapState::with_seats(state.map.planes.clone(), seats)
            .unwrap_or_else(|e| panic!("{}: bad seat count: {e:?}", self.at));
        let controllers: BTreeMap<SeatId, ControllerKind> = (0..seats)
            .map(|s| (SeatId(s.into()), ControllerKind::Local))
            .collect();
        let pipeline = self.content_pipeline();
        self.start = Some((state.clone(), controllers.clone(), pipeline.clone()));
        let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);
        for s in 0..seats {
            let seat = SeatId(s.into());
            let setup = [
                Command::SetSeat {
                    seat,
                    controller: SeatController::LocalHuman,
                },
                Command::CreateWizard { seat },
            ];
            for cmd in setup {
                host.submit(seat, cmd)
                    .unwrap_or_else(|e| panic!("{}: setup refused: {e:?}", self.at));
            }
        }
        self.host = Some(host);
        self
    }

    /// Loads `data/test-content` through the public loader, as any mod is loaded.
    pub fn with_test_content(&mut self) -> &mut Self {
        self.content = Some(load_test_content());
        self
    }

    pub fn content(&self) -> &Content {
        self.content.as_ref().expect("call with_test_content first")
    }

    pub fn state(&self) -> &GameState {
        self.host().state()
    }

    /// Submits a command as `seat`. Panics if the host refuses it; returns the accepted message.
    pub fn submit(&mut self, seat: u8, cmd: Command) -> HostMsg {
        let at = self.at;
        self.host_mut()
            .submit(SeatId(seat.into()), cmd)
            .unwrap_or_else(|e| panic!("{at}: command refused: {e:?}"))
    }

    /// Submits a command that the host must refuse, and checks that it changed nothing.
    pub fn expect_refused(&mut self, seat: u8, cmd: Command) {
        let at = self.at;
        let before = self.state().hash();
        let log_len = self.host().log().len();
        if self.host_mut().submit(SeatId(seat.into()), cmd).is_ok() {
            panic!("{at}: command was accepted; expected a refusal");
        }
        assert_eq!(
            self.state().hash(),
            before,
            "{at}: refused command changed the state"
        );
        assert_eq!(
            self.host().log().len(),
            log_len,
            "{at}: refused command was logged"
        );
    }

    /// The seat has finished its actions for this turn (`TurnReady`).
    pub fn ready(&mut self, seat: u8) -> &mut Self {
        let at = self.at;
        self.host_mut()
            .turn_ready(SeatId(seat.into()))
            .unwrap_or_else(|e| panic!("{at}: turn_ready refused: {e:?}"));
        self
    }

    /// Runs the end-of-turn pipeline once every acting seat is ready.
    pub fn end_of_turn(&mut self) -> &mut Self {
        let at = self.at;
        if self.host().end_of_turn_due() {
            self.host_mut()
                .run_end_of_turn()
                .unwrap_or_else(|e| panic!("{at}: end of turn refused: {e:?}"));
        }
        self
    }

    /// Checks an event in a message the host returned.
    pub fn expect_event(&self, msg: &HostMsg, what: &str, pred: impl Fn(&EventKind) -> bool) {
        assert!(
            msg.events.iter().any(|e| pred(&e.kind)),
            "{}: event check failed: {what}",
            self.at
        );
    }

    /// Checks a property of the current state.
    pub fn expect_state(&self, what: &str, pred: impl FnOnce(&GameState) -> bool) {
        assert!(
            pred(self.state()),
            "{}: state check failed: {what}",
            self.at
        );
    }

    /// The hash after each accepted input, in log order.
    pub fn hashes(&self) -> Vec<u64> {
        self.host()
            .log()
            .iter()
            .map(|e: &LogEntry| e.hash)
            .collect()
    }

    /// Replays the log from the start state. Every entry must be admitted and reproduce its
    /// recorded seq, seat, input and hash; the final state must match too.
    pub fn expect_identical_replay(&self) {
        let (start, controllers, pipeline) = self.start.clone().expect("call hotseat first");
        let log = self.host().log().to_vec();
        let replayed = SessionHost::replay_with(start, controllers, pipeline, &log)
            .unwrap_or_else(|e| panic!("{}: replay failed: {e:?}", self.at));
        assert_eq!(
            replayed.state().hash(),
            self.state().hash(),
            "{}: replayed state differs",
            self.at
        );
    }

    /// The turn pipeline from the test content's `turnPipeline` records, or empty without content.
    fn content_pipeline(&self) -> TurnPipeline {
        let Some(content) = &self.content else {
            return TurnPipeline::default();
        };
        let input = turn_pipeline_phases(content);
        let def = |p: &TurnPhase| PhaseDef {
            id: p.id.clone(),
            rule: p.rule.clone(),
            window: false,
            before: p.before.clone(),
            after: p.after.clone(),
        };
        let base: Vec<PhaseDef> = input.base.iter().map(def).collect();
        let mods: Vec<PhaseDef> = input.mods.iter().map(def).collect();
        TurnPipeline::build(&base, &mods)
            .unwrap_or_else(|e| panic!("{}: test content pipeline: {e:?}", self.at))
    }

    fn host(&self) -> &SessionHost {
        self.host.as_ref().expect("call hotseat first")
    }

    fn host_mut(&mut self) -> &mut SessionHost {
        self.host.as_mut().expect("call hotseat first")
    }
}

/// Reads every file under `data/test-content` into a mod, keyed by relative path.
fn load_test_content() -> Content {
    fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
        for entry in fs::read_dir(dir).expect("read test content dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, fs::read(&path).expect("read file"));
            }
        }
    }
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    let source = ModSource {
        label: "data/test-content".into(),
        files,
    };
    let loaded = load_mods(vec![source], &Version::new(1, 2, 0)).expect("test content loads");
    build_content(&loaded).expect("test content records parse")
}
