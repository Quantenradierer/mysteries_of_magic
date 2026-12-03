//! T-022b acceptance: the session boundary types are generated for TypeScript, with u64 fields
//! (`seq`, `hash`) crossing as strings (ADR-0006). Runs only with the `ts` feature.
#![cfg(feature = "ts")]

use mom_session::{ControllerKind, HostMsg, Input, LogEntry, SessionError};
use ts_rs::{Config, TS};

fn decl<T: TS>() -> String {
    T::decl(&Config::default())
}

#[test]
fn log_entry_seq_and_hash_are_strings() {
    let decl = decl::<LogEntry>();
    assert!(decl.contains("seq: string"), "{decl}");
    assert!(decl.contains("hash: string"), "{decl}");
    assert!(decl.contains("seat: number"), "{decl}");
}

#[test]
fn host_msg_seq_and_hash_are_strings() {
    let decl = decl::<HostMsg>();
    assert!(decl.contains("seq: string"), "{decl}");
    assert!(decl.contains("hash: string"), "{decl}");
}

#[test]
fn input_includes_host_only_variants() {
    let decl = decl::<Input>();
    assert!(decl.contains("TurnReady"), "{decl}");
    assert!(decl.contains("Timeout"), "{decl}");
}

#[test]
fn boundary_enums_are_exported() {
    assert!(decl::<ControllerKind>().contains("\"passive\""));
    assert!(decl::<SessionError>().contains("not_your_turn"));
}
