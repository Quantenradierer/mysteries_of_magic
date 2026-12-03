//! JSON Merge Patch (RFC 7396) and JSON Patch (RFC 6902) for content records, with key selectors
//! (ADR-0390). Pure functions on `serde_json::Value`; no I/O.
//!
//! A pointer segment is `name`, `name[field=value]` or `[field=value]`. The selector picks the one
//! element of the array at `name` whose string member `field` equals `value`. Escapes `~0` and `~1`
//! work in names and values. Patches are atomic: if any operation fails, the target is unchanged.

use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;
use core::fmt;

use serde_json::{Map, Value};

/// A failed JSON Patch. `op` is the index of the operation in the list, `path` its `path` member.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PatchError {
    pub op: usize,
    pub path: String,
    pub reason: String,
}

impl fmt::Display for PatchError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "operation {} at {:?}: {}",
            self.op, self.path, self.reason
        )
    }
}

/// RFC 7396: apply `patch` to `target`. `null` members remove, objects merge, anything else replaces.
pub fn merge_patch(target: &mut Value, patch: &Value) {
    let Value::Object(patch_map) = patch else {
        *target = patch.clone();
        return;
    };
    if !target.is_object() {
        *target = Value::Object(Map::new());
    }
    if let Value::Object(map) = target {
        for (key, value) in patch_map {
            if value.is_null() {
                map.remove(key);
            } else {
                merge_patch(map.entry(key.clone()).or_insert(Value::Null), value);
            }
        }
    }
}

/// RFC 6902 with key selectors: apply the array of operations in order. Atomic.
pub fn json_patch(target: &mut Value, ops: &Value) -> Result<(), PatchError> {
    let Some(list) = ops.as_array() else {
        return Err(PatchError {
            op: 0,
            path: String::new(),
            reason: "a patch is an array of operations".to_string(),
        });
    };
    let mut work = target.clone();
    for (i, op) in list.iter().enumerate() {
        let path = op.get("path").and_then(Value::as_str).unwrap_or("");
        apply_op(&mut work, op).map_err(|reason| PatchError {
            op: i,
            path: path.to_string(),
            reason,
        })?;
    }
    *target = work;
    Ok(())
}

fn apply_op(doc: &mut Value, op: &Value) -> Result<(), String> {
    let kind = member_str(op, "op")?;
    let path = member_str(op, "path")?;
    match kind {
        "add" => add(doc, path, member_value(op)?),
        "replace" => replace(doc, path, member_value(op)?),
        "remove" => remove(doc, path).map(drop),
        "move" => {
            let from = member_str(op, "from")?;
            let value = remove(doc, from)?;
            add(doc, path, value)
        }
        "copy" => {
            let from = member_str(op, "from")?;
            let value = walk(doc, &parse(from)?)?.clone();
            add(doc, path, value)
        }
        "test" => {
            let expected = member_value(op)?;
            if *walk(doc, &parse(path)?)? == expected {
                Ok(())
            } else {
                Err("the tested value differs".to_string())
            }
        }
        other => Err(format!("unknown operation {other:?}")),
    }
}

fn member_str<'a>(op: &'a Value, name: &str) -> Result<&'a str, String> {
    op.get(name)
        .and_then(Value::as_str)
        .ok_or_else(|| format!("an operation needs a string {name:?}"))
}

fn member_value(op: &Value) -> Result<Value, String> {
    op.get("value")
        .cloned()
        .ok_or_else(|| "an operation needs a \"value\"".to_string())
}

/// One pointer segment after parsing.
enum Step {
    /// An object member, or an array index (`0`, or `-` to append).
    Key(String),
    /// The element of an array whose string member `field` equals `value`.
    Select(String, String),
}

/// Parse a pointer. The empty pointer is the whole document.
fn parse(path: &str) -> Result<Vec<Step>, String> {
    if path.is_empty() {
        return Ok(Vec::new());
    }
    let rest = path
        .strip_prefix('/')
        .ok_or_else(|| "a path is empty or starts with /".to_string())?;
    let mut steps = Vec::new();
    for raw in rest.split('/') {
        let (name, selector) = match raw.find('[') {
            Some(at) => {
                let inner = raw[at + 1..]
                    .strip_suffix(']')
                    .ok_or_else(|| "a selector ends with ]".to_string())?;
                let (field, value) = inner
                    .split_once('=')
                    .ok_or_else(|| "a selector is field=value".to_string())?;
                (&raw[..at], Some((unescape(field), unescape(value))))
            }
            None => (raw, None),
        };
        match selector {
            None => steps.push(Step::Key(unescape(name))),
            Some((field, value)) => {
                if !name.is_empty() {
                    steps.push(Step::Key(unescape(name)));
                }
                steps.push(Step::Select(field, value));
            }
        }
    }
    Ok(steps)
}

fn unescape(segment: &str) -> String {
    segment.replace("~1", "/").replace("~0", "~")
}

