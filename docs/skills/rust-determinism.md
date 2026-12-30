# Skill: Rust Determinism & Simulation Crate Rules

1. **Simulation crates are `#![no_std]` + `extern crate alloc;`**:
   - Crates: `mysteries-std`, `mysteries-map`, `mysteries-combat`, `mysteries-core`, `mysteries-rules`, `mysteries-rules-core`, `mysteries-ai`.
   - Use `alloc::collections::{BTreeMap, BTreeSet}`, `alloc::string::{String, ToString}`, `alloc::vec::Vec`, `core::...`. Never import `std::` outside `#[cfg(test)]`.
   - `mysteries-persist`, `mysteries-scenarios`, `mysteries-server`, `mysteries-modhost`, `mysteries-wasm` are `std` crates.
2. **Bit-identical determinism (native & WASM)**:
   - **NO `HashMap` or `HashSet`** anywhere (randomized seed breaks determinism). Always use `BTreeMap` / `BTreeSet` (or `IndexMap`).
   - **NO `f32` or `f64`** in rule/mapgen maths. Use integer arithmetic (`i64`, `u32`, `mul_div`, `saturating_sub`, etc.).
   - **NO `usize`** in serialised `GameState` structs.
   - **Randomness** comes strictly from `mysteries_std::rng::Rng` streams stored in state (`tx.draw_die(STREAM, key, sides)` returns `1..=sides`). Never reorder existing RNG draws unnecessarily if a golden fixture depends on them.
   - **Commands & State**: All mutations happen inside `transact(&mut state, |tx| ...)` or command handlers; a rejected command (`Err(Reject::...)`) must leave state unchanged.
