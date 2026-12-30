//! The numbers of a unit as the battle reads them (UNT-02, UX-05): one place that the unit window,
//! the stack cards, the armies list, the offers and the battle bar all show.
//!
//! Reads only. For a unit in a battle the battle's own modifiers count (walls, light, leaders); for
//! any other unit its record, weapon grade, experience level, enchantments, items and own hero
//! abilities do, which is what a battle would start it with. Every context comes from the functions
//! the strike and shot rules use, so a shown number cannot differ from the fought one.

use alloc::vec::Vec;

use mysteries_core::battle::{ammo, charmed_hits, ranged_strength, record_profile, unit_points};
use mysteries_core::state::GameState;
use mysteries_rules::{Modifier, Rules, StatCtx, StatId};
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::{BattleId, UnitId};

use crate::abilities;
use crate::city::flat;
use crate::combat::{
    battle_modifiers, define_combat_stats, hero_modifiers, hits_with_level, item_modifiers,
    level_of, lucky_pct, shoots_magic, shot_strength_ctx, strike_contexts, unit_enchant_modifiers,
    CHANCE_BASE, HERO, LUCKY_LABEL, RESISTANCE_VS, TO_BLOCK, TO_HIT, UNIT_DEFENCE, UNIT_MELEE,
    UNIT_RANGED, UNIT_TO_BLOCK, UNIT_TO_HIT,
};
use crate::combat_effects;
use crate::combat_spells::resistance_base_and_modifiers;
use crate::experience::{held_abilities, unit_abilities};

/// A unit's numbers per figure, its health and its shots.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UnitNumbers {
    pub figures: u32,
    pub max_figures: u32,
    /// Hit points of one figure.
    pub hits: u32,
    /// Hit points of the whole unit, now and when healthy.
    pub hp: u32,
    pub max_hp: u32,
    pub melee: i64,
    /// Strength of a shot; 0 for a unit that has no shots. Thrown and breath attacks are abilities
    /// with a value, not shots.
    pub ranged: i64,
    pub magic_ranged: bool,
    pub ammo: u32,
    pub max_ammo: u32,
    pub defence: i64,
    pub resistance: i64,
    /// The stats behind the numbers, for the explain traces.
    contexts: [(StatId, StatCtx); 6],
}

impl UnitNumbers {
    /// The context that gives `stat`, for an explanation: `UNIT_MELEE`, `UNIT_RANGED`,
    /// `UNIT_DEFENCE`, `RESISTANCE_VS`, `TO_HIT` or `TO_BLOCK`.
    pub fn context(&self, stat: StatId) -> Option<&StatCtx> {
        self.contexts
            .iter()
            .find(|(id, _)| *id == stat)
            .map(|(_, ctx)| ctx)
    }
}

/// The modifiers of a unit outside a battle: enchantments, items, its own hero abilities, Demon
/// Skin, Chaos Surge and Warp Creature.
fn peace_modifiers(s: &GameState, unit: UnitId) -> Vec<Modifier> {
    let mut out = unit_enchant_modifiers(s, unit);
    out.extend(hero_modifiers(s, unit));
    if let Some(m) = crate::battle_enchant::holy_arms_modifier(s, unit) {
        out.push(m);
    }
    out.extend(combat_effects::demon_skin_modifier(s, unit));
    let surge = combat_effects::chaos_surge_bonus(s, unit);
    if surge > 0 {
        out.push(flat(UNIT_MELEE, combat_effects::CHAOS_SURGE_LABEL, surge));
    }
    out.extend(combat_effects::warp_combat_modifiers(s, unit));
    out
}

/// The resistance context of a unit against an attack of no realm, and its value under the
/// `core.option-04` rule. In a battle the battle's modifiers are part of it already.
fn resistance_of(s: &GameState, battle: Option<BattleId>, unit: UnitId) -> (StatCtx, i64) {
    let (base, mut mods) = resistance_base_and_modifiers(s, unit, "", 0);
    if battle.is_none() {
        if let Some((label, lv)) = level_of(s, unit) {
            if lv.resistance != 0 {
                mods.push(flat(RESISTANCE_VS, label, lv.resistance));
            }
        }
        mods.extend(item_modifiers(s, unit, RESISTANCE_VS));
        let lucky = s.units.get(&unit).is_some_and(|u| {
            held_abilities(s, u)
                .iter()
                .any(|a| a == abilities::LUCKY_ID)
        });
        let bonus = i64::from(lucky_pct(s)) / 10;
        if lucky && bonus > 0 {
            mods.push(flat(RESISTANCE_VS, LUCKY_LABEL, bonus));
        }
    }
    let value = combat_effects::effective_resistance(s, base, &mods);
    (combat_effects::resistance_ctx(base, &mods), value)
}

