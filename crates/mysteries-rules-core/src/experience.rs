//! Experience levels and per-turn experience (T-074; UNT-04; design to design).
//!
//! The `core:xp` phase adds 1 XP to every owned unit that is not summoned, undead or fantastic
//! (the no-XP tag), and holds it at the normal cap. A unit's level is the index its XP reaches on
//! the thresholds (Recruit, Regular, Veteran, Elite), plus one level for each Tactician and Crusade
//! ability it holds. The stat `UNIT_LEVEL` sums those steps as flat modifiers; the thresholds and
//! the cap come from `ruleConstants`, nothing is hard-coded.
//!
//! Battle experience (CMB-26) is capped by the battle end rule as it is awarded. The
//! phase only adds the per-turn point below the normal cap; it never cuts XP that is above it.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::battle::CombatLevels;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{GameState, TargetRef, Unit, UnitWriter};
use mysteries_core::units::tile_of;
use mysteries_core::{EventKind, Visibility};
use mysteries_core::{Reject, Tx};
use mysteries_map::TileRef;
use mysteries_rules::{ContentId, CtxShape, I18nKey, Rules, RulesError, StatCtx, StatDef, StatId};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::abilities::{core_registry, CRUSADE_ID, COMMANDER_ID};
use crate::city::flat;
use crate::combat::{EXPERIENCE, HERO, SUMMONED};

/// The experience phase (UNT-04): one XP per turn for each unit that gains experience.
pub const XP_PHASE: &str = "core:xp";
/// A unit's experience level index: 0 Recruit, 1 Regular, 2 Veteran, 3 Elite, plus the steps.
pub const UNIT_LEVEL: StatId = StatId(240);
/// The no-XP tag: a unit with this component gains no experience (undead and fantastic units).
pub const NO_XP: &str = "core:component/no-xp";
/// The abilities a unit holds beyond its record's own, as a list of ability IDs. Tactician and
/// Crusade are granted this way (T-074); records name theirs in `ruleset.unit_abilities`.
pub const ABILITIES: &str = "core:component/abilities";
/// A fixed base level index (0 Recruit to 3 Elite) for a unit whose level a rule sets, not its XP:
/// raider parties (WLD-40, design). Absent means the level comes from XP.
pub const LEVEL: &str = "core:component/level";

/// The XP level from the thresholds (the record-level base of `UNIT_LEVEL`).
const LEVEL_BASE: ContentId = ContentId(1010);
/// The Armsmaster ability (UNT-04, HER-04): a hero gives its stack's normal units (level + 1) × 2
/// XP per turn. Granted like the other abilities, in the unit record or `ABILITIES`.
pub const MARSHAL_ID: &str = "core:ability/marshal";
/// Super Armsmaster (UNT-04): the same gain at × 3. A hero holding it gives the better gain.
pub const MARSHAL2_ID: &str = "core:ability/marshal-super";

/// Named integers the experience phase reads (`ruleConstants`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct XpConstants {
    /// XP at which a normal unit becomes Regular (20).
    pub regular: i64,
    /// XP at which a normal unit becomes Veteran (60).
    pub veteran: i64,
    /// XP at which a normal unit becomes Elite (120).
    pub elite: i64,
    /// The XP a normal unit stops at (120, Elite).
    pub normal_cap: i64,
    /// XP thresholds of hero levels 1 to 8 (`xpHero1`…`xpHero8`, HER-05), lowest first. Absent
    /// keys end the list; an empty list means heroes have no levels above Hero 0.
    pub hero_levels: Vec<i64>,
}

/// A `ruleConstants` key the experience phase needs and the table lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingXpConstant(pub &'static str);

