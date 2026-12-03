//! Session-host handle for the browser core Worker (T-028, ADR-0530). Same inputs as
//! `SessionHandle` without save and load. Built on its own (`pnpm wasm:session`), never into the
//! shipped core (ADR-0480 pattern).

use std::collections::BTreeMap;

use mom_core::state::TableKey;
use mom_core::{Command, GameState};
use mom_session::view::{project, SeatView, ViewScope};
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::SeatId;
use serde::Serialize;
use wasm_bindgen::prelude::*;

use crate::reply::SessionReply;

/// A seat's view as MessagePack: entity rows as (table, key bytes, row bytes), terrain as
/// (tile index, terrain value). Only what the seat may see (ADR-0320).
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SeatView.d.ts")
)]
pub struct SeatViewWire {
    pub entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    pub terrain: Vec<(u32, u32)>,
}

/// The MessagePack bytes of a seat's view.
pub fn encode_view(view: &SeatView) -> Vec<u8> {
    let wire = SeatViewWire {
        entities: view
            .entities
            .iter()
            .map(|((table, key), row)| (*table, key.clone(), row.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
    };
    rmp_serde::to_vec_named(&wire).expect("view serialises")
}

#[wasm_bindgen]
pub struct GameHandle {
    host: SessionHost,
}

#[wasm_bindgen]
impl GameHandle {
    /// `controllers` is a MessagePack array of `[seat, kind]` pairs. The seed crosses as a string
    /// (JS numbers cannot hold every u64).
    #[wasm_bindgen(constructor)]
    pub fn new(
        seed: &str,
        width: u16,
        height: u16,
        debug: bool,
        controllers: &[u8],
    ) -> Result<GameHandle, JsError> {
        let seed = seed
            .parse()
            .map_err(|_| JsError::new("seed must be a u64"))?;
        let pairs: Vec<(SeatId, ControllerKind)> =
            rmp_serde::from_slice(controllers).map_err(|e| JsError::new(&e.to_string()))?;
        let kinds: BTreeMap<SeatId, ControllerKind> = pairs.into_iter().collect();
        let state = if debug {
            GameState::new_debug(seed, width, height)
        } else {
            GameState::new(seed, width, height)
        };
        Ok(Self {
            host: SessionHost::sequential(state, kinds),
        })
    }

    /// MessagePack `Command` in, MessagePack `SessionReply` out. The seat is the caller's.
    pub fn submit(&mut self, seat: u32, cmd: &[u8]) -> Vec<u8> {
        crate::panic_report::record(cmd, self.hash());
        #[cfg(test)]
        crate::panic_report::panic_if_armed();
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

    /// The seat's view as MessagePack (`SeatViewWire`), one crossing per request.
    pub fn seat_view(&self, seat: u32) -> Vec<u8> {
        encode_view(&project(self.host.state(), ViewScope::Seat(SeatId(seat))))
    }

    /// The state hash as a decimal string.
    pub fn hash(&self) -> String {
        self.host.state().hash().to_string()
    }
}

/// The browser build reports every panic to the console (T-028b). Only the wasm build installs it.
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen(start)]
fn start() {
    #[wasm_bindgen]
    extern "C" {
        #[wasm_bindgen(js_namespace = console, js_name = error)]
        fn console_error(text: &str);
    }
    crate::panic_report::install(console_error);
}
