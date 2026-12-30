//! The mysteries-server integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `support`.

mod ai_pool;
mod battle;
mod bug_reports;
mod bundles;
mod core;
mod empire;
mod lobby;
mod online;
mod reconnect;
mod restart;
mod simultaneous;
mod support;
mod takeover;
mod view_core;
mod ws;
