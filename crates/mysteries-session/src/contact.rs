//! Movement reach for the until-contact order (T-050a, design): the tiles a wizard's stacks can
//! walk to with the points they have left. Read-only: it changes no state and no rule.

use alloc::collections::{BTreeMap, BTreeSet, BinaryHeap};
use core::cmp::Reverse;

use mysteries_core::{units, GameState};
use mysteries_map::TileRef;
use mysteries_std::ids::WizardId;

/// Every tile one of the wizard's stacks can walk to, each stack spending its own points (half
/// points, as `Unit::moves_left`). Costs come from the stack's movement profile — the core's own
/// resolution (`flying`, `swimming`, `pathfinding`, `forester`, `mountaineer`, enchantments),
/// — so a flying stack crosses water and mountains here as it may overland. A wizard with
/// no stack with points left reaches nothing.
pub fn movement_reach(state: &GameState, wizard: WizardId) -> BTreeSet<TileRef> {
    let mut reach = BTreeSet::new();
    for (id, unit) in state.units.iter() {
        if unit.owner != Some(wizard) || unit.moves_left == 0 {
            continue;
        }
        // A single unit is its own stack: `stack_profile` resolves its record, abilities and
        // enchantments the same way a move would (`plan` in `mysteries-core`'s units).
        let Ok(profile) = mysteries_core::transport::stack_profile(state, &[id.0]) else {
            continue;
        };
        spread(
            state,
            profile,
            units::tile_of(unit),
            u32::from(unit.moves_left),
            &mut reach,
        );
    }
    reach
}

/// Cheapest-cost search from `start` over the entry costs of `profile`, within `budget` half points.
/// A step that costs more than the points left is still taken while any point is left, and uses up
/// the rest (T-946, design, as `walk` in the core does): a 1-MP unit always reaches its rough
/// neighbours, one square at a time.
fn spread(
    state: &GameState,
    profile: &str,
    start: TileRef,
    budget: u32,
    out: &mut BTreeSet<TileRef>,
) {
    let mut best: BTreeMap<TileRef, u32> = BTreeMap::new();
    let mut open = BinaryHeap::new();
    best.insert(start, 0);
    open.push(Reverse((0u32, start)));
    while let Some(Reverse((spent, tile))) = open.pop() {
        if best.get(&tile).is_some_and(|&b| spent > b) {
            continue;
        }
        out.insert(tile);
        for next in state.map.neighbours(tile) {
            let Some(cost) = units::move_cost(state, profile, next) else {
                continue;
            };
            let total = spent + u32::from(cost);
            // The T-946 step: with a point left, an unaffordable entry still happens and spends
            // the rest, so `next` is reached at the whole budget (and ends that path).
            let reached = if total <= budget {
                total
            } else if spent < budget {
                budget
            } else {
                continue;
            };
            if best.get(&next).is_none_or(|&b| reached < b) {
                best.insert(next, reached);
                open.push(Reverse((reached, next)));
            }
        }
    }
}
