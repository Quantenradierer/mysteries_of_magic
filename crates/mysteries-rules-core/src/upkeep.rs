//! Gold upkeep, the gold shortfall and the reserve caps (T-066; ECO-03, ECO-13, ECO-15, SYS-06;
//! design to design).
//!
//! Unit gold upkeep is a per-unit stat (`UNIT_GOLD`) summed into the owner's total by
//! `Rules::aggregate`, so the total can take the aggregate's own modifiers later (fame,
//! AI difficulty). Building upkeep is the sum of the owner's buildings' records. Numbers come from
//! `ruleConstants`, unit records and building records; nothing is hard-coded.
//!
//! Two phases run them: `core:upkeep` (after gold, before cities) and `core:caps` (after
//! cities, before the turn starts). Both are closures over an [`UpkeepContent`], installed with
//! [`install_upkeep_phases`].

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::battle::engaged;
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{RuleProfile, Unit, WizardWriter, OWNER};
use mysteries_core::{EventKind, GameState, Reject, Tx, Visibility};
use mysteries_rules::{ContentId, CtxShape, I18nKey, Rules, RulesError, StatCtx, StatDef, StatId};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{EnchId, UnitId, WizardId};
use mysteries_std::value::Value;

use crate::ai_difficulty::{pcts_for, scale_city, terms as ai_terms, AiCityPcts, AI_DIFFICULTY};
use crate::city::flat;
use crate::combat::{HERO, SUMMONED};
use crate::phase::wizard_order;
use crate::setup::{BUILDINGS, UNIT_TYPE};

const GABRIEL_ID: &str = "core:unit/gabriel";

/// A candidate enchantment or summoned unit removable when mana reserve cannot cover upkeep.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ManaUpkeepItem {
    Ench(EnchId, i64),
    Unit(UnitId, i64),
}

impl ManaUpkeepItem {
    fn upkeep(self) -> i64 {
        match self {
            Self::Ench(_, upkeep) | Self::Unit(_, upkeep) => upkeep,
        }
    }
}

/// Whether a gold shortfall disbands heroes after all normal units are gone (always false).
pub fn gold_shortfall_disbands_heroes(_state: &GameState) -> bool {
    false
}

/// Orders mana shortfall removals deterministically (newest-first).
pub fn mana_shortfall_order(_tx: &mut Tx, _wizard: WizardId, _items: &mut [ManaUpkeepItem]) {}

/// A unit's mana upkeep.
pub fn unit_mana_upkeep(
    _state: &GameState,
    unit: &Unit,
    spec: &UnitUpkeep,
    _gold_divisor: i64,
) -> i64 {
    let is_hero = spec.hero || unit.c.contains_key(HERO) || spec.id == GABRIEL_ID;
    let is_summon = unit.c.contains_key(SUMMONED) || (!spec.normal && !is_hero);
    if is_summon {
        // A creature that rose from the dead costs half again (standard).
        if unit.c.contains_key(crate::battle_damage::RISEN) {
            return spec.mana.saturating_mul(3) / 2;
        }
        return spec.mana;
    }
    spec.mana
}

/// The upkeep phase (ECO-03, ECO-13): buildings and units are paid from the reserve, and a human
/// short of gold loses normal units.
pub const UPKEEP: &str = "core:upkeep";
/// The caps phase (SYS-06): reserves above the cap are cut to it at the end of the turn.
pub const CAPS: &str = "core:caps";

/// One unit's gold upkeep per turn (ECO-15), by unit record. Per-unit stat, evaluated for each
/// unit of a wizard.
pub const UNIT_GOLD: StatId = StatId(220);
/// A wizard's total unit gold upkeep: the aggregate of `UNIT_GOLD` over the wizard's units.
pub const UNITS_GOLD: StatId = StatId(221);

/// Named integers the upkeep phases read (`ruleConstants`).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UpkeepConstants {
    /// Unit gold upkeep is cost / divisor, rounded up, unless the record sets it (ECO-15).
    pub gold_divisor: i64,
    /// Gold and mana reserves are capped at this at the end of the turn (SYS-06).
    pub gold_cap: i64,
}

