//! Content record types for the first slice (architecture §5 "Content as data"): `unit`, `race`,
//! `building`, `terrain` and `ruleConstants`. Every record is a JSON object whose `kind` names its
//! type. The other kinds arrive with the tickets that need them.
//!
//! Field names are camelCase in JSON. Unknown members are refused. Values are neutral test
//! content only until ADR-0004 is accepted.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use schemars::JsonSchema;
use serde::Deserialize;

/// Where a record's values came from. Neutral test content says `source: "test"`.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields)]
pub struct Provenance {
    pub source: String,
    #[serde(default)]
    pub note: Option<String>,
}

/// One content record. The `kind` member selects the type.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Record {
    Unit(Unit),
    Race(Race),
    Building(Building),
    Terrain(Terrain),
    RuleConstants(RuleConstants),
}

impl Record {
    /// The kind name as it appears in JSON.
    pub fn kind(&self) -> &'static str {
        match self {
            Record::Unit(_) => "unit",
            Record::Race(_) => "race",
            Record::Building(_) => "building",
            Record::Terrain(_) => "terrain",
            Record::RuleConstants(_) => "ruleConstants",
        }
    }

    /// The namespaced ID, `namespace:kind/name`.
    pub fn id(&self) -> &str {
        match self {
            Record::Unit(r) => &r.id,
            Record::Race(r) => &r.id,
            Record::Building(r) => &r.id,
            Record::Terrain(r) => &r.id,
            Record::RuleConstants(r) => &r.id,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Unit {
    pub id: String,
    /// Where the values came from (ADR-0360). Optional for old content; test content sets `"test"`.
    #[serde(default)]
    pub provenance: Option<Provenance>,
    pub cost: u32,
    pub moves: u16,
    /// A `race` ID.
    pub race: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Race {
    pub id: String,
    /// Where the values came from (ADR-0360). Optional for old content; test content sets `"test"`.
    #[serde(default)]
    pub provenance: Option<Provenance>,
    pub hire_cost: u32,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Building {
    pub id: String,
    /// Where the values came from (ADR-0360). Optional for old content; test content sets `"test"`.
    #[serde(default)]
    pub provenance: Option<Provenance>,
    pub cost: u32,
    /// `building` IDs that must exist first.
    #[serde(default)]
    pub requires: Vec<String>,
    /// A boolean expression over `BUILDING_CONTEXT` (ADR-0201). Absent means always true.
    #[serde(default)]
    pub condition: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Terrain {
    pub id: String,
    /// Where the values came from (ADR-0360). Optional for old content; test content sets `"test"`.
    #[serde(default)]
    pub provenance: Option<Provenance>,
    pub move_cost: u16,
}

/// A table of named integer constants, such as step tables or quirk flags (0 or 1).
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, JsonSchema)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct RuleConstants {
    pub id: String,
    /// Where the values came from (ADR-0360). Optional for old content; test content sets `"test"`.
    #[serde(default)]
    pub provenance: Option<Provenance>,
    pub values: BTreeMap<String, i64>,
}

/// The schema files committed under `data/schemas/1/`: the union of all records, then one per type.
/// Generated from the Rust types, so a changed type without a regenerated file fails the drift test.
pub fn schema_files() -> Vec<(&'static str, String)> {
    fn text<T: JsonSchema>() -> String {
        let schema = schemars::schema_for!(T);
        let mut out = serde_json::to_string_pretty(&schema).expect("schema serialises");
        out.push('\n');
        out
    }
    alloc::vec![
        ("record.json", text::<Record>()),
        ("unit.json", text::<Unit>()),
        ("race.json", text::<Race>()),
        ("building.json", text::<Building>()),
        ("terrain.json", text::<Terrain>()),
        ("ruleConstants.json", text::<RuleConstants>()),
    ]
}
