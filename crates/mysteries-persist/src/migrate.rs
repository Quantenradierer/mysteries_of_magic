//! Save migrations (architecture §12, "Migrations"; T-055).
//!
//! An older save is decoded into a generic MessagePack tree (`Raw`), rewritten step by step
//! through the chain of `Migration`s until it has the current `FORMAT`, and only then decoded
//! into the typed header and body. Current-format saves never touch this module's tree on the
//! load path beyond reading the header's format.
//!
//! Each step is a plain Rust function over the header and the body tree. The chain is per axis:
//! the container format is the axis that exists today. The engine state schema (snapshot bytes)
//! and per-mod data versions get their own chains when they first change (see T-055a and T-121).

use std::fmt;

use serde::de::{self, MapAccess, SeqAccess, Visitor};
use serde::ser::{SerializeMap, SerializeSeq};
use serde::{Deserialize, Deserializer, Serialize, Serializer};

use crate::{SaveError, FORMAT};

/// Any MessagePack value a save can hold, with arbitrary map keys in their stored order.
///
/// Floats are refused: a save holds no float, and a rule value that needs one must not be
/// migrated through this tree.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Raw {
    Nil,
    Bool(bool),
    Int(i64),
    UInt(u64),
    Bin(Vec<u8>),
    Str(String),
    Array(Vec<Raw>),
    Map(Vec<(Raw, Raw)>),
}

impl Raw {
    /// The value under `key` when this is a map with a string key `key`.
    pub fn get(&self, key: &str) -> Option<&Raw> {
        match self {
            Raw::Map(entries) => entries
                .iter()
                .find(|(k, _)| matches!(k, Raw::Str(s) if s == key))
                .map(|(_, v)| v),
            _ => None,
        }
    }

    /// The value under `key` when this is a map with a string key `key`, for editing.
    pub fn get_mut(&mut self, key: &str) -> Option<&mut Raw> {
        match self {
            Raw::Map(entries) => entries
                .iter_mut()
                .find(|(k, _)| matches!(k, Raw::Str(s) if s == key))
                .map(|(_, v)| v),
            _ => None,
        }
    }

    /// The nested value at `path`, one map key per element.
    pub fn field_mut(&mut self, path: &[&str]) -> Option<&mut Raw> {
        let mut node = self;
        for key in path {
            node = node.get_mut(key)?;
        }
        Some(node)
    }

    /// Renames the key `from` to `to` in this map. Fails if `from` is missing or `to` is taken.
    pub fn rename_key(&mut self, from: &str, to: &str) -> Result<(), String> {
        let Raw::Map(entries) = self else {
            return Err(format!("rename {from}: not a map"));
        };
        if entries
            .iter()
            .any(|(k, _)| matches!(k, Raw::Str(s) if s == to))
        {
            return Err(format!("rename {from}: {to} is already set"));
        }
        let key = entries
            .iter_mut()
            .find(|(k, _)| matches!(k, Raw::Str(s) if s == from))
            .ok_or_else(|| format!("rename {from}: no such key"))?;
        key.0 = Raw::Str(to.into());
        Ok(())
    }

    /// Adds `key` with `value` unless this map already has it (a declarative default).
    pub fn default_key(&mut self, key: &str, value: Raw) -> Result<(), String> {
        let Raw::Map(entries) = self else {
            return Err(format!("default {key}: not a map"));
        };
        if !entries
            .iter()
            .any(|(k, _)| matches!(k, Raw::Str(s) if s == key))
        {
            entries.push((Raw::Str(key.into()), value));
        }
        Ok(())
    }
}

impl Serialize for Raw {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self {
            Raw::Nil => s.serialize_unit(),
            Raw::Bool(v) => s.serialize_bool(*v),
            Raw::Int(v) => s.serialize_i64(*v),
            Raw::UInt(v) => s.serialize_u64(*v),
            Raw::Bin(v) => s.serialize_bytes(v),
            Raw::Str(v) => s.serialize_str(v),
            Raw::Array(items) => {
                let mut seq = s.serialize_seq(Some(items.len()))?;
                for item in items {
                    seq.serialize_element(item)?;
                }
                seq.end()
            }
            Raw::Map(entries) => {
                let mut map = s.serialize_map(Some(entries.len()))?;
                for (k, v) in entries {
                    map.serialize_entry(k, v)?;
                }
                map.end()
            }
        }
    }
}

