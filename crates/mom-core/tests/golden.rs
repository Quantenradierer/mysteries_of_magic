//! Golden replay from `fixtures/golden-replay.json`, shared with the browser e2e test
//! (packages/client-web/e2e). Native and WASM must produce the same hashes.

use mom_core::{replay, Command};
use serde::Deserialize;

#[derive(Deserialize)]
struct Golden {
    seed: String,
    width: u16,
    height: u16,
    log: Vec<Command>,
    hashes: Vec<String>,
}

#[test]
fn golden_replay_matches_fixture() {
    let g: Golden =
        serde_json::from_str(include_str!("../../../fixtures/golden-replay.json")).unwrap();
    let hashes: Vec<String> = replay(g.seed.parse().unwrap(), g.width, g.height, &g.log)
        .iter()
        .map(u64::to_string)
        .collect();
    for (i, h) in hashes.iter().enumerate() {
        println!("native #{i}: {h}");
    }
    assert_eq!(
        hashes, g.hashes,
        "state hashes drifted from the golden fixture"
    );
}
