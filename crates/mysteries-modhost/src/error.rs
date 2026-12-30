//! Load errors. Each one names the mods involved, so the report says what to fix.

use alloc::string::String;
use alloc::vec::Vec;
use core::fmt;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ModError {
    /// The manifest is not valid JSON or a field is malformed. `mod_id` is empty if the ID is unreadable.
    /// `source` is the caller's label for where the mod came from (empty when parsed on its own).
    Manifest {
        source: String,
        mod_id: String,
        message: String,
    },
    /// A matched content file is not valid JSON. `line` and `column` are 1-based.
    Content {
        source: String,
        mod_id: String,
        file: String,
        line: usize,
        column: usize,
        reason: String,
    },
    /// A content record is invalid: a field fails its type, an unknown member, a bad ID or a duplicate.
    /// `path` is the JSON path inside the file, such as `[0].cost`.
    Record {
        source: String,
        mod_id: String,
        file: String,
        path: String,
        reason: String,
    },
    /// A patch file is not valid JSON, or not a JSON array of entries. `file` is its path in the mod.
    PatchFile {
        source: String,
        mod_id: String,
        file: String,
        reason: String,
    },
    /// A patch entry fails: its target is missing, its shape is wrong, an `add` reuses an ID, a patch
    /// changes the ID, or a JSON Patch fails. `entry` is its index in the file. `reason` starts with
    /// the target ID when the entry has one.
    Patch {
        source: String,
        mod_id: String,
        file: String,
        entry: usize,
        reason: String,
    },
    /// More IDs than a `u16` index can hold.
    TooManyIds { count: usize },
    /// Two inputs carry the same mod ID.
    DuplicateId { mod_id: String },
    /// The mod's `engine` range does not admit this engine version.
    EngineMismatch {
        mod_id: String,
        requirement: String,
        engine: String,
    },
    /// A `dependsOn` entry names a mod that is not present.
    MissingDependency {
        mod_id: String,
        dependency: String,
        requirement: String,
    },
    /// A `dependsOn` entry names a mod that is present, but outside the range.
    VersionMismatch {
        mod_id: String,
        dependency: String,
        requirement: String,
        found: String,
    },
    /// A declared conflict: `mod_id` declares `other` within `requirement`, and `other` is present in that range.
    Conflict {
        mod_id: String,
        other: String,
        requirement: String,
        found: String,
    },
    /// Buildings require each other in a cycle. `ids` are the building IDs on the cycle, in
    /// the order they are required.
    BuildingCycle { ids: Vec<String> },
    /// `dependsOn`, `loadAfter` and `loadBefore` form a cycle. Lists the mods that could not be ordered.
    Cycle { mods: Vec<String> },
}

/// " (from <source>)" when the caller gave a label, otherwise nothing.
fn source_label(source: &str) -> String {
    if source.is_empty() {
        String::new()
    } else {
        alloc::format!(" (from {source})")
    }
}

impl ModError {
    /// Attach the caller's source label to a manifest error. Other errors pass through unchanged.
    pub fn in_source(self, label: &str) -> Self {
        match self {
            ModError::Manifest {
                mod_id, message, ..
            } => ModError::Manifest {
                source: label.into(),
                mod_id,
                message,
            },
            other => other,
        }
    }

    /// Returns `(mod_id, file, path)` identifying where the error occurred.
    pub fn location(&self) -> (String, String, String) {
        match self {
            ModError::Manifest { mod_id, .. }
            | ModError::DuplicateId { mod_id }
            | ModError::EngineMismatch { mod_id, .. }
            | ModError::MissingDependency { mod_id, .. }
            | ModError::VersionMismatch { mod_id, .. }
            | ModError::Conflict { mod_id, .. } => {
                (mod_id.clone(), String::from("mod.json"), String::new())
            }
            ModError::Content { mod_id, file, .. } | ModError::PatchFile { mod_id, file, .. } => {
                (mod_id.clone(), file.clone(), String::new())
            }
            ModError::Record {
                mod_id, file, path, ..
            } => (mod_id.clone(), file.clone(), path.clone()),
            ModError::Patch {
                mod_id,
                file,
                entry,
                ..
            } => (mod_id.clone(), file.clone(), alloc::format!("[{entry}]")),
            ModError::TooManyIds { .. }
            | ModError::BuildingCycle { .. }
            | ModError::Cycle { .. } => (String::new(), String::new(), String::new()),
        }
    }
}

impl fmt::Display for ModError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ModError::Manifest {
                source,
                mod_id,
                message,
            } => {
                let from = source_label(source);
                if mod_id.is_empty() {
                    write!(f, "invalid mod manifest{from}: {message}")
                } else {
                    write!(f, "invalid manifest for mod {mod_id}{from}: {message}")
                }
            }
            ModError::Content {
                source,
                mod_id,
                file,
                line,
                column,
                reason,
            } => {
                let from = source_label(source);
                write!(
                    f,
                    "mod {mod_id}{from}: {file} is not valid JSON at line {line}, column {column}: {reason}"
                )
            }
            ModError::BuildingCycle { ids } => {
                write!(
                    f,
                    "building prerequisites form a cycle: {}",
                    ids.join(" -> ")
                )
            }
            ModError::Record {
                source,
                mod_id,
                file,
                path,
                reason,
            } => {
                let from = source_label(source);
                write!(f, "mod {mod_id}{from}: {file} at {path}: {reason}")
            }
            ModError::PatchFile {
                source,
                mod_id,
                file,
                reason,
            } => {
                let from = source_label(source);
                write!(f, "mod {mod_id}{from}: {file}: {reason}")
            }
            ModError::Patch {
                source,
                mod_id,
                file,
                entry,
                reason,
            } => {
                let from = source_label(source);
                write!(f, "mod {mod_id}{from}: {file} entry {entry}: {reason}")
            }
            ModError::TooManyIds { count } => {
                write!(f, "{count} content IDs; at most 65536 fit in a u16 index")
            }
            ModError::DuplicateId { mod_id } => {
                write!(f, "mod {mod_id} is supplied more than once")
            }
            ModError::EngineMismatch {
                mod_id,
                requirement,
                engine,
            } => {
                write!(
                    f,
                    "mod {mod_id} needs engine {requirement}, but the engine is {engine}"
                )
            }
            ModError::MissingDependency {
                mod_id,
                dependency,
                requirement,
            } => {
                write!(
                    f,
                    "mod {mod_id} needs {dependency} {requirement}, which is not present"
                )
            }
            ModError::VersionMismatch {
                mod_id,
                dependency,
                requirement,
                found,
            } => {
                write!(f, "mod {mod_id} needs {dependency} {requirement}, but {dependency} {found} is present")
            }
            ModError::Conflict {
                mod_id,
                other,
                requirement,
                found,
            } => {
                write!(f, "mod {mod_id} conflicts with {other} {requirement}, and {other} {found} is present")
            }
            ModError::Cycle { mods } => {
                write!(f, "load order cycle involving {}", mods.join(", "))
            }
        }
    }
}