impl XpConstants {
    /// Reads the constants from a `ruleConstants` table.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<XpConstants, MissingXpConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingXpConstant(key));
        Ok(XpConstants {
            regular: get("xpRegular")?,
            veteran: get("xpVeteran")?,
            elite: get("xpElite")?,
            normal_cap: get("xpNormalCap")?,
            hero_levels: (1..=8)
                .map_while(|n| values.get(&alloc::format!("xpHero{n}")).copied())
                .collect(),
        })
    }

    /// The hero level index XP reaches on the hero thresholds (0 Hero to 8 Demigod).
    pub fn hero_level_from_xp(&self, xp: i64) -> i64 {
        self.hero_levels.iter().filter(|t| xp >= **t).count() as i64
    }

    /// The level index XP reaches on the thresholds: 0 Recruit to 3 Elite.
    pub fn level_from_xp(&self, xp: i64) -> i64 {
        threshold_index([self.regular, self.veteran, self.elite], xp)
    }
}

/// The level index XP reaches on `[regular, veteran, elite]` thresholds: 0 to 3.
pub fn threshold_index(thresholds: [i64; 3], xp: i64) -> i64 {
    [(thresholds[2], 3), (thresholds[1], 2), (thresholds[0], 1)]
        .into_iter()
        .find(|(threshold, _)| xp >= *threshold)
        .map_or(0, |(_, level)| level)
}

/// Why the experience content cannot be built.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum XpContentError {
    Constant(MissingXpConstant),
    Rules(RulesError),
}

/// The experience phase's content: its constants and the `UNIT_LEVEL` stat it evaluates.
pub struct XpContent {
    pub constants: XpConstants,
    rules: Rules,
}

impl XpContent {
    /// Builds the content from a `ruleConstants` table.
    pub fn new(values: &BTreeMap<String, i64>) -> Result<XpContent, XpContentError> {
        let constants = XpConstants::from_values(values).map_err(XpContentError::Constant)?;
        let mut rules = Rules::new();
        define_xp_stats(&mut rules).map_err(XpContentError::Rules)?;
        Ok(XpContent { constants, rules })
    }
}

/// Defines `UNIT_LEVEL`: no base, the sum of its flat modifiers, unclamped.
pub fn define_xp_stats(rules: &mut Rules) -> Result<(), RulesError> {
    rules.define_stat(StatDef {
        id: UNIT_LEVEL,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    })?;
    rules.define_label(
        LEVEL_BASE,
        I18nKey("core:experience.level-base".to_string()),
    )?;
    for id in [COMMANDER_ID, CRUSADE_ID] {
        let content = core_registry()
            .get(id)
            .expect("core ability IDs are registered")
            .content;
        rules.define_label(content, I18nKey(id.to_string()))?;
    }
    Ok(())
}

/// Installs the `core:xp` phase on `state`. A pipeline that names [`XP_PHASE`] needs it first.
pub fn install_xp_phase(state: &mut GameState, content: XpContent) {
    let content = Arc::new(content);
    state
        .phase_rules_mut()
        .register_events(XP_PHASE, move |tx| xp_phase(tx, &content));
}

/// Whether a unit gains experience: it is owned, and carries neither the summoned nor the no-XP
/// component. Guardians have no owner (CMB-26).
fn gains_xp(unit: &Unit) -> bool {
    unit.owner.is_some() && !unit.c.contains_key(SUMMONED) && !unit.c.contains_key(NO_XP)
}

/// Whether an Armsmaster hero's stack gives this unit XP (UNT-04, design): an owned non-hero
/// unit. standard gives it to undead and fantastic units too, so the no-XP tag does not stop it;
/// summoned creatures gain none (spec 02).
fn armsmaster_reaches(unit: &Unit) -> bool {
    unit.owner.is_some() && !unit.c.contains_key(HERO) && !unit.c.contains_key(SUMMONED)
}

/// A unit's XP, 0 when it has none yet.
fn xp_of(unit: &Unit) -> i64 {
    match unit.c.get(EXPERIENCE) {
        Some(Value::Int(n)) => *n,
        _ => 0,
    }
}

fn push_unique_ability(out: &mut Vec<String>, id: &str) {
    if !out.iter().any(|existing| existing == id) {
        out.push(String::from(id));
    }
}

