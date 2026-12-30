//! Core combat spell effects (T-814, T-814a, T-814b, T-815; design).
//!
//! `combat::cast` pays and checks a cast; this module resolves what it does to the battle: spell
//! attack rolls against defence (standard `core rule`), resist-or-die
//! spells, healing and raising the fallen, recall, wall breaches, curses with their resistance
//! roll and tactical status, and the combat dispels. Every die is drawn from the battle's combat
//! stream (or the dispel stream for a dispel), so a replay gives the same result.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_combat::{figure_strike, Cell};
use mysteries_core::battle::{record_profile, standing, COMBAT_STREAM};
use mysteries_core::state::{BattleWriter, GameState, TargetRef, UnitWriter, WizardWriter};
use mysteries_core::{Reject, Tx};
use mysteries_map as _;
use mysteries_rules::Modifier;
use mysteries_std::ids::{BattleId, EnchId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::city::flat;
use crate::combat::{HERO, RESISTANCE_VS, RESIST_BONUS};
use crate::combat_spell::{statuses, AttackShape, CombatEffect, ResistKill, SpellAttack};
use crate::experience::ABILITIES;

/// The hero component that marks a hero killed by Disintegrate: its items are destroyed, not won
/// (AT-HER-07, T-814a).
pub const ITEMS_DESTROYED: &str = "core:component/items-destroyed";
/// The hits a web holds a unit with (T-814b). Stored on the unit while it lasts.
pub const WEB_HP: &str = "core:component/web-hp";
/// Marks a non-flying unit caught in Earth to Mud so its movement points are drained at the
/// start of its next combat turn.
pub const MUD_HELD: &str = "core:component/mud-held";
/// The web strength a Web gives the unit it holds (12).
pub const WEB_STRENGTH: i64 = 12;
/// Marks a fallen unit whose corpse has already been raised by Animate Dead.
pub(crate) const ANIMATED: &str = "core:component/animated";
/// Mana drained per turn from enemy wizard and unit mana pools while Mana Leak is active.
const MANA_LEAK_DRAIN: i64 = 5;
/// Magic Vortex spell record ID.
pub const MAGIC_VORTEX_SPELL: &str = "core:spell/magic-vortex";
/// Magic Vortex spell attack strength per step.
pub const MAGIC_VORTEX_STRENGTH: u32 = 5;
/// Number of random steps a Magic Vortex takes at the start of its caster's combat turn.
const MAGIC_VORTEX_STEPS: u32 = 3;
/// Accumulator key prefix storing a Magic Vortex's current `(x, y)` cell on the battlefield.
const VORTEX_POS_PREFIX: &str = "core:vortex.";

const MAGIC_IMMUNITY: &str = "core:ability/magic-immunity";
const INVISIBILITY: &str = "core:ability/invisibility";
const TRUE_SIGHT: &str = "core:ability/true-sight";
const ILLUSION_IMMUNITY: &str = "core:ability/illusion-immunity";
pub(crate) const DEATH_IMMUNITY: &str = "core:ability/death-immunity";
/// Death Spell, the one resist-or-die spell whose damage is normal.
const DEATH_SPELL: &str = "core:spell/death-spell";
const STONING_IMMUNITY: &str = "core:ability/stoning-immunity";
pub(crate) const UNDEAD: &str = "core:ability/undead";
const FLYING: &str = "core:ability/swimming-sailing-flying";
pub(crate) const DEATH_REALM: &str = "core:realm/death";
const CHAOS_REALM: &str = "core:realm/chaos";
const RIGHTEOUSNESS: &str = "core:spell/righteousness";

/// What one resolved cast carries into its effects.
pub struct Cast<'a> {
    pub battle: BattleId,
    pub caster: WizardId,
    pub unit: UnitId,
    pub spell: &'a str,
    /// The spell's base combat cost.
    pub base: i64,
    /// The extra mana put into a variable spell.
    pub extra: i64,
    pub target: Option<UnitId>,
}

/// The abilities `unit` has: its record's, its own granted list and those its enchantments give,
/// without duplicating abilities across the record and granted component.
pub fn abilities_of(s: &GameState, unit: UnitId) -> Vec<String> {
    crate::experience::collect_unit_abilities(s, unit, false, true)
}

pub(crate) fn has(s: &GameState, unit: UnitId, ability: &str) -> bool {
    abilities_of(s, unit).iter().any(|a| a == ability)
}

/// Whether `unit` sees through illusions (`illusion-immunity` or `true-sight`), retaining its
/// defence against `AttackShape::Illusion` and targeting invisible foes.
fn sees_through_illusion(s: &GameState, unit: UnitId) -> bool {
    has(s, unit, ILLUSION_IMMUNITY) || has(s, unit, TRUE_SIGHT)
}

/// The realm record ID of a creature, `None` for a normal unit (a race unit has no realm).
fn creature_realm(s: &GameState, unit: UnitId) -> Option<String> {
    crate::battle_enchant::realm_of(s, unit).map(String::from)
}

/// Whether `unit` may be the target of a spell limited to `only` realms and `fantastic` units.
fn target_fits(s: &GameState, unit: UnitId, only: &[String], fantastic: bool) -> bool {
    let realm = creature_realm(s, unit);
    if fantastic && realm.is_none() {
        return false;
    }
    only.is_empty() || realm.is_some_and(|r| only.contains(&r))
}

/// Whether `effect`, one of a spell's `effects`, does anything to `unit`: Star Fires reaches Death
/// and Chaos creatures only, Banish fantastic creatures, Possession normal units.
pub fn reaches(
    s: &GameState,
    effects: &[CombatEffect],
    effect: &CombatEffect,
    unit: UnitId,
) -> bool {
    let kind = effects.iter().all(|e| match e {
        CombatEffect::Only { fantastic } => creature_realm(s, unit).is_some() == *fantastic,
        _ => true,
    });
    kind && match effect {
        CombatEffect::Attack(a) => target_fits(s, unit, &a.only, a.fantastic),
        CombatEffect::Resist(r) => target_fits(s, unit, &r.only, r.fantastic),
        _ => true,
    }
}

/// Whether a spell with `effects` may be cast at the enemy `unit` (the target
/// check of the combat spells). A spell that would do nothing is refused, except Dispel Evil: it
/// checks no realm.
pub fn may_target(s: &GameState, effects: &[CombatEffect], unit: UnitId) -> bool {
    effects.iter().all(|e| {
        matches!(e, CombatEffect::Resist(r) if !r.only.is_empty()) || reaches(s, effects, e, unit)
    })
}

/// The unit's effective resistance against a spell of `realm` after `save` (CMB-25, T-814b):
/// its record's resistance, the bonuses of its abilities and enchantments against that realm, and
/// the negative resistance modifiers of curses (Mind Storm). Charmed and Magic Immunity come from
/// their records' resistance lists. Clamped at 0 unless `core.option-04` is on.
pub fn resistance_against(s: &GameState, unit: UnitId, realm: &str, save: i64) -> i64 {
    let (base, mods) = resistance_base_and_modifiers(s, unit, realm, save);
    crate::combat_effects::effective_resistance(s, base, &mods)
}

