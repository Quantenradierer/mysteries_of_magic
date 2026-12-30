//! T-022 acceptance: the session host admits commands by turn, authenticates seats to wizards,
//! logs every accepted input with its hash, and a log replays to the same hashes.

use crate::common::{controllers, fresh_state, seat, spawn};

use mysteries_core::debug::DebugOp;
use mysteries_core::state::SeatController;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_session::{ControllerKind, ReplayError, SessionError, SessionHost};

/// Seats 0 and 1 are humans; both are set up with a wizard through the host itself.
fn two_humans() -> SessionHost {
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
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

#[test]
fn a_command_from_a_seat_whose_turn_it_is_not_is_rejected_not_your_turn() {
    let mut host = two_humans();
    assert_eq!(host.active_seat(), Some(seat(0)));
    let hash = host.state().hash();
    let logged = host.log().len();

    assert_eq!(
        host.submit(seat(1), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.state().hash(),
        hash,
        "a refused command changes nothing"
    );
    assert_eq!(host.log().len(), logged, "and is not logged");

    host.submit(seat(0), spawn(1)).unwrap();
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.submit(seat(0), spawn(2)).map(|_| ()),
        Err(SessionError::NotYourTurn),
        "seat 0 has finished its turn"
    );
    host.submit(seat(1), spawn(2)).unwrap();
}

#[test]
fn passive_ai_and_empty_seats_never_act_and_passive_never_blocks() {
    let kinds = controllers(&[
        (0, ControllerKind::Local),
        (1, ControllerKind::Passive),
        (2, ControllerKind::Ai),
        (3, ControllerKind::Empty),
        (4, ControllerKind::Local),
    ]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    for s in [0, 1, 2, 4] {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        host.submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .unwrap();
    }
    assert_eq!(host.active_seat(), Some(seat(0)));

    host.turn_ready(seat(0)).unwrap();
    assert_eq!(
        host.active_seat(),
        Some(seat(4)),
        "the passive seat is skipped"
    );
    assert_eq!(
        host.submit(seat(1), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.submit(seat(2), spawn(1)).map(|_| ()),
        Err(SessionError::NotYourTurn)
    );
    assert_eq!(
        host.submit(seat(3), spawn(1)).map(|_| ()),
        Err(SessionError::SeatEmpty(3))
    );

    host.turn_ready(seat(4)).unwrap();
    assert_eq!(host.active_seat(), None);
    assert!(host.end_of_turn_due(), "every acting seat is ready");
    assert_eq!(host.scheduler_id(), "core.sequential");
}

#[test]
fn an_unknown_seat_is_rejected() {
    let mut host = two_humans();
    assert_eq!(
        host.submit(seat(9), spawn(1)).map(|_| ()),
        Err(SessionError::UnknownSeat(9))
    );
}

#[test]
fn a_seat_without_a_wizard_cannot_play() {
    let kinds = controllers(&[(0, ControllerKind::Local)]);
    let mut host = SessionHost::sequential(fresh_state(), kinds);
    assert_eq!(
        host.submit(seat(0), spawn(1)).map(|_| ()),
        Err(SessionError::NoWizard(0))
    );
}

#[test]
fn a_core_rejection_is_reported_and_neither_changes_state_nor_takes_a_seq() {
    let mut host = two_humans();
    let logged = host.log().len();
    let hash = host.state().hash();
    assert_eq!(
        host.submit(
            seat(0),
            Command::Move {
                unit: 99,
                dx: 1,
                dy: 0
            }
        )
        .map(|_| ()),
        Err(SessionError::Core(Reject::UnknownUnit(99)))
    );
    assert_eq!(host.state().hash(), hash);
    assert_eq!(host.log().len(), logged);

    let msg = host.submit(seat(0), spawn(1)).unwrap();
    assert_eq!(msg.seq, host.log().last().unwrap().seq);
    assert_eq!(msg.seq, (logged as u64), "seq counts accepted inputs only");
}

#[test]
fn a_host_message_carries_events_patch_and_hash_of_the_command() {
    let mut host = two_humans();
    let before = host.state().clone();
    let msg = host.submit(seat(0), Command::Roll { sides: 6 }).unwrap();
    assert!(msg
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::Rolled { sides: 6, .. })));
    assert_eq!(msg.hash, host.state().hash());
    let mut rebuilt = before;
    msg.patch.apply(&mut rebuilt);
    assert_eq!(
        rebuilt.hash(),
        msg.hash,
        "the patch takes the old state to the new one"
    );
}

#[test]
fn a_decide_from_another_seat_is_admitted_but_the_core_checks_the_owner() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.submit(
        seat(1),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 1 },
        },
    )
    .unwrap();
    let id = host
        .state()
        .decisions
        .iter()
        .next()
        .map(|(id, _)| id.0)
        .expect("the probe is open");
    assert_eq!(
        host.submit(
            seat(0),
            Command::Decide {
                decision: id,
                option: "a".into(),
            }
        )
        .map(|_| ()),
        Err(SessionError::Core(Reject::NotYourDecision(id)))
    );
    host.submit(
        seat(1),
        Command::Decide {
            decision: id,
            option: "a".into(),
        },
    )
    .unwrap();
}

