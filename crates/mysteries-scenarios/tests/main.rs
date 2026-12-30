//! The mysteries-scenarios integration tests, built as one binary (see `Cargo.toml`). Each module is
//! one former `tests/*.rs` file; shared helpers live in `common`. The native modules are left
//! out of the wasm32 build, which runs only `wasm` (the gate under WASM).

#[cfg(not(target_arch = "wasm32"))]
mod ai_build;
#[cfg(not(target_arch = "wasm32"))]
mod builder;
#[cfg(not(target_arch = "wasm32"))]
mod cities;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_battle_sites;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_combat;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_dip_ai_evt;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_economy_cities;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_magic_combat;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_setup_world_turn;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_units_heroes_items;
#[cfg(not(target_arch = "wasm32"))]
mod core_at_win_sys;
#[cfg(not(target_arch = "wasm32"))]
mod core_combat_spells;
#[cfg(not(target_arch = "wasm32"))]
mod core_content;
#[cfg(not(target_arch = "wasm32"))]
mod core_experience;
#[cfg(not(target_arch = "wasm32"))]
mod core_f_common;
#[cfg(not(target_arch = "wasm32"))]
mod core_resistance;
mod core_t825;
#[cfg(not(target_arch = "wasm32"))]
mod common;
#[cfg(not(target_arch = "wasm32"))]
mod evil_omens;
#[cfg(not(target_arch = "wasm32"))]
mod founding;
#[cfg(not(target_arch = "wasm32"))]
mod gate;
#[cfg(not(target_arch = "wasm32"))]
mod race_cannot_build;
#[cfg(not(target_arch = "wasm32"))]
mod seeded;
#[cfg(not(target_arch = "wasm32"))]
mod spell_casting;
#[cfg(not(target_arch = "wasm32"))]
mod standard_races;
#[cfg(not(target_arch = "wasm32"))]
mod stats;
#[cfg(not(target_arch = "wasm32"))]
mod suite;
#[cfg(not(target_arch = "wasm32"))]
mod terrain_codes;
#[cfg(not(target_arch = "wasm32"))]
mod trade;
#[cfg(not(target_arch = "wasm32"))]
mod unit_capacity;
#[cfg(not(target_arch = "wasm32"))]
mod upkeep;
mod wasm;
