//! Helpers shared by the integration tests. Each test file reaches them as `crate::common`.
#![allow(dead_code)]

use mysteries_combat::{Act, Cell};
use mysteries_core::battle::{DEFENCE_KEY, FIGURES_KEY, HITS_KEY, MELEE_KEY};
use mysteries_core::debug::DebugOp;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject};
use mysteries_map::TileRef;
use mysteries_std::ids::{BattleId, SeatId, UnitId, WizardId};

/// Applies one command as `seat` at the current turn.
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

/// A tile on plane 0.
pub fn t(x: u16, y: u16) -> TileRef {
    TileRef { plane: 0, x, y }
}

/// Spawns a unit for `seat` at (x, y) and returns its ID.
pub fn spawn(s: &mut GameState, seat: u32, x: u16, y: u16) -> u32 {
    let out = run(s, seat, Command::Spawn { x, y }).unwrap();
    match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

/// Sets one unit component by debug command.
pub fn set(s: &mut GameState, unit: u32, key: &str, value: i64) {
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitComponent {
                unit,
                key: key.into(),
                value,
            },
        },
    )
    .unwrap();
}

/// Sets a unit's figures, hit points, melee and defence.
pub fn profile(s: &mut GameState, unit: u32, figures: i64, hits: i64, melee: i64, defence: i64) {
    for (key, value) in [
        (FIGURES_KEY, figures),
        (HITS_KEY, hits),
        (MELEE_KEY, melee),
        (DEFENCE_KEY, defence),
    ] {
        set(s, unit, key, value);
    }
}

/// The wizard ID of `seat`.
pub fn wizard_of(s: &GameState, seat: u32) -> WizardId {
    s.wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(id, _)| *id)
        .unwrap()
}

/// Submits one battle action by `seat`.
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

/// The path that walks unit `a` of `battle` to the cell just below defender `d` (the attacker's
/// side of the field): up or down the column first, then across. Deployment puts the rows where standard does, so a
/// test finds the cells from the battle rather than assuming them.
pub fn step_in(s: &GameState, battle: BattleId, a: u32, d: u32) -> Vec<Cell> {
    let combatants = &s.battles.get(&battle).unwrap().combatants;
    let from = combatants[&UnitId(a)].at;
    let at = combatants[&UnitId(d)].at;
    let to = Cell {
        x: at.x,
        y: at.y + 1,
    };
    let mut path = vec![from];
    let mut here = from;
    while here.y != to.y {
        here.y = if here.y < to.y {
            here.y + 1
        } else {
            here.y - 1
        };
        path.push(here);
    }
    while here.x != to.x {
        here.x = if here.x < to.x {
            here.x + 1
        } else {
            here.x - 1
        };
        path.push(here);
    }
    path
}
