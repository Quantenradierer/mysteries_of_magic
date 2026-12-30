//! The mysteries-std integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file. `wasm` builds only for wasm32 (see the crate CLAUDE.md).

mod serial;
mod wasm;