/// The numbers of `unit`, or `None` when there is no such unit.
pub fn unit_numbers(s: &GameState, unit: UnitId) -> Option<UnitNumbers> {
    let row = s.units.get(&unit)?;
    let typed = record_profile(s.ruleset(), row);
    let battle = crate::battle_enchant::battle_of(s, unit);
    let fighter = battle.and_then(|b| s.battles.get(&b)?.combatants.get(&unit).copied());
    let max_ammo = u32::from(ammo(row, typed));
    let (figures, base_hits, melee, defence, wounds, shots, unit_hit, unit_block) = match fighter {
        Some(c) => (
            c.figures,
            c.hits,
            c.melee,
            c.defence,
            c.wounds,
            u32::from(c.ammo),
            c.to_hit,
            c.to_block,
        ),
        None => {
            let (figures, hits, melee, defence, wounds) = unit_points(s, row);
            let hits = charmed_hits(s, row, hits);
            (
                figures,
                hits,
                melee,
                defence,
                wounds,
                max_ammo,
                typed.map_or(0, |p| p.to_hit),
                0,
            )
        }
    };
    let hits = u32::from(hits_with_level(s, unit, base_hits));
    let max_figures = u32::from(typed.map_or(figures, |p| p.figures.max(figures)));
    let mods = match battle {
        Some(b) => battle_modifiers(s, b, unit, &abilities::battle_index(s, b), false),
        None => peace_modifiers(s, unit),
    };
    let magic = shoots_magic(s, row);
    let strength = if max_ammo > 0 {
        ranged_strength(row, typed)
    } else {
        0
    };
    let shot = shot_strength_ctx(s, battle, unit, strength, magic, &mods);
    let block_mods = mods.clone();
    let (attack, guard, hit) = strike_contexts(
        (melee, defence),
        s.ruleset().weapon.as_ref(),
        crate::weapons::grade_of(s, unit),
        mods,
        level_of(s, unit),
    );
    let base_chance = i64::from(s.ruleset().combat_base_chance);
    let mut to_hit_ctx = StatCtx::default();
    to_hit_ctx
        .modifiers
        .push(flat(TO_HIT, CHANCE_BASE, base_chance));
    to_hit_ctx.modifiers.extend(hit);
    if melee > 0 && unit_hit > 0 {
        to_hit_ctx
            .modifiers
            .push(flat(TO_HIT, UNIT_TO_HIT, i64::from(unit_hit) * 10));
    }
    let mut to_block_ctx = StatCtx::default();
    to_block_ctx
        .modifiers
        .push(flat(TO_BLOCK, CHANCE_BASE, base_chance));
    to_block_ctx.modifiers.extend(block_mods);
    if defence > 0 && unit_block > 0 {
        to_block_ctx
            .modifiers
            .push(flat(TO_BLOCK, UNIT_TO_BLOCK, i64::from(unit_block)));
    }
    let (resist, resistance) = resistance_of(s, battle, unit);
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 0).ok()?;
    let read = |stat, ctx: &StatCtx| rules.stat(stat, ctx).to_int(Rounding::Trunc).max(0);
    Some(UnitNumbers {
        figures: u32::from(figures),
        max_figures,
        hits,
        hp: (u32::from(figures) * hits).saturating_sub(u32::from(wounds)),
        max_hp: max_figures * hits,
        melee: read(UNIT_MELEE, &attack),
        ranged: read(UNIT_RANGED, &shot),
        magic_ranged: magic && strength > 0,
        ammo: shots.min(max_ammo),
        max_ammo,
        defence: read(UNIT_DEFENCE, &guard),
        resistance,
        contexts: [
            (UNIT_MELEE, attack),
            (UNIT_RANGED, shot),
            (UNIT_DEFENCE, guard),
            (RESISTANCE_VS, resist),
            (TO_HIT, to_hit_ctx),
            (TO_BLOCK, to_block_ctx),
        ],
    })
}

/// The experience at which `unit` reaches its next level, or `None` at the top of its table, for a
/// unit that gains no experience, or without a level table.
pub fn next_level_xp(s: &GameState, unit: UnitId) -> Option<i64> {
    let row = s.units.get(&unit)?;
    if row.c.contains_key(crate::experience::NO_XP) || row.c.contains_key(crate::combat::SUMMONED) {
        return None;
    }
    let levels = s.battle_rules().levels()?;
    let xp = match row.c.get(crate::combat::EXPERIENCE) {
        Some(mysteries_std::value::Value::Int(n)) => *n,
        _ => 0,
    };
    let thresholds: &[i64] = if row.c.contains_key(HERO) {
        &levels.hero_thresholds
    } else {
        &levels.thresholds
    };
    thresholds
        .iter()
        .copied()
        .filter(|t| *t > xp && *t < i64::MAX)
        .min()
}

/// The abilities `unit` holds, each with the value its record gives it (Thrown 3), when it has one.
pub fn abilities_with_values(
    s: &GameState,
    unit: UnitId,
) -> Vec<(alloc::string::String, Option<u32>)> {
    if !s.units.contains(&unit) {
        return Vec::new();
    }
    unit_abilities(s, unit)
        .into_iter()
        .map(|id| {
            let value = crate::combat::ability_value_of(s, unit, &id);
            (id, (value > 0).then_some(value))
        })
        .collect()
}