/// The record's resistance of `unit` and every modifier [`resistance_against`] adds to it.
pub(crate) fn resistance_base_and_modifiers(
    s: &GameState,
    unit: UnitId,
    realm: &str,
    save: i64,
) -> (u32, Vec<Modifier>) {
    let base = s
        .units
        .get(&unit)
        .and_then(|u| record_profile(s.ruleset(), u))
        .map_or(0, |p| u32::from(p.resistance));
    let rules = s.ruleset();
    let mut mods: Vec<Modifier> = Vec::new();
    let mut add = |list: &Vec<(u32, Vec<String>)>| {
        for (bonus, against) in list {
            if against.is_empty() || against.iter().any(|a| a == realm) {
                mods.push(flat(RESISTANCE_VS, RESIST_BONUS, i64::from(*bonus)));
            }
        }
    };
    for ability in abilities_of(s, unit) {
        if let Some(list) = rules.resistance_bonuses.get(&ability) {
            add(list);
        }
    }
    let mut penalties = Vec::new();
    for (_, e) in s.enchantments.iter() {
        if e.target != TargetRef::Unit(unit) {
            continue;
        }
        // `bless`, `resist-elements`, and `elemental-armor` are already counted in
        // `battle_enchant::resistance_bonus` below; skip their `resistance_bonuses` entry here
        // so loading them from content doesn't apply them twice.
        if !matches!(
            e.record.as_str(),
            crate::battle_enchant::BLESS_SPELL
                | crate::battle_enchant::RESIST_ELEMENTS_SPELL
                | crate::battle_enchant::ELEMENTAL_ARMOR_SPELL
        ) {
            if let Some(list) = rules.resistance_bonuses.get(&e.record) {
                add(list);
            }
        }
        for bonus in rules.enchant_modifiers.get(&e.record).into_iter().flatten() {
            if bonus.stat == "resistance" {
                penalties.push(flat(RESISTANCE_VS, RESIST_BONUS, bonus.amount));
            }
        }
    }
    mods.extend(penalties);
    // The battle's light moves a Life or Death creature's resistance too (T-812c). The battle's
    // ability and level resistance bonuses (Lucky, Holy Bonus, Prayermaster, Resistance to All,
    // experience level) reach spell resistance too (-p2).
    if let Some(battle) = crate::battle_enchant::battle_of(s, unit) {
        let light = crate::battle_enchant::light_bonus(s, battle, unit);
        if light != 0 {
            mods.push(flat(
                RESISTANCE_VS,
                crate::battle_enchant::LIGHT_LABEL,
                light,
            ));
        }
        mods.extend(crate::combat::battle_resistance_modifiers(s, battle, unit));
    }
    if let Some(warp) = crate::combat_effects::warp_resistance_modifier(s, unit) {
        mods.push(warp);
    }
    let battle_bonus = crate::battle_enchant::resistance_bonus(s, unit, realm);
    if battle_bonus != 0 {
        mods.push(flat(
            RESISTANCE_VS,
            crate::battle_enchant::BATTLE_ENCHANT_LABEL,
            battle_bonus,
        ));
    }
    if save != 0 {
        mods.push(flat(RESISTANCE_VS, RESIST_BONUS, save));
    }
    (base, mods)
}

/// Rolls one resistance of `unit` against a spell of `realm` with `save` added. Returns true when
/// the roll fails (the effect lands).
pub fn fails_resistance(
    tx: &mut Tx,
    battle: BattleId,
    unit: UnitId,
    realm: &str,
    save: i64,
) -> bool {
    let value = resistance_against(tx.state(), unit, realm, save);
    crate::combat::roll_resist(tx, battle, value)
}

/// Whether a spell of `realm` does nothing to `unit`: Magic Immunity stops every spell, and
/// Righteousness stops Chaos and Death spells (CMB-25).
pub(crate) fn blocked(s: &GameState, unit: UnitId, realm: &str) -> bool {
    if has(s, unit, MAGIC_IMMUNITY) {
        return true;
    }
    let righteous = s
        .enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == RIGHTEOUSNESS)
        || mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/righteousness");
    righteous && (realm == CHAOS_REALM || realm == DEATH_REALM)
}

fn realm_of(s: &GameState, spell: &str) -> String {
    s.ruleset()
        .spell_realm_ids
        .get(spell)
        .cloned()
        .unwrap_or_default()
}

/// The foes of the active side that still stand, in unit order.
fn foes(s: &GameState, battle: BattleId) -> Vec<UnitId> {
    let Some(b) = s.battles.get(&battle) else {
        return Vec::new();
    };
    let other = 1 - usize::from(b.active);
    b.sides[other]
        .units
        .iter()
        .copied()
        .filter(|u| standing(b, *u))
        .collect()
}

/// The damage a spell attack deals one unit (standard `core rule`): the
/// attack rolls `strength` dice at the base chance, and the target's defence blocks. An area
/// attack rolls every figure on its own and keeps each to its hits. Nothing for a blocked target.
fn attack_damage(
    tx: &mut Tx,
    c: &Cast,
    target: UnitId,
    strength: u32,
    shape: AttackShape,
    realm: &str,
) -> u32 {
    if blocked(tx.state(), target, realm) {
        return 0;
    }
    let (figures, hits) = match tx.state().battles.get(&c.battle) {
        Some(b) => match b.combatants.get(&target) {
            Some(t) => (u32::from(t.figures), u32::from(t.hits.max(1))),
            None => return 0,
        },
        None => return 0,
    };
    if matches!(shape, AttackShape::Fixed) {
        return strength;
    }
    let death_immune = realm == DEATH_REALM && has(tx.state(), target, DEATH_IMMUNITY);
    if death_immune {
        return 0;
    }
    let (mut defence, to_block) = crate::combat::spell_defence(tx, c.battle, target);
    defence = defence.saturating_add(crate::battle_enchant::defense_bonus_vs(
        tx.state(),
        target,
        Some(realm),
        None,
    ));
    let base = u32::from(tx.state().ruleset().combat_base_chance);
    match shape {
        AttackShape::Pierce => defence /= 2,
        AttackShape::Illusion if !sees_through_illusion(tx.state(), target) => defence = 0,
        _ => {}
    }
    let key = u64::from(c.battle.0);
    let mut die = || tx.draw_die(COMBAT_STREAM, key, 10);
    let attack = |strength: u32, die: &mut dyn FnMut() -> u32| {
        let mut d = || die();
        figure_strike(
            u8::try_from(strength).unwrap_or(u8::MAX),
            defence,
            base,
            to_block,
            &mut d,
        )
        .damage()
    };
    match shape {
        AttackShape::Area | AttackShape::All => (0..figures)
            .map(|_| {
                let d = attack(strength, &mut die);
                if d > hits {
                    hits
                } else {
                    d
                }
            })
            .sum(),
        AttackShape::Series => (1..=strength).rev().map(|s| attack(s, &mut die)).sum(),
        _ => attack(strength, &mut die),
    }
}

fn hurt(tx: &mut Tx, c: &Cast, target: UnitId, damage: u32) -> Result<(), Reject> {
    if damage > 0 {
        crate::combat::drain(tx, c.battle, c.unit, target, damage, false)?;
    }
    Ok(())
}

/// A spell attack (`combat:attack`, T-814): the strength grows with the extra mana, and the
/// shape says whom it reaches.
pub fn spell_attack(tx: &mut Tx, c: &Cast, atk: &SpellAttack) -> Result<(), Reject> {
    let realm = realm_of(tx.state(), c.spell);
    let extra = u32::try_from(c.extra)
        .unwrap_or(0)
        .checked_div(atk.per_mana)
        .unwrap_or(0);
    let strength = atk.strength.saturating_add(extra);
    let targets: Vec<UnitId> = match atk.shape {
        AttackShape::All => foes(tx.state(), c.battle),
        AttackShape::Nearest => {
            let cell = crate::combat::first_free_cell(tx.state(), c.battle);
            let s = tx.state();
            let b = s
                .battles
                .get(&c.battle)
                .ok_or(Reject::UnknownBattle(c.battle.0))?;
            foes(s, c.battle)
                .into_iter()
                .filter_map(|u| b.combatants.get(&u).map(|t| (u, t.at)))
                .min_by_key(|(u, at)| (cell.map_or(0, |c| mysteries_combat::distance(c, *at)), u.0))
                .map(|(u, _)| u)
                .into_iter()
                .collect()
        }
        _ => c.target.into_iter().collect(),
    };
    for target in targets {
        if !target_fits(tx.state(), target, &atk.only, atk.fantastic) {
            continue;
        }
        let shape = if matches!(atk.shape, AttackShape::Nearest) {
            AttackShape::Area
        } else {
            atk.shape
        };
        let damage = attack_damage(tx, c, target, strength, shape, &realm);
        hurt(tx, c, target, damage)?;
    }
    Ok(())
}

