//! T-055a acceptance: every save in the golden corpus (`fixtures/saves/corpus.json`)
//! loads through the wasm-facing `GameHandle::load` to the hash it recorded, and its header keeps
//! the engine version and format it was written with. The corpus is never re-recorded. The Node
//! test (`packages/client-web/scripts/saves-node.mjs`) loads the same entries through the real
//! WASM build.

use std::fs;

use mysteries_persist::read_header;
use mysteries_wasm::GameHandle;

const CORPUS: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/saves/corpus.json"
);
const SAVES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../fixtures/saves");

fn corpus() -> serde_json::Value {
    let text = fs::read_to_string(CORPUS).expect("fixtures/saves/corpus.json exists");
    serde_json::from_str(&text).expect("the corpus manifest parses")
}

#[test]
fn every_corpus_save_loads_to_its_recorded_hash() {
    let corpus = corpus();
    let saves = corpus["saves"].as_array().expect("saves is a list");
    assert!(!saves.is_empty(), "the corpus holds at least one save");
    for entry in saves {
        let file = entry["file"].as_str().expect("file is a string");
        let bytes = fs::read(format!("{SAVES}/{file}")).unwrap_or_else(|_| panic!("{file} exists"));

        let header = read_header(&bytes).unwrap_or_else(|e| panic!("{file}: header: {e:?}"));
        assert_eq!(
            header.engine,
            entry["engine"].as_str().unwrap(),
            "{file}: the engine version that wrote it"
        );
        assert_eq!(
            u64::from(header.format),
            entry["format"].as_u64().unwrap(),
            "{file}: the save format"
        );

        let loaded = GameHandle::load(&bytes).unwrap_or_else(|_| panic!("{file} loads"));
        assert_eq!(
            loaded.hash(),
            entry["hash"].as_str().unwrap(),
            "{file}: the loaded hash"
        );
    }
}

#[test]
fn every_save_in_the_corpus_folder_is_listed() {
    let corpus = corpus();
    let listed: Vec<&str> = corpus["saves"]
        .as_array()
        .expect("saves is a list")
        .iter()
        .map(|e| e["file"].as_str().expect("file is a string"))
        .collect();
    for dir_entry in fs::read_dir(SAVES).expect("fixtures/saves exists") {
        let name = dir_entry.expect("dir entry").file_name();
        let name = name.to_string_lossy();
        if name.ends_with(".myst") {
            assert!(
                listed.contains(&name.as_ref()),
                "{name} is not in corpus.json"
            );
        }
    }
}
