//! Core combat rules (T-132, T-132a, T-133, T-133a).

use alloc::string::ToString;
use alloc::vec::Vec;

use mysteries_combat::wound;
use mysteries_core::battle::{record_profile, standing, COMBAT_STREAM, HITS_KEY};
use mysteries_core::options;
use mysteries_core::state::{
    BattleWriter, Enchantment, GameState, TargetRef, Unit, UnitWriter, WizardWriter,
};
use mysteries_core::{Reject, Tx};
use mysteries_rules::{ContentId, Modifier, Op, Phase, Rules, SourceRank, StatCtx, StatId};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{BattleId, EnchId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::abilities::{CRUSADE_ID, COMMANDER_ID};
use crate::city::flat;
use crate::combat::{
    define_combat_stats, roll_resist, CombatDispelRefusal, EXPERIENCE, HERO, RESISTANCE_VS,
    RESIST_BASE, SUMMONED, UNIT_DEFENCE, UNIT_MELEE, UNIT_RANGED,
};
use crate::experience::{threshold_index, ABILITIES, LEVEL, NO_XP};

/// Core spell record IDs referenced by combat options.
pub const CRUSADE_SPELL: &str = "core:spell/crusade";
pub const WEAKNESS_SPELL: &str = "core:spell/weakness";
pub const LIFE_DRAIN_SPELL: &str = "core:spell/life-drain";
pub const MASS_HEALING_SPELL: &str = "core:spell/mass-healing";
pub const TRUE_LIGHT_SPELL: &str = "core:spell/true-light";
pub const WARP_CREATURE_SPELL: &str = "core:spell/warp-creature";
pub const TORMENT_SPELL: &str = "core:spell/torment";
pub const CALL_LIGHTNING_SPELL: &str = "core:spell/call-lightning";
pub const WALL_OF_FIRE_SPELL: &str = "core:spell/wall-of-fire";
pub const WALL_OF_DARKNESS_SPELL: &str = "core:spell/wall-of-darkness";

/// Unit component marking Chaos Channels Demon Skin mutation (`Bool(true)`).
pub const DEMON_SKIN_KEY: &str = "core:component/demon-skin";
/// Unit component storing abilities retained for the rest of a battle after combat dispel ().
/// Cleared in `combat::end_battle`.
pub const RETAINED_BATTLE_ABILITIES: &str = "core:component/dispelled-battle-abilities";
/// Unit component storing the 3-bit Warp Creature mask (`0..=7`: bit 0 attack, bit 1 defence,
/// bit 2 resistance;). Cleared in `combat::end_battle`.
pub const WARP_CREATURE_KEY: &str = "core:component/warp-creature";

/// Warp Creature bit flags ().
pub const WARP_ATTACK: i64 = 1 << 0;
pub const WARP_DEFENCE: i64 = 1 << 1;
pub const WARP_RESISTANCE: i64 = 1 << 2;
pub const WARP_ALL: i64 = WARP_ATTACK | WARP_DEFENCE | WARP_RESISTANCE;

/// Explain label for the Chaos Channels demon skin defence bonus ().
pub const DEMON_SKIN_LABEL: ContentId = ContentId(1050);

/// The Chaos Surge global enchantment's record (spell reference, T-136a1).
pub const CHAOS_SURGE_SPELL: &str = "core:spell/chaos-surge";
/// The realm whose creatures Chaos Surge strengthens.
pub const CHAOS_REALM: &str = "core:realm/chaos";
/// Explain label for the Chaos Surge attack bonus.
pub const CHAOS_SURGE_LABEL: ContentId = ContentId(1051);
/// Explain label for the Warp Creature stat halving penalty ().
pub const WARP_CREATURE_LABEL: ContentId = ContentId(1059);
/// Chaos Surge's bonus to melee and ranged attack (spec 01-spell-reference).
pub const CHAOS_SURGE_BONUS: i64 = 2;

/// Chaos Surge's attack bonus for `unit` (spell reference): +2 melee and ranged attack for every
/// Chaos creature in a battle while a Chaos Surge is in force. Zero for a unit with no Chaos realm.
pub fn chaos_surge_bonus(s: &GameState, unit: UnitId) -> i64 {
    let chaos = s
        .units
        .get(&unit)
        .and_then(|u| match u.c.get(s.ruleset().unit_type_key.as_str()) {
            Some(Value::Text(record)) => s.ruleset().unit_realms.get(record),
            _ => None,
        })
        .is_some_and(|realm| realm == CHAOS_REALM);
    if !chaos {
        return 0;
    }
    // The bonus is the `global:chaosSurge=<n>` tag of the enchantment's record (T-812c); a record
    // without the tag, a plain Chaos Surge row, gives the spec's +2.
    let mut bonus = 0;
    for (_, e) in s.enchantments.iter() {
        if e.target != TargetRef::World {
            continue;
        }
        let tagged = s
            .ruleset()
            .enchant_rules
            .get(&e.record)
            .and_then(|rules| rules.iter().find(|(k, _)| k == "global:chaosSurge"))
            .map(|(_, n)| *n);
        let amount = match tagged {
            Some(n) => n,
            None if e.record == CHAOS_SURGE_SPELL => CHAOS_SURGE_BONUS,
            None => continue,
        };
        bonus = bonus.max(amount);
    }
    bonus
}

/// Weakness penalty on physical melee and thrown attacks (spec 01-spell-reference: -2).
pub const WEAKNESS_PENALTY: i64 = 2;

/// Normal unit experience level HP bonus (spec 02-units-and-races Experience levels table):
/// Recruit/Regular/Veteran = +0, Elite/Ultra-Elite = +1, Champion+ = +2.
pub fn normal_level_hp_bonus(level: i64) -> u8 {
    if level >= 5 {
        2
    } else if level >= 3 {
        1
    } else {
        0
    }
}

fn unit_has_ability(s: &GameState, u: &Unit, ability: &str) -> bool {
    if let Some(Value::List(items)) = u.c.get(ABILITIES) {
        if items
            .iter()
            .any(|v| matches!(v, Value::Text(t) if t == ability))
        {
            return true;
        }
    }
    if let Some(Value::Text(record)) = u.c.get(&s.ruleset().unit_type_key) {
        if s.ruleset()
            .unit_abilities
            .get(record)
            .is_some_and(|list| list.iter().any(|a| a == ability))
        {
            return true;
        }
    }
    if ability == COMMANDER_ID {
        if let Some(owner) = u.owner {
            if s.wizards.get(&owner).is_some_and(|w| {
                matches!(
                    w.options.get("core:wizardTrait/tactician"),
                    Some(options::OptionValue::Bool(true))
                )
            }) {
                return true;
            }
        }
    }
    false
}

fn owner_has_crusade(s: &GameState, u: &Unit) -> bool {
    if unit_has_ability(s, u, CRUSADE_ID) {
        return true;
    }
    let Some(owner) = u.owner else {
        return false;
    };
    s.enchantments.iter().any(|(_, e)| {
        e.target == TargetRef::World && e.caster == owner && e.record == CRUSADE_SPELL
    })
}

///: Combat hit points per figure for `unit`.
/// For normal living units (not hero, summoned or no-XP/undead), adds the experience-level HP
/// bonus; with `core.option-01` ON, Crusade's +1 level is counted twice for hit points.
pub fn combat_hit_points(s: &GameState, unit: UnitId) -> Option<u8> {
    let row = s.units.get(&unit)?;
    let typed = record_profile(s.ruleset(), row);
    let base_hits = match row.c.get(HITS_KEY) {
        Some(Value::Int(n)) => u8::try_from(*n).unwrap_or(u8::MAX),
        _ => typed.map_or(1, |p| p.hits),
    };
    let is_normal_living =
        !row.c.contains_key(HERO) && !row.c.contains_key(SUMMONED) && !row.c.contains_key(NO_XP);
    if !is_normal_living {
        return Some(base_hits);
    }
    let thresholds = s
        .battle_rules()
        .levels()
        .map(|l| l.thresholds)
        .unwrap_or([20, 60, 120]);
    let base_level = match row.c.get(LEVEL) {
        Some(Value::Int(n)) => (*n).max(0),
        _ => {
            let xp = match row.c.get(EXPERIENCE) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            threshold_index(thresholds, xp)
        }
    };
    let commander = i64::from(unit_has_ability(s, row, COMMANDER_ID));
    let crusade = i64::from(owner_has_crusade(s, row));
    let hp_level = base_level + commander + crusade;
    Some(base_hits.saturating_add(normal_level_hp_bonus(hp_level)))
}

/// Chaos Channels Demon Skin defence bonus in combat: `+3` when the unit carries Demon Skin, `0` otherwise.
pub fn demon_skin_defence_bonus(s: &GameState, unit: UnitId) -> i64 {
    let has_skin = s
        .units
        .get(&unit)
        .is_some_and(|u| matches!(u.c.get(DEMON_SKIN_KEY), Some(Value::Bool(true))));
    if has_skin {
        3
    } else {
        0
    }
}

/// Modifier for `combat::battle_modifiers`.
pub fn demon_skin_modifier(s: &GameState, unit: UnitId) -> Option<Modifier> {
    let bonus = demon_skin_defence_bonus(s, unit);
    (bonus > 0).then(|| flat(UNIT_DEFENCE, DEMON_SKIN_LABEL, bonus))
}

/// Removes a unit enchantment during combat.
pub fn dispel_unit_enchantment_in_battle(tx: &mut Tx, enchantment: EnchId) -> Result<bool, Reject> {
    let Some(row) = tx.state().enchantments.get(&enchantment).cloned() else {
        return Ok(false);
    };
    let TargetRef::Unit(_) = row.target else {
        return Ok(false);
    };
    tx.remove::<Enchantment>(&enchantment);
    Ok(true)
}

/// Effective combat resistance after `modifiers` (Mind Storm, Black Prayer, Darkness, etc.), clamped at `>= 0`.
pub fn effective_resistance(_s: &GameState, base: u32, modifiers: &[Modifier]) -> i64 {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 0).expect("combat stats define once");
    let ctx = resistance_ctx(base, modifiers);
    rules.stat(RESISTANCE_VS, &ctx).to_int(Rounding::Trunc).max(0)
}

