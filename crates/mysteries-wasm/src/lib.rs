//! Browser bindings. Coarse calls only: one crossing per command, MessagePack bytes in
//! and out (architecture §1, "The TypeScript ↔ WebAssembly boundary").

#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
use mysteries_core::{Command, GameState};
use serde::Serialize;
#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
use wasm_bindgen::prelude::*;

#[cfg(feature = "session")]
use mysteries_persist::demo as demo_city;
#[cfg(feature = "ai")]
pub mod ai;
#[cfg(feature = "session")]
pub mod build_info;
#[cfg(feature = "editor")]
pub mod editor;
#[cfg(feature = "session")]
pub mod game;
#[cfg(feature = "session")]
pub mod hotseat;
#[cfg(feature = "mapgen")]
pub mod mapgen;
#[cfg(feature = "mods")]
pub mod mods;
#[cfg(feature = "session")]
pub mod panic_report;
#[cfg(any(feature = "persist", feature = "session"))]
pub mod reply;
#[cfg(feature = "persist")]
pub mod start;
#[cfg(feature = "session")]
pub mod ui_views;
#[cfg(feature = "session")]
pub mod unit_card;
#[cfg(feature = "view")]
pub mod view_core;
#[cfg(feature = "session")]
pub use game::{encode_explain, encode_view, GameHandle, SeatViewWire};
#[cfg(feature = "session")]
pub use hotseat::HotseatHandle;

#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Reply.d.ts")
)]
#[serde(tag = "t")]
pub enum Reply {
    Ok(mysteries_core::Outcome),
    Rejected { reason: mysteries_core::Reject },
    BadInput { message: String },
}

#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
fn parse_seed(seed: &str) -> Result<u64, JsError> {
    seed.parse().map_err(|_| JsError::new("seed must be a u64"))
}

#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
#[wasm_bindgen]
pub struct GameHandle {
    state: GameState,
}

#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
fn encode_reply(reply: &Reply) -> Vec<u8> {
    // Encode directly into `Vec<u8>` instead of `to_vec_named` (which wraps `&mut Vec<u8>` in
    // `FallibleWriter`, duplicating every `Serialize` impl for both `FallibleWriter` and the
    // `Vec<u8>` buffer used by `UnknownLengthCompound`). Identical MessagePack bytes.
    let mut ser = rmp_serde::Serializer::new(Vec::with_capacity(128)).with_struct_map();
    reply.serialize(&mut ser).expect("reply serialises");
    ser.into_inner()
}

#[cfg(not(any(
    feature = "session",
    feature = "view",
    feature = "mods",
    feature = "editor",
    feature = "ai"
)))]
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
        encode_reply(&reply)
    }

    /// The state hash as a decimal string (u64 does not fit a JS number).
    pub fn hash(&self) -> String {
        self.state.hash().to_string()
    }
}

#[cfg(all(
    test,
    not(any(
        feature = "session",
        feature = "view",
        feature = "mods",
        feature = "editor",
        feature = "ai"
    ))
))]
mod tests {
    use super::*;

    #[test]
    fn encode_reply_matches_to_vec_named() {
        let mut state = GameState::new(7, 8, 8);
        let outcome = state.apply(&Command::Roll { sides: 6 }).expect("roll ok");
        let cases = [
            Reply::Ok(outcome),
            Reply::Rejected {
                reason: mysteries_core::Reject::OutOfBounds,
            },
            Reply::BadInput {
                message: "bad".into(),
            },
        ];
        for reply in cases {
            assert_eq!(
                encode_reply(&reply),
                rmp_serde::to_vec_named(&reply).expect("to_vec_named"),
            );
        }
    }
}
