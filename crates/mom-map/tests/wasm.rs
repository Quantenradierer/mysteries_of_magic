//! The WASM test for pathfinding: the seeded map's path hashes to the same pinned value as the
//! native test (architecture §4). Runs under Node with `wasm-bindgen-test-runner`.
#![cfg(target_arch = "wasm32")]

mod common;

use common::*;
use mom_map::path::find_path;
use wasm_bindgen_test::wasm_bindgen_test;

#[wasm_bindgen_test]
fn seeded_random_map_path_matches_native_hash() {
    let (map, layer) = random_map(0x5EED_0012);
    let path = find_path(&map, &layer, t(0, 0, 0), t(0, 10, 6)).unwrap();
    assert_eq!(path_hash(&path), PINNED_PATH_HASH);
}
