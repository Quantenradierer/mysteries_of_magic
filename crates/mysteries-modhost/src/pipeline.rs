//! The loading pipeline: discover each mod's `mod.json`, resolve the load order, match the `content`
//! and `patches` globs, parse content as JSON and hand everything on in load order (architecture §6).
//! No I/O: the caller supplies every mod as a file map.

use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use semver::Version;

use crate::error::ModError;
use crate::glob::glob_match;
use crate::manifest::{parse_manifest, Manifest};
use crate::migrate::migrate_content;
use crate::resolve::{resolve_order, ModFiles};

/// The manifest file at the root of every mod's file map.
pub const MANIFEST_FILE: &str = "mod.json";

/// One mod as supplied by the caller. `label` names where it came from (a folder, a zip) and shows
/// up in errors. `files` is its file map, keyed by path relative to the mod root.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ModSource {
    pub label: String,
    pub files: ModFiles,
}

/// A content file, parsed as JSON. Records are split out by the schema stage (T-019), not here.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContentFile {
    pub path: String,
    pub value: serde_json::Value,
}

/// A patch file, handed over as its bytes. Patches are parsed by T-020.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PatchFile {
    pub path: String,
    pub bytes: Vec<u8>,
}

/// A mod after the pipeline: its manifest, its label and file map, and its matched files.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LoadedMod {
    pub manifest: Manifest,
    pub source: String,
    pub files: ModFiles,
    /// In path order.
    pub content: Vec<ContentFile>,
    /// In path order.
    pub patches: Vec<PatchFile>,
}

/// Load every mod in dependency order. The result, and any error, is the same for every input order:
/// sources are put in a canonical order (label, then files) before any check.
pub fn load_mods(
    mut sources: Vec<ModSource>,
    engine: &Version,
) -> Result<Vec<LoadedMod>, ModError> {
    sources.sort_by(|a, b| (&a.label, &a.files).cmp(&(&b.label, &b.files)));

    // Discovery: each source must hold a manifest at its root.
    let mut manifests = Vec::with_capacity(sources.len());
    for src in &sources {
        let manifest = match src.files.get(MANIFEST_FILE) {
            Some(bytes) => parse_manifest(bytes).map_err(|e| e.in_source(&src.label))?,
            None => {
                return Err(ModError::Manifest {
                    source: src.label.clone(),
                    mod_id: String::new(),
                    message: "mod.json is missing".to_string(),
                })
            }
        };
        manifests.push(manifest);
    }
    let order = resolve_order(&manifests, engine)?;

    let mut slots: Vec<Option<ModSource>> = sources.into_iter().map(Some).collect();
    let mut out = Vec::with_capacity(order.len());
    for idx in order {
        let Some(src) = slots[idx].take() else {
            continue;
        };
        let manifest = manifests[idx].clone();
        let mut content = Vec::new();
        let mut patches = Vec::new();
        for (path, bytes) in &src.files {
            if manifest.content.iter().any(|g| glob_match(g, path)) {
                let mut value: serde_json::Value =
                    serde_json::from_slice(bytes).map_err(|e| ModError::Content {
                        source: src.label.clone(),
                        mod_id: manifest.id.clone(),
                        file: path.clone(),
                        line: e.line(),
                        column: e.column(),
                        reason: e.to_string(),
                    })?;
                // Older mods are upgraded to the current schema before any record is parsed.
                migrate_content(&mut value, manifest.schema_version).map_err(
                    |(index, reason)| ModError::Record {
                        source: src.label.clone(),
                        mod_id: manifest.id.clone(),
                        file: path.clone(),
                        path: format!("[{index}]"),
                        reason,
                    },
                )?;
                content.push(ContentFile {
                    path: path.clone(),
                    value,
                });
            }
            // A file matched by both globs is handed over both ways.
            if manifest.patches.iter().any(|g| glob_match(g, path)) {
                patches.push(PatchFile {
                    path: path.clone(),
                    bytes: bytes.clone(),
                });
            }
        }
        out.push(LoadedMod {
            manifest,
            source: src.label,
            files: src.files,
            content,
            patches,
        });
    }
    Ok(out)
}
