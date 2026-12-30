//! T-049b: a simultaneous game's save carries its turn mode, so a load replays it under
//! `mp.simultaneous` and the timer length is kept. Each step of the game is saved and loaded, and
//! the loaded game must match the live one (state hash and log) every time.

use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_modhost::RulesetLock;
use mysteries_persist::{
    initial_state, load, online_pipeline, open, save, GameSetup, SaveMeta, TurnMode,
};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;

const SETUP: GameSetup = GameSetup {
    seed: 5,
    width: 30,
    height: 20,
    debug: false,
    new_game: None,
    online: true,
    turn: TurnMode::Simultaneous { timer_secs: 60 },
    map_demo: false,
    script_mods: Vec::new(),
};

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn meta() -> SaveMeta {
    SaveMeta {
        title: "simultaneous".into(),
        saved_at: "2026-12-04T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}

/// Two remote seats with a wizard each, on the online pipeline, under the simultaneous scheduler
/// (as `mysteries_server::session_host_for` builds a simultaneous game).
fn two_seats() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Remote),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let state = initial_state(&SETUP).unwrap();
    let mut host = SessionHost::simultaneous(state, kinds).with_pipeline(online_pipeline());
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

/// Saves and loads the game, and checks the loaded game is the live one: same hash, same log, same
/// scheduler and turn mode.
fn check_round_trip(host: &SessionHost) {
    let bytes = save(host, &SETUP, meta()).expect("the simultaneous game saves");
    let (_, body) = open(&bytes).unwrap();
    assert_eq!(body.setup.turn, TurnMode::Simultaneous { timer_secs: 60 });
    let loaded = load(&bytes).expect("the simultaneous game loads and replays");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log(), host.log());
    assert_eq!(loaded.scheduler_id(), mysteries_session::SIMULTANEOUS_ID);
    assert_eq!(loaded.awaiting_seats(), host.awaiting_seats());
}

#[test]
fn a_simultaneous_game_saves_and_replays_after_every_entry() {
    let mut host = two_seats();
    check_round_trip(&host);

    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();
    check_round_trip(&host);
    host.turn_ready(seat(0)).unwrap();
    check_round_trip(&host);
    host.turn_ready(seat(1)).unwrap();
    check_round_trip(&host);
    assert!(host.end_of_turn_due());
    host.run_end_of_turn().unwrap();
    check_round_trip(&host);
    assert_eq!(host.state().meta().turn, 2);
}

#[test]
fn a_timed_out_seat_replays_in_a_simultaneous_game() {
    let mut host = two_seats();
    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();
    host.turn_ready(seat(0)).unwrap();
    // The timer runs out for seat 1: it has no open decisions, so it is readied with a timeout.
    host.timeout(seat(1)).unwrap();
    check_round_trip(&host);
    host.run_end_of_turn().unwrap();
    check_round_trip(&host);

    // Turn 2: a seat that has ended its turn may not send commands until the next turn begins.
    host.submit(seat(0), Command::Spawn { x: 4, y: 0 })
        .expect("turn 2 has begun for every seat");
    check_round_trip(&host);
}

#[test]
fn a_simultaneous_turn_mode_is_part_of_the_save_bytes() {
    let host = two_seats();
    let bytes = save(&host, &SETUP, meta()).unwrap();
    let (_, body) = open(&bytes).unwrap();
    let sequential = GameSetup {
        turn: TurnMode::Sequential,
        ..SETUP
    };
    assert_ne!(body.setup, sequential);
    assert_eq!(body.setup.turn, SETUP.turn);
}
