//! T-093a acceptance (LP-11, design): on `mp.simultaneous` with the `defender-choice` policy, the
//! defender of a new battle may take quick combat (the CMB-30 formula). An answer that does not come
//! in time, or an AI defender, means quick combat; playing a first act is the choice of the tactical
//! fight.

use crate::common::{fresh_state, seat};
use std::collections::BTreeMap;

use mysteries_combat::Act;
use mysteries_core::ruleset::{Ruleset, StrategicRules};
use mysteries_core::state::SeatController;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::{ControllerKind, SessionError, SessionHost, DEFENDER_CHOICE_ID};
use mysteries_std::ids::UnitId;

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// Seat 0 is a human attacker, seat 1 a human defender and seat 2 an AI defender, each with a
/// wizard, on a `defender-choice` host with the core rules installed.
fn host_for(
    policy: fn(GameState, BTreeMap<mysteries_std::ids::SeatId, ControllerKind>) -> SessionHost,
) -> SessionHost {
    let mut state: GameState = fresh_state();
    state.map = MapState::with_seats(state.map.planes.clone(), 3).unwrap();
    let mut costs = CostTable::default();
    costs.set(mysteries_core::units::WALKING, 0, 2);
    *state.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 4,
        battle_width: 21,
        battle_height: 21,
        combat_base_chance: 30,
        combat_min_chance: 10,
        strategic: Some(StrategicRules {
            hit_scale: 3,
            defence_pct: vec![50, 60, 70, 80],
            defence_offset: 2,
            defence_square_pct: 50,
            low_strength: vec![(40, 7), (40, 3), (80, 3)],
            strength_per_point: 20,
            strength_offset: 2,
            ranged_rounds: 3,
            threshold: 10,
            ai_bonus_pct: 50,
            spell_pct: 100,
            melee_rounds: 200,
            ..Default::default()
        }),
        ..Default::default()
    };
    mysteries_rules_core::install(&mut state);
    let kinds: BTreeMap<_, _> = [
        (seat(0), ControllerKind::Local),
        (seat(1), ControllerKind::Remote),
        (seat(2), ControllerKind::Ai),
    ]
    .into_iter()
    .collect();
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
        (
            2,
            SeatController::AiProfile {
                profile: "p".into(),
            },
        ),
    ] {
        for cmd in [
            Command::SetSeat {
                seat: seat(s),
                controller,
            },
            Command::CreateWizard { seat: seat(s) },
        ] {
            state
                .apply_envelope(&CommandEnvelope {
                    seq: 0,
                    seat: seat(s),
                    turn: 1,
                    client_ref: None,
                    cmd,
                })
                .unwrap();
        }
    }
    // The stacks: seat 0's attacker at (4, 5), the human defender at (5, 5), the AI's at (5, 6).
    for (s, x, y) in [(0, 4, 5), (1, 5, 5), (2, 5, 6)] {
        state
            .apply_envelope(&CommandEnvelope {
                seq: 0,
                seat: seat(s),
                turn: 1,
                client_ref: None,
                cmd: Command::Spawn { x, y },
            })
            .unwrap();
    }
    policy(state, kinds)
}

fn defender_choice_host() -> SessionHost {
    let host = host_for(SessionHost::simultaneous_defender_choice);
    assert_eq!(host.scheduler_id(), DEFENDER_CHOICE_ID);
    host
}

/// Seat 0 attacks seat `defender`'s stack from (4, 5) (found by their tiles).
fn attack(host: &mut SessionHost, defender: u32) -> (u32, u32) {
    let at = |x: u16, y: u16| {
        host.state()
            .units
            .iter()
            .find(|(_, u)| (u.x, u.y) == (x, y))
            .map(|(id, _)| id.0)
            .expect("a stack stands there")
    };
    let (a, d, to) = if defender == 1 {
        (at(4, 5), at(5, 5), tile(5, 5))
    } else {
        (at(4, 5), at(5, 6), tile(5, 6))
    };
    let from = tile(4, 5);
    let mut path = vec![from];
    // Walk the straight way to the target one tile at a time (the attack is the last step).
    let mut here = from;
    while here != to {
        here.x = if here.x < to.x { here.x + 1 } else { here.x };
        here.y = if here.y < to.y { here.y + 1 } else { here.y };
        path.push(here);
    }
    let out = host
        .submit(
            seat(0),
            Command::UnitMove {
                units: vec![a],
                path,
            },
        )
        .unwrap();
    assert!(out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    (a, d)
}

#[test]
fn an_unanswered_choice_is_quick_combat() {
    let mut host = defender_choice_host();
    let (a, d) = attack(&mut host, 1);
    let choices = host.defender_choices();
    assert_eq!(choices.len(), 1);
    assert_eq!((choices[0].seat, choices[0].human), (seat(1), true));
    // A human defender is not decided for: the AI-defender call leaves the battle alone.
    assert!(host.resolve_ai_defenders().unwrap().is_empty());
    assert_eq!(host.state().battles.len(), 1);

    // The 20 s run out: quick combat is taken for the defender, as a logged battle act.
    let msg = host.defender_quick(choices[0].battle).unwrap();
    assert!(msg
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleEnded { .. })));
    assert!(host.state().battles.is_empty());
    assert!(host.defender_choices().is_empty());
    let logged = host.log().last().unwrap();
    assert_eq!(logged.seat, seat(1));
    // Both stacks have vanished or survived by the formula, never both.
    let alive = |u: u32| host.state().units.get(&UnitId(u)).is_some();
    assert!(alive(a) ^ alive(d));
}

#[test]
fn an_ai_defender_takes_quick_combat_at_once() {
    let mut host = defender_choice_host();
    attack(&mut host, 2);
    let choices = host.defender_choices();
    assert_eq!((choices[0].seat, choices[0].human), (seat(2), false));
    let msgs = host.resolve_ai_defenders().unwrap();
    assert_eq!(msgs.len(), 1);
    assert!(host.state().battles.is_empty());
}

#[test]
fn playing_a_first_act_is_the_choice_of_the_tactical_fight() {
    let mut host = defender_choice_host();
    let (_, d) = attack(&mut host, 1);
    let battle = host.defender_choices()[0].battle;
    host.submit(
        seat(1),
        Command::BattleAct {
            battle,
            act: Act::Wait { unit: d },
        },
    )
    .unwrap();
    assert!(host.defender_choices().is_empty());
    assert_eq!(
        host.defender_quick(battle).map(|_| ()),
        Err(SessionError::Core(mysteries_core::Reject::BattleUnderway(
            battle
        )))
    );
    assert_eq!(host.state().battles.len(), 1);
}

#[test]
fn other_policies_ask_nobody() {
    let mut host = host_for(SessionHost::simultaneous_pause_involved);
    attack(&mut host, 1);
    assert!(host.defender_choices().is_empty());
}
