//! T-025b acceptance, run on the shipped `GameHandle` (T-025c, design): the browser core writes
//! the same save bytes as the native host, and loads native saves. `fixtures/save-replay.json`
//! holds one recorded game (setup, log, final hash and the native save bytes). The native side
//! records it (`record_fixture`, ignored) through `mysteries-persist` directly; the test below drives the
//! wasm-facing `GameHandle` with the same log and must reproduce those bytes. The Node test
//! (`packages/client-web/scripts/save-node.mjs`) checks the same fixture through the real WASM build.

use crate::common::FIXTURE;
use std::collections::BTreeMap;

use mysteries_core::{Command, GameState};
use mysteries_modhost::RulesetLock;
use mysteries_persist::{initial_state, save, GameSetup, SaveMeta};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use mysteries_wasm::GameHandle;
use serde::{Deserialize, Serialize};

const FIXTURE_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/save-replay.json"
);

#[derive(Serialize, Deserialize)]
struct Fixture {
    description: String,
    seed: String,
    width: u16,
    height: u16,
    debug: bool,
    /// `[seat, kind]` pairs, the controllers the host is built with.
    controllers: Vec<(u32, ControllerKind)>,
    title: String,
    saved_at: String,
    log: Vec<Step>,
    /// The state hash after the last step, as a decimal string.
    hash: String,
    /// The native save bytes, lower-case hex.
    save_hex: String,
}

#[derive(Serialize, Deserialize)]
struct Step {
    seat: u32,
    cmd: Command,
}

fn fixture() -> Fixture {
    serde_json::from_str(FIXTURE).expect("the fixture parses")
}

