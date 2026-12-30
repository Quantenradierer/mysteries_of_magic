//! T-025 acceptance: a save is header + deflated MessagePack body; load replays the log and
//! checks every stored hash; save, load and continue gives the hash of never saving.

use crate::common::meta;
use std::collections::BTreeMap;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_core::GameState;
use mysteries_persist::migrate::{Migration, Raw};
use mysteries_persist::{
    initial_state, load, load_with, open, read_header, read_header_with, save, save_compact, seal,
    GameSetup, SaveError, FORMAT,
};
use mysteries_session::{ControllerKind, ReplayError, SessionHost};
use mysteries_std::ids::SeatId;

const SETUP: GameSetup = GameSetup {
    seed: 7,
    width: 60,
    height: 40,
    debug: true,
    new_game: None,
    online: false,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

/// Seats 0 and 1 are humans, set up through the host (as in the T-022 tests).
fn two_humans() -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(initial_state(&SETUP).unwrap(), kinds);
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
    let bytes = save(&host, &SETUP, meta("continue")).unwrap();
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
        save(&host, &SETUP, meta("same")).unwrap(),
        save(&host, &SETUP, meta("same")).unwrap()
    );
}

#[test]
fn the_header_reads_without_the_body() {
    let host = played_game();
    let bytes = save(&host, &SETUP, meta("slot one")).unwrap();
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
fn wizard_names_travel_in_the_header_and_leave_the_game_alone() {
    let host = played_game();
    let plain = save(&host, &SETUP, meta("names")).unwrap();
    assert!(read_header(&plain).unwrap().wizards.is_empty());
    let names = vec![mysteries_persist::SavedWizard {
        id: 7,
        name: "Ysolde".into(),
        face: None,
        race: Some("Elves".into()),
    }];
    let named = mysteries_persist::with_wizards(&plain, names.clone()).unwrap();
    assert_eq!(read_header(&named).unwrap().wizards, names);
    assert_eq!(open(&named).unwrap().1, open(&plain).unwrap().1);
    assert_eq!(load(&named).unwrap().state().hash(), host.state().hash());
    assert_eq!(
        mysteries_persist::with_wizards(&named, Vec::new()).unwrap(),
        plain,
        "no names, no extra bytes"
    );
}

#[test]
fn a_corrupted_hash_checkpoint_is_reported_on_load() {
    let host = played_game();
    let bytes = save(&host, &SETUP, meta("tampered")).unwrap();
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
    let bytes = save(&played_game(), &SETUP, meta("magic")).unwrap();
    let (mut header, body) = open(&bytes).expect("opens");

    header.magic = *b"NOPE";
    assert_eq!(
        read_header(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::BadMagic)
    );

    header.magic = *b"MYST";
    header.format = FORMAT + 1;
    assert_eq!(
        read_header(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::UnsupportedFormat(FORMAT + 1))
    );
}

#[test]
fn a_setup_that_does_not_build_the_saved_game_is_refused() {
    let bytes = save(&played_game(), &SETUP, meta("setup")).unwrap();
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
    let full = load(&save(&host, &SETUP, meta("full")).unwrap()).expect("full loads");
    let compact = save_compact(&host, &SETUP, meta("compact"), SETUP_END).expect("compacts");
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
    let bytes = save_compact(&host, &SETUP, meta("bad snapshot"), SETUP_END).expect("compacts");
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
    let bytes = save_compact(&host, &SETUP, meta("no checkpoint"), SETUP_END).expect("compacts");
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
    let bytes = save_compact(&host, &SETUP, meta("tail"), SETUP_END).expect("compacts");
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
        save_compact(&host, &SETUP, meta("mid"), ready.seq).map(|_| ()),
        Err(SaveError::NotSnapshotPoint(ready.seq))
    );
    assert_eq!(
        save_compact(&host, &SETUP, meta("missing"), 99).map(|_| ()),
        Err(SaveError::NoSuchEntry(99))
    );
}

/// T-023c regression: a save taken after an end of turn with no pipeline phases loads,
/// and continues to the hashes of the game that wrote it.
#[test]
fn a_save_after_an_end_of_turn_with_no_phases_loads_and_continues() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    host.submit(seat(0), Command::Spawn { x: 3, y: 0 }).unwrap();

    let bytes = save(&host, &SETUP, meta("after end of turn")).unwrap();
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

/// T-055: format 2 wrote the setup's seed as `rng_seed`. Format 3 renamed it to `seed`.
fn no_header_step(_: &mut Raw) -> Result<(), String> {
    Ok(())
}

fn seed_back_to_seed(body: &mut Raw) -> Result<(), String> {
    body.field_mut(&["setup"])
        .ok_or("no setup")?
        .rename_key("rng_seed", "seed")
}

