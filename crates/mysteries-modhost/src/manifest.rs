//! Mod manifests (`mod.json`, architecture §6 "Manifest"). JSON only for now.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use semver::{Version, VersionReq};
use serde::Deserialize;

use crate::error::ModError;
use crate::migrate::{is_supported, CURRENT_SCHEMA_VERSION, OLDEST_SCHEMA_VERSION};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Tier {
    /// Declarative data only.
    Data,
    /// Data plus sandboxed Rhai scripts.
    Script,
}

/// A parsed, validated manifest.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Manifest {
    pub id: String,
    pub version: Version,
    pub tier: Tier,
    /// Engine versions this mod works with.
    pub engine: VersionReq,
    pub schema_version: u32,
    pub depends_on: BTreeMap<String, VersionReq>,
    pub conflicts: BTreeMap<String, VersionReq>,
    /// Soft ordering: applies only if the named mod is present.
    pub load_after: Vec<String>,
    /// Soft ordering: applies only if the named mod is present.
    pub load_before: Vec<String>,
    /// Only mods that affect the simulation enter the ruleset lock. Defaults to true, so a
    /// manifest that forgets the field stays locked.
    pub affects_sim: bool,
    /// File globs for content and patches. Matching is the pipeline's job, not the parser's.
    pub content: Vec<String>,
    pub patches: Vec<String>,
    /// The version of the mod's own save data (`save.dataVersion`, T-121a). Defaults to 1.
    pub save_data_version: u32,
    /// Whether a save may load without this mod once its removal migration has run
    /// (`save.removable`, T-121a). Defaults to false.
    pub removable: bool,
    /// The tier-2 `scripts` section (T-120). Present exactly when the tier is `script`.
    pub scripts: Option<Scripts>,
}

/// The `scripts` section of a tier-2 manifest (architecture §6 "Manifest", T-120 to T-120b).
///
/// Maps are keyed by the hook, rule, command or AI hook ID and give the script function name.
/// All maps are ordered, so every machine walks them the same way.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Scripts {
    /// `.rhai` files, relative to the mod root, loaded in this order into one program.
    pub files: Vec<String>,
    /// Hook ID (`turn.end`) to function: runs when the host raises the hook.
    #[serde(default)]
    pub hooks: BTreeMap<String, String>,
    /// Rule function ID (`core:combat.rangePenalty`) to a function that receives the wrapped
    /// result first and the rule's arguments as an array second (T-120a).
    #[serde(default)]
    pub around: BTreeMap<String, String>,
    /// Rule function ID to a function that takes the rule's arguments as an array and replaces it.
    #[serde(default)]
    pub replace: BTreeMap<String, String>,
    /// Command name (`Command::Mod`) to function taking the argument array (T-120a1).
    #[serde(default)]
    pub commands: BTreeMap<String, String>,
    /// AI scoring hook ID to function taking the argument array and returning a score (T-120a1).
    #[serde(default)]
    pub ai: BTreeMap<String, String>,
    /// The fields the mod declares; `ModApi::set` writes only these. Saved with the game.
    #[serde(default)]
    pub fields: Vec<String>,
    /// Operation budgets (T-120b). Absent members take the engine defaults, which are also the
    /// ceiling: a mod may ask for less, never more.
    #[serde(default)]
    pub budget: Budget,
}

