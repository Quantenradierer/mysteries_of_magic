//! Rhai script mods (architecture §4 "Deterministic scripts", §6 "Mod system", design; T-120).
//!
//! `ModApi` is the language-neutral surface a script sees; `bind` is its Rhai adapter. `ScriptHost`
//! loads the script-tier mods, implements `mysteries_core::mods::ModHost` and runs every call under
//! counted budgets.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

mod api;
mod bind;
mod host;
mod replay;

pub use api::{ApiError, ModApi};
pub use host::{LoadError, RuleFn, ScriptHost, DEFAULT_PER_TURN};
pub use replay::replay_script_mod;
