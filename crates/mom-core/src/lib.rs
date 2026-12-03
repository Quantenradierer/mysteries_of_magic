//! Headless simulation core.
//!
//! The core is a pure state machine: `apply(state, envelope) -> (state', events, patch, hash)`
//! (architecture §1). A command arrives in a [`CommandEnvelope`], is validated read-only by its
//! handler, then applied in one transaction that records patch ops (architecture §2, §3). The toy
//! commands (spawn, move, roll, end turn) run on it so the same log can be replayed natively and
//! in WASM and compared hash by hash.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

use alloc::string::String;
// Lets `#[derive(Tracked)]` output, which names `::mom_core`, compile inside this crate too.
extern crate self as mom_core;

use alloc::vec::Vec;
use mom_std::ids::{SeatId, WizardId};
use script::ScriptFault;
use serde::{Deserialize, Serialize};

pub mod debug;
pub mod decision;
pub mod handler;
pub mod move_costs;
pub mod options;
pub mod patch;
pub mod phase;
pub mod portal;
pub mod script;
pub mod state;
pub mod tx;
pub mod vision;

pub use handler::CommandHandler;
pub use patch::{Patch, PatchOp};
pub use state::{GameState, RuleProfile, SeatController, Unit};
pub use tx::Tx;

/// Toy end-of-turn hook for the spike: the counter moves by a fixed integer rule.
pub const TOY_HOOK: &str = "fn on_end_turn(counter, turn) { (counter * 3 + turn) % 1000 }";

/// Every input — human, AI, network, replay, test — is a command, carried in an envelope
/// (architecture §3). The envelope's `seq` and `seat` come from the session host, never the payload.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "CommandEnvelope.d.ts")
)]
pub struct CommandEnvelope {
    /// Total order, assigned by the session host. Crosses as a decimal string (ADR-0006).
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    /// `SeatId` crosses as a plain number.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub seat: SeatId,
    pub turn: u32,
    pub client_ref: Option<u32>,
    pub cmd: Command,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Command.d.ts")
)]
#[serde(tag = "t")]
pub enum Command {
    Spawn {
        x: u16,
        y: u16,
    },
    Move {
        unit: u32,
        dx: i8,
        dy: i8,
    },
    Roll {
        sides: u32,
    },
    EndTurn,
    /// Runs one turn-pipeline phase: the rule registered under `rule` runs once and the phase
    /// raises `phase.<phase>` (T-023). Host-issued only; a client cannot submit it.
    SysPhase {
        phase: String,
        rule: String,
    },
    /// Setup window only (turn 1): sets what drives a seat.
    SetSeat {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        seat: SeatId,
        controller: SeatController,
    },
    /// Setup window only (turn 1): creates the seat's wizard, with its rule profile fixed here.
    CreateWizard {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        seat: SeatId,
    },
    /// Answers an open decision. Only the seat the decision was opened for may answer.
    Decide {
        decision: u32,
        option: String,
    },
    /// Sets one wizard option. Only the wizard's own seat may send it (ADR-0150).
    SetOption {
        #[cfg_attr(feature = "ts", ts(type = "number"))]
        wizard: u32,
        option: String,
        value: options::OptionValue,
    },
    /// Debug operation; refused unless the game was created with `Meta.debug` (T-009a).
    Debug {
        op: debug::DebugOp,
    },
}

/// What happened, for presentation, logs and AI; nothing in the core reacts to it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "EventKind.d.ts")
)]
#[serde(tag = "t")]
pub enum EventKind {
    Spawned {
        unit: u32,
        x: u16,
        y: u16,
    },
    Moved {
        unit: u32,
        x: u16,
        y: u16,
    },
    Rolled {
        sides: u32,
        value: u32,
    },
    TurnStarted {
        turn: u32,
    },
    SeatSet {
        seat: u32,
    },
    WizardCreated {
        wizard: u32,
        seat: u32,
    },
    /// A rule paused on a prompt; the seat answers with `Decide`.
    DecisionRequired {
        decision: u32,
        seat: u32,
        kind: String,
    },
    /// The answer was applied and the rule resumed.
    DecisionResolved {
        decision: u32,
        option: String,
    },
    /// A wizard option was set (`option.set`). Visibility is `All` (ADR-0150).
    OptionSet {
        wizard: u32,
        option: String,
        value: options::OptionValue,
    },
    /// A debug operation was applied; `op` names it (`DebugOp::name`).
    DebugApplied {
        op: String,
    },
    /// A turn-pipeline phase ran (`phase.<phase>`, T-023).
    PhaseRaised {
        phase: String,
    },
}

