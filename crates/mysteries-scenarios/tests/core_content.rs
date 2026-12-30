//! `data/core-content` loads through the public loader on its own, with no errors, and every
//! This is the pattern each later Core content ticket follows.

use std::fs;
use std::path::{Path, PathBuf};

use mysteries_modhost::{build_content, freeze, load_mods, ModFiles, ModSource};
use semver::Version;

fn core_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content")
}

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

fn core_source() -> ModSource {
    let dir = core_dir();
    let mut files = ModFiles::new();
    walk(&dir, &dir, &mut files);
    ModSource {
        label: "data/core-content".into(),
        files,
    }
}

#[test]
fn core_content_loads_through_the_public_loader_with_no_errors() {
    let engine = Version::new(1, 0, 0);
    let loaded = load_mods(vec![core_source()], &engine).expect("core-content loads");
    assert_eq!(loaded.len(), 1);
    assert_eq!(loaded[0].manifest.id, "core-content");
    assert_eq!(loaded[0].manifest.version, Version::new(1, 0, 0));
    let content = build_content(&loaded).expect("records parse and intern");
    freeze(content).expect("references, cycles and expressions check");
}

#[test]
fn every_record_has_a_conforming_id() {
    let mut checked = 0;
    for (path, bytes) in core_source().files {
        if !(path.starts_with("content/") && path.ends_with(".json")) {
            continue;
        }
        let records: Vec<serde_json::Value> =
            serde_json::from_slice(&bytes).unwrap_or_else(|e| panic!("{path}: {e}"));
        for record in records {
            let id = record["id"]
                .as_str()
                .unwrap_or_else(|| panic!("{path}: no id"));
            let _kind = record["kind"]
                .as_str()
                .unwrap_or_else(|| panic!("{path}: no kind"));
            let (id_kind, slug) = id
                .strip_prefix("core:")
                .and_then(|rest| rest.split_once('/'))
                .unwrap_or_else(|| panic!("{path}: {id} is not core:<kind>/<slug>"));
            assert!(
                slug.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                    && !slug.is_empty(),
                "{path}: slug of {id} is not lower-case ASCII joined by '-'"
            );
            assert!(!id_kind.is_empty(), "{path}: {id} has no kind segment");
            checked += 1;
        }
    }
    assert!(checked > 0, "core-content has records");
}

#[test]
fn counter_magic_and_its_realm_are_wired_from_the_content() {
    // `content_ruleset` reads the test content's rule constants and terrain, so the Counter Magic
    // record and its realm load in a small mod on top of the test content, with the Core
    // records' IDs and values.
    let test_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/test-content");
    let mut test_files = ModFiles::new();
    walk(&test_dir, &test_dir, &mut test_files);
    let manifest = r#"{"id":"counter-magic-test","version":"0.1.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"],"dependsOn":{"test-content":"^0.1.0"}}"#;
    let records = r#"[
      {"kind":"realm","id":"core:realm/sorcery","nameKey":"core/realm/sorcery","descKey":"core/realm/sorcery/desc"},
      {"kind":"spell","id":"core:spell/counter-magic","nameKey":"core/spell/counter-magic","descKey":"core/spell/counter-magic/desc","realm":"core:realm/sorcery","rarity":"common","category":"combat enchantment","combatCost":10,"effects":[]}
    ]"#;
    let mut mod_files = ModFiles::new();
    mod_files.insert("mod.json".into(), manifest.as_bytes().to_vec());
    mod_files.insert(
        "content/counter-magic.json".into(),
        records.as_bytes().to_vec(),
    );
    let engine = Version::new(1, 0, 0);
    let loaded = load_mods(
        vec![
            ModSource {
                label: "data/test-content".into(),
                files: test_files,
            },
            ModSource {
                label: "counter-magic-test".into(),
                files: mod_files,
            },
        ],
        &engine,
    )
    .expect("content loads");
    let content = build_content(&loaded).expect("records parse and intern");
    let ruleset = mysteries_scenarios::content_ruleset(&content);
    assert_eq!(ruleset.counter_magic_record, "core:spell/counter-magic");
    assert_eq!(
        ruleset
            .combat_spell_costs
            .get("core:spell/counter-magic"),
        Some(&10)
    );
    // The realm ordinal is the realm's index among the realm records, in content order.
    let realms: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            mysteries_modhost::content::Record::Realm(r) => Some(r.id.as_str()),
            _ => None,
        })
        .collect();
    let ordinal = realms
        .iter()
        .position(|r| *r == "core:realm/sorcery")
        .unwrap();
    assert_eq!(
        ruleset.spell_realms.get("core:spell/counter-magic"),
        Some(&(ordinal as i64))
    );
}
