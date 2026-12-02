//! Mod manifests, the load-order resolver and the ruleset lock (architecture §6).
//!
//! No I/O: mod sources arrive as in-memory file maps. Everything here is deterministic,
//! so the same mods in any input order give the same load order and the same lock hash.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod error;
pub mod lock;
pub mod manifest;
pub mod resolve;

pub use error::ModError;
pub use lock::{content_hash, LockedMod, RulesetLock};
pub use manifest::{parse_manifest, Manifest, Tier};
pub use resolve::{resolve_order, ModFiles};