/// Walk every step and return the value at the end.
fn walk<'a>(doc: &'a mut Value, steps: &[Step]) -> Result<&'a mut Value, String> {
    steps.iter().try_fold(doc, child)
}

fn child<'a>(cur: &'a mut Value, step: &Step) -> Result<&'a mut Value, String> {
    match (step, cur) {
        (Step::Key(key), Value::Object(map)) => {
            map.get_mut(key).ok_or_else(|| format!("no member {key:?}"))
        }
        (Step::Key(key), Value::Array(items)) => {
            let i = index(key, items.len())?;
            Ok(&mut items[i])
        }
        (Step::Select(field, value), Value::Array(items)) => {
            let i = select(items, field, value)?;
            Ok(&mut items[i])
        }
        (Step::Select(..), _) => Err("a selector needs an array".to_string()),
        (Step::Key(_), _) => Err("the value is not an object or array".to_string()),
    }
}

/// The index of the one element whose string member `field` equals `value`.
fn select(items: &[Value], field: &str, value: &str) -> Result<usize, String> {
    let hits: Vec<usize> = items
        .iter()
        .enumerate()
        .filter(|(_, item)| item.get(field).and_then(Value::as_str) == Some(value))
        .map(|(i, _)| i)
        .collect();
    match hits.as_slice() {
        [i] => Ok(*i),
        [] => Err(format!("no element has {field}={value:?}")),
        _ => Err(format!("{} elements have {field}={value:?}", hits.len())),
    }
}

/// A canonical array index below `len` (no sign, no leading zeros).
fn index(key: &str, len: usize) -> Result<usize, String> {
    let i = array_index(key)?;
    if i < len {
        Ok(i)
    } else {
        Err(format!("index {key} is past the end"))
    }
}

/// A canonical array index at most `len`: the position an insert may use.
fn index_at_most(key: &str, len: usize) -> Result<usize, String> {
    let i = array_index(key)?;
    if i <= len {
        Ok(i)
    } else {
        Err(format!("index {key} is past the end"))
    }
}

fn array_index(key: &str) -> Result<usize, String> {
    let canonical = !key.is_empty()
        && key.bytes().all(|b| b.is_ascii_digit())
        && (key == "0" || !key.starts_with('0'));
    if !canonical {
        return Err(format!("{key:?} is not an array index"));
    }
    key.parse().map_err(|_| format!("index {key} is too large"))
}

/// The parent container of the last step, and the last step.
fn split(path: &str) -> Result<(Vec<Step>, Step), String> {
    let mut steps = parse(path)?;
    let last = steps
        .pop()
        .ok_or_else(|| "the whole document has no parent".to_string())?;
    Ok((steps, last))
}

fn add(doc: &mut Value, path: &str, value: Value) -> Result<(), String> {
    if path.is_empty() {
        *doc = value;
        return Ok(());
    }
    let (init, last) = split(path)?;
    let parent = walk(doc, &init)?;
    match (last, parent) {
        (Step::Key(key), Value::Object(map)) => {
            map.insert(key, value);
            Ok(())
        }
        (Step::Key(key), Value::Array(items)) => {
            if key == "-" {
                items.push(value);
            } else {
                let i = index_at_most(&key, items.len())?;
                items.insert(i, value);
            }
            Ok(())
        }
        (Step::Select(..), _) => Err("a selector cannot be an insertion point".to_string()),
        _ => Err("the parent is not an object or array".to_string()),
    }
}

fn replace(doc: &mut Value, path: &str, value: Value) -> Result<(), String> {
    if path.is_empty() {
        *doc = value;
        return Ok(());
    }
    let (init, last) = split(path)?;
    let parent = walk(doc, &init)?;
    let slot = match (last, parent) {
        (Step::Key(key), Value::Object(map)) => map
            .get_mut(&key)
            .ok_or_else(|| format!("no member {key:?}"))?,
        (Step::Key(key), Value::Array(items)) => {
            let i = index(&key, items.len())?;
            &mut items[i]
        }
        (Step::Select(field, text), Value::Array(items)) => {
            let i = select(items, &field, &text)?;
            &mut items[i]
        }
        _ => return Err("the parent is not an object or array".to_string()),
    };
    *slot = value;
    Ok(())
}

fn remove(doc: &mut Value, path: &str) -> Result<Value, String> {
    let (init, last) = split(path)?;
    let parent = walk(doc, &init)?;
    match (last, parent) {
        (Step::Key(key), Value::Object(map)) => {
            map.remove(&key).ok_or_else(|| format!("no member {key:?}"))
        }
        (Step::Key(key), Value::Array(items)) => {
            let i = index(&key, items.len())?;
            Ok(items.remove(i))
        }
        (Step::Select(field, text), Value::Array(items)) => {
            let i = select(items, &field, &text)?;
            Ok(items.remove(i))
        }
        _ => Err("the parent is not an object or array".to_string()),
    }
}