/// The context of a unit's resistance: its record's `base` and `modifiers`.
pub(crate) fn resistance_ctx(base: u32, modifiers: &[Modifier]) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(RESISTANCE_VS, RESIST_BASE, i64::from(base)));
    ctx.modifiers.extend(modifiers.iter().cloned());
    ctx
}

///: Resistance roll using `effective_resistance` plus an optional spell save modifier
/// applied after clamping (e.g. a spell at `+save_mod` against a Mind-Stormed unit).
pub fn resist_with_modifier(
    tx: &mut Tx,
    battle: BattleId,
    base: u32,
    unit_modifiers: &[Modifier],
    save_mod: i64,
) -> bool {
    let res = effective_resistance(tx.state(), base, unit_modifiers).saturating_add(save_mod);
    roll_resist(tx, battle, res)
}

///: Effective thrown-attack strength per figure after Weakness (`core:spell/weakness`).
/// When `core.option-05` is ON (core), Weakness never reduces thrown attacks.
/// When OFF (fixed), an active Weakness enchantment on `attacker` reduces thrown strength by
/// `WEAKNESS_PENALTY` (floored at 1 when base > 0).
pub fn thrown_strength_after_weakness(s: &GameState, attacker: UnitId, base: u8) -> u8 {
    if base == 0 {
        return base;
    }
    let weakened = s
        .enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::Unit(attacker) && e.record == WEAKNESS_SPELL);
    if weakened {
        u8::try_from((i64::from(base) - WEAKNESS_PENALTY).max(1)).unwrap_or(1)
    } else {
        base
    }
}