/// A `ruleConstants` key the upkeep phases need and the record lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingUpkeepConstant(pub &'static str);

impl UpkeepConstants {
    /// Reads the upkeep constants from a `ruleConstants` table.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<UpkeepConstants, MissingUpkeepConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingUpkeepConstant(key));
        let gold_divisor = get("upkeepGoldDivisor")?;
        if gold_divisor <= 0 {
            return Err(MissingUpkeepConstant("upkeepGoldDivisor"));
        }
        Ok(UpkeepConstants {
            gold_divisor,
            gold_cap: get("goldCap")?,
        })
    }
}

/// A unit record's upkeep (ECO-13, ECO-15), read from the record by the caller.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UnitUpkeep {
    /// The unit record's ID; its label is the ID, and it is the key a unit's type component holds.
    pub id: String,
    /// The content source the upkeep stat names in explain traces.
    pub content: ContentId,
    /// The record's production cost.
    pub cost: i64,
    /// The record's own gold upkeep, if it sets one.
    pub gold: Option<i64>,
    /// Mana upkeep per turn, paid from the owner's reserve after the power phase (ECO-09,
    /// T-071a). Zero when the record has none.
    pub mana: i64,
    /// Whether a shortfall may disband units of this record (normal units only).
    pub normal: bool,
    /// Whether this record is a hero (`UnitClass::Hero`).
    pub hero: bool,
    /// Core unit-type table index for the `0x22` mana-upkeep bit test (`core.gabriel-mana-upkeep-bit-test`).
    pub type_index: Option<u32>,
}

/// A building record's gold upkeep per turn (ECO-03).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BuildingUpkeep {
    pub id: String,
    pub gold: i64,
}

/// Why an [`UpkeepContent`] could not be built.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum UpkeepContentError {
    /// A `ruleConstants` key is missing or not usable.
    Constant(MissingUpkeepConstant),
    /// A stat or label was defined twice.
    Rules(RulesError),
    /// A unit record has a negative cost or upkeep.
    Negative(String),
}

/// Content the upkeep phases read, built by the caller from `ruleConstants`, unit
/// records and building records. It is the same for every game with the same content.
#[derive(Debug)]
pub struct UpkeepContent {
    pub rules: Rules,
    pub constants: UpkeepConstants,
    /// Unit records by ID.
    pub units: BTreeMap<String, UnitUpkeep>,
    /// Building upkeep by building ID.
    pub buildings: BTreeMap<String, i64>,
    /// The AI difficulty percentages by difficulty index (AI-09, T-097b): building upkeep and unit
    /// gold upkeep of an AI wizard. Empty means 100. Set by [`UpkeepContent::with_ai_city_pcts`].
    pub ai_city: Vec<AiCityPcts>,
}

impl UpkeepContent {
    /// Builds the content. Labels are defined for every unit record's `content` source.
    pub fn new(
        values: &BTreeMap<String, i64>,
        units: Vec<UnitUpkeep>,
        buildings: Vec<BuildingUpkeep>,
    ) -> Result<UpkeepContent, UpkeepContentError> {
        let constants =
            UpkeepConstants::from_values(values).map_err(UpkeepContentError::Constant)?;
        let mut rules = Rules::new();
        define_upkeep_stats(&mut rules).map_err(UpkeepContentError::Rules)?;
        let mut unit_table = BTreeMap::new();
        for unit in units {
            if unit.cost < 0 || unit.gold.is_some_and(|g| g < 0) {
                return Err(UpkeepContentError::Negative(unit.id));
            }
            rules
                .define_label(unit.content, I18nKey(unit.id.clone()))
                .map_err(UpkeepContentError::Rules)?;
            unit_table.insert(unit.id.clone(), unit);
        }
        let mut building_table = BTreeMap::new();
        for building in buildings {
            if building.gold < 0 {
                return Err(UpkeepContentError::Negative(building.id));
            }
            building_table.insert(building.id, building.gold);
        }
        Ok(UpkeepContent {
            rules,
            constants,
            units: unit_table,
            buildings: building_table,
            ai_city: Vec::new(),
        })
    }