impl<'de> Deserialize<'de> for Raw {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct AnyValue;

        impl<'de> Visitor<'de> for AnyValue {
            type Value = Raw;

            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("a MessagePack value without floats")
            }

            fn visit_unit<E>(self) -> Result<Raw, E> {
                Ok(Raw::Nil)
            }
            fn visit_bool<E>(self, v: bool) -> Result<Raw, E> {
                Ok(Raw::Bool(v))
            }
            fn visit_i64<E>(self, v: i64) -> Result<Raw, E> {
                Ok(Raw::Int(v))
            }
            fn visit_u64<E>(self, v: u64) -> Result<Raw, E> {
                Ok(Raw::UInt(v))
            }
            fn visit_str<E: de::Error>(self, v: &str) -> Result<Raw, E> {
                Ok(Raw::Str(v.into()))
            }
            fn visit_bytes<E: de::Error>(self, v: &[u8]) -> Result<Raw, E> {
                Ok(Raw::Bin(v.to_vec()))
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Raw, A::Error> {
                let mut items = Vec::new();
                while let Some(item) = seq.next_element::<Raw>()? {
                    items.push(item);
                }
                Ok(Raw::Array(items))
            }
            fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Raw, A::Error> {
                let mut entries = Vec::new();
                while let Some(entry) = map.next_entry::<Raw, Raw>()? {
                    entries.push(entry);
                }
                Ok(Raw::Map(entries))
            }
        }

        d.deserialize_any(AnyValue)
    }
}

/// One step of the chain: `from` to `to` (`to > from`). `header` and `body` rewrite the two
/// parts of the save; a step with nothing to do for one of them is a no-op. The step does not
/// set the format: the chain sets it to `to` after the step runs.
#[derive(Clone, Copy)]
pub struct Migration {
    pub from: u16,
    pub to: u16,
    pub header: fn(&mut Raw) -> Result<(), String>,
    pub body: fn(&mut Raw) -> Result<(), String>,
}

/// The container migrations the engine ships. `FORMAT` 3 is the first versioned layout, so the
/// chain is empty: a save of any other format is refused until a step is added here.
pub const MIGRATIONS: &[Migration] = &[];

/// The header's format field, read from its tree.
pub fn format_of(header: &Raw) -> Result<u16, SaveError> {
    match header.get("format") {
        Some(Raw::UInt(v)) => {
            u16::try_from(*v).map_err(|_| SaveError::Header("format is out of range".into()))
        }
        _ => Err(SaveError::Header("the header has no format".into())),
    }
}

/// Walks the chain from `format` up to `FORMAT`. Every step runs on the header; the body runs
/// only when `body` is given. A format with no step (or a step that does not move forward, or
/// a format newer than this engine) is `UnsupportedFormat`, reported with the save's own format.
pub fn upgrade(
    chain: &[Migration],
    format: u16,
    header: &mut Raw,
    mut body: Option<&mut Raw>,
) -> Result<(), SaveError> {
    let mut at = format;
    while at != FORMAT {
        let step = chain
            .iter()
            .find(|m| m.from == at && m.to > at && m.to <= FORMAT)
            .ok_or(SaveError::UnsupportedFormat(format))?;
        (step.header)(header).map_err(SaveError::Migration)?;
        if let Some(body) = body.as_deref_mut() {
            (step.body)(body).map_err(SaveError::Migration)?;
        }
        at = step.to;
        let field = header
            .get_mut("format")
            .ok_or_else(|| SaveError::Header("the header has no format".into()))?;
        *field = Raw::UInt(u64::from(at));
    }
    Ok(())
}
