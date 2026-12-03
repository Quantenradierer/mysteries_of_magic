//! Patch files (architecture §6, "Patch semantics, load order and conflicts"; ADR-0410): entries
//! merge, patch or add records, applied in load order before interning, with the conflict report.

use mom_modhost::{
    apply_patches, build_content, load_mods, LoadedMod, ModError, ModFiles, ModSource,
};
use semver::Version;
use serde_json::Value;

const SPEAR: &str =
    r#"[{"kind":"unit","id":"test:unit/spear","cost":10,"moves":1,"race":"test:race/folk"}]"#;

fn engine() -> Version {
    Version::new(1, 2, 0)
}

/// A mod's files: its manifest with the given `dependsOn` member, plus `files`.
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
        files: mod_files("alpha", "", &[("content/units.json", SPEAR)]),
    }
}

/// A mod after alpha that carries `patch` as `patches/fix.json`.
fn after_alpha(id: &str, patch: &str) -> ModSource {
    ModSource {
        label: format!("{id}-folder"),
        files: mod_files(
            id,
            r#","dependsOn":{"alpha":"^1.0.0"}"#,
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

/// The JSON value of the record with this ID, in whichever content file holds it.
fn record<'a>(mods: &'a [LoadedMod], id: &str) -> &'a Value {
    mods.iter()
        .flat_map(|m| m.content.iter())
        .filter_map(|f| f.value.as_array())
        .flatten()
        .find(|r| r["id"] == id)
        .expect("record present")
}

#[test]
fn merge_patch_and_add_change_content() {
    let patch = r#"[
        { "target": "test:unit/spear", "merge": { "cost": 12 } },
        { "target": "test:unit/spear", "patch": [{ "op": "replace", "path": "/moves", "value": 2 }] },
        { "add": { "kind": "unit", "id": "test:unit/pike", "cost": 5, "moves": 1, "race": "test:race/folk" } }
    ]"#;
    let mods = run(vec![alpha(), after_alpha("beta", patch)]).expect("patches apply");
    assert_eq!(record(&mods, "test:unit/spear")["cost"], 12);
    assert_eq!(record(&mods, "test:unit/spear")["moves"], 2);
    assert_eq!(record(&mods, "test:unit/pike")["cost"], 5);
    // The patched content is validated like any other content.
    let content = build_content(&mods).expect("validates");
    assert!(content.get("test:unit/pike").is_some());
}

#[test]
fn patch_on_a_missing_target_is_one_error_with_its_location() {
    let patch = r#"[
        { "target": "test:unit/spear", "merge": { "cost": 12 } },
        { "target": "test:unit/ghost", "merge": { "cost": 1 } }
    ]"#;
    let err = run(vec![alpha(), after_alpha("beta", patch)]).expect_err("must stop");
    assert_eq!(
        err,
        ModError::Patch {
            source: "beta-folder".into(),
            mod_id: "beta".into(),
            file: "patches/fix.json".into(),
            entry: 1,
            reason: "test:unit/ghost: no record has this ID".into(),
        }
    );
}

#[test]
fn add_on_an_existing_id_is_one_error_with_its_location() {
    let patch = r#"[{ "add": { "kind": "unit", "id": "test:unit/spear", "cost": 1, "moves": 1, "race": "test:race/folk" } }]"#;
    let err = run(vec![alpha(), after_alpha("beta", patch)]).expect_err("must stop");
    assert_eq!(
        err,
        ModError::Patch {
            source: "beta-folder".into(),
            mod_id: "beta".into(),
            file: "patches/fix.json".into(),
            entry: 0,
            reason: "test:unit/spear: the ID is already defined".into(),
        }
    );
}

#[test]
fn a_patch_that_changes_the_id_is_an_error() {
    let patch = r#"[{ "target": "test:unit/spear", "merge": { "id": "test:unit/lance" } }]"#;
    let err = run(vec![alpha(), after_alpha("beta", patch)]).expect_err("must stop");
    assert!(matches!(
        err,
        ModError::Patch { entry: 0, ref reason, .. } if reason == "test:unit/spear: a patch cannot change the ID"
    ));
}

#[test]
fn a_failing_json_patch_names_its_entry() {
    let patch = r#"[{ "target": "test:unit/spear", "patch": [
        { "op": "replace", "path": "/cost", "value": 1 },
        { "op": "test", "path": "/moves", "value": 9 }
    ] }]"#;
    let err = run(vec![alpha(), after_alpha("beta", patch)]).expect_err("must stop");
    assert!(matches!(
        err,
        ModError::Patch { entry: 0, ref reason, .. } if reason.contains("operation 1")
    ));
}

#[test]
fn malformed_entries_and_files_are_errors() {
    let both = r#"[{ "target": "test:unit/spear", "merge": {}, "patch": [] }]"#;
    let err = run(vec![alpha(), after_alpha("beta", both)]).expect_err("must stop");
    assert!(matches!(err, ModError::Patch { entry: 0, .. }));

    let not_array = "{}";
    let err = run(vec![alpha(), after_alpha("beta", not_array)]).expect_err("must stop");
    assert_eq!(
        err,
        ModError::PatchFile {
            source: "beta-folder".into(),
            mod_id: "beta".into(),
            file: "patches/fix.json".into(),
            reason: "a patch file is a JSON array of entries".into(),
        }
    );
}

#[test]
fn permuted_input_gives_the_same_patched_content() {
    let beta = after_alpha(
        "beta",
        r#"[
            { "target": "test:unit/spear", "merge": { "cost": 12 } },
            { "add": { "kind": "unit", "id": "test:unit/pike", "cost": 5, "moves": 1, "race": "test:race/folk" } }
        ]"#,
    );
    let gamma = ModSource {
        label: "gamma-folder".into(),
        files: mod_files(
            "gamma",
            r#","dependsOn":{"beta":"^1.0.0"}"#,
            &[(
                "patches/fix.json",
                r#"[{ "target": "test:unit/spear", "merge": { "cost": 13 } }]"#,
            )],
        ),
    };
    let base = vec![alpha(), beta, gamma];
    let reference = run(base.clone()).expect("loads");
    assert_eq!(record(&reference, "test:unit/spear")["cost"], 13);

    let mut rotated = base.clone();
    for shift in 0..base.len() {
        rotated.rotate_left(1);
        assert_eq!(
            run(rotated.clone()).expect("loads"),
            reference,
            "rotation {shift}"
        );
        rotated.reverse();
        assert_eq!(
            run(rotated.clone()).expect("loads"),
            reference,
            "reversed {shift}"
        );
    }
}
