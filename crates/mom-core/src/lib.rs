//! Headless simulation core.
//!
//! The core is a pure state machine: `apply(state, command) -> (state', events, hash)`
//! (architecture §1). The state is entity tables written through a transaction that records
//! patch ops (architecture §2). The toy commands (spawn, move, roll, end turn) run on it so the
//! same log can be replayed natively and in WASM and compared hash by hash.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;
// Lets `#[derive(Tracked)]` output, which names `::mom_core`, compile inside this crate too.
extern crate self as mom_core;

use alloc::vec::Vec;
use mom_std::ids::UnitId;
use script::ScriptFault;
use serde::{Deserialize, Serialize};
use state::{MetaWriter, UnitWriter};

pub mod patch;
pub mod script;
pub mod state;
pub mod tx;

pub use patch::{Patch, PatchOp};
pub use state::{GameState, Unit};
pub use tx::Tx;

/// Toy end-of-turn hook for the spike: the counter moves by a fixed integer rule.
pub const TOY_HOOK: &str = "fn on_end_turn(counter, turn) { (counter * 3 + turn) % 1000 }";

/// The stream the toy `Roll` draws from.
const CORE_STREAM: &str = "core";

/// Every input — human, AI, network, replay, test — is a Command (architecture §3).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Command.d.ts")
)]
#[serde(tag = "t")]
pub enum Command {
    Spawn { x: u16, y: u16 },
    Move { unit: u32, dx: i8, dy: i8 },
    Roll { sides: u32 },
    EndTurn,
}

/// Outputs for presentation, logs and AI; nothing in the core reacts to them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Event.d.ts")
)]
#[serde(tag = "t")]
pub enum Event {
    Spawned { unit: u32, x: u16, y: u16 },
    Moved { unit: u32, x: u16, y: u16 },
    Rolled { sides: u32, value: u32 },
    TurnStarted { turn: u32 },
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
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Outcome.d.ts")
)]
pub struct Outcome {
    pub events: Vec<Event>,
    /// Crosses the boundary as a decimal string (see `u64_as_string`).
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub hash: u64,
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
    /// Validate, then apply. A rejected command changes nothing.
    pub fn apply(&mut self, cmd: &Command) -> Result<Outcome, Reject> {
        self.apply_patch(cmd).map(|(outcome, _)| outcome)
    }

    /// As `apply`, also returning the command's patch (architecture §2: one command, one patch).
    pub fn apply_patch(&mut self, cmd: &Command) -> Result<(Outcome, Patch), Reject> {
        let mut tx = Tx::new(self);
        let events = match run(&mut tx, cmd) {
            Ok(events) => events,
            Err(reject) => {
                tx.rollback();
                return Err(reject);
            }
        };
        let patch = tx.commit();
        let outcome = Outcome {
            events,
            hash: self.hash(),
        };
        Ok((outcome, patch))
    }
}

/// The toy rules. Reads through `tx.state()`, writes only through `tx`.
fn run(tx: &mut Tx, cmd: &Command) -> Result<Vec<Event>, Reject> {
    Ok(match *cmd {
        Command::Spawn { x, y } => {
            let map = &tx.state().map;
            if x >= map.width || y >= map.height {
                return Err(Reject::OutOfBounds);
            }
            let id = tx.create_unit(Unit { x, y });
            alloc::vec![Event::Spawned { unit: id.0, x, y }]
        }
        Command::Move { unit, dx, dy } => {
            let (ux, uy, width, height) = {
                let u = tx
                    .state()
                    .units
                    .get(&UnitId(unit))
                    .ok_or(Reject::UnknownUnit(unit))?;
                let map = &tx.state().map;
                (u.x, u.y, map.width, map.height)
            };
            // East–west wrap, no north–south wrap (classic map rule).
            let y = i32::from(uy) + i32::from(dy);
            if y < 0 || y >= i32::from(height) {
                return Err(Reject::OutOfBounds);
            }
            let x = (i32::from(ux) + i32::from(dx)).rem_euclid(i32::from(width));
            let (x, y) = (x as u16, y as u16);
            // The unit was read above, so both writes land; each records one `Set` op.
            let mut writer = UnitWriter::new(tx, UnitId(unit));
            writer.set_x(x);
            writer.set_y(y);
            alloc::vec![Event::Moved { unit, x, y }]
        }
        Command::Roll { sides } => {
            if sides == 0 {
                return Err(Reject::InvalidDie);
            }
            let value = tx.draw_die(CORE_STREAM, 0, sides);
            alloc::vec![Event::Rolled { sides, value }]
        }
        Command::EndTurn => {
            let meta = tx.state().meta();
            let (hook, counter, next_turn) = (meta.hook.clone(), meta.counter, meta.turn + 1);
            let counter = script::run_end_turn(&hook, counter, i64::from(next_turn))
                .map_err(Reject::Script)?;
            let mut meta = MetaWriter::new(tx, ());
            meta.set_counter(counter);
            meta.set_turn(next_turn);
            alloc::vec![Event::TurnStarted { turn: next_turn }]
        }
    })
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
mod tests {
    use super::*;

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
        assert_eq!(s.units.get(&UnitId(1)), Some(&Unit { x: 0, y: 0 }));
        assert_eq!(
            s.apply(&Command::Move {
                unit: 1,
                dx: 0,
                dy: -1
            }),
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
            let Ok((outcome, patch)) = s.apply_patch(cmd) else {
                // A rejected command leaves nothing to invert.
                assert_eq!(s.hash(), before, "rejected {cmd:?} changed the state");
                continue;
            };
            assert_eq!(outcome.hash, s.hash());
            patch.inverse().apply(&mut s);
            assert_eq!(s.hash(), before, "inverse of {cmd:?}");
            // Re-apply the forward patch to get back to the same state.
            patch.apply(&mut s);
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
            s.apply(&Command::EndTurn),
            Err(Reject::Script(ScriptFault::Compile))
        );
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn runaway_script_is_rejected_deterministically() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { loop { } }");
        let before = s.hash();
        let first = s.apply(&Command::EndTurn);
        assert_eq!(first, Err(Reject::Script(ScriptFault::Limit)));
        assert_eq!(s.apply(&Command::EndTurn), first);
        assert_eq!(s.meta().turn, 1);
        assert_eq!(before, s.hash());
    }

    #[test]
    fn script_returning_a_non_integer_is_a_bad_result() {
        let mut s = GameState::with_hook(1, 60, 40, "fn on_end_turn(c, t) { \"x\" }");
        assert_eq!(
            s.apply(&Command::EndTurn),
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
            hash: 5,
        };
        assert_eq!(
            serde_json::to_string(&o).unwrap(),
            r#"{"events":[],"hash":"5"}"#
        );
        let back: Outcome = serde_json::from_str(r#"{"events":[],"hash":"5"}"#).unwrap();
        assert_eq!(back, o);
    }
}

#[cfg(all(test, feature = "ts"))]
mod ts_tests {
    use super::*;
    use ts_rs::TS;

    #[test]
    fn outcome_hash_is_bigint_and_events_are_tagged() {
        let cfg = ts_rs::Config::default();
        let outcome = <Outcome as TS>::decl(&cfg);
        assert!(outcome.contains("hash: string"), "{outcome}");
        let event = <Event as TS>::decl(&cfg);
        assert!(event.contains("\"t\""), "{event}");
    }
}
