//! Headless simulation core.
//!
//! The core is a pure state machine: `apply(state, command) -> (state', events, hash)`
//! (architecture §1). This is the toolchain-spike version: a toy world that exercises
//! commands, validation, seeded randomness, map wrap and the canonical state hash, so the
//! same log can be replayed natively and in WASM and compared hash by hash.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

use alloc::collections::BTreeMap;
use alloc::vec::Vec;
use mom_std::rng::Rng;
use serde::{Deserialize, Serialize};

pub type UnitId = u32;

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
    Move { unit: UnitId, dx: i8, dy: i8 },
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
    Spawned { unit: UnitId, x: u16, y: u16 },
    Moved { unit: UnitId, x: u16, y: u16 },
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
    UnknownUnit(UnitId),
    OutOfBounds,
    InvalidDie,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Unit {
    pub x: u16,
    pub y: u16,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameState {
    pub width: u16,
    pub height: u16,
    pub turn: u32,
    /// Runtime IDs come from one counter and are never reused (architecture §2).
    pub next_id: UnitId,
    pub rng: Rng,
    /// Ordered table: iteration is always ascending by ID.
    pub units: BTreeMap<UnitId, Unit>,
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
    pub fn new(seed: u64, width: u16, height: u16) -> Self {
        Self {
            width,
            height,
            turn: 1,
            next_id: 1,
            rng: Rng::from_seed(mom_std::hash::stream_seed(seed, "core", 0)),
            units: BTreeMap::new(),
        }
    }

    /// Validate, then apply. A rejected command changes nothing.
    pub fn apply(&mut self, cmd: &Command) -> Result<Outcome, Reject> {
        let events = match *cmd {
            Command::Spawn { x, y } => {
                if x >= self.width || y >= self.height {
                    return Err(Reject::OutOfBounds);
                }
                let id = self.next_id;
                self.next_id += 1;
                self.units.insert(id, Unit { x, y });
                alloc::vec![Event::Spawned { unit: id, x, y }]
            }
            Command::Move { unit, dx, dy } => {
                let u = self.units.get(&unit).ok_or(Reject::UnknownUnit(unit))?;
                // East–west wrap, no north–south wrap (classic map rule).
                let y = i32::from(u.y) + i32::from(dy);
                if y < 0 || y >= i32::from(self.height) {
                    return Err(Reject::OutOfBounds);
                }
                let w = i32::from(self.width);
                let x = (i32::from(u.x) + i32::from(dx)).rem_euclid(w);
                let (x, y) = (x as u16, y as u16);
                self.units.insert(unit, Unit { x, y });
                alloc::vec![Event::Moved { unit, x, y }]
            }
            Command::Roll { sides } => {
                if sides == 0 {
                    return Err(Reject::InvalidDie);
                }
                let value = self.rng.die(sides);
                alloc::vec![Event::Rolled { sides, value }]
            }
            Command::EndTurn => {
                self.turn += 1;
                alloc::vec![Event::TurnStarted { turn: self.turn }]
            }
        };
        Ok(Outcome {
            events,
            hash: self.hash(),
        })
    }

    /// Canonical bytes: postcard, ordered maps, fixed-width integers only.
    pub fn canonical_bytes(&self) -> Vec<u8> {
        postcard::to_allocvec(self).expect("state serialises")
    }

    pub fn hash(&self) -> u64 {
        mom_std::hash::state_hash(&self.canonical_bytes())
    }
}

/// Replay a command log from a fresh state; returns the hash after every command.
pub fn replay(seed: u64, width: u16, height: u16, log: &[Command]) -> Vec<u64> {
    let mut s = GameState::new(seed, width, height);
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
        assert_eq!(s.units[&1], Unit { x: 0, y: 0 });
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
