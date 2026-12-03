//! `data/test-content` loads like any mod through the public loader (T-021, NFR-02 groundwork).
//! Neutral test content only (docs/tickets/README.md, Content rule).

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use mom_modhost::{build_content, freeze, load_mods, ModFiles, ModSource, Record};
use semver::Version;

/// Read every file under `data/test-content` into a mod file map, keyed by relative path.
fn read_mod_dir(dir: &Path) -> ModFiles {
    fn walk(root: &Path, dir: &Path, out: &mut ModFiles) {
        for entry in fs::read_dir(dir).expect("read mod dir") {
            let path = entry.expect("dir entry").path();
            if path.is_dir() {
                walk(root, &path, out);
            } else {
                let rel = path.strip_prefix(root).expect("under root");
                let key = rel.to_string_lossy().replace('\\', "/");
                out.insert(key, fs::read(&path).expect("read file"));
            }
        }
    }
    let mut out = ModFiles::new();
    walk(dir, dir, &mut out);
    out
}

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

fn engine() -> Version {
    Version::new(1, 2, 0)
}

#[test]
fn loads_and_freezes_with_no_errors() {
    let loaded = load_mods(vec![source()], &engine()).expect("test content loads");
    assert_eq!(loaded.len(), 1);
    let content = build_content(&loaded).expect("records parse and intern");
    freeze(content).expect("references, cycles and expressions check");
}

#[test]
fn record_counts_by_kind() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let mut counts: BTreeMap<&str, usize> = BTreeMap::new();
    for entry in content.entries() {
        *counts.entry(entry.record.kind()).or_default() += 1;
    }
    assert_eq!(counts.get("race"), Some(&1));
    assert_eq!(counts.get("unit"), Some(&2));
    assert_eq!(counts.get("building"), Some(&3));
    assert_eq!(counts.get("terrain"), Some(&4));
    assert_eq!(counts.get("ruleConstants"), Some(&1));
    assert_eq!(counts.get("turnPipeline"), Some(&1));
    assert_eq!(content.names().len(), 12);
}

#[test]
fn ids_are_the_generic_test_ids() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let expected = [
        "test:building/barracks",
        "test:building/granary",
        "test:building/market",
        "test:race/plainsfolk",
        "test:ruleConstants/core",
        "test:terrain/forest",
        "test:terrain/mountain",
        "test:terrain/ocean",
        "test:terrain/plain",
        "test:turnPipeline/classic",
        "test:unit/spearman",
        "test:unit/swordsman",
    ];
    assert_eq!(content.names(), expected.map(String::from));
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

#[test]
fn every_record_carries_test_provenance() {
    let loaded = load_mods(vec![source()], &engine()).expect("loads");
    let mut seen = 0;
    for m in &loaded {
        for file in &m.content {
            for item in file.value.as_array().expect("array of records") {
                let source = item
                    .pointer("/provenance/source")
                    .and_then(|v| v.as_str())
                    .unwrap_or_else(|| panic!("{} has no provenance.source", item));
                assert_eq!(source, "test");
                seen += 1;
            }
        }
    }
    assert_eq!(seen, 12);
}
