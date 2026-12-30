//! The mysteries-wasm integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file and is built only with the feature it needs; shared helpers live in
//! `common`.

#[cfg(feature = "ai")]
mod ai;
#[cfg(all(feature = "ai", feature = "persist"))]
mod ai_core;
#[cfg(feature = "session")]
mod battle;
#[cfg(feature = "session")]
mod city;
#[cfg(feature = "session")]
mod common;
#[cfg(feature = "persist")]
mod decision_reasons;
#[cfg(feature = "editor")]
mod editor;
#[cfg(feature = "session")]
mod hotseat;
#[cfg(feature = "persist")]
mod load_with_mods;
#[cfg(feature = "session")]
mod map_pieces;
#[cfg(feature = "mods")]
mod mods;
#[cfg(feature = "persist")]
mod save_bytes;
#[cfg(feature = "persist")]
mod save_corpus;
#[cfg(feature = "mapgen")]
mod script_mod;
#[cfg(feature = "session")]
mod session_handle;
#[cfg(feature = "mapgen")]
mod slice_map;
#[cfg(feature = "persist")]
mod start_game;
#[cfg(feature = "session")]
mod ui_views;
#[cfg(feature = "session")]
mod view_patches;
#[cfg(feature = "persist")]
mod worldgen_reachability;

/// Writes `bytes` to `path` only when the existing file differs, preserving mtime on no-op runs.
#[cfg(any(feature = "session", feature = "mapgen"))]
pub(crate) fn write_if_changed(path: impl AsRef<std::path::Path>, bytes: &[u8]) {
    let path = path.as_ref();
    if std::fs::read(path).ok().as_deref() == Some(bytes) {
        return;
    }
    std::fs::write(path, bytes).expect("the fixture is written");
}
