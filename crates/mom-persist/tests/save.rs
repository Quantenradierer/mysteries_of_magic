//! T-025 acceptance: a save is header + deflated MessagePack body; load replays the log and
//! checks every stored hash; save, load and continue gives the hash of never saving.

use std::collections::BTreeMap;

use mom_core::state::SeatController;
use mom_core::Command;
use mom_core::GameState;
use mom_modhost::RulesetLock;
use mom_persist::{
    initial_state, load, open, read_header, save, save_compact, seal, GameSetup, SaveError,
    SaveMeta, FORMAT,
};
use mom_session::{ControllerKind, ReplayError, SessionHost};
use mom_std::ids::SeatId;

const SETUP: GameSetup = GameSetup {
    seed: 7,
    width: 60,
    height: 40,
    debug: true,
};

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

fn meta(title: &str) -> SaveMeta {
    SaveMeta {
        title: title.into(),
        saved_at: "2026-12-03T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}

/// Seats 0 and 1 are humans, set up through the host (as in the T-022 tests).
fn two_humans() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(initial_state(SETUP), kinds);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    host
}

fn played_game() -> SessionHost {
    let mut host = two_humans();
    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();
    host.submit(seat(0), Command::Roll { sides: 20 }).unwrap();
    host
}

#[test]
fn save_load_and_continue_gives_the_same_hashes_as_never_saving() {
    let mut host = played_game();
    let bytes = save(&host, SETUP, meta("continue"));
    let mut loaded = load(&bytes).expect("the save loads");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log(), host.log());

    host.turn_ready(seat(0)).unwrap();
    loaded.turn_ready(seat(0)).unwrap();
    for _ in 0..2 {
        let want = host.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
        let got = loaded.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
        assert_eq!(got.hash, want.hash);
        assert_eq!(got.seq, want.seq);
    }
    assert_eq!(loaded.log(), host.log());
}

#[test]
fn saving_the_same_game_twice_gives_the_same_bytes() {
    let host = played_game();
    assert_eq!(
        save(&host, SETUP, meta("same")),
        save(&host, SETUP, meta("same"))
    );
}

#[test]
fn the_header_reads_without_the_body() {
    let host = played_game();
    let bytes = save(&host, SETUP, meta("slot one"));
    let head_len = u32::from_le_bytes(bytes[0..4].try_into().unwrap()) as usize;
    let header_only = &bytes[..4 + head_len];

    let header = read_header(header_only).expect("the header reads alone");
    assert_eq!(header.title, "slot one");
    assert_eq!(header.turn, 1);
    assert_eq!(header.seats.len(), 2);
    assert_eq!(header.lock.engine, "0.0.1");
    assert!(load(header_only).is_err(), "no body, no game");
}

#[test]
fn a_corrupted_hash_checkpoint_is_reported_on_load() {
    let host = played_game();
    let bytes = save(&host, SETUP, meta("tampered"));
    let (header, mut body) = open(&bytes).expect("opens");
    let last = body.log.len() - 1;
    body.log[last].hash ^= 1;
    let tampered = seal(&header, &body);
    assert_eq!(
        load(&tampered).map(|_| ()),
        Err(SaveError::Replay(ReplayError::Diverged { index: last }))
    );
}

#[test]
fn a_save_with_the_wrong_magic_or_format_is_refused() {
    let bytes = save(&played_game(), SETUP, meta("magic"));
    let (mut header, body) = open(&bytes).expect("opens");

    header.magic = *b"NOPE";
    assert_eq!(
        read_header(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::BadMagic)
    );

    header.magic = *b"MOMR";
    header.format = FORMAT + 1;
    assert_eq!(
        read_header(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::UnsupportedFormat(FORMAT + 1))
    );
}

#[test]
fn a_setup_that_does_not_build_the_saved_game_is_refused() {
    let bytes = save(&played_game(), SETUP, meta("setup"));
    let (header, mut body) = open(&bytes).expect("opens");
    body.setup.seed += 1;
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::SetupMismatch)
    );
}

