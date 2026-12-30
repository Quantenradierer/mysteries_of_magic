//! T-029a acceptance (native half): the slice map hash from the `mapgen` build matches
//! `fixtures/slice-map.json`, the same fixture the WASM build checks under Node
//! (`packages/client-web/scripts/mapgen-node.mjs`).
//!
//! The fixture is a golden: re-record it only on purpose, with the reason in the commit:
//!   cargo test -p mysteries-wasm --features mapgen --test mysteries_wasm -- --ignored record_slice_map_fixture

use std::collections::BTreeSet;
use std::path::Path;

use mysteries_wasm::mapgen::{slice_map_hash_inner, terrain_codes, TEST_CONTENT};
use serde::Deserialize;

const FIXTURE: &str = include_str!("../../../fixtures/slice-map.json");
const FIXTURE_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../fixtures/slice-map.json");
const CONTENT_DIR: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../data/test-content");
const SEEDS: [&str; 6] = ["1", "2", "3", "42", "20261203", "18446744073709551615"];
const WIDTH: u16 = 30;
const HEIGHT: u16 = 20;

#[derive(Deserialize)]
struct Fixture {
    width: u16,
    height: u16,
    maps: Vec<Entry>,
}

#[derive(Deserialize)]
struct Entry {
    seed: String,
    hash: String,
}

fn fixture() -> Fixture {
    serde_json::from_str(FIXTURE).expect("the fixture parses")
}

#[test]
fn native_hashes_match_the_fixture() {
    let f = fixture();
    assert!(f.maps.len() >= 5, "the fixture has at least five seeds");
    for m in &f.maps {
        let hash = slice_map_hash_inner(&m.seed, f.width, f.height).expect("the map generates");
        assert_eq!(hash.to_string(), m.hash, "seed {}", m.seed);
    }
}

#[test]
fn different_seeds_give_different_hashes() {
    let f = fixture();
    let distinct: BTreeSet<&str> = f.maps.iter().map(|m| m.hash.as_str()).collect();
    assert_eq!(distinct.len(), f.maps.len());
}

#[test]
fn terrain_codes_are_positions_in_the_sorted_content_ids() {
    // design: sorted IDs are forest, mountain, ocean, plain.
    let (ocean, land) = terrain_codes().expect("test content loads");
    assert_eq!(ocean, 2);
    assert_eq!(land, vec![0, 1, 3]);
}

#[test]
fn bad_input_is_refused() {
    assert!(slice_map_hash_inner("not a number", WIDTH, HEIGHT).is_err());
    assert!(slice_map_hash_inner("1", 0, HEIGHT).is_err());
    assert!(slice_map_hash_inner("1", WIDTH, 0).is_err());
}

#[test]
fn embedded_test_content_is_every_json_file_in_the_directory() {
    fn collect(root: &Path, dir: &Path, out: &mut BTreeSet<String>) {
        for entry in std::fs::read_dir(dir).expect("the directory reads") {
            let path = entry.expect("an entry").path();
            if path.is_dir() {
                collect(root, &path, out);
            } else if path.extension().is_some_and(|e| e == "json") {
                let rel = path.strip_prefix(root).expect("under the root");
                out.insert(rel.to_string_lossy().replace('\\', "/"));
            }
        }
    }
    let root = Path::new(CONTENT_DIR);
    let mut on_disk = BTreeSet::new();
    collect(root, root, &mut on_disk);
    let embedded: BTreeSet<String> = TEST_CONTENT.iter().map(|(p, _)| p.to_string()).collect();
    assert_eq!(embedded, on_disk, "update TEST_CONTENT in mapgen.rs");
}

#[test]
#[ignore = "records fixtures/slice-map.json; run on purpose"]
fn record_slice_map_fixture() {
    let maps: Vec<serde_json::Value> = SEEDS
        .iter()
        .map(|seed| {
            let hash = slice_map_hash_inner(seed, WIDTH, HEIGHT).expect("the map generates");
            serde_json::json!({ "seed": seed, "hash": hash.to_string() })
        })
        .collect();
    let doc = serde_json::json!({ "width": WIDTH, "height": HEIGHT, "maps": maps });
    let text = serde_json::to_string_pretty(&doc).expect("the fixture encodes") + "\n";
    crate::write_if_changed(FIXTURE_PATH, text.as_bytes());
}
