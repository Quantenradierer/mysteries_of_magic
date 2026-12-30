//! `battle_auto::next_act` draws only from `mysteries_core::battle::legal_acts`, which runs
//! the ruleset's `combat.actCheck` rule, so a between-turns auto never emits an act the rules
//! refuse at apply time — a ground melee against a flyer, a blocked shot, a breach without the
//! Wall Crusher — and `SessionHost::resolve_battles` never aborts on a rejected `submit`.

use crate::common::fresh_state;

use mysteries_combat::Act;
use mysteries_core::battle::{ACT_CHECK_RULE, COMBAT_END, MELEE_RULE};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{BattleWriter, SeatController};
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Reject, Tx, Visibility};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, TileRef};
use mysteries_session::battle_auto;
use mysteries_std::ids::{BattleId, SeatId, UnitId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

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

/// A 60 × 40 debug game with two seats, one wizard each, the core battle rules and the
/// rule-level act check registered.
fn two_seat_game() -> GameState {
    let mut state: GameState = fresh_state();
    state.map = MapState::with_seats(state.map.planes.clone(), 2).unwrap();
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
    state
        .battle_rules_mut()
        .register_act_check(ACT_CHECK_RULE, mysteries_rules_core::combat::act_check);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::LocalHuman),
    ] {
        let seat = SeatId(s);
        state.apply(&Command::SetSeat { seat, controller }).unwrap();
        state.apply(&Command::CreateWizard { seat }).unwrap();
    }
    state
}

fn envelope(state: &GameState, seat: SeatId, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 0,
        seat,
        turn: state.meta().turn,
        client_ref: None,
        cmd,
    }
}

fn tile(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// Spawns `unit` at `(x, y)` for `seat` and returns its ID from the `Spawned` event.
fn spawn(state: &mut GameState, seat: SeatId, x: u16, y: u16) -> u32 {
    let outcome = state
        .apply_envelope(&envelope(state, seat, Command::Spawn { x, y }))
        .unwrap();
    match outcome.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

/// Marks `unit` as a flyer: the unit type component plus the FLYING ability in `unit_abilities`.
fn make_flyer(state: &mut GameState, unit: u32) {
    let key = state.ruleset().unit_type_key.clone();
    state
        .units
        .get_mut(&UnitId(unit))
        .unwrap()
        .c
        .insert(key, Value::Text("flyer-unit".into()));
    state.ruleset_mut().unit_abilities.insert(
        "flyer-unit".into(),
        vec![mysteries_rules_core::abilities::FLYING_ID.to_string()],
    );
}

/// a ground unit and a flyer stand adjacent and the battle is declared. `next_act`
/// never emits a ground melee against the flyer, every emitted act applies without a rejection,
/// and the battle resolves within the step cap (the `resolve_battles` abort scenario, at core
/// level).
#[test]
fn next_act_never_emits_acts_the_ruleset_refuses() {
    let mut s = two_seat_game();
    let ground = spawn(&mut s, SeatId(0), 4, 5);
    let flyer = spawn(&mut s, SeatId(1), 5, 5);
    make_flyer(&mut s, flyer);

    // The declared attack starts the battle.
    s.apply_envelope(&envelope(
        &s,
        SeatId(0),
        Command::UnitMove {
            units: vec![ground],
            path: vec![tile(4, 5), tile(5, 5)],
        },
    ))
    .unwrap();
    assert_eq!(s.battles.len(), 1, "the declared attack starts a battle");
    let battle = *s.battles.iter().next().unwrap().0;

    let mut rng = Rng::from_seed(975);
    let mut steps = 0;
    loop {
        steps += 1;
        assert!(steps < 200, "battle auto stalls after {steps} acts");
        let Some((seat, act)) = battle_auto::next_act(&s, battle, &mut rng) else {
            break;
        };
        if let Act::Melee { unit, target, .. } = &act {
            assert!(
                !(*unit == ground && *target == flyer),
                "ground unit lists a melee against a flyer: {act:?}"
            );
        }
        // The emitted act must apply without a rejection: `submit` would have failed otherwise.
        s.apply_envelope(&envelope(
            &s,
            seat,
            Command::BattleAct {
                battle: battle.0,
                act,
            },
        ))
        .unwrap();
        if s.battles.get(&battle).is_none() {
            break;
        }
    }
    assert!(
        s.battles.get(&battle).is_none(),
        "the battle resolves instead of stalling"
    );
}