fn append_unit_base_abilities(
    state: &GameState,
    unit: &Unit,
    include_overland_auras: bool,
    include_retained_battle: bool,
    names: &mut Vec<String>,
) {
    let ruleset = state.ruleset();
    if let Some(Value::Text(record)) = unit.c.get(ruleset.unit_type_key.as_str()) {
        if let Some(own) = ruleset.unit_abilities.get(record) {
            for id in own {
                push_unique_ability(names, id);
            }
        }
    }
    if let Some(Value::List(granted)) = unit.c.get(ABILITIES) {
        for item in granted {
            if let Value::Text(id) = item {
                push_unique_ability(names, id);
            }
        }
    }
    if include_retained_battle {
        if let Some(Value::List(items)) =
            unit.c.get(crate::combat_effects::RETAINED_BATTLE_ABILITIES)
        {
            for item in items {
                if let Value::Text(id) = item {
                    push_unique_ability(names, id);
                }
            }
        }
    }
    if include_overland_auras {
        if let Some(owner) = unit.owner {
            if state.wizards.get(&owner).is_some_and(|w| {
                matches!(
                    w.options.get("core:wizardTrait/tactician"),
                    Some(mysteries_core::options::OptionValue::Bool(true))
                )
            }) {
                push_unique_ability(names, COMMANDER_ID);
            }
        }
        if crate::battle_enchant::stationed_in_flying_fortress(state, unit) {
            push_unique_ability(names, crate::abilities::FLYING_ID);
        }
    }
}

/// Collects a unit's abilities with configurable overland aura and retained-battle sources.
pub(crate) fn collect_unit_abilities(
    state: &GameState,
    id: UnitId,
    include_overland_auras: bool,
    include_retained_battle: bool,
) -> Vec<String> {
    let Some(unit) = state.units.get(&id) else {
        return Vec::new();
    };
    let mut names = Vec::new();
    append_unit_base_abilities(
        state,
        unit,
        include_overland_auras,
        include_retained_battle,
        &mut names,
    );
    let enchant_abilities = &state.ruleset().enchant_abilities;
    for (_, ench) in state.enchantments.iter() {
        if ench.target == mysteries_core::state::TargetRef::Unit(id) {
            if let Some(granted) = enchant_abilities.get(&ench.record) {
                for ability in granted {
                    push_unique_ability(&mut names, ability);
                }
            }
        }
    }
    if crate::battle_enchant::mass_invisibility(state, id) {
        push_unique_ability(&mut names, crate::abilities::INVISIBILITY_ID);
    }
    for ability in crate::items::held_item_abilities(state, id) {
        push_unique_ability(&mut names, ability);
    }
    names
}

/// The ability IDs a unit holds: its record's, then the ones granted to it without duplicates.
pub fn held_abilities(state: &GameState, unit: &Unit) -> Vec<String> {
    let mut names = Vec::new();
    append_unit_base_abilities(state, unit, true, false, &mut names);
    names
}

/// All ability IDs a unit currently holds, including abilities granted by unit enchantments
/// (`Ruleset::enchant_abilities`) and battlefield Mass Invisibility.
pub fn unit_abilities(state: &GameState, id: UnitId) -> Vec<String> {
    collect_unit_abilities(state, id, true, false)
}

/// Tactician and Crusade steps the unit holds (UNT-04). Crusade lifts normal units only (HER-05):
/// a hero holding Crusade gains nothing from it.
fn steps(state: &GameState, unit: &Unit) -> i64 {
    let is_hero = unit.c.contains_key(HERO);
    held_abilities(state, unit)
        .iter()
        .filter(|id| *id == COMMANDER_ID || (*id == CRUSADE_ID && !is_hero))
        .count() as i64
}