#[test]
fn replaying_the_log_on_a_fresh_host_gives_the_same_hash_after_every_command() {
    let kinds = || controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    host.submit(seat(0), Command::Roll { sides: 20 }).unwrap();
    host.turn_ready(seat(0)).unwrap();
    host.submit(
        seat(1),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 1 },
        },
    )
    .unwrap();
    let log = host.log().to_vec();
    // The setup goes through the same log, so a fresh host starts from the untouched state.
    let replayed = SessionHost::replay(fresh_state(), kinds(), &log).expect("the log replays");
    assert_eq!(replayed.log(), log.as_slice());
    assert_eq!(replayed.state().hash(), host.state().hash());
    for (got, want) in replayed.log().iter().zip(log.iter()) {
        assert_eq!(got.hash, want.hash);
    }
}

#[test]
fn a_tampered_log_does_not_replay() {
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    let mut log = host.log().to_vec();
    let last = log.len() - 1;
    log[last].hash ^= 1;
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    assert_eq!(
        SessionHost::replay(fresh_state(), kinds, &log).map(|_| ()),
        Err(ReplayError::Diverged { index: last })
    );
}

#[test]
fn a_log_entry_for_an_unknown_seat_is_refused_on_replay() {
    let mut host = two_humans();
    host.submit(seat(0), spawn(3)).unwrap();
    let mut log = host.log().to_vec();
    log[2].seat = seat(9);
    let kinds = controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Remote)]);
    assert_eq!(
        SessionHost::replay(fresh_state(), kinds, &log).map(|_| ()),
        Err(ReplayError::Rejected {
            index: 2,
            error: SessionError::UnknownSeat(9)
        })
    );
}

#[test]
fn the_seq_and_hash_are_decimal_strings_on_the_wire() {
    let mut host = two_humans();
    let msg = host.submit(seat(0), spawn(1)).unwrap();
    let json = serde_json::to_string(&msg).unwrap();
    assert!(json.contains(&format!("\"seq\":\"{}\"", msg.seq)), "{json}");
    assert!(
        json.contains(&format!("\"hash\":\"{}\"", msg.hash)),
        "{json}"
    );
}

