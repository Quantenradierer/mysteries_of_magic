//! The conflict report (architecture §6, "Patch semantics, load order and conflicts"; ADR-0410
//! point 7). Two mods writing the same record path is a conflict that names both mods, the path
//! and the winner, the last mod in load order. Warnings do not stop the load.

use mom_modhost::{apply_patches, load_mods, Conflict, ModError, ModFiles, ModSource};
use semver::Version;

const SPEAR: &str = r#"[{"kind":"unit","id":"test:unit/spear","cost":10,"moves":1,"race":"test:race/folk","effects":[{"key":"cost","scope":"self"}]}]"#;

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

/// The base mod: the spear, in content.
fn alpha() -> ModSource {
    ModSource {
        label: "alpha-folder".into(),
        files: mod_files("alpha", "", &[("content/units.json", SPEAR)]),
    }
}

/// A mod after `dep` that carries `patch` as `patches/fix.json`.
fn after(id: &str, dep: &str, patch: &str) -> ModSource {
    ModSource {
        label: format!("{id}-folder"),
        files: mod_files(
            id,
            &format!(r#","dependsOn":{{"{dep}":"^1.0.0"}}"#),
            &[("patches/fix.json", patch)],
        ),
    }
}

/// Load and patch, and return the conflict report.
fn report(sources: Vec<ModSource>) -> Result<Vec<Conflict>, ModError> {
    let mut mods = load_mods(sources, &engine())?;
    apply_patches(&mut mods)
}

fn conflict(record: &str, path: &str, mods: &[&str], winner: &str) -> Conflict {
    Conflict {
        record: record.into(),
        path: path.into(),
        mods: mods.iter().map(|m| (*m).into()).collect(),
        winner: winner.into(),
    }
}

#[test]
fn two_mods_writing_one_path_are_named_with_the_winner() {
    let beta = after(
        "beta",
        "alpha",
        r#"[{ "target": "test:unit/spear", "merge": { "cost": 12 } }]"#,
    );
    let gamma = after(
        "gamma",
        "beta",
        r#"[{ "target": "test:unit/spear", "merge": { "cost": 13 } }]"#,
    );
    let conflicts =
        report(vec![alpha(), beta, gamma]).expect("a conflict is a warning, not an error");
    assert_eq!(
        conflicts,
        vec![conflict(
            "test:unit/spear",
            "/cost",
            &["beta", "gamma"],
            "gamma"
        )]
    );
}

#[test]
fn one_writer_and_different_selector_spellings_are_not_reported() {
    // Beta writes /cost twice and one selector path; gamma writes the same effect by index.
    // Only paths that are the same string, written by two mods, are conflicts.
    let beta = after(
        "beta",
        "alpha",
        r#"[
            { "target": "test:unit/spear", "merge": { "cost": 12 } },
            { "target": "test:unit/spear", "merge": { "cost": 13 } },
            { "target": "test:unit/spear", "patch": [{ "op": "replace", "path": "/effects[key=cost]/scope", "value": "other" }] }
        ]"#,
    );
    let gamma = after(
        "gamma",
        "beta",
        r#"[{ "target": "test:unit/spear", "patch": [{ "op": "replace", "path": "/effects/0/scope", "value": "third" }] }]"#,
    );
    let conflicts = report(vec![alpha(), beta, gamma]).expect("loads");
    assert_eq!(conflicts, Vec::new());
}

#[test]
fn an_add_followed_by_a_later_merge_on_the_same_leaf_conflicts_on_the_added_record() {
    let beta = after(
        "beta",
        "alpha",
        r#"[{ "add": { "kind": "unit", "id": "test:unit/pike", "cost": 5, "moves": 1, "race": "test:race/folk" } }]"#,
    );
    let gamma = after(
        "gamma",
        "beta",
        r#"[{ "target": "test:unit/pike", "merge": { "cost": 6 } }]"#,
    );
    let conflicts = report(vec![alpha(), beta, gamma]).expect("loads");
    assert_eq!(
        conflicts,
        vec![conflict(
            "test:unit/pike",
            "/cost",
            &["beta", "gamma"],
            "gamma"
        )]
    );
}

#[test]
fn nested_merges_write_leaves_and_escape_keys() {
    // Both mods write the leaf /flags/x~1y (the key "x/y", escaped). Neither writes /flags as a
    // whole, and /flags/a and /flags/b are each written by one mod, so only that leaf is reported.
    let beta = after(
        "beta",
        "alpha",
        r#"[{ "target": "test:unit/spear", "merge": { "flags": { "a": 1, "x/y": 1 } } }]"#,
    );
    let gamma = after(
        "gamma",
        "beta",
        r#"[{ "target": "test:unit/spear", "merge": { "flags": { "b": 2, "x/y": 2 } } }]"#,
    );
    let conflicts = report(vec![alpha(), beta, gamma]).expect("loads");
    assert_eq!(
        conflicts,
        vec![conflict(
            "test:unit/spear",
            "/flags/x~1y",
            &["beta", "gamma"],
            "gamma"
        )]
    );
}

#[test]
fn the_report_is_the_same_for_permuted_input() {
    // alpha <- beta, alpha <- delta, beta <- gamma. Load order: alpha, beta, delta, gamma.
    let beta = after(
        "beta",
        "alpha",
        r#"[{ "target": "test:unit/spear", "merge": { "cost": 12, "moves": 2 } }]"#,
    );
    let gamma = after(
        "gamma",
        "beta",
        r#"[{ "target": "test:unit/spear", "merge": { "cost": 13 } }]"#,
    );
    let delta = after(
        "delta",
        "alpha",
        r#"[{ "target": "test:unit/spear", "merge": { "moves": 3 } }]"#,
    );
    let base = vec![alpha(), beta, gamma, delta];
    let reference = report(base.clone()).expect("loads");
    assert_eq!(
        reference,
        vec![
            conflict("test:unit/spear", "/cost", &["beta", "gamma"], "gamma"),
            conflict("test:unit/spear", "/moves", &["beta", "delta"], "delta"),
        ]
    );

    let mut rotated = base.clone();
    for shift in 0..base.len() {
        rotated.rotate_left(1);
        assert_eq!(
            report(rotated.clone()).expect("loads"),
            reference,
            "rotation {shift}"
        );
        rotated.reverse();
        assert_eq!(
            report(rotated.clone()).expect("loads"),
            reference,
            "reversed {shift}"
        );
    }
}