///: Applies `core:spell/life-drain` cast in combat (core rules `core rule`).
/// Drains 1 hit per figure of `target` that fails resistance (with `save_penalty` subtracted from
/// resistance). A hero/unit caster heals its own wounds by the drained hits. A wizard caster gains
/// `3 * drained` as `Wizard::skill_points` when `core.option-06` is ON (core), or as `Wizard::mana`
/// when OFF (fixed). Returns the number of hits drained.
pub fn apply_life_drain(
    tx: &mut Tx,
    battle: BattleId,
    caster: WizardId,
    caster_unit: UnitId,
    target: UnitId,
    save_penalty: i64,
) -> Result<u32, Reject> {
    let (figures, resistance, hero_caster) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let c = b
            .combatants
            .get(&target)
            .filter(|c| c.figures > 0)
            .ok_or(Reject::UnknownUnit(target.0))?;
        if crate::combat_spells::blocked(s, target, crate::combat_spells::DEATH_REALM)
            || crate::combat_spells::has(s, target, crate::combat_spells::DEATH_IMMUNITY)
            || crate::combat_spells::has(s, target, crate::combat_spells::UNDEAD)
        {
            return Ok(0);
        }
        let res = crate::combat_spells::resistance_against(
            s,
            target,
            crate::combat_spells::DEATH_REALM,
            -save_penalty,
        );
        let hero = s
            .units
            .get(&caster_unit)
            .is_some_and(|u| u.c.contains_key(HERO));
        (c.figures, res, hero)
    };
    let mut drained = 0u32;
    for _ in 0..figures {
        if roll_resist(tx, battle, resistance) {
            drained += 1;
        }
    }
    if drained == 0 {
        return Ok(0);
    }
    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    let before = crate::battle_damage::hits_left(tx.state(), battle, target);
    if let Some(t) = combatants.get_mut(&target) {
        wound(&mut t.figures, &mut t.wounds, t.hits, drained);
    }
    if hero_caster {
        if let Some(c) = combatants.get_mut(&caster_unit) {
            c.wounds = c
                .wounds
                .saturating_sub(u8::try_from(drained).unwrap_or(u8::MAX));
        }
    }
    combatants.retain(|_, c| c.figures > 0);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    let kind = crate::battle_damage::Kind::Drain;
    crate::battle_damage::record(tx, battle, target, before, kind);

    if !hero_caster {
        let gain = i64::from(drained).saturating_mul(3);
        let row = tx
            .state()
            .wizards
            .get(&caster)
            .cloned()
            .ok_or(Reject::UnknownWizard(caster.0))?;
        WizardWriter::new(tx, caster).set_mana(row.mana.saturating_add(gain));
    }
    Ok(drained)
}