/// T-023c: with no pipeline phases, an end of turn is still logged, so the log replays
/// past it: the seat's next command is admitted in the new turn.
#[test]
fn an_end_of_turn_with_no_phases_is_logged_and_the_log_replays() {
    let mut host = two_humans();
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    host.submit(seat(0), spawn(3)).unwrap();

    let replayed = SessionHost::replay(fresh_state(), host.controllers().clone(), host.log())
        .expect("the log with its end of turn replays");
    assert_eq!(replayed.log(), host.log());
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn mysteries_982_turn_ready_resolves_expired_decisions_to_default() {
    use mysteries_core::state::MetaWriter;
    use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
    let mut s = two_humans().state().clone();
    s.phase_rules_mut().register_events("tick", |tx| {
        let next = tx.state().meta().turn + 1;
        MetaWriter::new(tx, ()).set_turn(next);
        Ok(Vec::new())
    });
    let pipeline = TurnPipeline::build(
        &[PhaseDef {
            id: "tick".into(),
            rule: "tick".into(),
            window: false,
            after: None,
            before: None,
        }],
        &[],
    )
    .unwrap();
    let mut host = SessionHost::sequential(
        s,
        controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Local)]),
    )
    .with_pipeline(pipeline);
    host.submit(
        seat(0),
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 0 },
        },
    )
    .unwrap();
    assert!(!host.state().decisions.is_empty());
    // OpenTestDecision has deadline = turn + 1 (2): on turn 1 it stays open, and tick advances to turn 2.
    host.turn_ready(seat(0)).unwrap();
    host.turn_ready(seat(1)).unwrap();
    host.run_end_of_turn().unwrap();
    assert_eq!(host.state().meta().turn, 2);
    assert!(!host.state().decisions.is_empty());

    // On turn 2, turn_ready_msgs sees deadline (2) <= turn (2), resolves the decision to its
    // default, and returns both the Decide message and the TurnReady message with sequential seqs.
    let msgs = host.turn_ready_msgs(seat(0)).unwrap();
    assert_eq!(msgs.len(), 2, "expected Decide + TurnReady messages");
    assert_eq!(
        msgs[1].seq,
        msgs[0].seq + 1,
        "TurnReady seq must follow Decide seq without skipping"
    );
    assert!(
        host.state().decisions.is_empty(),
        "expired decision should be resolved to its default on turn_ready"
    );
}

