//! T-051a acceptance (LP-11, design): on `mp.simultaneous` with the `between-turns` policy, a
//! declared attack locks its stacks and starts a battle, nobody is paused, and once every seat is
//! ready the battles resolve in seeded order before the end-of-turn phases. The log replays to the
//! same state.

use crate::common::{fresh_state, seat};
use std::collections::BTreeMap;

use mysteries_core::battle::{COMBAT_END, MELEE_RULE};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{BattleWriter, SeatController};
use mysteries_core::{Command, EventKind, GameState, Reject, Tx, Visibility};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::battle_auto;
use mysteries_session::pipeline::TurnPipeline;
use mysteries_session::scheduler::BetweenTurnsScheduler;
use mysteries_session::Input;
use mysteries_session::{ControllerKind, SessionHost, BETWEEN_TURNS_ID};
use mysteries_std::ids::{BattleId, UnitId};
use mysteries_std::rng::Rng;

fn kill(tx: &mut Tx, battle: BattleId, _attacker: UnitId, target: UnitId) -> Result<(), Reject> {
    let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
    combatants.remove(&target);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

fn end_quietly(
    _tx: &mut Tx,
    _battle: BattleId,
    _winner: u8,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    Ok(Vec::new())
}

/// Four humans (seats 0 to 3), each with a wizard, on a between-turns host. The state is returned
/// too, before the host takes it, so the test can replay the log from it.
fn four_humans() -> (
    GameState,
    BTreeMap<mysteries_std::ids::SeatId, ControllerKind>,
) {
    let mut state: GameState = fresh_state();
    state.map = MapState::with_seats(state.map.planes.clone(), 4).unwrap();
    let mut costs = CostTable::default();
    costs.set(mysteries_core::units::WALKING, 0, 2);
    *state.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        battle_width: 21,
        battle_height: 21,
        ..Default::default()
    };
    state.battle_rules_mut().register_melee(MELEE_RULE, kill);
    state
        .battle_rules_mut()
        .register_end(COMBAT_END, end_quietly);
    let kinds: BTreeMap<_, _> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
        (seat(2), ControllerKind::Remote),
        (seat(3), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    (state, kinds)
}

fn new_host() -> (
    SessionHost,
    GameState,
    BTreeMap<mysteries_std::ids::SeatId, ControllerKind>,
) {
    let (state, kinds) = four_humans();
    let initial = state.clone();
    let mut host = SessionHost::simultaneous_between_turns(state, kinds.clone());
    assert_eq!(host.scheduler_id(), BETWEEN_TURNS_ID);
    for s in 0..4 {
        let controller = if s == 0 {
            SeatController::LocalHuman
        } else {
            SeatController::RemoteHuman
        };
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
    (host, initial, kinds)
}

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

fn spawn_for(host: &mut SessionHost, seat_no: u32, x: u16, y: u16) -> u32 {
    let msg = host.submit(seat(seat_no), Command::Spawn { x, y }).unwrap();
    match msg.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

#[test]
fn between_turns_resolves_two_declared_battles_in_seeded_order() {
    let (mut host, initial, kinds) = new_host();
    let a1 = spawn_for(&mut host, 0, 4, 5);
    spawn_for(&mut host, 1, 5, 5);
    let a2 = spawn_for(&mut host, 2, 14, 15);
    spawn_for(&mut host, 3, 15, 15);

    // Two declared attacks: each starts a battle at once, and the attacker stays on its tile.
    for (s, unit, from) in [(0, a1, 4), (2, a2, 14)] {
        let msg = host
            .submit(
                seat(s),
                Command::UnitMove {
                    units: vec![unit],
                    path: vec![
                        tile(from, if s == 0 { 5 } else { 15 }),
                        tile(from + 1, if s == 0 { 5 } else { 15 }),
                    ],
                },
            )
            .unwrap();
        assert!(
            msg.events
                .iter()
                .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
            "a declared attack starts a battle"
        );
    }
    assert_eq!(host.state().battles.len(), 2);
    // Nobody is paused: the attackers' seats can still act and end their turn.
    assert!(host.may_act(seat(0)) && host.may_act(seat(2)));

    // The locked stack cannot move again while its battle stands.
    let locked = host.submit(
        seat(0),
        Command::UnitMove {
            units: vec![a1],
            path: vec![tile(5, 5), tile(5, 4)],
        },
    );
    assert!(matches!(
        locked,
        Err(mysteries_session::SessionError::Core(_))
    ));

    for s in 0..4 {
        host.turn_ready(seat(s)).unwrap();
    }
    assert!(host.end_of_turn_due());

    // The order the battles resolve in is the seeded permutation of their IDs.
    let ids: Vec<BattleId> = host.state().battles.iter().map(|(id, _)| *id).collect();
    let mut rng = Rng::from_seed(u128::from(host.state().hash()));
    let expected: Vec<u32> = battle_auto::order(ids, &mut rng)
        .into_iter()
        .map(|id| id.0)
        .collect();

    let msgs = host.run_end_of_turn().unwrap();
    assert!(host.state().battles.is_empty(), "both battles resolved");
    // The quiet end rule raises no `BattleEnded`, so the order is read from the acts: each battle's
    // first act, in the order they came.
    let mut ended: Vec<u32> = Vec::new();
    for e in msgs.iter().flat_map(|m| m.events.iter()) {
        if let EventKind::BattleActed { battle, .. } = e.kind {
            if ended.last() != Some(&battle) {
                ended.push(battle);
            }
        }
    }
    assert_eq!(ended, expected, "battles resolve in seeded order");

    // The battle acts are logged before the end of turn, so the phases see their results.
    let last_act = host
        .log()
        .iter()
        .rposition(|e| {
            matches!(
                e.input,
                Input::Command {
                    cmd: Command::BattleAct { .. }
                }
            )
        })
        .expect("battle acts are logged");
    let turn_end = host
        .log()
        .iter()
        .position(|e| matches!(e.input, Input::TurnEnd))
        .expect("the end of turn is logged");
    assert!(last_act < turn_end);

    // The log replays to the same game.
    let replayed = SessionHost::replay_scheduled(
        initial,
        kinds,
        Box::new(BetweenTurnsScheduler::default()),
        TurnPipeline::default(),
        0,
        host.log(),
    )
    .expect("the log replays");
    assert_eq!(replayed.state().hash(), host.state().hash());
}

#[test]
fn between_turns_rejects_manual_battle_act_mid_turn_while_allowing_turn_ready() {
    let (mut host, _, _) = new_host();
    let a1 = spawn_for(&mut host, 0, 4, 5);
    spawn_for(&mut host, 1, 5, 5);

    let msg = host
        .submit(
            seat(0),
            Command::UnitMove {
                units: vec![a1],
                path: vec![tile(4, 5), tile(5, 5)],
            },
        )
        .unwrap();
    let battle = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::BattleStarted { battle, .. } => Some(battle),
            _ => None,
        })
        .expect("declared attack starts a battle");

    // Seats do not fight between-turns battles tactically mid-turn.
    let err = host
        .submit(
            seat(1),
            Command::BattleAct {
                battle,
                act: mysteries_combat::Act::Done { unit: 0 },
            },
        )
        .unwrap_err();
    assert_eq!(err, mysteries_session::SessionError::NotYourTurn);

    // Both involved seats can still end their turn and resolve the battle at end-of-turn.
    for s in 0..4 {
        host.turn_ready(seat(s)).unwrap();
    }
    host.run_end_of_turn().unwrap();
    assert!(host.state().battles.is_empty());
}
