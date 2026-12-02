//! Map planes and layers (architecture §9).
//!
//! Storage is struct-of-arrays: one flat `Vec` per layer, covering every plane in turn.
//! Planes wrap by their own flags; nothing here assumes two planes or a classic size.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod map;
pub mod plane;

pub use map::{LayerKey, MapError, MapState};
pub use plane::{PlaneDef, TileRef, MAX_HEIGHT, MAX_WIDTH};
