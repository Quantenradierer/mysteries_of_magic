//! T-042a acceptance (Rust side): the filtered view patches of the recorded game in
//! `fixtures/save-replay.json`, for seat 0, rebuild that seat's view after every command, and
//! `fixtures/view-replay.json` is what the core computes now. The TypeScript store
//! replays the same file in `packages/client-sdk/view-replay.test.ts`.

use std::collections::BTreeMap;

use mysteries_core::state::TableKey;
use mysteries_core::{Command, GameState};
use mysteries_session::filter::{apply, filter, ViewPatch};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use serde::{Deserialize, Serialize};

const SAVE: &str = include_str!("../../../fixtures/save-replay.json");
const VIEW_PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../fixtures/view-replay.json"
);
const SEAT: u32 = 0;

#[derive(Deserialize)]
struct Save {
    seed: String,
    width: u16,
    height: u16,
    debug: bool,
    controllers: Vec<(u32, ControllerKind)>,
    log: Vec<Step>,
}

#[derive(Deserialize)]
struct Step {
    seat: u32,
    cmd: Command,
}

/// A seat view in the wire shape of `SeatViewWire` (`packages/client-sdk/generated/SeatView.d.ts`).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Wire {
    entities: Vec<(TableKey, Vec<u8>, Vec<u8>)>,
    terrain: Vec<(u32, u32)>,
}

#[derive(Debug, PartialEq, Eq, Serialize, Deserialize)]
struct Replay {
    seat: u32,
    initial: Wire,
    steps: Vec<ViewPatch>,
    #[serde(rename = "final")]
    last: Wire,
}

fn wire(view: &SeatView) -> Wire {
    Wire {
        entities: view
            .entities
            .iter()
            .map(|((t, k), r)| (*t, k.clone(), r.clone()))
            .collect(),
        terrain: view.terrain.iter().map(|(i, t)| (*i, *t)).collect(),
    }
}

fn save() -> Save {
    serde_json::from_str(SAVE).expect("the save fixture parses")
}

/// A fresh session host for the recorded game, as `GameHandle::new` builds it.
fn host_of(f: &Save) -> SessionHost {
    let seed = f.seed.parse().expect("seed");
    let state = if f.debug {
        GameState::new_debug(seed, f.width, f.height)
    } else {
        GameState::new(seed, f.width, f.height)
    };
    let kinds: BTreeMap<SeatId, ControllerKind> = f
        .controllers
        .iter()
        .map(|(s, k)| (SeatId(*s), *k))
        .collect();
    SessionHost::sequential(state, kinds)
}

/// Replays the recorded log through the session host and filters each command's patch for seat 0.
fn record() -> Replay {
    let f = save();
    let mut host = host_of(&f);
    let scope = ViewScope::Seat(SeatId(SEAT));
    let mut view = project(host.state(), scope);
    let initial = wire(&view);
    let mut steps = Vec::new();
    for step in &f.log {
        let msg = host
            .submit(SeatId(step.seat), step.cmd.clone())
            .expect("the recorded step is admitted");
        let patch = filter(&view, host.state(), scope, &msg.patch);
        apply(&mut view, &patch);
        assert_eq!(view, project(host.state(), scope), "the stream drifted");
        steps.push(patch);
    }
    Replay {
        seat: SEAT,
        initial,
        steps,
        last: wire(&view),
    }
}

#[test]
fn filtered_stream_rebuilds_the_seat_view() {
    let replay = record();
    assert!(replay.steps.iter().any(|p| !p.ops.is_empty()));
    let scope = ViewScope::Seat(SeatId(SEAT));
    let f = save();
    let mut host = host_of(&f);
    for step in &f.log {
        host.submit(SeatId(step.seat), step.cmd.clone())
            .expect("admitted");
    }
    assert_eq!(replay.last, wire(&project(host.state(), scope)));
}

#[test]
fn view_fixture_matches_the_core() {
    let text = std::fs::read_to_string(VIEW_PATH).expect("fixtures/view-replay.json exists");
    let recorded: Replay = serde_json::from_str(&text).expect("the view fixture parses");
    assert_eq!(
        recorded,
        record(),
        "re-record with the ignored `record_fixture` test"
    );
}

/// Writes `fixtures/view-replay.json`. Run on purpose:
/// `cargo test -p mysteries-wasm --features session --test mysteries_wasm -- --ignored view_patches::record_fixture`.
#[test]
#[ignore]
fn record_fixture() {
    let text = serde_json::to_string_pretty(&record()).expect("the replay serialises") + "\n";
    crate::write_if_changed(VIEW_PATH, text.as_bytes());
}