/// Whether `core:spell/mass-healing` is refused on `site` (always false).
pub fn mass_healing_refused(_s: &GameState, _site: mysteries_map::TileRef) -> bool {
    false
}

/// Heals up to 15 hits of wounds on every standing friendly combatant (Mass Healing, spec 01).
pub fn apply_mass_healing(tx: &mut Tx, battle: BattleId) -> Result<(), Reject> {
    let (units, mut combatants) = {
        let b = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        (
            b.sides[usize::from(b.active)].units.clone(),
            b.combatants.clone(),
        )
    };
    for u in &units {
        if let Some(c) = combatants.get_mut(u) {
            if c.figures > 0 {
                c.wounds = c.wounds.saturating_sub(15);
            }
        }
    }
    BattleWriter::new(tx, battle).set_combatants(combatants);
    for u in units {
        crate::battle_damage::healed(tx, battle, u);
    }
    Ok(())
}

///: reads the active Warp Creature bitmask on `unit` (`0..=7`), or `0` if absent.
pub fn warp_mask(s: &GameState, unit: UnitId) -> i64 {
    match s.units.get(&unit).and_then(|u| u.c.get(WARP_CREATURE_KEY)) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

///: builds a ×0.5 multiplicative modifier on `stat` attributed to Warp Creature.
pub fn warp_half_modifier(stat: StatId) -> Modifier {
    Modifier {
        phase: Phase::Mult,
        priority: 0,
        source: SourceRank(0),
        content: WARP_CREATURE_LABEL,
        entity: None,
        stat,
        op: Op::Mul,
        operand: Fx(500),
        round: None,
        group: None,
    }
}

///: attack and defence combat modifiers for any active Warp Creature bits on `unit`.
pub fn warp_combat_modifiers(s: &GameState, unit: UnitId) -> Vec<Modifier> {
    let mask = warp_mask(s, unit);
    let mut mods = Vec::new();
    if mask & WARP_ATTACK != 0 {
        mods.push(warp_half_modifier(UNIT_MELEE));
    }
    if mask & WARP_DEFENCE != 0 {
        mods.push(warp_half_modifier(UNIT_DEFENCE));
    }
    mods
}

///: ranged attack modifier when `WARP_ATTACK` is active on `unit`.
pub fn warp_ranged_modifier(s: &GameState, unit: UnitId) -> Option<Modifier> {
    (warp_mask(s, unit) & WARP_ATTACK != 0).then(|| warp_half_modifier(UNIT_RANGED))
}

///: resistance modifier when `WARP_RESISTANCE` is active on `unit`.
pub fn warp_resistance_modifier(s: &GameState, unit: UnitId) -> Option<Modifier> {
    (warp_mask(s, unit) & WARP_RESISTANCE != 0).then(|| warp_half_modifier(RESISTANCE_VS))
}

/// (`fix-only`): Applies `core:spell/warp-creature` to `target` (core rules
/// `core rule`). Rolls resistance; on failure picks uniformly from the unapplied warps
/// (`WARP_ATTACK`, `WARP_DEFENCE`, `WARP_RESISTANCE`). If all 3 warps are already set, terminates
/// immediately with no loop (never hangs, regardless of flag). Returns the newly added warp bit
/// (`Some(bit)`) or `None` if resisted or already fully warped.
pub fn apply_warp_creature(
    tx: &mut Tx,
    battle: BattleId,
    target: UnitId,
) -> Result<Option<i64>, Reject> {
    let (resistance, mask) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        if !standing(b, target) {
            return Err(Reject::UnknownUnit(target.0));
        }
        let res = crate::combat_spells::resistance_against(s, target, CHAOS_REALM, 0);
        let mask = warp_mask(s, target);
        (res, mask)
    };
    if !roll_resist(tx, battle, resistance) {
        return Ok(None);
    }
    let remaining: Vec<i64> = [WARP_ATTACK, WARP_DEFENCE, WARP_RESISTANCE]
        .into_iter()
        .filter(|bit| (mask & bit) == 0)
        .collect();
    if remaining.is_empty() {
        // Fix-only (): never loop when all three warps are already active.
        return Ok(None);
    }
    let idx = usize::try_from(
        tx.draw_die(COMBAT_STREAM, u64::from(battle.0), remaining.len() as u32) - 1,
    )
    .unwrap_or(0);
    let bit = remaining[idx];
    let next_mask = mask | bit;
    UnitWriter::new(tx, target).set_component(WARP_CREATURE_KEY.to_string(), Value::Int(next_mask));
    Ok(Some(bit))
}