/// The legacy `combat:damage=n`: a plain spell attack of strength `n`, with each extra mana one
/// more (T-814).
pub fn plain_damage(tx: &mut Tx, c: &Cast, n: u32) -> Result<(), Reject> {
    let atk = SpellAttack {
        strength: n,
        shape: AttackShape::Single,
        per_mana: 1,
        only: Vec::new(),
        fantastic: false,
    };
    spell_attack(tx, c, &atk)
}

/// Kills the target's figures whole: `n` figures lose all their hits.
fn kill_figures(tx: &mut Tx, c: &Cast, target: UnitId, n: u32) -> Result<(), Reject> {
    let hits = tx
        .state()
        .battles
        .get(&c.battle)
        .and_then(|b| b.combatants.get(&target))
        .map_or(1, |t| u32::from(t.hits.max(1)));
    // A figure with wounds dies from the full hits as well: the wound is absorbed first.
    hurt(tx, c, target, hits.saturating_mul(n))
}

/// A resist-or-die spell (T-814a, CMB-25): each figure rolls a resistance with the spell's save,
/// and a figure that fails dies.
pub fn resist_kill(tx: &mut Tx, c: &Cast, r: &ResistKill) -> Result<(), Reject> {
    let realm = realm_of(tx.state(), c.spell);
    let targets: Vec<UnitId> = if r.all {
        foes(tx.state(), c.battle)
    } else {
        c.target.into_iter().collect()
    };
    let mana_save = i64::from(
        u32::try_from(c.extra)
            .unwrap_or(0)
            .checked_div(r.per_mana)
            .unwrap_or(0),
    );
    for target in targets {
        if !target_fits(tx.state(), target, &r.only, r.fantastic) {
            continue;
        }
        let s = tx.state();
        if blocked(s, target, &realm) {
            continue;
        }
        match r.immune.as_deref() {
            Some("death") if has(s, target, DEATH_IMMUNITY) => continue,
            Some("stoning") if has(s, target, STONING_IMMUNITY) => continue,
            _ => {}
        }
        // A swimming unit is not a flyer (-p3): the shared swimming-sailing-flying record
        // does not exempt it from a no-flyer spell like Death Spell.
        if r.no_flying
            && !crate::combat::swims(s, target)
            && (has(s, target, FLYING) || flies(s, target))
        {
            continue;
        }
        let mut save =
            r.save - mana_save + mysteries_core::items::item_bonus_sum(s, c.unit, "spellSave");
        if r.undead != 0 && has(s, target, UNDEAD) {
            save += r.undead;
        }
        let figures = tx
            .state()
            .battles
            .get(&c.battle)
            .and_then(|b| b.combatants.get(&target))
            .map_or(0, |t| u32::from(t.figures));
        let mut dead = 0;
        for _ in 0..figures {
            if fails_resistance(tx, c.battle, target, &realm, save) {
                dead += 1;
            }
        }
        if dead > 0 {
            let before = crate::battle_damage::hits_left(tx.state(), c.battle, target);
            kill_figures(tx, c, target, dead)?;
            // Death Spell deals normal damage; the other such spells destroy (standard).
            if c.spell != DEATH_SPELL {
                let kind = crate::battle_damage::Kind::Irreversible;
                crate::battle_damage::record(tx, c.battle, target, before, kind);
            }
        }
    }
    Ok(())
}

/// Whether the unit's movement profile is flying.
fn flies(s: &GameState, unit: UnitId) -> bool {
    s.units
        .get(&unit)
        .is_some_and(|u| match u.c.get(&s.ruleset().unit_type_key) {
            Some(Value::Text(record)) => s
                .ruleset()
                .unit_movement
                .get(record)
                .is_some_and(|m| m.profile == "flying"),
            _ => false,
        })
}

/// Disintegrate (T-814a): destroys a unit whose resistance with the spell's save is below 10. A
/// hero killed this way loses its items for good (AT-HER-07).
pub fn disintegrate(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let Some(target) = c.target else {
        return Err(Reject::UnknownUnit(0));
    };
    disintegrate_unit(tx, c, target)
}

fn disintegrate_unit(tx: &mut Tx, c: &Cast, target: UnitId) -> Result<(), Reject> {
    let realm = CHAOS_REALM;
    let s = tx.state();
    if blocked(s, target, realm) || resistance_against(s, target, realm, 0) >= 10 {
        return Ok(());
    }
    let hero = s.units.get(&target).is_some_and(|u| u.c.contains_key(HERO));
    if hero {
        UnitWriter::new(tx, target).set_component(ITEMS_DESTROYED.to_string(), Value::Bool(true));
    }
    let (figures, hits) = tx
        .state()
        .battles
        .get(&c.battle)
        .and_then(|b| b.combatants.get(&target))
        .map_or((0, 1), |t| (u32::from(t.figures), u32::from(t.hits.max(1))));
    crate::battle_damage::destroyed(tx, target);
    hurt(
        tx,
        c,
        target,
        figures.saturating_mul(hits).saturating_add(255),
    )
}

/// Healing (T-814a): restores up to `n` hit points to a friendly unit, including fallen figures
/// up to the unit's maximum figure count.
pub fn heal(tx: &mut Tx, c: &Cast, n: u32) -> Result<(), Reject> {
    let target = c.target.ok_or(Reject::UnknownUnit(0))?;
    let mut combatants = battle_combatants(tx, c.battle)?;
    if let Some(t) = combatants.get_mut(&target) {
        if t.figures > 0 && n > 0 {
            let max_figs = u32::from(crate::combat::max_figures(tx.state(), target).max(t.figures));
            let hits =
                u32::from(crate::combat::effective_hits(tx.state(), c.battle, target).max(1));
            let max_total = max_figs * hits;
            let current =
                u32::from(t.figures) * hits - u32::from(t.wounds).min(u32::from(t.figures) * hits);
            let new_total = current.saturating_add(n).min(max_total);
            let new_figures = u8::try_from(new_total.div_ceil(hits))
                .unwrap_or(u8::MAX)
                .max(1);
            let new_wounds = u8::try_from(u32::from(new_figures) * hits - new_total).unwrap_or(0);
            t.figures = new_figures;
            t.wounds = new_wounds;
        }
    }
    BattleWriter::new(tx, c.battle).set_combatants(combatants);
    crate::battle_damage::healed(tx, c.battle, target);
    Ok(())
}

fn battle_combatants(
    tx: &Tx,
    battle: BattleId,
) -> Result<BTreeMap<UnitId, mysteries_combat::Combatant>, Reject> {
    Ok(tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone())
}

/// Warp Wood (T-814a): the target loses all its ammunition.
pub fn drain_ammo(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let target = c.target.ok_or(Reject::UnknownUnit(0))?;
    let mut combatants = battle_combatants(tx, c.battle)?;
    if let Some(t) = combatants.get_mut(&target) {
        t.ammo = 0;
    }
    BattleWriter::new(tx, c.battle).set_combatants(combatants);
    Ok(())
}

/// The fallen units of a battle side: in a side's list, with no combatant, not a battle summon,
/// and not already animated.
fn fallen(s: &GameState, battle: BattleId, side: usize) -> Vec<UnitId> {
    let Some(b) = s.battles.get(&battle) else {
        return Vec::new();
    };
    b.sides[side]
        .units
        .iter()
        .copied()
        .filter(|u| !b.combatants.contains_key(u))
        .filter(|u| {
            s.units.get(u).is_some_and(|row| {
                !row.c.contains_key(crate::combat::BATTLE_SUMMON) && !row.c.contains_key(ANIMATED)
            })
        })
        .collect()
}

