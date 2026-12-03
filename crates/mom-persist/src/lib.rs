//! Save files (architecture §12): a save is the setup, the ruleset lock, the controllers and the
//! command log. The same bytes are a save, a replay and a bug report.
//!
//! Layout: `u32` little-endian header length, the MessagePack header (`SaveHeader`, readable on
//! its own), then the DEFLATE-compressed MessagePack body (`SaveBody`). Loading rebuilds the
//! initial state from the setup and replays the log, which checks every stored hash.
//!
//! This crate is `std` (rmp-serde needs it) and holds no clock: `saved_at` comes from the host.

use std::collections::BTreeMap;

use mom_core::GameState;
use mom_modhost::RulesetLock;
use mom_session::{ControllerKind, LogEntry, ReplayError, SessionHost};
use mom_std::ids::SeatId;
use serde::{Deserialize, Serialize};

/// The container magic (`.momr` files).
pub const MAGIC: [u8; 4] = *b"MOMR";
/// The container format version. Bump it with a migration (T-055).
pub const FORMAT: u16 = 1;
/// DEFLATE level for bodies. Part of the format: changing it changes the bytes.
const LEVEL: u8 = 6;

/// What the game was built from. Replaying the log on this state must give the saved game.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct GameSetup {
    pub seed: u64,
    pub width: u16,
    pub height: u16,
    /// Built with `GameState::new_debug` (debug commands allowed).
    pub debug: bool,
}

/// The initial state a setup builds. Loading starts here.
pub fn initial_state(setup: GameSetup) -> GameState {
    if setup.debug {
        GameState::new_debug(setup.seed, setup.width, setup.height)
    } else {
        GameState::new(setup.seed, setup.width, setup.height)
    }
}

/// Read without unpacking the body (save-slot lists).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaveHeader {
    pub magic: [u8; 4],
    pub format: u16,
    /// The engine version that wrote the save.
    pub engine: String,
    pub lock: RulesetLock,
    pub turn: u32,
    /// Each seat's controller kind (the seat summary).
    pub seats: BTreeMap<SeatId, ControllerKind>,
    pub title: String,
    pub saved_at: String,
}

/// The compressed part: the setup, the initial state's hash and the whole command log. Each log
/// entry carries the hash it produced, so the log is also the hash checkpoints.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SaveBody {
    pub setup: GameSetup,
    pub initial_hash: u64,
    pub log: Vec<LogEntry>,
}

/// The header fields the host supplies when it saves.
#[derive(Clone, Debug)]
pub struct SaveMeta {
    pub title: String,
    pub saved_at: String,
    pub lock: RulesetLock,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SaveError {
    Truncated,
    BadMagic,
    UnsupportedFormat(u16),
    /// The header does not decode.
    Header(String),
    /// The body is not valid DEFLATE.
    Inflate,
    /// The body does not decode.
    Body(String),
    /// The setup does not build the state the save started from.
    SetupMismatch,
    /// The log does not replay to the stored hashes (or is not a legal game).
    Replay(ReplayError),
}

/// Saves a host's game. `setup` must be the setup the game was started from.
pub fn save(host: &SessionHost, setup: GameSetup, meta: SaveMeta) -> Vec<u8> {
    let header = SaveHeader {
        magic: MAGIC,
        format: FORMAT,
        engine: env!("CARGO_PKG_VERSION").into(),
        lock: meta.lock,
        turn: host.state().meta().turn,
        seats: host.controllers().clone(),
        title: meta.title,
        saved_at: meta.saved_at,
    };
    let body = SaveBody {
        setup,
        initial_hash: initial_state(setup).hash(),
        log: host.log().to_vec(),
    };
    seal(&header, &body)
}

/// Encodes a header and body into save bytes.
pub fn seal(header: &SaveHeader, body: &SaveBody) -> Vec<u8> {
    let head = rmp_serde::to_vec_named(header).expect("a header serialises");
    let packed = rmp_serde::to_vec_named(body).expect("a body serialises");
    let deflated = miniz_oxide::deflate::compress_to_vec(&packed, LEVEL);
    let head_len = u32::try_from(head.len()).expect("a header is under 4 GiB");
    let mut out = Vec::with_capacity(4 + head.len() + deflated.len());
    out.extend_from_slice(&head_len.to_le_bytes());
    out.extend_from_slice(&head);
    out.extend_from_slice(&deflated);
    out
}

/// Reads only the header. The body is not touched, so a damaged body still lists.
pub fn read_header(bytes: &[u8]) -> Result<SaveHeader, SaveError> {
    let (len, rest) = bytes.split_first_chunk::<4>().ok_or(SaveError::Truncated)?;
    let head_len = u32::from_le_bytes(*len) as usize;
    let head = rest.get(..head_len).ok_or(SaveError::Truncated)?;
    let header: SaveHeader =
        rmp_serde::from_slice(head).map_err(|e| SaveError::Header(e.to_string()))?;
    if header.magic != MAGIC {
        return Err(SaveError::BadMagic);
    }
    if header.format != FORMAT {
        return Err(SaveError::UnsupportedFormat(header.format));
    }
    Ok(header)
}

/// Reads the header and the body.
pub fn open(bytes: &[u8]) -> Result<(SaveHeader, SaveBody), SaveError> {
    let header = read_header(bytes)?;
    let head_len = u32::from_le_bytes(bytes[..4].try_into().expect("four bytes")) as usize;
    let packed = miniz_oxide::inflate::decompress_to_vec(&bytes[4 + head_len..])
        .map_err(|_| SaveError::Inflate)?;
    let body: SaveBody =
        rmp_serde::from_slice(&packed).map_err(|e| SaveError::Body(e.to_string()))?;
    Ok((header, body))
}

/// Loads a save: rebuilds the initial state, then replays the log, checking every stored hash.
/// The returned host continues the game (its log is the saved log).
pub fn load(bytes: &[u8]) -> Result<SessionHost, SaveError> {
    let (header, body) = open(bytes)?;
    let initial = initial_state(body.setup);
    if initial.hash() != body.initial_hash {
        return Err(SaveError::SetupMismatch);
    }
    SessionHost::replay(initial, header.seats, &body.log).map_err(SaveError::Replay)
}
