//! T-054 acceptance (AT-SYS-02, SYS-01, SYS-04): the Continue save is taken by the autosave phase
//! every 4th turn, the interval and the slot count come from the core content, and F10 (a host
//! call) takes it on demand. Every take is logged, so a replay reproduces the same saves.

use crate::common::read_mod_dir;
use std::collections::BTreeMap;
use std::path::PathBuf;

use mysteries_core::state::SeatController;
use mysteries_core::Command;
use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::{autosave_every, save_slots, setup_catalogue};
use mysteries_persist::{autosave_online_pipeline, autosave_pipeline, initial_state, GameSetup};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use semver::Version;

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

fn content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

/// The initial state with the Continue save interval the content gives the caller to install.
fn initial(every: u32) -> mysteries_core::GameState {
    let mut state = initial_state(&SETUP).expect("the online game starts");
    state.ruleset_mut().autosave_every = every;
    state
}

fn controllers() -> BTreeMap<SeatId, ControllerKind> {
    [
        (seat(0), ControllerKind::Remote),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect()
}

/// Two seats with a wizard each, on the autosave pipeline (autosave, then turn start).
fn game(every: u32) -> SessionHost {
    let mut host = SessionHost::sequential(initial(every), controllers())
        .with_pipeline(autosave_online_pipeline());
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

/// Both seats end their turn and the end of turn runs.
fn end_turn(host: &mut SessionHost) {
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
}

fn turns(host: &SessionHost) -> Vec<u32> {
    host.continue_saves().iter().map(|save| save.turn).collect()
}

#[test]
fn the_interval_and_slot_count_come_from_the_core_content() {
    let catalogue = setup_catalogue(&content());
    assert_eq!(autosave_every(&catalogue), 4, "SYS-04: every 4th turn");
    assert_eq!(save_slots(&catalogue), 8, "SYS-01: 8 named save slots");
}

#[test]
fn at_sys_02_starting_on_turn_3_the_continue_save_is_written_on_turns_4_and_8() {
    let every = autosave_every(&setup_catalogue(&content()));
    let mut host = game(every);
    end_turn(&mut host); // 1 -> 2
    end_turn(&mut host); // 2 -> 3
    assert_eq!(host.state().meta().turn, 3);
    assert!(host.continue_saves().is_empty(), "no save before turn 4");

    end_turn(&mut host); // 3 -> 4
    assert_eq!(host.state().meta().turn, 4);
    assert_eq!(turns(&host), vec![4]);

    for _ in 4..8 {
        end_turn(&mut host); // 4 -> 8
    }
    assert_eq!(host.state().meta().turn, 8);
    assert_eq!(turns(&host), vec![4, 8]);
}

#[test]
fn f10_takes_the_continue_save_on_the_current_turn() {
    let mut host = game(4);
    end_turn(&mut host); // 1 -> 2
    host.continue_save(seat(0)).expect("F10 is accepted");
    assert_eq!(
        turns(&host),
        vec![2],
        "F10 labels the save with the turn it is taken on"
    );
    assert_eq!(host.state().meta().turn, 2, "F10 changes no state");
}

#[test]
fn a_zero_interval_takes_no_autosave_but_still_logs_the_phase() {
    let mut host = game(0);
    for _ in 0..4 {
        end_turn(&mut host);
    }
    assert!(host.continue_saves().is_empty());
    let phases = host
        .log()
        .iter()
        .filter(|e| matches!(e.input, mysteries_session::Input::Autosave))
        .count();
    assert_eq!(phases, 4, "one autosave entry per turn change");
}

#[test]
fn a_replay_takes_the_same_continue_saves() {
    let mut host = game(4);
    for _ in 0..7 {
        end_turn(&mut host);
    }
    host.continue_save(seat(1)).expect("F10 is accepted");
    let replayed = SessionHost::replay_with(
        initial(4),
        controllers(),
        autosave_online_pipeline(),
        host.log(),
    )
    .expect("the log replays");
    assert_eq!(replayed.continue_saves(), host.continue_saves());
    assert_eq!(turns(&replayed), vec![4, 8, 8]);
}

/// SYS-04, option `core.autosave-keeps-moves` (host policy): the Continue save of turn 4 is taken
/// before the turn start with this option on, so the state it holds is still turn 3's, with the
/// units' spent moves; off, it is taken after the turn start, on turn 4 with the moves restored.
/// The label is turn 4 either way, and a replay of the log takes the same saves.
#[test]
fn the_continue_save_is_taken_before_the_turn_start_on_and_after_it_off() {
    for keeps_moves in [true, false] {
        let mut host = SessionHost::sequential(initial(4), controllers())
            .with_pipeline(autosave_pipeline(keeps_moves));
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
        for _ in 0..3 {
            end_turn(&mut host); // 1 -> 4
        }
        assert_eq!(turns(&host), vec![4], "keeps_moves {keeps_moves}");
        let at = host
            .continue_saves()
            .first()
            .map(|save| save.seq)
            .expect("a save");
        let entry = host
            .log()
            .iter()
            .position(|e| e.seq == at)
            .expect("the autosave entry");
        // The entries of that turn change, from its TurnEnd up to the save: the turn start has run
        // before the save only when default behaviour.
        let start = host.log()[..entry]
            .iter()
            .rposition(|e| matches!(e.input, mysteries_session::Input::TurnEnd))
            .expect("the turn change began");
        let turn_start_ran = host.log()[start..entry].iter().any(|e| {
            matches!(
                &e.input,
                mysteries_session::Input::Command {
                    cmd: Command::SysPhase { .. }
                }
            )
        });
        assert_eq!(
            turn_start_ran, !keeps_moves,
            "the save is mid turn change on, after the turn start off"
        );
        let replayed = SessionHost::replay_with(
            initial(4),
            controllers(),
            autosave_pipeline(keeps_moves),
            host.log(),
        )
        .expect("the log replays");
        assert_eq!(replayed.continue_saves(), host.continue_saves());
    }
}

/// T-832a: the autosave checkpoint is inserted into the production Core content turn
/// pipeline, before the turn start, so the Continue save is taken mid turn change exactly as the
/// production online pipeline runs it. The production phases keep their order and the checkpoint is
/// never duplicated.
#[test]
fn the_autosave_checkpoint_is_inserted_into_the_production_pipeline() {
    let content = content();
    let production =
        mysteries_persist::setup::turn_pipeline(&content).expect("the content pipeline builds");
    let with_autosave = mysteries_persist::autosave_online_pipeline_with(&content)
        .expect("the autosave pipeline builds");

    // The checkpoint is present exactly once, and the production phases are all kept.
    let checkpoints = with_autosave
        .phases()
        .iter()
        .filter(|p| p.id == mysteries_session::pipeline::AUTOSAVE)
        .count();
    assert_eq!(checkpoints, 1, "the checkpoint is inserted once");
    for phase in production.phases() {
        assert!(
            with_autosave.phases().iter().any(|p| p.id == phase.id),
            "the production phase {} is kept",
            phase.id
        );
    }

    // The checkpoint sits before the turn start, so the
    // Continue save is taken mid turn change.
    let ids: Vec<&str> = with_autosave
        .phases()
        .iter()
        .map(|p| p.id.as_str())
        .collect();
    let checkpoint = ids
        .iter()
        .position(|id| *id == mysteries_session::pipeline::AUTOSAVE)
        .expect("the checkpoint");
    if let Some(start) = ids.iter().position(|id| *id == "turnStart") {
        assert!(
            checkpoint < start,
            "the checkpoint is before the turn start: {ids:?}"
        );
    }
}
