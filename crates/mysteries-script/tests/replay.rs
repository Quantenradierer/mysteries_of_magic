//! T-120b1: the sample script mod replays to the recorded hashes. The same fixture is checked under
//! Node (`packages/client-web/scripts/script-node.mjs`) and in the browsers (`e2e/script-mod.spec.ts`).

use mysteries_script::replay_script_mod;
use serde::{Deserialize, Serialize};

const FIXTURE_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/script-mod-replay.json"
);

#[derive(Deserialize, Serialize)]
struct Fixture {
    description: String,
    #[serde(rename = "mod")]
    mod_path: String,
    seed: String,
    width: u16,
    height: u16,
    log: serde_json::Value,
    #[serde(rename = "disabledAt")]
    disabled_at: usize,
    hashes: Vec<String>,
}

const FIXTURE: &str = include_str!("../../../fixtures/script-mod-replay.json");
const MOD: &str = include_str!("../../../mods/samples/frost-script/mod.json");
const SCRIPT: &str = include_str!("../../../mods/samples/frost-script/scripts/frost.rhai");

fn run() -> (Fixture, Vec<String>) {
    let f: Fixture = serde_json::from_str(FIXTURE).unwrap();
    let hashes = replay_script_mod(
        MOD,
        SCRIPT,
        f.seed.parse().unwrap(),
        f.width,
        f.height,
        &f.log.to_string(),
    )
    .unwrap();
    (f, hashes)
}

#[test]
fn sample_mod_matches_the_recorded_hashes() {
    let (f, hashes) = run();
    for (i, h) in hashes.iter().enumerate() {
        println!("native script #{i}: {h}");
    }
    assert_eq!(
        hashes, f.hashes,
        "script mod hashes drifted from the fixture"
    );
}

#[test]
fn the_budget_command_and_the_refused_ones_after_it() {
    let (f, hashes) = run();
    // The spin command writes the disabled flag; the refused chill after it changes nothing; the
    // turn end still runs (the mod is off, so no hook).
    assert_ne!(hashes[f.disabled_at - 1], hashes[f.disabled_at]);
    assert_eq!(hashes[f.disabled_at], hashes[f.disabled_at + 1]);
    assert_ne!(hashes[f.disabled_at + 1], hashes[f.disabled_at + 2]);
}

#[test]
fn the_sample_mod_is_a_valid_manifest_with_its_script() {
    let m = mysteries_modhost::parse_manifest(MOD.as_bytes()).unwrap();
    assert_eq!(m.id, "frost-script");
    assert!(m
        .scripts
        .unwrap()
        .files
        .contains(&"scripts/frost.rhai".to_string()));
}

/// Writes `fixtures/script-mod-replay.json` when hashes change. Run on purpose:
/// `cargo test -p mysteries-script --test mysteries_script -- --ignored replay::record_fixture`.
#[test]
#[ignore = "records fixtures/script-mod-replay.json; run on purpose"]
fn record_fixture() {
    let (mut f, hashes) = run();
    if hashes == f.hashes {
        return;
    }
    f.hashes = hashes;
    let text = serde_json::to_string_pretty(&f).expect("the fixture serialises") + "\n";
    std::fs::write(FIXTURE_PATH, text).expect("the fixture is written");
}
