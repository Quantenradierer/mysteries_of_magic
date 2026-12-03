//! Content records: typed parse with JSON paths, ID shape, and canonical interning (T-019).
//! Neutral test content only (docs/tickets/README.md, Content rule).

use mom_modhost::{build_content, load_mods, ModError, ModFiles, ModSource};
use semver::Version;

fn engine() -> Version {
    Version::new(1, 2, 0)
}

fn mod_files(id: &str, files: &[(&str, &str)]) -> ModFiles {
    let manifest = format!(
        r#"{{"id":"{id}","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"]}}"#
    );
    let mut out = ModFiles::new();
    out.insert("mod.json".into(), manifest.into_bytes());
    for (path, body) in files {
        out.insert((*path).into(), body.as_bytes().to_vec());
    }
    out
}

fn source(label: &str, id: &str, files: &[(&str, &str)]) -> ModSource {
    ModSource {
        label: label.into(),
        files: mod_files(id, files),
    }
}

fn build(sources: Vec<ModSource>) -> Result<mom_modhost::Content, ModError> {
    let loaded = load_mods(sources, &engine())?;
    build_content(&loaded)
}

const UNITS: &str = r#"[
  {"kind":"unit","id":"test:unit/spearman","cost":20,"moves":1,"race":"test:race/folk"},
  {"kind":"terrain","id":"test:terrain/plain","moveCost":1}
]"#;

#[test]
fn wrong_field_type_names_mod_file_and_path() {
    let bad =
        r#"[{"kind":"unit","id":"test:unit/a","cost":"twenty","moves":1,"race":"test:race/folk"}]"#;
    let err = build(vec![source(
        "a-folder",
        "alpha",
        &[("content/units.json", bad)],
    )])
    .expect_err("cost must be an integer");
    match err {
        ModError::Record {
            mod_id, file, path, ..
        } => {
            assert_eq!(mod_id, "alpha");
            assert_eq!(file, "content/units.json");
            assert_eq!(path, "[0].cost");
        }
        other => panic!("expected a record error, got {other:?}"),
    }
}

#[test]
fn unknown_field_is_an_error_with_its_path() {
    let bad = r#"[{"kind":"race","id":"test:race/folk","hireCost":3,"colour":"red"}]"#;
    let err = build(vec![source(
        "a-folder",
        "alpha",
        &[("content/races.json", bad)],
    )])
    .expect_err("unknown members are refused");
    let ModError::Record { path, reason, .. } = err else {
        panic!("expected a record error");
    };
    assert_eq!(path, "[0].colour");
    assert!(reason.contains("unknown field"), "reason was {reason:?}");
}

#[test]
fn id_must_name_the_record_kind() {
    let bad =
        r#"[{"kind":"unit","id":"test:race/folk","cost":1,"moves":1,"race":"test:race/folk"}]"#;
    let err = build(vec![source(
        "a-folder",
        "alpha",
        &[("content/units.json", bad)],
    )])
    .expect_err("the ID kind must match the record kind");
    let ModError::Record { path, .. } = err else {
        panic!("expected a record error");
    };
    assert_eq!(path, "[0].id");
}

#[test]
fn duplicate_ids_are_refused() {
    let err = build(vec![
        source("a-folder", "alpha", &[("content/a.json", UNITS)]),
        source(
            "b-folder",
            "beta",
            &[(
                "content/b.json",
                r#"[{"kind":"terrain","id":"test:terrain/plain","moveCost":2}]"#,
            )],
        ),
    ])
    .expect_err("one ID, two definitions");
    let ModError::Record { mod_id, path, .. } = err else {
        panic!("expected a record error");
    };
    assert_eq!(mod_id, "beta");
    assert_eq!(path, "[0].id");
}

#[test]
fn interned_indices_are_identical_for_permuted_file_order() {
    let race = r#"[{"kind":"race","id":"test:race/folk","hireCost":3},{"kind":"race","id":"test:race/hill","hireCost":4}]"#;
    let rules = r#"[{"kind":"ruleConstants","id":"test:ruleConstants/default","values":{"taxSteps":3,"xpStep":2}}]"#;
    let forward = build(vec![
        source(
            "a-folder",
            "alpha",
            &[("content/units.json", UNITS), ("content/races.json", race)],
        ),
        source("b-folder", "beta", &[("content/rules.json", rules)]),
    ])
    .expect("valid content");
    let permuted = build(vec![
        source("b-folder", "beta", &[("content/rules.json", rules)]),
        source(
            "a-folder",
            "alpha",
            &[("content/races.json", race), ("content/units.json", UNITS)],
        ),
    ])
    .expect("valid content");
    assert_eq!(forward, permuted);
    assert_eq!(forward.names().len(), 5);
    assert_eq!(forward.index_of("test:race/folk"), Some(0));
    assert_eq!(forward.index_of("test:race/hill"), Some(1));
    assert_eq!(forward.index_of("test:unit/spearman"), Some(4));
    assert_eq!(forward.index_of("test:unit/missing"), None);
}
