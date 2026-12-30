//! Schema versions and migrations (T-121, architecture §6 "Versioned schema"): a mod written for an
//! older schema loads under the current one, and a mod for a newer schema is refused.

use mysteries_modhost::migrate::CURRENT_SCHEMA_VERSION;
use mysteries_modhost::{build_content, Content, ModError, ModSource, Record};

use crate::common::run;

/// A one-file mod: a difficulty record, written for `schema_version`, with the given record body.
fn difficulty_mod(schema_version: u32, record: &str) -> ModSource {
    let manifest = format!(
        r#"{{"id":"migrate-test","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":{schema_version},"content":["content/*.json"]}}"#
    );
    let mut files = mysteries_modhost::ModFiles::new();
    files.insert("mod.json".into(), manifest.into_bytes());
    files.insert(
        "content/setup.json".into(),
        format!("[{record}]").into_bytes(),
    );
    ModSource {
        label: "migrate-test".into(),
        files,
    }
}

fn load(source: ModSource) -> Result<Content, ModError> {
    let mods = run(vec![source])?;
    build_content(&mods)
}

fn outpost_pct(content: &Content, id: &str) -> Option<i64> {
    match &content.get(id).expect("record exists").record {
        Record::Difficulty(d) => d.outpost_pct,
        other => panic!("expected a difficulty record, got {other:?}"),
    }
}

#[test]
fn the_current_schema_version_is_two() {
    assert_eq!(CURRENT_SCHEMA_VERSION, 2);
}

#[test]
fn a_schema_one_mod_loads_under_schema_two_with_the_renamed_field() {
    let v1 = r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100,"outpostPct":150}"#;
    let content = load(difficulty_mod(1, v1)).expect("schema 1 mod loads");
    assert_eq!(outpost_pct(&content, "migrate:difficulty/easy"), Some(150));
}

#[test]
fn a_schema_two_mod_loads_with_the_new_name_unchanged() {
    let v2 = r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100,"outpostPercent":150}"#;
    let content = load(difficulty_mod(2, v2)).expect("schema 2 mod loads");
    assert_eq!(outpost_pct(&content, "migrate:difficulty/easy"), Some(150));
}

#[test]
fn a_schema_one_record_with_both_names_is_refused_at_its_path() {
    let both = r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100,"outpostPct":150,"outpostPercent":150}"#;
    match load(difficulty_mod(1, both)) {
        Err(ModError::Record { path, reason, .. }) => {
            assert_eq!(path, "[0]");
            assert!(reason.contains("outpostPercent"), "reason: {reason}");
        }
        other => panic!("expected a record error, got {other:?}"),
    }
}

#[test]
fn a_schema_one_record_without_the_optional_field_still_loads() {
    let v1 = r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100}"#;
    let content = load(difficulty_mod(1, v1)).expect("schema 1 mod loads");
    assert_eq!(outpost_pct(&content, "migrate:difficulty/easy"), None);
}

#[test]
fn a_mod_for_a_newer_schema_is_refused_by_its_manifest() {
    let v3 = r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100}"#;
    match load(difficulty_mod(3, v3)) {
        Err(ModError::Manifest { message, .. }) => {
            assert!(message.contains("schemaVersion 3"), "message: {message}");
        }
        other => panic!("expected a manifest error, got {other:?}"),
    }
}

#[test]
fn schema_zero_is_refused_by_its_manifest() {
    let rec =
        r#"{"kind":"difficulty","id":"migrate:difficulty/easy","index":1,"startingGold":100}"#;
    assert!(matches!(
        load(difficulty_mod(0, rec)),
        Err(ModError::Manifest { .. })
    ));
}