#[test]
fn t958_submit_player_enforces_allow_list_and_toy_ruleset_gate() {
    use mysteries_core::state::SeatController;
    let mut host = two_humans();
    // Host-internal setup works via `submit`, while `submit_player` refuses setup/system commands.
    for cmd in [
        Command::SetSeat {
            seat: seat(0),
            controller: SeatController::LocalHuman,
        },
        Command::CreateWizard { seat: seat(0) },
        Command::SetCityOwner { city: 1, wizard: 1 },
        Command::SetStartingGold {
            wizard: 1,
            gold: 999,
        },
        Command::SetStartingWizard {
            wizard: 1,
            realm_books: Default::default(),
            skill_points: 10,
            alchemy: false,
        },
        Command::SetStartingSpells {
            wizard: 1,
            picks: Vec::new(),
        },
        Command::SetStartingTraits {
            wizard: 1,
            wizard_traits: Vec::new(),
            banner: None,
        },
        Command::SetStartingGrade {
            city: 1,
            key: "grade".into(),
            grade: 1,
        },
        Command::SetAiProfile {
            wizard: 1,
            personality: None,
            objective: None,
        },
        Command::SysPhase {
            phase: "p".into(),
            rule: "r".into(),
        },
    ] {
        assert_eq!(
            host.submit_player(seat(0), cmd.clone()).map(|_| ()),
            Err(SessionError::SystemOnly),
            "expected SystemOnly for {cmd:?}"
        );
    }

    // Toy ruleset allows Spawn/Roll through `submit_player`.
    assert!(host.submit_player(seat(0), spawn(1)).is_ok());
    assert!(host
        .submit_player(seat(0), Command::Roll { sides: 6 })
        .is_ok());

    // Non-toy ruleset (`forbid_toy_commands = true`) refuses Spawn, Move, Roll.
    let mut non_toy = fresh_state();
    non_toy.ruleset_mut().forbid_toy_commands = true;
    let mut non_toy_host = SessionHost::sequential(
        non_toy,
        controllers(&[(0, ControllerKind::Local), (1, ControllerKind::Local)]),
    );
    non_toy_host
        .submit(
            seat(0),
            Command::SetSeat {
                seat: seat(0),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
    non_toy_host
        .submit(seat(0), Command::CreateWizard { seat: seat(0) })
        .unwrap();
    for cmd in [
        Command::Spawn { x: 1, y: 1 },
        Command::Move {
            unit: 1,
            dx: 1,
            dy: 0,
        },
        Command::Roll { sides: 6 },
    ] {
        assert_eq!(
            non_toy_host.submit_player(seat(0), cmd.clone()).map(|_| ()),
            Err(SessionError::SystemOnly),
            "expected SystemOnly for toy command {cmd:?} in non-toy ruleset"
        );
    }
}

#[test]
fn eliminated_seat_in_three_seat_sequential_game_is_excluded_and_turn_advances() {
    use mysteries_core::state::{City, Unit};
    use mysteries_map::{MapState, TileRef};
    use mysteries_std::ids::{CityId, UnitId, WizardId};
    use mysteries_std::value::Value;

    let kinds = controllers(&[
        (0, ControllerKind::Local),
        (1, ControllerKind::Remote),
        (2, ControllerKind::Remote),
    ]);
    let mut state = fresh_state();
    mysteries_rules_core::install(&mut state);
    state.ruleset_mut().max_stack = 9;
    state.ruleset_mut().move_costs.set("walking", 0, 2);
    state.ruleset_mut().conquest = Some(Default::default());
    state.map = MapState::with_seats(state.map.planes.clone(), 3).unwrap();
    // Place one city for each of the 3 seats and one attacker unit for seat 0 adjacent to seat 2's city.
    for (id, (x, y)) in [(1, (1, 1)), (2, (20, 20)), (3, (10, 10))] {
        let mut c = mysteries_core::state::Components::new();
        c.insert("population".into(), Value::Int(4));
        state.cities.insert(CityId(id), City { x, y, c });
    }
    state.units.insert(
        UnitId(1),
        Unit {
            x: 9,
            y: 10,
            c: Default::default(),
            owner: Some(WizardId(1)),
            moves_left: 4,
        },
    );

    let initial_state = state.clone();
    let mut host = SessionHost::sequential(state, kinds.clone());
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
        (2, SeatController::RemoteHuman),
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
    for (city, s) in [(1, 0), (2, 1), (3, 2)] {
        let wiz = host.wizard_for(seat(s)).unwrap();
        host.submit(
            seat(s),
            Command::SetCityOwner {
                city,
                wizard: wiz.0,
            },
        )
        .unwrap();
    }

    assert_eq!(host.active_seat(), Some(seat(0)));
    assert!(!host.is_seat_defeated(seat(2)));

    // Seat 0 captures seat 2's only city.
    host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![1],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 9,
                    y: 10,
                },
                TileRef {
                    plane: 0,
                    x: 10,
                    y: 10,
                },
            ],
        },
    )
    .unwrap();
    let dec_id = host.state().decisions.iter().next().map(|(id, _)| id.0);
    if let Some(decision) = dec_id {
        host.submit(
            seat(0),
            Command::Decide {
                decision,
                option: "occupy".into(),
            },
        )
        .unwrap();
    }

    assert!(
        host.is_seat_defeated(seat(2)),
        "seat 2 must be defeated after losing its only city and units"
    );

    // Seat 0 ends turn -> active_seat advances to seat 1, and seat 2 is excluded.
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(host.active_seat(), Some(seat(1)));
    assert_eq!(host.awaiting_seats(), vec![seat(1)]);

    // Seat 1 ends turn -> end of turn is due immediately without waiting for seat 2.
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());
    assert!(host.awaiting_seats().is_empty());
    host.run_end_of_turn().unwrap();

    // Next turn: only seats 0 and 1 act.
    assert_eq!(host.active_seat(), Some(seat(0)));
    host.turn_ready(seat(0)).unwrap();
    assert_eq!(host.active_seat(), Some(seat(1)));
    host.turn_ready(seat(1)).unwrap();
    assert!(host.end_of_turn_due());

    // Log replays cleanly with the same final state hash.
    let replayed = SessionHost::replay(initial_state, kinds, host.log()).unwrap();
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn dispel_command_is_rejected_as_a_player_command() {
    let mut host = two_humans();
    let err = host
        .submit_player(
            seat(0),
            Command::Dispel {
                enchantment: 1,
                strength: 9999,
                factor: 1,
                mana: 0,
            },
        )
        .unwrap_err();
    assert_eq!(err, SessionError::SystemOnly);
}