/// The combat level index of a unit (UNT-04, design): its `LEVEL` component when a rule set
/// one, else the XP threshold index from `levels`, plus one per Tactician and Crusade step. Heroes
/// (HER-05) read the 9-level hero table (`xpHero1`..`xpHero8`, 0 Hero to 8 Demigod) instead of
/// the normal 3-tier thresholds, and Crusade never lifts them. Zero when the unit is absent.
pub fn combat_level(levels: &CombatLevels, state: &GameState, unit: UnitId) -> usize {
    let Some(row) = state.units.get(&unit) else {
        return 0;
    };
    let is_hero = row.c.contains_key(HERO);
    let base = base_level(Some(levels), row, is_hero);
    let heroism = !is_hero
        && state
            .enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Unit(unit) && e.record == "core:spell/heroism");
    // A hero stops at Demigod (8); a normal unit has no upper index here, its level past the
    // table simply carries no bonus. Heroism lifts a normal unit to at least Elite (3).
    let level = if is_hero {
        (base + steps(state, row)).min(8)
    } else if heroism {
        (base + steps(state, row)).max(3)
    } else {
        base + steps(state, row)
    };
    usize::try_from(level.max(0)).unwrap_or(0)
}

fn base_level(levels: Option<&CombatLevels>, row: &Unit, is_hero: bool) -> i64 {
    let xp_base = match levels {
        Some(l) if is_hero => hero_threshold_index(l.hero_thresholds, xp_of(row)),
        Some(l) => threshold_index(l.thresholds, xp_of(row)),
        None => 0,
    };
    match row.c.get(LEVEL) {
        Some(Value::Int(n)) => (*n).clamp(0, if is_hero { 8 } else { 3 }).max(xp_base),
        _ => xp_base,
    }
}

/// Builds the [`StatCtx`] for explaining [`UNIT_LEVEL`] on `unit` using `levels` from the
/// battle ruleset. Returns `None` when `unit` is absent.
pub fn unit_level_ctx(
    levels: Option<&CombatLevels>,
    state: &GameState,
    unit: UnitId,
) -> Option<StatCtx> {
    let row = state.units.get(&unit)?;
    let is_hero = row.c.contains_key(HERO);
    let base = base_level(levels, row, is_hero);
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(UNIT_LEVEL, LEVEL_BASE, base));
    let registry = core_registry();
    for id in held_abilities(state, row) {
        if id == COMMANDER_ID || (id == CRUSADE_ID && !is_hero) {
            if let Ok(ability) = registry.get(&id) {
                ctx.modifiers.push(flat(UNIT_LEVEL, ability.content, 1));
            }
        }
    }
    Some(ctx)
}

/// The hero level index XP reaches on the hero thresholds (HER-05): 0 Hero to 8 Demigod. An
/// `i64::MAX` threshold (an absent `xpHero{n}` key) is never reached, so a missing threshold ends
/// the table.
fn hero_threshold_index(thresholds: [i64; 8], xp: i64) -> i64 {
    thresholds.iter().filter(|t| xp >= **t).count() as i64
}

/// The Armsmaster XP a hero gives each turn per level (UNT-04): 2 with Armsmaster, 3 with Super
/// Armsmaster, `None` without either.
fn armsmaster_rate(state: &GameState, unit: &Unit) -> Option<i64> {
    let names = held_abilities(state, unit);
    if names.iter().any(|id| id == MARSHAL2_ID) {
        Some(3)
    } else if names.iter().any(|id| id == MARSHAL_ID) {
        Some(2)
    } else {
        None
    }
}

/// The level of one unit: its `LEVEL` component when a rule set one, else the XP threshold index,
/// plus one per Tactician and per Crusade it holds. Heroes (HER-05) read the 9-level hero table
/// (`xpHero1`..`xpHero8`, 0 Hero to 8 Demigod) and Crusade never lifts them.
/// `None` when the unit is absent.
pub fn unit_level(content: &XpContent, state: &GameState, unit: UnitId) -> Option<u8> {
    let row = state.units.get(&unit)?;
    let is_hero = row.c.contains_key(HERO);
    let xp_base = if is_hero {
        content.constants.hero_level_from_xp(xp_of(row))
    } else {
        content.constants.level_from_xp(xp_of(row))
    };
    let base = match row.c.get(LEVEL) {
        Some(Value::Int(n)) => (*n).clamp(0, if is_hero { 8 } else { 3 }).max(xp_base),
        _ => xp_base,
    };
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(UNIT_LEVEL, LEVEL_BASE, base));
    let registry = core_registry();
    for id in held_abilities(state, row) {
        if id == COMMANDER_ID || (id == CRUSADE_ID && !is_hero) {
            if let Ok(ability) = registry.get(&id) {
                ctx.modifiers.push(flat(UNIT_LEVEL, ability.content, 1));
            }
        }
    }
    let level = content.rules.stat(UNIT_LEVEL, &ctx).to_int(Rounding::Trunc);
    let level = if is_hero { level.min(8) } else { level };
    u8::try_from(level).ok()
}