    /// Sets the AI difficulty percentages by difficulty index (AI-09, T-097b).
    pub fn with_ai_city_pcts(mut self, pcts: Vec<AiCityPcts>) -> UpkeepContent {
        self.ai_city = pcts;
        self
    }

    /// The gold a unit of record `id` costs per turn (ECO-15): the record's own value, else its
    /// cost divided by the divisor, rounded up. `None` for an unknown record.
    pub fn unit_gold(&self, id: &str) -> Option<i64> {
        let unit = self.units.get(id)?;
        Some(unit_gold_of(unit, self.constants.gold_divisor))
    }
}

/// Gold per turn of one unit from its cost, optional explicit upkeep, and divisor (ECO-15).
pub fn unit_gold_from_cost(cost: i64, explicit_gold: Option<i64>, divisor: i64) -> i64 {
    match explicit_gold {
        Some(gold) => gold,
        // Ceiling division for non-negative costs.
        None if divisor > 0 => (cost + divisor - 1).div_euclid(divisor),
        None => 0,
    }
}

/// Whether `unit` pays no gold upkeep: summoned units, Noble heroes (UNT-11) and undead units,
/// whether they rose from a battle or were made undead by Black Channels (core
/// `core rule`).
pub fn is_gold_upkeep_free(state: &GameState, id: UnitId, unit: &Unit) -> bool {
    unit.c.contains_key(SUMMONED)
        || unit.c.contains_key(crate::battle_damage::RISEN)
        || mysteries_core::cities::is_undead(state, id)
        || crate::abilities::is_noble(state, id)
}

/// Gold per turn of one unit record (ECO-15).
fn unit_gold_of(unit: &UnitUpkeep, divisor: i64) -> i64 {
    unit_gold_from_cost(unit.cost, unit.gold, divisor)
}

/// Defines the two upkeep stats. Per-unit upkeep is a unit stat with no base; the wizard total
/// is an aggregate floored at 0 (ECO-15).
pub fn define_upkeep_stats(rules: &mut Rules) -> Result<(), RulesError> {
    rules.define_stat(StatDef {
        id: UNIT_GOLD,
        ctx: CtxShape::Unit,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    })?;
    rules.define_label(
        AI_DIFFICULTY,
        I18nKey(String::from("core:ai.difficulty")),
    )?;
    rules.define_stat(StatDef {
        id: UNITS_GOLD,
        ctx: CtxShape::Wizard,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: Some((Fx::ZERO, Fx::from_int(i64::from(u32::MAX)))),
    })
}

/// One unit of a wizard, read for the upkeep phase.
struct Upkept {
    id: UnitId,
    content: ContentId,
    gold: i64,
    mana: i64,
    normal: bool,
    hero: bool,
    engaged: bool,
    /// A unit with carry capacity: a gold shortfall never dismisses it.
    transport: bool,
    disbanded: bool,
}

/// Installs the upkeep and caps phases on `state`. A pipeline that names [`UPKEEP`] or
/// [`CAPS`] needs it before it runs.
pub fn install_upkeep_phases(state: &mut GameState, content: UpkeepContent) {
    let content = Arc::new(content);
    let upkeep = Arc::clone(&content);
    let caps = Arc::clone(&content);
    let rules = state.phase_rules_mut();
    rules.register_events(UPKEEP, move |tx| upkeep_phase(tx, &upkeep));
    rules.register_events(CAPS, move |tx| caps_phase(tx, &caps));
}

/// The gold a wizard owes for its buildings: the upkeep of each building in its cities (ECO-03).
pub fn wizard_building_gold_upkeep(
    state: &GameState,
    wizard: WizardId,
    buildings: &BTreeMap<String, i64>,
    ai_city: &[AiCityPcts],
) -> i64 {
    let pct = pcts_for(state, ai_city, Some(wizard)).building_upkeep;
    let mut total: i64 = 0;
    for (_, city) in state.cities.iter() {
        if !owned_by(city.c.get(OWNER), wizard) {
            continue;
        }
        let Some(Value::List(list)) = city.c.get(BUILDINGS) else {
            continue;
        };
        // An AI owner's percentage scales each city's upkeep, truncated (standard).
        let mut city_total: i64 = 0;
        for item in list {
            if let Value::Text(id) = item {
                let gold = buildings.get(id).copied().unwrap_or(0);
                city_total = city_total.saturating_add(gold);
            }
        }
        total = total.saturating_add(scale_city(state, city_total, pct));
    }
    total
}

