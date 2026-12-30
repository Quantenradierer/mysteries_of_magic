//! Melee rolls (T-037; CMB-07, CMB-22; design, design) and battle end (T-038; CMB-05, CMB-18,
//! CMB-19, CMB-26; design, design).
//!
//! The hit and block chances are stats (`mysteries-rules`): the base comes from the ruleset (the
//! `combatBaseChance` value of content) and the floor clamps the result. The strike rule reads the
//! battle, rolls every die on the battle's combat stream and writes the wounds back through `Tx`.
//! The end rule writes the survivors' figures and wounds back to their units, removes the dead,
//! grants experience and reports the results.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_combat::{arrange, figure_strike, wound, Act, Cell, Deployee, Field};
use mysteries_core::battle::{
    overland_field, ranged_strength, record_profile, standing, CityBattle, CombatLevels,
    LevelBonus, COMBAT_STREAM, FIGURES_KEY, WOUNDS_KEY,
};
use mysteries_core::cities::buildings_of;
use mysteries_core::conquest;
use mysteries_core::options;
use mysteries_core::ruleset::WeaponRules;
use mysteries_core::state::{BattleKind, BattleWriter, GameState, TargetRef, UnitWriter, OWNER};
use mysteries_core::{Command, EventKind, Reject, Tx, Visibility};
use mysteries_map::TileRef;
use mysteries_rules::{
    ContentId, CtxShape, EffectIndex, Holder, I18nKey, Modifier, Rules, RulesError, StatCtx,
    StatDef, StatId, TagId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{BattleId, EnchId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::abilities;
use crate::battle_damage;
use crate::city::flat;
use crate::combat_spell::CombatEffect;
use crate::combat_spells::{self, Cast};
use crate::dispel::{self, DispelConstants};
use crate::encounter_sites;
use crate::experience::combat_level;
use crate::overland::CastCosts;
use crate::setup::{FORTRESS, UNIT_TYPE};
use crate::weapons::{bonus_of, grade_of};

/// Experience a unit carries, an integer (CMB-26; design). Core-namespaced.
pub const EXPERIENCE: &str = "core:component/experience";
/// Present on a summoned unit, which gains no experience (CMB-26; design).
pub const SUMMONED: &str = "core:component/summoned";
/// Present on a hero, which battle experience caps at `xpHeroCap` (UNT-04; design). T-076 owns
/// heroes; until it sets this marker only tests carry it.
pub const HERO: &str = mysteries_core::battle::HERO_MARK;

/// To-hit chance of an attack point, in percent (CMB-22).
pub const TO_HIT: StatId = StatId(210);
/// To-block chance of a defence point, in percent (CMB-22).
pub const TO_BLOCK: StatId = StatId(211);
/// The stat base from the ruleset's `combatBaseChance`.
pub const CHANCE_BASE: ContentId = ContentId(10);
/// Melee attack points per figure of a unit, after its weapon grade (T-073a, design).
pub const UNIT_MELEE: StatId = StatId(212);
/// Defence points per figure of a unit, after its weapon grade (T-073a, design).
pub const UNIT_DEFENCE: StatId = StatId(213);
/// Ranged strength points per figure of a unit, after its weapon grade (T-089b, design).
pub const UNIT_RANGED: StatId = StatId(214);
/// The ranged to-hit bonus of a unit's grade, in percent (T-089b, design). It is added to the
/// shot's to-hit as a `TO_HIT` term; melee uses the grade's to-hit on `TO_HIT` directly.
pub const RANGED_TO_HIT: StatId = StatId(215);
/// The unit record's own value, the base of the unit stats.
pub const UNIT_BASE: ContentId = ContentId(18);

/// The target's resistance against an effect (CMB-25, T-090a). Its base is the record's
/// resistance (passed in by the caller), and the modifiers come from the effect's sources.
pub const RESISTANCE_VS: StatId = StatId(243);
/// The label of the resistance base in the explain traces (CMB-25).
pub const RESIST_BASE: ContentId = ContentId(23);
/// The label of a content resistance bonus in the explain traces (CMB-25, T-090c).
pub const RESIST_BONUS: ContentId = ContentId(24);
/// The resistance penalty a gaze gives its target: −n for the attacker's value n (CMB-10, T-203).
pub const GAZE_PENALTY: ContentId = ContentId(27);

/// The stat of the ranged distance penalty in percent points off to-hit (CMB-23, T-089).
pub const RANGE_PENALTY: StatId = StatId(222);
/// The label of the distance step of the ranged penalty.
pub const RANGE_BASE: ContentId = ContentId(21);
/// The label of the Long Range cap on the ranged penalty.
pub const LONG_RANGE_CAP: ContentId = ContentId(22);
/// The label of a unit record's to-hit bonus (T-089d, UNT-01): percent per attack point.
pub const UNIT_TO_HIT: ContentId = ContentId(25);
/// The label of a unit record's to-block bonus (T-089d, UNT-01): percent per defence point.
pub const UNIT_TO_BLOCK: ContentId = ContentId(26);
/// The component marking a magic ranged unit: no distance penalty (CMB-09, T-089).
pub const MAGIC_RANGED: &str = "combat.rangedMagic";

/// The labels of the wall bonus and of the city-battle bonus in the explain traces (CMB-12).
pub const BATTLE_WALL: ContentId = ContentId(19);
pub const BATTLE_CITY: ContentId = ContentId(20);

/// The labels of the experience levels 1 to 5 (Regular to Champion) in the explain traces (UNT-04,
/// design). Level 0 (Recruit) gives no bonus and no label.
const LEVEL_LABELS: [(ContentId, &str); 5] = [
    (ContentId(1040), "core:experience.regular"),
    (ContentId(1041), "core:experience.veteran"),
    (ContentId(1042), "core:experience.elite"),
    (ContentId(1043), "core:experience.ultra-elite"),
    (ContentId(1044), "core:experience.champion"),
];

/// The label of a weapon grade's bonus in the explain traces: Magic, Mithril, Adamantium.
const GRADE_LABELS: [(ContentId, &str); 3] = [
    (ContentId(15), "core:weapon-grade.magic"),
    (ContentId(16), "core:weapon-grade.mithril"),
    (ContentId(17), "core:weapon-grade.adamantium"),
];

/// The labels of the other sources of a unit's numbers, for the explain traces the unit window
/// shows (UX-05).
const SOURCE_LABELS: [(ContentId, &str); 17] = [
    (BATTLE_CITY, "core:combat.city-defence"),
    (BATTLE_WALL, "core:combat.city-walls"),
    (SHATTER_LABEL, "core:combat.shatter"),
    (LARGE_SHIELD_LABEL, "core:combat.large-shield"),
    (LUCKY_LABEL, "core:combat.lucky"),
    (HOLY_BONUS_LABEL, "core:combat.holy-bonus"),
    (LEADERSHIP_LABEL, "core:combat.leadership"),
    (RESIST_ALL_LABEL, "core:combat.resistance-to-all"),
    (AGILITY_LABEL, "core:combat.agility"),
    (SWORDMASTER_LABEL, "core:combat.swordmaster"),
    (MIGHT_LABEL, "core:combat.might"),
    (SPELLCRAFT_LABEL, "core:combat.spellcraft"),
    (DEVOUT_LABEL, "core:combat.devout"),
    (
        crate::combat_effects::CHAOS_SURGE_LABEL,
        "core:combat.chaos-surge",
    ),
    (
        crate::battle_enchant::LIGHT_LABEL,
        "core:combat.battle-light",
    ),
    (
        crate::battle_enchant::HOLY_ARMS_LABEL,
        "core:combat.holy-arms",
    ),
    (
        crate::battle_enchant::WARP_REALITY_LABEL,
        "core:combat.warp-reality",
    ),
];

/// Defines the hit, block and unit stats. The floor is the ruleset's `combatMinChance`; the cap is
/// 100 for the chances. The unit stats are unclamped points.
pub fn define_combat_stats(rules: &mut Rules, floor: u8) -> Result<(), RulesError> {
    let clamp = Some((Fx::from_int(i64::from(floor)), Fx::from_int(100)));
    for id in [TO_HIT, TO_BLOCK] {
        rules.define_stat(StatDef {
            id,
            ctx: CtxShape::Global,
            base: |_, _| Fx::ZERO,
            round: Rounding::Trunc,
            clamp,
        })?;
    }
    rules.define_stat(StatDef {
        id: RANGE_PENALTY,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    })?;
    rules.define_stat(StatDef {
        id: RESISTANCE_VS,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    })?;
    rules.define_label(
        RESIST_BASE,
        I18nKey("core:combat.resistance-base".to_string()),
    )?;
    rules.define_label(
        RESIST_BONUS,
        I18nKey("core:combat.resistance-bonus".to_string()),
    )?;
    rules.define_label(RANGE_BASE, I18nKey("core:combat.range-base".to_string()))?;
    rules.define_label(
        UNIT_TO_HIT,
        I18nKey("core:combat.unit-to-hit".to_string()),
    )?;
    rules.define_label(
        UNIT_TO_BLOCK,
        I18nKey("core:combat.unit-to-block".to_string()),
    )?;
    rules.define_label(
        LONG_RANGE_CAP,
        I18nKey("core:combat.long-range".to_string()),
    )?;
    for id in [UNIT_MELEE, UNIT_DEFENCE, UNIT_RANGED, RANGED_TO_HIT] {
        rules.define_stat(StatDef {
            id,
            ctx: CtxShape::Global,
            base: |_, _| Fx::ZERO,
            round: Rounding::Trunc,
            clamp: None,
        })?;
    }
    rules.define_label(
        CHANCE_BASE,
        I18nKey("core:combat.base-chance".to_string()),
    )?;
    rules.define_label(UNIT_BASE, I18nKey("core:combat.unit-base".to_string()))?;
    rules.define_label(
        ITEM_POWER_LABEL,
        I18nKey("core:combat.item-power".to_string()),
    )?;
    rules.define_label(
        crate::combat_effects::DEMON_SKIN_LABEL,
        I18nKey("core:combat.demon-skin".to_string()),
    )?;
    rules.define_label(
        crate::combat_effects::WARP_CREATURE_LABEL,
        I18nKey("core:combat.warp-creature".to_string()),
    )?;
    rules.define_label(
        crate::city_enchant::ENCHANTMENT,
        I18nKey("core:combat.enchantment".to_string()),
    )?;
    for (content, key) in GRADE_LABELS
        .into_iter()
        .chain(LEVEL_LABELS)
        .chain(SOURCE_LABELS)
    {
        rules.define_label(content, I18nKey(key.to_string()))?;
    }
    Ok(())
}

/// The label of a grade's bonus, given the grade is 1 to 3.
fn grade_label(grade: u8) -> ContentId {
    GRADE_LABELS[usize::from(grade - 1)].0
}

/// Result of a battle hit-chance preview: Chebyshev distance, clamped hit percentage, and the
/// full `mysteries-rules` explain trace (CMB-09, CMB-23).
#[derive(Clone, Debug)]
pub struct HitPreview {
    pub distance: u8,
    pub hit_chance: i64,
    pub explanation: mysteries_rules::Explanation,
}

/// Builds the `TO_HIT` modifier list for a ranged attack, shared by `ranged_attack` and
/// `ranged_hit_preview`.
#[allow(clippy::too_many_arguments)]
fn ranged_to_hit_modifiers(
    s: &GameState,
    rules: &Rules,
    index: &EffectIndex,
    battle: BattleId,
    attacker: UnitId,
    a_to_hit: u8,
    distance: u8,
    strength: u8,
    magic: bool,
    long: bool,
) -> Vec<Modifier> {
    let weapons = s.ruleset().weapon.as_ref();
    let grade = grade_of(s, attacker);
    // The shooter's battle modifiers (enchantments, items, T-816) add to its to-hit. The shooter
    // is the attacker: no flyer wall bonus to read here.
    let mut extra = battle_modifiers(s, battle, attacker, index, false);
    if !magic {
        let penalty = range_penalty(rules, distance, long);
        if penalty > 0 {
            let raw_pct = 10 * i64::from(distance / 3);
            extra.push(flat(TO_HIT, RANGE_BASE, -raw_pct));
            if long && raw_pct > 10 {
                extra.push(flat(TO_HIT, LONG_RANGE_CAP, raw_pct - 10));
            }
        }
    }
    // The grade's ranged to-hit bonus (T-089b): a TO_HIT term labelled with the grade.
    let hit_bonus = rules
        .stat(
            RANGED_TO_HIT,
            &ranged_to_hit_ctx(strength, weapons, grade, magic),
        )
        .to_int(Rounding::Trunc);
    if hit_bonus != 0 && (1..=3).contains(&grade) {
        extra.push(flat(TO_HIT, grade_label(grade), hit_bonus));
    }
    // The shooter's record to-hit bonus (T-089d): core points scale by 10 (-p2).
    if a_to_hit > 0 {
        extra.push(flat(TO_HIT, UNIT_TO_HIT, i64::from(a_to_hit) * 10));
    }
    // The shooter's experience level adds to its to-hit (UNT-04, T-816).
    if strength > 0 {
        if let Some((label, lv)) = level_of(s, attacker) {
            if lv.to_hit != 0 {
                extra.push(flat(TO_HIT, label, lv.to_hit));
            }
        }
    }
    extra
}

/// Ranged hit-chance preview with full `mysteries-rules` explain breakdown (T-113, CMB-09, CMB-23).
pub fn ranged_hit_preview(
    s: &GameState,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Option<HitPreview> {
    let b = s.battles.get(&battle)?;
    let a = b.combatants.get(&attacker)?;
    let d = b.combatants.get(&target)?;
    let row = s.units.get(&attacker)?;
    let typed = record_profile(s.ruleset(), row);
    let raw_strength = ranged_strength(row, typed);
    let magic = matches!(row.c.get(MAGIC_RANGED), Some(Value::Bool(true)))
        || typed.is_some_and(|p| p.ranged_magic);
    let index = abilities::battle_index(s, battle);
    let long = index
        .has_tag(abilities::LONG_RANGE, holder_of(s, attacker), &[])
        .unwrap_or(false);
    let base = s.ruleset().combat_base_chance;
    let floor = s.ruleset().combat_min_chance;
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).ok()?;
    let distance = mysteries_combat::distance(a.at, d.at);
    let extra = ranged_to_hit_modifiers(
        s,
        &rules,
        &index,
        battle,
        attacker,
        a.to_hit,
        distance,
        raw_strength,
        magic,
        long,
    );
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(TO_HIT, CHANCE_BASE, i64::from(base)));
    ctx.modifiers.extend(extra);
    Some(HitPreview {
        distance,
        hit_chance: rules.stat(TO_HIT, &ctx).to_int(Rounding::Trunc),
        explanation: rules.explain(TO_HIT, &ctx),
    })
}

/// Melee hit-chance preview with full `mysteries-rules` explain breakdown (T-890, LP-29).
pub fn melee_hit_preview(
    s: &GameState,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Option<HitPreview> {
    let b = s.battles.get(&battle)?;
    let a = b.combatants.get(&attacker)?;
    let d = b.combatants.get(&target)?;
    let base = s.ruleset().combat_base_chance;
    let floor = s.ruleset().combat_min_chance;
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).ok()?;
    let distance = mysteries_combat::distance(a.at, d.at);
    let grade = grade_of(s, attacker);
    let index = abilities::battle_index(s, battle);
    let flyer_attacker = fights_in_air(s, &index, attacker);
    let battle_mods = battle_modifiers(s, battle, attacker, &index, flyer_attacker);
    let (_, _, hit) = strike_contexts(
        (a.melee, a.defence),
        s.ruleset().weapon.as_ref(),
        grade,
        battle_mods,
        level_of(s, attacker),
    );
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(TO_HIT, CHANCE_BASE, i64::from(base)));
    ctx.modifiers.extend(hit);
    if a.melee > 0 && a.to_hit > 0 {
        ctx.modifiers
            .push(flat(TO_HIT, UNIT_TO_HIT, i64::from(a.to_hit) * 10));
    }
    Some(HitPreview {
        distance,
        hit_chance: rules.stat(TO_HIT, &ctx).to_int(Rounding::Trunc),
        explanation: rules.explain(TO_HIT, &ctx),
    })
}

/// A chance in whole percent: the stat evaluated with the base from the ruleset and `extra`.
fn chance(rules: &Rules, stat: StatId, base: u8, extra: &[Modifier]) -> u32 {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(stat, CHANCE_BASE, i64::from(base)));
    ctx.modifiers.extend(extra.iter().cloned());
    u32::try_from(rules.stat(stat, &ctx).to_int(Rounding::Trunc)).unwrap_or(0)
}

/// The holder a unit's grants sit on in a battle's index, from state alone.
fn holder_of(s: &GameState, unit: UnitId) -> Holder {
    let owner = s
        .units
        .get(&unit)
        .and_then(|u| u.owner)
        .unwrap_or(WizardId(0));
    Holder::Unit { id: unit, owner }
}

/// The holder a unit's grants sit on in a battle's index: the unit and its owner, as
/// `abilities::battle_index` puts them. A unit with no owner uses wizard 0.
fn holder(tx: &Tx, unit: UnitId) -> Holder {
    holder_of(tx.state(), unit)
}

/// The strike numbers of one side of a strike: its melee and defence per figure, and
/// its chances in percent. A weapon grade adds its bonus here, once; the battle's record values
/// are not changed.
#[derive(Clone, Copy, Debug)]
struct Side {
    melee: u8,
    defence: u8,
    to_hit: u32,
    to_block: u32,
}

/// One side's strike numbers from its record values and weapon grade (design (c) and (d)).
/// The attack and to-hit bonuses need melee above 0; the defence bonus is for every graded unit.
fn side(
    rules: &Rules,
    base: u8,
    weapons: Option<&WeaponRules>,
    grade: u8,
    points: (u8, u8, u8, u8),
    battle: Vec<Modifier>,
    level: Option<(ContentId, LevelBonus)>,
) -> Side {
    // `points` is (melee, defence, unit to-hit, unit to-block) from the combatant (T-089d).
    let (melee, defence, unit_hit, unit_block) = points;
    let (attack, guard, mut hit) =
        strike_contexts((melee, defence), weapons, grade, battle.clone(), level);
    // The record's to-hit bonus needs melee points, its to-block bonus needs defence points. The
    // record's to-hit is in core points (+1 = +10% to-hit), so it scales by 10 (-p2).
    if melee > 0 && unit_hit > 0 {
        hit.push(flat(TO_HIT, UNIT_TO_HIT, i64::from(unit_hit) * 10));
    }
    // The battle's modifiers (enchantments, the wall) reach every stat they name (T-654).
    let mut block = battle;
    if defence > 0 && unit_block > 0 {
        block.push(flat(TO_BLOCK, UNIT_TO_BLOCK, i64::from(unit_block)));
    }
    let read = |ctx: &StatCtx, stat: StatId| {
        u8::try_from(rules.stat(stat, ctx).to_int(Rounding::Trunc)).unwrap_or(0)
    };
    Side {
        melee: read(&attack, UNIT_MELEE),
        defence: read(&guard, UNIT_DEFENCE),
        to_hit: chance(rules, TO_HIT, base, &hit),
        to_block: chance(rules, TO_BLOCK, base, &block),
    }
}

/// The contexts of one side's strike numbers (design, UNT-04): the melee context, the defence
/// context and the to-hit modifiers. The grade's bonuses and the battle's defence modifiers are as
/// `melee_attack_ctx`, `defence_ctx` and the battle give them; the experience level's bonus
/// (`level`, the label naming the level and its bonus) is added here. Public for the explain
/// traces.
pub fn strike_contexts(
    points: (u8, u8),
    weapons: Option<&WeaponRules>,
    grade: u8,
    battle: Vec<Modifier>,
    level: Option<(ContentId, LevelBonus)>,
) -> (StatCtx, StatCtx, Vec<Modifier>) {
    let (melee, defence) = points;
    let bonus = bonus_of(weapons, grade);
    let mut hit = if grade > 0 && melee > 0 && bonus.to_hit != 0 {
        alloc::vec![flat(TO_HIT, grade_label(grade), bonus.to_hit)]
    } else {
        Vec::new()
    };
    let mut attack = melee_attack_ctx(melee, weapons, grade);
    attack.modifiers.extend(battle.iter().cloned());
    hit.extend(battle.iter().cloned());
    let mut guard = battle_defence_ctx(defence, weapons, grade, battle);
    // The level bonus (UNT-04): melee and to-hit need melee points, as the grade's do; defence is
    // for every unit. A zero bonus adds no line.
    if let Some((label, lv)) = level {
        if melee > 0 && lv.melee != 0 {
            attack.modifiers.push(flat(UNIT_MELEE, label, lv.melee));
        }
        if melee > 0 && lv.to_hit != 0 {
            hit.push(flat(TO_HIT, label, lv.to_hit));
        }
        if lv.defence != 0 {
            guard.modifiers.push(flat(UNIT_DEFENCE, label, lv.defence));
        }
    }
    (attack, guard, hit)
}

/// The label of an experience level index, 1 (Regular) to 5 (Champion); `None` for Recruit (0) or
/// an index past the table (T-107a: the unit window names the level).
pub fn level_label(index: usize) -> Option<&'static str> {
    LEVEL_LABELS
        .get(index.checked_sub(1)?)
        .map(|(_, text)| *text)
}

/// The experience level bonus of a unit in a battle (UNT-04, design): the label naming its level
/// and the bonus of that level. `None` when no level table is installed or the unit is Recruit.
pub fn level_of(s: &GameState, unit: UnitId) -> Option<(ContentId, LevelBonus)> {
    let levels = s.battle_rules().levels()?;
    let index = combat_level(levels, s, unit);
    if index == 0 {
        return None;
    }
    let (label, _) = LEVEL_LABELS[index.min(LEVEL_LABELS.len()) - 1];
    let is_hero = s.units.get(&unit).is_some_and(|u| u.c.contains_key(HERO));
    Some((label, levels.bonus_for(is_hero, index)))
}

/// Installs the experience level table on a game's state (UNT-04). Without it units have no level
/// bonus in battle.
pub fn install_combat_levels(state: &mut GameState, levels: CombatLevels) {
    state.battle_rules_mut().set_levels(Some(levels));
}

