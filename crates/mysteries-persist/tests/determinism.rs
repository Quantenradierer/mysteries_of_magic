//! T-026 acceptance: determinism is tested as a property over random command sequences (architecture
//! §13, NFR-03). Four properties, each run with proptest's case count (`PROPTEST_CASES`, default
//! 256; set `PROPTEST_CASES` higher for a deeper run, there is no nightly job):
//!
//! 1. replaying a log twice gives the same hashes and the same log;
//! 2. save, load and continue mid-game gives the hashes of never saving;
//! 3. every accepted command's patch, inverted, gives the previous hash (and applied, the next);
//! 4. serialise + parse is the identity, for the state and for the save container.
//!
//! The generator draws `Step`s: seat-addressed commands, turn-ready, end of turn, timeout. The host
//! admits or refuses each one; refused steps change nothing and are not logged, so every log the
//! properties see is a legal game. A new command joins by adding an arm to `command()`.
//! An end of turn is logged (its `TurnEnd` entry, design), so replay reproduces it even with no
//! pipeline phases.

use std::collections::BTreeMap;

use mysteries_core::debug::DebugOp;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, GameState};
use mysteries_modhost::RulesetLock;
use mysteries_persist::{initial_state, load, open, save, seal, GameSetup, SaveMeta};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use proptest::prelude::*;

fn seat(n: u32) -> SeatId {
    SeatId(n)
}