/// The gold a wizard owes for its units after fame reduction, using a per-record gold lookup
/// (ECO-03, ECO-15).
pub fn wizard_unit_gold_upkeep(
    state: &GameState,
    wizard: WizardId,
    unit_gold: &BTreeMap<String, i64>,
) -> i64 {
    let raw: i64 = state
        .units
        .iter()
        .filter(|(uid, u)| u.owner == Some(wizard) && !is_gold_upkeep_free(state, **uid, u))
        .filter_map(|(_, u)| type_of(u).and_then(|r| unit_gold.get(r).copied()))
        .sum();
    let fame = state.wizards.get(&wizard).map_or(0, |w| {
        (w.fame + crate::offers::enchant_fame(state, wizard)).max(0)
    });
    raw.saturating_sub(fame).max(0)
}

/// The gold a wizard owes for its buildings: the upkeep of each building in its cities (ECO-03).
fn building_upkeep(state: &GameState, wizard: WizardId, c: &UpkeepContent) -> i64 {
    wizard_building_gold_upkeep(state, wizard, &c.buildings, &c.ai_city)
}

fn owned_by(owner: Option<&Value>, wizard: WizardId) -> bool {
    matches!(owner, Some(Value::Int(n)) if u32::try_from(*n).ok() == Some(wizard.0))
}