/// Whether a fallen unit is a living normal unit eligible for Animate Dead (not hero, summoned,
/// fantastic, or already undead).
fn can_animate(s: &GameState, unit: UnitId) -> bool {
    s.units.get(&unit).is_some_and(|row| {
        ![
            HERO,
            crate::combat::SUMMONED,
            crate::combat::BATTLE_SUMMON,
            mysteries_core::conquest::FANTASTIC_KEY,
            crate::healing::NO_HEAL,
            ANIMATED,
        ]
        .iter()
        .any(|k| row.c.contains_key(*k))
    })
}

/// Raise Dead and Animate Dead (T-814a): Raise Dead returns the first fallen unit of the
/// caster's side at half its hits (a hero comes back as itself). Animate Dead raises a fallen
/// normal unit from either side of the battle as an undead summon under the caster at half its
/// hits on the first free cell of the caster's grid.
pub fn raise(tx: &mut Tx, c: &Cast, animate: bool) -> Result<(), Reject> {
    let active = tx
        .state()
        .battles
        .get(&c.battle)
        .map(|b| usize::from(b.active))
        .ok_or(Reject::UnknownBattle(c.battle.0))?;
    let candidates: Vec<UnitId> = if animate {
        [1 - active, active]
            .into_iter()
            .flat_map(|side| fallen(tx.state(), c.battle, side))
            .filter(|u| can_animate(tx.state(), *u))
            .collect()
    } else {
        fallen(tx.state(), c.battle, active)
    };
    let Some(unit) = c
        .target
        .filter(|t| candidates.contains(t))
        .or_else(|| candidates.into_iter().next())
    else {
        return Ok(());
    };
    let Some(cell) = crate::combat::first_free_cell(tx.state(), c.battle) else {
        return Ok(());
    };
    let (figures, hits, melee, defence, to_hit, to_block, ammo) = {
        let s = tx.state();
        let row = s.units.get(&unit).ok_or(Reject::UnknownUnit(unit.0))?;
        let p = record_profile(s.ruleset(), row)
            .copied()
            .unwrap_or_default();
        (
            p.figures.max(1),
            p.hits.max(1),
            p.melee,
            p.defence,
            p.to_hit,
            p.to_defend,
            p.ammo,
        )
    };
    let total = u32::from(figures) * u32::from(hits);
    let left = (total / 2).max(1);
    let alive = u8::try_from(left.div_ceil(u32::from(hits))).unwrap_or(1);
    let wounds = u8::try_from(u32::from(alive) * u32::from(hits) - left).unwrap_or(0);
    let combatant = mysteries_combat::Combatant {
        at: cell,
        moves: 0,
        waiting: false,
        done: true,
        figures: alive,
        wounds,
        hits,
        melee,
        defence,
        struck: true,
        ammo,
        to_hit,
        to_block,
    };
    if animate {
        let record = {
            let s = tx.state();
            match s
                .units
                .get(&unit)
                .and_then(|u| u.c.get(&s.ruleset().unit_type_key))
            {
                Some(Value::Text(r)) => r.clone(),
                _ => return Ok(()),
            }
        };
        if let Some(summoned_id) =
            crate::combat::summon_with(tx, c.battle, c.caster, &record, Some(combatant))?
        {
            let mut granted = match tx
                .state()
                .units
                .get(&summoned_id)
                .and_then(|u| u.c.get(ABILITIES))
            {
                Some(Value::List(list)) => list.clone(),
                _ => Vec::new(),
            };
            for ability in [UNDEAD, DEATH_IMMUNITY] {
                if !granted
                    .iter()
                    .any(|v| matches!(v, Value::Text(t) if t == ability))
                {
                    granted.push(Value::Text(ability.to_string()));
                }
            }
            let mut uw = UnitWriter::new(tx, summoned_id);
            uw.set_component(ABILITIES.to_string(), Value::List(granted));
            uw.set_component(crate::healing::NO_HEAL.to_string(), Value::Bool(true));
            uw.set_component(crate::experience::NO_XP.to_string(), Value::Bool(true));
            UnitWriter::new(tx, unit).set_component(ANIMATED.to_string(), Value::Bool(true));
        }
        return Ok(());
    }
    let mut combatants = battle_combatants(tx, c.battle)?;
    combatants.insert(unit, combatant);
    BattleWriter::new(tx, c.battle).set_combatants(combatants);
    crate::battle_damage::clear(tx, unit);
    Ok(())
}

/// Recall Hero (T-814a): the target friendly hero leaves the battle for the caster's fortress.
pub fn recall(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let target = c.target.ok_or(Reject::UnknownUnit(0))?;
    let hero = tx
        .state()
        .units
        .get(&target)
        .is_some_and(|u| u.c.contains_key(HERO));
    if !hero {
        return Err(Reject::UnknownUnit(target.0));
    }
    let fortress = tx
        .state()
        .cities
        .iter()
        .find(|(_, city)| {
            matches!(city.c.get(mysteries_core::state::OWNER), Some(Value::Int(n)) if u32::try_from(*n).ok() == Some(c.caster.0))
                && mysteries_core::cities::is_fortress(city, crate::setup::FORTRESS)
        })
        .map(|(_, city)| (city.x, city.y, crate::world_mapgen::plane_of(&city.c)));
    let (mut sides, mut combatants) = {
        let b = tx
            .state()
            .battles
            .get(&c.battle)
            .ok_or(Reject::UnknownBattle(c.battle.0))?;
        (b.sides.clone(), b.combatants.clone())
    };
    for side in &mut sides {
        side.units.retain(|u| *u != target);
    }
    combatants.remove(&target);
    let mut w = BattleWriter::new(tx, c.battle);
    w.set_sides(sides);
    w.set_combatants(combatants);
    if let Some((x, y, plane)) = fortress {
        let mut u = UnitWriter::new(tx, target);
        u.set_x(x);
        u.set_y(y);
        u.set_component(
            crate::world_mapgen::PLANE_KEY.to_string(),
            Value::Int(i64::from(plane)),
        );
    }
    Ok(())
}

/// Disrupt (T-814a): breaches the first intact wall cell, in field order.
pub fn breach_wall(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let mut field = tx
        .state()
        .battles
        .get(&c.battle)
        .ok_or(Reject::UnknownBattle(c.battle.0))?
        .field
        .clone();
    let (w, h) = (
        tx.state().ruleset().battle_width,
        tx.state().ruleset().battle_height,
    );
    for y in 0..h {
        for x in 0..w {
            let cell = Cell { x, y };
            if field.wall_at(cell) {
                field.set_wall(cell, false);
                BattleWriter::new(tx, c.battle).set_field(field);
                return Ok(());
            }
        }
    }
    Ok(())
}

/// Call Chaos (T-814a): each enemy unit rolls one of eight outcomes: nothing, heal 5, Chaos
/// Channels (no effect here), Warp Creature, a strength 15 attack, Warp Lightning, Doom Bolt or
/// Disintegrate.
pub fn call_chaos(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let realm = CHAOS_REALM;
    for target in foes(tx.state(), c.battle) {
        if !standing_in(tx.state(), c.battle, target) {
            continue;
        }
        let roll = tx.draw_die(COMBAT_STREAM, u64::from(c.battle.0), 8);
        let one = Cast {
            battle: c.battle,
            caster: c.caster,
            unit: c.unit,
            spell: c.spell,
            base: c.base,
            extra: 0,
            target: Some(target),
        };
        match roll {
            2 => heal(tx, &one, 5)?,
            4 => {
                crate::combat_effects::apply_warp_creature(tx, c.battle, target)?;
            }
            5 => {
                let d = attack_damage(tx, &one, target, 15, AttackShape::Single, realm);
                hurt(tx, &one, target, d)?;
            }
            6 => {
                let d = attack_damage(tx, &one, target, 10, AttackShape::Series, realm);
                hurt(tx, &one, target, d)?;
            }
            7 => {
                let d = attack_damage(tx, &one, target, 10, AttackShape::Fixed, realm);
                hurt(tx, &one, target, d)?;
            }
            8 => disintegrate_unit(tx, &one, target)?,
            _ => {}
        }
    }
    Ok(())
}