/// The level table from `ruleConstants` (UNT-04, design): the thresholds `xpRegular`,
/// `xpVeteran` and `xpElite` are required; the bonus of level N (1 to 5) is `levelNMelee`, `levelNResistance` (T-816),
/// `levelNToHit` (a chance in percent), `levelNDefence` and `levelNHits` (T-818), each 0 when absent.
/// The hero thresholds `xpHero1`..`xpHero8` (HER-05) are read the same way; an absent key ends the
/// hero table (`i64::MAX` sentinel).
pub fn combat_levels_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<CombatLevels, MissingBattleConstant> {
    let get = |key: &'static str| values.get(key).copied().ok_or(MissingBattleConstant(key));
    let thresholds = [get("xpRegular")?, get("xpVeteran")?, get("xpElite")?];
    let mut hero_thresholds = [i64::MAX; 8];
    for (slot, xp) in hero_thresholds
        .iter_mut()
        .zip((1..=8).map_while(|n| values.get(&alloc::format!("xpHero{n}")).copied()))
    {
        *slot = xp;
    }
    let mut bonus = alloc::vec![LevelBonus::default()];
    for n in 1..=LEVEL_LABELS.len() {
        let read = |stat: &str| {
            values
                .get(&alloc::format!("level{n}{stat}"))
                .copied()
                .unwrap_or(0)
        };
        bonus.push(LevelBonus {
            melee: read("Melee"),
            to_hit: read("ToHit"),
            defence: read("Defence"),
            resistance: read("Resistance"),
            hits: read("Hits"),
        });
    }
    Ok(CombatLevels {
        thresholds,
        hero_thresholds,
        bonus,
        hero_bonus: Vec::new(),
    })
}

/// The context of a unit's melee attack points per figure: its record melee, plus the grade's
/// attack bonus when it has melee (design (c), (d)). Public so the explain traces can be checked.
pub fn melee_attack_ctx(melee: u8, weapons: Option<&WeaponRules>, grade: u8) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(UNIT_MELEE, UNIT_BASE, i64::from(melee)));
    let bonus = bonus_of(weapons, grade);
    if grade > 0 && melee > 0 && bonus.attack != 0 {
        ctx.modifiers
            .push(flat(UNIT_MELEE, grade_label(grade), bonus.attack));
    }
    ctx
}

/// The context of a unit's defence points per figure: its record defence, plus the grade's
/// defence bonus for every graded unit (design (c), (d)). Public for the explain traces.
pub fn defence_ctx(defence: u8, weapons: Option<&WeaponRules>, grade: u8) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(UNIT_DEFENCE, UNIT_BASE, i64::from(defence)));
    let bonus = bonus_of(weapons, grade);
    if grade > 0 && bonus.defence != 0 {
        ctx.modifiers
            .push(flat(UNIT_DEFENCE, grade_label(grade), bonus.defence));
    }
    ctx
}

/// Whether a grade's ranged bonuses apply to a shot (T-089b, design (c), design): a missile or
/// boulder shot with ranged strength above 0. A magic shot gets none (standard `core rule` ranged
/// types). Thrown attacks wait for a thrown ability tag (remainder of T-089b).
fn grade_applies_to_shot(strength: u8, magic: bool) -> bool {
    strength > 0 && !magic
}

/// The context of a unit's ranged strength points per figure: its strength, plus the grade's
/// attack bonus when the shot takes grade bonuses (`grade_applies_to_shot`). Public for the
/// explain traces.
pub fn ranged_attack_ctx(
    strength: u8,
    weapons: Option<&WeaponRules>,
    grade: u8,
    magic: bool,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(UNIT_RANGED, UNIT_BASE, i64::from(strength)));
    let bonus = bonus_of(weapons, grade);
    if grade > 0 && grade_applies_to_shot(strength, magic) && bonus.attack != 0 {
        ctx.modifiers
            .push(flat(UNIT_RANGED, grade_label(grade), bonus.attack));
    }
    ctx
}

/// The context of a shot's strength per figure (T-089b, T-816, T-817b): the record's `strength`,
/// the weapon grade, the `UNIT_RANGED` lines of `modifiers`, the experience level, the light of
/// `battle`, Arcane Power (magic shots), Chaos Surge, the held items and Warp Creature. The shot
/// rule and the unit card read the same context, so the card shows what the battle uses.
pub(crate) fn shot_strength_ctx(
    s: &GameState,
    battle: Option<BattleId>,
    unit: UnitId,
    strength: u8,
    magic: bool,
    modifiers: &[Modifier],
) -> StatCtx {
    let weapons = s.ruleset().weapon.as_ref();
    let mut ranged = ranged_attack_ctx(strength, weapons, grade_of(s, unit), magic);
    if strength == 0 {
        return ranged;
    }
    let out = &mut ranged.modifiers;
    // The battle's UNIT_RANGED modifiers (Holy Bonus's ranged attack, enchantments) reach the
    // ranged attack strength too, not just the to-hit list (-p2).
    out.extend(modifiers.iter().filter(|m| m.stat == UNIT_RANGED).copied());
    if let Some((label, lv)) = level_of(s, unit) {
        if lv.melee != 0 {
            out.push(flat(UNIT_RANGED, label, lv.melee));
        }
    }
    // The battle's light adds to the ranged attack of a Life or Death creature (T-812c).
    let light = battle.map_or(0, |b| crate::battle_enchant::light_bonus(s, b, unit));
    if light != 0 {
        out.push(flat(UNIT_RANGED, crate::battle_enchant::LIGHT_LABEL, light));
    }
    // Arcane Power adds +1 per hero level (1.5x Super) to a magic ranged attack (HER-04).
    if magic {
        let arcane = abilities::hero_amount(
            s,
            unit,
            abilities::SPELLCRAFT_ID,
            abilities::SPELLCRAFT_SUPER_ID,
            1,
            1,
        );
        if arcane > 0 {
            out.push(flat(UNIT_RANGED, SPELLCRAFT_LABEL, arcane));
        }
    }
    // Chaos Surge adds to the ranged attack of a unit that has one (T-136a1).
    let surge = crate::combat_effects::chaos_surge_bonus(s, unit);
    if surge > 0 {
        out.push(flat(
            UNIT_RANGED,
            crate::combat_effects::CHAOS_SURGE_LABEL,
            surge,
        ));
    }
    // Equipped item powers add to the ranged strength of a shooter (T-809c); their to-hit is in
    // the battle modifiers.
    out.extend(item_modifiers(s, unit, UNIT_RANGED));
    out.extend(crate::combat_effects::warp_ranged_modifier(s, unit));
    ranged
}

/// Whether a unit's shots are magic: its own mark or its record's (T-089).
pub fn shoots_magic(s: &GameState, unit: &mysteries_core::state::Unit) -> bool {
    matches!(unit.c.get(MAGIC_RANGED), Some(Value::Bool(true)))
        || record_profile(s.ruleset(), unit).is_some_and(|p| p.ranged_magic)
}

/// The context of a shot's grade to-hit bonus in percent (design (c)): the grade's `to_hit` on
/// `RANGED_TO_HIT` when the shot takes grade bonuses, otherwise nothing. Public for the explain
/// traces.
pub fn ranged_to_hit_ctx(
    strength: u8,
    weapons: Option<&WeaponRules>,
    grade: u8,
    magic: bool,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    let bonus = bonus_of(weapons, grade);
    if grade > 0 && grade_applies_to_shot(strength, magic) && bonus.to_hit != 0 {
        ctx.modifiers
            .push(flat(RANGED_TO_HIT, grade_label(grade), bonus.to_hit));
    }
    ctx
}

/// The defence context of a unit in a battle: `defence_ctx` with the battle's modifiers added.
fn battle_defence_ctx(
    defence: u8,
    weapons: Option<&WeaponRules>,
    grade: u8,
    battle: Vec<Modifier>,
) -> StatCtx {
    let mut ctx = defence_ctx(defence, weapons, grade);
    ctx.modifiers.extend(battle);
    ctx
}

/// Every modifier a combatant's battle gives it (T-654): the battle's defence modifiers (CMB-12),
/// and the Modifier effects of the enchantments on it that `index` holds for its melee, defence,
/// to-hit and to-block. Each stat reads only its own modifiers, so the lists can be shared.
pub(crate) fn battle_modifiers(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    index: &EffectIndex,
    flyer_attacker: bool,
) -> Vec<Modifier> {
    let mut out = battle_defence(s, battle, unit, flyer_attacker);
    if let Some(skin) = crate::combat_effects::demon_skin_modifier(s, unit) {
        out.push(skin);
    }
    let surge = crate::combat_effects::chaos_surge_bonus(s, unit);
    if surge > 0 {
        out.push(flat(
            UNIT_MELEE,
            crate::combat_effects::CHAOS_SURGE_LABEL,
            surge,
        ));
    }
    let subject = {
        let owner = s
            .units
            .get(&unit)
            .and_then(|u| u.owner)
            .unwrap_or(WizardId(0));
        Holder::Unit { id: unit, owner }
    };
    // City and global enchantments of the battle: light and Holy Arms (T-812c).
    out.extend(crate::battle_enchant::modifiers(s, battle, unit));
    for stat in [UNIT_MELEE, UNIT_DEFENCE, TO_HIT, TO_BLOCK] {
        if let Ok(mods) = index.modifiers(stat, subject, &[]) {
            out.extend(mods);
        }
    }
    for stat in [UNIT_MELEE, UNIT_DEFENCE, UNIT_RANGED, TO_HIT, RESISTANCE_VS] {
        out.extend(item_modifiers(s, unit, stat));
    }
    // Warp Creature halves melee attack / defence through its bitmask ().
    out.extend(crate::combat_effects::warp_combat_modifiers(s, unit));
    // The combat abilities of T-817b: Lucky, Holy Bonus and Leadership.
    out.extend(ability_combat_modifiers(s, battle, unit, index));
    // Shatter holds a unit's melee attack to 1 (T-814b).
    if combat_spells::shattered(s, unit) {
        out.push(Modifier {
            phase: mysteries_rules::Phase::Cap,
            priority: 0,
            source: mysteries_rules::SourceRank(0),
            content: SHATTER_LABEL,
            entity: None,
            stat: UNIT_MELEE,
            op: mysteries_rules::Op::Cap,
            operand: Fx::from_int(1),
            round: None,
            group: None,
        });
    }
    out.extend(berserk_modifiers(s, unit));
    out
}

/// The Berserk combat unit enchantment record ID.
pub const BERSERK_SPELL: &str = "core:spell/berserk";

/// Berserk (`core:spell/berserk`) doubles melee attack and drops defence to 0.
fn berserk_modifiers(s: &GameState, unit: UnitId) -> Vec<Modifier> {
    let active = s
        .enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == BERSERK_SPELL);
    if !active {
        return Vec::new();
    }
    alloc::vec![
        Modifier {
            phase: mysteries_rules::Phase::Mult,
            priority: 0,
            source: mysteries_rules::SourceRank(0),
            content: crate::city_enchant::ENCHANTMENT,
            entity: None,
            stat: UNIT_MELEE,
            op: mysteries_rules::Op::Mul,
            operand: Fx::from_int(2),
            round: None,
            group: None,
        },
        Modifier {
            phase: mysteries_rules::Phase::Set,
            priority: 0,
            source: mysteries_rules::SourceRank(0),
            content: crate::city_enchant::ENCHANTMENT,
            entity: None,
            stat: UNIT_DEFENCE,
            op: mysteries_rules::Op::Set,
            operand: Fx::ZERO,
            round: None,
            group: None,
        },
    ]
}

/// The explain label of Shatter's cap on melee attack (T-814b).
pub const SHATTER_LABEL: ContentId = ContentId(1053);

/// The explain label of Large Shield's defence bonus (T-817b).
pub const LARGE_SHIELD_LABEL: ContentId = ContentId(1054);
/// The explain label of Lucky's to-hit and to-block bonus (T-817b).
pub const LUCKY_LABEL: ContentId = ContentId(1055);
/// The explain label of Holy Bonus's attack and defence bonus (T-817b).
pub const HOLY_BONUS_LABEL: ContentId = ContentId(1056);
/// The explain label of Leadership's stack-wide attack bonus (T-817b).
pub const LEADERSHIP_LABEL: ContentId = ContentId(1057);
/// The explain label of Resistance to All's resistance bonus (T-817b).
pub const RESIST_ALL_LABEL: ContentId = ContentId(1058);
/// The explain labels of the hero abilities' level-scaled bonuses (T-818a, HER-04).
pub const AGILITY_LABEL: ContentId = ContentId(1150);
/// Blademaster's to-hit bonus.
pub const SWORDMASTER_LABEL: ContentId = ContentId(1151);
/// Might's melee bonus.
pub const MIGHT_LABEL: ContentId = ContentId(1152);
/// Arcane Power's magic ranged bonus.
pub const SPELLCRAFT_LABEL: ContentId = ContentId(1153);
/// Prayermaster's stack resistance bonus.
pub const DEVOUT_LABEL: ContentId = ContentId(1154);

/// The realms Holy Bonus fights against (CMB-07, T-817b).
const CHAOS_REALM: &str = "core:realm/chaos";
const DEATH_REALM: &str = "core:realm/death";

/// The per-point to-hit and to-block bonus Lucky gives in percent (CMB-07, T-817b): the
/// `luckyToHitPct` rule constant, 10 by default so `data/test-content` keeps its core behaviour.
pub(crate) fn lucky_pct(s: &GameState) -> u32 {
    u32::try_from(
        s.ruleset()
            .cast_constants
            .get("luckyToHitPct")
            .copied()
            .unwrap_or(10)
            .max(0),
    )
    .unwrap_or(10)
}

/// The realm record ID of a creature, `None` for a normal unit (a race unit has no realm).
pub fn creature_realm(s: &GameState, unit: UnitId) -> Option<String> {
    crate::battle_enchant::realm_of(s, unit).map(String::from)
}

/// Whether the opposing side of `battle` from `unit` is a Chaos or Death army (CMB-07, T-817b):
/// Holy Bonus only counts against those realms. Only a determinable Death or Chaos enemy triggers
/// it; a normal racial army (no creature realms) does not (-p2).
pub fn foes_are_haunted(s: &GameState, battle: BattleId, unit: UnitId) -> bool {
    let Some(b) = s.battles.get(&battle) else {
        return true;
    };
    let Some(side) = b.sides.iter().position(|side| side.units.contains(&unit)) else {
        return true;
    };
    let foes = &b.sides[1 - side].units;
    let realms: Vec<Option<String>> = foes.iter().map(|&f| creature_realm(s, f)).collect();
    realms
        .iter()
        .any(|r| r.as_deref() == Some(CHAOS_REALM) || r.as_deref() == Some(DEATH_REALM))
}

/// The combat ability modifiers of `unit` (T-817b): Lucky's +10% to-hit, to-block and +1
/// resistance per `luckyToHitPct`, Holy Bonus's +n melee, ranged, defence and resistance against
/// a Chaos or Death army, Leadership's +n from a friendly leader in the same battle, and
/// Resistance to All's +n resistance against every attack. Each reads the effect index and the
/// record values; no state is added.
fn ability_combat_modifiers(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    index: &EffectIndex,
) -> Vec<Modifier> {
    let mut out = Vec::new();
    // Lucky (CMB-07, CMB-22): +10% to-hit, +10% to-block and +1 resistance per `luckyToHitPct`
    // (10 by default).
    if held(s, index, unit, abilities::LUCKY) {
        let pct = lucky_pct(s);
        if pct > 0 {
            out.push(flat(TO_HIT, LUCKY_LABEL, i64::from(pct)));
            out.push(flat(TO_BLOCK, LUCKY_LABEL, i64::from(pct)));
            // +1 resistance per luckyToHitPct (10 by default, so +1 at the default value).
            let resist_bonus = i64::from(pct) / 10;
            if resist_bonus > 0 {
                out.push(flat(RESISTANCE_VS, LUCKY_LABEL, resist_bonus));
            }
        }
    }
    // Holy Bonus (CMB-07): +n melee, ranged attack, defence and resistance against a Chaos or
    // Death army. It applies side-wide: the side's best value reaches every friendly unit
    // (-p2).
    if foes_are_haunted(s, battle, unit) {
        let n = side_ability_value(
            s,
            battle,
            unit,
            index,
            abilities::HOLY_BONUS,
            abilities::HOLY_BONUS_ID,
        );
        if n > 0 {
            out.push(flat(UNIT_MELEE, HOLY_BONUS_LABEL, n));
            out.push(flat(UNIT_RANGED, HOLY_BONUS_LABEL, n));
            out.push(flat(UNIT_DEFENCE, HOLY_BONUS_LABEL, n));
            out.push(flat(RESISTANCE_VS, HOLY_BONUS_LABEL, n));
        }
    }
    // Leadership (CMB-07, HER-04): the best friendly leader's bonus in the battle, not a sum. A
    // hero leader gives +1 per 3 hero levels (1.5x Super) to normal units; a record value gives
    // its `n` to everyone.
    let is_hero = s.units.get(&unit).is_some_and(|u| u.c.contains_key(HERO));
    // A neutral unit (no owner) inherits no side-wide hero bonuses: it must not fall back to
    // wizard 0's Leadership or Prayermaster (-p2).
    if let (Some(b), Some(owner)) = (
        s.battles.get(&battle),
        s.units.get(&unit).and_then(|u| u.owner),
    ) {
        let mut best = 0i64;
        for &id in b.combatants.keys() {
            let friendly = s
                .units
                .get(&id)
                .and_then(|u| u.owner)
                .is_some_and(|o| o == owner);
            if !friendly {
                continue;
            }
            let mut amount = 0i64;
            if held(s, index, id, abilities::LEADERSHIP) {
                amount = i64::from(ability_value_of(s, id, abilities::LEADERSHIP_ID));
            }
            if !is_hero {
                amount = amount.max(abilities::hero_amount(
                    s,
                    id,
                    abilities::LEADERSHIP_ID,
                    abilities::LEADERSHIP_SUPER_ID,
                    1,
                    3,
                ));
            }
            best = best.max(amount);
        }
        if best > 0 {
            out.push(flat(UNIT_MELEE, LEADERSHIP_LABEL, best));
        }
        // Prayermaster (HER-04): the best friendly Prayermaster's +1 resistance per hero level.
        let mut prayer = 0i64;
        for &id in b.combatants.keys() {
            let friendly = s
                .units
                .get(&id)
                .and_then(|u| u.owner)
                .is_some_and(|o| o == owner);
            if friendly {
                prayer = prayer.max(abilities::hero_amount(
                    s,
                    id,
                    abilities::DEVOUT_ID,
                    abilities::DEVOUT_SUPER_ID,
                    1,
                    1,
                ));
            }
        }
        if prayer > 0 {
            out.push(flat(RESISTANCE_VS, DEVOUT_LABEL, prayer));
        }
    }
    out.extend(hero_modifiers(s, unit));
    // Resistance to All (CMB-25): +n resistance against every attack. Like Holy Bonus it applies
    // side-wide: the side's best value reaches every friendly unit (-p2).
    let n = side_ability_value(
        s,
        battle,
        unit,
        index,
        abilities::RESISTANCE_TO_ALL,
        abilities::RESISTANCE_TO_ALL_ID,
    );
    if n > 0 {
        out.push(flat(RESISTANCE_VS, RESIST_ALL_LABEL, n));
    }
    out
}

/// The modifiers a hero's own abilities give it, in a battle or not (HER-04).
pub(crate) fn hero_modifiers(s: &GameState, unit: UnitId) -> Vec<Modifier> {
    let mut out = Vec::new();
    // Personal hero abilities (HER-04): Agility +1 defence, Might +1 melee per hero level,
    // Blademaster +10% to-hit per 2 levels; Super forms are 1.5x.
    let agility = abilities::hero_amount(
        s,
        unit,
        abilities::AGILITY_ID,
        abilities::AGILITY_SUPER_ID,
        1,
        1,
    );
    if agility > 0 {
        out.push(flat(UNIT_DEFENCE, AGILITY_LABEL, agility));
    }
    let might = abilities::hero_amount(
        s,
        unit,
        abilities::MIGHT_ID,
        abilities::MIGHT_SUPER_ID,
        1,
        1,
    );
    if might > 0 {
        out.push(flat(UNIT_MELEE, MIGHT_LABEL, might));
    }
    let blade = abilities::hero_amount(
        s,
        unit,
        abilities::SWORDMASTER_ID,
        abilities::SWORDMASTER_SUPER_ID,
        10,
        2,
    );
    if blade > 0 {
        out.push(flat(TO_HIT, SWORDMASTER_LABEL, blade));
    }
    out
}

/// The best record value `n` of `ability` on the side of `unit` in `battle` (-p2): Holy
/// Bonus and Resistance to All reach every friendly unit, so the side's best value is read, not
/// the unit's own. A unit with no owner (a guardian) only counts itself: there is no side to
/// share with, and it must not leak into wizard 0's units.
pub fn side_ability_value(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    index: &EffectIndex,
    ability: mysteries_rules::TagId,
    value_id: &str,
) -> i64 {
    let Some(b) = s.battles.get(&battle) else {
        return 0;
    };
    let owner = s.units.get(&unit).and_then(|u| u.owner);
    let mut best = 0i64;
    for &id in b.combatants.keys() {
        let friendly = match owner {
            Some(o) => s
                .units
                .get(&id)
                .and_then(|u| u.owner)
                .is_some_and(|x| x == o),
            None => id == unit,
        };
        if friendly && held(s, index, id, ability) {
            best = best.max(i64::from(ability_value_of(s, id, value_id)));
        }
    }
    best
}

/// The battle's resistance modifiers of `unit` (-p2): the combat abilities that give
/// resistance (Lucky, Holy Bonus, Prayermaster, Resistance to All) and the experience level's
/// resistance, so `combat_spells::resistance_against` consumes them too.
pub fn battle_resistance_modifiers(s: &GameState, battle: BattleId, unit: UnitId) -> Vec<Modifier> {
    let index = abilities::battle_index(s, battle);
    let mut out = ability_combat_modifiers(s, battle, unit, &index);
    if let Some((label, lv)) = level_of(s, unit) {
        if lv.resistance != 0 {
            out.push(flat(RESISTANCE_VS, label, lv.resistance));
        }
    }
    out.retain(|m| m.stat == RESISTANCE_VS);
    out.extend(item_modifiers(s, unit, RESISTANCE_VS));
    out
}

/// The record value `n` an ability carries on `unit`'s record, read from
/// `ruleset.unit_ability_values`. A record with no value gives 0.
pub(crate) fn ability_value_of(s: &GameState, unit: UnitId, ability: &str) -> u32 {
    let base = s
        .units
        .get(&unit)
        .and_then(|u| u.c.get(s.ruleset().unit_type_key.as_str()))
        .and_then(|v| match v {
            Value::Text(record) => s
                .ruleset()
                .unit_ability_values
                .get(record.as_str())
                .and_then(|values| values.get(ability))
                .copied(),
            _ => None,
        })
        .unwrap_or(0);
    if ability == abilities::DEATH_TOUCH_ID
        && mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/death")
    {
        return base.max(3);
    }
    if ability == abilities::STONING_GAZE_ID
        && mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/stoning")
    {
        return base.max(1);
    }
    base
}

