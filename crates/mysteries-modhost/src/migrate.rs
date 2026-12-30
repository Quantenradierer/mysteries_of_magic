//! Content schema versions and migrations (architecture §6, "Versioned schema").
//!
//! A mod declares the `schemaVersion` it was written for. The engine reads every version from 1 up
//! to [`CURRENT_SCHEMA_VERSION`]; the loader upgrades older records one version at a time, before
//! the records are parsed into typed structs. Each committed schema folder `data/schemas/<n>/` is a
//! snapshot of the record types as version `n` defined them; only the current one is regenerated.
//!
//! A migration step works on one record (a JSON object with a `kind`) and never sees the mod, the
//! file or the order of records, so the result is the same for every load order.

use alloc::format;
use alloc::string::{String, ToString};

use serde_json::{Map, Value};

/// The newest schema version this engine reads and writes.
pub const CURRENT_SCHEMA_VERSION: u32 = 2;

/// The oldest schema version the engine still reads.
pub const OLDEST_SCHEMA_VERSION: u32 = 1;

/// One migration step on a record of one kind: it rewrites the record from `from` to `from + 1`.
pub struct Step {
    pub from: u32,
    pub kind: &'static str,
    pub apply: fn(&mut Map<String, Value>) -> Result<(), String>,
}

/// Every step, in any order; [`migrate_content`] picks them by version and kind.
pub const STEPS: &[Step] = &[Step {
    from: 1,
    kind: "difficulty",
    apply: difficulty_v1_to_v2,
}];

/// v2 renamed `outpostPct` to `outpostPercent` on difficulty records (the Rust field is unchanged).
fn difficulty_v1_to_v2(record: &mut Map<String, Value>) -> Result<(), String> {
    rename_key(record, "outpostPct", "outpostPercent")
}

/// Renames `old` to `new` in one object. Absent `old` is a no-op; having both keys is an error,
/// because the migration cannot tell which value the mod meant.
pub fn rename_key(record: &mut Map<String, Value>, old: &str, new: &str) -> Result<(), String> {
    if !record.contains_key(old) {
        return Ok(());
    }
    if record.contains_key(new) {
        return Err(format!(
            "both {old:?} and {new:?} are set; keep only {new:?}"
        ));
    }
    if let Some(value) = record.remove(old) {
        record.insert(new.to_string(), value);
    }
    Ok(())
}

/// Upgrades every record of a content file (a JSON array) from `from` to
/// [`CURRENT_SCHEMA_VERSION`]. A value that is not an array is left alone: the record stage
/// reports it. On failure returns the index of the record and the reason.
pub fn migrate_content(value: &mut Value, from: u32) -> Result<(), (usize, String)> {
    let Some(items) = value.as_array_mut() else {
        return Ok(());
    };
    for (index, item) in items.iter_mut().enumerate() {
        let Some(record) = item.as_object_mut() else {
            continue;
        };
        let Some(kind) = record.get("kind").and_then(Value::as_str).map(String::from) else {
            continue;
        };
        for version in from..CURRENT_SCHEMA_VERSION {
            for step in STEPS.iter().filter(|s| s.from == version && s.kind == kind) {
                (step.apply)(record).map_err(|reason| (index, reason))?;
            }
        }
    }
    Ok(())
}

/// Whether a `schemaVersion` in a manifest is one this engine reads.
pub fn is_supported(version: u32) -> bool {
    (OLDEST_SCHEMA_VERSION..=CURRENT_SCHEMA_VERSION).contains(&version)
}
