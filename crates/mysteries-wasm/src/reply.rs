//! The session boundary's reply, shared by the `session` and `persist` builds: MessagePack,
//! `t` names the variant. Refused inputs change nothing (architecture §1, §7).

#[cfg(feature = "persist")]
use mysteries_persist::mod_data::MissingMod;
#[cfg(feature = "session")]
use mysteries_rules::Explanation;
#[cfg(feature = "session")]
use mysteries_session::explain::ExplainError;
use mysteries_session::{HostMsg, SessionError};
use serde::Serialize;

#[derive(Serialize)]
#[serde(tag = "t")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "SessionReply.d.ts")
)]
pub enum SessionReply {
    Ok(HostMsg),
    Rejected { error: SessionError },
    BadInput { message: String },
}

/// The reply to an explain query (T-028a, design). Same shape as `SessionReply`.
#[cfg(feature = "session")]
#[derive(Serialize)]
#[serde(tag = "t")]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ExplainReply.d.ts")
)]
pub enum ExplainReply {
    Ok { explanation: Explanation },
    Rejected { error: ExplainError },
    BadInput { message: String },
}

/// The reply of a save load (T-832a, design): the loaded game and the structured warnings the
/// caller shows. `missing_mods` names the mods the save's lock holds that are not installed; a
/// missing mod is a warning, never a refusal — the game loads and plays on without it. The game
/// itself is a `GameHandle` the caller holds, not a serialisable value, so it does not travel in
/// the reply bytes.
#[cfg(feature = "persist")]
#[derive(Serialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "LoadReply.d.ts")
)]
pub struct LoadReply {
    /// The mods the save names that are not installed, in lock order. `mysteries-persist`
    /// carries no `ts-rs` dependency, so the shape is declared here (T-832a).
    #[cfg_attr(
        feature = "ts",
        ts(type = "Array<{ id: string; version: string; removable: boolean }>")
    )]
    pub missing_mods: Vec<MissingMod>,
}

#[cfg(feature = "persist")]
impl LoadReply {
    /// The missing-mod warnings as MessagePack `LoadReply` (named fields).
    pub fn encode(&self) -> Vec<u8> {
        rmp_serde::to_vec_named(self).expect("load reply serialises")
    }
}
