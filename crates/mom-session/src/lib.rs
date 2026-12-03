//! Session host: every input of a game is ordered into a log (architecture §3, §7).
//!
//! The host assigns `seq`, takes the seat from the transport (never from the payload), lets the
//! turn scheduler admit or refuse it, then calls the core. Accepted inputs are appended to the
//! log with the state hash they produced, so the log alone rebuilds the game.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

use alloc::vec::Vec;

use mom_core::{Command, Event, Patch, Reject};
use mom_std::ids::SeatId;
use serde::{Deserialize, Serialize};

pub mod filter;
pub mod host;
pub mod pipeline;
pub mod scheduler;
pub mod view;

pub use host::{ReplayError, SessionHost};
pub use scheduler::{Boundary, SequentialScheduler, TurnScheduler};

/// The scheduler id that the sequential host reports (architecture §7).
pub const SEQUENTIAL_ID: &str = "classic.sequential";

/// What drives a seat in the session host. Scheduling only: rules read the wizard's
/// `rule_profile`, never this (architecture §2). Changing it (AI takeover) changes no command.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ControllerKind.d.ts")
)]
pub enum ControllerKind {
    /// A human at this host (hotseat or single-player).
    Local,
    /// A human on another client.
    Remote,
    /// Acts in the AI window of the turn pipeline (T-023a), never through the scheduler.
    Ai,
    /// Never acts; its turn is over from the start, so it never blocks.
    Passive,
    /// No one sits here.
    Empty,
}

/// One logged input. `TurnReady` is a host input, not a core command: it changes the scheduler,
/// not the state.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "t")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Input.d.ts")
)]
pub enum Input {
    Command {
        cmd: Command,
    },
    /// The seat has finished its actions for this turn.
    TurnReady,
    /// The host gave up on the seat: its open decisions were answered with their defaults (each
    /// logged as a `Command` before this entry), and the seat is ready. Host-only (T-022a).
    Timeout,
    /// An AI seat has finished its actions in the window phase it waits in (T-023a). Its commands
    /// are logged as `Command` entries before it. Changes no state; the entry's hash is the state's.
    WindowDone,
    /// The end of turn began (host-only, ADR-0510). Logged once per end of turn, before its first
    /// phase, so replay sees every turn change even when the pipeline has no phases. Changes no
    /// state; the entry's hash is the state's.
    TurnEnd,
}

/// One accepted input, as stored in the log.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "LogEntry.d.ts")
)]
pub struct LogEntry {
    /// Decimal string (ADR-0006).
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    /// The authenticated seat that sent the input. Crosses as a plain number.
    #[cfg_attr(feature = "ts", ts(type = "number"))]
    pub seat: SeatId,
    pub input: Input,
    /// The state hash after the input, as a decimal string.
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

/// The batch for one accepted input: its events, its patch and the hash after it. This is the
/// unfiltered batch. `view` holds the per-seat projection (T-024); the filtered batch is T-024a,
/// and the transport that sends it is T-039.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "HostMsg.d.ts")
)]
pub struct HostMsg {
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub seq: u64,
    pub events: Vec<Event>,
    pub patch: Patch,
    #[cfg_attr(feature = "ts", ts(type = "string"))]
    #[serde(with = "u64_as_string")]
    pub hash: u64,
}

/// Why the host refused an input. Refused inputs change nothing and are not logged.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SessionError.d.ts")
)]
pub enum SessionError {
    UnknownSeat(u32),
    SeatEmpty(u32),
    /// The seat is not the one the scheduler is waiting for.
    NotYourTurn,
    /// The seat has no wizard yet, so it cannot play.
    NoWizard(u32),
    /// The core refused the command.
    Core(Reject),
    /// A `Timeout` entry was replayed while the seat still had a decision open (its ID).
    OpenDecisions(u32),
    /// A client sent a `SysPhase`; the host issues those itself at the end of a turn (T-023).
    SystemOnly,
    /// The end of turn cannot run: a seat has not ended its turn yet.
    TurnOpen,
    /// A phase is not the next one of the pipeline (or there is none), or the end of turn is
    /// already logged (`TurnEnd`).
    NotNextPhase,
    /// The end of turn needs a seat to record its phases under, and no seat has a controller.
    NoSeats,
    /// The seat is not waiting in an open window: no window is open, or the seat is not an AI
    /// seat there, or it has already finished (T-023a).
    NotInWindow,
}

/// The scheduler's decision on one command.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Admit {
    Apply,
    Reject(SessionError),
}

/// u64 fields cross as decimal strings (ADR-0006), as in mom-core.
pub mod u64_as_string {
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
