//! Map planes and layers (architecture §9).
//!
//! Storage is struct-of-arrays: one flat `Vec` per layer, covering every plane in turn.
//! Planes wrap by their own flags; nothing here assumes two planes or a classic size.
// The `ts` feature (export-only, never shipped to WASM) needs std for ts-rs's generated code.
#![cfg_attr(all(not(test), not(feature = "ts")), no_std)]

extern crate alloc;

pub mod map;
pub mod path;
pub mod plane;

pub use map::{FogLayer, Layer, LayerKey, MapError, MapState, MAX_SEATS};
pub use plane::{PlaneDef, TileRef, MAX_HEIGHT, MAX_WIDTH};
