//! Browser bindings. Coarse calls only: one crossing per command, MessagePack bytes in
//! and out (architecture §1, "The TypeScript ↔ WebAssembly boundary").

use mom_core::{Command, GameState};
use serde::Serialize;
use wasm_bindgen::prelude::*;

#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Reply.d.ts")
)]
#[serde(tag = "t")]
pub enum Reply {
    Ok(mom_core::Outcome),
    Rejected { reason: mom_core::Reject },
    BadInput { message: String },
}

#[wasm_bindgen]
pub struct GameHandle {
    state: GameState,
}

#[wasm_bindgen]
impl GameHandle {
    /// The seed crosses as a string: JS numbers cannot hold every u64.
    #[wasm_bindgen(constructor)]
    pub fn new(seed: &str, width: u16, height: u16) -> Result<GameHandle, JsError> {
        let seed: u64 = seed
            .parse()
            .map_err(|_| JsError::new("seed must be a u64"))?;
        Ok(Self {
            state: GameState::new(seed, width, height),
        })
    }

    /// MessagePack `Command` in, MessagePack `Reply` out.
    pub fn submit(&mut self, cmd: &[u8]) -> Vec<u8> {
        let reply = match rmp_serde::from_slice::<Command>(cmd) {
            Ok(c) => match self.state.apply(&c) {
                Ok(o) => Reply::Ok(o),
                Err(reason) => Reply::Rejected { reason },
            },
            Err(e) => Reply::BadInput {
                message: e.to_string(),
            },
        };
        rmp_serde::to_vec_named(&reply).expect("reply serialises")
    }

    /// The state hash as a decimal string (u64 does not fit a JS number).
    pub fn hash(&self) -> String {
        self.state.hash().to_string()
    }
}
