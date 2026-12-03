//! T-008 acceptance: command envelope, handler registry, visibility on every event, rejected
//! commands change nothing, and the `Simulation` trait.

use mom_core::state::SeatController;
use mom_core::{Command, CommandEnvelope, GameState, Reject, Simulation, Visibility};
use mom_std::ids::{SeatId, WizardId};
use mom_std::rng::Rng;

fn env(cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 1,
        seat: SeatId(0),
        turn: 1,
        client_ref: None,
        cmd,
    }
}

/// A random command of any kind. Coordinates and dice sometimes fall outside the rules, so
/// both accepted and rejected commands come up.
fn random_command(rng: &mut Rng) -> Command {
    match rng.below(8) {
        0 => Command::Spawn {
            x: rng.below(70) as u16,
            y: rng.below(50) as u16,
        },
        1 => Command::Move {
            unit: rng.below(4),
            dx: rng.below(5) as i8 - 2,
            dy: rng.below(5) as i8 - 2,
        },
        2 => Command::Roll {
            sides: rng.below(3) * 6,
        },
        3 => Command::EndTurn,
        4 => Command::SetSeat {
            seat: SeatId(rng.below(4)),
            controller: match rng.below(4) {
                0 => SeatController::LocalHuman,
                1 => SeatController::RemoteHuman,
                2 => SeatController::AiProfile {
                    profile: "test:ai/balanced".into(),
                },
                _ => SeatController::Empty,
            },
        },
        5 => Command::CreateWizard {
            seat: SeatId(rng.below(4)),
        },
        6 => Command::Decide {
            decision: rng.below(3),
            option: "a".into(),
        },
        _ => Command::SetOption {
            wizard: rng.below(3),
            option: "test:option/gate".into(),
            value: mom_core::options::OptionValue::Bool(rng.below(2) == 1),
        },
    }
}

fn kind_index(cmd: &Command) -> usize {
    match cmd {
        Command::Spawn { .. } => 0,
        Command::Move { .. } => 1,
        Command::Roll { .. } => 2,
        Command::EndTurn => 3,
        Command::SetSeat { .. } => 4,
        Command::CreateWizard { .. } => 5,
        Command::Decide { .. } => 6,
        Command::SetOption { .. } => 7,
        // `random_command` never draws a debug op; those are covered in tests/debug.rs.
        Command::Debug { .. } => unreachable!("random_command makes no debug ops"),
        // Phases are host-issued; tests/phase.rs covers them.
        Command::SysPhase { .. } => unreachable!("random_command makes no phases"),
    }
}

#[test]
fn a_rejected_command_leaves_the_hash_unchanged_for_every_kind() {
    // The toy hook accepts EndTurn; the runaway hook rejects it at run time.
    let hooks = [
        mom_core::TOY_HOOK,
        "fn on_end_turn(counter, turn) { loop { } }",
    ];
    let mut accepted = [false; 8];
    let mut rejected = [false; 8];
    for hook in hooks {
        let mut s = GameState::with_hook(7, 60, 40, hook);
        let mut rng = Rng::from_seed(0x5eed);
        for seq in 0..2000 {
            let cmd = random_command(&mut rng);
            let kind = kind_index(&cmd);
            let before = s.hash();
            let mut e = env(cmd.clone());
            e.seq = seq;
            match s.apply_envelope(&e) {
                Ok(outcome) => {
                    accepted[kind] = true;
                    assert_eq!(outcome.hash, s.hash());
                }
                Err(_) => {
                    rejected[kind] = true;
                    assert_eq!(s.hash(), before, "rejected {cmd:?} changed the state");
                }
            }
        }
    }
    // The sweep never opens a decision, so Decide is always rejected here. Its acceptance is
    // tested by the decision module's unit tests. SetOption needs a wizard of seat 0, which
    // turn-1 setup rarely produces in this sweep; its acceptance is tested in tests/options.rs.
    assert_eq!(
        accepted,
        [true, true, true, true, true, true, false, false],
        "every reachable kind must be accepted at least once"
    );
    assert_eq!(
        rejected, [true; 8],
        "every kind must be rejected at least once"
    );
}

#[test]
fn every_event_carries_a_visibility_and_the_envelope_seq() {
    let mut s = GameState::new(7, 60, 40);
    let spawn = s
        .apply_envelope(&CommandEnvelope {
            seq: 42,
            ..env(Command::Spawn { x: 5, y: 6 })
        })
        .unwrap();
    assert_eq!(spawn.events[0].seq, 42);
    assert_eq!(
        spawn.events[0].vis,
        Visibility::Tile {
            plane: 0,
            x: 5,
            y: 6
        }
    );

    let moved = s
        .apply(&Command::Move {
            unit: 1,
            dx: 1,
            dy: 0,
        })
        .unwrap();
    assert_eq!(
        moved.events[0].vis,
        Visibility::Tile {
            plane: 0,
            x: 6,
            y: 6
        }
    );

    let rolled = s.apply(&Command::Roll { sides: 6 }).unwrap();
    assert_eq!(rolled.events[0].vis, Visibility::All);

    let ended = s.apply(&Command::EndTurn).unwrap();
    assert_eq!(ended.events[0].vis, Visibility::All);
    assert_eq!(
        ended.events[0].turn, 2,
        "events carry the turn after the command"
    );
}

#[test]
fn each_visibility_variant_serialises_with_its_tag() {
    let cases = [
        (Visibility::All, r#""All""#.to_string()),
        (Visibility::Owner(WizardId(3)), r#"{"Owner":3}"#.to_string()),
        (
            Visibility::Tile {
                plane: 1,
                x: 2,
                y: 3,
            },
            r#"{"Tile":{"plane":1,"x":2,"y":3}}"#.to_string(),
        ),
    ];
    for (vis, json) in cases {
        assert_eq!(serde_json::to_string(&vis).unwrap(), json);
        let back: Visibility = serde_json::from_str(&json).unwrap();
        assert_eq!(back, vis);
    }
}

#[test]
fn envelope_seq_crosses_as_a_decimal_string() {
    let e = CommandEnvelope {
        seq: u64::MAX,
        seat: SeatId(2),
        turn: 1,
        client_ref: Some(9),
        cmd: Command::EndTurn,
    };
    let json = serde_json::to_string(&e).unwrap();
    assert_eq!(
        json,
        format!(
            r#"{{"seq":"{}","seat":2,"turn":1,"client_ref":9,"cmd":{{"t":"EndTurn"}}}}"#,
            u64::MAX
        )
    );
    let back: CommandEnvelope = serde_json::from_str(&json).unwrap();
    assert_eq!(back, e);
}

#[test]
fn outcome_patch_inverts_the_command() {
    let mut s = GameState::new(7, 60, 40);
    let before = s.hash();
    let out = s.apply(&Command::Spawn { x: 1, y: 1 }).unwrap();
    out.patch.inverse().apply(&mut s);
    assert_eq!(s.hash(), before);
}

#[test]
fn game_state_implements_the_simulation_trait() {
    let mut s = GameState::new(7, 60, 40);
    let out = Simulation::apply(&mut s, &env(Command::Spawn { x: 1, y: 1 })).unwrap();
    assert_eq!(Simulation::hash(&s), out.hash);
    assert_eq!(Simulation::snapshot(&s), s.clone());
    assert_eq!(
        Simulation::explain(&s, &mom_core::ExplainQuery, SeatId(0)),
        Err(Reject::Unsupported)
    );
}