const CHAIN: &[Migration] = &[Migration {
    from: 2,
    to: 3,
    header: no_header_step,
    body: seed_back_to_seed,
}];

/// Rewrites a current save as an older one: sets its format, renames the setup's `seed`, and
/// seals it again with the layout `seal` uses.
fn as_format_two(bytes: &[u8]) -> Vec<u8> {
    let head_len = u32::from_le_bytes(bytes[0..4].try_into().unwrap()) as usize;
    let mut head: Raw = rmp_serde::from_slice(&bytes[4..4 + head_len]).unwrap();
    let packed = miniz_oxide::inflate::decompress_to_vec(&bytes[4 + head_len..]).unwrap();
    let mut body: Raw = rmp_serde::from_slice(&packed).unwrap();
    *head.get_mut("format").unwrap() = Raw::UInt(2);
    body.field_mut(&["setup"])
        .unwrap()
        .rename_key("seed", "rng_seed")
        .unwrap();
    let head = rmp_serde::to_vec_named(&head).unwrap();
    let packed = rmp_serde::to_vec_named(&body).unwrap();
    let mut out = (head.len() as u32).to_le_bytes().to_vec();
    out.extend_from_slice(&head);
    out.extend_from_slice(&miniz_oxide::deflate::compress_to_vec(&packed, 6));
    out
}

#[test]
fn an_old_save_is_refused_without_its_migration() {
    let old = as_format_two(&save(&played_game(), &SETUP, meta("old")).unwrap());
    assert_eq!(
        read_header(&old).map(|_| ()),
        Err(SaveError::UnsupportedFormat(2))
    );
    assert_eq!(load(&old).map(|_| ()), Err(SaveError::UnsupportedFormat(2)));
}

#[test]
fn a_format_with_no_step_in_the_chain_is_refused() {
    let bytes = save(&played_game(), &SETUP, meta("gap")).unwrap();
    let (mut header, body) = open(&bytes).expect("opens");
    header.format = 1;
    let gap = seal(&header, &body);
    assert_eq!(
        read_header_with(&gap, CHAIN).map(|_| ()),
        Err(SaveError::UnsupportedFormat(1))
    );
}

#[test]
fn an_old_save_upgrades_through_its_migration_and_the_game_continues() {
    let mut host = played_game();
    let bytes = save(&host, &SETUP, meta("upgraded")).unwrap();
    let old = as_format_two(&bytes);

    let header = read_header_with(&old, CHAIN).expect("the old header upgrades");
    assert_eq!(header.format, FORMAT);
    assert_eq!(header.title, "upgraded");
    let (_, body) = mysteries_persist::open_with(&old, CHAIN).expect("the old save opens");
    assert_eq!(body.setup, SETUP);

    let mut loaded = load_with(&old, CHAIN).expect("the old save loads through the chain");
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
fn compact_snapshot_migrates_across_ruleset_lock_and_worldgen_update() {
    let host = compact_game();
    let bytes = save_compact(&host, &SETUP, meta("migrated compact"), SETUP_END).expect("compacts");
    let (mut header, mut body) = open(&bytes).expect("opens");
    header.lock.engine = "0.0.0-old".into();
    header.lock.mods.push(mysteries_modhost::LockedMod {
        id: "core".into(),
        version: "0.9.0".into(),
        content_hash: 0xdead_beef,
    });
    // Simulate worldgen, snapshot hash, and rule-tail hash changes across updates.
    body.initial_hash ^= 0x1234;
    if let Some((_, hash)) = body.hashes.last_mut() {
        *hash ^= 0x5678;
    }
    if let Some(entry) = body.log.first_mut() {
        entry.hash ^= 0x9abc;
    }
    let migrated = seal(&header, &body);
    let installed = [mysteries_persist::mod_data::InstalledMod {
        id: "core".into(),
        data_version: 1,
        steps: Vec::new(),
    }];
    let (loaded, _mod_data, missing) =
        mysteries_persist::load_with_mods(&migrated, &installed, &[])
            .expect("migrated snapshot loads");
    assert!(missing.is_empty(), "all required mods are installed");
    assert_eq!(loaded.state().meta().turn, host.state().meta().turn);
    assert_eq!(loaded.state().map.terrain, host.state().map.terrain);
    assert_eq!(loaded.state().map.planes, host.state().map.planes);
    assert_eq!(loaded.state().cities, host.state().cities);
    assert_eq!(loaded.state().units, host.state().units);
}

#[test]
fn pure_log_only_save_still_rejects_worldgen_mismatch() {
    let host = played_game();
    let bytes = save(&host, &SETUP, meta("full")).expect("saves");
    let (header, mut body) = open(&bytes).expect("opens");
    assert!(body.snapshots.is_empty());
    body.initial_hash ^= 1;
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::SetupMismatch)
    );
}