/// Who may learn of an event. Every event carries one; the session host filters on it (T-024).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Visibility.d.ts")
)]
pub enum Visibility {
    /// Public.
    All,
    /// Only the wizard that owns the thing it is about.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    Owner(WizardId),
    /// Anyone who can see this map tile.
    Tile { plane: u8, x: u16, y: u16 },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Event.d.ts")
)]
pub struct Event {
    pub kind: EventKind,
    /// The turn after the command was applied.
    pub turn: u32,
    /// The envelope's `seq`, as a decimal string.
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    pub vis: Visibility,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Reject.d.ts")
)]
pub enum Reject {
    UnknownUnit(u32),
    OutOfBounds,
    InvalidDie,
    Script(ScriptFault),
    /// `SetSeat` and `CreateWizard` are accepted only in turn 1.
    NotSetupWindow,
    UnknownSeat(u32),
    /// A seat with no controller cannot have a wizard.
    SeatEmpty(u32),
    /// One wizard per seat; a seat that has a wizard keeps its controller through setup.
    SeatHasWizard(u32),
    /// The operation is not implemented yet (view and explain stubs).
    Unsupported,
    UnknownDecision(u32),
    /// `Decide` from a seat other than the one the decision was opened for.
    NotYourDecision(u32),
    /// An option the decision does not list (or a default that is not one of its options).
    InvalidOption(String),
    /// No continuation is registered under this decision kind.
    UnknownDecisionKind(String),
    UnknownWizard(u32),
    /// `SetOption` from a seat other than the wizard's own.
    NotYourWizard(u32),
    /// An option the registry does not list.
    UnknownOption(String),
    /// A value of a different kind from the option's default.
    WrongOptionKind(String),
    /// A debug command in a game created without debug enabled.
    DebugDisabled,
    /// A gold change whose sum would overflow `i64`.
    Overflow,
    /// A `SysPhase` names a rule no phase registry holds.
    UnknownPhaseRule(String),
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Outcome.d.ts")
)]
pub struct Outcome {
    pub events: Vec<Event>,
    /// The writes of this command: the undo log and the delta for clients (architecture §2).
    pub patch: Patch,
    /// Crosses the boundary as a decimal string (see `u64_as_string`).
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

/// Placeholders for the `Simulation` stubs; filled by the view (T-024) and explain (T-015) tickets.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SeatView;
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExplainQuery;
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Explanation;

/// Everything the outside world can do with a running game (architecture §1). `lock`, the
/// ruleset lock, arrives with the rules loader.
pub trait Simulation {
    fn apply(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject>;
    fn view(&self, seat: SeatId) -> SeatView;
    fn explain(&self, q: &ExplainQuery, seat: SeatId) -> Result<Explanation, Reject>;
    fn snapshot(&self) -> GameState;
    fn hash(&self) -> u64;
}

/// rmp-serde writes the smallest integer encoding, so a bare u64 can arrive in JS as a number
/// or a BigInt depending on its value. A decimal string is the one form that always decodes alike.
mod u64_as_string {
    use alloc::string::String;
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn serialize<S: Serializer>(v: &u64, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(v)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<u64, D::Error> {
        let text = String::deserialize(d)?;
        text.parse().map_err(serde::de::Error::custom)
    }
}

impl GameState {
    /// Apply a bare command, with seq 0 and the seat 0 envelope the toy replays use.
    pub fn apply(&mut self, cmd: &Command) -> Result<Outcome, Reject> {
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: self.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        self.apply_envelope(&env)
    }

    /// Validate, then apply. A rejected command changes nothing: validation is read-only, and
    /// a failure while applying rolls back the writes made so far (ADR-0031).
    pub fn apply_envelope(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject> {
        let handler = handler::handler(&env.cmd);
        handler.validate(self, env.seat, &env.cmd)?;
        let mut tx = Tx::new(self);
        let raw = match handler.apply(&mut tx, env.seat, &env.cmd) {
            Ok(raw) => raw,
            Err(reject) => {
                tx.rollback();
                return Err(reject);
            }
        };
        let turn = tx.state().meta().turn;
        let patch = tx.commit();
        let events = raw
            .into_iter()
            .map(|(kind, vis)| Event {
                kind,
                turn,
                seq: env.seq,
                vis,
            })
            .collect();
        Ok(Outcome {
            events,
            patch,
            hash: self.hash(),
        })
    }
}

impl Simulation for GameState {
    fn apply(&mut self, env: &CommandEnvelope) -> Result<Outcome, Reject> {
        self.apply_envelope(env)
    }

    fn view(&self, _seat: SeatId) -> SeatView {
        SeatView
    }

    fn explain(&self, _q: &ExplainQuery, _seat: SeatId) -> Result<Explanation, Reject> {
        Err(Reject::Unsupported)
    }

    fn snapshot(&self) -> GameState {
        self.clone()
    }

    fn hash(&self) -> u64 {
        GameState::hash(self)
    }
}

/// Replay a command log from a fresh state; returns the hash after every command.
pub fn replay(seed: u64, width: u16, height: u16, log: &[Command]) -> Vec<u64> {
    replay_from(GameState::new(seed, width, height), log)
}

/// Replay a command log from the given state; returns the hash after every command.
pub fn replay_from(mut s: GameState, log: &[Command]) -> Vec<u64> {
    log.iter()
        .map(|c| match s.apply(c) {
            Ok(o) => o.hash,
            Err(_) => s.hash(),
        })
        .collect()
}

#[cfg(test)]
mod hook_tests;

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::Unit;
    use mom_std::ids::UnitId;

