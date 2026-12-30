//! Manifest parsing, load order, range and conflict checks (architecture §6, "Patch semantics, load order and conflicts").

use mysteries_modhost::{parse_manifest, resolve_order, Manifest, ModError};
use semver::Version;

use crate::common::engine;

/// Build a manifest from its JSON body. `extra` is spliced in as more JSON members.
fn manifest(id: &str, version: &str, extra: &str) -> Manifest {
    let json = format!(
        r#"{{"id":"{id}","version":"{version}","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":true{extra}}}"#
    );
    parse_manifest(json.as_bytes()).expect("test manifest parses")
}

/// IDs of the mods in the order the resolver returned them.
fn ids_in_order(mods: &[Manifest], order: &[usize]) -> Vec<String> {
    order.iter().map(|&i| mods[i].id.clone()).collect()
}

fn resolve_ids(mods: &[Manifest]) -> Vec<String> {
    let order = resolve_order(mods, &engine()).expect("resolves");
    ids_in_order(mods, &order)
}

#[test]
fn parses_every_manifest_field() {
    let m = manifest(
        "frostlands",
        "1.2.0",
        r#","dependsOn":{"base":"^1.0.0"},"conflicts":{"grim":"*"},"loadAfter":["qol"],"loadBefore":["late"]"#,
    );
    assert_eq!(m.id, "frostlands");
    assert_eq!(m.version, Version::new(1, 2, 0));
    assert_eq!(m.schema_version, 1);
    assert!(m.affects_sim);
    assert_eq!(m.depends_on.keys().collect::<Vec<_>>(), vec!["base"]);
    assert_eq!(m.conflicts.keys().collect::<Vec<_>>(), vec!["grim"]);
    assert_eq!(m.load_after, vec!["qol"]);
    assert_eq!(m.load_before, vec!["late"]);
}

#[test]
fn rejects_bad_manifests() {
    assert!(parse_manifest(b"{").is_err());
    assert!(parse_manifest(
        br#"{"id":"a","version":"x","tier":"data","engine":"^1","schemaVersion":1}"#
    )
    .is_err());
    assert!(parse_manifest(
        br#"{"id":"a","version":"1.0.0","tier":"magic","engine":"^1","schemaVersion":1}"#
    )
    .is_err());
    assert!(parse_manifest(
        br#"{"id":"","version":"1.0.0","tier":"data","engine":"^1","schemaVersion":1}"#
    )
    .is_err());
}

