//! Helpers shared by the mysteries-wasm integration tests (one binary, see `tests/main.rs`). All of them
//! serve the `session` tests, so `main.rs` builds this module only with that feature.
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers stay in their own file.

use mysteries_core::Command;

pub const FIXTURE: &str = include_str!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/save-replay.json"
));

pub fn fixture() -> serde_json::Value {
    serde_json::from_str(FIXTURE).expect("the fixture parses")
}

pub fn decode(bytes: &[u8]) -> serde_json::Value {
    rmp_serde::from_slice(bytes).expect("the reply decodes")
}

pub fn bytes(cmd: &Command) -> Vec<u8> {
    rmp_serde::to_vec_named(cmd).expect("command encodes")
}