/// The label of an equipped item power's bonus in the explain traces (ITM-02, T-809c).
pub const ITEM_POWER_LABEL: ContentId = ContentId(1052);

/// Built-in defence bonus of Chain Mail (+1) and Plate Mail (+2).
pub fn mail_builtin_defence(_s: &GameState, item: &mysteries_core::state::Item) -> i64 {
    match item.record.as_str() {
        "core:itemType/chain-mail" => 1,
        "core:itemType/plate-mail" => 2,
        _ => 0,
    }
}

/// The flat bonuses on `stat` that the item powers of the items `unit` holds give it (ITM-02,
/// T-809c). Only an item whose `holder` is the unit counts, so vault items and items of other
/// heroes give nothing. Read from `Ruleset::item_stats`; no state is added.
pub(crate) fn item_modifiers(s: &GameState, unit: UnitId, stat: StatId) -> Vec<Modifier> {
    let stats = &s.ruleset().item_stats;
    let mut out = Vec::new();
    for (_, item) in s.items.iter().filter(|(_, it)| it.holder == Some(unit)) {
        if stat == UNIT_DEFENCE {
            let mail_def = mail_builtin_defence(s, item);
            if mail_def != 0 {
                out.push(flat(stat, ITEM_POWER_LABEL, mail_def));
            }
        }
        for (name, bonus) in &item.bonuses {
            if crate::items::stat_by_name(name) == Some(stat) && *bonus != 0 {
                let amount = if stat == TO_HIT { *bonus * 10 } else { *bonus };
                out.push(flat(stat, ITEM_POWER_LABEL, amount));
            }
        }
        if !stats.is_empty() {
            for power in &item.powers {
                for (name, bonus) in stats.get(power).into_iter().flatten() {
                    if crate::items::stat_by_name(name) == Some(stat) && *bonus != 0 {
                        let amount = if stat == TO_HIT && bonus.abs() < 10 {
                            *bonus * 10
                        } else {
                            *bonus
                        };
                        out.push(flat(stat, ITEM_POWER_LABEL, amount));
                    }
                }
            }
        }
    }
    out
}

/// Unit enchantment and held item modifiers for `unit` outside an active battle (used by
/// `UnitView` stat explanations).
pub fn unit_enchant_modifiers(s: &GameState, unit: UnitId) -> Vec<Modifier> {
    let mut out = Vec::new();
    let ruleset = s.ruleset();
    for (_, row) in s.enchantments.iter() {
        if row.target != TargetRef::Unit(unit) {
            continue;
        }
        for bonus in ruleset
            .enchant_modifiers
            .get(&row.record)
            .into_iter()
            .flatten()
        {
            let stat = match bonus.stat.as_str() {
                "unitMelee" => UNIT_MELEE,
                "unitRanged" => UNIT_RANGED,
                "unitDefence" => UNIT_DEFENCE,
                "toHit" => TO_HIT,
                "toBlock" => TO_BLOCK,
                _ => continue,
            };
            let amount = if stat == TO_HIT {
                bonus.amount * 10
            } else {
                bonus.amount
            };
            out.push(flat(stat, crate::city_enchant::ENCHANTMENT, amount));
        }
    }
    for stat in [UNIT_MELEE, UNIT_DEFENCE, UNIT_RANGED, TO_HIT, RESISTANCE_VS] {
        out.extend(item_modifiers(s, unit, stat));
    }
    out.extend(berserk_modifiers(s, unit));
    out
}

/// The battle's defence modifiers for `unit` (CMB-12, T-088): a defender standing on a wall cell
/// gets the wall bonus — `wallsFlyerBonus` () instead of the full bonus when the attacker
/// flies — and every defender of a city battle gets the city bonus. Attackers get none. Nothing
/// when no city battle constants are installed.
fn battle_defence(
    s: &GameState,
    battle: BattleId,
    unit: UnitId,
    flyer_attacker: bool,
) -> Vec<Modifier> {
    let (Some(city), Some(b)) = (s.battle_rules().city(), s.battles.get(&battle)) else {
        return Vec::new();
    };
    if !b.sides[0].units.contains(&unit) {
        return Vec::new();
    }
    let mut out = Vec::new();
    if let Some(c) = b.combatants.get(&unit) {
        if b.field.wall_at(c.at) {
            // A flyer attacking a walled defender meets only `wallsFlyerBonus` (core, CMB-12);
            // the bonus never buffs the attacker itself.
            let wall_bonus = if flyer_attacker {
                s.ruleset()
                    .cast_constants
                    .get("wallsFlyerBonus")
                    .copied()
                    .unwrap_or(1)
            } else {
                i64::from(city.wall_defence)
            };
            out.push(flat(UNIT_DEFENCE, BATTLE_WALL, wall_bonus));
        }
    }
    out
}

/// How an attack reaches its target, which decides the immunities that count against it
/// (CMB-10, T-816). A magical attack (a magic ranged shot, a breath) ignores Weapon and Missile
/// Immunity.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Attack {
    /// A blow in melee.
    Melee,
    /// A normal missile or boulder shot.
    Missile,
    /// A thrown weapon.
    Thrown,
    /// A magic ranged shot or a breath.
    Magical,
}

/// The element a magical attack carries (-p3): Fire/Cold/Poison immunity shields count
/// only against the matching element, never against a breath or shot of another type.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Element {
    /// A fire breath.
    Fire,
    /// A cold attack.
    Cold,
    /// A poison attack.
    Poison,
}

/// Whether `unit` holds `tag` in `index`, read from state alone.
pub(crate) fn held(s: &GameState, index: &EffectIndex, unit: UnitId, tag: TagId) -> bool {
    let owner = s
        .units
        .get(&unit)
        .and_then(|u| u.owner)
        .unwrap_or(WizardId(0));
    index
        .has_tag(tag, Holder::Unit { id: unit, owner }, &[])
        .unwrap_or(false)
}

/// The Regeneration step of a combat turn (CMB-10, T-816; design
/// `core rule`): each standing unit in `units` that holds Regeneration heals one hit. The hit
/// comes off the front figure's wounds; with none, a lost figure (up to the record's figures)
/// returns with all its hits but one.
pub(crate) fn regenerate(tx: &mut Tx, battle: BattleId, units: &[UnitId]) -> Result<(), Reject> {
    let index = abilities::battle_index(tx.state(), battle);
    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    let mut changed = false;
    for unit in units {
        if !held(tx.state(), &index, *unit, abilities::REGENERATION) {
            continue;
        }
        let most = max_figures(tx.state(), *unit);
        if let Some(c) = combatants.get_mut(unit) {
            if c.figures > 0 && c.wounds > 0 {
                c.wounds -= 1;
                changed = true;
            } else if c.figures > 0 && c.figures < most && c.hits > 0 {
                c.figures += 1;
                c.wounds = c.hits - 1;
                changed = true;
            }
        }
    }
    if changed {
        BattleWriter::new(tx, battle).set_combatants(combatants);
        for unit in units {
            battle_damage::healed(tx, battle, *unit);
        }
    }
    Ok(())
}

/// The figures of `unit`'s record (its profile's `figures`), the most it can have; 1 without one.
pub(crate) fn max_figures(s: &GameState, unit: UnitId) -> u8 {
    s.units
        .get(&unit)
        .and_then(|u| u.c.get(s.ruleset().unit_type_key.as_str()))
        .and_then(|record| match record {
            Value::Text(record) => s.ruleset().unit_profiles.get(record.as_str()),
            _ => None,
        })
        .map_or(1, |p| p.figures.max(1))
}

/// The hit points per figure of `unit` in `battle` (UNT-04, T-818): the combatant's record hits
/// plus the experience level's `hits` bonus of its level. The level bonus is wiring from content,
/// so it is added here rather than stored on the combatant. The bonus is read from the installed
/// `CombatLevels` table at the unit's level index (`combat_level`), so a hero's 9-level table and a
/// normal unit's 3-tier table both feed it.
pub(crate) fn effective_hits(s: &GameState, battle: BattleId, unit: UnitId) -> u8 {
    let base = s
        .battles
        .get(&battle)
        .and_then(|b| b.combatants.get(&unit))
        .map_or(0, |c| c.hits);
    hits_with_level(s, unit, base)
}

/// The hit points per figure of `unit` given its `base` (the combatant's hits, or what a battle
/// would start it with): the experience level's and Constitution's hits added.
pub(crate) fn hits_with_level(s: &GameState, unit: UnitId, base: u8) -> u8 {
    let lion_heart = i64::from(crate::battle_enchant::has_unit_enchant(
        s,
        unit,
        crate::battle_enchant::LION_HEART_SPELL,
    )) * 3;
    if let Some(row) = s.units.get(&unit) {
        let is_normal_living = !row.c.contains_key(HERO)
            && !row.c.contains_key(SUMMONED)
            && !row.c.contains_key(crate::experience::NO_XP);
        if is_normal_living && s.battle_rules().levels().is_some() {
            if let Some(hp) = crate::combat_effects::combat_hit_points(s, unit) {
                let raw = match row.c.get(mysteries_core::battle::HITS_KEY) {
                    Some(Value::Int(n)) => u8::try_from(*n).unwrap_or(u8::MAX),
                    _ => record_profile(s.ruleset(), row).map_or(1, |p| p.hits),
                };
                let charm_delta = base.saturating_sub(raw);
                return hp
                    .saturating_add(charm_delta)
                    .saturating_add(u8::try_from(lion_heart).unwrap_or(u8::MAX));
            }
        }
    }
    let bonus = s.battle_rules().levels().map_or(0, |levels| {
        let index = combat_level(levels, s, unit);
        let is_hero = s.units.get(&unit).is_some_and(|u| u.c.contains_key(HERO));
        levels.bonus_for(is_hero, index).hits
    });
    let constitution = abilities::hero_amount(
        s,
        unit,
        abilities::CONSTITUTION_ID,
        abilities::CONSTITUTION_SUPER_ID,
        1,
        1,
    );
    u8::try_from(i64::from(base) + bonus + constitution + lion_heart).unwrap_or(u8::MAX)
}

/// Whether `unit`'s weapon is magical: a weapon grade of Magic or better, Holy Arms (T-812c),
/// Holy Weapon, Eldritch Weapon, Flame Blade, or Metal Fires.
pub(crate) fn weapon_is_magic(s: &GameState, unit: UnitId) -> bool {
    grade_of(s, unit) > 0
        || crate::battle_enchant::holy_arms(s, unit)
        || crate::battle_enchant::has_unit_enchant(
            s,
            unit,
            crate::battle_enchant::HOLY_WEAPON_SPELL,
        )
        || crate::battle_enchant::has_unit_enchant(
            s,
            unit,
            crate::battle_enchant::ELDRITCH_WEAPON_SPELL,
        )
        || crate::battle_enchant::has_unit_enchant(
            s,
            unit,
            crate::battle_enchant::FLAME_BLADE_SPELL,
        )
        || crate::battle_enchant::metal_fires_weapon(s, unit)
}

/// The least defence the immunities of `target` give it against `attack` from a unit with
/// `attacker_grade` (CMB-10, T-816; `ruleConstants` `immunities`). Weapon Immunity and
/// Non-corporeal count `weaponImmunityMinShields` against a normal weapon (melee, a missile or a
/// thrown shot from a unit with no weapon grade); Missile Immunity counts `missileImmunityShields`
/// against a normal missile. A magical weapon (grade 1 to 3) or a magical attack is not stopped.
fn immunity_shields(
    s: &GameState,
    index: &EffectIndex,
    target: UnitId,
    attacker_magical: bool,
    attack: Attack,
    element: Option<Element>,
) -> u8 {
    let constants = &s.ruleset().cast_constants;
    let shields = |key: &str| {
        u8::try_from(constants.get(key).copied().unwrap_or(0).clamp(0, 255)).unwrap_or(u8::MAX)
    };
    let mut least = 0u8;
    let normal_weapon = !attacker_magical && attack != Attack::Magical;
    if normal_weapon
        && (held(s, index, target, abilities::WEAPON_IMMUNITY)
            || held(s, index, target, abilities::NON_CORPOREAL))
    {
        least = shields("weaponImmunityMinShields");
    }
    if attack == Attack::Missile && held(s, index, target, abilities::MISSILE_IMMUNITY) {
        least = least.max(shields("missileImmunityShields"));
    }
    // Magic Immunity: `magicImmunityShields` against a magical attack (breath, magic shot), CMB-25.
    if attack == Attack::Magical && held(s, index, target, abilities::MAGIC_IMMUNITY) {
        least = least.max(shields("magicImmunityShields"));
    }
    // Fire / Cold / Poison immunity: the matching element counts its immunity shields (CMB-10,
    // T-817a; -p3). The element travels with the attack: a fire breath carries Fire, a
    // lightning breath or a magic shot carries none, so these immunities never guard against
    // attacks of another element. Illusion Immunity is not an elemental shield here: illusion
    // attacks are the melee `ILLUSION` path (`sees_through_illusion`), and the immunity reads
    // there, not against generic magic.
    if attack == Attack::Magical {
        for (ability, constant, el) in [
            (
                abilities::FIRE_IMMUNITY,
                "fireImmunityShields",
                Element::Fire,
            ),
            (
                abilities::COLD_IMMUNITY,
                "coldImmunityShields",
                Element::Cold,
            ),
            (
                abilities::POISON_IMMUNITY,
                "poisonImmunityShields",
                Element::Poison,
            ),
        ] {
            if element == Some(el) && held(s, index, target, ability) {
                least = least.max(shields(constant));
            }
        }
    }
    least
}

/// What a shot meets in `target` (T-816): its defence per figure with its weapon grade, level,
/// battle modifiers (walls, enchantments) and immunities, and the modifiers its to-block chance
/// reads. The record's to-block bonus needs defence points, as in melee.
#[allow(clippy::too_many_arguments)]
fn shot_target(
    s: &GameState,
    rules: &Rules,
    index: &EffectIndex,
    battle: BattleId,
    target: UnitId,
    d: mysteries_combat::Combatant,
    attacker_magical: bool,
    attack: Attack,
    element: Option<Element>,
    flyer_attacker: bool,
) -> (u8, Vec<Modifier>) {
    let weapons = s.ruleset().weapon.clone();
    let mods = battle_modifiers(s, battle, target, index, flyer_attacker);
    let (_, guard, _) = strike_contexts(
        (d.melee, d.defence),
        weapons.as_ref(),
        grade_of(s, target),
        mods.clone(),
        level_of(s, target),
    );
    let defence = u8::try_from(rules.stat(UNIT_DEFENCE, &guard).to_int(Rounding::Trunc))
        .unwrap_or(0)
        .max(immunity_shields(
            s,
            index,
            target,
            attacker_magical,
            attack,
            element,
        ));
    // Large Shield (T-817b): +2 defence against a missile shot, not against melee, thrown or
    // magical breath. The shield is a physical barrier; only missiles meet it.
    let defence = if attack == Attack::Missile && held(s, index, target, abilities::LARGE_SHIELD) {
        defence.saturating_add(2)
    } else {
        defence
    };
    let mut block = mods;
    if d.defence > 0 && d.to_block > 0 {
        block.push(flat(TO_BLOCK, UNIT_TO_BLOCK, i64::from(d.to_block)));
    }
    (defence, block)
}

/// `combat.rollStrike`: `attacker` fights `target`. Every figure of the attacker
/// strikes the target's front figure, and the target's figures strike back at the attacker's front
/// figure. Both sides roll from pre-strike figure counts, then the wounds are applied. The effect
/// index is built from the battle's units (`abilities::battle_index`, design).
pub fn roll_strike(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let index = abilities::battle_index(tx.state(), battle);
    strike_with(tx, &index, battle, attacker, target)
}

/// The strike with the grants read from `index`. With First Strike on the attacker, and no
/// Negate First Strike on the target, the attacker's figures roll first and the target's figures
/// that survive that damage strike back (design, AT-CMB-08). Otherwise both sides roll at once.
/// With no grant the dice and results are those of the simultaneous strike.
pub fn strike_with(
    tx: &mut Tx,
    index: &EffectIndex,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    // A flyer can only be fought in melee by another flyer (CMB-07, T-817a).
    if !fights_in_air(tx.state(), index, attacker) && fights_in_air(tx.state(), index, target) {
        return Err(Reject::NotAnEnemy(target.0));
    }
    // Pre-melee steps resolve first (CMB-10). A target that falls to them takes no melee.
    pre_melee(tx, index, battle, attacker, target)?;
    if !tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .contains_key(&target)
    {
        return Ok(());
    }
    let (base, floor, att, def) = {
        let s = tx.state();
        let ruleset = s.ruleset();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let a = *b
            .combatants
            .get(&attacker)
            .ok_or(Reject::NotYourUnit(attacker.0))?;
        let d = *b
            .combatants
            .get(&target)
            .ok_or(Reject::NotAnEnemy(target.0))?;
        (ruleset.combat_base_chance, ruleset.combat_min_chance, a, d)
    };
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).expect("combat stats define once");
    let weapons = tx.state().ruleset().weapon.clone();
    let (a_grade, d_grade) = (grade_of(tx.state(), attacker), grade_of(tx.state(), target));
    // Whether the attacker flies decides the wall bonus the walled defender meets (, CMB-12).
    let flyer_attacker = fights_in_air(tx.state(), index, attacker);
    let (mut a_battle, mut d_battle) = (
        battle_modifiers(tx.state(), battle, attacker, index, flyer_attacker),
        battle_modifiers(tx.state(), battle, target, index, flyer_attacker),
    );
    if crate::battle_enchant::has_unit_enchant(
        tx.state(),
        attacker,
        crate::battle_enchant::ELDRITCH_WEAPON_SPELL,
    ) {
        d_battle.push(flat(
            TO_BLOCK,
            crate::battle_enchant::BATTLE_ENCHANT_LABEL,
            -10,
        ));
    }
    if crate::battle_enchant::has_unit_enchant(
        tx.state(),
        target,
        crate::battle_enchant::ELDRITCH_WEAPON_SPELL,
    ) {
        a_battle.push(flat(
            TO_BLOCK,
            crate::battle_enchant::BATTLE_ENCHANT_LABEL,
            -10,
        ));
    }
    let (a_level, d_level) = (level_of(tx.state(), attacker), level_of(tx.state(), target));
    let a = side(
        &rules,
        base,
        weapons.as_ref(),
        a_grade,
        (att.melee, att.defence, att.to_hit, att.to_block),
        a_battle,
        a_level,
    );
    let d = side(
        &rules,
        base,
        weapons.as_ref(),
        d_grade,
        (def.melee, def.defence, def.to_hit, def.to_block),
        d_battle,
        d_level,
    );
    let (mut a, mut d) = (a, d);
    d.defence = d
        .defence
        .saturating_add(crate::battle_enchant::defense_bonus_vs(
            tx.state(),
            target,
            crate::battle_enchant::realm_of(tx.state(), attacker),
            None,
        ));
    a.defence = a
        .defence
        .saturating_add(crate::battle_enchant::defense_bonus_vs(
            tx.state(),
            attacker,
            crate::battle_enchant::realm_of(tx.state(), target),
            None,
        ));
    // Immunities raise a unit's defence against a normal weapon (CMB-10, T-816).
    a.defence = a.defence.max(immunity_shields(
        tx.state(),
        index,
        attacker,
        weapon_is_magic(tx.state(), target),
        Attack::Melee,
        None,
    ));
    d.defence = d.defence.max(immunity_shields(
        tx.state(),
        index,
        target,
        weapon_is_magic(tx.state(), attacker),
        Attack::Melee,
        None,
    ));
    // Illusion ignores the target's armour unless it holds Illusion Immunity or True Sight.
    if holds(tx, index, attacker, abilities::ILLUSION) && !sees_through_illusion(tx, index, target)
    {
        d.defence = 0;
    }
    // Armour Piercing (T-817b): the attacker halves the defender's defence in melee, after the
    // immunity floors so it pierces them too. Integer truncation, floor 0.
    if held(tx.state(), index, attacker, abilities::ARMOUR_PIERCING) {
        d.defence /= 2;
    }
    // The defender's melee specials guard its counter-strike too (-p3): its Illusion
    // ignores the attacker's armour unless the attacker sees through it, and its Armour Piercing
    // halves the attacker's defence after the immunity floors, as the attacker's would.
    if holds(tx, index, target, abilities::ILLUSION) && !sees_through_illusion(tx, index, attacker)
    {
        a.defence = 0;
    }
    if held(tx.state(), index, target, abilities::ARMOUR_PIERCING) {
        a.defence /= 2;
    }
    // A missing grant is a no for the core scopes; `has_tag` only fails on unsupported scopes.
    let first_strike = index
        .has_tag(abilities::FIRST_STRIKE, holder(tx, attacker), &[])
        .unwrap_or(false)
        && !index
            .has_tag(abilities::NEGATE_FIRST_STRIKE, holder(tx, target), &[])
            .unwrap_or(false);

    let feared = holds(tx, index, attacker, abilities::CAUSE_FEAR)
        && !holds(tx, index, target, abilities::MAGIC_IMMUNITY)
        && !crate::battle_enchant::has_unit_enchant(
            tx.state(),
            target,
            crate::battle_enchant::LION_HEART_SPELL,
        )
        && roll_resist(
            tx,
            battle,
            combat_spells::resistance_against(tx.state(), target, "", 0),
        );
    // The defender's Cause Fear guards its counter-strike too (-p3): an attacker that
    // fails its resistance loses its own strike.
    let feared_by_defender = holds(tx, index, target, abilities::CAUSE_FEAR)
        && !holds(tx, index, attacker, abilities::MAGIC_IMMUNITY)
        && !crate::battle_enchant::has_unit_enchant(
            tx.state(),
            attacker,
            crate::battle_enchant::LION_HEART_SPELL,
        )
        && roll_resist(
            tx,
            battle,
            combat_spells::resistance_against(tx.state(), attacker, "", 0),
        );
    let key = u64::from(battle.0);
    let d_hits = effective_hits(tx.state(), battle, target);
    let target_blurred = crate::battle_enchant::blur_active(tx.state(), battle, target);
    let attacker_blurred = crate::battle_enchant::blur_active(tx.state(), battle, attacker);
    let (onto_target, onto_attacker) = {
        let mut die = || tx.draw_die(COMBAT_STREAM, key, 10);
        let mut onto_target = 0u32;
        for _ in 0..att.figures {
            onto_target +=
                figure_strike(a.melee, d.defence, a.to_hit, d.to_block, &mut die).damage();
        }
        // Cause Fear on the defender: the attacker that fails the resistance loses its strike.
        if feared_by_defender {
            onto_target = 0;
        }
        if onto_target > 0 && target_blurred && die() == 1 {
            onto_target = 0;
        }
        // The target's figures left after the attacker's first strike strike back.
        let mut struck = def;
        if first_strike {
            wound(&mut struck.figures, &mut struck.wounds, d_hits, onto_target);
        }
        // Cause Fear: a target that fails its resistance check loses its melee strike (CMB-10).
        if feared {
            struck.figures = 0;
        }
        let mut onto_attacker = 0u32;
        for _ in 0..struck.figures {
            onto_attacker +=
                figure_strike(d.melee, a.defence, d.to_hit, a.to_block, &mut die).damage();
        }
        if onto_attacker > 0 && attacker_blurred && die() == 1 {
            onto_attacker = 0;
        }
        (onto_target, onto_attacker)
    };

    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    // A Create Undead unit's damage counts as drain damage (CMB-18), read before either side falls.
    let drains = [
        (target, drains_undead(tx, index, attacker, target)),
        (attacker, drains_undead(tx, index, target, attacker)),
    ]
    .map(|(unit, drains)| {
        (
            unit,
            drains,
            battle_damage::hits_left(tx.state(), battle, unit),
        )
    });
    for (unit, damage) in [(target, onto_target), (attacker, onto_attacker)] {
        if let Some(c) = combatants.get_mut(&unit) {
            let hits = effective_hits(tx.state(), battle, unit);
            wound(&mut c.figures, &mut c.wounds, hits, damage);
        }
    }
    // A stack with no figures left has fallen and leaves the battle (CMB-07).
    combatants.retain(|_, c| c.figures > 0);
    let target_cell = def.at;
    BattleWriter::new(tx, battle).set_combatants(combatants);
    for (unit, drains, before) in drains {
        if drains {
            battle_damage::record(tx, battle, unit, before, battle_damage::Kind::Drain);
        }
    }
    post_melee(tx, index, battle, attacker, target)?;
    // A strike across a Wall of Fire burns the striker (design, standard).
    crate::battle_enchant::melee_across(tx, battle, attacker, target_cell)
}

