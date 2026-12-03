//! Browser bindings. Coarse calls only: one crossing per command, MessagePack bytes in
//! and out (architecture §1, "The TypeScript ↔ WebAssembly boundary").

#[cfg(not(feature = "session"))]
use mom_core::{Command, GameState};
use serde::Serialize;
#[cfg(not(feature = "session"))]
use wasm_bindgen::prelude::*;

#[cfg(any(feature = "persist", feature = "session"))]
pub mod reply;
#[cfg(feature = "persist")]
pub mod session;
#[cfg(feature = "persist")]
pub use session::SessionHandle;
#[cfg(feature = "session")]
pub mod game;
#[cfg(feature = "session")]
pub mod panic_report;
#[cfg(feature = "session")]
pub use game::{encode_view, GameHandle, SeatViewWire};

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

#[cfg(not(feature = "session"))]
fn parse_seed(seed: &str) -> Result<u64, JsError> {
    seed.parse().map_err(|_| JsError::new("seed must be a u64"))
}

#[cfg(not(feature = "session"))]
#[wasm_bindgen]
pub struct GameHandle {
    state: GameState,
}

#[cfg(not(feature = "session"))]
#[wasm_bindgen]
impl GameHandle {
    /// The seed crosses as a string: JS numbers cannot hold every u64.
    #[wasm_bindgen(constructor)]
    pub fn new(seed: &str, width: u16, height: u16) -> Result<GameHandle, JsError> {
        Ok(Self {
            state: GameState::new(parse_seed(seed)?, width, height),
        })
    }

    /// Same as the constructor, with the end-of-turn Rhai hook given as source (T-003 fixture).
    #[wasm_bindgen(js_name = withHook)]
    pub fn with_hook(
        seed: &str,
        width: u16,
        height: u16,
        hook: &str,
    ) -> Result<GameHandle, JsError> {
        Ok(Self {
            state: GameState::with_hook(parse_seed(seed)?, width, height, hook),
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
