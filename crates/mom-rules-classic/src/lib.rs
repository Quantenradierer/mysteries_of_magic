//! Base ruleset: rule functions and map generators (architecture §5, §9, §15).
//!
//! Numbers live in content (`data/`); this crate holds only the algorithms that do not decompose
//! into data. Depends on `mom-core` for `Tx`, so it sits above the core and is never linked into
//! the shipped browser build (T-029, ADR-0550).
#![cfg_attr(all(not(test)), no_std)]

extern crate alloc;

pub mod calendar;
pub mod mapgen;

pub use mapgen::{map_hash, GenError, MapGenerator, SliceGenerator, SliceParams};
