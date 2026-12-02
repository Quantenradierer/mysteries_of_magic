//! Load errors. Each one names the mods involved, so the report says what to fix.

use alloc::string::String;
use alloc::vec::Vec;
use core::fmt;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ModError {
    /// The manifest is not valid JSON or a field is malformed. `mod_id` is empty if the ID is unreadable.
    Manifest { mod_id: String, message: String },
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
    /// `dependsOn`, `loadAfter` and `loadBefore` form a cycle. Lists the mods that could not be ordered.
    Cycle { mods: Vec<String> },
}

impl fmt::Display for ModError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ModError::Manifest { mod_id, message } if mod_id.is_empty() => {
                write!(f, "invalid mod manifest: {message}")
            }
            ModError::Manifest { mod_id, message } => {
                write!(f, "invalid manifest for mod {mod_id}: {message}")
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
