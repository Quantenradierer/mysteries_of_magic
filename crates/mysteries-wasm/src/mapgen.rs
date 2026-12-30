//! Slice map hash for the `mapgen` build (T-029a, design). Not part of the shipped core: it
//! links the base ruleset's generator, which the core build does not have room for (design
//! pattern). Test content is embedded because the browser has no file system.

use mysteries_core::tx::transact;
use mysteries_core::{GameState, Reject};
use mysteries_map::{MAX_HEIGHT, MAX_WIDTH};
use mysteries_modhost::{build_content, load_mods, ModFiles, ModSource, Record};
use mysteries_rules::Rules;
use mysteries_rules_core::mapgen::{map_hash, MapGenerator, SliceGenerator};
use semver::Version;
use wasm_bindgen::prelude::*;

/// The files of `data/test-content` the loader reads. A native test checks this list
/// against the directory.
pub const TEST_CONTENT: &[(&str, &[u8])] = &[
    (
        "mod.json",
        include_bytes!("../../../data/test-content/mod.json"),
    ),
    (
        "tests/give-gold.json",
        include_bytes!("../../../data/test-content/tests/give-gold.json"),
    ),
    (
        "content/ai.json",
        include_bytes!("../../../data/test-content/content/ai.json"),
    ),
    (
        "content/buildings.json",
        include_bytes!("../../../data/test-content/content/buildings.json"),
    ),
    (
        "content/pipeline.json",
        include_bytes!("../../../data/test-content/content/pipeline.json"),
    ),
    (
        "content/rules.json",
        include_bytes!("../../../data/test-content/content/rules.json"),
    ),
    (
        "content/spells.json",
        include_bytes!("../../../data/test-content/content/spells.json"),
    ),
    (
        "content/events.json",
        include_bytes!("../../../data/test-content/content/events.json"),
    ),
    (
        "content/startingCity.json",
        include_bytes!("../../../data/test-content/content/startingCity.json"),
    ),
    (
        "content/wizards.json",
        include_bytes!("../../../data/test-content/content/wizards.json"),
    ),
    (
        "content/items.json",
        include_bytes!("../../../data/test-content/content/items.json"),
    ),
    (
        "content/specials.json",
        include_bytes!("../../../data/test-content/content/specials.json"),
    ),
    (
        "content/terrain.json",
        include_bytes!("../../../data/test-content/content/terrain.json"),
    ),
    (
        "content/units.json",
        include_bytes!("../../../data/test-content/content/units.json"),
    ),
];

/// The engine version the test content is loaded against (its manifest asks for `^1.0.0`).
const ENGINE: Version = Version::new(1, 2, 0);
const OCEAN_ID: &str = "test:terrain/ocean";

/// The ocean code and the land codes of the test content: each terrain ID's code is
/// its position in the sorted list of terrain IDs.
pub fn terrain_codes() -> Result<(u8, Vec<u8>), String> {
    let files: ModFiles = TEST_CONTENT
        .iter()
        .map(|(path, bytes)| (String::from(*path), bytes.to_vec()))
        .collect();
    let sources = vec![ModSource {
        label: String::from("data/test-content"),
        files,
    }];
    let loaded = load_mods(sources, &ENGINE).map_err(|e| format!("{e:?}"))?;
    let content = build_content(&loaded).map_err(|e| format!("{e:?}"))?;
    let mut ids: Vec<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Terrain(t) => Some(t.id.as_str()),
            _ => None,
        })
        .collect();
    ids.sort_unstable();
    let code = |pos: usize| u8::try_from(pos).map_err(|_| String::from("too many terrains"));
    let ocean_pos = ids
        .iter()
        .position(|id| *id == OCEAN_ID)
        .ok_or_else(|| String::from("test content has no ocean"))?;
    let land = ids
        .iter()
        .enumerate()
        .filter(|(_, id)| **id != OCEAN_ID)
        .map(|(pos, _)| code(pos))
        .collect::<Result<Vec<u8>, String>>()?;
    Ok((code(ocean_pos)?, land))
}

/// The slice map hash for a seed and a plane size: the same value natively and in WASM.
pub fn slice_map_hash_inner(seed: &str, width: u16, height: u16) -> Result<u64, String> {
    let seed: u64 = seed
        .parse()
        .map_err(|_| String::from("seed must be a u64"))?;
    if width == 0 || height == 0 || width > MAX_WIDTH || height > MAX_HEIGHT {
        return Err(String::from("width or height out of range"));
    }
    let (ocean, land) = terrain_codes()?;
    let generator = SliceGenerator::new(ocean, land).map_err(|e| format!("{e:?}"))?;
    let params = serde_json::json!({ "width": width, "height": height });
    let rules = Rules::new();
    let mut state = GameState::new(seed, width, height);
    let mut failure = None;
    let written = transact(&mut state, |tx| {
        generator
            .generate(&params, &rules, tx, &mut |_| {})
            .map_err(|e| {
                failure = Some(e);
                Reject::OutOfBounds
            })
    });
    match (written, failure) {
        (Ok(_), _) => Ok(map_hash(&state)),
        (Err(_), Some(e)) => Err(format!("{e:?}")),
        (Err(_), None) => Err(String::from("generation was refused")),
    }
}

/// The slice map hash as a decimal string (a u64 does not fit a JS number).
#[wasm_bindgen]
pub fn slice_map_hash(seed: &str, width: u16, height: u16) -> Result<String, JsError> {
    slice_map_hash_inner(seed, width, height)
        .map(|hash| hash.to_string())
        .map_err(|message| JsError::new(&message))
}

/// Replays a log on a game with one script mod and returns the hash after every command as a JSON
/// array of decimal strings (T-120b1). The mod crosses as its `mod.json` text and its one script
/// (the browser has no file system); `log` is a JSON array of `Command`. Same function natively,
/// under Node and in the browsers: `fixtures/script-mod-replay.json`.
#[wasm_bindgen]
pub fn script_mod_replay(
    mod_json: &str,
    script: &str,
    seed: &str,
    width: u16,
    height: u16,
    log: &str,
) -> Result<String, JsError> {
    let seed: u64 = seed
        .parse()
        .map_err(|_| JsError::new("seed must be a u64"))?;
    let hashes = mysteries_script::replay_script_mod(mod_json, script, seed, width, height, log)
        .map_err(|message| JsError::new(&message))?;
    serde_json::to_string(&hashes).map_err(|e| JsError::new(&e.to_string()))
}
