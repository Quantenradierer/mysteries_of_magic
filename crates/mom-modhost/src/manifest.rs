//! Mod manifests (`mod.json`, architecture §6 "Manifest"). JSON only for now.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use semver::{Version, VersionReq};
use serde::Deserialize;

use crate::error::ModError;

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

    let depends_on = ranges(&raw.depends_on, &fail)?;
    let conflicts = ranges(&raw.conflicts, &fail)?;
    for other in raw.load_after.iter().chain(raw.load_before.iter()) {
        check_id(other).map_err(&fail)?;
    }

    Ok(Manifest {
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