/// The upkeep phase (ECO-03, ECO-13, ECO-15). For each wizard in order:
/// 1. the due gold is the buildings' upkeep plus the aggregate of the units' upkeep;
/// 2. the reserve pays it. A human short of gold disbands normal units, newest (highest ID)
///    first, until the reserve covers the rest; heroes, summons and ships stay, and no building
///    is sold. An AI wizard is floored at 0 instead (ECO-13).
///
/// Each disbanded unit is one event for its owner.
fn upkeep_phase(tx: &mut Tx, c: &UpkeepContent) -> Result<PhaseEvents, Reject> {
    let mut events: PhaseEvents = Vec::new();
    for wizard in wizard_order(tx, "upkeep") {
        let state = tx.state();
        let Some(row) = state.wizards.get(&wizard) else {
            continue;
        };
        let profile = row.rule_profile;
        let reserve = row.gold;
        let reserve_mana = row.mana;
        let buildings = building_upkeep(state, wizard, c);
        let unit_pct = pcts_for(state, &c.ai_city, Some(wizard)).unit_gold_upkeep;

        // Owned units, in ascending ID order (`BTreeMap` order), with their gold upkeep.
        let mut units: Vec<Upkept> = Vec::new();
        for (id, unit) in state.units.iter() {
            if unit.owner != Some(wizard) {
                continue;
            }
            let (content, mut gold, mana, normal, hero) =
                match type_of(unit).and_then(|t| c.units.get(t)) {
                    Some(spec) => (
                        spec.content,
                        unit_gold_of(spec, c.constants.gold_divisor),
                        unit_mana_upkeep(state, unit, spec, c.constants.gold_divisor),
                        // The undead cost no gold: a shortfall spares them.
                        spec.normal
                            && !unit.c.contains_key(crate::battle_damage::RISEN)
                            && !mysteries_core::cities::is_undead(state, *id),
                        spec.hero || unit.c.contains_key(HERO),
                    ),
                    None => (ContentId(0), 0, 0, false, unit.c.contains_key(HERO)),
                };
            // A summoned unit costs mana upkeep only, no gold or food (UNT-11).
            if is_gold_upkeep_free(state, *id, unit) {
                gold = 0;
            }
            units.push(Upkept {
                id: *id,
                content,
                gold,
                mana,
                normal,
                hero,
                engaged: engaged(state, *id),
                transport: mysteries_core::transport::capacity(state, unit) > 0,
                disbanded: false,
            });
        }
        let entities: Vec<StatCtx> = units
            .iter()
            .map(|u| StatCtx {
                unit: Some(u.id),
                wizard: Some(wizard),
                modifiers: {
                    // An AI owner's unit gold upkeep percentage (AI-09, T-097b), per unit.
                    let mut m = alloc::vec![flat(UNIT_GOLD, u.content, u.gold)];
                    m.extend(ai_terms(UNIT_GOLD, unit_pct));
                    m
                },
            })
            .collect();
        let owner_ctx = StatCtx {
            unit: None,
            wizard: Some(wizard),
            modifiers: Vec::new(),
        };
        let fame = (row.fame + crate::offers::enchant_fame(state, wizard)).max(0);
        let units_due = c
            .rules
            .aggregate(UNITS_GOLD, UNIT_GOLD, &entities, &owner_ctx)
            .to_int(Rounding::Trunc)
            .saturating_sub(fame)
            .max(0);
        let due = buildings.saturating_add(units_due);

        let noble = crate::abilities::hero_noble_gold(state, wizard);
        let mut gold = reserve
            .checked_add(noble)
            .and_then(|g| g.checked_sub(due))
            .ok_or(Reject::Overflow)?;
        if gold < 0 && profile == RuleProfile::Human {
            // Newest normal units first: the highest IDs, in descending order. As in core
            // (`standard rule`), only a unit that costs gold leaves, and never a transport.
            for idx in (0..units.len()).rev() {
                if gold >= 0 {
                    break;
                }
                let u = &units[idx];
                if u.normal && u.gold > 0 && !u.transport && !u.engaged && !u.disbanded {
                    disband_gold_unit(tx, wizard, &mut units, idx, &mut gold, &mut events)?;
                }
            }
            // Options `core.heroes-leave-on-gold-shortfall`: when gold is still negative after all
            // normal units leave, non-engaged heroes leave too, newest first.
            if gold < 0 && gold_shortfall_disbands_heroes(tx.state()) {
                for idx in (0..units.len()).rev() {
                    if gold >= 0 {
                        break;
                    }
                    let u = &units[idx];
                    if u.hero && u.gold > 0 && !u.engaged && !u.disbanded {
                        disband_gold_unit(tx, wizard, &mut units, idx, &mut gold, &mut events)?;
                    }
                }
            }
        }
        if gold < 0 {
            gold = 0;
        }
        // Mana upkeep comes out of the reserve after the power phase (ECO-09): units, then the
        // enchantments the wizard cast (MAG-14). On shortfall, `mana_shortfall_order` chooses
        // between deterministic newest-first order (fixed) and seeded random order.
        let state = tx.state();
        let units_mana = units
            .iter()
            .filter(|u| !u.disbanded)
            .try_fold(0i64, |sum, u| sum.checked_add(u.mana))
            .ok_or(Reject::Overflow)?;
        let mut mana_due = units_mana
            .checked_add(mysteries_core::enchant::mana_upkeep(state, wizard))
            .ok_or(Reject::Overflow)?;
        let mut ended: Vec<ManaUpkeepItem> = Vec::new();
        if mana_due > reserve_mana {
            let mut candidates: Vec<ManaUpkeepItem> =
                mysteries_core::enchant::cast_by(state, wizard)
                    .into_iter()
                    .rev()
                    .filter_map(|id| {
                        let upkeep = state.enchantments.get(&id).map_or(0, |e| e.upkeep);
                        (upkeep > 0).then_some(ManaUpkeepItem::Ench(id, upkeep))
                    })
                    .collect();
            for u in units.iter().rev() {
                if !u.disbanded && !u.engaged && u.mana > 0 {
                    candidates.push(ManaUpkeepItem::Unit(u.id, u.mana));
                }
            }
            mana_shortfall_order(tx, wizard, &mut candidates);
            for item in candidates {
                if mana_due <= reserve_mana {
                    break;
                }
                mana_due = mana_due
                    .checked_sub(item.upkeep())
                    .ok_or(Reject::Overflow)?;
                ended.push(item);
            }
        }
        for item in ended {
            match item {
                ManaUpkeepItem::Ench(id, _) => {
                    events.extend(mysteries_core::enchant::remove_with_events(tx, id, true));
                }
                ManaUpkeepItem::Unit(id, _) => {
                    if let Some((drowned, item_events)) =
                        mysteries_core::transport::lose_with_events(tx, id)
                    {
                        record_disbanded(&mut events, wizard, id, &drowned);
                        events.extend(item_events);
                    }
                }
            }
        }
        let mana = reserve_mana
            .checked_sub(mana_due)
            .ok_or(Reject::Overflow)?
            .max(0);
        let mut writer = WizardWriter::new(tx, wizard);
        writer.set_gold(gold);
        writer.set_mana(mana);
    }
    Ok(events)
}

