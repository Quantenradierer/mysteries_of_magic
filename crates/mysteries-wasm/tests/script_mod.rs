//! T-120b1 (native half through the `mapgen` build's export): the sample script mod replays to the
//! hashes of `fixtures/script-mod-replay.json`, the fixture Node and the browsers check too.

use mysteries_wasm::mapgen::script_mod_replay;

const FIXTURE: &str = include_str!("../../../fixtures/script-mod-replay.json");
const MOD: &str = include_str!("../../../mods/samples/frost-script/mod.json");
const SCRIPT: &str = include_str!("../../../mods/samples/frost-script/scripts/frost.rhai");

#[test]
fn the_export_gives_the_fixture_hashes() {
    let f: serde_json::Value = serde_json::from_str(FIXTURE).unwrap();
    let out = script_mod_replay(
        MOD,
        SCRIPT,
        f["seed"].as_str().unwrap(),
        f["width"].as_u64().unwrap() as u16,
        f["height"].as_u64().unwrap() as u16,
        &f["log"].to_string(),
    )
    .unwrap_or_else(|_| panic!("replay failed"));
    let hashes: serde_json::Value = serde_json::from_str(&out).unwrap();
    assert_eq!(hashes, f["hashes"]);
}
