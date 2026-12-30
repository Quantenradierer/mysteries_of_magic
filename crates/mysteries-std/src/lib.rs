//! Deterministic foundations shared by every simulation crate.
//!
//! No I/O, no clock, no OS randomness, no floats (architecture §4).
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod fixed;
pub mod hash;
pub mod ids;
pub mod rng;
pub mod table;
pub mod value;