/// A stack: the tile and owner its units share (as in `healing`).
type StackKey = (TileRef, Option<WizardId>);

/// The `core:xp` phase. Each unit that gains experience takes 1 XP while it is below the normal
/// cap. Then each stack with an Armsmaster hero gives its non-hero units the best hero gain, at the
/// hero's level after this turn's point (UNT-04, design). Units at or above the cap are not written, so
/// battle experience above it is left alone, and a normal unit never gains past the cap.
pub fn xp_phase(tx: &mut Tx, content: &XpContent) -> Result<PhaseEvents, Reject> {
    let cap = content.constants.normal_cap;
    let hero_cap = tx.state().ruleset().xp_hero_cap.unwrap_or(i64::MAX);
    let state = tx.state();
    let mut xp: BTreeMap<UnitId, i64> = BTreeMap::new();
    for (id, unit) in state.units.iter() {
        let unit_cap = if unit.c.contains_key(HERO) {
            hero_cap
        } else {
            cap
        };
        if gains_xp(unit) && xp_of(unit) < unit_cap {
            xp.insert(*id, xp_of(unit) + 1);
        }
    }
    // A hero raises one `HeroLevelUp` event for each hero level its new XP reaches (HER-05).
    let mut events = PhaseEvents::new();
    for (id, value) in xp.iter() {
        let Some(unit) = state.units.get(id) else {
            continue;
        };
        let Some(owner) = unit.owner.filter(|_| unit.c.contains_key(HERO)) else {
            continue;
        };
        let before = content.constants.hero_level_from_xp(xp_of(unit));
        let after = content.constants.hero_level_from_xp(*value);
        for level in before + 1..=after {
            events.push((
                EventKind::HeroLevelUp { unit: id.0, level },
                Visibility::Owner(owner),
            ));
        }
    }
    // The best Armsmaster gain of each stack, from its heroes' levels after this turn's point.
    let mut gain: BTreeMap<StackKey, i64> = BTreeMap::new();
    for (id, unit) in state.units.iter() {
        if !unit.c.contains_key(HERO) || unit.owner.is_none() {
            continue;
        }
        let Some(rate) = armsmaster_rate(state, unit) else {
            continue;
        };
        let now = xp.get(id).copied().unwrap_or_else(|| xp_of(unit));
        // Heroes read the 9-level hero table (HER-05, T-818); Crusade never lifts a hero.
        let level = if unit.c.contains_key(HERO) {
            content.constants.hero_level_from_xp(now) + steps(state, unit)
        } else {
            content.constants.level_from_xp(now) + steps(state, unit)
        };
        let key = (tile_of(unit), unit.owner);
        let best = gain.entry(key).or_insert(0);
        *best = (*best).max((level + 1) * rate);
    }
    for (id, unit) in state.units.iter() {
        if !armsmaster_reaches(unit) {
            continue;
        }
        let Some(&best) = gain.get(&(tile_of(unit), unit.owner)) else {
            continue;
        };
        let current = xp.get(id).copied().unwrap_or_else(|| xp_of(unit));
        if current < cap {
            xp.insert(*id, (current + best).min(cap));
        }
    }
    for (id, value) in xp {
        UnitWriter::new(tx, id).set_component(EXPERIENCE.to_string(), Value::Int(value));
    }
    Ok(events)
}