fn record_disbanded(
    events: &mut Vec<(EventKind, Visibility)>,
    wizard: WizardId,
    unit_id: UnitId,
    drowned: &[UnitId],
) {
    events.push((
        EventKind::UnitDisbanded {
            unit: unit_id.0,
            wizard: wizard.0,
            shortfall: true,
        },
        Visibility::Owner(wizard),
    ));
    for &passenger in drowned {
        events.push((
            EventKind::UnitDisbanded {
                unit: passenger.0,
                wizard: wizard.0,
                shortfall: true,
            },
            Visibility::Owner(wizard),
        ));
    }
}

fn disband_gold_unit(
    tx: &mut Tx,
    wizard: WizardId,
    units: &mut [Upkept],
    idx: usize,
    gold: &mut i64,
    events: &mut Vec<(EventKind, Visibility)>,
) -> Result<(), Reject> {
    let unit_id = units[idx].id;
    let Some((drowned, item_events)) = mysteries_core::transport::lose_with_events(tx, unit_id)
    else {
        return Ok(());
    };
    units[idx].disbanded = true;
    *gold = gold.checked_add(units[idx].gold).ok_or(Reject::Overflow)?;
    for &passenger in &drowned {
        if let Some(p_unit) = units.iter_mut().find(|u| u.id == passenger) {
            p_unit.disbanded = true;
            *gold = gold.checked_add(p_unit.gold).ok_or(Reject::Overflow)?;
        }
    }
    record_disbanded(events, wizard, unit_id, &drowned);
    events.extend(item_events);
    Ok(())
}

/// Builds the [`StatCtx`] for explaining [`UNIT_GOLD`] on `unit`, given its base record `gold`
/// upkeep and `source` label ID. Summoned units and nobles have 0 gold upkeep; AI owners apply
/// their difficulty `unit_gold_upkeep` percentage.
pub fn unit_gold_ctx(
    state: &GameState,
    ai_city: &[AiCityPcts],
    unit: UnitId,
    gold: i64,
    source: ContentId,
) -> Option<StatCtx> {
    let row = state.units.get(&unit)?;
    let effective_gold = if row.c.contains_key(SUMMONED) || crate::abilities::is_noble(state, unit)
    {
        0
    } else {
        gold
    };
    let unit_pct = pcts_for(state, ai_city, row.owner).unit_gold_upkeep;
    let mut modifiers = alloc::vec![flat(UNIT_GOLD, source, effective_gold)];
    modifiers.extend(ai_terms(UNIT_GOLD, unit_pct));
    Some(StatCtx {
        unit: Some(unit),
        wizard: row.owner,
        modifiers,
    })
}

/// The unit record a unit was made from, if any.
fn type_of(unit: &Unit) -> Option<&str> {
    match unit.c.get(UNIT_TYPE)? {
        Value::Text(id) => Some(id.as_str()),
        _ => None,
    }
}

/// The caps phase (SYS-06): gold above the cap is cut to the cap.
fn caps_phase(tx: &mut Tx, c: &UpkeepContent) -> Result<PhaseEvents, Reject> {
    let cap = c.constants.gold_cap;
    let over: Vec<(WizardId, i64)> = tx
        .state()
        .wizards
        .iter()
        .filter(|(_, w)| w.gold > cap)
        .map(|(id, _)| (*id, cap))
        .collect();
    for (wizard, gold) in over {
        WizardWriter::new(tx, wizard).set_gold(gold);
    }
    Ok(Vec::new())
}
