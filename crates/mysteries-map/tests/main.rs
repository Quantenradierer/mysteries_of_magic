//! The mysteries-map integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `common`. `wasm` builds only for wasm32,
//! the others only natively (as their own binaries did not build for wasm32).

mod common;
#[cfg(not(target_arch = "wasm32"))]
mod dijkstra;
#[cfg(not(target_arch = "wasm32"))]
mod ext;
#[cfg(not(target_arch = "wasm32"))]
mod fog;
#[cfg(not(target_arch = "wasm32"))]
mod hpa;
#[cfg(not(target_arch = "wasm32"))]
mod hpa_cache;
#[cfg(not(target_arch = "wasm32"))]
mod map;
#[cfg(not(target_arch = "wasm32"))]
mod path;
#[cfg(not(target_arch = "wasm32"))]
mod portals;
#[cfg(not(target_arch = "wasm32"))]
mod rivers;
mod wasm;
