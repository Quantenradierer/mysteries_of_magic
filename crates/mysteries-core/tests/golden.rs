//! Golden replay from `fixtures/golden-replay.json`, shared with the browser e2e test
//! (packages/client-web/e2e). Native and WASM must produce the same hashes and the same
//! rejections.

use mysteries_core::{replay, replay_from, Command, GameState};
use serde::{Deserialize, Serialize};

const FIXTURE_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/golden-replay.json"
);

#[derive(Deserialize, Serialize)]
struct Golden {
    description: String,
    seed: String,
    width: u16,
    height: u16,
    log: Vec<Command>,
    hashes: Vec<String>,
    runaway: Runaway,
}

/// A hook that never finishes: the command must be rejected at the same point everywhere.
#[derive(Deserialize, Serialize)]
struct Runaway {
    hook: String,
    log: Vec<Command>,
    /// The state hash before the command and after it: a rejected command changes nothing.
    hashes: Vec<String>,
    /// The serialised `Reject` the first command returns.
    reject: serde_json::Value,
}

fn load() -> Golden {
    serde_json::from_str(include_str!("../../../fixtures/golden-replay.json")).unwrap()
}

#[test]
fn golden_replay_matches_fixture() {
    let g = load();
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

#[test]
fn runaway_hook_is_rejected_and_changes_nothing() {
    let g = load();
    let r = &g.runaway;
    let seed: u64 = g.seed.parse().unwrap();
    let state = GameState::with_hook(seed, g.width, g.height, &r.hook);

    let mut probe = state.clone();
    let reject = probe.apply(&r.log[0]).unwrap_err();
    assert_eq!(serde_json::to_value(&reject).unwrap(), r.reject);
    println!("native runaway reject: {reject:?}");

    let hashes: Vec<String> = replay_from(state, &r.log)
        .iter()
        .map(u64::to_string)
        .collect();
    for (i, h) in hashes.iter().enumerate() {
        println!("native runaway #{i}: {h}");
    }
    assert_eq!(hashes, r.hashes, "runaway replay drifted from the fixture");
    assert_eq!(
        hashes[0],
        GameState::with_hook(seed, g.width, g.height, &r.hook)
            .hash()
            .to_string(),
        "a rejected command must leave the starting hash unchanged"
    );
}

/// Writes `fixtures/golden-replay.json` when hashes or rejection change. Run on purpose:
/// `cargo test -p mysteries-core --test mysteries_core -- --ignored golden::record_fixture`.
#[test]
#[ignore = "records fixtures/golden-replay.json; run on purpose"]
fn record_fixture() {
    let mut g = load();
    let seed: u64 = g.seed.parse().unwrap();
    let hashes: Vec<String> = replay(seed, g.width, g.height, &g.log)
        .iter()
        .map(u64::to_string)
        .collect();
    let state = GameState::with_hook(seed, g.width, g.height, &g.runaway.hook);
    let mut probe = state.clone();
    let reject = serde_json::to_value(probe.apply(&g.runaway.log[0]).unwrap_err()).unwrap();
    let runaway_hashes: Vec<String> = replay_from(state, &g.runaway.log)
        .iter()
        .map(u64::to_string)
        .collect();

    if hashes == g.hashes && runaway_hashes == g.runaway.hashes && reject == g.runaway.reject {
        return;
    }
    g.hashes = hashes;
    g.runaway.hashes = runaway_hashes;
    g.runaway.reject = reject;
    let text = serde_json::to_string_pretty(&g).expect("the fixture serialises") + "\n";
    std::fs::write(FIXTURE_PATH, text).expect("the fixture is written");
}
