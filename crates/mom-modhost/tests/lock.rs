//! The ruleset lock: only `affectsSim` mods enter it, and its hash moves only when locked bytes move
//! (architecture §6, "Versions and save compatibility").

use std::collections::BTreeMap;

use mom_modhost::{content_hash, parse_manifest, Manifest, ModFiles, RulesetLock};
use mom_std::value::Value;
use semver::Version;

/// A mod as the caller would hand it over: its parsed manifest and its file map.
/// `mod.json` is part of the file map, so manifest bytes count as content too.
fn source(id: &str, affects_sim: bool, units: &str) -> (Manifest, ModFiles) {
    let json = format!(
        r#"{{"id":"{id}","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":{affects_sim}}}"#
    );
    let manifest = parse_manifest(json.as_bytes()).expect("manifest parses");
    let mut files = ModFiles::new();
    files.insert("mod.json".into(), json.into_bytes());
    files.insert("content/units.json".into(), units.as_bytes().to_vec());
    (manifest, files)
}

fn engine() -> Version {
    Version::new(1, 2, 0)
}

fn lock_of(loaded: &[(Manifest, ModFiles)], options: BTreeMap<String, Value>) -> RulesetLock {
    let refs: Vec<(&Manifest, &ModFiles)> = loaded.iter().map(|(m, f)| (m, f)).collect();
    RulesetLock::new(&engine(), &refs, options)
}

fn no_options() -> BTreeMap<String, Value> {
    BTreeMap::new()
}

#[test]
fn lock_hash_is_stable_for_identical_content() {
    let mods = [
        source("base", true, r#"{"units":[]}"#),
        source("qol", true, r#"{"units":[1]}"#),
    ];
    assert_eq!(
        lock_of(&mods, no_options()).hash(),
        lock_of(&mods, no_options()).hash()
    );
}

#[test]
fn lock_hash_changes_when_any_locked_content_byte_changes() {
    let before = [source("base", true, r#"{"units":[]}"#)];
    let after = [source("base", true, r#"{"units":[ ]}"#)]; // one extra space
    assert_ne!(
        lock_of(&before, no_options()).hash(),
        lock_of(&after, no_options()).hash()
    );
}

#[test]
fn content_hash_changes_with_one_byte_and_not_otherwise() {
    let mut a = ModFiles::new();
    a.insert("content/a.json".into(), b"abc".to_vec());
    let mut same = ModFiles::new();
    same.insert("content/a.json".into(), b"abc".to_vec());
    let mut one_byte = ModFiles::new();
    one_byte.insert("content/a.json".into(), b"abd".to_vec());
    assert_eq!(content_hash(&a), content_hash(&same));
    assert_ne!(content_hash(&a), content_hash(&one_byte));
}

#[test]
fn file_insertion_order_does_not_change_the_hash() {
    let mut forward = ModFiles::new();
    forward.insert("a.json".into(), b"1".to_vec());
    forward.insert("b.json".into(), b"2".to_vec());
    let mut backward = ModFiles::new();
    backward.insert("b.json".into(), b"2".to_vec());
    backward.insert("a.json".into(), b"1".to_vec());
    assert_eq!(content_hash(&forward), content_hash(&backward));
}

#[test]
fn skins_and_ui_mods_stay_out_of_the_lock() {
    let base = [source("base", true, "{}"), source("skin", false, "{}")];
    let skin_changed = [source("base", true, "{}"), source("skin", false, "{ }")];
    let lock = lock_of(&base, no_options());
    assert_eq!(
        lock.mods.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(),
        vec!["base"]
    );
    assert_eq!(lock.hash(), lock_of(&skin_changed, no_options()).hash());
}

#[test]
fn lock_lists_mods_in_load_order_with_versions_and_hashes() {
    let loaded = [source("base", true, "{}"), source("qol", true, "{}")];
    let lock = lock_of(&loaded, no_options());
    assert_eq!(lock.engine, "1.2.0");
    assert_eq!(lock.mods.len(), 2);
    assert_eq!(lock.mods[0].id, "base");
    assert_eq!(lock.mods[0].version, "1.0.0");
    assert_eq!(lock.mods[0].content_hash, content_hash(&loaded[0].1));
    assert_eq!(lock.mods[1].id, "qol");
}

#[test]
fn options_are_part_of_the_hash() {
    let loaded = [source("base", true, "{}")];
    let mut quirks = BTreeMap::new();
    quirks.insert("quirk.flag".to_string(), Value::Bool(true));
    assert_ne!(
        lock_of(&loaded, no_options()).hash(),
        lock_of(&loaded, quirks).hash()
    );
}