/// The after-damage steps of a melee strike (CMB-10, T-270a), run after the damage write-back:
/// Poison, then Life Steal. Each runs only when the attacker holds its tag and the target is still
/// in the battle; a target that falls to the strike takes neither.
fn post_melee(
    tx: &mut Tx,
    index: &EffectIndex,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let in_battle = |tx: &Tx| {
        tx.state()
            .battles
            .get(&battle)
            .map(|b| b.combatants.contains_key(&target))
    };
    if in_battle(tx) != Some(true) {
        return Ok(());
    }
    if holds(tx, index, attacker, abilities::POISON)
        && !holds(tx, index, target, abilities::POISON_IMMUNITY)
    {
        poison_hits(tx, battle, attacker, target)?;
    }
    if in_battle(tx) == Some(true)
        && holds(tx, index, attacker, abilities::LIFE_STEAL)
        && !holds(tx, index, target, abilities::DEATH_IMMUNITY)
        && !holds(tx, index, target, abilities::MAGIC_IMMUNITY)
    {
        life_steal(tx, battle, attacker, target)?;
    }
    if in_battle(tx) == Some(true)
        && holds(tx, index, attacker, abilities::DEATH_TOUCH)
        && !holds(tx, index, target, abilities::DEATH_IMMUNITY)
    {
        death_touch(tx, battle, attacker, target)?;
    }
    if in_battle(tx) == Some(true)
        && holds(tx, index, attacker, abilities::WEB)
        && !combat_spells::is_webbed(tx.state(), target)
    {
        combat_spells::apply_web(tx, battle, target)?;
    }
    // The defender's counter-strike carries its own melee specials too (-p3): Poison,
    // Life Steal, Death Touch and Web run from the defender against the attacker, with the same
    // immunities and in-battle checks as the attacker's steps above. A side that fell to the
    // strike deals nothing more.
    let both_alive = |tx: &Tx| {
        tx.state().battles.get(&battle).is_some_and(|b| {
            b.combatants.contains_key(&attacker) && b.combatants.contains_key(&target)
        })
    };
    if both_alive(tx)
        && holds(tx, index, target, abilities::POISON)
        && !holds(tx, index, attacker, abilities::POISON_IMMUNITY)
    {
        poison_hits(tx, battle, target, attacker)?;
    }
    if both_alive(tx)
        && holds(tx, index, target, abilities::LIFE_STEAL)
        && !holds(tx, index, attacker, abilities::DEATH_IMMUNITY)
        && !holds(tx, index, attacker, abilities::MAGIC_IMMUNITY)
    {
        life_steal(tx, battle, target, attacker)?;
    }
    if both_alive(tx)
        && holds(tx, index, target, abilities::DEATH_TOUCH)
        && !holds(tx, index, attacker, abilities::DEATH_IMMUNITY)
    {
        death_touch(tx, battle, target, attacker)?;
    }
    if both_alive(tx)
        && holds(tx, index, target, abilities::WEB)
        && !combat_spells::is_webbed(tx.state(), attacker)
    {
        combat_spells::apply_web(tx, battle, attacker)?;
    }
    // Immolation burns whoever fights the holder, whichever side struck (CMB-10).
    for (holder_unit, victim) in [(attacker, target), (target, attacker)] {
        let alive = |tx: &Tx, u: UnitId| {
            tx.state()
                .battles
                .get(&battle)
                .is_some_and(|b| b.combatants.contains_key(&u))
        };
        if alive(tx, holder_unit)
            && alive(tx, victim)
            && holds(tx, index, holder_unit, abilities::IMMOLATION)
            && !holds(tx, index, victim, abilities::FIRE_IMMUNITY)
            && !holds(tx, index, victim, abilities::MAGIC_IMMUNITY)
        {
            let n = u32::try_from(
                tx.state()
                    .ruleset()
                    .cast_constants
                    .get("immolationDamage")
                    .copied()
                    .unwrap_or(0)
                    .max(0),
            )
            .unwrap_or(0);
            drain(tx, battle, holder_unit, victim, n, false)?;
        }
    }
    Ok(())
}

/// Whether `unit` fights as a flyer (CMB-07): a flying movement profile, an enchantment or the
/// Flying ability, unless currently held by an unbroken Web. A swimming unit is **not** a flyer
/// (-p3): Core gives swimmers the shared swimming-sailing-flying record, but only a
/// genuine flyer (flying profile, the `unit:flying` enchantment or the ability without a swimming
/// profile) fights in the air.
fn fights_in_air(s: &GameState, index: &EffectIndex, unit: UnitId) -> bool {
    if combat_spells::is_webbed(s, unit) {
        return false;
    }
    crate::battle_enchant::flies(s, unit)
        || (held(s, index, unit, abilities::FLYING) && !swims(s, unit))
}

/// Whether `unit`'s record movement profile is swimming (-p3).
pub(crate) fn swims(s: &GameState, unit: UnitId) -> bool {
    s.units
        .get(&unit)
        .is_some_and(|u| match u.c.get(&s.ruleset().unit_type_key) {
            Some(Value::Text(record)) => s
                .ruleset()
                .unit_movement
                .get(record)
                .is_some_and(|m| m.profile == "swimming"),
            _ => false,
        })
}

/// Whether `attacker` may strike `target` in melee under Core flying rules (CMB-07, T-920).
pub fn can_melee(s: &GameState, index: &EffectIndex, attacker: UnitId, target: UnitId) -> bool {
    fights_in_air(s, index, attacker) || !fights_in_air(s, index, target)
}

/// The component holding how many creatures a unit has summoned in the current battle.
pub const CREATURE_SUMMONS_USED: &str = "core:component/creature-summons-used";
/// Maximum number of units a side may have in tactical combat.
const MAX_SIDE_UNITS: usize = 18;
/// The unit record summoned by `core:ability/creature-summoning` (Core Demon Lord).
const DEMON_UNIT_RECORD: &str = "core:unit/demon";

/// How many Creature Summoning uses `unit` has left in the current battle.
pub fn creature_summons_remaining(s: &GameState, index: &EffectIndex, unit: UnitId) -> u32 {
    if !held(s, index, unit, abilities::CREATURE_SUMMONING) {
        return 0;
    }
    let cap = ability_value_of(s, unit, abilities::CREATURE_SUMMONING_ID);
    let used = match s
        .units
        .get(&unit)
        .and_then(|u| u.c.get(CREATURE_SUMMONS_USED))
    {
        Some(Value::Int(n)) if *n > 0 => u32::try_from(*n).unwrap_or(u32::MAX),
        _ => 0,
    };
    cap.saturating_sub(used)
}

/// Whether `unit` can use Creature Summoning in `battle` right now.
pub fn can_creature_summon(
    s: &GameState,
    index: &EffectIndex,
    battle: BattleId,
    unit: UnitId,
) -> bool {
    if creature_summons_remaining(s, index, unit) == 0 {
        return false;
    }
    let Some(b) = s.battles.get(&battle) else {
        return false;
    };
    let side = b.active;
    if b.sides[usize::from(side)].units.len() >= MAX_SIDE_UNITS {
        return false;
    }
    mysteries_combat::grid(&b.field, side)
        .into_iter()
        .any(|c| b.combatants.values().all(|o| o.at != c))
}

/// `combat.act.summon` (UNT-01, CMB-06): `unit` uses Creature Summoning to summon a Demon into
/// the battle instead of attacking, up to its per-battle cap.
pub fn creature_summon(tx: &mut Tx, battle: BattleId, unit: UnitId) -> Result<(), Reject> {
    let index = abilities::battle_index(tx.state(), battle);
    if !can_creature_summon(tx.state(), &index, battle, unit) {
        return Err(Reject::Unsupported);
    }
    let caster = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        s.units
            .get(&unit)
            .and_then(|u| u.owner)
            .or(b.sides[usize::from(b.active)].wizard)
    };
    if summon_with_owner(tx, battle, caster, DEMON_UNIT_RECORD, None)?.is_none() {
        return Err(Reject::TooManyForBattlefield);
    }
    let used = match tx
        .state()
        .units
        .get(&unit)
        .and_then(|u| u.c.get(CREATURE_SUMMONS_USED))
    {
        Some(Value::Int(n)) if *n > 0 => *n,
        _ => 0,
    };
    UnitWriter::new(tx, unit)
        .set_component(CREATURE_SUMMONS_USED.to_string(), Value::Int(used + 1));
    Ok(())
}

/// `combat.actCheck` (): the pure rule-level check of one battle act. It refuses an act
/// the rules would reject at apply time — a ground melee against a flyer, a shot at an invisible
/// or dark-walled target, a breach without the city constants or the Wall Crusher ability — so
/// `legal_acts` and the battle auto only ever emit acts the core accepts.
pub fn act_check(s: &GameState, battle: BattleId, unit: UnitId, act: &Act) -> Result<(), Reject> {
    let index = abilities::battle_index(s, battle);
    match act {
        Act::Melee { target, .. } => {
            if can_melee(s, &index, unit, UnitId(*target)) {
                Ok(())
            } else {
                Err(Reject::NotAnEnemy(*target))
            }
        }
        Act::Ranged { target, .. } => {
            if can_ranged(s, &index, battle, unit, UnitId(*target)) {
                Ok(())
            } else {
                Err(Reject::NotAnEnemy(*target))
            }
        }
        Act::Breach { .. } => {
            if s.battle_rules().city().is_none() {
                return Err(Reject::CannotBreach(unit.0));
            }
            if held(s, &index, unit, abilities::WALL_CRUSHER) {
                Ok(())
            } else {
                Err(Reject::CannotBreach(unit.0))
            }
        }
        Act::Summon { .. } => {
            if can_creature_summon(s, &index, battle, unit) {
                Ok(())
            } else {
                Err(Reject::Unsupported)
            }
        }
        _ => Ok(()),
    }
}

/// Whether `unit` is immune to Illusion's armour piercing: Illusion Immunity or True Sight.
pub fn sees_through_illusion_state(s: &GameState, index: &EffectIndex, unit: UnitId) -> bool {
    held(s, index, unit, abilities::ILLUSION_IMMUNITY)
        || held(s, index, unit, abilities::TRUE_SIGHT)
}

fn sees_through_illusion(tx: &Tx, index: &EffectIndex, unit: UnitId) -> bool {
    sees_through_illusion_state(tx.state(), index, unit)
}

/// Whether `target` cannot be shot or targeted by `shooter` (CMB-11): Invisibility, unless the
/// shooter holds True Sight or Illusion Immunity.
pub(crate) fn hidden_from(tx: &Tx, index: &EffectIndex, shooter: UnitId, target: UnitId) -> bool {
    hidden_from_state(tx.state(), index, shooter, target)
}

fn hidden_from_state(s: &GameState, index: &EffectIndex, shooter: UnitId, target: UnitId) -> bool {
    (held(s, index, target, abilities::INVISIBILITY)
        || crate::battle_enchant::mass_invisibility(s, target))
        && !sees_through_illusion_state(s, index, shooter)
}

/// Whether `attacker` may fire a ranged shot at `target` under Core darkness/invisibility rules (T-920).
pub fn can_ranged(
    s: &GameState,
    index: &EffectIndex,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> bool {
    !crate::battle_enchant::dark_wall_blocks(s, battle, attacker, target)
        && !hidden_from_state(s, index, attacker, target)
}

/// The Death Touch step: the target rolls a resistance and on a failure loses the hits of one
/// figure (CMB-10, CMB-25). Magic Immunity does not stop it; Death Immunity is checked by the
/// caller. Uses `resistance_against` so battle modifiers, levels, items and enchantments apply.
fn death_touch(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let penalty = ability_value(tx, attacker, abilities::DEATH_TOUCH_ID);
    let value = combat_spells::resistance_against(tx.state(), target, "", -i64::from(penalty));
    let hits = u32::from(effective_hits(tx.state(), battle, target));
    if roll_resist(tx, battle, value) {
        drain(tx, battle, attacker, target, hits, false)?;
    }
    Ok(())
}

/// The Poison step (CMB-10, T-270a): the target rolls a resistance `n` times, at its effective
/// battle resistance with no penalty, and takes one hit per failed roll.
fn poison_hits(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let n = ability_value(tx, attacker, abilities::POISON_ID);
    let value = combat_spells::resistance_against(tx.state(), target, "", 0);
    let mut damage = 0u32;
    for _ in 0..n {
        if roll_resist(tx, battle, value) {
            damage += 1;
        }
    }
    let index = abilities::battle_index(tx.state(), battle);
    let drains = drains_undead(tx, &index, attacker, target);
    let before = battle_damage::hits_left(tx.state(), battle, target);
    drain(tx, battle, attacker, target, damage, false)?;
    if drains {
        battle_damage::record(tx, battle, target, before, battle_damage::Kind::Drain);
    }
    Ok(())
}

/// Whether `attacker`'s weapon and poison damage to `target` is drain damage: the attacker holds
/// Create Undead and the target no Magic Immunity (standard; Death Immunity is not tested).
fn drains_undead(tx: &Tx, index: &EffectIndex, attacker: UnitId, target: UnitId) -> bool {
    holds(tx, index, attacker, abilities::CREATE_UNDEAD)
        && !holds(tx, index, target, abilities::MAGIC_IMMUNITY)
}

/// The Life Steal step (CMB-10, T-270a): each living figure of the target rolls a resistance at
/// −n. Each failed roll drains one hit from the target, and the attacker heals the hits drained
/// (its wounds fall by that much, not below none; lost figures do not return).
fn life_steal(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let n = ability_value(tx, attacker, abilities::LIFE_STEAL_ID);
    let figures = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .get(&target)
        .map_or(0, |c| c.figures);
    let value = combat_spells::resistance_against(tx.state(), target, "", -i64::from(n));
    let mut drained = 0u32;
    for _ in 0..figures {
        if roll_resist(tx, battle, value) {
            drained += 1;
        }
    }
    let before = battle_damage::hits_left(tx.state(), battle, target);
    drain(tx, battle, attacker, target, drained, true)?;
    battle_damage::record(tx, battle, target, before, battle_damage::Kind::Drain);
    battle_damage::healed(tx, battle, attacker);
    Ok(())
}

/// Deals `damage` hits to `target` (`wound`), and when `heal` is set heals `attacker` by the hits
/// the target actually lost. The attacker's wounds fall by that much and no further, so a healthy
/// attacker gains nothing. Lost figures do not return. A stack with no figures left leaves the battle.
pub(crate) fn drain(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
    damage: u32,
    heal: bool,
) -> Result<(), Reject> {
    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    let mut drained = 0u32;
    if let Some(c) = combatants.get_mut(&target) {
        let hits = effective_hits(tx.state(), battle, target);
        let hits_u32 = u32::from(hits.max(1));
        let before = u32::from(c.figures) * hits_u32
            - u32::from(c.wounds).min(u32::from(c.figures) * hits_u32);
        wound(&mut c.figures, &mut c.wounds, hits, damage);
        let after = u32::from(c.figures) * hits_u32
            - u32::from(c.wounds).min(u32::from(c.figures) * hits_u32);
        drained = before.saturating_sub(after);
    }
    if heal {
        if let Some(a) = combatants.get_mut(&attacker) {
            a.wounds = a
                .wounds
                .saturating_sub(u8::try_from(drained).unwrap_or(u8::MAX));
        }
    }
    combatants.retain(|_, c| c.figures > 0);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

/// A resistance roll (CMB-25, T-090a): `1d10` on the battle's combat stream against the target's
/// resistance stat, the record's `resistance` as the base plus `modifiers` (a Charmed +30, a
/// Magic Immunity +30 and the like, supplied by the effect). Returns true when the roll fails.
/// Writes nothing but the die's stream position.
pub fn resist(tx: &mut Tx, battle: BattleId, resistance: u32, modifiers: &[Modifier]) -> bool {
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 0).expect("combat stats define once");
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(RESISTANCE_VS, RESIST_BASE, i64::from(resistance)));
    ctx.modifiers.extend(modifiers.iter().cloned());
    let value = rules.stat(RESISTANCE_VS, &ctx).to_int(Rounding::Trunc);
    roll_resist(tx, battle, value)
}

/// The registered resistance roll (`RESIST_RULE`, CMB-25, T-090c): rolls 1d10 on the battle's combat
/// stream against `resistance`, the value after the modifiers, and reports whether it fails.
pub fn roll_resist(tx: &mut Tx, battle: BattleId, resistance: i64) -> bool {
    let roll = tx.draw_die(COMBAT_STREAM, u64::from(battle.0), 10);
    mysteries_combat::resist_fails(roll, resistance)
}

/// The resistance modifiers of a content bonus list (CMB-25, T-090c). Each `(bonus, against)` pair
/// adds its bonus when `against` is empty (every attack) or names `attack`, the attacking realm's
/// ID. The caller passes the modifiers to `resist`; nothing is stored.
pub fn resist_modifiers<'a>(
    bonuses: impl IntoIterator<Item = (u32, &'a [String])>,
    attack: &str,
) -> Vec<Modifier> {
    bonuses
        .into_iter()
        .filter(|(_, against)| against.is_empty() || against.iter().any(|r| r == attack))
        .map(|(bonus, _)| flat(RESISTANCE_VS, RESIST_BONUS, i64::from(bonus)))
        .collect()
}

/// The record value `n` an ability carries on the unit's record, read from
/// `ruleset.unit_ability_values`. A record with no value gives 0.
fn ability_value(tx: &Tx, unit: UnitId, ability: &str) -> u32 {
    let s = tx.state();
    let base = s
        .units
        .get(&unit)
        .and_then(|u| u.c.get(s.ruleset().unit_type_key.as_str()))
        .and_then(|v| match v {
            Value::Text(record) => s
                .ruleset()
                .unit_ability_values
                .get(record.as_str())
                .and_then(|values| values.get(ability))
                .copied(),
            _ => None,
        })
        .unwrap_or(0);
    if ability == abilities::DEATH_TOUCH_ID
        && mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/death")
    {
        return base.max(3);
    }
    if ability == abilities::STONING_GAZE_ID
        && mysteries_core::items::unit_holds_power(s, unit, "core:itemPower/stoning")
    {
        return base.max(1);
    }
    base
}

/// The hits a Doom Gaze step deals before melee (CMB-10, design): the attacker's record value
/// `n` for Doom Gaze. Each hit ignores defence and takes no roll.
fn doom_gaze_hits(tx: &Tx, attacker: UnitId) -> u32 {
    ability_value(tx, attacker, abilities::DOOM_GAZE_ID)
}

/// The enemies of `attacker` on the field that touch it, in ID order (CMB-10, design). The
/// attacker's side is the one whose units include it; the other side is the enemy.
fn adjacent_foes(tx: &Tx, battle: BattleId, attacker: UnitId) -> Vec<UnitId> {
    let Some(b) = tx.state().battles.get(&battle) else {
        return Vec::new();
    };
    let Some(me) = b.combatants.get(&attacker) else {
        return Vec::new();
    };
    let Some(side) = b.sides.iter().position(|s| s.units.contains(&attacker)) else {
        return Vec::new();
    };
    let foes = &b.sides[1 - side].units;
    b.combatants
        .iter()
        .filter(|(id, c)| foes.contains(id) && mysteries_combat::adjacent(me.at, c.at))
        .map(|(id, _)| *id)
        .collect()
}

/// A gaze step before melee (CMB-10, T-203, T-816): each of the `figures` living figures of
/// `target` rolls a resistance at −`n`, where `n` is the attacker's value for `ability`. The
/// resistance is the target's resistance against the gaze's `realm` (`resistance_against`: record,
/// ability and enchantment bonuses, curses, plus the combat abilities' and experience level's
/// resistance, which -p2 moved inside). A failed roll kills that figure. Returns the
/// number of figures the gaze kills.
fn gaze_kills(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
    ability: &str,
    realm: &str,
    figures: u8,
) -> u32 {
    let n = ability_value(tx, attacker, ability);
    let value = combat_spells::resistance_against(tx.state(), target, realm, -i64::from(n));
    let mut kills = 0;
    for _ in 0..figures {
        if roll_resist(tx, battle, value) {
            kills += 1;
        }
    }
    kills
}

/// The realm Death Gaze resists in (T-816).
const DEATH_GAZE_REALM: &str = "core:realm/death";
/// The realm Stoning Gaze resists in (T-816).
const STONING_GAZE_REALM: &str = "core:realm/nature";

/// Whether `unit` holds `tag` in the battle's effect index.
fn holds(tx: &Tx, index: &EffectIndex, unit: UnitId, tag: TagId) -> bool {
    index.has_tag(tag, holder(tx, unit), &[]).unwrap_or(false)
}