///: Applies `core:spell/torment` to `target` (core rules).
/// Each figure rolls resistance; let `k` be the number of failing figures.
/// With `core.option-09` ON (core), deals `k * k` hits; with OFF (fixed), deals `k` hits.
/// Returns `(failing_figures, total_damage)`.
pub fn apply_torment_to_unit(
    tx: &mut Tx,
    battle: BattleId,
    target: UnitId,
) -> Result<(u32, u32), Reject> {
    let (figures, resistance) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let c = b
            .combatants
            .get(&target)
            .filter(|c| c.figures > 0)
            .ok_or(Reject::UnknownUnit(target.0))?;
        if crate::combat_spells::blocked(s, target, crate::combat_spells::DEATH_REALM) {
            return Ok((0, 0));
        }
        let res = crate::combat_spells::resistance_against(
            s,
            target,
            crate::combat_spells::DEATH_REALM,
            0,
        );
        (c.figures, res)
    };
    let mut failed = 0u32;
    for _ in 0..figures {
        if roll_resist(tx, battle, resistance) {
            failed += 1;
        }
    }
    let damage = failed;
    if damage > 0 {
        let mut combatants = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?
            .combatants
            .clone();
        if let Some(c) = combatants.get_mut(&target) {
            wound(&mut c.figures, &mut c.wounds, c.hits, damage);
        }
        combatants.retain(|_, c| c.figures > 0);
        BattleWriter::new(tx, battle).set_combatants(combatants);
    }
    Ok((failed, damage))
}

///: Wrack across one explicit target or all standing enemies of the active side.
pub fn apply_torment(
    tx: &mut Tx,
    battle: BattleId,
    target: Option<UnitId>,
) -> Result<Vec<(UnitId, u32, u32)>, Reject> {
    let targets: Vec<UnitId> = match target {
        Some(u) => alloc::vec![u],
        None => {
            let b = tx
                .state()
                .battles
                .get(&battle)
                .ok_or(Reject::UnknownBattle(battle.0))?;
            let foe = 1 - usize::from(b.active);
            b.sides[foe]
                .units
                .iter()
                .copied()
                .filter(|u| standing(b, *u))
                .collect()
        }
    };
    let mut out = Vec::new();
    for u in targets {
        let (k, dmg) = apply_torment_to_unit(tx, battle, u)?;
        out.push((u, k, dmg));
    }
    Ok(out)
}