fn standing_in(s: &GameState, battle: BattleId, unit: UnitId) -> bool {
    s.battles.get(&battle).is_some_and(|b| standing(b, unit))
}

/// The enchantment rows on `unit` whose record names `status`.
fn status_rows(s: &GameState, unit: UnitId, status: &str) -> Vec<EnchId> {
    s.enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::Unit(unit))
        .filter(|(_, e)| {
            s.ruleset()
                .combat_effects
                .get(&e.record)
                .is_some_and(|list| statuses(list).iter().any(|k| k == status))
        })
        .map(|(id, _)| *id)
        .collect()
}

/// The statuses a unit is under, by kind.
pub fn status_of(s: &GameState, unit: UnitId, status: &str) -> bool {
    !status_rows(s, unit, status).is_empty()
}

/// Whether `unit` currently has an unbroken web holding it (`WEB_HP > 0`).
pub fn is_webbed(s: &GameState, unit: UnitId) -> bool {
    s.units
        .get(&unit)
        .and_then(|u| u.c.get(WEB_HP))
        .is_some_and(|v| matches!(v, Value::Int(n) if *n > 0))
}

/// Applies a web of `WEB_STRENGTH` hits to `target` and ends its current turn.
pub fn apply_web(tx: &mut Tx, battle: BattleId, target: UnitId) -> Result<(), Reject> {
    UnitWriter::new(tx, target).set_component(WEB_HP.to_string(), Value::Int(WEB_STRENGTH));
    hold_now(tx, battle, target)
}

/// A curse's effect on its target besides the enchantment row (T-814b): Web sets the web's hits,
/// Creature Binding and Possession move the unit to the caster's side.
pub fn curse_landed(tx: &mut Tx, c: &Cast, target: UnitId) -> Result<(), Reject> {
    let kinds = tx
        .state()
        .ruleset()
        .combat_effects
        .get(c.spell)
        .map(|list| statuses(list))
        .unwrap_or_default();
    for kind in kinds {
        match kind.as_str() {
            "hold" => apply_web(tx, c.battle, target)?,
            "sleep" | "frozen" => hold_now(tx, c.battle, target)?,
            "bound" => switch_side(tx, c.battle, target)?,
            _ => {}
        }
    }
    Ok(())
}

/// Ends the unit's turn at once: it has no moves and has acted.
fn hold_now(tx: &mut Tx, battle: BattleId, unit: UnitId) -> Result<(), Reject> {
    let mut combatants = battle_combatants(tx, battle)?;
    if let Some(t) = combatants.get_mut(&unit) {
        t.moves = 0;
        t.done = true;
    }
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

/// Moves the unit to the other side of the battle (Creature Binding, Possession; T-814b).
pub fn switch_side(tx: &mut Tx, battle: BattleId, unit: UnitId) -> Result<(), Reject> {
    let mut sides = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .sides
        .clone();
    let from = if sides[0].units.contains(&unit) { 0 } else { 1 };
    sides[from].units.retain(|u| *u != unit);
    sides[1 - from].units.push(unit);
    sides[1 - from].units.sort();
    BattleWriter::new(tx, battle).set_sides(sides);
    Ok(())
}

/// The turn-start rule (`combat.turnStart`, T-814b): each unit of the side now to act that is
/// under a status loses what the status takes. Sleep ends its turn; a web holds it while its hits
/// last (the unit hacks at it with its melee strength); stasis holds it unless it resists at -5;
/// confusion rolls 1d4: 1 stands still, 2 loses its moves, 3 is lost to the enemy's control for
/// the turn (it stands still too), 4 acts as usual.
pub fn turn_start(tx: &mut Tx, battle: BattleId) -> Result<(), Reject> {
    let (site, active_wizard, active) = match tx.state().battles.get(&battle) {
        Some(b) => (b.site, b.sides[usize::from(b.active)].wizard, b.active),
        None => return Ok(()),
    };
    if let Some(caster) = active_wizard {
        let lightning_count = tx
            .state()
            .enchantments
            .iter()
            .filter(|(_, e)| {
                e.target == TargetRef::Tile(site)
                    && e.caster == caster
                    && e.record == crate::combat_effects::CALL_LIGHTNING_SPELL
            })
            .count();
        for _ in 0..lightning_count {
            let bolts = tx.draw_die(COMBAT_STREAM, u64::from(battle.0), 3) + 2;
            let _ = crate::combat_effects::apply_call_lightning(
                tx,
                battle,
                active,
                crate::combat_effects::CallLightningConfig {
                    bolts,
                    call_lightning_strength: crate::combat_effects::CALL_LIGHTNING_STRENGTH,
                    wall_of_stone_strength: crate::combat_effects::WALL_OF_STONE_STRENGTH,
                },
            )?;
        }
        let wrack_count = tx
            .state()
            .enchantments
            .iter()
            .filter(|(_, e)| {
                e.target == TargetRef::Tile(site)
                    && e.caster == caster
                    && e.record == crate::combat_effects::TORMENT_SPELL
            })
            .count();
        for _ in 0..wrack_count {
            let _ = crate::combat_effects::apply_torment(tx, battle, None)?;
        }
        advance_magic_vortices(tx, battle, caster)?;
        if tx.state().enchantments.iter().any(|(_, e)| {
            e.target == TargetRef::Tile(site)
                && e.caster != caster
                && e.record == crate::battle_enchant::MANA_LEAK_SPELL
        }) {
            if let Some(mana) = tx.state().wizards.get(&caster).map(|w| w.mana) {
                WizardWriter::new(tx, caster).set_mana((mana - MANA_LEAK_DRAIN).max(0));
            }
        }
    }
    let units = match tx.state().battles.get(&battle) {
        Some(b) => b.sides[usize::from(b.active)].units.clone(),
        None => return Ok(()),
    };
    // Regeneration heals a hit at the start of its side's combat turn (CMB-10, T-816).
    crate::combat::regenerate(tx, battle, &units)?;
    for unit in units {
        if !standing_in(tx.state(), battle, unit) {
            continue;
        }
        if crate::battle_enchant::tile_spell_for(
            tx.state(),
            battle,
            unit,
            crate::battle_enchant::ENTANGLE_SPELL,
            false,
        ) {
            let mut combatants = battle_combatants(tx, battle)?;
            if let Some(t) = combatants.get_mut(&unit) {
                if t.moves > 0 {
                    t.moves = (t.moves / 4).max(1);
                }
            }
            BattleWriter::new(tx, battle).set_combatants(combatants);
        }
        if tx
            .state()
            .units
            .get(&unit)
            .is_some_and(|u| u.c.contains_key(MUD_HELD))
        {
            UnitWriter::new(tx, unit).remove_component(MUD_HELD);
            let mut combatants = battle_combatants(tx, battle)?;
            if let Some(t) = combatants.get_mut(&unit) {
                t.moves = 0;
            }
            BattleWriter::new(tx, battle).set_combatants(combatants);
        }
        if crate::battle_enchant::tile_spell_for(
            tx.state(),
            battle,
            unit,
            crate::battle_enchant::MANA_LEAK_SPELL,
            false,
        ) {
            let mut combatants = battle_combatants(tx, battle)?;
            if let Some(t) = combatants.get_mut(&unit) {
                t.ammo = t.ammo.saturating_sub(1);
            }
            BattleWriter::new(tx, battle).set_combatants(combatants);
            for key in [mysteries_core::battle::MANA_KEY, crate::combat::HERO_MANA] {
                if let Some(Value::Int(m)) = tx
                    .state()
                    .units
                    .get(&unit)
                    .and_then(|u| u.c.get(key))
                    .cloned()
                {
                    UnitWriter::new(tx, unit)
                        .set_component(key.to_string(), Value::Int((m - MANA_LEAK_DRAIN).max(0)));
                }
            }
        }
        if !crate::battle_enchant::has_unit_enchant(
            tx.state(),
            unit,
            crate::battle_enchant::LION_HEART_SPELL,
        ) && crate::battle_enchant::tile_spell_for(
            tx.state(),
            battle,
            unit,
            crate::battle_enchant::TERROR_SPELL,
            false,
        ) && fails_resistance(tx, battle, unit, DEATH_REALM, 0)
        {
            hold_now(tx, battle, unit)?;
        }
        if status_of(tx.state(), unit, "sleep") {
            hold_now(tx, battle, unit)?;
        }
        if status_of(tx.state(), unit, "frozen") {
            // Stasis: the unit must resist at -5 each turn to break free (spec, standard -5).
            let realm = status_rows(tx.state(), unit, "frozen")
                .first()
                .and_then(|id| tx.state().enchantments.get(id))
                .map(|e| realm_of(tx.state(), &e.record))
                .unwrap_or_default();
            if fails_resistance(tx, battle, unit, &realm, -5) {
                hold_now(tx, battle, unit)?;
            } else {
                for id in status_rows(tx.state(), unit, "frozen") {
                    tx.remove::<mysteries_core::state::Enchantment>(&id);
                }
            }
        }
        if status_of(tx.state(), unit, "hold") || is_webbed(tx.state(), unit) {
            let hp = match tx.state().units.get(&unit).and_then(|u| u.c.get(WEB_HP)) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            let melee = tx
                .state()
                .battles
                .get(&battle)
                .and_then(|b| b.combatants.get(&unit))
                .map_or(0, |t| i64::from(t.melee));
            let left = hp - melee;
            if left <= 0 {
                for id in status_rows(tx.state(), unit, "hold") {
                    tx.remove::<mysteries_core::state::Enchantment>(&id);
                }
                UnitWriter::new(tx, unit).remove_component(WEB_HP);
            } else {
                UnitWriter::new(tx, unit).set_component(WEB_HP.to_string(), Value::Int(left));
                hold_now(tx, battle, unit)?;
            }
        }
        if status_of(tx.state(), unit, "confused") {
            match tx.draw_die(COMBAT_STREAM, u64::from(battle.0), 4) {
                1 | 3 => hold_now(tx, battle, unit)?,
                2 => {
                    let mut combatants = battle_combatants(tx, battle)?;
                    if let Some(t) = combatants.get_mut(&unit) {
                        t.moves = 0;
                    }
                    BattleWriter::new(tx, battle).set_combatants(combatants);
                }
                _ => {}
            }
        }
    }
    Ok(())
}

/// Whether a unit's melee is held to 1 by Shatter (T-814b).
pub fn shattered(s: &GameState, unit: UnitId) -> bool {
    status_of(s, unit, "shatter")
}

/// The enchantment IDs a dispel of one unit's enchantments rolls against, in ID order.
pub fn unit_enchantments(s: &GameState, unit: UnitId) -> Vec<EnchId> {
    s.enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::Unit(unit))
        .map(|(id, _)| *id)
        .collect()
}