#[test]
fn load_order_is_the_same_for_every_input_permutation() {
    let mods = vec![
        manifest("base", "1.0.0", ""),
        manifest("qol", "2.0.0", r#","dependsOn":{"base":"^1.0.0"}"#),
        manifest("alpha", "1.0.0", r#","loadAfter":["qol"]"#),
        manifest("zeta", "1.0.0", r#","loadBefore":["qol"]"#),
    ];
    let expected = resolve_ids(&mods);
    assert_eq!(expected, vec!["base", "zeta", "qol", "alpha"]);

    // Every permutation of the four inputs (4! = 24).
    let n = mods.len();
    let mut idx: Vec<usize> = (0..n).collect();
    let mut seen = 0;
    permute(&mut idx, 0, &mut |perm| {
        let shuffled: Vec<Manifest> = perm.iter().map(|&i| mods[i].clone()).collect();
        assert_eq!(resolve_ids(&shuffled), expected, "permutation {perm:?}");
        seen += 1;
    });
    assert_eq!(seen, 24);
}

fn permute(v: &mut Vec<usize>, k: usize, f: &mut impl FnMut(&[usize])) {
    if k == v.len() {
        f(v);
        return;
    }
    for i in k..v.len() {
        v.swap(k, i);
        permute(v, k + 1, f);
        v.swap(k, i);
    }
}

#[test]
fn independent_mods_are_ordered_by_id() {
    let mods = vec![
        manifest("gamma", "1.0.0", ""),
        manifest("alpha", "1.0.0", ""),
        manifest("beta", "1.0.0", ""),
    ];
    assert_eq!(resolve_ids(&mods), vec!["alpha", "beta", "gamma"]);
}

#[test]
fn unsatisfied_range_names_both_mods() {
    let mods = vec![
        manifest("qol", "2.0.0", r#","dependsOn":{"base":"^2.0.0"}"#),
        manifest("base", "1.0.0", ""),
    ];
    let err = resolve_order(&mods, &engine()).unwrap_err();
    let text = err.to_string();
    assert!(text.contains("qol") && text.contains("base"), "{text}");
    assert!(matches!(err, ModError::VersionMismatch { .. }), "{err:?}");
}

#[test]
fn missing_dependency_names_both_mods() {
    let mods = vec![manifest(
        "qol",
        "2.0.0",
        r#","dependsOn":{"base":"^1.0.0"}"#,
    )];
    let err = resolve_order(&mods, &engine()).unwrap_err();
    let text = err.to_string();
    assert!(text.contains("qol") && text.contains("base"), "{text}");
}

#[test]
fn declared_conflict_names_both_mods_in_either_direction() {
    let mods = vec![
        manifest("grim", "1.0.0", ""),
        manifest("frost", "1.0.0", r#","conflicts":{"grim":"*"}"#),
    ];
    let err = resolve_order(&mods, &engine()).unwrap_err();
    let text = err.to_string();
    assert!(text.contains("frost") && text.contains("grim"), "{text}");

    // Declared by the other mod: same report.
    let reversed = vec![mods[1].clone(), mods[0].clone()];
    let err = resolve_order(&reversed, &engine()).unwrap_err();
    let text = err.to_string();
    assert!(text.contains("frost") && text.contains("grim"), "{text}");
}

#[test]
fn conflict_with_a_version_outside_its_range_is_fine() {
    let mods = vec![
        manifest("grim", "1.0.0", ""),
        manifest("frost", "1.0.0", r#","conflicts":{"grim":">=2.0.0"}"#),
    ];
    assert_eq!(resolve_ids(&mods), vec!["frost", "grim"]);
}

#[test]
fn engine_range_is_checked() {
    let mods = vec![manifest("qol", "2.0.0", "")];
    let err = resolve_order(&mods, &Version::parse("2.0.0").unwrap()).unwrap_err();
    assert!(err.to_string().contains("qol"), "{err}");
}

#[test]
fn duplicate_ids_are_refused() {
    let mods = vec![manifest("qol", "1.0.0", ""), manifest("qol", "2.0.0", "")];
    assert!(matches!(
        resolve_order(&mods, &engine()),
        Err(ModError::DuplicateId { .. })
    ));
}

#[test]
fn ordering_cycles_are_refused_with_the_members() {
    let mods = vec![
        manifest("a", "1.0.0", r#","dependsOn":{"b":"*"}"#),
        manifest("b", "1.0.0", r#","dependsOn":{"a":"*"}"#),
        manifest("c", "1.0.0", ""),
    ];
    match resolve_order(&mods, &engine()).unwrap_err() {
        ModError::Cycle { mods } => assert_eq!(mods, vec!["a", "b"]),
        other => panic!("expected a cycle, got {other:?}"),
    }
}

#[test]
fn missing_soft_order_references_are_ignored() {
    let mods = vec![manifest(
        "qol",
        "1.0.0",
        r#","loadAfter":["absent"],"loadBefore":["gone"]"#,
    )];
    assert_eq!(resolve_ids(&mods), vec!["qol"]);
}

/// T-121a: the manifest's `save` block sets the save-data version and removability; both default.
#[test]
fn save_block_sets_data_version_and_removable() {
    let with = parse_manifest(
        br#"{"id":"frostlands","version":"1.0.0","tier":"data","engine":"^1.0.0",
            "schemaVersion":2,"save":{"dataVersion":3,"removable":true}}"#,
    )
    .expect("manifest parses");
    assert_eq!(with.save_data_version, 3);
    assert!(with.removable);

    let without = parse_manifest(
        br#"{"id":"frostlands","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":2}"#,
    )
    .expect("manifest parses");
    assert_eq!(without.save_data_version, 1);
    assert!(!without.removable);

    assert!(parse_manifest(
        br#"{"id":"frostlands","version":"1.0.0","tier":"data","engine":"^1.0.0",
            "schemaVersion":2,"save":{"dataVersion":0}}"#,
    )
    .is_err());
}
