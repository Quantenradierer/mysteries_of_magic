//! Mod save data (T-121a, architecture §6 "Versions and save compatibility").
//!
//! A save may carry each mod's own save data, tagged with the `dataVersion` it was written at and
//! whether the mod was `removable`. At load, each entry is brought up to the installed mod's
//! version by its `ModStep`s. An entry whose mod is not installed is dropped only when the save
//! says the mod was removable and a `ModRemoval` for it is given; the removal then rewrites every
//! remaining entry (for example, a reference to the removed mod's IDs). Otherwise the entry is
//! kept and the mod is returned as missing: a save decides which mods to load, a missing mod is
//! a warning and the player may continue (design, never a refusal).
//!
//! Mod save data is left out of the body's bytes when empty, so saves without it keep their
//! bytes (the same rule as the T-056 and design fields), and it needs no format bump.

use mysteries_modhost::RulesetLock;
use serde::{Deserialize, Serialize};

use crate::migrate::Raw;
use crate::SaveError;

/// One mod's save data as stored in a save.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ModData {
    pub id: String,
    /// The `dataVersion` the data was written at (at least 1).
    pub data_version: u32,
    /// The manifest's `removable` flag at save time. A missing mod with this flag set may be
    /// dropped if a removal migration is supplied.
    pub removable: bool,
    pub data: Raw,
}

/// A data-version step for one mod: `from` to `to` (`to > from`).
#[derive(Clone, Copy)]
pub struct ModStep {
    pub from: u32,
    pub to: u32,
    pub apply: fn(&mut Raw) -> Result<(), String>,
}

/// A mod that is installed, at the `dataVersion` it ships, with the steps that reach it.
/// `steps` are plain Rust functions (wiring, not data), so they cross the boundary as an empty
/// list; the serialised form carries the identity and version only (T-832a).
#[derive(Clone)]
pub struct InstalledMod {
    pub id: String,
    pub data_version: u32,
    pub steps: Vec<ModStep>,
}

impl<'de> Deserialize<'de> for InstalledMod {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        #[derive(Deserialize)]
        struct Wire {
            id: String,
            data_version: u32,
        }
        let wire = Wire::deserialize(deserializer)?;
        Ok(Self {
            id: wire.id,
            data_version: wire.data_version,
            steps: Vec::new(),
        })
    }
}

impl Serialize for InstalledMod {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("InstalledMod", 2)?;
        s.serialize_field("id", &self.id)?;
        s.serialize_field("data_version", &self.data_version)?;
        s.end()
    }
}

/// The removal migration for a `removable` mod: applied to every entry that remains in the save
/// once the mod's own entry is dropped. As `InstalledMod`, the `apply` function is wiring and
/// serialises as nothing; the serialised form is the removed mod's ID (T-832a).
#[derive(Clone)]
pub struct ModRemoval {
    pub id: String,
    pub apply: fn(&mut Raw) -> Result<(), String>,
}

impl<'de> Deserialize<'de> for ModRemoval {
    fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let id = String::deserialize(deserializer)?;
        Ok(Self {
            id,
            apply: |_data| Ok(()),
        })
    }
}

impl Serialize for ModRemoval {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.id.serialize(serializer)
    }
}

/// A mod the save's lock names that is not installed.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct MissingMod {
    pub id: String,
    pub version: String,
    /// The save carries an entry for it that says it was `removable`. Whether a removal migration
    /// exists is the host's to say (`ModRemoval`).
    pub removable: bool,
}

/// The mods the lock names that are not installed, in lock order (T-122b). A mod's `removable`
/// flag comes from its `ModData` entry: a host that wants a data-less removable mod to load
/// without it writes an entry with empty data for it.
pub fn missing_mods(
    lock: &RulesetLock,
    data: &[ModData],
    installed: &[InstalledMod],
) -> Vec<MissingMod> {
    lock.mods
        .iter()
        .filter(|m| !installed.iter().any(|i| i.id == m.id))
        .map(|m| MissingMod {
            id: m.id.clone(),
            version: m.version.clone(),
            removable: data.iter().any(|d| d.id == m.id && d.removable),
        })
        .collect()
}

