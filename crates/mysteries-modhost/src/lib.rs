//! Mod manifests, the load-order resolver and the ruleset lock (architecture §6).
//!
//! No I/O: mod sources arrive as in-memory file maps. Everything here is deterministic,
//! so the same mods in any input order give the same load order and the same lock hash.
#![cfg_attr(not(test), no_std)]

extern crate alloc;

pub mod checks;
pub mod conflicts;
pub mod content;
pub mod error;
pub mod glob;
pub mod lock;
pub mod manifest;
pub mod migrate;
pub mod patch;
pub mod patch_files;
pub mod pipeline;
pub mod records;
pub mod resolve;

pub use checks::{check, context_schema, freeze, Frozen, BUILDING_CONTEXT};
pub use conflicts::Conflict;
pub use content::{
    schema_files, AiCityPercents, AiStart, Banner, Difficulty, EventKind, EventVictim, Guardians,
    LairType, PlaneSites, PrefabItem, Record, Site, SiteRole, SiteSpacing, SiteType, StartingCity,
    TreasureKind, TurnPhase, UnitClass,
};
pub use error::ModError;
pub use glob::glob_match;
pub use lock::{content_hash, LockedMod, RulesetLock};
pub use manifest::{parse_manifest, Budget, Manifest, Scripts, Tier};
pub use patch_files::apply_patches;
pub use pipeline::{load_mods, ContentFile, LoadedMod, ModSource, PatchFile};
pub use records::{
    build_content, build_content_from_rows, turn_pipeline_phases, Content, Entry, TurnPipelineInput,
};
pub use resolve::{resolve_order, ModFiles};