/// A combat dispel (Dispel Magic, Dispel Magic True, Disenchant Area, Disenchant True; T-815,
/// MAG-15). `mana` is the mana put into the dispel; Runemaster doubles it and a True spell triples
/// it. Each enchantment it reaches is removed with chance `D / (D + I x cost)`: `unit` dispels the
/// target's enchantments, `area` every unit's and the enemy's battlefield enchantments. Unit
/// enchantments go through `combat_effects::dispel_unit_enchantment_in_battle`, so `core.option-03`
/// applies. With `core.dispel-core` on, a unit enchantment counts as 5 times its cost and
/// Invulnerability is never removed.
pub fn combat_dispel_spell(
    tx: &mut Tx,
    c: &Cast,
    scope: DispelScope,
    true_spell: bool,
) -> Result<(), Reject> {
    let s = tx.state();
    let values = &s.ruleset().cast_constants;
    let consts = match crate::dispel::DispelConstants::from_values(values) {
        Ok(k) => k,
        Err(_) => return Ok(()),
    };
    let caster_wizard_traits = wizard_traits_of(s, c.caster);
    let mana = c.base + c.extra;
    let enemy_side = {
        let b = s
            .battles
            .get(&c.battle)
            .ok_or(Reject::UnknownBattle(c.battle.0))?;
        1 - usize::from(b.active)
    };
    // The rows to roll against: (enchantment, owner wizard).
    let mut rows: Vec<EnchId> = Vec::new();
    match scope {
        DispelScope::Unit => {
            if let Some(t) = c.target {
                rows.extend(unit_enchantments(s, t));
            }
        }
        DispelScope::Area => {
            let b = s
                .battles
                .get(&c.battle)
                .ok_or(Reject::UnknownBattle(c.battle.0))?;
            for side in &b.sides {
                for u in &side.units {
                    if standing(b, *u) {
                        rows.extend(unit_enchantments(s, *u));
                    }
                }
            }
            let site = b.site;
            let enemy = b.sides[enemy_side].wizard;
            rows.extend(
                s.enchantments
                    .iter()
                    .filter(|(_, e)| e.target == TargetRef::Tile(site) && Some(e.caster) == enemy)
                    .map(|(id, _)| *id),
            );
        }
    }
    rows.sort();
    let mut removed: Vec<EnchId> = Vec::new();
    for id in rows {
        let (record, owner, cost, _target) = match tx.state().enchantments.get(&id) {
            Some(e) => (e.record.clone(), e.caster, e.cost, e.target),
            None => continue,
        };
        // A unit enchantment of the caster's own is not dispelled by an area dispel.
        if matches!(scope, DispelScope::Area) && owner == c.caster {
            continue;
        }
        let realm = realm_of(tx.state(), &record);
        let target_wizard_traits = wizard_traits_of(tx.state(), owner);
        let Some(inputs) = crate::dispel::inputs(
            mana,
            &caster_wizard_traits,
            true_spell,
            &target_wizard_traits,
            &realm,
            false,
            &consts,
        ) else {
            continue;
        };
        let rating = cost;
        let Some(pct) =
            mysteries_core::dispel::chance_percent(inputs.strength, rating, inputs.factor)
        else {
            continue;
        };
        let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
        if roll > pct {
            continue;
        }
        removed.push(id);
    }
    for id in removed {
        let target = tx.state().enchantments.get(&id).map(|e| e.target);
        let bound = tx
            .state()
            .enchantments
            .get(&id)
            .and_then(|e| tx.state().ruleset().combat_effects.get(&e.record))
            .is_some_and(|list| statuses(list).iter().any(|k| k == "bound"));
        match target {
            Some(TargetRef::Unit(unit)) => {
                crate::combat_effects::dispel_unit_enchantment_in_battle(tx, id)?;
                if bound {
                    switch_side(tx, c.battle, unit)?;
                }
            }
            Some(_) => {
                tx.remove::<mysteries_core::state::Enchantment>(&id);
            }
            None => {}
        }
    }
    Ok(())
}

/// How far a combat dispel reaches (T-815).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DispelScope {
    /// The enchantments on one targeted unit.
    Unit,
    /// Every unit's enchantments and the enemy's battlefield enchantments.
    Area,
}

/// The wizard_trait IDs a wizard holds (the options that are set on it, keyed by wizard_trait record ID).
pub fn wizard_traits_of(s: &GameState, wizard: WizardId) -> Vec<String> {
    s.wizards.get(&wizard).map_or_else(Vec::new, |w| {
        w.options
            .iter()
            .filter(|(k, v)| {
                k.starts_with("core:wizardTrait/")
                    && matches!(v, mysteries_core::options::OptionValue::Bool(true))
            })
            .map(|(k, _)| k.clone())
            .collect()
    })
}

