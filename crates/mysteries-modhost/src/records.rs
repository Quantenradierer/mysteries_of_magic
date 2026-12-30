//! Typed content records and their canonical interning (architecture §6, "Versioned schema" and
//! "Validator"). Each content file is a JSON array of records. Every load error names the mod, the
//! file and the JSON path, for example `[0].cost`.
//!
//! Interning gives each ID a `u16` index in sorted string order. The indices depend only on the set
//! of IDs, never on file or mod order, so permuted inputs give equal `Content` values.

use alloc::collections::BTreeMap;
use alloc::format;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::content::{Record, TurnPhase};
use crate::error::ModError;
use crate::migrate::migrate_content;
use crate::pipeline::LoadedMod;

/// One record with its place in the load: where it came from and its interned index.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Entry {
    pub id: u16,
    pub source: String,
    pub mod_id: String,
    pub file: String,
    /// Position of the record in its file (the `[i]` of its JSON path).
    pub index: usize,
    pub record: Record,
}

/// Every record of every loaded mod. `names` holds each ID; `names[i]` is the ID with index `i`.
/// `entries` is in index order.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Content {
    names: Vec<String>,
    entries: Vec<Entry>,
}

impl Content {
    /// All IDs, sorted. The index of an ID is its position here.
    pub fn names(&self) -> &[String] {
        &self.names
    }

    /// Records in index order.
    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }

    /// The entry with this ID, if it exists.
    pub fn get(&self, id: &str) -> Option<&Entry> {
        self.index_of(id)
            .and_then(|i| self.entries.get(usize::from(i)))
    }

    /// The interned index of an ID, if it exists.
    pub fn index_of(&self, id: &str) -> Option<u16> {
        self.names
            .binary_search_by(|name| name.as_str().cmp(id))
            .ok()
            .and_then(|i| u16::try_from(i).ok())
    }
}

/// Parse every content file of every mod, check each ID, reject duplicates and intern the IDs.
/// `mods` must be in load order (as `load_mods` returns them).
pub fn build_content(mods: &[LoadedMod]) -> Result<Content, ModError> {
    // ID -> the definition that owns it (first in load order wins; a second one is an error).
    let mut by_id: BTreeMap<String, Entry> = BTreeMap::new();
    for m in mods {
        for file in &m.content {
            let fail = |path: String, reason: String| ModError::Record {
                source: m.source.clone(),
                mod_id: m.manifest.id.clone(),
                file: file.path.clone(),
                path,
                reason,
            };
            let Some(items) = file.value.as_array() else {
                return Err(fail(String::new(), "expected an array of records".into()));
            };
            for (i, item) in items.iter().enumerate() {
                let at = format!("[{i}]");
                let record = parse_record(item)
                    .map_err(|(inner, reason)| fail(join(&at, &inner), reason))?;
                if let Err(reason) = check_id(record.id(), record.kind()) {
                    return Err(fail(format!("{at}.id"), reason));
                }
                if let Some(first) = by_id.get(record.id()) {
                    let reason = format!(
                        "ID already defined by mod {} in {}",
                        first.mod_id, first.file
                    );
                    return Err(fail(format!("{at}.id"), reason));
                }
                let id = record.id().to_string();
                by_id.insert(
                    id,
                    Entry {
                        id: 0,
                        source: m.source.clone(),
                        mod_id: m.manifest.id.clone(),
                        file: file.path.clone(),
                        index: i,
                        record,
                    },
                );
            }
        }
    }

    if by_id.len() > usize::from(u16::MAX) + 1 {
        return Err(ModError::TooManyIds { count: by_id.len() });
    }
    let mut names = Vec::with_capacity(by_id.len());
    let mut entries = Vec::with_capacity(by_id.len());
    for (i, (name, mut entry)) in by_id.into_iter().enumerate() {
        // The count check above keeps every index inside u16.
        entry.id = u16::try_from(i).unwrap_or(u16::MAX);
        names.push(name);
        entries.push(entry);
    }
    Ok(Content { names, entries })
}

/// Builds content from rows that are already merged (T-803): the content records the page holds
/// after its mod load, flattened into one list. It parses and interns like `build_content`, but
/// runs no load pipeline, so a module without the loader (the browser game module) can assemble
/// the Core runtime from them. `schema_version` is the version the rows are written in. The checks of `freeze` are not run: the page's rows came
/// through the loader and its validator. An invalid or duplicate row is the error.
pub fn build_content_from_rows(rows: &[Value], schema_version: u32) -> Result<Content, ModError> {
    // Rows of an older schema version are upgraded as the loader does (T-121).
    let mut upgraded = Value::Array(rows.to_vec());
    migrate_content(&mut upgraded, schema_version).map_err(|(i, reason)| ModError::Record {
        source: String::new(),
        mod_id: String::new(),
        file: "rows".into(),
        path: format!("[{i}]"),
        reason,
    })?;
    let rows: &[Value] = upgraded.as_array().map_or(&[], Vec::as_slice);
    let mut by_id: BTreeMap<String, Entry> = BTreeMap::new();
    for (i, item) in rows.iter().enumerate() {
        let fail = |path: String, reason: String| ModError::Record {
            source: String::new(),
            mod_id: String::new(),
            file: "rows".into(),
            path,
            reason,
        };
        let at = format!("[{i}]");
        let record =
            parse_record(item).map_err(|(inner, reason)| fail(join(&at, &inner), reason))?;
        if let Err(reason) = check_id(record.id(), record.kind()) {
            return Err(fail(format!("{at}.id"), reason));
        }
        if by_id.contains_key(record.id()) {
            return Err(fail(format!("{at}.id"), "ID already defined".into()));
        }
        by_id.insert(
            record.id().to_string(),
            Entry {
                id: 0,
                source: String::new(),
                mod_id: String::new(),
                file: "rows".into(),
                index: i,
                record,
            },
        );
    }
    if by_id.len() > usize::from(u16::MAX) + 1 {
        return Err(ModError::TooManyIds { count: by_id.len() });
    }
    let mut names = Vec::with_capacity(by_id.len());
    let mut entries = Vec::with_capacity(by_id.len());
    for (i, (name, mut entry)) in by_id.into_iter().enumerate() {
        entry.id = u16::try_from(i).unwrap_or(u16::MAX);
        names.push(name);
        entries.push(entry);
    }
    Ok(Content { names, entries })
}

