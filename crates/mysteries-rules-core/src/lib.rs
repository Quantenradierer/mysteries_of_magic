//! Base ruleset: rule functions and map generators (architecture §5, §9, §15).
//!
//! Numbers live in content (`data/`); this crate holds only the algorithms that do not decompose
//! into data. Depends on `mysteries-core` for `Tx`, so it sits above the core and is never linked into
//! the shipped browser build (T-029, design).
#![cfg_attr(all(not(test)), no_std)]

extern crate alloc;

pub mod abilities;
pub mod ai_build;
pub mod ai_combat;
pub mod ai_difficulty;
pub mod ai_magic;
pub mod ai_military;
pub mod ai_profile;
pub mod ai_start;
pub mod base_mapgen;
pub mod battle_damage;
pub mod battle_enchant;
pub mod calendar;
pub mod capacity;
pub mod casting;
pub mod catchment;
pub mod city;
pub mod city_enchant;
pub mod city_view;
pub mod core_mapgen;
pub mod combat;
pub mod combat_effects;
pub mod combat_spell;
pub mod combat_spells;
pub mod defense;
pub mod diplomacy;
pub mod dispel;
pub mod economy;
pub mod enchant_effects;
pub mod enchant_turn;
pub mod encounter;
pub mod encounter_sites;
pub mod event_effects;
pub mod event_pick;
pub mod events;
pub mod experience;
pub mod healing;
pub mod heroes;
pub mod history;
pub mod hostility;
pub mod information;
pub mod items;
pub mod loot;
pub mod magic;
pub mod mapgen;
pub mod neutral;
pub mod nodes;
pub mod offers;
pub mod outpost;
pub mod overland;
pub mod overland_effects;
pub mod overland_spells;
pub mod phase;
pub mod raze;
pub mod rebels;
pub mod research;
pub mod score;
pub mod setup;
pub mod setup_options;
pub mod site_mapgen;
pub mod spells;
pub mod strategic;
pub mod summoning;
pub mod trade;
pub mod turn_skip;
pub mod unit_numbers;
pub mod upkeep;
pub mod volcano;
pub mod weapons;
pub mod wizard;
pub mod world_mapgen;

pub use mapgen::{map_hash, GenError, MapGenerator, SliceGenerator, SliceParams};

pub use diplomacy::{
    break_rules_from_values, install_diplomacy_phase, peace_rules_from_values,
    treaty_rules_from_values, AiTreatyRules, DiplomacyConstants, NearRules, WarCheck, DIPLOMACY,
};
pub use experience::{install_xp_phase, XpConstants, XpContent, XP_PHASE};
pub use healing::{install_heal_phase, HealConstants, HealContent, HEAL_PHASE};
pub use neutral::{install_neutral_phase, NeutralConstants, NeutralContent};
pub use offers::{install_offers_phase, OfferConstants, OfferContent, OFFERS};
pub use phase::{
    install, install_city_phases, register, BuildingBonus, CityContent, NeutralGrowth,
};
pub use score::install_score;
pub use setup::{new_game, new_game_logged, CapitalSpec, NewGame, SetupError};
pub use upkeep::{install_upkeep_phases, BuildingUpkeep, UnitUpkeep, UpkeepContent};
