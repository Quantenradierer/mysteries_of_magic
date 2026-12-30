//! What a unit's battle damage was made of, and the units that rise from it (CMB-18).
//!
//! Tracks three damage totals per unit: normal, drain (Life Steal, Life Drain and the
//! attacks of a Create Undead unit) and irreversible. A unit that falls with mostly drain damage
//! rises after the battle as itself, undead, for the winner. Only drain and irreversible damage are
//! stored here; normal damage is whatever else the unit lost.

use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_core::state::{GameState, UnitWriter};
use mysteries_core::Tx;
use mysteries_map::TileRef;
use mysteries_std::ids::{BattleId, UnitId, WizardId};
use mysteries_std::value::Value;

/// Drain damage a unit has taken in the running battle.
pub(crate) const DRAINED: &str = "core:component/drain-damage";
/// Irreversible damage a unit has taken in the running battle.
pub(crate) const IRREVERSIBLE: &str = "core:component/irreversible-damage";
/// A unit that rose from the dead after a battle: it costs no gold, and a creature costs half
/// again its mana upkeep.
pub const RISEN: &str = "core:component/risen";
/// The most one damage total holds (standard).
const CAP: i64 = 200;

/// The kind of battle damage that is not the normal one.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Drain,
    Irreversible,
}

impl Kind {
    fn key(self) -> &'static str {
        match self {
            Kind::Drain => DRAINED,
            Kind::Irreversible => IRREVERSIBLE,
        }
    }
}

/// How a fallen unit fell.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Fate {
    /// Mostly normal damage, or fled.
    Dead,
    /// Mostly drain damage: rises for the winner.
    Drained,
    /// Mostly irreversible damage: nothing brings it back.
    Gone,
}

fn total(s: &GameState, unit: UnitId, key: &str) -> i64 {
    match s.units.get(&unit).and_then(|u| u.c.get(key)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

/// All the hits of `unit` at full strength, fallen or not.
fn full_hits(s: &GameState, battle: BattleId, unit: UnitId) -> i64 {
    let fighter = s.battles.get(&battle).and_then(|b| b.combatants.get(&unit));
    let base = match (fighter, s.units.get(&unit)) {
        (Some(c), _) => c.hits,
        (None, Some(row)) => {
            let (_, hits, ..) = mysteries_core::battle::unit_points(s, row);
            mysteries_core::battle::charmed_hits(s, row, hits)
        }
        (None, None) => 0,
    };
    let hits = crate::combat::hits_with_level(s, unit, base).max(1);
    i64::from(crate::combat::max_figures(s, unit)) * i64::from(hits)
}

/// The hits `unit` has left on the battlefield, 0 once it has fallen.
pub(crate) fn hits_left(s: &GameState, battle: BattleId, unit: UnitId) -> u32 {
    let Some(c) = s.battles.get(&battle).and_then(|b| b.combatants.get(&unit)) else {
        return 0;
    };
    let pool =
        u32::from(c.figures) * u32::from(crate::combat::effective_hits(s, battle, unit).max(1));
    pool.saturating_sub(u32::from(c.wounds))
}

/// Counts what `unit` lost since it had `before` hits left as damage of `kind`.
pub(crate) fn record(tx: &mut Tx, battle: BattleId, unit: UnitId, before: u32, kind: Kind) {
    let lost = before.saturating_sub(hits_left(tx.state(), battle, unit));
    if lost > 0 {
        let sum = total(tx.state(), unit, kind.key())
            .saturating_add(i64::from(lost))
            .min(CAP);
        UnitWriter::new(tx, unit).set_component(kind.key().to_string(), Value::Int(sum));
    }
}

/// Marks `unit` as destroyed for good (Disintegrate deals the full total).
pub(crate) fn destroyed(tx: &mut Tx, unit: UnitId) {
    UnitWriter::new(tx, unit).set_component(IRREVERSIBLE.to_string(), Value::Int(CAP));
}

/// Healing removes normal damage first, then drain damage: cuts the drain total to what is still
/// missing after `unit` was healed.
pub(crate) fn healed(tx: &mut Tx, battle: BattleId, unit: UnitId) {
    let s = tx.state();
    let drain = total(s, unit, DRAINED);
    if drain == 0 {
        return;
    }
    let missing = full_hits(s, battle, unit)
        - i64::from(hits_left(s, battle, unit))
        - total(s, unit, IRREVERSIBLE);
    if missing < drain {
        UnitWriter::new(tx, unit).set_component(DRAINED.to_string(), Value::Int(missing.max(0)));
    }
}

/// Forgets `unit`'s damage totals: it fled, was brought back, or the battle is over.
pub(crate) fn clear(tx: &mut Tx, unit: UnitId) {
    let mut writer = UnitWriter::new(tx, unit);
    writer.remove_component(DRAINED);
    writer.remove_component(IRREVERSIBLE);
}

/// How the fallen `unit` fell. Ties go to irreversible, then drain.
pub(crate) fn fate(s: &GameState, battle: BattleId, unit: UnitId) -> Fate {
    let drain = total(s, unit, DRAINED);
    let irreversible = total(s, unit, IRREVERSIBLE);
    if drain == 0 && irreversible == 0 {
        return Fate::Dead;
    }
    let normal = (full_hits(s, battle, unit) - drain - irreversible).clamp(0, CAP);
    if irreversible >= drain && irreversible >= normal {
        Fate::Gone
    } else if drain > irreversible && drain >= normal {
        Fate::Drained
    } else {
        Fate::Dead
    }
}

/// Whether the drained `unit` can rise for `winner`: an enemy that is neither a hero nor a Death
/// creature nor undead already. Summoned creatures of other realms can rise; units summoned into
/// the battle cannot.
pub(crate) fn can_rise(s: &GameState, unit: UnitId, winner: WizardId) -> bool {
    let Some(row) = s.units.get(&unit) else {
        return false;
    };
    row.owner != Some(winner)
        && ![
            crate::combat::HERO,
            crate::combat::BATTLE_SUMMON,
            crate::combat_spells::ANIMATED,
        ]
        .iter()
        .any(|k| row.c.contains_key(*k))
        && crate::battle_enchant::realm_of(s, unit) != Some(crate::combat_spells::DEATH_REALM)
        && !crate::combat_spells::has(s, unit, crate::combat_spells::UNDEAD)
}

/// Turns the fallen `unit` into an undead unit of `winner`'s on `at`: itself, at full figures,
/// which no longer heals or gains experience.
pub(crate) fn rise(tx: &mut Tx, unit: UnitId, winner: WizardId, at: TileRef) {
    crate::overland_spells::make_risen(tx, unit);
    let mut writer = UnitWriter::new(tx, unit);
    writer.set_owner(Some(winner));
    writer.set_x(at.x);
    writer.set_y(at.y);
    writer.set_moves_left(0);
    writer.set_component(
        String::from(crate::world_mapgen::PLANE_KEY),
        Value::Int(i64::from(at.plane)),
    );
    writer.remove_component(mysteries_core::transport::TRANSPORT);
    writer.remove_component(mysteries_core::battle::FIGURES_KEY);
    writer.remove_component(mysteries_core::battle::WOUNDS_KEY);
    // Passengers that are not the winner's no longer ride a unit that changed sides.
    let riders: Vec<UnitId> = mysteries_core::transport::passengers(tx.state(), unit)
        .into_iter()
        .filter(|p| {
            tx.state()
                .units
                .get(p)
                .is_some_and(|r| r.owner != Some(winner))
        })
        .collect();
    for rider in riders {
        UnitWriter::new(tx, rider).remove_component(mysteries_core::transport::TRANSPORT);
    }
}