/// Applies one non-enchantment effect of a resolved cast. Returns false for an effect the caller
/// handles (a unit enchantment, a battlefield enchantment, a summon).
pub fn apply(tx: &mut Tx, c: &Cast, effect: &CombatEffect) -> Result<bool, Reject> {
    // An invisible foe cannot be targeted by a hostile spell without True Sight or Illusion
    // Immunity on the caster's unit (CMB-11).
    if let (Some(target), true) = (
        c.target,
        matches!(
            effect,
            CombatEffect::Damage(_)
                | CombatEffect::Attack(_)
                | CombatEffect::Resist(_)
                | CombatEffect::Disintegrate
                | CombatEffect::DrainAmmo
        ),
    ) {
        let hostile = tx.state().units.get(&target).and_then(|u| u.owner)
            != tx.state().units.get(&c.unit).and_then(|u| u.owner);
        if hostile
            && has(tx.state(), target, INVISIBILITY)
            && !sees_through_illusion(tx.state(), c.unit)
        {
            return Err(Reject::NotAnEnemy(target.0));
        }
    }
    match effect {
        CombatEffect::Damage(n) => plain_damage(tx, c, *n)?,
        CombatEffect::Attack(a) => spell_attack(tx, c, a)?,
        CombatEffect::Resist(r) => resist_kill(tx, c, r)?,
        CombatEffect::Disintegrate => disintegrate(tx, c)?,
        CombatEffect::Heal(n) => heal(tx, c, *n)?,
        CombatEffect::Raise { animate } => raise(tx, c, *animate)?,
        CombatEffect::Recall => recall(tx, c)?,
        CombatEffect::Breach => breach_wall(tx, c)?,
        CombatEffect::DrainAmmo => drain_ammo(tx, c)?,
        CombatEffect::Chaos => call_chaos(tx, c)?,
        CombatEffect::Mud => mud(tx, c)?,
        CombatEffect::Dispel { kind, true_spell } => {
            let scope = match kind {
                crate::combat_spell::DispelKind::Unit => DispelScope::Unit,
                _ => DispelScope::Area,
            };
            combat_dispel_spell(tx, c, scope, *true_spell)?;
        }
        _ => return Ok(false),
    }
    Ok(true)
}

/// Earth to Mud: turns the area around the target enemy unit to mud, draining all remaining
/// movement points of non-flying enemy units within 1 cell of the target and holding them at
/// 0 movement points on their immediately following combat turn.
pub fn mud(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let target = c.target.ok_or(Reject::NotAnEnemy(0))?;
    let mut combatants = battle_combatants(tx, c.battle)?;
    let centre = combatants
        .get(&target)
        .ok_or(Reject::NotAnEnemy(target.0))?
        .at;
    let enemies = foes(tx.state(), c.battle);
    let mut held = Vec::new();
    for enemy in enemies {
        if crate::battle_enchant::flies(tx.state(), enemy) {
            continue;
        }
        if let Some(t) = combatants.get_mut(&enemy) {
            let dx = t.at.x.abs_diff(centre.x);
            let dy = t.at.y.abs_diff(centre.y);
            if dx <= 1 && dy <= 1 {
                t.moves = 0;
                held.push(enemy);
            }
        }
    }
    BattleWriter::new(tx, c.battle).set_combatants(combatants);
    for enemy in held {
        UnitWriter::new(tx, enemy).set_component(MUD_HELD.to_string(), Value::Bool(true));
    }
    Ok(())
}

/// Rolls the dispel of each enchantment in `rows` for `caster` with `mana` invested (MAG-15):
/// chance `D / (D + I x cost)`, with Runemaster, True-spell, Grand Magus and Mastery factors. The
/// rows the caster owns are skipped. Returns the rows that went; the caller removes them.
fn dispel_rows(
    tx: &mut Tx,
    caster: WizardId,
    rows: Vec<EnchId>,
    mana: i64,
    true_spell: bool,
) -> Vec<EnchId> {
    let Ok(consts) =
        crate::dispel::DispelConstants::from_values(&tx.state().ruleset().cast_constants)
    else {
        return Vec::new();
    };
    let caster_wizard_traits = wizard_traits_of(tx.state(), caster);
    let mut gone = Vec::new();
    for id in rows {
        let Some(row) = tx.state().enchantments.get(&id).cloned() else {
            continue;
        };
        if row.caster == caster {
            continue;
        }
        if mysteries_core::enchant::spell_locked(tx.state(), id) {
            tx.emit(
                mysteries_core::EventKind::DispelFailed {
                    enchantment: id.0,
                    wizard: row.caster.0,
                },
                mysteries_core::Visibility::All,
            );
            continue;
        }
        let realm = realm_of(tx.state(), &row.record);
        let target_wizard_traits = wizard_traits_of(tx.state(), row.caster);
        let Some(inputs) = crate::dispel::inputs(
            mana,
            &caster_wizard_traits,
            true_spell,
            &target_wizard_traits,
            &realm,
            false,
            &consts,
        ) else {
            tx.emit(
                mysteries_core::EventKind::DispelFailed {
                    enchantment: id.0,
                    wizard: row.caster.0,
                },
                mysteries_core::Visibility::All,
            );
            continue;
        };
        let Some(pct) =
            mysteries_core::dispel::chance_percent(inputs.strength, row.cost, inputs.factor)
        else {
            tx.emit(
                mysteries_core::EventKind::DispelFailed {
                    enchantment: id.0,
                    wizard: row.caster.0,
                },
                mysteries_core::Visibility::All,
            );
            continue;
        };
        let roll = tx.draw_die(mysteries_core::dispel::DISPEL_STREAM, u64::from(id.0), 100);
        if roll <= pct {
            gone.push(id);
        } else {
            tx.emit(
                mysteries_core::EventKind::DispelFailed {
                    enchantment: id.0,
                    wizard: row.caster.0,
                },
                mysteries_core::Visibility::All,
            );
        }
    }
    gone
}

/// Sever Magic and Sever Magic True (T-815, MAG-15): each rival global enchantment goes with the
/// dispel chance of `mana` invested.
pub fn disjunction(tx: &mut Tx, caster: WizardId, mana: i64, true_spell: bool) {
    disjunction_target(tx, caster, None, mana, true_spell);
}

/// Sever Magic / Sever Magic True targeting either a specific global enchantment (`Some(id)`) or
/// all rival global enchantments (`None`).
pub fn disjunction_target(
    tx: &mut Tx,
    caster: WizardId,
    target: Option<EnchId>,
    mana: i64,
    true_spell: bool,
) {
    let rows: Vec<EnchId> = match target {
        Some(id) => tx
            .state()
            .enchantments
            .get(&id)
            .filter(|e| e.target == TargetRef::World)
            .map(|_| alloc::vec![id])
            .unwrap_or_default(),
        None => tx
            .state()
            .enchantments
            .iter()
            .filter(|(_, e)| e.target == TargetRef::World)
            .map(|(id, _)| *id)
            .collect(),
    };
    for id in dispel_rows(tx, caster, rows, mana, true_spell) {
        for (kind, vis) in mysteries_core::enchant::remove_with_events(tx, id, false) {
            tx.emit(kind, vis);
        }
    }
}