/// Counted operation budgets of one script mod (T-120b).
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Budget {
    /// Operations one call may use.
    pub per_call: Option<u32>,
    /// Operations all calls of one turn may use together.
    pub per_turn: Option<u32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Raw {
    id: String,
    version: String,
    tier: String,
    engine: String,
    schema_version: u32,
    #[serde(default)]
    depends_on: BTreeMap<String, String>,
    #[serde(default)]
    conflicts: BTreeMap<String, String>,
    #[serde(default)]
    load_after: Vec<String>,
    #[serde(default)]
    load_before: Vec<String>,
    #[serde(default = "default_affects_sim")]
    affects_sim: bool,
    #[serde(default)]
    content: Vec<String>,
    #[serde(default)]
    patches: Vec<String>,
    #[serde(default)]
    save: RawSave,
    #[serde(default)]
    scripts: Option<Scripts>,
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct RawSave {
    data_version: Option<u32>,
    #[serde(default)]
    removable: bool,
}

fn default_affects_sim() -> bool {
    true
}

/// Parse and validate one `mod.json`. Unknown members are ignored here; schema checks come later.
pub fn parse_manifest(bytes: &[u8]) -> Result<Manifest, ModError> {
    let raw: Raw = serde_json::from_slice(bytes).map_err(|e| manifest_error("", e.to_string()))?;
    let id = raw.id.clone();
    let fail = |message: String| manifest_error(&id, message);

    check_id(&raw.id).map_err(&fail)?;
    let version =
        Version::parse(&raw.version).map_err(|e| fail(format!("version {}: {e}", raw.version)))?;
    let tier = match raw.tier.as_str() {
        "data" => Tier::Data,
        "script" => Tier::Script,
        other => return Err(fail(format!("unknown tier {other:?}"))),
    };
    let engine =
        VersionReq::parse(&raw.engine).map_err(|e| fail(format!("engine {}: {e}", raw.engine)))?;
    if !is_supported(raw.schema_version) {
        return Err(fail(format!(
            "schemaVersion {} is not supported; this engine reads {} to {}",
            raw.schema_version, OLDEST_SCHEMA_VERSION, CURRENT_SCHEMA_VERSION
        )));
    }

    let depends_on = ranges(&raw.depends_on, &fail)?;
    let conflicts = ranges(&raw.conflicts, &fail)?;
    for other in raw.load_after.iter().chain(raw.load_before.iter()) {
        check_id(other).map_err(&fail)?;
    }

    let save_data_version = raw.save.data_version.unwrap_or(1);
    if save_data_version == 0 {
        return Err(fail("save.dataVersion must be at least 1".into()));
    }

    check_scripts(tier, raw.scripts.as_ref()).map_err(&fail)?;

    Ok(Manifest {
        scripts: raw.scripts,
        save_data_version,
        removable: raw.save.removable,
        id,
        version,
        tier,
        engine,
        schema_version: raw.schema_version,
        depends_on,
        conflicts,
        load_after: raw.load_after,
        load_before: raw.load_before,
        affects_sim: raw.affects_sim,
        content: raw.content,
        patches: raw.patches,
    })
}

fn ranges(
    raw: &BTreeMap<String, String>,
    fail: &impl Fn(String) -> ModError,
) -> Result<BTreeMap<String, VersionReq>, ModError> {
    let mut out = BTreeMap::new();
    for (id, req) in raw {
        check_id(id).map_err(fail)?;
        let parsed =
            VersionReq::parse(req).map_err(|e| fail(format!("range {req} for {id}: {e}")))?;
        out.insert(id.clone(), parsed);
    }
    Ok(out)
}

/// Mod IDs are lowercase ASCII letters, digits, `-` and `_`, never empty.
fn check_id(id: &str) -> Result<(), String> {
    let ok = !id.is_empty()
        && id
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_');
    if ok {
        Ok(())
    } else {
        Err(format!(
            "mod ID {id:?} must be lowercase letters, digits, '-' or '_'"
        ))
    }
}

fn manifest_error(mod_id: &str, message: String) -> ModError {
    ModError::Manifest {
        source: String::new(),
        mod_id: mod_id.to_string(),
        message,
    }
}

/// A script mod needs a `scripts` section with at least one file; a data mod has none.
fn check_scripts(tier: Tier, scripts: Option<&Scripts>) -> Result<(), String> {
    let Some(scripts) = scripts else {
        return match tier {
            Tier::Script => Err("tier \"script\" needs a scripts section".into()),
            Tier::Data => Ok(()),
        };
    };
    if tier == Tier::Data {
        return Err("a scripts section needs tier \"script\"".into());
    }
    if scripts.files.is_empty() {
        return Err("scripts.files must list at least one file".into());
    }
    let functions = scripts
        .hooks
        .iter()
        .chain(&scripts.around)
        .chain(&scripts.replace)
        .chain(&scripts.commands)
        .chain(&scripts.ai);
    for (key, function) in functions {
        if key.is_empty() || !is_identifier(function) {
            return Err(format!(
                "scripts: {key:?} names {function:?}, not a function name"
            ));
        }
    }
    for field in &scripts.fields {
        if !is_identifier(field) {
            return Err(format!("scripts.fields: {field:?} is not a field name"));
        }
    }
    for rule in scripts.around.keys() {
        if scripts.replace.contains_key(rule) {
            return Err(format!("scripts: {rule:?} is both around and replace"));
        }
    }
    if scripts.budget.per_call == Some(0) || scripts.budget.per_turn == Some(0) {
        return Err("scripts.budget values must be at least 1".into());
    }
    Ok(())
}

fn is_identifier(name: &str) -> bool {
    let mut bytes = name.bytes();
    matches!(bytes.next(), Some(b) if b.is_ascii_alphabetic() || b == b'_')
        && bytes.all(|b| b.is_ascii_alphanumeric() || b == b'_')
}
