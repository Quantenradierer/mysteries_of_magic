//! Headless simulation core.
//!
//! The core is a pure state machine: `apply(state, command) -> (state', events, hash)`
//! (architecture §1). This is the toolchain-spike version: a toy world that exercises
//! commands, validation, seeded randomness, map wrap and the canonical state hash, so the
//! same log can be replayed natively and in WASM and compared hash by hash.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

use alloc::collections::BTreeMap;
use alloc::vec::Vec;
use mom_std::rng::Rng;
use serde::{Deserialize, Serialize};

pub type UnitId = u32;

/// Every input — human, AI, network, replay, test — is a Command (architecture §3).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
pub enum Command {
    Spawn { x: u16, y: u16 },
    Move { unit: UnitId, dx: i8, dy: i8 },
    Roll { sides: u32 },
    EndTurn,
}

/// Outputs for presentation, logs and AI; nothing in the core reacts to them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
pub enum Event {
    Spawned { unit: UnitId, x: u16, y: u16 },
    Moved { unit: UnitId, x: u16, y: u16 },
    Rolled { sides: u32, value: u32 },
    TurnStarted { turn: u32 },
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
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
pub struct Outcome {
    pub events: Vec<Event>,
    pub hash: u64,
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
}
