//! Script-mod wiring (T-831c): the lifecycle of the Rhai `ScriptHost` in a real game.
//!
//! A setup carries its script mods as [`ScriptModRecord`]s — the `mod.json` text and the mod's
//! files by path — so a save is self-contained: the server and the browser have no file system, and
//! a load reinstalls the host from the save's own records. The host is wiring, not state
//! (`mysteries_core::mods`): it is not hashed and not saved itself, but what a mod writes lands in
//! `Meta::accumulators`, which is.
//!
//! A setup with no script mods never touches `GameState::mod_rules`, so such a game pays no Rhai
//! overhead at all and keeps its state hash and its save bytes exactly as before (T-831c).

use std::collections::BTreeMap;
use std::fmt;
use std::sync::Arc;

use mysteries_core::mods::ModHost;
use mysteries_core::GameState;
use mysteries_modhost::{parse_manifest, Manifest, ModFiles, Tier};
use mysteries_script::{LoadError, ScriptHost};
use serde::{Deserialize, Serialize};

/// One script mod as a setup and a save carry it: the `mod.json` text and the mod's files keyed by
/// path relative to the mod root. The records of a setup are in load order.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScriptModRecord {
    /// The `mod.json` text, parsed with `mysteries_modhost::parse_manifest`.
    pub manifest_json: String,
    /// The mod's files by path; the manifest's `scripts.files` name the ones the host loads.
    pub files: BTreeMap<String, Vec<u8>>,
}

impl ScriptModRecord {
    /// A record from a manifest's JSON text and its files.
    pub fn new(manifest_json: impl Into<String>, files: BTreeMap<String, Vec<u8>>) -> Self {
        Self {
            manifest_json: manifest_json.into(),
            files,
        }
    }

    /// The mod's ID, or `None` when its manifest does not parse.
    pub fn module_id(&self) -> Option<String> {
        parse_manifest(self.manifest_json.as_bytes())
            .ok()
            .map(|m| m.id)
    }
}

/// Why a setup's script mods could not be installed. Structured, so a bad mod refuses the game
/// cleanly instead of panicking the WASM runtime or the server actor (T-831c).
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ScriptSetupError {
    /// A record's `mod.json` does not parse.
    Manifest(String),
    /// A script mod could not be loaded: a missing or non-text file, a script that does not
    /// compile, or a bound function no script defines.
    Load(LoadError),
}

impl fmt::Display for ScriptSetupError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Manifest(message) => write!(f, "script mod manifest: {message}"),
            Self::Load(LoadError::MissingFile { module, file }) => {
                write!(f, "mod {module}: script file {file} is not in the mod")
            }
            Self::Load(LoadError::NotText { module, file }) => {
                write!(f, "mod {module}: script file {file} is not UTF-8 text")
            }
            Self::Load(LoadError::Compile { module }) => {
                write!(f, "mod {module}: its scripts do not compile")
            }
            Self::Load(LoadError::NoFunction { module, function }) => {
                write!(f, "mod {module}: no script defines {function}")
            }
        }
    }
}

impl std::error::Error for ScriptSetupError {}

/// Installs the `ScriptHost` of `records` on `state` (T-831c). An empty `records` installs nothing
/// and leaves `state.mod_rules` untouched, so a game without script mods is bit-identical.
///
/// Returns the loaded module IDs in load order. Every sandbox rule of `mysteries-script` holds: the
/// scripts run on the counted engine (per-call `MAX_OPERATIONS`, per-mod per-turn budget), with no
/// wall clock, no I/O and no randomness beyond the state's seeded streams.
pub fn install_script_host(
    state: &mut GameState,
    records: &[ScriptModRecord],
) -> Result<Vec<String>, ScriptSetupError> {
    if records.is_empty() {
        return Ok(Vec::new());
    }
    let mut manifests: Vec<Manifest> = Vec::with_capacity(records.len());
    for record in records {
        let manifest = parse_manifest(record.manifest_json.as_bytes())
            .map_err(|e| ScriptSetupError::Manifest(format!("{e:?}")))?;
        manifests.push(manifest);
    }
    let mods: Vec<(&Manifest, &ModFiles)> = manifests
        .iter()
        .zip(records)
        .filter(|(manifest, _)| manifest.tier == Tier::Script)
        .map(|(manifest, record)| (manifest, &record.files))
        .collect();
    let host = ScriptHost::load(&mods).map_err(ScriptSetupError::Load)?;
    let modules = host.modules();
    state.mod_rules_mut().install(Arc::new(host));
    Ok(modules)
}

/// The module IDs of the host installed on `state`, empty when it has none.
pub fn installed_script_modules(state: &GameState) -> Vec<String> {
    state
        .mod_rules()
        .host()
        .map(|host| host.modules())
        .unwrap_or_default()
}