    fn sample_log() -> Vec<Command> {
        alloc::vec![
            Command::Spawn { x: 59, y: 0 },
            Command::Move {
                unit: 1,
                dx: 1,
                dy: 0
            },
            Command::Move {
                unit: 1,
                dx: 0,
                dy: -1
            },
            Command::Roll { sides: 10 },
            Command::EndTurn,
            Command::Roll { sides: 512 },
        ]
    }

    #[test]
    fn map_wraps_east_west_but_not_north_south() {
        let mut s = GameState::new(1, 60, 40);
        s.apply(&Command::Spawn { x: 59, y: 0 }).unwrap();
        s.apply(&Command::Move {
            unit: 1,
            dx: 1,
            dy: 0,
        })
        .unwrap();
        assert_eq!(
            s.units.get(&UnitId(1)),
            Some(&Unit {
                x: 0,
                y: 0,
                c: Default::default()
            })
        );
        assert_eq!(
            s.apply(&Command::Move {
                unit: 1,
                dx: 0,
                dy: -1
            })
            .map(|_| ()),
            Err(Reject::OutOfBounds)
        );
    }

    #[test]
    fn rejected_command_changes_nothing() {
        let mut s = GameState::new(1, 60, 40);
        let before = s.hash();
        assert!(s
            .apply(&Command::Move {
                unit: 99,
                dx: 1,
                dy: 0
            })
            .is_err());
        assert_eq!(before, s.hash());
    }

    #[test]
    fn rejected_command_after_writes_changes_nothing() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { c * 1.5 }");
        let before = s.hash();
        assert!(s.apply(&Command::EndTurn).is_err());
        assert_eq!(before, s.hash());
    }

    #[test]
    fn apply_patch_inverse_restores_the_previous_hash() {
        let mut s = GameState::new(7, 60, 40);
        let log = sample_log();
        for cmd in &log {
            let before = s.hash();
            let Ok(outcome) = s.apply(cmd) else {
                // A rejected command leaves nothing to invert.
                assert_eq!(s.hash(), before, "rejected {cmd:?} changed the state");
                continue;
            };
            assert_eq!(outcome.hash, s.hash());
            outcome.patch.inverse().apply(&mut s);
            assert_eq!(s.hash(), before, "inverse of {cmd:?}");
            // Re-apply the forward patch to get back to the same state.
            outcome.patch.apply(&mut s);
            assert_eq!(s.hash(), outcome.hash);
        }
    }

    #[test]
    fn end_turn_hook_adjusts_counter() {
        let mut s = GameState::new(1, 60, 40);
        s.apply(&Command::EndTurn).unwrap();
        assert_eq!(s.meta().counter, 2);
        s.apply(&Command::EndTurn).unwrap();
        assert_eq!(s.meta().counter, 9);
    }

    #[test]
    fn float_literal_script_fails_to_compile_and_changes_nothing() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { c * 1.5 }");
        let before = s.hash();
        assert_eq!(
            s.apply(&Command::EndTurn).map(|_| ()),
            Err(Reject::Script(ScriptFault::Compile))
        );
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn runaway_script_is_rejected_deterministically() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { loop { } }");
        let before = s.hash();
        let first = s.apply(&Command::EndTurn).map(|_| ());
        assert_eq!(first, Err(Reject::Script(ScriptFault::Limit)));
        assert_eq!(s.apply(&Command::EndTurn).map(|_| ()), first);
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn script_returning_a_non_integer_is_a_bad_result() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { \"x\" }");
        assert_eq!(
            s.apply(&Command::EndTurn).map(|_| ()),
            Err(Reject::Script(ScriptFault::BadResult))
        );
    }

    #[test]
    fn replay_is_deterministic() {
        let a = replay(7, 60, 40, &sample_log());
        let b = replay(7, 60, 40, &sample_log());
        assert_eq!(a, b);
        assert_ne!(a, replay(8, 60, 40, &sample_log()));
    }

    #[test]
    fn outcome_hash_crosses_as_decimal_string() {
        // rmp-serde shrinks small integers, so a bare u64 could arrive as a JS number.
        let o = Outcome {
            events: Vec::new(),
            patch: Patch::default(),
            hash: 5,
        };
        assert_eq!(
            serde_json::to_string(&o).unwrap(),
            r#"{"events":[],"patch":{"ops":[]},"hash":"5"}"#
        );
        let back: Outcome =
            serde_json::from_str(r#"{"events":[],"patch":{"ops":[]},"hash":"5"}"#).unwrap();
        assert_eq!(back, o);
    }
}

#[cfg(all(test, feature = "ts"))]
mod ts_tests {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn outcome_hash_is_string_and_events_are_tagged() {
        let cfg = ts_rs::Config::default();
        let outcome = <Outcome as TS>::decl(&cfg);
        assert!(outcome.contains("hash: string"), "{outcome}");
        let kind = <EventKind as TS>::decl(&cfg);
        assert!(kind.contains("\"t\""), "{kind}");
    }
}
