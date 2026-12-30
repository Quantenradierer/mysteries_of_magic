//! Validation: the loader `mysteries-mod validate` runs, over mods the page holds in memory.

use mysteries_modhost::{
    apply_patches, build_content, freeze, load_mods, LoadedMod, ModError, ModFiles, ModSource,
};
use serde::Serialize;

use crate::{Project, Source, ENGINE};

/// A load error with the mod, file and JSON path where the error names them, so the editor can
/// show it beside the field.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Problem {
    #[serde(rename = "mod")]
    pub mod_id: String,
    pub file: String,
    pub path: String,
    pub message: String,
}

/// A patch conflict: two or more mods wrote the same path of a record; the last wins.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Conflict {
    pub record: String,
    pub path: String,
    pub mods: Vec<String>,
    pub winner: String,
}

/// What `validate` returns: `ok` when the set loads, patches, builds and freezes; otherwise the
/// first error (the loader stops at one).
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Validation {
    pub ok: bool,
    pub problems: Vec<Problem>,
    pub conflicts: Vec<Conflict>,
    /// The IDs of the loaded mods in load order.
    pub mods: Vec<String>,
}

fn problem(e: &ModError) -> Problem {
    let (mod_id, file, path) = e.location();
    Problem {
        mod_id,
        file,
        path,
        message: e.to_string(),
    }
}

fn failed(e: &ModError) -> Validation {
    Validation {
        ok: false,
        problems: vec![problem(e)],
        conflicts: Vec::new(),
        mods: Vec::new(),
    }
}

pub(crate) fn module_sources(sources: &[Source]) -> Vec<ModSource> {
    sources
        .iter()
        .map(|s| ModSource {
            label: s.label.clone(),
            files: s
                .files
                .iter()
                .map(|(path, bytes)| (path.clone(), bytes.0.clone()))
                .collect::<ModFiles>(),
        })
        .collect()
}

/// Loads the mods in dependency order and applies the patches (recording the conflicts), the first
/// two stages of `validate`. The merged records are in each mod's `content`.
pub(crate) fn load_patched(
    sources: &[Source],
) -> Result<(Vec<LoadedMod>, Vec<mysteries_modhost::Conflict>), ModError> {
    let mut mods = load_mods(module_sources(sources), &ENGINE)?;
    let conflicts = apply_patches(&mut mods)?;
    Ok((mods, conflicts))
}

/// Checks a set of mods: loads, patches, builds the content and freezes it.
pub fn validate(project: &Project) -> Validation {
    let (mods, conflicts) = match load_patched(&project.sources) {
        Ok(loaded) => loaded,
        Err(e) => return failed(&e),
    };
    let content = match build_content(&mods) {
        Ok(c) => c,
        Err(e) => return failed(&e),
    };
    if let Err(e) = freeze(content) {
        return failed(&e);
    }
    Validation {
        ok: true,
        problems: Vec::new(),
        conflicts: conflicts
            .into_iter()
            .map(|c| Conflict {
                record: c.record,
                path: c.path,
                mods: c.mods,
                winner: c.winner,
            })
            .collect(),
        mods: mods.iter().map(|m| m.manifest.id.clone()).collect(),
    }
}
