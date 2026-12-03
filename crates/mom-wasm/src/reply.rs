//! The session boundary's reply, shared by the `session` and `persist` builds: MessagePack,
//! `t` names the variant. Refused inputs change nothing (architecture §1, §7).

use mom_session::{HostMsg, SessionError};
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
