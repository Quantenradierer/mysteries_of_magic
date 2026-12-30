//! The mysteries-persist integration tests, built as one binary (see `Cargo.toml`). Each module is one
//! former `tests/*.rs` file; shared helpers live in `common`.

mod ai_profile;
mod ai_start;
mod autosave;
mod core_start;
mod core_world;
mod common;
mod decision_kinds;
mod determinism;
mod mod_data;
mod new_game;
mod online;
mod overland_spells;
mod wizard_trait_costs;
mod ruleset;
mod runtime;
mod save;
mod setup;
mod simultaneous;
mod site_content;
mod war_state;
