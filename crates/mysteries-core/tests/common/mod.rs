//! Helpers shared by the mysteries-core integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones every former test file used, unchanged.
//! Test-specific helpers (rulesets, envelopes, scenario setups) stay in their own file.

use mysteries_combat::Act;
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{BattleWriter, SeatController, Unit};
use mysteries_core::units::Order;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject, Tx};
use mysteries_map::{MapState, TileRef};
use mysteries_std::ids::{BattleId, CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;

pub fn order(s: &mut GameState, seat: u32, units: &[u32], order: Order) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitOrder {
            units: units.to_vec(),
            order,
        },
    )
}

pub fn wizard(s: &GameState, seat: u32) -> WizardId {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| *id)
        .unwrap()
}

pub fn moves(
    s: &mut GameState,
    seat: u32,
    units: &[u32],
    path: &[(u16, u16)],
) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitMove {
            units: units.to_vec(),
            path: path.iter().map(|&(x, y)| t(x, y)).collect(),
        },
    )
}

pub fn row(s: &GameState, unit: u32) -> Unit {
    s.units.get(&UnitId(unit)).unwrap().clone()
}

pub fn set_terrain(s: &mut GameState, x: u16, y: u16, terrain: u32) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetTerrain { x, y, terrain },
        },
    )
    .unwrap();
}

pub fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

pub fn run(s: &mut GameState, seat: u32, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(seat),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

pub fn spawn(s: &mut GameState, seat: u32, x: u16, y: u16) -> u32 {
    let out = run(s, seat, Command::Spawn { x, y }).unwrap();
    match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

pub fn act(s: &mut GameState, seat: u32, battle: BattleId, act: Act) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::BattleAct {
            battle: battle.0,
            act,
        },
    )
}

pub fn hooks(out: &Outcome) -> Vec<String> {
    out.events
        .iter()
        .filter_map(|e| match &e.kind {
            EventKind::HookRaised { hook } => Some(hook.clone()),
            _ => None,
        })
        .collect()
}

/// Test strike: removes the target from the battle, as a rule with a sure kill would.
pub fn kill(
    tx: &mut Tx,
    battle: BattleId,
    _attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let mut combatants = tx.state().battles.get(&battle).unwrap().combatants.clone();
    combatants.remove(&target);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

pub fn component(s: &GameState, city: u32, key: &str) -> Option<Value> {
    s.cities
        .get(&CityId(city))
        .and_then(|c| c.c.get(key).cloned())
}

pub fn set_build(city: u32, item: &str) -> Command {
    Command::CitySetBuild {
        city,
        item: item.into(),
    }
}

pub fn two_seat_game(ruleset: Ruleset) -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    *s.ruleset_mut() = ruleset;
    for seat in 0..2u32 {
        run(
            &mut s,
            seat,
            Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            },
        )
        .unwrap();
        run(&mut s, seat, Command::CreateWizard { seat: SeatId(seat) }).unwrap();
    }
    s
}