/// The turn pipeline's phases, split into the base list (phases with no anchor) and the mod phases
/// (phases with `before` or `after`). Both keep the content's canonical order: records by ID, then
/// the order inside each record. Load order never matters, so the same mods give the same
/// pipeline in any input order. `mysteries-session` builds the pipeline from this.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct TurnPipelineInput {
    pub base: Vec<TurnPhase>,
    pub mods: Vec<TurnPhase>,
}

/// Collects every `turnPipeline` record's phases from the content.
pub fn turn_pipeline_phases(content: &Content) -> TurnPipelineInput {
    let mut input = TurnPipelineInput::default();
    for entry in content.entries() {
        let Record::TurnPipeline(pipeline) = &entry.record else {
            continue;
        };
        for phase in &pipeline.phases {
            if phase.before.is_none() && phase.after.is_none() {
                input.base.push(phase.clone());
            } else {
                input.mods.push(phase.clone());
            }
        }
    }
    input
}

/// Parse one record. The `kind` member picks the struct; the struct is then read with path
/// tracking. (Serde's internally tagged enums buffer their content, which drops the path, so the
/// tag is taken out first.) Errors give the path inside the record and the reason.
pub(crate) fn parse_record(item: &Value) -> Result<Record, (String, String)> {
    let at_root = |reason: &str| (String::new(), reason.to_string());
    let Some(object) = item.as_object() else {
        return Err(at_root("expected an object"));
    };
    let kind = match object.get("kind").and_then(Value::as_str) {
        Some(kind) => kind,
        None => return Err(("kind".to_string(), "expected a kind name".to_string())),
    };
    let mut body = object.clone();
    body.remove("kind");
    let body = Value::Object(body);
    fn read<T: DeserializeOwned>(body: Value) -> Result<T, (String, String)> {
        serde_path_to_error::deserialize(body)
            .map_err(|e| (e.path().to_string(), e.inner().to_string()))
    }
    Ok(match kind {
        "unit" => Record::Unit(read(body)?),
        "race" => Record::Race(read(body)?),
        "building" => Record::Building(read(body)?),
        "terrain" => Record::Terrain(read(body)?),
        "ruleConstants" => Record::RuleConstants(read(body)?),
        "turnPipeline" => Record::TurnPipeline(read(body)?),
        "startingCity" => Record::StartingCity(read(body)?),
        "aiProfile" => Record::AiProfile(read(body)?),
        "difficulty" => Record::Difficulty(read(body)?),
        "banner" => Record::Banner(read(body)?),
        "realm" => Record::Realm(read(body)?),
        "wizardTrait" => Record::WizardTrait(read(body)?),
        "wizardPreset" => Record::WizardPreset(read(body)?),
        "site" => Record::Site(read(body)?),
        "spell" => Record::Spell(read(body)?),
        "spellRanks" => Record::SpellRanks(read(body)?),
        "special" => Record::Special(read(body)?),
        "ability" => Record::Ability(read(body)?),
        "experienceTable" => Record::ExperienceTable(read(body)?),
        "event" => Record::Event(read(body)?),
        "itemType" => Record::ItemType(read(body)?),
        "itemPower" => Record::ItemPower(read(body)?),
        "prefabItem" => Record::PrefabItem(read(body)?),
        "cityNames" => Record::CityNames(read(body)?),
        other => return Err(("kind".to_string(), format!("unknown kind {other:?}"))),
    })
}

/// Join a record's position and the path inside it. The root path is empty.
fn join(at: &str, inner: &str) -> String {
    if inner.is_empty() || inner == "." {
        at.to_string()
    } else {
        format!("{at}.{inner}")
    }
}

/// `namespace:kind/name`: lowercase namespace and name (letters, digits, `-`, `_`), and a kind
/// that matches the record.
fn check_id(id: &str, kind: &str) -> Result<(), String> {
    let shape = || format!("ID {id:?} must be namespace:{kind}/name");
    let (namespace, rest) = id.split_once(':').ok_or_else(shape)?;
    let (id_kind, name) = rest.split_once('/').ok_or_else(shape)?;
    let word = |s: &str| {
        !s.is_empty()
            && s.bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_')
    };
    if !word(namespace) || !word(name) || id_kind != kind {
        return Err(shape());
    }
    Ok(())
}
