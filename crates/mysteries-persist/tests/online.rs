//! T-041: an online game's save carries the online flag, so a load replays it with the
//! turn pipeline the server ran it with. Without it, the logged end of turn does not replay.

use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_modhost::RulesetLock;
use mysteries_persist::{initial_state, load, online_pipeline, open, save, GameSetup, SaveMeta};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;

const SETUP: GameSetup = GameSetup {
    seed: 3,
    width: 30,
    height: 20,
    debug: false,
    new_game: None,
    online: true,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn meta() -> SaveMeta {
    SaveMeta {
        title: "online".into(),
        saved_at: "2026-12-03T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}

/// Two remote seats with a wizard each, on the online pipeline (as `mysteries_server` builds them).
fn two_seats() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Remote),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let state = initial_state(&SETUP).unwrap();
    let mut host = SessionHost::sequential(state, kinds).with_pipeline(online_pipeline());
    for s in 0..2 {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::RemoteHuman,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

#[test]
fn an_online_game_with_an_end_of_turn_saves_and_loads_to_the_same_hash() {
    let mut host = two_seats();
    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());
    host.run_end_of_turn().unwrap();
    assert_eq!(
        host.state().meta().turn,
        2,
        "the end of turn moved the turn"
    );

    let bytes = save(&host, &SETUP, meta()).expect("the online game saves");
    let (_, body) = open(&bytes).unwrap();
    assert!(
        body.setup.online,
        "the save records that the game is online"
    );

    let loaded = load(&bytes).expect("the online save loads with its pipeline");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log().len(), host.log().len());
    assert_eq!(loaded.state().meta().turn, 2);
}
