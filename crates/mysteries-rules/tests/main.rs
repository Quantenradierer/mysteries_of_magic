//! The mysteries-rules integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `common`.

mod aggregate;
mod common;
mod eval;
mod explain;
mod expr;
mod groups;
mod hooks;
mod memo;
mod providers;
mod restrict;
mod stats;
