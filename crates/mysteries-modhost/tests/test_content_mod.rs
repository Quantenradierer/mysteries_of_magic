//! `data/test-content` loads like any mod through the public loader (T-021, NFR-02 groundwork).
//! Neutral test content only (docs/tickets/README.md, Content rule).

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;

use mysteries_modhost::{build_content, freeze, load_mods, ModSource, Record};

use crate::common::{engine, read_mod_dir};

fn test_content_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content")
}

/// The test mod as a loader source, exactly as the pipeline receives any mod.
fn source() -> ModSource {
    ModSource {
        label: "data/test-content".into(),
        files: read_mod_dir(&test_content_dir()),
    }
}

#[test]
fn loads_and_freezes_with_no_errors() {
    let loaded = load_mods(vec![source()], &engine()).expect("test content loads");
    assert_eq!(loaded.len(), 1);
    let content = build_content(&loaded).expect("records parse and intern");
    freeze(content).expect("references, cycles and expressions check");
}

/// Record counts read straight from the test content directory, not from the loader: the
/// count per `kind` and the total. Each content file is a JSON array of records.
struct DirCounts {
    by_kind: BTreeMap<String, usize>,
    total: usize,
}

fn dir_counts() -> DirCounts {
    let mut by_kind: BTreeMap<String, usize> = BTreeMap::new();
    let mut total = 0;
    for (path, bytes) in source().files {
        if !(path.starts_with("content/") && path.ends_with(".json")) {
            continue;
        }
        let records: Vec<serde_json::Value> =
            serde_json::from_slice(&bytes).expect("content file is a JSON array");
        for record in records {
            let kind = record["kind"].as_str().expect("record has a kind");
            *by_kind.entry(kind.to_owned()).or_default() += 1;
            total += 1;
        }
    }
    assert!(total > 0, "test content directory has records");
    DirCounts { by_kind, total }
}

#[test]
fn record_counts_by_kind() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let mut counts: BTreeMap<String, usize> = BTreeMap::new();
    for entry in content.entries() {
        *counts.entry(entry.record.kind().to_owned()).or_default() += 1;
    }
    let expected = dir_counts();
    assert_eq!(counts, expected.by_kind);
    assert_eq!(content.entries().len(), expected.total);
    assert_eq!(content.names().len(), expected.total);
}

/// The loader's names are the IDs in the directory, sorted and unique, each in the `test:`
/// namespace under its own kind (`test:<kind>/...`). Read from the files like `record_counts_by_kind`
/// (T-442: a hard-coded list of every ID broke on each new test record).
#[test]
fn ids_are_the_generic_test_ids() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let mut expected: Vec<String> = Vec::new();
    for (path, bytes) in source().files {
        if !(path.starts_with("content/") && path.ends_with(".json")) {
            continue;
        }
        let records: Vec<serde_json::Value> =
            serde_json::from_slice(&bytes).expect("content file is a JSON array");
        for record in records {
            let kind = record["kind"].as_str().expect("record has a kind");
            let id = record["id"].as_str().expect("record has an id");
            assert!(
                id.starts_with(&format!("test:{kind}/")),
                "{id} is not a generic test ID of kind {kind}"
            );
            expected.push(id.to_owned());
        }
    }
    expected.sort();
    let unique = expected.len();
    expected.dedup();
    assert_eq!(expected.len(), unique, "an ID appears twice");
    assert_eq!(content.names(), expected.as_slice());
    // Ids other tests and the scenarios rely on.
    for id in [
        "test:unit/spearman",
        "test:building/barracks",
        "test:terrain/plain",
    ] {
        assert!(content.get(id).is_some(), "{id} is missing");
    }
}

#[test]
fn land_terrain_move_costs() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let cost = |id: &str| match &content.get(id).expect("terrain exists").record {
        Record::Terrain(t) => t.move_cost,
        other => panic!("{id} is not terrain: {other:?}"),
    };
    assert_eq!(cost("test:terrain/plain"), 1);
    assert_eq!(cost("test:terrain/forest"), 2);
    assert_eq!(cost("test:terrain/mountain"), 3);
}

/// Every content record names its text by catalogue keys (architecture §11, T-042b): `nameKey` and
/// `descKey` are present and resolve in the English catalogue `packages/i18n/en.json`.
#[test]
fn every_record_names_its_catalogue_keys() {
    let catalogue_path =
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../packages/i18n/en.json");
    let catalogue: BTreeMap<String, String> =
        serde_json::from_str(&fs::read_to_string(&catalogue_path).expect("read en.json"))
            .expect("en.json is a JSON object of strings");
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let mut seen = 0;
    for m in &loaded {
        for file in &m.content {
            for item in file.value.as_array().expect("array of records") {
                for field in ["nameKey", "descKey"] {
                    let key = item
                        .get(field)
                        .and_then(|v| v.as_str())
                        .unwrap_or_else(|| panic!("{} has no {field}", item));
                    assert!(
                        catalogue.contains_key(key),
                        "{field} {key} of {} is not in en.json",
                        item
                    );
                }
                seen += 1;
            }
        }
    }
    assert_eq!(seen, dir_counts().total);
}