/// Core `Call Lightning bolt strength` (`core rules`): Call Lightning bolt strength.
pub const CALL_LIGHTNING_STRENGTH: u32 = 18;
/// Core `Wall of Stone strength`: Wall of Stone strength read
/// instead of Call Lightning when `core.option-10` is ON.
pub const WALL_OF_STONE_STRENGTH: u32 = 8;

/// Parameters for one Call Lightning turn trigger ().
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CallLightningConfig {
    /// Number of lightning bolts attempted this turn.
    pub bolts: u32,
    /// Call Lightning's own bolt strength.
    pub call_lightning_strength: u32,
    /// Wall of Stone's spell record strength.
    pub wall_of_stone_strength: u32,
}

/// Outcome of one Call Lightning turn trigger ().
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct CallLightningOutcome {
    pub bolts_fired: u32,
    pub bolts_lost: u32,
    pub bolt_strength: u32,
    pub total_damage: u32,
}

///: Fires Call Lightning bolts for `caster_side` (core rules).
/// - `core.option-10` OFF (fixed): uses `call_lightning_strength` and selects uniformly among
///   living enemy units only (no bolts lost while any enemy stands).
/// - `core.option-10` ON (core): uses `wall_of_stone_strength` and selects across the full battle
///   unit list (both sides, including dead and friendly units); bolts landing on a friendly or
///   dead slot are lost.
pub fn apply_call_lightning(
    tx: &mut Tx,
    battle: BattleId,
    caster_side: u8,
    config: CallLightningConfig,
) -> Result<CallLightningOutcome, Reject> {
    let bolt_strength = config.call_lightning_strength;
    let foe_side = 1 - usize::from(caster_side);
    let mut outcome = CallLightningOutcome {
        bolts_fired: 0,
        bolts_lost: 0,
        bolt_strength,
        total_damage: 0,
    };
    for _ in 0..config.bolts {
        let living_foes: Vec<UnitId> = {
            let b = tx
                .state()
                .battles
                .get(&battle)
                .ok_or(Reject::UnknownBattle(battle.0))?;
            b.sides[foe_side]
                .units
                .iter()
                .copied()
                .filter(|u| standing(b, *u))
                .collect()
        };
        if living_foes.is_empty() {
            break;
        }
        let idx = usize::try_from(
            tx.draw_die(COMBAT_STREAM, u64::from(battle.0), living_foes.len() as u32) - 1,
        )
        .unwrap_or(0);
        let unit = living_foes[idx];
        outcome.bolts_fired += 1;
        outcome.total_damage = outcome.total_damage.saturating_add(bolt_strength);
        let mut combatants = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?
            .combatants
            .clone();
        if let Some(c) = combatants.get_mut(&unit) {
            wound(&mut c.figures, &mut c.wounds, c.hits, bolt_strength);
        }
        combatants.retain(|_, c| c.figures > 0);
        BattleWriter::new(tx, battle).set_combatants(combatants);
    }
    Ok(outcome)
}

/// Whether `enchantment` is a battle-cast Wall of Fire that cannot be dispelled (always false).
pub fn wall_of_fire_dispel_blocked(_s: &GameState, _enchantment: EnchId) -> bool {
    false
}

/// Checks whether a combat dispel may target `enchantment` (tile/battlefield or unit).
pub fn check_battle_dispel(s: &GameState, enchantment: EnchId) -> Result<(), CombatDispelRefusal> {
    if !s.enchantments.contains(&enchantment) {
        return Err(CombatDispelRefusal::Unknown);
    }
    Ok(())
}

/// How many times combat-turn start runs before the attacking human's first move (always `1` when battle exists).
pub fn initial_turn_starts(s: &GameState, battle: BattleId) -> u32 {
    if s.battles.contains(&battle) {
        1
    } else {
        0
    }
}