fn setup(f: &Fixture) -> GameSetup {
    GameSetup {
        seed: f.seed.parse().expect("seed is a u64"),
        width: f.width,
        height: f.height,
        debug: f.debug,
        new_game: None,
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

fn controllers(f: &Fixture) -> BTreeMap<SeatId, ControllerKind> {
    f.controllers
        .iter()
        .map(|(seat, kind)| (SeatId(*seat), *kind))
        .collect()
}

/// The lock the browser core writes: the engine version and no mods yet.
fn lock() -> RulesetLock {
    RulesetLock {
        engine: env!("CARGO_PKG_VERSION").into(),
        mods: Vec::new(),
        options: BTreeMap::new(),
    }
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn from_hex(text: &str) -> Vec<u8> {
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).expect("hex"))
        .collect()
}

/// Drives the wasm-facing handle through the fixture's log. Every reply must be `Ok`.
fn play(f: &Fixture) -> GameHandle {
    let kinds = rmp_serde::to_vec(&f.controllers).expect("controllers encode");
    let mut handle = GameHandle::new(&f.seed, f.width, f.height, f.debug, &kinds)
        .unwrap_or_else(|_| panic!("the handle is built"));
    for step in &f.log {
        let cmd = rmp_serde::to_vec_named(&step.cmd).expect("command encodes");
        let reply = handle.submit(step.seat, &cmd);
        let reply: serde_json::Value = rmp_serde::from_slice(&reply).expect("reply decodes");
        assert_eq!(reply["t"], "Ok", "step {:?} was refused: {reply}", step.cmd);
    }
    handle
}

#[test]
fn the_wasm_handle_saves_the_native_bytes() {
    let f = fixture();
    let handle = play(&f);
    assert_eq!(handle.hash(), f.hash);
    let bytes = handle
        .save(&f.title, &f.saved_at)
        .expect("a blank game saves");
    assert_eq!(to_hex(&bytes), f.save_hex);
}

#[test]
fn the_wasm_handle_loads_the_native_bytes_and_saves_them_again() {
    let f = fixture();
    let bytes = from_hex(&f.save_hex);
    let loaded = GameHandle::load(&bytes).unwrap_or_else(|_| panic!("the native save loads"));
    assert_eq!(loaded.hash(), f.hash);
    assert_eq!(
        loaded
            .save(&f.title, &f.saved_at)
            .expect("a blank game saves"),
        bytes
    );
}

#[test]
fn the_wasm_handle_compact_saves_and_reloads_with_snapshot() {
    let f = fixture();
    let mut handle = play(&f);
    assert_eq!(handle.hash(), f.hash);
    let compact = handle
        .save_compact(&f.title, &f.saved_at)
        .expect("compact save succeeds");
    let (_, body) = mysteries_persist::open(&compact).expect("compact save opens");
    assert!(
        !body.snapshots.is_empty(),
        "compact save should embed a snapshot at turn start"
    );
    let mut reloaded = GameHandle::load(&compact).expect("compact save reloads");
    assert_eq!(reloaded.hash(), f.hash);
    let resaved = reloaded
        .save_compact(&f.title, &f.saved_at)
        .expect("reloaded compact handle saves compact again");
    let reloaded2 = GameHandle::load(&resaved).expect("re-saved compact save reloads");
    assert_eq!(reloaded2.hash(), f.hash);

    // Calling plain `save` on a handle loaded from a compact save must still embed the snapshot
    // so the resulting `.myst` (used by export and bug reports) remains loadable.
    let plain_after_compact = reloaded2
        .save(&f.title, &f.saved_at)
        .expect("plain save after compact load succeeds");
    let reloaded3 =
        GameHandle::load(&plain_after_compact).expect("plain save after compact reloads");
    assert_eq!(reloaded3.hash(), f.hash);
}

#[test]
fn the_wasm_handle_loads_compact_snapshot_across_ruleset_lock_and_content_hash_changes() {
    let f = fixture();
    let mut handle = play(&f);
    let compact = handle
        .save_compact(&f.title, &f.saved_at)
        .expect("compact save succeeds");
    let (mut header, mut body) = mysteries_persist::open(&compact).expect("compact save opens");
    assert!(!body.snapshots.is_empty());

    // Simulate updated engine, core content hash, and worldgen initial hash.
    header.lock.engine = "0.0.0-prev".into();
    header.lock.mods.push(mysteries_modhost::LockedMod {
        id: "core-content".into(),
        version: "0.9.0".into(),
        content_hash: 0xcafe_babe,
    });
    body.initial_hash ^= 0xfeed;
    let migrated = mysteries_persist::seal(&header, &body);

    let reloaded = GameHandle::load(&migrated).expect("migrated compact save reloads");
    assert_eq!(reloaded.hash(), f.hash);

    let installed = rmp_serde::to_vec_named(&[mysteries_persist::mod_data::InstalledMod {
        id: "core-content".into(),
        data_version: 1,
        steps: Vec::new(),
    }])
    .expect("installed encodes");
    let removals = rmp_serde::to_vec_named(&Vec::<String>::new()).expect("removals encode");
    let reloaded_mods = GameHandle::load_with_mods(&migrated, &installed, &removals)
        .expect("migrated compact save reloads with mods");
    assert_eq!(reloaded_mods.hash(), f.hash);
    let missing: Vec<mysteries_persist::mod_data::MissingMod> =
        rmp_serde::from_slice(&reloaded_mods.missing_mods()).expect("missing decodes");
    assert!(missing.is_empty(), "installed mod is not missing");
}

/// Writes `fixtures/save-replay.json` from the native host. Run on purpose:
/// `cargo test -p mysteries-wasm --features persist --test mysteries_wasm -- --ignored save_bytes::record_fixture`.
#[test]
#[ignore]
fn record_fixture() {
    let f = fixture();
    let setup = setup(&f);
    let mut host = SessionHost::sequential(initial_state(&setup).unwrap(), controllers(&f));
    for step in &f.log {
        host.submit(SeatId(step.seat), step.cmd.clone())
            .expect("the recorded step is admitted");
    }
    let bytes = save(
        &host,
        &setup,
        SaveMeta {
            title: f.title.clone(),
            saved_at: f.saved_at.clone(),
            lock: lock(),
        },
    )
    .expect("a blank game saves");
    let state: &GameState = host.state();
    let recorded = Fixture {
        hash: state.hash().to_string(),
        save_hex: to_hex(&bytes),
        ..f
    };
    let mut text = serde_json::to_string_pretty(&recorded).expect("the fixture serialises");
    text.push('\n');
    crate::write_if_changed(FIXTURE_PATH, text.as_bytes());
}
