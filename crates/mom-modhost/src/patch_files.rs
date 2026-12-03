//! Patch files (architecture §6, "Loading is one pipeline"; ADR-0410). A patch file is a JSON array
//! of entries. An entry merges (RFC 7396), patches (RFC 6902 with selectors, ADR-0390), adds a
//! record with a new ID, or deletes one (ADR-0450). Patches run after every mod's content is
//! loaded and before interning (`build_content`), in load order.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use serde_json::Value;

use crate::checks::references;
use crate::conflicts::{leaves, patch_writes, Conflict, Writes};
use crate::error::ModError;
use crate::patch::{json_patch, merge_patch};
use crate::pipeline::{ContentFile, LoadedMod, PatchFile};
use crate::records::parse_record;

/// Where a record sits: mod index, content file index, record index.
type Slot = (usize, usize, usize);

/// One parsed patch entry. `Merge` and `Patch` carry the target ID.
enum Entry<'a> {
    Add(&'a Value),
    Merge(&'a str, &'a Value),
    Patch(&'a str, &'a Value),
    Delete(&'a str),
}

/// A delete entry waiting for the reference check at the end of the patch set (ADR-0450).
struct Delete {
    target: String,
    /// Where the record sits now; the record stays in place until every check has passed.
    slot: Slot,
    origin: Origin,
    entry: usize,
}

/// What the patch files have touched so far.
#[derive(Default)]
struct State {
    /// The live records by ID. A deleted ID is taken out.
    slots: BTreeMap<String, Slot>,
    deletes: Vec<Delete>,
    /// Every ID a delete has removed, so it cannot come back.
    deleted: BTreeSet<String>,
    /// Who wrote which record path (ADR-0410 point 7).
    writes: Writes,
}

/// Who wrote a patch file, for error messages.
#[derive(Clone)]
struct Origin {
    source: String,
    mod_id: String,
    file: String,
}

impl Origin {
    /// An error on entry `entry`. A non-empty `target` leads the reason.
    fn entry_error(&self, entry: usize, target: &str, reason: &str) -> ModError {
        let reason = if target.is_empty() {
            reason.to_string()
        } else {
            format!("{target}: {reason}")
        };
        ModError::Patch {
            source: self.source.clone(),
            mod_id: self.mod_id.clone(),
            file: self.file.clone(),
            entry,
            reason,
        }
    }

    fn file_error(&self, reason: &str) -> ModError {
        ModError::PatchFile {
            source: self.source.clone(),
            mod_id: self.mod_id.clone(),
            file: self.file.clone(),
            reason: reason.to_string(),
        }
    }
}

/// Apply every mod's patch files to the content of `mods`, in load order. A patch may target any
/// record of any mod. An added record goes into a new content file named after its patch file, so
/// `build_content` validates it like the rest. Returns the conflict report; a conflict is a warning
/// and does not stop the load.
pub fn apply_patches(mods: &mut [LoadedMod]) -> Result<Vec<Conflict>, ModError> {
    let mut state = State {
        slots: index_records(mods),
        ..State::default()
    };
    for m in 0..mods.len() {
        let patches = mods[m].patches.clone();
        for patch in &patches {
            apply_file(mods, m, patch, &mut state)?;
        }
    }
    apply_deletes(mods, &state)?;
    Ok(state.writes.into_conflicts())
}

/// Check every delete against the patched content, then remove the records. A record is refused
/// while a record that is not itself deleted still refers to it. The check runs once, after the
/// whole patch set, so a reference removed by a later patch in the set counts (ADR-0450).
fn apply_deletes(mods: &mut [LoadedMod], state: &State) -> Result<(), ModError> {
    for delete in &state.deletes {
        let referrers = referrers_of(mods, &state.deleted, &delete.target);
        if !referrers.is_empty() {
            let reason = format!("referenced by {}", referrers.join("; "));
            return Err(delete
                .origin
                .entry_error(delete.entry, &delete.target, &reason));
        }
    }
    // Remove from the back, so the slots that are left still point at their records.
    let mut slots: Vec<Slot> = state.deletes.iter().map(|d| d.slot).collect();
    slots.sort_unstable();
    for (m, f, r) in slots.into_iter().rev() {
        if let Some(list) = mods[m].content[f].value.as_array_mut() {
            list.remove(r);
        }
    }
    Ok(())
}

/// Every record that is not deleted and refers to `target`, as `ID at file [i].field`, in load
/// order. Records that do not parse are skipped: `build_content` reports them.
fn referrers_of(mods: &[LoadedMod], deleted: &BTreeSet<String>, target: &str) -> Vec<String> {
    let mut out = Vec::new();
    for lm in mods {
        for file in &lm.content {
            let Some(items) = file.value.as_array() else {
                continue;
            };
            for (i, item) in items.iter().enumerate() {
                let Ok(record) = parse_record(item) else {
                    continue;
                };
                if deleted.contains(record.id()) {
                    continue;
                }
                for (field, id, _) in references(&record) {
                    if id == target {
                        out.push(format!("{} at {} [{i}].{field}", record.id(), file.path));
                    }
                }
            }
        }
    }
    out
}

/// The slot of every record by ID. A repeated ID keeps its first slot; `build_content` reports it.
fn index_records(mods: &[LoadedMod]) -> BTreeMap<String, Slot> {
    let mut slots = BTreeMap::new();
    for (m, lm) in mods.iter().enumerate() {
        for (f, file) in lm.content.iter().enumerate() {
            let items: &[Value] = match file.value.as_array() {
                Some(list) => list,
                None => &[],
            };
            for (r, item) in items.iter().enumerate() {
                if let Some(id) = item.get("id").and_then(Value::as_str) {
                    slots.entry(id.to_string()).or_insert((m, f, r));
                }
            }
        }
    }
    slots
}

/// Apply one patch file of mod `m`.
fn apply_file(
    mods: &mut [LoadedMod],
    m: usize,
    patch: &PatchFile,
    state: &mut State,
) -> Result<(), ModError> {
    let origin = Origin {
        source: mods[m].source.clone(),
        mod_id: mods[m].manifest.id.clone(),
        file: patch.path.clone(),
    };
    let entries = parse_file(&origin, &patch.bytes)?;
    // The content file that holds this patch file's added records, once there is one.
    let mut added: Option<usize> = None;
    for (i, item) in entries.iter().enumerate() {
        let Some(entry) = parse_entry(item) else {
            return Err(origin.entry_error(
                i,
                "",
                "an entry is {\"add\": record}, {\"target\", \"merge\": object} or {\"target\", \"patch\": array}",
            ));
        };
        match entry {
            Entry::Add(record) => {
                let Some(id) = record.get("id").and_then(Value::as_str) else {
                    return Err(origin.entry_error(i, "", "an added record needs a string ID"));
                };
                if state.slots.contains_key(id) || state.deleted.contains(id) {
                    return Err(origin.entry_error(i, id, "the ID is already defined"));
                }
                let file = match added {
                    Some(file) => file,
                    None => {
                        mods[m].content.push(ContentFile {
                            path: patch.path.clone(),
                            value: Value::Array(Vec::new()),
                        });
                        let file = mods[m].content.len() - 1;
                        added = Some(file);
                        file
                    }
                };
                if let Value::Array(list) = &mut mods[m].content[file].value {
                    list.push(record.clone());
                    state
                        .slots
                        .insert(id.to_string(), (m, file, list.len() - 1));
                }
                let mut paths = Vec::new();
                leaves(record, "", &mut paths);
                for path in paths {
                    state.writes.write(id, path, &origin.mod_id);
                }
            }
            Entry::Delete(target) => {
                let slot = state
                    .slots
                    .remove(target)
                    .ok_or_else(|| origin.entry_error(i, target, "no record has this ID"))?;
                state.deleted.insert(target.to_string());
                state.deletes.push(Delete {
                    target: target.to_string(),
                    slot,
                    origin: origin.clone(),
                    entry: i,
                });
            }
            Entry::Merge(target, merge) => {
                let rec = record_mut(mods, &state.slots, target)
                    .ok_or_else(|| origin.entry_error(i, target, "no record has this ID"))?;
                merge_patch(rec, merge);
                if !keeps_id(rec, target) {
                    return Err(origin.entry_error(i, target, "a patch cannot change the ID"));
                }
                let mut paths = Vec::new();
                leaves(merge, "", &mut paths);
                for path in paths {
                    state.writes.write(target, path, &origin.mod_id);
                }
            }
            Entry::Patch(target, ops) => {
                let rec = record_mut(mods, &state.slots, target)
                    .ok_or_else(|| origin.entry_error(i, target, "no record has this ID"))?;
                json_patch(rec, ops).map_err(|e| origin.entry_error(i, target, &e.to_string()))?;
                if !keeps_id(rec, target) {
                    return Err(origin.entry_error(i, target, "a patch cannot change the ID"));
                }
                let mut paths = Vec::new();
                patch_writes(ops, &mut paths);
                for path in paths {
                    state.writes.write(target, path, &origin.mod_id);
                }
            }
        }
    }
    Ok(())
}

/// The entries of a patch file, which must be a JSON array.
fn parse_file(origin: &Origin, bytes: &[u8]) -> Result<Vec<Value>, ModError> {
    let value: Value = serde_json::from_slice(bytes).map_err(|e| {
        origin.file_error(&format!(
            "not valid JSON at line {}, column {}: {}",
            e.line(),
            e.column(),
            e
        ))
    })?;
    match value {
        Value::Array(list) => Ok(list),
        _ => Err(origin.file_error("a patch file is a JSON array of entries")),
    }
}

/// Classify one entry. An entry has exactly the members of one form.
fn parse_entry(item: &Value) -> Option<Entry<'_>> {
    let map = item.as_object()?;
    if let Some(record) = map.get("add") {
        return (map.len() == 1 && record.is_object()).then_some(Entry::Add(record));
    }
    if map.len() != 2 {
        return None;
    }
    let target = map.get("target")?.as_str()?;
    if let Some(flag) = map.get("delete") {
        return (flag == &Value::Bool(true)).then_some(Entry::Delete(target));
    }
    if let Some(merge) = map.get("merge") {
        return merge.is_object().then_some(Entry::Merge(target, merge));
    }
    map.get("patch").map(|ops| Entry::Patch(target, ops))
}

/// The record with this ID, mutably.
fn record_mut<'a>(
    mods: &'a mut [LoadedMod],
    slots: &BTreeMap<String, Slot>,
    id: &str,
) -> Option<&'a mut Value> {
    let &(m, f, r) = slots.get(id)?;
    mods.get_mut(m)?
        .content
        .get_mut(f)?
        .value
        .as_array_mut()?
        .get_mut(r)
}

fn keeps_id(record: &Value, id: &str) -> bool {
    record.get("id").and_then(Value::as_str) == Some(id)
}
