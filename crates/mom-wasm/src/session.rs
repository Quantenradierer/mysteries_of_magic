//! Session handle for the browser core: a session host with its setup, so a game can be saved and
//! loaded in WASM (T-025b, architecture §12). Inputs cross as MessagePack like `GameHandle`; a
//! save crosses as the `.momr` bytes themselves, byte-identical to the native `mom-persist` output.

use std::collections::BTreeMap;

use mom_core::Command;
use mom_modhost::RulesetLock;
use mom_persist::{initial_state, load, open, save, GameSetup, SaveMeta};
use mom_session::{ControllerKind, HostMsg, SessionError, SessionHost};
use mom_std::ids::SeatId;
use serde::Serialize;
use wasm_bindgen::prelude::*;

/// What `submit` returns, MessagePack. Refused inputs change nothing.
#[derive(Serialize)]
#[serde(tag = "t")]
enum SessionReply {
    Ok(HostMsg),
    Rejected { error: SessionError },
    BadInput { message: String },
}

#[wasm_bindgen]
pub struct SessionHandle {
    setup: GameSetup,
    host: SessionHost,
}

fn lock() -> RulesetLock {
    RulesetLock {
        engine: env!("CARGO_PKG_VERSION").into(),
        mods: Vec::new(),
        options: BTreeMap::new(),
    }
}

#[wasm_bindgen]
impl SessionHandle {
    /// `controllers` is a MessagePack array of `[seat, kind]` pairs. The seed crosses as a string
    /// (JS numbers cannot hold every u64).
    #[wasm_bindgen(constructor)]
    pub fn new(
        seed: &str,
        width: u16,
        height: u16,
        debug: bool,
        controllers: &[u8],
    ) -> Result<SessionHandle, JsError> {
        let seed = seed
            .parse()
            .map_err(|_| JsError::new("seed must be a u64"))?;
        let setup = GameSetup {
            seed,
            width,
            height,
            debug,
        };
        let pairs: Vec<(SeatId, ControllerKind)> =
            rmp_serde::from_slice(controllers).map_err(|e| JsError::new(&e.to_string()))?;
        let kinds: BTreeMap<SeatId, ControllerKind> = pairs.into_iter().collect();
        Ok(Self {
            setup,
            host: SessionHost::sequential(initial_state(setup), kinds),
        })
    }

    /// MessagePack `Command` in, MessagePack `SessionReply` out. The seat is the caller's.
    pub fn submit(&mut self, seat: u32, cmd: &[u8]) -> Vec<u8> {
        let reply = match rmp_serde::from_slice::<Command>(cmd) {
            Ok(c) => match self.host.submit(SeatId(seat), c) {
                Ok(msg) => SessionReply::Ok(msg),
                Err(error) => SessionReply::Rejected { error },
            },
            Err(e) => SessionReply::BadInput {
                message: e.to_string(),
            },
        };
        rmp_serde::to_vec_named(&reply).expect("reply serialises")
    }

    /// The state hash as a decimal string.
    pub fn hash(&self) -> String {
        self.host.state().hash().to_string()
    }

    /// The save bytes (`.momr`), the same as the native `mom-persist::save`.
    pub fn save(&self, title: &str, saved_at: &str) -> Vec<u8> {
        save(
            &self.host,
            self.setup,
            SaveMeta {
                title: title.into(),
                saved_at: saved_at.into(),
                lock: lock(),
            },
        )
    }

    /// Loads save bytes, replaying the whole log and checking every hash.
    pub fn load(bytes: &[u8]) -> Result<SessionHandle, JsError> {
        let (_, body) = open(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        let host = load(bytes).map_err(|e| JsError::new(&format!("{e:?}")))?;
        Ok(Self {
            setup: body.setup,
            host,
        })
    }
}