fn data_error(id: &str, message: impl Into<String>) -> SaveError {
    SaveError::ModData {
        id: id.into(),
        message: message.into(),
    }
}

/// The mods to warn about: missing ones that are not dropped by a removal migration. A save
/// loads with them (design, owner decision 2026-12-06); the host shows the warning and lets
/// the player continue.
pub fn unresolved_missing_mods(
    lock: &RulesetLock,
    data: &[ModData],
    installed: &[InstalledMod],
    removals: &[ModRemoval],
) -> Vec<MissingMod> {
    missing_mods(lock, data, installed)
        .into_iter()
        .filter(|m| !(m.removable && removals.iter().any(|r| r.id == m.id)))
        .collect()
}

/// Brings the save's mod data up to the installed mods, in place.
///
/// Entries are checked in ID order, so the first error is the same on every machine. Errors:
/// `ModData` for a saved version newer than the installed mod, or a missing step. An entry of an
/// absent mod that cannot be removed is kept as it is, so the save keeps its data.
pub fn upgrade_mod_data(
    data: &mut Vec<ModData>,
    installed: &[InstalledMod],
    removals: &[ModRemoval],
) -> Result<(), SaveError> {
    data.sort_by(|a, b| a.id.cmp(&b.id));
    let mut kept = Vec::new();
    let mut removed = Vec::new();
    for mut entry in core::mem::take(data) {
        match installed.iter().find(|m| m.id == entry.id) {
            Some(mod_) => {
                if entry.data_version == 0 {
                    return Err(data_error(&entry.id, "data version 0 is not a version"));
                }
                if entry.data_version > mod_.data_version {
                    return Err(data_error(
                        &entry.id,
                        format!(
                            "saved data version {} is newer than the installed mod's {}",
                            entry.data_version, mod_.data_version
                        ),
                    ));
                }
                let mut at = entry.data_version;
                while at != mod_.data_version {
                    let step = mod_
                        .steps
                        .iter()
                        .find(|s| s.from == at && s.to > at && s.to <= mod_.data_version)
                        .ok_or_else(|| {
                            data_error(&entry.id, format!("no migration from data version {at}"))
                        })?;
                    (step.apply)(&mut entry.data).map_err(|m| data_error(&entry.id, m))?;
                    at = step.to;
                }
                entry.data_version = at;
                kept.push(entry);
            }
            None => {
                let removal = removals.iter().find(|r| r.id == entry.id);
                if !entry.removable || removal.is_none() {
                    kept.push(entry);
                    continue;
                }
                removed.push(entry.id.clone());
            }
        }
    }
    for entry in &mut kept {
        for id in &removed {
            let removal = removals
                .iter()
                .find(|r| &r.id == id)
                .expect("checked above");
            (removal.apply)(&mut entry.data).map_err(|m| data_error(&entry.id, m))?;
        }
    }
    *data = kept;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// T-832a: the wiring fields (`steps`, `apply`) do not cross the boundary; the serialised
    /// form carries identity and version only, and round-trips through MessagePack.
    #[test]
    fn installed_mod_and_removal_round_trip_without_wiring() {
        let installed = InstalledMod {
            id: "mod-a".into(),
            data_version: 3,
            steps: vec![ModStep {
                from: 2,
                to: 3,
                apply: |_data| Ok(()),
            }],
        };
        let bytes = rmp_serde::to_vec_named(&installed).expect("serialise");
        let back: InstalledMod = rmp_serde::from_slice(&bytes).expect("deserialize");
        assert_eq!(back.id, "mod-a");
        assert_eq!(back.data_version, 3);
        assert!(back.steps.is_empty(), "steps are wiring, not data");

        let removal = ModRemoval {
            id: "mod-b".into(),
            apply: |_data| Ok(()),
        };
        let bytes = rmp_serde::to_vec_named(&removal).expect("serialise");
        let back: ModRemoval = rmp_serde::from_slice(&bytes).expect("deserialize");
        assert_eq!(back.id, "mod-b");
    }
}