/// Disenchant Area and Disenchant True (T-815, MAG-15): every rival enchantment on the answered
/// tile (its city, its units and the tile itself) rolls its dispel.
pub fn disenchant_tile(
    tx: &mut Tx,
    caster: WizardId,
    tile: mysteries_map::TileRef,
    mana: i64,
    true_spell: bool,
) {
    let s = tx.state();
    let city = s
        .cities
        .iter()
        .find(|(_, c)| {
            (c.x, c.y, crate::world_mapgen::plane_of(&c.c)) == (tile.x, tile.y, tile.plane)
        })
        .map(|(id, _)| *id);
    let units: Vec<UnitId> = s
        .units
        .iter()
        .filter(|(_, u)| {
            (u.x, u.y) == (tile.x, tile.y) && crate::world_mapgen::plane_of(&u.c) == tile.plane
        })
        .map(|(id, _)| *id)
        .collect();
    let rows: Vec<EnchId> = s
        .enchantments
        .iter()
        .filter(|(_, e)| match e.target {
            TargetRef::City(c) => Some(c) == city,
            TargetRef::Unit(u) => units.contains(&u),
            TargetRef::Tile(t) => t == tile,
            _ => false,
        })
        .map(|(id, _)| *id)
        .collect();
    for id in dispel_rows(tx, caster, rows, mana, true_spell) {
        for (kind, vis) in mysteries_core::enchant::remove_with_events(tx, id, false) {
            tx.emit(kind, vis);
        }
    }
}

/// Registers the overland effect of each area or global dispel spell `(record, kind, true,
/// overland cost)` (T-815). `unit` dispels are combat-only and are not registered here.
pub fn install_dispels(
    state: &mut GameState,
    bindings: &[(String, crate::combat_spell::DispelKind, bool, i64)],
) {
    use crate::combat_spell::DispelKind;
    for (spell, kind, true_spell, cost) in bindings.iter().cloned() {
        let rules = state.phase_rules_mut();
        match kind {
            DispelKind::Global => {
                rules.register_spell_effect(&spell, move |tx, caster, option| {
                    let mana = cost
                        .saturating_add(mysteries_core::magic::extra_mana(tx.state(), caster.0));
                    let target = match option {
                        Some(opt) => {
                            let id = opt
                                .strip_prefix("enchantment:")
                                .and_then(|s| s.parse::<u32>().ok())
                                .map(EnchId)
                                .ok_or_else(|| Reject::InvalidOption(opt.into()))?;
                            Some(id)
                        }
                        None => None,
                    };
                    disjunction_target(tx, caster, target, mana, true_spell);
                    Ok(())
                });
            }
            DispelKind::Area => {
                rules.register_spell_effect(&spell, move |tx, caster, option| {
                    let mana = cost
                        .saturating_add(mysteries_core::magic::extra_mana(tx.state(), caster.0));
                    let tile = crate::volcano::parse_tile(
                        option.ok_or_else(|| Reject::InvalidOption(String::new()))?,
                    )?;
                    disenchant_tile(tx, caster, tile, mana, true_spell);
                    Ok(())
                });
            }
            DispelKind::Unit => {}
        }
    }
}

fn vortex_key(ench: EnchId) -> String {
    alloc::format!("{VORTEX_POS_PREFIX}{}", ench.0)
}

/// Returns the current battlefield cell of a Magic Vortex enchantment, if tracked.
pub fn vortex_cell(s: &GameState, ench: EnchId) -> Option<Cell> {
    let packed = *s.meta().accumulators.get(&vortex_key(ench))?;
    if packed < 0 {
        return None;
    }
    let x = u8::try_from(packed >> 8).ok()?;
    let y = u8::try_from(packed & 0xff).ok()?;
    Some(Cell { x, y })
}

fn set_vortex_cell(tx: &mut Tx, ench: EnchId, cell: Cell) {
    let mut all = tx.state().meta().accumulators.clone();
    all.insert(
        vortex_key(ench),
        (i64::from(cell.x) << 8) | i64::from(cell.y),
    );
    mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(all);
}

/// Removes tracked Magic Vortex positions for dispelled or ended battle enchantments.
pub fn clear_vortex_cells(tx: &mut Tx, doomed: &[EnchId]) {
    if doomed.is_empty() {
        return;
    }
    let mut all = tx.state().meta().accumulators.clone();
    let mut changed = false;
    for &id in doomed {
        if all.remove(&vortex_key(id)).is_some() {
            changed = true;
        }
    }
    if changed {
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(all);
    }
}

/// Places a newly cast Magic Vortex on the battlefield and records its position under its
/// battlefield enchantment row.
pub(crate) fn spawn_magic_vortex(tx: &mut Tx, c: &Cast) -> Result<(), Reject> {
    let site = tx
        .state()
        .battles
        .get(&c.battle)
        .ok_or(Reject::UnknownBattle(c.battle.0))?
        .site;
    let Some(ench_id) = tx
        .state()
        .enchantments
        .iter()
        .find(|(_, e)| {
            e.target == TargetRef::Tile(site) && e.caster == c.caster && e.record == c.spell
        })
        .map(|(id, _)| *id)
    else {
        return Ok(());
    };
    let cell = {
        let s = tx.state();
        let b = s
            .battles
            .get(&c.battle)
            .ok_or(Reject::UnknownBattle(c.battle.0))?;
        c.target
            .and_then(|u| b.combatants.get(&u).map(|t| t.at))
            .or_else(|| crate::combat::first_free_cell(s, c.battle))
            .unwrap_or(Cell {
                x: b.field.width / 2,
                y: b.field.height / 2,
            })
    };
    set_vortex_cell(tx, ench_id, cell);
    Ok(())
}

/// Advances every Magic Vortex owned by `caster` in `battle`, moving it randomly across the
/// battlefield and dealing 5-strength magic damage to standing units in its path.
fn advance_magic_vortices(tx: &mut Tx, battle: BattleId, caster: WizardId) -> Result<(), Reject> {
    let (width, height, vortices) = {
        let s = tx.state();
        let Some(b) = s.battles.get(&battle) else {
            return Ok(());
        };
        let vortices: Vec<(EnchId, String)> = s
            .enchantments
            .iter()
            .filter(|(_, e)| {
                e.target == TargetRef::Tile(b.site)
                    && e.caster == caster
                    && e.record == MAGIC_VORTEX_SPELL
            })
            .map(|(id, e)| (*id, e.record.clone()))
            .collect();
        (b.field.width, b.field.height, vortices)
    };
    if vortices.is_empty() || width == 0 || height == 0 {
        return Ok(());
    }
    for (ench_id, spell_record) in vortices {
        let mut cell = vortex_cell(tx.state(), ench_id).unwrap_or(Cell {
            x: width / 2,
            y: height / 2,
        });
        for _ in 0..MAGIC_VORTEX_STEPS {
            let mut neighbours = Vec::with_capacity(8);
            for dy in -1i16..=1 {
                for dx in -1i16..=1 {
                    if dx == 0 && dy == 0 {
                        continue;
                    }
                    let nx = i16::from(cell.x) + dx;
                    let ny = i16::from(cell.y) + dy;
                    if nx >= 0 && ny >= 0 && nx < i16::from(width) && ny < i16::from(height) {
                        neighbours.push(Cell {
                            x: nx as u8,
                            y: ny as u8,
                        });
                    }
                }
            }
            if neighbours.is_empty() {
                break;
            }
            let pick = tx.draw_die(
                COMBAT_STREAM,
                u64::from(battle.0),
                u32::try_from(neighbours.len()).unwrap_or(1),
            );
            let idx = usize::try_from(pick - 1).unwrap_or(0);
            cell = neighbours[idx];
            set_vortex_cell(tx, ench_id, cell);

            let victims: Vec<UnitId> = tx
                .state()
                .battles
                .get(&battle)
                .map(|b| {
                    b.combatants
                        .iter()
                        .filter(|(&u, t)| standing(b, u) && t.at == cell)
                        .map(|(&u, _)| u)
                        .collect()
                })
                .unwrap_or_default();
            let vortex_cast = Cast {
                battle,
                caster,
                unit: UnitId(0),
                spell: &spell_record,
                base: 0,
                extra: 0,
                target: None,
            };
            for victim in victims {
                let damage = attack_damage(
                    tx,
                    &vortex_cast,
                    victim,
                    MAGIC_VORTEX_STRENGTH,
                    AttackShape::Area,
                    CHAOS_REALM,
                );
                hurt(tx, &vortex_cast, victim, damage)?;
            }
        }
    }
    Ok(())
}
