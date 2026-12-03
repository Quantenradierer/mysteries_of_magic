//! The conflict report (architecture §6; ADR-0410 point 7). Every write a patch makes is recorded
//! per record ID and exact JSON Pointer string, with the mods that wrote it in load order. A pair
//! written by two or more mods is a conflict; the last mod in load order wins.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use serde_json::Value;

/// Two or more mods wrote the same path of the same record. `mods` is in load order and `winner`
/// is its last entry.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Conflict {
    pub record: String,
    pub path: String,
    pub mods: Vec<String>,
    pub winner: String,
}

/// The writers of every (record, path) pair. Patches run mod by mod in load order, so the writes
/// of one mod are contiguous and a mod is listed once by checking only the last writer.
#[derive(Default)]
pub struct Writes {
    by_path: BTreeMap<(String, String), Vec<String>>,
}

impl Writes {
    /// Record that `mod_id` wrote `path` of `record`.
    pub fn write(&mut self, record: &str, path: String, mod_id: &str) {
        let mods = self
            .by_path
            .entry((record.to_string(), path))
            .or_default();
        if mods.last().map(String::as_str) != Some(mod_id) {
            mods.push(mod_id.to_string());
        }
    }

    /// Every pair written by two or more mods, sorted by record, then path.
    pub fn into_conflicts(self) -> Vec<Conflict> {
        self.by_path
            .into_iter()
            .filter(|(_, mods)| mods.len() > 1)
            .map(|((record, path), mods)| Conflict {
                record,
                path,
                winner: mods.last().cloned().unwrap_or_default(),
                mods,
            })
            .collect()
    }
}

/// The leaf pointers of a merge value or a new record (ADR-0410 point 7): an object recurses into
/// its members, and any other value, `null` and arrays included, is a leaf. An empty object writes
/// nothing. Keys are escaped as in RFC 6901 so the strings match JSON Patch paths.
pub fn leaves(value: &Value, pointer: &str, out: &mut Vec<String>) {
    match value {
        Value::Object(map) => {
            for (key, member) in map {
                let escaped = key.replace('~', "~0").replace('/', "~1");
                leaves(member, &format!("{pointer}/{escaped}"), out);
            }
        }
        _ => out.push(pointer.to_string()),
    }
}

/// The paths a JSON Patch writes (ADR-0410 point 7): `path` of every operation except `test`, and
/// `from` of a `move`. Call this only on operations that already applied.
pub fn patch_writes(ops: &Value, out: &mut Vec<String>) {
    let Some(list) = ops.as_array() else {
        return;
    };
    for op in list {
        let name = op.get("op").and_then(Value::as_str).unwrap_or_default();
        if name == "test" {
            continue;
        }
        if let Some(path) = op.get("path").and_then(Value::as_str) {
            out.push(path.to_string());
        }
        if name == "move" {
            if let Some(from) = op.get("from").and_then(Value::as_str) {
                out.push(from.to_string());
            }
        }
    }
}
