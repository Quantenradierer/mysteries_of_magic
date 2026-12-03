//! Delete entries (architecture §6, "Patch semantics, load order and conflicts"; ADR-0450): a record
//! is removed only when no record of the patched content still refers to it. Neutral test content
//! only (docs/tickets/README.md, Content rule).

use mom_modhost::{
    apply_patches, build_content, load_mods, LoadedMod, ModError, ModFiles, ModSource,
};
use semver::Version;

/// Two races and a unit of the first one. The unit is at index 2 of `content/units.json`.
const UNITS: &str = r#"[
  {"kind":"race","id":"test:race/folk","hireCost":3},
  {"kind":"race","id":"test:race/other","hireCost":4},
  {"kind":"unit","id":"test:unit/spear","cost":10,"moves":1,"race":"test:race/folk"}
]"#;

fn engine() -> Version {
    Version::new(1, 2, 0)
}

/// A mod's files: its manifest with the given extra members, plus `files`.
fn mod_files(id: &str, extra: &str, files: &[(&str, &str)]) -> ModFiles {
    let manifest = format!(
        r#"{{"id":"{id}","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"content":["content/**/*.json"],"patches":["patches/*.json"]{extra}}}"#
    );
    let mut out = ModFiles::new();
    out.insert("mod.json".into(), manifest.into_bytes());
    for (path, body) in files {
        out.insert((*path).into(), body.as_bytes().to_vec());
    }
    out
}

fn alpha() -> ModSource {
    ModSource {
        label: "alpha-folder".into(),
        files: mod_files("alpha", "", &[("content/units.json", UNITS)]),
    }
}

/// A mod after `after` that carries `patch` as `patches/fix.json`.
fn after(id: &str, after: &str, patch: &str) -> ModSource {
    ModSource {
        label: format!("{id}-folder"),
        files: mod_files(
            id,
            &format!(r#","dependsOn":{{"{after}":"^1.0.0"}}"#),
            &[("patches/fix.json", patch)],
        ),
    }
}

/// Load and patch; the caller sees the patched mods, or the first error.
fn run(sources: Vec<ModSource>) -> Result<Vec<LoadedMod>, ModError> {
    let mut mods = load_mods(sources, &engine())?;
    apply_patches(&mut mods)?;
    Ok(mods)
}

/// The patch error of a failed run: its entry index and reason.
fn patch_error(err: ModError) -> (usize, String) {
    match err {
        ModError::Patch { entry, reason, .. } => (entry, reason),
        other => panic!("expected a patch error, got {other:?}"),
    }
}

#[test]
fn delete_of_an_unreferenced_record_succeeds() {
    let patch = r#"[{ "target": "test:unit/spear", "delete": true }]"#;
    let mods = run(vec![alpha(), after("beta", "alpha", patch)]).expect("delete applies");
    let content = build_content(&mods).expect("validates");
    assert!(content.get("test:unit/spear").is_none());
    assert!(content.get("test:race/folk").is_some());
}

#[test]
fn delete_of_a_referenced_record_is_refused_with_its_referrers() {
    let patch = r#"[{ "target": "test:race/folk", "delete": true }]"#;
    let (entry, reason) =
        patch_error(run(vec![alpha(), after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(entry, 0);
    assert_eq!(
        reason,
        "test:race/folk: referenced by test:unit/spear at content/units.json [2].race"
    );
}

#[test]
fn every_referrer_and_its_path_is_named() {
    let units = r#"[
      {"kind":"race","id":"test:race/folk","hireCost":3},
      {"kind":"unit","id":"test:unit/spear","cost":10,"moves":1,"race":"test:race/folk"},
      {"kind":"unit","id":"test:unit/pike","cost":5,"moves":1,"race":"test:race/folk"}
    ]"#;
    let first = ModSource {
        label: "alpha-folder".into(),
        files: mod_files("alpha", "", &[("content/units.json", units)]),
    };
    let patch = r#"[{ "target": "test:race/folk", "delete": true }]"#;
    let (_, reason) = patch_error(run(vec![first, after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(
        reason,
        "test:race/folk: referenced by test:unit/spear at content/units.json [1].race; \
         test:unit/pike at content/units.json [2].race"
    );
}

#[test]
fn delete_with_the_reference_removed_in_the_same_set_succeeds() {
    let patch = r#"[
        { "target": "test:unit/spear", "merge": { "race": "test:race/other" } },
        { "target": "test:race/folk", "delete": true }
    ]"#;
    let mods = run(vec![alpha(), after("beta", "alpha", patch)]).expect("delete applies");
    let content = build_content(&mods).expect("validates");
    assert!(content.get("test:race/folk").is_none());
    assert!(content.get("test:unit/spear").is_some());
}

#[test]
fn reference_removed_by_a_later_mod_in_load_order_counts() {
    let delete = r#"[{ "target": "test:race/folk", "delete": true }]"#;
    let fix = r#"[{ "target": "test:unit/spear", "merge": { "race": "test:race/other" } }]"#;
    let mods = run(vec![
        alpha(),
        after("beta", "alpha", delete),
        after("gamma", "beta", fix),
    ])
    .expect("delete applies");
    let content = build_content(&mods).expect("validates");
    assert!(content.get("test:race/folk").is_none());
}

#[test]
fn deleting_a_referrer_with_its_target_succeeds() {
    let patch = r#"[
        { "target": "test:unit/spear", "delete": true },
        { "target": "test:race/folk", "delete": true }
    ]"#;
    let mods = run(vec![alpha(), after("beta", "alpha", patch)]).expect("deletes apply");
    let content = build_content(&mods).expect("validates");
    assert!(content.get("test:unit/spear").is_none());
    assert!(content.get("test:race/folk").is_none());
}

#[test]
fn delete_of_a_missing_target_is_an_error() {
    let patch = r#"[{ "target": "test:unit/ghost", "delete": true }]"#;
    let (entry, reason) =
        patch_error(run(vec![alpha(), after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(entry, 0);
    assert_eq!(reason, "test:unit/ghost: no record has this ID");
}

#[test]
fn a_deleted_id_cannot_be_patched_or_added_again() {
    let patch = r#"[
        { "target": "test:race/other", "delete": true },
        { "target": "test:race/other", "merge": { "hireCost": 5 } }
    ]"#;
    let (entry, reason) =
        patch_error(run(vec![alpha(), after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(entry, 1);
    assert_eq!(reason, "test:race/other: no record has this ID");

    let patch = r#"[
        { "target": "test:race/other", "delete": true },
        { "add": { "kind": "race", "id": "test:race/other", "hireCost": 4 } }
    ]"#;
    let (entry, reason) =
        patch_error(run(vec![alpha(), after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(entry, 1);
    assert_eq!(reason, "test:race/other: the ID is already defined");
}

#[test]
fn a_delete_must_be_exactly_true() {
    let patch = r#"[{ "target": "test:race/other", "delete": false }]"#;
    let (entry, _) = patch_error(run(vec![alpha(), after("beta", "alpha", patch)]).unwrap_err());
    assert_eq!(entry, 0);
}
