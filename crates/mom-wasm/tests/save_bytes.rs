//! T-025b acceptance: the browser core writes the same save bytes as the native host, and loads
//! native saves. `fixtures/save-replay.json` holds one recorded game (setup, log, final hash and
//! the native save bytes). The native side records it (`record_fixture`, ignored) through
//! `mom-persist` directly; the test below drives the wasm-facing `SessionHandle` with the same
//! log and must reproduce those bytes. The Node test (`packages/client-web/scripts/save-node.mjs`)
//! checks the same fixture through the real WASM build.

use std::collections::BTreeMap;

use mom_core::{Command, GameState};
use mom_modhost::RulesetLock;
use mom_persist::{initial_state, save, GameSetup, SaveMeta};
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::SeatId;
use mom_wasm::SessionHandle;
use serde::{Deserialize, Serialize};

const FIXTURE: &str = include_str!("../../../fixtures/save-replay.json");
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
fn play(f: &Fixture) -> SessionHandle {
    let kinds = rmp_serde::to_vec(&f.controllers).expect("controllers encode");
    let mut handle = SessionHandle::new(&f.seed, f.width, f.height, f.debug, &kinds)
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
    let bytes = handle.save(&f.title, &f.saved_at);
    assert_eq!(to_hex(&bytes), f.save_hex);
}

#[test]
fn the_wasm_handle_loads_the_native_bytes_and_saves_them_again() {
    let f = fixture();
    let bytes = from_hex(&f.save_hex);
    let loaded = SessionHandle::load(&bytes).unwrap_or_else(|_| panic!("the native save loads"));
    assert_eq!(loaded.hash(), f.hash);
    assert_eq!(loaded.save(&f.title, &f.saved_at), bytes);
}

/// Writes `fixtures/save-replay.json` from the native host. Run on purpose:
/// `cargo test -p mom-wasm --test save_bytes -- --ignored record_fixture`.
#[test]
#[ignore]
fn record_fixture() {
    let f = fixture();
    let setup = setup(&f);
    let mut host = SessionHost::sequential(initial_state(setup), controllers(&f));
    for step in &f.log {
        host.submit(SeatId(step.seat), step.cmd.clone())
            .expect("the recorded step is admitted");
    }
    let bytes = save(
        &host,
        setup,
        SaveMeta {
            title: f.title.clone(),
            saved_at: f.saved_at.clone(),
            lock: lock(),
        },
    );
    let state: &GameState = host.state();
    let recorded = Fixture {
        hash: state.hash().to_string(),
        save_hex: to_hex(&bytes),
        ..f
    };
    let mut text = serde_json::to_string_pretty(&recorded).expect("the fixture serialises");
    text.push('\n');
    std::fs::write(FIXTURE_PATH, text).expect("the fixture is written");
}