/// The pre-melee steps of an attack, in order (CMB-10). Each runs only when the attacker holds
/// its tag.
fn pre_melee(
    tx: &mut Tx,
    index: &EffectIndex,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    if holds(tx, index, attacker, abilities::DOOM_GAZE) {
        let mut combatants = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?
            .combatants
            .clone();
        let hits = doom_gaze_hits(tx, attacker);
        if let Some(c) = combatants.get_mut(&target) {
            let hits_per_figure = effective_hits(tx.state(), battle, target);
            wound(&mut c.figures, &mut c.wounds, hits_per_figure, hits);
        }
        combatants.retain(|_, c| c.figures > 0);
        BattleWriter::new(tx, battle).set_combatants(combatants);
    }
    // The resistance gazes kill one figure per failed roll: `damage` of a figure's full hits.
    // Each gaze hits every adjacent enemy (CMB-10, design), not only the melee target. A victim
    // with the matching immunity is exempt from that gaze (CMB-10, T-270b).
    for (tag, ability, immunity, realm) in [
        (
            abilities::DEATH_GAZE,
            abilities::DEATH_GAZE_ID,
            abilities::DEATH_IMMUNITY,
            DEATH_GAZE_REALM,
        ),
        (
            abilities::STONING_GAZE,
            abilities::STONING_GAZE_ID,
            abilities::STONING_IMMUNITY,
            STONING_GAZE_REALM,
        ),
    ] {
        if !holds(tx, index, attacker, tag) {
            continue;
        }
        for victim in adjacent_foes(tx, battle, attacker) {
            if holds(tx, index, victim, immunity) {
                continue;
            }
            // An earlier gaze in this step may already have removed the victim.
            let Some(figures) = tx
                .state()
                .battles
                .get(&battle)
                .and_then(|b| b.combatants.get(&victim))
                .map(|c| c.figures)
            else {
                continue;
            };
            let kills = gaze_kills(tx, battle, attacker, victim, ability, realm, figures);

            let mut combatants = tx
                .state()
                .battles
                .get(&battle)
                .ok_or(Reject::UnknownBattle(battle.0))?
                .combatants
                .clone();
            let before = battle_damage::hits_left(tx.state(), battle, victim);
            if let Some(c) = combatants.get_mut(&victim) {
                let hits = effective_hits(tx.state(), battle, victim);
                wound(&mut c.figures, &mut c.wounds, hits, kills * u32::from(hits));
            }
            combatants.retain(|_, c| c.figures > 0);
            BattleWriter::new(tx, battle).set_combatants(combatants);
            if tag == abilities::STONING_GAZE {
                let kind = battle_damage::Kind::Irreversible;
                battle_damage::record(tx, battle, victim, before, kind);
            }
        }
    }
    if holds(tx, index, attacker, abilities::THROWN) {
        shot_hits(
            tx,
            index,
            (battle, attacker, target),
            abilities::THROWN_ID,
            Attack::Thrown,
            None,
            false,
        )?;
    }
    if holds(tx, index, attacker, abilities::BREATH) {
        shot_hits(
            tx,
            index,
            (battle, attacker, target),
            abilities::BREATH_ID,
            Attack::Magical,
            Some(Element::Fire),
            false,
        )?;
    }
    if holds(tx, index, attacker, abilities::LIGHTNING_BREATH) {
        shot_hits(
            tx,
            index,
            (battle, attacker, target),
            abilities::LIGHTNING_BREATH_ID,
            Attack::Magical,
            None,
            true,
        )?;
    }
    Ok(())
}

/// A shot before melee (CMB-10): the Thrown step (T-270) and the Breath steps (T-270c). Each
/// figure of `attacker` fires the record value `n` of `ability` at the target's defence. The shot
/// takes the base chances, the records' to-hit and to-block, the shooter's weapon grade to-hit,
/// its battle modifiers and experience level, and the target's battle defence (walls, enchantments,
/// level, grade) and immunities (`attack` says which count, T-816). There is no range penalty and
/// no counter-attack; melee follows as usual. `piercing` (Lightning Breath) halves the target's
/// defence, rounded down, before its blocks are rolled.
fn shot_hits(
    tx: &mut Tx,
    index: &EffectIndex,
    (battle, attacker, target): (BattleId, UnitId, UnitId),
    ability: &str,
    attack: Attack,
    element: Option<Element>,
    piercing: bool,
) -> Result<(), Reject> {
    let strength = ability_value(tx, attacker, ability);
    if strength == 0 {
        return Ok(());
    }
    let strength = u8::try_from(strength).unwrap_or(u8::MAX);
    let (base, floor, a, d) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let a = *b
            .combatants
            .get(&attacker)
            .ok_or(Reject::NotYourUnit(attacker.0))?;
        let d = *b
            .combatants
            .get(&target)
            .ok_or(Reject::NotAnEnemy(target.0))?;
        (
            s.ruleset().combat_base_chance,
            s.ruleset().combat_min_chance,
            a,
            d,
        )
    };
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).expect("combat stats define once");
    let grade = grade_of(tx.state(), attacker);
    // The shooter's battle modifiers (enchantments, items) and experience level add to its
    // to-hit (T-816). The shooter is the attacker: no flyer wall bonus to read here.
    let mut extra = battle_modifiers(tx.state(), battle, attacker, index, false);
    if let Some((label, lv)) = level_of(tx.state(), attacker) {
        if lv.to_hit != 0 {
            extra.push(flat(TO_HIT, label, lv.to_hit));
        }
    }
    let bonus = bonus_of(tx.state().ruleset().weapon.as_ref(), grade);
    if grade > 0 && bonus.to_hit != 0 {
        extra.push(flat(TO_HIT, grade_label(grade), bonus.to_hit));
    }
    // The record's to-hit is in core points (+1 = +10%), so it scales by 10 (-p2).
    if a.to_hit > 0 {
        extra.push(flat(TO_HIT, UNIT_TO_HIT, i64::from(a.to_hit) * 10));
    }
    let (mut target_defence, mut block_extra) = shot_target(
        tx.state(),
        &rules,
        index,
        battle,
        target,
        d,
        weapon_is_magic(tx.state(), attacker),
        attack,
        element,
        fights_in_air(tx.state(), index, attacker),
    );
    target_defence = target_defence
        .saturating_add(crate::battle_enchant::defense_bonus_vs(
            tx.state(),
            target,
            crate::battle_enchant::realm_of(tx.state(), attacker),
            element,
        ))
        .saturating_add(crate::battle_enchant::ranged_magic_defense_bonus_vs(
            tx.state(),
            target,
            crate::battle_enchant::realm_of(tx.state(), attacker),
            attack == Attack::Magical,
        ));
    if crate::battle_enchant::has_unit_enchant(
        tx.state(),
        attacker,
        crate::battle_enchant::ELDRITCH_WEAPON_SPELL,
    ) {
        block_extra.push(flat(
            TO_BLOCK,
            crate::battle_enchant::BATTLE_ENCHANT_LABEL,
            -10,
        ));
    }
    let to_hit = chance(&rules, TO_HIT, base, &extra);
    let to_block = chance(&rules, TO_BLOCK, base, &block_extra);
    let key = u64::from(battle.0);
    let mut damage = {
        let mut die = || tx.draw_die(COMBAT_STREAM, key, 10);
        let mut total = 0u32;
        let defence = if piercing {
            target_defence / 2
        } else {
            target_defence
        };
        for _ in 0..a.figures {
            total += figure_strike(strength, defence, to_hit, to_block, &mut die).damage();
        }
        total
    };
    if damage > 0
        && crate::battle_enchant::blur_active(tx.state(), battle, target)
        && tx.draw_die(COMBAT_STREAM, key, 10) == 1
    {
        damage = 0;
    }
    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    let drains = drains_undead(tx, index, attacker, target);
    let before = battle_damage::hits_left(tx.state(), battle, target);
    if let Some(c) = combatants.get_mut(&target) {
        let hits = effective_hits(tx.state(), battle, target);
        wound(&mut c.figures, &mut c.wounds, hits, damage);
    }
    combatants.retain(|_, c| c.figures > 0);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    if drains {
        battle_damage::record(tx, battle, target, before, battle_damage::Kind::Drain);
    }
    Ok(())
}

/// The city battle constants of `ruleConstants` (CMB-12, CMB-20, T-088): the block's origin and
/// size, the defence bonuses and the breach chance. The walls building is the caller's.
pub fn city_battle_from_values(
    values: &BTreeMap<String, i64>,
    walls: String,
) -> Result<CityBattle, MissingBattleConstant> {
    let get = |key: &'static str| values.get(key).copied().ok_or(MissingBattleConstant(key));
    let byte = |key: &'static str| u8::try_from(get(key)?).map_err(|_| MissingBattleConstant(key));
    Ok(CityBattle {
        block_x: byte("battleCityX")?,
        block_y: byte("battleCityY")?,
        block_size: byte("battleCitySize")?,
        walls,
        wall_defence: byte("battleWallDefence")?,
        city_defence: byte("battleCityDefence")?,
        breach_pct: u32::try_from(get("battleWallBreachPct")?)
            .map_err(|_| MissingBattleConstant("battleWallBreachPct"))?,
        breach_ranged_pct: u32::try_from(get("battleWallBreachRangedPct")?)
            .map_err(|_| MissingBattleConstant("battleWallBreachRangedPct"))?,
    })
}

/// A `ruleConstants` key the city battle needs and the table lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingBattleConstant(pub &'static str);

/// Installs the city battle constants on a game's state (T-088). Without them no field has a
/// city block or walls, and no wall can be breached.
pub fn install_city_battles(state: &mut GameState, city: CityBattle) {
    state.battle_rules_mut().set_city(Some(city));
}

/// `combat.deploy` (CMB-21, design): the full deployment rule. Melee units front, ranged units
/// behind, the ranged units with the best melee moved forward past five ranged units, and defenders
/// placed in the centre skipping walls. It is pure geometry over the arguments (see `mysteries_combat`).
pub fn deployment(field: &Field, side: u8, units: &[Deployee]) -> Option<Vec<Cell>> {
    arrange(field, side, units)
}

/// `combat.battlefield` (CMB-12, CMB-20, T-088): the contested tile's field, with a walled city
/// block when the battle is a city battle and the city has the walls building. The block's edge
/// cells are walls; its inside is the tile's terrain. Writes nothing.
pub fn battlefield(tx: &Tx, site: TileRef, kind: BattleKind) -> Result<Field, Reject> {
    let mut field = overland_field(tx, site)?;
    let s = tx.state();
    let Some(city) = s.battle_rules().city() else {
        return Ok(field);
    };
    if kind != BattleKind::City {
        return Ok(field);
    }
    let Some(id) = conquest::city_at(s, site) else {
        return Ok(field);
    };
    if !buildings_of(s, id.0).contains(&city.walls) {
        return Ok(field);
    }
    let size = city.block_size;
    for dy in 0..size {
        for dx in 0..size {
            let edge = dx == 0 || dy == 0 || dx + 1 == size || dy + 1 == size;
            if edge {
                let cell = Cell {
                    x: city.block_x.saturating_add(dx),
                    y: city.block_y.saturating_add(dy),
                };
                field.set_wall(cell, true);
                // CMB-12, T-816a: place a gate at the midpoint of each wall edge so defenders
                // have a passage. The gate is on the wall section the defenders can pass through.
                let mid = size / 2;
                if (dx == mid && (dy == 0 || dy + 1 == size))
                    || (dy == mid && (dx == 0 || dx + 1 == size))
                {
                    field.set_gate(cell, true);
                }
            }
        }
    }
    Ok(field)
}

/// `combat.act.breach` (CMB-12, T-088): `unit` attacks the wall on `cell`. It needs the Wall
/// Crusher ability and the city battle constants. The breach roll is one `1d10` on the battle's
/// combat stream; it clears the wall when it succeeds (`breach_pct` in percent, about 50).
pub fn breach(tx: &mut Tx, battle: BattleId, unit: UnitId, cell: Cell) -> Result<(), Reject> {
    let Some(pct) = tx.state().battle_rules().city().map(|c| c.breach_pct) else {
        return Err(Reject::CannotBreach(unit.0));
    };
    let index = abilities::battle_index(tx.state(), battle);
    let able = index
        .has_tag(abilities::WALL_CRUSHER, holder(tx, unit), &[])
        .unwrap_or(false);
    if !able {
        return Err(Reject::CannotBreach(unit.0));
    }
    let key = u64::from(battle.0);
    let roll = tx.draw_die(COMBAT_STREAM, key, 10);
    if !mysteries_combat::succeeds(roll, pct) {
        return Ok(());
    }
    let mut field = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .field
        .clone();
    field.set_wall(cell, false);
    BattleWriter::new(tx, battle).set_field(field);
    Ok(())
}

/// A ranged Wall Crusher breach (CMB-12, T-816a): when a ranged shot kills a unit, the shot may
/// also clear an adjacent wall section of the target's cell. It needs the Wall Crusher ability and
/// the city battle constants; the breach roll is one `1d10` on the battle's combat stream and
/// succeeds at `breach_ranged_pct` percent (about 25). Returns `true` when a wall was cleared.
fn ranged_breach(tx: &mut Tx, battle: BattleId, attacker: UnitId, cell: Cell) -> bool {
    let Some(pct) = tx
        .state()
        .battle_rules()
        .city()
        .map(|c| c.breach_ranged_pct)
    else {
        return false;
    };
    let index = abilities::battle_index(tx.state(), battle);
    let able = index
        .has_tag(abilities::WALL_CRUSHER, holder(tx, attacker), &[])
        .unwrap_or(false);
    if !able {
        return false;
    }
    let field = tx.state().battles.get(&battle).map(|b| b.field.clone());
    let Some(field) = field else {
        return false;
    };
    // Find an adjacent wall section to breach.
    let wall_cell = [
        (cell.x.wrapping_sub(1), cell.y),
        (cell.x + 1, cell.y),
        (cell.x, cell.y.wrapping_sub(1)),
        (cell.x, cell.y + 1),
    ]
    .iter()
    .map(|&(x, y)| Cell { x, y })
    .find(|c| field.contains(*c) && field.wall_at(*c));
    let Some(wall_cell) = wall_cell else {
        return false;
    };
    let key = u64::from(battle.0);
    let roll = tx.draw_die(COMBAT_STREAM, key, 10);
    if !mysteries_combat::succeeds(roll, pct) {
        return false;
    }
    let mut field = field;
    field.set_wall(wall_cell, false);
    BattleWriter::new(tx, battle).set_field(field);
    true
}

/// The ranged penalty in percent for a shot over `distance` cells (CMB-23, T-089): 10 per full 3
/// cells, and no more than 10 with Long Range. It is the stat `combat.rangePenalty`.
pub fn range_penalty(rules: &Rules, distance: u8, long_range: bool) -> u32 {
    let pct = 10 * i64::from(distance / 3);
    let mut ctx = StatCtx::default();
    if pct > 0 {
        ctx.modifiers.push(flat(RANGE_PENALTY, RANGE_BASE, pct));
    }
    if long_range && pct > 10 {
        ctx.modifiers
            .push(flat(RANGE_PENALTY, LONG_RANGE_CAP, 10 - pct));
    }
    u32::try_from(rules.stat(RANGE_PENALTY, &ctx).to_int(Rounding::Trunc)).unwrap_or(0)
}

/// Half points a ranged attack removes from movement: 10 MP (CMB-06).
pub const RANGED_MOVE_COST: u16 = 20;

/// `combat.actionCost` (CMB-06, T-089a): melee uses half the unit's full movement, rounded up; a
/// cast uses all the movement left; a ranged attack removes 10 MP. Half points throughout.
pub fn action_cost(kind: mysteries_core::battle::ActionKind, moves: u16, full: u16) -> u16 {
    use mysteries_core::battle::ActionKind;
    match kind {
        ActionKind::Melee => full.div_ceil(2),
        ActionKind::Ranged => RANGED_MOVE_COST,
        ActionKind::Cast => moves,
    }
}

/// `combat.act.ranged` (CMB-09, CMB-23, T-089): `attacker` shoots `target`. Each figure of the
/// attacker rolls its ranged strength (the `combat.ranged` component) against the target's
/// defence. A missile or boulder shot loses the range penalty to-hit; a magic shot has none. The
/// shot was spent by the act (`Combatant::ammo`). The breach-style roll is from the battle's combat
/// stream.
pub fn ranged(
    tx: &mut Tx,
    battle: BattleId,
    attacker: UnitId,
    target: UnitId,
) -> Result<(), Reject> {
    let index = abilities::battle_index(tx.state(), battle);
    // A Wall of Darkness hides the city from attackers outside it (T-812c).
    if crate::battle_enchant::dark_wall_blocks(tx.state(), battle, attacker, target) {
        return Err(Reject::NotAnEnemy(target.0));
    }
    // An invisible target cannot be shot without True Sight or Illusion Immunity (CMB-11).
    if hidden_from(tx, &index, attacker, target) {
        return Err(Reject::NotAnEnemy(target.0));
    }
    let (base, floor, a, d) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let a = *b
            .combatants
            .get(&attacker)
            .ok_or(Reject::NotYourUnit(attacker.0))?;
        let d = *b
            .combatants
            .get(&target)
            .ok_or(Reject::NotAnEnemy(target.0))?;
        (
            s.ruleset().combat_base_chance,
            s.ruleset().combat_min_chance,
            a,
            d,
        )
    };
    let target_cell = d.at;
    let (strength, magic) = {
        let row = tx
            .state()
            .units
            .get(&attacker)
            .ok_or(Reject::UnknownUnit(attacker.0))?;
        let typed = record_profile(tx.state().ruleset(), row);
        let strength = ranged_strength(row, typed);
        (
            strength,
            matches!(row.c.get(MAGIC_RANGED), Some(Value::Bool(true)))
                || typed.is_some_and(|p| p.ranged_magic),
        )
    };
    let long = index
        .has_tag(abilities::LONG_RANGE, holder(tx, attacker), &[])
        .unwrap_or(false);
    let thrown = index
        .has_tag(abilities::THROWN, holder(tx, attacker), &[])
        .unwrap_or(false);
    let strength = if thrown {
        crate::combat_effects::thrown_strength_after_weakness(tx.state(), attacker, strength)
    } else {
        strength
    };
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).expect("combat stats define once");
    let distance = mysteries_combat::distance(a.at, d.at);
    let extra = ranged_to_hit_modifiers(
        tx.state(),
        &rules,
        &index,
        battle,
        attacker,
        a.to_hit,
        distance,
        strength,
        magic,
        long,
    );
    // What the target's walls, enchantments, level, grade and immunities make of the shot (T-816).
    let attack = if magic {
        Attack::Magical
    } else if thrown {
        Attack::Thrown
    } else {
        Attack::Missile
    };
    let (mut target_defence, mut block_extra) = shot_target(
        tx.state(),
        &rules,
        &index,
        battle,
        target,
        d,
        weapon_is_magic(tx.state(), attacker),
        attack,
        // A magic shot carries no element (-p3): elemental immunities do not shield it.
        None,
        fights_in_air(tx.state(), &index, attacker),
    );
    target_defence = target_defence
        .saturating_add(crate::battle_enchant::defense_bonus_vs(
            tx.state(),
            target,
            crate::battle_enchant::realm_of(tx.state(), attacker),
            None,
        ))
        .saturating_add(crate::battle_enchant::ranged_magic_defense_bonus_vs(
            tx.state(),
            target,
            crate::battle_enchant::realm_of(tx.state(), attacker),
            attack == Attack::Magical,
        ));
    if crate::battle_enchant::has_unit_enchant(
        tx.state(),
        attacker,
        crate::battle_enchant::ELDRITCH_WEAPON_SPELL,
    ) {
        block_extra.push(flat(
            TO_BLOCK,
            crate::battle_enchant::BATTLE_ENCHANT_LABEL,
            -10,
        ));
    }
    // Armour Piercing (T-817b): the shooter halves the target's defence on a ranged shot too,
    // after the immunity floors and Large Shield so it pierces them. Integer truncation.
    let target_defence = if held(tx.state(), &index, attacker, abilities::ARMOUR_PIERCING) {
        target_defence / 2
    } else {
        target_defence
    };
    let ranged = shot_strength_ctx(tx.state(), Some(battle), attacker, strength, magic, &extra);
    let strength =
        u8::try_from(rules.stat(UNIT_RANGED, &ranged).to_int(Rounding::Trunc)).unwrap_or(u8::MAX);
    let to_hit = chance(&rules, TO_HIT, base, &extra);
    let to_block = chance(&rules, TO_BLOCK, base, &block_extra);
    let key = u64::from(battle.0);
    let mut damage = {
        let mut die = || tx.draw_die(COMBAT_STREAM, key, 10);
        let mut total = 0u32;
        for _ in 0..a.figures {
            total += figure_strike(strength, target_defence, to_hit, to_block, &mut die).damage();
        }
        total
    };
    if damage > 0
        && crate::battle_enchant::blur_active(tx.state(), battle, target)
        && tx.draw_die(COMBAT_STREAM, key, 10) == 1
    {
        damage = 0;
    }
    let mut combatants = tx
        .state()
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?
        .combatants
        .clone();
    let drains = drains_undead(tx, &index, attacker, target);
    let before = battle_damage::hits_left(tx.state(), battle, target);
    if let Some(c) = combatants.get_mut(&target) {
        let hits = effective_hits(tx.state(), battle, target);
        wound(&mut c.figures, &mut c.wounds, hits, damage);
    }
    let killed = combatants.get(&target).is_none_or(|c| c.figures == 0);
    combatants.retain(|_, c| c.figures > 0);
    BattleWriter::new(tx, battle).set_combatants(combatants);
    if drains {
        battle_damage::record(tx, battle, target, before, battle_damage::Kind::Drain);
    }
    // A ranged Wall Crusher shot that kills its target may also breach an adjacent wall section
    // (CMB-12, T-816a).
    if killed {
        ranged_breach(tx, battle, attacker, target_cell);
    }
    Ok(())
}