/// The seq of the `CreateWizard` for seat 1: the last setup input, so the state after it is a
/// snapshot point (no seat has ended its turn yet).
const SETUP_END: u64 = 3;

fn compact_game() -> SessionHost {
    let mut host = played_game();
    host.turn_ready(seat(0)).unwrap();
    host
}

#[test]
fn a_compact_save_loads_to_the_same_hash_as_the_full_save() {
    let mut host = compact_game();
    let full = load(&save(&host, SETUP, meta("full"))).expect("full loads");
    let compact = save_compact(&host, SETUP, meta("compact"), SETUP_END).expect("compacts");
    let mut loaded = load(&compact).expect("the compact save loads");
    assert_eq!(loaded.state().hash(), full.state().hash());
    assert_eq!(loaded.state().hash(), host.state().hash());

    let (_, body) = open(&compact).expect("opens");
    assert_eq!(body.snapshots.len(), 1);
    assert_eq!(
        body.hashes.len(),
        SETUP_END as usize + 1,
        "one checkpoint per trimmed entry"
    );
    assert_eq!(body.log.len(), host.log().len() - (SETUP_END as usize + 1));
    assert_eq!(body.log[0].seq, SETUP_END + 1);

    // The tail continues the game exactly as the full game does.
    for _ in 0..2 {
        let want = host.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
        let got = loaded.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
        assert_eq!(got.hash, want.hash);
        assert_eq!(got.seq, want.seq);
    }
}

#[test]
fn a_snapshot_whose_bytes_do_not_match_its_hash_is_refused() {
    let host = compact_game();
    let bytes = save_compact(&host, SETUP, meta("bad snapshot"), SETUP_END).expect("compacts");
    let (header, mut body) = open(&bytes).expect("opens");
    let other = GameState::new(SETUP.seed + 1, SETUP.width, SETUP.height);
    body.snapshots[0].1 = rmp_serde::to_vec_named(&other).unwrap();
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::SnapshotMismatch(SETUP_END))
    );
}

#[test]
fn a_snapshot_without_a_checkpoint_is_refused() {
    let host = compact_game();
    let bytes = save_compact(&host, SETUP, meta("no checkpoint"), SETUP_END).expect("compacts");
    let (header, mut body) = open(&bytes).expect("opens");
    body.hashes.clear();
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::MissingCheckpoint(SETUP_END))
    );
}

#[test]
fn a_tampered_log_tail_is_reported_on_load() {
    let host = compact_game();
    let bytes = save_compact(&host, SETUP, meta("tail"), SETUP_END).expect("compacts");
    let (header, mut body) = open(&bytes).expect("opens");
    body.log[0].hash ^= 1;
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::Replay(ReplayError::Diverged { index: 0 }))
    );
}

#[test]
fn a_snapshot_is_refused_where_a_seat_has_already_ended_its_turn() {
    let mut host = played_game();
    let ready = host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        save_compact(&host, SETUP, meta("mid"), ready.seq).map(|_| ()),
        Err(SaveError::NotSnapshotPoint(ready.seq))
    );
    assert_eq!(
        save_compact(&host, SETUP, meta("missing"), 99).map(|_| ()),
        Err(SaveError::NoSuchEntry(99))
    );
}

/// T-023c regression (ADR-0510): a save taken after an end of turn with no pipeline phases loads,
/// and continues to the hashes of the game that wrote it.
#[test]
fn a_save_after_an_end_of_turn_with_no_phases_loads_and_continues() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();

    let bytes = save(&host, SETUP, meta("after end of turn"));
    let mut loaded = load(&bytes).expect("the save loads past its end of turn");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log(), host.log());

    host.turn_ready(seat(0)).unwrap();
    loaded.turn_ready(seat(0)).unwrap();
    let want = host.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
    let got = loaded.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
    assert_eq!(got.hash, want.hash);
    assert_eq!(loaded.log(), host.log());
}
