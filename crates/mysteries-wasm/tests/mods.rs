//! T-122a: the browser's mod validator (`mysteries_wasm::mods`) loads Core and sample data mods, reports
//! patch conflicts with the winner, and names the mod, file and path of an error.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mysteries_wasm::mods::{check, check_bytes, Bytes, Request, Source};

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn read_dir(dir: &Path, base: &Path, out: &mut BTreeMap<String, Bytes>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            read_dir(&path, base, out);
        } else {
            let key = path
                .strip_prefix(base)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            out.insert(key, Bytes(std::fs::read(&path).unwrap()));
        }
    }
}

fn source(dir: &str) -> Source {
    let base = root().join(dir);
    let mut files = BTreeMap::new();
    read_dir(&base, &base, &mut files);
    Source {
        label: dir.into(),
        files,
    }
}

fn request(dirs: &[&str]) -> Request {
    Request {
        sources: dirs.iter().map(|d| source(d)).collect(),
    }
}

fn starting_gold(rows: &[serde_json::Value]) -> i64 {
    rows.iter()
        .find(|r| r["id"] == "core:difficulty/intro")
        .and_then(|r| r["startingGold"].as_i64())
        .unwrap()
}

#[test]
fn core_alone_loads_with_its_lock() {
    let report = check(request(&["data/core-content"]));
    assert!(report.ok);
    assert!(report.conflicts.is_empty());
    assert_eq!(report.mods.len(), 1);
    assert_eq!(starting_gold(&report.rows), 125);
    assert!(report.lock.is_some());
}

#[test]
fn a_data_mod_changes_a_record_in_the_merged_rows() {
    let report = check(request(&[
        "data/core-content",
        "mods/samples/frost-data",
    ]));
    assert!(report.ok, "{:?}", report.error.map(|e| e.message));
    assert_eq!(starting_gold(&report.rows), 321);
    let lock = report.lock.unwrap();
    assert_eq!(lock.mods.len(), 2);
    assert_eq!(lock.mods[1].id, "frost-data");
}

#[test]
fn two_mods_writing_one_path_are_a_conflict_and_the_later_one_wins() {
    let report = check(request(&[
        "data/core-content",
        "mods/samples/gold-rush",
        "mods/samples/frost-data",
    ]));
    assert!(report.ok);
    assert_eq!(report.conflicts.len(), 1);
    let c = &report.conflicts[0];
    assert_eq!(c.record, "core:difficulty/intro");
    assert_eq!(c.path, "/startingGold");
    assert_eq!(c.mods, vec!["frost-data", "gold-rush"]);
    assert_eq!(c.winner, "gold-rush");
    assert_eq!(starting_gold(&report.rows), 999);
}

#[test]
fn a_mod_without_its_dependency_is_an_error_naming_the_mod() {
    let report = check(request(&["mods/samples/frost-data"]));
    assert!(!report.ok);
    let e = report.error.unwrap();
    assert_eq!(e.mod_id, "frost-data");
    assert!(e.message.contains("core-content"), "{}", e.message);
}

#[test]
fn a_bad_patch_names_the_file_and_entry() {
    let mut bad = request(&["data/core-content", "mods/samples/frost-data"]);
    let patch = br#"[{"target":"core:difficulty/missing","patch":[{"op":"replace","path":"/x","value":1}]}]"#;
    bad.sources[1]
        .files
        .insert("patches/gold.json".into(), Bytes(patch.to_vec()));
    let report = check(bad);
    assert!(!report.ok);
    let e = report.error.unwrap();
    assert_eq!(
        (e.mod_id.as_str(), e.file.as_str()),
        ("frost-data", "patches/gold.json")
    );
    assert_eq!(e.path, "[0]");
}

#[test]
fn the_messagepack_entry_point_reads_a_request_and_writes_json() {
    let files: BTreeMap<String, Vec<u8>> = {
        let mut m = BTreeMap::new();
        m.insert(
            "mod.json".to_string(),
            std::fs::read(root().join("data/core-content/mod.json")).unwrap(),
        );
        m
    };
    let bytes = rmp_serde::to_vec_named(&serde_json::json!({
        "sources": [{ "label": "core", "files": files }]
    }))
    .unwrap();
    let json: serde_json::Value = serde_json::from_str(&check_bytes(&bytes).unwrap()).unwrap();
    // A manifest alone holds no content: it loads, with a hash string for the lock.
    assert_eq!(json["ok"], true);
    assert!(json["lock"]["hash"].is_string());
    assert!(json["mods"][0]["contentHash"].is_string());
}

#[test]
fn core_rebalance_and_fishing_mods_load_together_without_conflicts() {
    let report = check(request(&[
        "data/core-content",
        "mods/core-rebalance",
        "mods/fishing",
    ]));
    assert!(
        report.ok,
        "mod error: {:?}",
        report
            .error
            .as_ref()
            .map(|e| (&e.mod_id, &e.file, &e.path, &e.message))
    );
    assert!(
        report.conflicts.is_empty(),
        "unexpected conflicts: {}",
        report.conflicts.len()
    );

    let ocean = report
        .rows
        .iter()
        .find(|r| r["id"] == "core:terrain/ocean")
        .expect("ocean row");
    assert_eq!(ocean["foodTenths"], 5);

    let fishermens_guild = report
        .rows
        .iter()
        .find(|r| r["id"] == "fishing:building/fishermens-guild")
        .expect("fishermens-guild building");
    assert_eq!(
        fishermens_guild["terrainFoodTenths"]["core:terrain/ocean"],
        5
    );
    assert_eq!(
        fishermens_guild["terrainFoodTenths"]["core:terrain/shore"],
        5
    );

    let wizard = report
        .rows
        .iter()
        .find(|r| r["id"] == "core:ruleConstants/wizard")
        .expect("wizard constants");
    assert_eq!(wizard["values"]["wizardPicks"], 12);
}