/// `combat.end` (CMB-05, CMB-18, CMB-26; design, design). The side with no living unit has
/// lost. Each surviving unit of the battle keeps its figures and wounds on the unit; each unit that
/// fell leaves the units. The winner's surviving normal units gain `xpPerKill` for every enemy unit
/// killed, held at `xpNormalCap` (heroes at `xpHeroCap`) as it is awarded (UNT-04; design). The
/// results event lists the losses, the experience actually granted, and fame and gold at zero
/// (T-072, T-092). When the guardians of an encounter site fall (side 0 has no wizard, T-063a), the site
/// is cleared and its record paid to the attacker. The core removes the battle record and its
/// stream after this returns.
pub fn end_battle(
    tx: &mut Tx,
    battle: BattleId,
    winner: u8,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let won = usize::from(winner);
    restore_bound_units(tx, battle, won)?;
    // Everything the write-back needs, read before the first write.
    let (
        site,
        winner_wizard,
        side_wizards,
        losses,
        per_kill,
        caps,
        stand,
        guardians_fell,
        summoned,
        casualties,
    ) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let mut losses = [0u32; 2];
        let mut casualties: [Vec<String>; 2] = [Vec::new(), Vec::new()];
        let mut stand = Vec::new();
        let mut summoned = Vec::new();
        for (side, slot) in losses.iter_mut().enumerate() {
            for unit in &b.sides[side].units {
                // A unit summoned into the battle is not a loss and is removed below (T-710).
                if s.units
                    .get(unit)
                    .is_some_and(|u| u.c.contains_key(BATTLE_SUMMON))
                {
                    summoned.push(*unit);
                    continue;
                }
                let live = standing(b, *unit);
                if !live {
                    *slot += 1;
                    // The record ID, so the results can name what fell (T-858).
                    let key = s.ruleset().unit_type_key.as_str();
                    if let Some(Value::Text(t)) = s.units.get(unit).and_then(|u| u.c.get(key)) {
                        casualties[side].push(t.clone());
                    }
                }
                stand.push((*unit, side, live.then(|| b.combatants[unit])));
            }
        }
        (
            b.site,
            b.sides[won].wizard,
            [b.sides[0].wizard, b.sides[1].wizard],
            losses,
            s.ruleset().xp_per_kill,
            (s.ruleset().xp_normal_cap, s.ruleset().xp_hero_cap),
            stand,
            b.sides[0].wizard.is_none() && won == 1,
            summoned,
            casualties,
        )
    };
    let gained = losses[1 - won].saturating_mul(per_kill);
    // Units that hold Regeneration, read before the enchantments leave and from the units
    // themselves, since a unit that fell is no longer in the battle's index (T-816).
    let regenerating: Vec<UnitId> = {
        let s = tx.state();
        stand
            .iter()
            .filter(|(unit, _, _)| {
                s.units
                    .get(unit)
                    .is_some_and(|row| crate::healing::regenerates(s, *unit, row))
            })
            .map(|(unit, _, _)| *unit)
            .collect()
    };
    let strategic = mysteries_core::battle::is_strategic(tx.state(), battle);
    // How each fallen unit fell (CMB-18), read while the battle's enchantments still apply.
    let fallen_to: BTreeMap<UnitId, battle_damage::Fate> = stand
        .iter()
        .filter(|(_, _, live)| live.is_none())
        .map(|(unit, _, _)| (*unit, battle_damage::fate(tx.state(), battle, *unit)))
        .collect();
    clear_combat_enchantments(tx, site, &stand, &summoned);
    for unit in summoned {
        mysteries_core::transport::lose(tx, unit);
    }

    // Undead (CMB-18). The drained enemies rise as themselves, as many as the winner's stack has
    // room for. The winner's raise effect then takes the enemy normal units that died otherwise,
    // read before they leave the units.
    let mut room = usize::from(tx.state().ruleset().max_stack);
    let mut rising: Vec<UnitId> = Vec::new();
    if let Some(wizard) = winner_wizard {
        let s = tx.state();
        // The winner's surviving side and its other units already on the site.
        let mut stack: BTreeSet<UnitId> = stand
            .iter()
            .filter(|(_, side, live)| *side == won && live.is_some())
            .map(|(unit, _, _)| *unit)
            .collect();
        stack.extend(
            s.units
                .iter()
                .filter(|(id, u)| {
                    u.owner == Some(wizard)
                        && mysteries_core::units::tile_of(u) == site
                        && !fallen_to.contains_key(id)
                })
                .map(|(id, _)| *id),
        );
        room = room.saturating_sub(stack.len());
        rising = fallen_to
            .iter()
            .filter(|(unit, fate)| {
                **fate == battle_damage::Fate::Drained && battle_damage::can_rise(s, **unit, wizard)
            })
            .map(|(unit, _)| *unit)
            .take(room)
            .collect();
        room -= rising.len();
    }
    let raised = raise_undead(tx.state(), winner_wizard, &stand, won, &fallen_to)
        .map(|(unit, at, count)| (unit, at, count.min(u32::try_from(room).unwrap_or(u32::MAX))));

    // Battle fame (CMB-19, CMB-27), read before the dead leave the units.
    let loser_wizard = tx
        .state()
        .battles
        .get(&battle)
        .and_then(|b| b.sides[1 - won].wizard);
    let (fame_changes, fame_gain) =
        battle_fame(tx.state(), &stand, won, winner_wizard, loser_wizard);
    for (wizard, delta) in fame_changes {
        let fame = tx.state().wizards.get(&wizard).map_or(0, |w| w.fame);
        mysteries_core::state::WizardWriter::new(tx, wizard)
            .set_fame(fame.saturating_add(delta).max(0));
    }

    let mut experience = Vec::new();
    let mut item_events = Vec::new();
    // An ocean battle's escort rescue and drowning cleanup (CMB-14, design): the passengers of
    // a ship that fell board a surviving escort ship when there is room; the rest drown, and a
    // drowned hero is marked dead with its items destroyed before the ship is removed below.
    {
        let mut drowning: Vec<UnitId> = Vec::new();
        for (unit, ship_side, _) in stand.iter().filter(|(_, _, live)| live.is_none()) {
            if !mysteries_core::transport::is_ship(tx.state(), *unit) {
                continue;
            }
            let escorts: Vec<UnitId> = stand
                .iter()
                .filter(|(_, s, live)| *s == *ship_side && live.is_some())
                .map(|(u, _, _)| *u)
                .filter(|u| mysteries_core::transport::is_ship(tx.state(), *u))
                .collect();
            for passenger in mysteries_core::transport::passengers(tx.state(), *unit) {
                let survives = tx.state().units.get(&passenger).is_some_and(|u| {
                    mysteries_core::transport::survives_sinking(tx.state(), passenger, u)
                });
                if survives {
                    continue;
                }
                let mut placed = false;
                for &escort in &escorts {
                    if mysteries_core::transport::check_room(tx.state(), escort, 1).is_ok() {
                        let points = tx.state().units.get(&escort).map_or(0, |u| u.moves_left);
                        let mut writer = UnitWriter::new(tx, passenger);
                        writer.set_component(
                            mysteries_core::transport::TRANSPORT.into(),
                            Value::Int(i64::from(escort.0)),
                        );
                        writer.set_moves_left(points);
                        placed = true;
                        break;
                    }
                }
                if !placed {
                    drowning.push(passenger);
                }
            }
        }
        for hero in &drowning {
            if tx
                .state()
                .units
                .get(hero)
                .is_some_and(|u| u.c.contains_key(HERO))
            {
                crate::offers::mark_hero_dead(tx, *hero);
                item_events.extend(crate::heroes::drop_items(tx, *hero, None)?);
            }
        }
    }
    let mut affected_tiles = alloc::vec![site];
    let fighters = stand.clone();
    for (unit, side, live) in stand {
        // A unit a sinking ship already removed earns no experience and writes nothing (T-969).
        if tx.state().units.get(&unit).is_none() {
            continue;
        }
        let Some(c) = live else {
            if let (true, Some(wizard)) = (rising.contains(&unit), winner_wizard) {
                // A creature gains no more experience as undead; a normal unit takes this
                // battle's share with it.
                let normal = tx.state().units.get(&unit).is_some_and(|u| {
                    !u.c.contains_key(SUMMONED) && !u.c.contains_key(crate::experience::NO_XP)
                }) && crate::battle_enchant::realm_of(tx.state(), unit).is_none();
                if normal && gained > 0 {
                    let xp = match tx
                        .state()
                        .units
                        .get(&unit)
                        .and_then(|u| u.c.get(EXPERIENCE))
                    {
                        Some(Value::Int(n)) => *n,
                        _ => 0,
                    };
                    let next = xp
                        .saturating_add(i64::from(gained))
                        .min(caps.0.unwrap_or(i64::MAX));
                    if next > xp {
                        UnitWriter::new(tx, unit)
                            .set_component(EXPERIENCE.to_string(), Value::Int(next));
                        experience.push((unit.0, u32::try_from(next - xp).unwrap_or(u32::MAX)));
                    }
                }
                battle_damage::rise(tx, unit, wizard, site);
                continue;
            }
            // A regenerating unit of the winner that fell stands up again with its wounds healed
            // (T-816, spec: Regeneration revives after a won battle).
            // Drain and irreversible damage do not regenerate.
            if side == won
                && regenerating.contains(&unit)
                && fallen_to.get(&unit) == Some(&battle_damage::Fate::Dead)
            {
                let most = max_figures(tx.state(), unit);
                let mut writer = UnitWriter::new(tx, unit);
                writer.set_component(FIGURES_KEY.to_string(), Value::Int(i64::from(most)));
                writer.set_component(WOUNDS_KEY.to_string(), Value::Int(0));
                writer.remove_component(CHARGES_USED);
                writer.remove_component(CREATURE_SUMMONS_USED);
                writer.remove_component(crate::combat_effects::RETAINED_BATTLE_ABILITIES);
                writer.remove_component(crate::combat_effects::WARP_CREATURE_KEY);
                writer.remove_component(combat_spells::WEB_HP);
                writer.remove_component(combat_spells::MUD_HELD);
                continue;
            }
            // A fallen hero is gone for good: it is never offered to its owner again (HER-06,
            // HER-09, T-079b).
            crate::offers::mark_hero_dead(tx, unit);
            // A fallen hero's items go to the winner, or are destroyed (HER-06, T-078a1).
            // A strategic battle moves no hero items (CMB-30): they are destroyed, not won.
            let destroyed = tx
                .state()
                .units
                .get(&unit)
                .is_some_and(|u| u.c.contains_key(combat_spells::ITEMS_DESTROYED));
            let items_to = if strategic || destroyed {
                None
            } else {
                winner_wizard
            };
            item_events.extend(crate::heroes::drop_items(tx, unit, items_to)?);
            if let Some(tile) = tx
                .state()
                .units
                .get(&unit)
                .map(mysteries_core::units::tile_of)
            {
                if !affected_tiles.contains(&tile) {
                    affected_tiles.push(tile);
                }
            }
            mysteries_core::transport::lose(tx, unit);
            continue;
        };
        let (no_xp, hero, xp) = {
            let row = tx.state().units.get(&unit);
            // Summoned units and guardians (no owner) gain no experience.
            let no_xp = row.is_some_and(|u| u.c.contains_key(SUMMONED) || u.owner.is_none());
            let hero = row.is_some_and(|u| u.c.contains_key(HERO));
            let xp = match row.and_then(|u| u.c.get(EXPERIENCE)) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            (no_xp, hero, xp)
        };
        // A regenerating survivor is healed in full after the battle, its lost figures back (T-816,
        // standard).
        let (figures, wounds) = if regenerating.contains(&unit) {
            (max_figures(tx.state(), unit).max(c.figures), 0)
        } else {
            (c.figures, i64::from(c.wounds))
        };
        let mut writer = UnitWriter::new(tx, unit);
        writer.set_component(FIGURES_KEY.to_string(), Value::Int(i64::from(figures)));
        writer.set_component(WOUNDS_KEY.to_string(), Value::Int(wounds));
        writer.remove_component(CHARGES_USED);
        writer.remove_component(CREATURE_SUMMONS_USED);
        writer.remove_component(crate::combat_effects::RETAINED_BATTLE_ABILITIES);
        writer.remove_component(crate::combat_effects::WARP_CREATURE_KEY);
        writer.remove_component(combat_spells::WEB_HP);
        writer.remove_component(combat_spells::MUD_HELD);
        if side == won && gained > 0 && !no_xp {
            // The cap applies as the XP is awarded; a unit already at or above it gains nothing.
            let (normal_cap, hero_cap) = caps;
            let cap = (if hero { hero_cap } else { normal_cap }).unwrap_or(i64::MAX);
            let next = xp.saturating_add(i64::from(gained)).min(cap);
            if next > xp {
                writer.set_component(EXPERIENCE.to_string(), Value::Int(next));
                experience.push((unit.0, u32::try_from(next - xp).unwrap_or(u32::MAX)));
            }
        }
    }

    for (unit, _, _) in &fighters {
        battle_damage::clear(tx, *unit);
    }

    for tile in affected_tiles {
        item_events.extend(mysteries_core::enchant::drown_unsupported_on_water_at(
            tx, tile, false,
        ));
    }

    if let (Some(wizard), Some((unit_type, at, count))) = (winner_wizard, raised) {
        crate::heroes::raise_undead(tx, wizard, &unit_type, at, count);
    }

    let (site_gold, site_mana, site_items) =
        if let (true, Some(wizard)) = (guardians_fell, winner_wizard) {
            encounter_sites::clear(tx, site, wizard)?;
            encounter_sites::cleared_rewards(tx.state(), site)
                .into_iter()
                .fold((0u64, 0u64, 0u32), |(g, m, it), r| match r {
                    crate::encounter::Reward::Gold(x) => (g.saturating_add(x), m, it),
                    crate::encounter::Reward::Mana(x) => (g, m.saturating_add(x), it),
                    crate::encounter::Reward::Item(_) => (g, m, it.saturating_add(1)),
                    _ => (g, m, it),
                })
        } else {
            (0, 0, 0)
        };

    for wizard in side_wizards.into_iter().flatten() {
        mysteries_core::units::stamp_wizard(tx, wizard)?;
    }

    item_events.push((
        EventKind::BattleEnded {
            battle: battle.0,
            winner: winner_wizard.map(|w| w.0),
            losses,
            casualties,
            experience,
            fame: fame_gain,
            gold: u32::try_from(site_gold).unwrap_or(u32::MAX),
            mana: u32::try_from(site_mana).unwrap_or(u32::MAX),
            items: site_items,
        },
        Visibility::Tile {
            plane: site.plane,
            x: site.x,
            y: site.y,
        },
    ));
    Ok(item_events)
}

/// Returns mind-controlled (`Possession` / `Creature Binding`) units to their original battle side
/// when the battle ends. A surviving defender whose side lost scatters to a free neighbouring
/// tile (or is lost if none exists or it has no owner) so it never remains co-located with the
/// advancing winner.
fn restore_bound_units(tx: &mut Tx, battle: BattleId, won: usize) -> Result<(), Reject> {
    let (site, mut sides, mut combatants, switched) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let mut switched = Vec::new();
        for (side, battle_side) in b.sides.iter().enumerate() {
            let side_wizard = battle_side.wizard;
            for &unit in &battle_side.units {
                let Some(row) = s.units.get(&unit) else {
                    continue;
                };
                if !row.c.contains_key(BATTLE_SUMMON) && row.owner != side_wizard {
                    switched.push((unit, side));
                }
            }
        }
        (b.site, b.sides.clone(), b.combatants.clone(), switched)
    };
    if switched.is_empty() {
        return Ok(());
    }
    for &(unit, side) in &switched {
        sides[side].units.retain(|u| *u != unit);
        sides[1 - side].units.push(unit);
    }
    sides[0].units.sort();
    sides[1].units.sort();
    BattleWriter::new(tx, battle).set_sides(sides);

    let mut combatants_dirty = false;
    for &(unit, side) in &switched {
        let orig_side = 1 - side;
        if orig_side == 0 && won == 1 && combatants.get(&unit).is_some_and(|c| c.figures > 0) {
            let owner = tx.state().units.get(&unit).and_then(|u| u.owner);
            match owner.and_then(|w| scatter_tile(tx.state(), w, unit, site)) {
                Some(to) => {
                    mysteries_core::units::teleport(tx, unit, to);
                    UnitWriter::new(tx, unit)
                        .remove_component(mysteries_core::transport::TRANSPORT);
                }
                None => {
                    if let Some(c) = combatants.get_mut(&unit) {
                        battle_damage::clear(tx, unit);
                        c.figures = 0;
                        combatants_dirty = true;
                    }
                }
            }
        }
    }
    if combatants_dirty {
        BattleWriter::new(tx, battle).set_combatants(combatants);
    }
    Ok(())
}

/// The battle's fame changes (CMB-27, ECO-14, T-092a1): the winner gains 1 when at least `kills`
/// enemy units died, and 1 more when a dead enemy unit's record costs `expensive_cost` or more; in
/// a battle with that many kills a loser whose fame is above `loser_above` loses 1. Each hero
/// lost costs its owner `(level + 1) / 2`, the level being the hero level index its XP reaches.
/// Returns the change per wizard (the floor of 0 is applied where it is written) and the winner's
/// gain, which the results event reports. Summoned units are not in `stand`, so they do not count.
fn battle_fame(
    s: &GameState,
    stand: &[(UnitId, usize, Option<mysteries_combat::Combatant>)],
    won: usize,
    winner: Option<WizardId>,
    loser: Option<WizardId>,
) -> (Vec<(WizardId, i64)>, u32) {
    let Some(rules) = s.ruleset().battle_fame.as_ref() else {
        return (Vec::new(), 0);
    };
    let mut changes: BTreeMap<WizardId, i64> = BTreeMap::new();
    let mut kills = 0u32;
    let mut expensive = false;
    for (unit, side, _) in stand.iter().filter(|(_, _, live)| live.is_none()) {
        let Some(row) = s.units.get(unit) else {
            continue;
        };
        if *side != won {
            kills += 1;
            let cost = match row.c.get(UNIT_TYPE) {
                Some(Value::Text(t)) => s.ruleset().unit_costs.get(t).copied().unwrap_or(0),
                _ => 0,
            };
            expensive |= cost >= rules.expensive_cost;
        }
        if row.c.contains_key(HERO) {
            if let Some(owner) = row.owner {
                let xp = match row.c.get(EXPERIENCE) {
                    Some(Value::Int(n)) => *n,
                    _ => 0,
                };
                let level = rules.hero_levels.iter().filter(|t| xp >= **t).count() as i64;
                *changes.entry(owner).or_insert(0) -= (level + 1) / 2;
            }
        }
    }
    let mut gain = 0u32;
    if kills >= rules.kills {
        gain += 1;
        if let Some(l) = loser {
            if s.wizards
                .get(&l)
                .is_some_and(|w| w.fame > rules.loser_above)
            {
                *changes.entry(l).or_insert(0) -= 1;
            }
        }
    }
    if expensive {
        gain += 1;
    }
    let reported_gain = if winner.is_some() {
        if gain > 0 {
            if let Some(w) = winner {
                *changes.entry(w).or_insert(0) += i64::from(gain);
            }
        }
        gain
    } else {
        0
    };
    (changes.into_iter().collect(), reported_gain)
}

/// The rule `combat.retreat` (CMB-04, T-092b): the units of `side` flee. Each standing unit that is
/// not shielded rolls its survival on the battle's combat stream: a normal or summoned unit is lost
/// with the ruleset's `normal_pct`, a hero with `hero_pct`; a human wizard is shielded up to the
/// protected difficulty, an AI and the neutral side never are. A unit under a `flee_blocked`
/// enchantment (Black Sleep, Confusion, Web) is lost without a roll. Surviving defenders scatter to
/// free neighbouring tiles and those that find none are lost; surviving attackers stay where they
/// attacked from, and at sea an attacking stack with more land passengers than ship room loses
/// every unit that neither swims nor flies. A lost unit's figures go to 0, so `combat.end`
/// removes it. The core ends the battle afterwards.
pub fn retreat(tx: &mut Tx, battle: BattleId, side: u8) -> Result<(), Reject> {
    let (site, units, wizard, mut combatants) = {
        let b = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        (
            b.site,
            b.sides[usize::from(side)].units.clone(),
            b.sides[usize::from(side)].wizard,
            b.combatants.clone(),
        )
    };
    let flee = tx.state().ruleset().flee.clone().unwrap_or_default();
    let human = wizard
        .and_then(|w| tx.state().wizards.get(&w))
        .is_some_and(|w| w.rule_profile != mysteries_core::state::RuleProfile::Ai);
    let shielded = human
        && i64::try_from(crate::ai_difficulty::difficulty_index(tx.state()))
            .is_ok_and(|d| d <= flee.protected_up_to);
    let mut survivors = Vec::new();
    for unit in units {
        if !combatants.get(&unit).is_some_and(|c| c.figures > 0) {
            continue;
        }
        // A unit still standing when its side flees did not fall to drain damage.
        battle_damage::clear(tx, unit);
        let blocked = combat_spells::is_webbed(tx.state(), unit)
            || tx.state().enchantments.iter().any(|(_, e)| {
                e.target == TargetRef::Unit(unit)
                    && tx.state().ruleset().flee_blocked.contains(&e.record)
            });
        let hero = tx
            .state()
            .units
            .get(&unit)
            .is_some_and(|u| u.c.contains_key(HERO));
        let pct = if hero { flee.hero_pct } else { flee.normal_pct };
        let lost = blocked
            || (!shielded && pct > 0 && {
                let roll = tx.draw_die(COMBAT_STREAM, u64::from(battle.0), 100);
                roll <= u32::from(pct)
            });
        if lost {
            if let Some(c) = combatants.get_mut(&unit) {
                c.figures = 0;
            }
        } else {
            survivors.push(unit);
        }
    }
    if side == 0 {
        // Defenders scatter to free neighbouring tiles (standard).
        for unit in survivors {
            let Some(owner) = tx.state().units.get(&unit).and_then(|u| u.owner) else {
                continue;
            };
            match scatter_tile(tx.state(), owner, unit, site) {
                Some(to) => {
                    let mut w = UnitWriter::new(tx, unit);
                    w.set_x(to.x);
                    w.set_y(to.y);
                    w.remove_component(mysteries_core::transport::TRANSPORT);
                }
                None => {
                    if let Some(c) = combatants.get_mut(&unit) {
                        c.figures = 0;
                    }
                }
            }
        }
    } else {
        sea_losses(tx.state(), &survivors, &mut combatants);
    }
    BattleWriter::new(tx, battle).set_combatants(combatants);
    Ok(())
}

/// The first free tile next to `site` (N, NE, E, ... order) a fleeing defender can enter: open to
/// its movement profile, no enemy stack or city, no site (lair, node or tower) and room in the
/// owner's stack.
fn scatter_tile(s: &GameState, owner: WizardId, unit: UnitId, site: TileRef) -> Option<TileRef> {
    let profile = s
        .units
        .get(&unit)
        .map_or(mysteries_core::units::WALKING, |u| {
            mysteries_core::transport::profile_of(s, u)
        });
    let limit = usize::from(s.ruleset().max_stack);
    s.map.neighbours(site).into_iter().find(|tile| {
        *tile != site
            && mysteries_core::units::move_cost(s, profile, *tile).is_some()
            && mysteries_core::battle::enemies_at(s, owner, *tile).is_empty()
            && conquest::enemy_city_at(s, owner, *tile).is_none()
            && !s
                .sites
                .iter()
                .any(|(_, st)| (st.plane, st.x, st.y) == (tile.plane, tile.x, tile.y))
            && crate::heroes::stack_size(s, owner, *tile) < limit
    })
}