/// A small map: the properties do not depend on its size, and every step hashes and copies the
/// whole state, so a 60 × 40 map made these the slowest tests in the workspace (14 s against 1.4 s).
/// The commands below draw coordinates over the whole map, so all of it is reachable.
fn setup(seed: u64) -> GameSetup {
    GameSetup {
        seed,
        width: 20,
        height: 12,
        debug: true,
        new_game: None,
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

fn meta() -> SaveMeta {
    SaveMeta {
        title: "determinism".into(),
        saved_at: "2026-12-03T10:00:00Z".into(),
        lock: RulesetLock {
            engine: "0.0.1".into(),
            mods: Vec::new(),
            options: BTreeMap::new(),
        },
    }
}

/// One step of a random game. Seats 0 and 1 are humans; seat 2 is not in the game.
#[derive(Clone, Debug)]
enum Step {
    Submit {
        seat: u32,
        cmd: Command,
    },
    TurnReady {
        seat: u32,
    },
    Timeout {
        seat: u32,
    },
    /// Runs the end of turn; the host refuses it while a seat has not ended its turn.
    EndOfTurn,
}

fn command() -> impl Strategy<Value = Command> {
    prop_oneof![
        (0u16..20, 0u16..12).prop_map(|(x, y)| Command::Spawn { x, y }),
        (0u32..6, -2i8..=2, -2i8..=2).prop_map(|(unit, dx, dy)| Command::Move { unit, dx, dy }),
        (1u32..=20).prop_map(|sides| Command::Roll { sides }),
        Just(Command::EndTurn),
        (0u16..20, 0u16..12).prop_map(|(x, y)| Command::Debug {
            op: DebugOp::AddUnit { x, y }
        }),
        (0u32..3, -50i64..=50).prop_map(|(wizard, amount)| Command::Debug {
            op: DebugOp::GiveGold { wizard, amount }
        }),
        (0u32..3).prop_map(|seat| Command::Debug {
            op: DebugOp::OpenTestDecision { seat }
        }),
    ]
}

fn step() -> impl Strategy<Value = Step> {
    let seat = 0u32..3;
    prop_oneof![
        8 => (seat.clone(), command()).prop_map(|(seat, cmd)| Step::Submit { seat, cmd }),
        2 => seat.clone().prop_map(|seat| Step::TurnReady { seat }),
        1 => seat.prop_map(|seat| Step::Timeout { seat }),
        2 => Just(Step::EndOfTurn),
    ]
}

fn steps() -> impl Strategy<Value = Vec<Step>> {
    prop::collection::vec(step(), 0..60)
}

/// A fresh host with seats 0 and 1 set up with wizards through the host itself.
fn start(seed: u64) -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(initial_state(&setup(seed)).unwrap(), kinds);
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

fn apply(host: &mut SessionHost, step: &Step) {
    // A refused step changes nothing and is not logged, so its error is not needed here.
    let _ = match step {
        Step::Submit { seat: s, cmd } => host.submit(seat(*s), cmd.clone()).map(drop),
        Step::TurnReady { seat: s } => host.turn_ready(seat(*s)).map(drop),
        Step::Timeout { seat: s } => host.timeout(seat(*s)).map(drop),
        Step::EndOfTurn => host.run_end_of_turn().map(drop),
    };
}

fn play(seed: u64, steps: &[Step]) -> SessionHost {
    let mut host = start(seed);
    for step in steps {
        apply(&mut host, step);
    }
    host
}

proptest! {
    /// Replaying the log from the setup twice gives the same hashes, the same log, and the same
    /// state as the game that wrote it.
    #[test]
    fn replaying_a_log_twice_gives_the_same_hashes(seed in any::<u64>(), steps in steps()) {
        let host = play(seed, &steps);
        let kinds = host.controllers().clone();
        let log = host.log().to_vec();
        let first = SessionHost::replay(initial_state(&setup(seed)).unwrap(), kinds.clone(), &log)
            .expect("a recorded log replays");
        let second = SessionHost::replay(initial_state(&setup(seed)).unwrap(), kinds, &log)
            .expect("a recorded log replays");
        prop_assert_eq!(first.state().hash(), host.state().hash());
        prop_assert_eq!(second.state().hash(), first.state().hash());
        prop_assert_eq!(first.log(), host.log());
        prop_assert_eq!(second.log(), first.log());
    }

    /// Saving mid-game, loading and continuing gives the hashes of never saving.
    #[test]
    fn save_and_load_mid_game_gives_the_same_hashes(
        seed in any::<u64>(),
        steps in steps(),
        split in any::<usize>(),
    ) {
        let split = split % (steps.len() + 1);
        let mut host = play(seed, &steps[..split]);
        let bytes = save(&host, &setup(seed), meta()).unwrap();
        let mut loaded = load(&bytes).expect("a fresh save loads");
        prop_assert_eq!(loaded.state().hash(), host.state().hash());
        prop_assert_eq!(loaded.log(), host.log());
        for step in &steps[split..] {
            apply(&mut host, step);
            apply(&mut loaded, step);
            prop_assert_eq!(loaded.state().hash(), host.state().hash());
        }
        prop_assert_eq!(loaded.log(), host.log());
    }

    /// Each accepted command's patch, inverted, restores the previous hash; applied to that state,
    /// it reaches the hash the host reported.
    #[test]
    fn an_accepted_patch_inverts_to_the_previous_hash(seed in any::<u64>(), steps in steps()) {
        let mut host = start(seed);
        for step in &steps {
            match step {
                Step::Submit { seat: s, cmd } => {
                    let before = host.state().clone();
                    if let Ok(msg) = host.submit(seat(*s), cmd.clone()) {
                        let mut undone = host.state().clone();
                        msg.patch.inverse().apply(&mut undone);
                        prop_assert_eq!(undone.hash(), before.hash());
                        let mut redone = before;
                        msg.patch.apply(&mut redone);
                        prop_assert_eq!(redone.hash(), msg.hash);
                    }
                }
                other => apply(&mut host, other),
            }
        }
    }

    /// Serialise + parse is the identity: the state round-trips through MessagePack, and a save
    /// re-seals to the same bytes from its parsed header and body.
    #[test]
    fn serialise_then_parse_is_the_identity(seed in any::<u64>(), steps in steps()) {
        let host = play(seed, &steps);
        let state: &GameState = host.state();
        // MessagePack, as the save's compact snapshot writes it: postcard cannot read back the
        // `ext` values (`WontImplement`), so it is only the canonical hash encoding.
        let bytes = rmp_serde::to_vec_named(state).expect("a state serialises");
        let mut parsed: GameState = rmp_serde::from_slice(&bytes).expect("a state parses");
        // Rule functions are wiring the loader installs, not state: the parsed
        // state gets them back before the comparison, as a load does.
        mysteries_rules_core::install(&mut parsed);
        prop_assert_eq!(&parsed, state);
        prop_assert_eq!(parsed.canonical_bytes(), state.canonical_bytes());
        prop_assert_eq!(parsed.hash(), state.hash());

        let save_bytes = save(&host, &setup(seed), meta()).unwrap();
        let (header, body) = open(&save_bytes).expect("a fresh save opens");
        prop_assert_eq!(&body.log, &host.log().to_vec());
        prop_assert_eq!(seal(&header, &body), save_bytes);
    }
}
