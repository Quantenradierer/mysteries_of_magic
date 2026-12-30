//! Between-turns battle resolution (T-051a, design): a seeded auto-player for the battles that
//! were declared during a simultaneous turn. Read-only: it picks the next battle act, and the host
//! sends it as a logged `BattleAct`, so a replay reproduces the fight from the log.
//!
//! The policy is deliberately simple and always makes progress: a strike is taken when one is
//! legal, else a move that brings a unit closer to the nearest foe, else `Done` for a unit.

use alloc::vec::Vec;
use mysteries_combat::{Act, Cell};
use mysteries_core::state::GameState;
use mysteries_std::ids::{BattleId, SeatId, UnitId};
use mysteries_std::rng::Rng;

/// The order the battles resolve in: each step draws one of those left, so the order is a seeded
/// permutation of `battles`.
pub fn order(mut battles: Vec<BattleId>, rng: &mut Rng) -> Vec<BattleId> {
    let mut out = Vec::with_capacity(battles.len());
    while !battles.is_empty() {
        let n = u32::try_from(battles.len()).unwrap_or(u32::MAX);
        let i = rng.below(n) as usize;
        out.push(battles.remove(i));
    }
    out
}

/// The seat whose wizard leads the side to act in battle `id`, and the act it sends. `None` when
/// the battle is over, or no seat can act in it now (the caller then stops).
pub fn next_act(s: &GameState, id: BattleId, rng: &mut Rng) -> Option<(SeatId, Act)> {
    let battle = s.battles.get(&id)?;
    let active = usize::from(battle.active);
    let wizard = battle.sides.get(active)?.wizard?;
    let seat = s.wizards.get(&wizard)?.seat;
    let acts = mysteries_core::battle::legal_acts(s, seat, id);
    if acts.is_empty() {
        return None;
    }

    let strikes: Vec<Act> = acts
        .iter()
        .filter(|a| {
            matches!(
                a,
                Act::Melee { .. } | Act::Ranged { .. } | Act::Breach { .. }
            )
        })
        .cloned()
        .collect();
    if let Some(act) = pick(rng, &strikes) {
        return Some((seat, act));
    }

    // Foes are the combatants of the other side; distance is Chebyshev over the field.
    let foes: Vec<Cell> = battle.sides[1 - active]
        .units
        .iter()
        .filter_map(|u| battle.combatants.get(u).map(|c| c.at))
        .collect();
    let nearest = |at: Cell| -> Option<i32> {
        foes.iter()
            .map(|f| {
                let dx = (i32::from(f.x) - i32::from(at.x)).abs();
                let dy = (i32::from(f.y) - i32::from(at.y)).abs();
                dx.max(dy)
            })
            .min()
    };
    let mut approach: Vec<(i32, Act)> = Vec::new();
    for act in &acts {
        let Act::Move { unit, path } = act else {
            continue;
        };
        let (Some(from), Some(to)) = (battle.combatants.get(&UnitId(*unit)), path.last()) else {
            continue;
        };
        let (Some(now), Some(then)) = (nearest(from.at), nearest(*to)) else {
            continue;
        };
        if then < now {
            approach.push((then, act.clone()));
        }
    }
    if let Some(best) = approach.iter().map(|(d, _)| *d).min() {
        let closest: Vec<Act> = approach
            .into_iter()
            .filter(|(d, _)| *d == best)
            .map(|(_, a)| a)
            .collect();
        if let Some(act) = pick(rng, &closest) {
            return Some((seat, act));
        }
    }

    // Nothing closes in: the first unit's `Done`, or the first act if the core lists none.
    let done = acts.iter().find(|a| matches!(a, Act::Done { .. })).cloned();
    done.or_else(|| acts.first().cloned())
        .map(|act| (seat, act))
}

fn pick(rng: &mut Rng, items: &[Act]) -> Option<Act> {
    if items.is_empty() {
        return None;
    }
    let n = u32::try_from(items.len()).unwrap_or(u32::MAX);
    Some(items[rng.below(n) as usize].clone())
}