/// Sea losses of a fleeing attacker (CMB-04): when the surviving ships cannot carry every
/// passenger, each passenger that neither swims nor flies is lost.
fn sea_losses(
    s: &GameState,
    survivors: &[UnitId],
    combatants: &mut BTreeMap<UnitId, mysteries_combat::Combatant>,
) {
    let aboard: Vec<UnitId> = survivors
        .iter()
        .copied()
        .filter(|u| {
            s.units
                .get(u)
                .is_some_and(|row| mysteries_core::transport::transported_by(row).is_some())
        })
        .collect();
    if aboard.is_empty() {
        return;
    }
    let room: usize = survivors
        .iter()
        .filter_map(|u| s.units.get(u))
        .map(|row| usize::from(mysteries_core::transport::capacity(s, row)))
        .sum();
    if aboard.len() <= room {
        return;
    }
    for unit in aboard {
        let sinks = s
            .units
            .get(&unit)
            .is_some_and(|row| !mysteries_core::transport::survives_sinking(s, unit, row));
        if sinks {
            if let Some(c) = combatants.get_mut(&unit) {
                c.figures = 0;
            }
        }
    }
}

/// The undead the winner raises (CMB-18, T-092a): the unit record, the tile of a surviving unit of
/// the winner's, and how many dead enemy normal units there are. `None` without an active raise
/// effect on the winner, without a dead normal enemy or without a surviving unit to join. Heroes,
/// summoned, fantastic and undead units, and units with no owner, are not raised.
fn raise_undead(
    s: &GameState,
    winner: Option<WizardId>,
    stand: &[(UnitId, usize, Option<mysteries_combat::Combatant>)],
    won: usize,
    fallen_to: &BTreeMap<UnitId, battle_damage::Fate>,
) -> Option<(String, TileRef, u32)> {
    let wizard = winner?;
    let unit_type = s.enchantments.iter().find_map(|(_, e)| {
        (e.target == TargetRef::Wizard(wizard)
            || (e.target == TargetRef::World && e.caster == wizard))
            .then(|| s.ruleset().raise_undead.get(&e.record))
            .flatten()
    })?;
    let count = stand
        .iter()
        .filter(|(unit, side, live)| {
            // Drained and destroyed units are not raised this way (standard).
            *side != won
                && live.is_none()
                && fallen_to.get(unit) == Some(&battle_damage::Fate::Dead)
        })
        .filter_map(|(u, _, _)| s.units.get(u))
        .filter(|u| {
            u.owner.is_some()
                && ![
                    HERO,
                    SUMMONED,
                    BATTLE_SUMMON,
                    conquest::FANTASTIC_KEY,
                    crate::healing::NO_HEAL,
                ]
                .iter()
                .any(|k| u.c.contains_key(*k))
        })
        .count();
    let home = stand
        .iter()
        .filter(|(_, side, live)| *side == won && live.is_some())
        .find_map(|(u, _, _)| s.units.get(u))?;
    let plane = crate::world_mapgen::plane_of(&home.c);
    let at = TileRef {
        plane,
        x: home.x,
        y: home.y,
    };
    (count > 0).then(|| {
        (
            unit_type.clone(),
            at,
            u32::try_from(count).unwrap_or(u32::MAX),
        )
    })
}

/// Removes the enchantments the battle's spells made (T-710): the combat enchantments on the
/// battle's tile and the upkeep-free enchantments of a combat spell on the units that fought.
/// Enchantments on the units of a summon that is about to be removed go with it.
fn clear_combat_enchantments(
    tx: &mut Tx,
    site: TileRef,
    stand: &[(UnitId, usize, Option<mysteries_combat::Combatant>)],
    summoned: &[UnitId],
) {
    let units: Vec<UnitId> = stand
        .iter()
        .map(|(u, _, _)| *u)
        .chain(summoned.iter().copied())
        .collect();
    let doomed: Vec<EnchId> = tx
        .state()
        .enchantments
        .iter()
        .filter(|(_, e)| {
            (tx.state().ruleset().combat_effects.contains_key(&e.record)
                || matches!(
                    e.record.as_str(),
                    crate::combat_effects::WALL_OF_FIRE_SPELL
                        | crate::combat_effects::WALL_OF_DARKNESS_SPELL
                ))
                && e.upkeep == 0
                && match e.target {
                    TargetRef::Tile(t) => t == site,
                    TargetRef::Unit(u) => units.contains(&u),
                    _ => false,
                }
        })
        .map(|(id, _)| *id)
        .collect();
    crate::combat_spells::clear_vortex_cells(tx, &doomed);
    for id in doomed {
        tx.remove::<mysteries_core::state::Enchantment>(&id);
    }
}

/// The Invulnerability enchantment's record (MAG-15, T-250a). Under `core.dispel-core` a combat
/// Dispel never removes it.
pub const INVULNERABILITY: &str = "core:spell/invulnerability";

/// The core combat rating of a unit enchantment: its cost counts 5 times (MAG-15, T-250a).
pub const COMBAT_COST_RATING_CORE: i64 = 5;

/// Why a combat Dispel is not sent to the core.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CombatDispelRefusal {
    /// No enchantment row has this ID.
    Unknown,
    /// Combat Dispel targets unit enchantments only.
    NotUnit,
    /// When stored: a combat Dispel never removes Invulnerability.
    Invulnerable,
    /// When stored: a battle-cast Wall of Fire cannot be dispelled in that battle.
    WallOfFireInBattle,
    /// The mana or the derived strength is out of range (`dispel::inputs`).
    Inputs,
}

/// The casting side of a combat Dispel: the mana invested, the wizard_traits on each side and the
/// spell's realm (`dispel::inputs`).
pub struct CombatDispelCast<'a> {
    /// The mana invested, charged to the caster.
    pub mana: i64,
    /// The caster's wizard_trait IDs.
    pub caster_wizard_traits: &'a [String],
    /// Whether the spell is a True spell.
    pub true_spell: bool,
    /// The target enchantment owner's wizard_trait IDs.
    pub target_wizard_traits: &'a [String],
    /// The spell's realm.
    pub realm: &'a str,
}

/// The `Command::Dispel` for a combat Dispel of unit enchantment `enchantment` (T-250a, MAG-15).
/// WizardTraits are applied as the overland Dispel does. The option `core.dispel-core` (read from the
/// game options) rates the unit enchantment at 5 times its cost, and refuses Invulnerability; off,
/// the fixed rating and removal apply. The core rolls and charges the mana.
pub fn combat_dispel(
    s: &GameState,
    enchantment: u32,
    cast: &CombatDispelCast,
    c: &DispelConstants,
) -> Result<Command, CombatDispelRefusal> {
    let row = s
        .enchantments
        .get(&EnchId(enchantment))
        .ok_or(CombatDispelRefusal::Unknown)?;
    if !matches!(row.target, TargetRef::Unit(_)) {
        return Err(CombatDispelRefusal::NotUnit);
    }
    let inputs = dispel::inputs(
        cast.mana,
        cast.caster_wizard_traits,
        cast.true_spell,
        cast.target_wizard_traits,
        cast.realm,
        false,
        c,
    )
    .ok_or(CombatDispelRefusal::Inputs)?;
    Ok(Command::Dispel {
        enchantment,
        strength: inputs.strength,
        factor: inputs.factor,
        mana: inputs.mana,
    })
}

/// The `Command::Dispel` for a battlefield enchantment in combat (T-133a).
pub fn combat_dispel_battlefield(
    s: &GameState,
    enchantment: u32,
    cast: &CombatDispelCast,
    c: &DispelConstants,
) -> Result<Command, CombatDispelRefusal> {
    let row = s
        .enchantments
        .get(&EnchId(enchantment))
        .ok_or(CombatDispelRefusal::Unknown)?;
    if !matches!(row.target, TargetRef::Tile(_)) {
        return Err(CombatDispelRefusal::NotUnit);
    }
    crate::combat_effects::check_battle_dispel(s, EnchId(enchantment))?;
    let inputs = dispel::inputs(
        cast.mana,
        cast.caster_wizard_traits,
        cast.true_spell,
        cast.target_wizard_traits,
        cast.realm,
        false,
        c,
    )
    .ok_or(CombatDispelRefusal::Inputs)?;
    Ok(Command::Dispel {
        enchantment,
        strength: inputs.strength,
        factor: inputs.factor,
        mana: inputs.mana,
    })
}

/// The mana a wizard's combat cast costs at `site` (MAG-11, MAG-12, T-091, T-814): the spell's
/// combat cost after the wizard's realm book and wizard_trait reductions, scaled by the distance from
/// the wizard's fortress, or the other-plane factor when the fortress is on another plane. A
/// Ley-Weaver caps the distance multiplier at x1. A wizard with no fortress cannot cast in battle
/// (MAG-13).
///
/// Evil Omens raises a Life or Nature cast while it is active, unless the core option
/// `core.evil-omens-core` is on (MAG-12, T-200); see [`evil_omens_battle_pct`].
///
/// Public (): the combat AI prices its picks with the same reduced cost the core charges.
pub fn battle_cost(
    s: &GameState,
    wizard: WizardId,
    site: TileRef,
    spell: &str,
    base: i64,
) -> Result<i64, Reject> {
    let fortress = s
        .cities
        .iter()
        .find(|(_, c)| {
            matches!(c.c.get(OWNER), Some(Value::Int(n)) if u32::try_from(*n).ok() == Some(wizard.0))
                && mysteries_core::cities::is_fortress(c, FORTRESS)
        })
        .map(|(_, c)| c)
        .ok_or(Reject::NoFortress)?;
    let other_plane = crate::world_mapgen::plane_of(&fortress.c) != site.plane;
    let plane = s.map.planes.get(usize::from(site.plane));
    let dx = plane.map_or_else(
        || i64::from(fortress.x.abs_diff(site.x)),
        |p| mysteries_core::cities::axis_gap(fortress.x, site.x, p.width, p.wrap_x),
    );
    let dy = plane.map_or_else(
        || i64::from(fortress.y.abs_diff(site.y)),
        |p| mysteries_core::cities::axis_gap(fortress.y, site.y, p.height, p.wrap_y),
    );
    let distance = u32::try_from(dx.max(dy)).unwrap_or(u32::MAX);
    let rules = s.ruleset();
    let omens = evil_omens_battle_pct(s, spell);
    let Some(row) = s.wizards.get(&wizard) else {
        return Ok(CastCosts::plain().battle_cost_with(base, distance, other_plane, omens));
    };
    // The reductions need the book constants; a ruleset without them (test content) has none.
    let constants = crate::casting::CastConstants::from_values(&rules.cast_constants).ok();
    let table = cast_reduction_table(s);
    let costs = CastCosts::new(constants, table).map_err(|_| Reject::Unsupported)?;
    let realm = rules
        .spell_realm_ids
        .get(spell)
        .cloned()
        .unwrap_or_default();
    let summon = rules.combat_effects.get(spell).is_some_and(|list| {
        list.iter()
            .any(|e| matches!(CombatEffect::parse(e), Some(CombatEffect::Summon(_))))
    });
    let ley_weaver = matches!(
        row.options.get(crate::casting::LEY_WEAVER),
        Some(options::OptionValue::Bool(true))
    );
    let cap = rules
        .cast_constants
        .get("spellRangeLeyWeaverMaxPct")
        .copied()
        .filter(|_| ley_weaver);
    let table = crate::casting::distance_table_from(&rules.cast_constants);
    Ok(costs.battle_cost_for(
        row,
        &realm,
        base,
        distance,
        other_plane,
        omens,
        summon,
        &table,
        cap,
    ))
}

/// The wizard_trait reduction rows of the ruleset as the casting stats read them (MAG-12, design).
fn cast_reduction_table(s: &GameState) -> Vec<crate::casting::WizardTraitReduction> {
    s.ruleset()
        .cast_reductions
        .iter()
        .enumerate()
        .map(
            |(i, (wizard_trait, percent, scope))| crate::casting::WizardTraitReduction {
                wizard_trait: wizard_trait.clone(),
                content: crate::city::content_source(
                    crate::casting::WIZARD_TRAIT_SOURCE_BASE + u32::try_from(i).unwrap_or(0),
                ),
                percent: *percent,
                scope: match scope.strip_prefix("realm:") {
                    Some(realm) => crate::casting::ReductionScope::Realm(realm.to_string()),
                    None if scope == "summon" => crate::casting::ReductionScope::Summon,
                    None => crate::casting::ReductionScope::Item,
                },
            },
        )
        .collect()
}

/// Evil Omens' percent for a battle cast of `spell`: `Some` when an Evil Omens is active, the
/// spell is Life or Nature and the ruleset has the percent (MAG-12, T-200).
pub fn evil_omens_battle_pct(s: &GameState, spell: &str) -> Option<i64> {
    let rules = s.ruleset();
    (rules.evil_omens_pct > 0
        && rules.evil_omens_spells.contains(spell)
        && crate::overland::evil_omens_active(s))
    .then_some(rules.evil_omens_pct)
}

/// The component that marks a unit summoned into a battle (T-710). It exists for the battle only:
/// `end_battle` removes it whether it stands or not.
pub const BATTLE_SUMMON: &str = "core:component/battle-summon";

/// `combat.turnLimit` (CMB-28, T-092): a battle still running once the combat turn passes `limit`
/// ends as a defender victory (side 0). A limit of 0 means none.
pub fn turn_limit(turn: u16, limit: u16) -> Option<u8> {
    (limit > 0 && turn > limit).then_some(0)
}

/// The combat mana pool of a hero that has not yet spent from it (HER-04): 2.5 x (casting skill
/// plus 1, each Caster pick adding 1 skill, times the hero level number (level index plus one).
/// The Super form counts 1.5x. Integer maths in tenths, truncated once. A hero with no Caster
/// ability has no pool.
pub fn caster_pool(s: &GameState, unit: UnitId) -> i64 {
    let Some(row) = s.units.get(&unit) else {
        return 0;
    };
    let names = crate::experience::held_abilities(s, row);
    let normal = names
        .iter()
        .filter(|n| n.as_str() == abilities::CASTER_ID)
        .count();
    let super_picks = names
        .iter()
        .filter(|n| n.as_str() == abilities::CASTER_SUPER_ID)
        .count();
    let item_skill = mysteries_core::items::item_bonus_sum(s, unit, "spellSkill").max(0);
    let picks = i64::try_from(normal + super_picks).unwrap_or(0);
    if picks == 0 {
        return item_skill;
    }
    let level = abilities::hero_level_number(s, unit);
    let tenths = 25 * (picks + 1) * level;
    let tenths = if super_picks > 0 {
        tenths * 3 / 2
    } else {
        tenths
    };
    tenths / 10 + item_skill
}

/// A caster hero's own mana pool, an integer on the hero unit (HER-07, T-091c). Absent: the
/// pool is the hero's `caster_pool`. Saved in the unit's components, so the save format is unchanged.
pub const HERO_MANA: &str = "core:component/hero-mana";
/// The item charges a hero has spent in the battle, a map from item ID to count (ITM-06, T-091c).
/// `end_battle` removes it, so every battle starts with full charges.
pub const CHARGES_USED: &str = "core:component/charges-used";

/// Where a hero's combat cast is paid from.
enum HeroSource {
    /// A charge of the item with this ID.
    Charge(u32),
    /// The hero's own mana pool.
    Pool(i64),
}

/// The item charges `unit` still has for `spell`, as the first item that holds one (ITM-06).
fn free_charge(s: &GameState, unit: UnitId, spell: &str) -> Option<u32> {
    let used = match s.units.get(&unit)?.c.get(CHARGES_USED) {
        Some(Value::Map(m)) => Some(m),
        _ => None,
    };
    s.items
        .iter()
        .filter(|(_, it)| it.holder == Some(unit))
        .find(|(id, it)| {
            let total: u32 = it
                .powers
                .iter()
                .filter_map(|p| s.ruleset().item_charges.get(p))
                .filter(|(sp, _)| sp == spell)
                .map(|(_, n)| *n)
                .sum::<u32>()
                + match &it.spell {
                    Some(own) if own == spell => it.charges,
                    _ => 0,
                };
            let spent = match used.and_then(|m| m.get(&alloc::format!("{}", id.0))) {
                Some(Value::Int(n)) => *n,
                _ => 0,
            };
            i64::from(total) > spent
        })
        .map(|(id, _)| id.0)
}

/// The battle cast rule (T-600, `combat.act.cast`): the battle's active wizard casts `spell` in
/// battle, aimed at `target` when it has one. The cost is the ruleset's combat cost for the spell;
/// the Counter Magic is the rival's enchantment on the battle's tile with the ruleset's Counter
/// Magic record. A `Resolved` cast applies the spell's combat effects (T-710, design): damage,
/// unit buffs and debuffs, a battlefield enchantment and summons. A refused target changes nothing.
pub fn cast(
    tx: &mut Tx,
    battle: mysteries_std::ids::BattleId,
    caster_unit: mysteries_std::ids::UnitId,
    spell: &str,
    target: Option<UnitId>,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    cast_extra(tx, battle, caster_unit, spell, target, 0)
}

