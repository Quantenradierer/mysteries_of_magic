//! T-028 acceptance (Rust side): the session-host `GameHandle` replays `fixtures/save-replay.json`
//! to the recorded hash, refuses bad input without changing state, and its seat view is the
//! projection of the host state. The browser replay drives the same log through `CoreClient`.

use std::collections::BTreeMap;

use mom_core::{Command, GameState};
use mom_session::view::{project, ViewScope};
use mom_session::{ControllerKind, SessionHost};
use mom_std::ids::SeatId;
use mom_wasm::{encode_view, GameHandle};
use serde::Deserialize;

const FIXTURE: &str = include_str!("../../../fixtures/save-replay.json");

#[derive(Deserialize)]
struct Fixture {
    seed: String,
    width: u16,
    height: u16,
    debug: bool,
    controllers: Vec<(u32, ControllerKind)>,
    log: Vec<Step>,
    hash: String,
}

#[derive(Deserialize)]
struct Step {
    seat: u32,
    cmd: Command,
}

fn fixture() -> Fixture {
    serde_json::from_str(FIXTURE).expect("the fixture parses")
}

fn handle(f: &Fixture) -> GameHandle {
    let controllers = rmp_serde::to_vec(&f.controllers).expect("controllers encode");
    GameHandle::new(&f.seed, f.width, f.height, f.debug, &controllers).expect("the handle starts")
}

fn bytes(cmd: &Command) -> Vec<u8> {
    rmp_serde::to_vec_named(cmd).expect("command encodes")
}

/// The reply's tag (`Ok`, `Rejected`, `BadInput`), decoded from MessagePack.
fn tag(reply: &[u8]) -> String {
    let v: serde_json::Value = rmp_serde::from_slice(reply).expect("reply decodes");
    v["t"].as_str().expect("reply has a tag").to_string()
}

#[test]
fn replay_matches_the_fixture_hash() {
    let f = fixture();
    let mut game = handle(&f);
    for (i, step) in f.log.iter().enumerate() {
        let reply = game.submit(step.seat, &bytes(&step.cmd));
        assert_eq!(tag(&reply), "Ok", "step {i} was refused");
    }
    assert_eq!(game.hash(), f.hash);
}

#[test]
fn refused_input_changes_nothing() {
    let f = fixture();
    let mut game = handle(&f);
    for step in &f.log {
        game.submit(step.seat, &bytes(&step.cmd));
    }
    let before = game.hash();

    let garbage = game.submit(0, &[0xc1]);
    assert_eq!(tag(&garbage), "BadInput");
    // A seat without a wizard is refused by the host.
    let no_wizard = game.submit(9, &bytes(&Command::Roll { sides: 20 }));
    assert_eq!(tag(&no_wizard), "Rejected");
    assert_eq!(game.hash(), before);
}

#[test]
fn seat_view_is_the_projection_of_the_host_state() {
    let f = fixture();
    let mut game = handle(&f);
    let kinds: BTreeMap<SeatId, ControllerKind> = f
        .controllers
        .iter()
        .map(|(seat, kind)| (SeatId(*seat), *kind))
        .collect();
    let base = if f.debug {
        GameState::new_debug(f.seed.parse().expect("seed"), f.width, f.height)
    } else {
        GameState::new(f.seed.parse().expect("seed"), f.width, f.height)
    };
    let mut host = SessionHost::sequential(base, kinds);
    for step in &f.log {
        game.submit(step.seat, &bytes(&step.cmd));
        host.submit(SeatId(step.seat), step.cmd.clone())
            .expect("the host accepts the fixture log");
    }

    let expected = encode_view(&project(host.state(), ViewScope::Seat(SeatId(0))));
    assert!(!expected.is_empty());
    assert_eq!(game.seat_view(0), expected);
}