/// [`cast`] with `extra` mana put into a variable spell (Fire Bolt, Fireball, Banish, Dispel Magic
/// and the like, T-814). The mana is added to the spell's combat cost before the distance
/// multiplier and the casting skill limit; a spell with no variable effect refuses extra mana.
pub fn cast_extra(
    tx: &mut Tx,
    battle: mysteries_std::ids::BattleId,
    caster_unit: mysteries_std::ids::UnitId,
    spell: &str,
    target: Option<UnitId>,
    extra: u32,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let (wizard, site, kind) = {
        let b = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        (b.sides[usize::from(b.active)].wizard, b.site, b.kind)
    };
    let caster = wizard.ok_or(Reject::NotYourTurn)?;
    let ruleset = tx.state().ruleset();
    let spell_cost = ruleset
        .combat_spell_costs
        .get(spell)
        .copied()
        .ok_or_else(|| Reject::NoCombatSpell(spell.into()))?;
    let effects: Vec<CombatEffect> = ruleset
        .combat_effects
        .get(spell)
        .map(|list| list.iter().filter_map(|e| CombatEffect::parse(e)).collect())
        .unwrap_or_default();
    if extra > 0 && !effects.iter().any(takes_extra_mana) && spell != ruleset.counter_magic_record {
        return Err(Reject::Unsupported);
    }
    // The base cost the cast takes, extra mana included: the distance multiplier and the skill
    // limit both apply to it (MAG-11, CMB-15).
    let base = spell_cost.saturating_add(i64::from(extra));
    if spell == crate::combat_effects::MASS_HEALING_SPELL
        && crate::combat_effects::mass_healing_refused(tx.state(), site)
    {
        return Err(Reject::Unsupported);
    }
    if matches!(
        spell,
        crate::combat_effects::WALL_OF_FIRE_SPELL | crate::combat_effects::WALL_OF_DARKNESS_SPELL
    ) && !friendly_city_at_battle(tx.state(), site, kind, caster)
    {
        return Err(Reject::Unsupported);
    }
    if matches!(
        spell,
        crate::combat_effects::LIFE_DRAIN_SPELL | crate::combat_effects::WARP_CREATURE_SPELL
    ) {
        let unit = target.ok_or(Reject::UnknownUnit(0))?;
        let b = tx
            .state()
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let mine = usize::from(b.active);
        if !standing(b, unit) || b.sides[mine].units.contains(&unit) {
            return Err(Reject::UnknownUnit(unit.0));
        }
    }
    check_targets(tx.state(), battle, &effects, target)?;
    let hero = tx
        .state()
        .units
        .get(&caster_unit)
        .is_some_and(|u| u.c.contains_key(HERO));
    // A wizard casts what it knows; a hero casts from an item charge or its own pool (MAG-13).
    let knows = tx
        .state()
        .wizards
        .get(&caster)
        .is_some_and(|w| w.known.contains(spell));
    if !hero && !knows {
        return Err(Reject::SpellNotKnown(spell.into()));
    }
    // The wizard's base costs in one battle cannot pass its casting skill (MAG-11, CMB-15): the
    // cap counts the cost the cast actually takes — the book-, distance- and omen-reduced price
    // with the extra mana included, not the raw book cost.
    let side_index = tx.state().battles.get(&battle).map_or(0, |b| b.active);
    // A hero pays from an item charge, else from its own mana pool, never from the wizard's mana
    // (HER-07, ITM-06). It pays the plain combat cost: no fortress distance applies.
    let ruleset = tx.state().ruleset();
    let cost = if hero {
        base
    } else {
        battle_cost(tx.state(), caster, site, spell, base)?
    };
    let skill_limited = !hero
        && tx
            .state()
            .ruleset()
            .cast_constants
            .contains_key("skillPerBook");
    if skill_limited {
        let skill = tx
            .state()
            .wizards
            .get(&caster)
            .map_or(0, |w| mysteries_core::magic::skill_of(w.skill_points));
        let spent = mysteries_core::battle::cast_spent(tx.state(), battle, side_index);
        if spent.saturating_add(cost) > skill {
            return Err(Reject::OverSkill {
                spent: spent.saturating_add(cost),
                skill,
            });
        }
    }
    // A hero with no Caster pick has no mana pool (HER-04), so once its item charges are spent the
    // cast is refused (ITM-06): the pool check below must not treat "no pool" as an empty wallet.
    let source = if hero {
        Some(match free_charge(tx.state(), caster_unit, spell) {
            Some(item) => HeroSource::Charge(item),
            None => {
                if !knows {
                    return Err(Reject::SpellNotKnown(spell.into()));
                }
                let has_pool = tx
                    .state()
                    .units
                    .get(&caster_unit)
                    .and_then(|u| u.c.get(HERO_MANA))
                    .is_some()
                    || caster_pool(tx.state(), caster_unit) > 0;
                if !has_pool {
                    return Err(Reject::InsufficientMana {
                        price: base,
                        mana: 0,
                    });
                }
                let pool = match tx
                    .state()
                    .units
                    .get(&caster_unit)
                    .and_then(|u| u.c.get(HERO_MANA))
                {
                    Some(Value::Int(n)) => *n,
                    _ => caster_pool(tx.state(), caster_unit),
                };
                if pool < base {
                    return Err(Reject::InsufficientMana {
                        price: base,
                        mana: pool,
                    });
                }
                HeroSource::Pool(pool)
            }
        })
    } else {
        None
    };
    let suppress = ruleset.suppress_magic_record.clone();
    let strength = ruleset.suppress_magic_strength;
    let counter_record = ruleset.counter_magic_record.clone();
    let counter = if counter_record.is_empty() {
        None
    } else {
        tx.state()
            .enchantments
            .iter()
            .find(|(id, e)| {
                e.target == TargetRef::Tile(site)
                    && e.record == counter_record
                    && e.caster != caster
                    && crate::defense::counter_pool(tx.state(), **id) > 0
            })
            .map(|(id, _)| *id)
    };
    // A city battle's city is the target, so its Spell Ward can refuse a spell of its realm (MAG-16).
    // A spell with no realm record gets -1, which no ward (stored as ordinal + 1) matches.
    let city = match kind {
        BattleKind::City => conquest::city_at(tx.state(), site),
        BattleKind::Field => None,
    };
    let realm = tx
        .state()
        .ruleset()
        .spell_realms
        .get(spell)
        .copied()
        .unwrap_or(-1);
    let cast = CombatSpellCast {
        caster,
        spell,
        cost,
        realm,
        city,
        counter,
        suppress: (&suppress, strength),
    };
    let (outcome, mut events) = cast_combat_spell_paid(tx, &cast, source.is_none())?;
    if skill_limited && outcome != CombatCast::WardRefused {
        let mut all = tx.state().meta().accumulators.clone();
        let key = mysteries_core::battle::cast_spent_key(battle, side_index);
        let spent = all.get(&key).copied().unwrap_or(0).saturating_add(cost);
        all.insert(key, spent);
        mysteries_core::state::MetaWriter::new(tx, ()).set_accumulators(all);
    }
    if outcome != CombatCast::WardRefused {
        match source {
            Some(HeroSource::Pool(pool)) => {
                UnitWriter::new(tx, caster_unit)
                    .set_component(HERO_MANA.to_string(), Value::Int(pool - base));
            }
            Some(HeroSource::Charge(item)) => {
                let mut used = match tx
                    .state()
                    .units
                    .get(&caster_unit)
                    .and_then(|u| u.c.get(CHARGES_USED))
                {
                    Some(Value::Map(m)) => m.clone(),
                    _ => BTreeMap::new(),
                };
                let key = alloc::format!("{item}");
                let n = match used.get(&key) {
                    Some(Value::Int(n)) => *n,
                    _ => 0,
                };
                used.insert(key, Value::Int(n + 1));
                UnitWriter::new(tx, caster_unit)
                    .set_component(CHARGES_USED.to_string(), Value::Map(used));
                // ITM-06: the charge is spent for the whole battle. A hero with no Caster pick has
                // no mana pool (HER-04), so once every charge of the item is used the next cast is
                // refused even though the spell is still known.
                let has_own_mana = tx
                    .state()
                    .units
                    .get(&caster_unit)
                    .and_then(|u| u.c.get(HERO_MANA))
                    .is_some();
                if !has_own_mana && caster_pool(tx.state(), caster_unit) == 0 {
                    let spent_all = tx
                        .state()
                        .items
                        .iter()
                        .filter(|(_, it)| it.holder == Some(caster_unit))
                        .all(|(iid, it)| {
                            let total: u32 = it
                                .powers
                                .iter()
                                .filter_map(|p| tx.state().ruleset().item_charges.get(p))
                                .filter(|(sp, _)| sp == spell)
                                .map(|(_, n)| *n)
                                .sum::<u32>()
                                + match &it.spell {
                                    Some(own) if own == spell => it.charges,
                                    _ => 0,
                                };
                            let spent = match tx
                                .state()
                                .units
                                .get(&caster_unit)
                                .and_then(|u| u.c.get(CHARGES_USED))
                            {
                                Some(Value::Map(m)) => m.get(&alloc::format!("{}", iid.0)),
                                _ => None,
                            };
                            let spent = match spent {
                                Some(Value::Int(n)) => *n,
                                _ => 0,
                            };
                            i64::from(total) <= spent
                        });
                    if spent_all {
                        UnitWriter::new(tx, caster_unit)
                            .set_component(HERO_MANA.to_string(), Value::Int(0));
                    }
                }
            }
            None => {}
        }
    }
    let fizzled =
        outcome == CombatCast::Resolved && node_fizzle(tx, battle, site, caster, spell, base);
    if fizzled {
        events.push((
            EventKind::SpellFizzled {
                wizard: caster.0,
                spell: spell.to_string(),
            },
            Visibility::All,
        ));
    }
    if outcome == CombatCast::Resolved && !fizzled {
        let ctx = Cast {
            battle,
            caster,
            unit: caster_unit,
            spell,
            base: spell_cost,
            extra: i64::from(extra),
            target,
        };
        // A curse rolls its target's resistance once; a resisted curse lands none of its effects.
        let resisted = curse_resisted(tx, &ctx, &effects);
        let special = effects
            .iter()
            .any(|e| matches!(e, CombatEffect::Special(_)));
        for effect in &effects {
            apply_effect(tx, &ctx, effect, resisted)?;
        }
        // The option spells without a `combat:special` effect are found by their record ID.
        match spell {
            _ if special => {}
            crate::combat_effects::LIFE_DRAIN_SPELL => {
                if let Some(u) = target {
                    crate::combat_effects::apply_life_drain(tx, battle, caster, caster_unit, u, 0)?;
                }
            }
            crate::combat_effects::MASS_HEALING_SPELL => {
                crate::combat_effects::apply_mass_healing(tx, battle)?;
            }
            crate::combat_effects::WARP_CREATURE_SPELL => {
                if let Some(u) = target {
                    crate::combat_effects::apply_warp_creature(tx, battle, u)?;
                }
            }
            crate::combat_effects::TORMENT_SPELL => {
                crate::combat_effects::apply_torment(tx, battle, target)?;
            }
            crate::combat_effects::WALL_OF_FIRE_SPELL
            | crate::combat_effects::WALL_OF_DARKNESS_SPELL => {
                let held = tx.state().enchantments.iter().any(|(_, e)| {
                    e.target == TargetRef::Tile(site) && e.record == spell && e.caster == caster
                });
                if !held {
                    tx.create_enchantment(mysteries_core::state::Enchantment {
                        target: TargetRef::Tile(site),
                        caster,
                        record: spell.to_string(),
                        upkeep: 0,
                        cost: base,
                    });
                }
            }
            _ => {}
        }
    }
    Ok(events)
}

/// Whether `caster` owns a city at `site` in a city battle (for tactical city-wall casts).
fn friendly_city_at_battle(
    s: &GameState,
    site: TileRef,
    kind: BattleKind,
    caster: WizardId,
) -> bool {
    if kind != BattleKind::City {
        return false;
    }
    conquest::city_at(s, site)
        .is_some_and(|c| mysteries_core::cities::owner_of(s, c.0) == Some(caster))
}

/// Whether an off-realm spell fizzles on the node's own square (CMB-13, WLD-14, T-091b): it meets a
/// dispel of the node's strength, so it fizzles with chance `strength / (strength + cost)`. The
/// caster's Nexus Mastery makes it immune. Only a battle on the node square itself rolls; the
/// mana is already paid by the caller at the uncut cost. A spell with no realm never fizzles here.
fn node_fizzle(
    tx: &mut Tx,
    battle: BattleId,
    site: TileRef,
    caster: WizardId,
    spell: &str,
    base: i64,
) -> bool {
    let s = tx.state();
    let rules = s.ruleset();
    let strength = rules.node_fizzle_strength;
    if strength <= 0 {
        return false;
    }
    let node = s.sites.iter().find(|(_, n)| {
        n.plane == site.plane
            && n.x == site.x
            && n.y == site.y
            && matches!(n.c.get(crate::site_mapgen::KIND_KEY), Some(Value::Text(k)) if k == crate::nodes::NODE_KIND)
    });
    let Some((_, node)) = node else {
        return false;
    };
    let Some(Value::Text(node_type)) = node.c.get(crate::site_mapgen::NODE_TYPE_KEY) else {
        return false;
    };
    let (Some(node_realm), Some(spell_realm)) = (
        rules.node_realms.get(node_type),
        rules.spell_realms.get(spell),
    ) else {
        return false;
    };
    if node_realm == spell_realm {
        return false;
    }
    let immune = s.wizards.get(&caster).is_some_and(|w| {
        matches!(
            w.options.get(crate::magic::NEXUS_MASTERY),
            Some(mysteries_core::options::OptionValue::Bool(true))
        )
    });
    if immune {
        return false;
    }
    let Some(chance) = mysteries_core::dispel::chance_percent(strength, base, 1) else {
        return false;
    };
    tx.draw_die("combat", u64::from(battle.0), 100) <= chance
}

/// Whether the effect grows with extra mana (T-814).
fn takes_extra_mana(effect: &CombatEffect) -> bool {
    match effect {
        CombatEffect::Damage(_) => true,
        CombatEffect::Attack(a) => a.per_mana > 0,
        CombatEffect::Resist(r) => r.per_mana > 0,
        CombatEffect::Special(n) => n == "life-drain",
        CombatEffect::Dispel { .. } => true,
        _ => false,
    }
}

/// Rolls the resistance of a curse's target (T-814b, CMB-25): `d10` against its resistance with
/// the curse's save added, through [`combat_effects::effective_resistance`] so `core.option-04`
/// applies. True when the target resisted and none of the record's enchantment effects land. A
/// curse with no roll, or one whose target is not a single unit, is never resisted.
fn curse_resisted(tx: &mut Tx, c: &Cast, effects: &[CombatEffect]) -> bool {
    let save = effects.iter().find_map(|e| match e {
        CombatEffect::Curse { save } => Some(*save),
        _ => None,
    });
    let (Some(Some(save)), Some(target)) = (save, c.target) else {
        return false;
    };
    let realm = tx
        .state()
        .ruleset()
        .spell_realm_ids
        .get(c.spell)
        .cloned()
        .unwrap_or_default();
    let save = save + mysteries_core::items::item_bonus_sum(tx.state(), c.unit, "spellSave");
    // Magic Immunity and the like make the curse fail outright; Righteousness likewise for its
    // realms.
    !combat_spells::fails_resistance(tx, c.battle, target, &realm, save)
}

/// Checks the target the spell's effects need, before any mana is paid (T-710). Damage and a
/// penalty (a negative modifier) need an enemy combatant; a buff and an ability need one of the
/// caster's own. A missing or wrong target is `UnknownUnit`; an enemy the spell cannot touch (Star
/// Fires on a Life creature) is `NotAnEnemy`.
fn check_targets(
    s: &GameState,
    battle: BattleId,
    effects: &[CombatEffect],
    target: Option<UnitId>,
) -> Result<(), Reject> {
    let b = s
        .battles
        .get(&battle)
        .ok_or(Reject::UnknownBattle(battle.0))?;
    let mine = usize::from(b.active);
    for effect in effects.iter().filter(|e| e.needs_target()) {
        let unit = target.ok_or(Reject::UnknownUnit(0))?;
        if !standing(b, unit) {
            return Err(Reject::UnknownUnit(unit.0));
        }
        let own = b.sides[mine].units.contains(&unit);
        let wants_own = effect.own_target();
        if own != wants_own {
            return Err(Reject::UnknownUnit(unit.0));
        }
        if !own && !combat_spells::may_target(s, effects, unit) {
            return Err(Reject::NotAnEnemy(unit.0));
        }
    }
    Ok(())
}

/// Applies one combat effect of a resolved cast (T-710, design; T-814 to T-814b, design).
fn apply_effect(
    tx: &mut Tx,
    c: &Cast,
    effect: &CombatEffect,
    resisted: bool,
) -> Result<(), Reject> {
    let (battle, caster, spell, cost, target) = (c.battle, c.caster, c.spell, c.base, c.target);
    let enchant = |tx: &mut Tx, on: TargetRef| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: on,
            caster,
            record: spell.to_string(),
            upkeep: 0,
            cost,
        })
    };
    if combat_spells::apply(tx, c, effect)? {
        return Ok(());
    }
    match effect {
        CombatEffect::Modifier { .. }
        | CombatEffect::Ability(_)
        | CombatEffect::Enchant
        | CombatEffect::Curse { .. } => {
            if resisted {
                return Ok(());
            }
            let unit = target.ok_or(Reject::UnknownUnit(0))?;
            // One row per spell and unit: a second Bless on the same unit changes nothing.
            let held = tx
                .state()
                .enchantments
                .iter()
                .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == spell);
            if !held {
                enchant(tx, TargetRef::Unit(unit));
                if matches!(effect, CombatEffect::Curse { .. }) {
                    combat_spells::curse_landed(tx, c, unit)?;
                }
            }
        }
        CombatEffect::Battlefield => {
            let site = tx
                .state()
                .battles
                .get(&battle)
                .ok_or(Reject::UnknownBattle(battle.0))?
                .site;
            let existing = tx
                .state()
                .enchantments
                .iter()
                .find(|(_, e)| {
                    e.target == TargetRef::Tile(site) && e.record == spell && e.caster == caster
                })
                .map(|(id, _)| *id);
            let id = match existing {
                Some(id) => id,
                None => tx.create_enchantment(mysteries_core::state::Enchantment {
                    target: TargetRef::Tile(site),
                    caster,
                    record: spell.to_string(),
                    upkeep: 0,
                    cost,
                }),
            };
            let counter_record = tx.state().ruleset().counter_magic_record.clone();
            if !counter_record.is_empty() && spell == counter_record {
                let pool = crate::defense::counter_pool(tx.state(), id);
                crate::defense::set_counter_pool(
                    tx,
                    id,
                    pool.saturating_add(c.base.saturating_add(c.extra).max(0)),
                );
            }
        }
        CombatEffect::Summon(record) => summon_into(tx, battle, caster, record)?,
        CombatEffect::Special(name) => match name.as_str() {
            "life-drain" => {
                if let Some(u) = target {
                    crate::combat_effects::apply_life_drain(tx, battle, caster, c.unit, u, c.extra)?;
                }
            }
            "mass-healing" => crate::combat_effects::apply_mass_healing(tx, battle)?,
            "warp-creature" => {
                if let Some(u) = target {
                    crate::combat_effects::apply_warp_creature(tx, battle, u)?;
                }
            }
            "torment" => {
                crate::combat_effects::apply_torment(tx, battle, target)?;
            }
            "magic-vortex" => {
                combat_spells::spawn_magic_vortex(tx, c)?;
            }
            _ => {}
        },
        // Status is read from the record while its enchantment lasts.
        CombatEffect::Status(_) => {}
        _ => {}
    }
    Ok(())
}

/// The first free cell of the active side's deployment grid (T-814a).
pub(crate) fn first_free_cell(s: &GameState, battle: BattleId) -> Option<Cell> {
    let b = s.battles.get(&battle)?;
    mysteries_combat::grid(&b.field, b.active)
        .into_iter()
        .find(|c| b.combatants.values().all(|o| o.at != *c))
}

/// A unit's defence points and to-block chance against a spell attack (T-814): its defence stat
/// with the battle's modifiers and enchantments, as a melee strike reads it.
pub(crate) fn spell_defence(tx: &Tx, battle: BattleId, target: UnitId) -> (u8, u32) {
    let s = tx.state();
    let (Some(b), floor, base) = (
        s.battles.get(&battle),
        s.ruleset().combat_min_chance,
        s.ruleset().combat_base_chance,
    ) else {
        return (0, 30);
    };
    let Some(d) = b.combatants.get(&target).copied() else {
        return (0, 30);
    };
    let index = abilities::battle_index(s, battle);
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, floor).expect("combat stats define once");
    let weapons = s.ruleset().weapon.clone();
    let side = side(
        &rules,
        base,
        weapons.as_ref(),
        grade_of(s, target),
        (d.melee, d.defence, d.to_hit, d.to_block),
        battle_modifiers(s, battle, target, &index, false),
        level_of(s, target),
    );
    (side.defence, side.to_block)
}

/// Summons a unit of `record` for `caster` into the battle (T-710): the unit takes the first free
/// cell of its side's deployment grid, marked `SUMMONED` and `BATTLE_SUMMON`, and spends its turn
/// (it has no points left and has struck). With no free cell the summon fails and nothing is added.
fn summon_into(
    tx: &mut Tx,
    battle: BattleId,
    caster: WizardId,
    record: &str,
) -> Result<(), Reject> {
    summon_with(tx, battle, caster, record, None).map(|_| ())
}

/// [`summon_into`] with the combatant to use in place of the record's full-strength one (Animate
/// Dead raises a unit at half its hits, T-814a). The combatant's `at` is the cell it takes.
pub(crate) fn summon_with(
    tx: &mut Tx,
    battle: BattleId,
    caster: WizardId,
    record: &str,
    given: Option<mysteries_combat::Combatant>,
) -> Result<Option<UnitId>, Reject> {
    summon_with_owner(tx, battle, Some(caster), record, given)
}

fn summon_with_owner(
    tx: &mut Tx,
    battle: BattleId,
    caster: Option<WizardId>,
    record: &str,
    given: Option<mysteries_combat::Combatant>,
) -> Result<Option<UnitId>, Reject> {
    let (site, side, cell, mut sides, mut combatants) = {
        let s = tx.state();
        let b = s
            .battles
            .get(&battle)
            .ok_or(Reject::UnknownBattle(battle.0))?;
        let side = b.active;
        if b.sides[usize::from(side)].units.len() >= MAX_SIDE_UNITS {
            return Ok(None);
        }
        let cell = mysteries_combat::grid(&b.field, side)
            .into_iter()
            .find(|c| b.combatants.values().all(|o| o.at != *c));
        (b.site, side, cell, b.sides.clone(), b.combatants.clone())
    };
    let Some(cell) = cell else {
        return Ok(None);
    };
    let profile = tx
        .state()
        .ruleset()
        .unit_profiles
        .get(record)
        .copied()
        .ok_or_else(|| Reject::UnknownUnitType(record.to_string()))?;
    let mut c = mysteries_core::state::Components::new();
    c.insert(
        crate::setup::UNIT_TYPE.to_string(),
        Value::Text(record.to_string()),
    );
    c.insert(
        crate::world_mapgen::PLANE_KEY.to_string(),
        Value::Int(i64::from(site.plane)),
    );
    c.insert(SUMMONED.to_string(), Value::Bool(true));
    c.insert(BATTLE_SUMMON.to_string(), Value::Bool(true));
    let id = tx.create_unit(mysteries_core::state::Unit {
        x: site.x,
        y: site.y,
        c,
        owner: caster,
        moves_left: 0,
    });
    combatants.insert(
        id,
        given.unwrap_or(mysteries_combat::Combatant {
            at: cell,
            moves: 0,
            waiting: false,
            done: true,
            figures: profile.figures.max(1),
            wounds: 0,
            hits: profile.hits,
            melee: profile.melee,
            defence: profile.defence,
            struck: true,
            ammo: profile.ammo,
            to_hit: profile.to_hit,
            to_block: profile.to_defend,
        }),
    );
    sides[usize::from(side)].units.push(id);
    let mut writer = BattleWriter::new(tx, battle);
    writer.set_sides(sides);
    writer.set_combatants(combatants);
    Ok(Some(id))
}

/// What happened to one combat spell cast (`cast_combat_spell`, MAG-16, T-530).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum CombatCast {
    /// The spell passed `spell.beforeCast`; the caller resolves its effect.
    Resolved,
    /// A rival's Suppress Magic or Counter Magic stopped it; the mana stays spent.
    Countered,
    /// The target city's Spell Ward refused the spell's realm; nothing was paid.
    WardRefused,
}

/// A combat spell cast: the realm ordinal checked against a city target's Spell Ward, the
/// Counter Magic enchantment (if any) and the Suppress Magic settings.
pub struct CombatSpellCast<'a> {
    /// The casting wizard.
    pub caster: mysteries_std::ids::WizardId,
    /// The spell's record ID, for the event.
    pub spell: &'a str,
    /// The combat casting cost, paid in mana.
    pub cost: i64,
    /// The spell's realm ordinal (index into the content's realm list).
    pub realm: i64,
    /// The city the spell targets, if any (Spell Ward applies).
    pub city: Option<mysteries_std::ids::CityId>,
    /// The rival's Counter Magic enchantment covering this battle, if any.
    pub counter: Option<EnchId>,
    /// The Suppress Magic record ID and dispel strength.
    pub suppress: (&'a str, i64),
}

/// Casts a combat spell through `spell.beforeCast` (MAG-16, T-530). A warded city refuses a
/// matching-realm spell before any mana is paid. Otherwise the cost is paid (refused with
/// `InsufficientMana` when short, changing nothing) and `defense::before_cast` rolls the rivals'
/// counter-magic; a countered spell emits the public `SpellCountered` with the enchantment that
/// stopped it. The caller applies the spell's effect on `Resolved`.
pub fn cast_combat_spell(
    tx: &mut Tx,
    cast: &CombatSpellCast,
) -> Result<(CombatCast, Vec<(EventKind, Visibility)>), Reject> {
    cast_combat_spell_paid(tx, cast, true)
}

/// As [`cast_combat_spell`]; with `pay_wizard` off the wizard's mana is untouched, because a hero
/// pays from an item charge or its own pool (HER-07, ITM-06).
fn cast_combat_spell_paid(
    tx: &mut Tx,
    cast: &CombatSpellCast,
    pay_wizard: bool,
) -> Result<(CombatCast, Vec<(EventKind, Visibility)>), Reject> {
    if let Some(city) = cast.city {
        if crate::defense::ward_refuses(tx.state(), city, cast.realm) {
            return Ok((CombatCast::WardRefused, Vec::new()));
        }
    }
    if pay_wizard {
        let mana = tx
            .state()
            .wizards
            .get(&cast.caster)
            .map(|w| w.mana)
            .ok_or(Reject::UnknownWizard(cast.caster.0))?;
        if mana < cast.cost {
            return Err(Reject::InsufficientMana {
                price: cast.cost,
                mana,
            });
        }
        mysteries_core::state::WizardWriter::new(tx, cast.caster).set_mana(mana - cast.cost);
    }
    let (record, strength) = cast.suppress;
    // Life Force and Tranquility guard overland casts only (design, standard: core rules reads
    // neither).
    let check =
        crate::defense::before_cast(tx, cast.caster, cast.cost, record, strength, cast.counter);
    match check {
        crate::defense::CastCheck::Proceed => Ok((CombatCast::Resolved, Vec::new())),
        crate::defense::CastCheck::Countered(by) => Ok((
            CombatCast::Countered,
            alloc::vec![(
                EventKind::SpellCountered {
                    wizard: cast.caster.0,
                    spell: cast.spell.to_string(),
                    by: by.0,
                },
                Visibility::All,
            )],
        )),
    }
}
