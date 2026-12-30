//! Healing by location (T-074a; UNT-05; design, design).
//!
//! The `core:heal` phase heals every damaged unit at the end of the turn. A unit heals a share
//! of its total hits by where it stands: 5% in the field, 10% in a city, 1/6 in a city with an
//! Beastkeepers' Guild, and 20% more when its stack holds a healer. The share is the stat
//! `HEAL_PARTS`, in sixtieths of the total hits (5% is 3, 10% is 6, 1/6 is 10, 20% is 12), so every
//! rate is exact. The parts come from `ruleConstants`; the Beastkeepers' Guild building is named by the
//! caller, since the building record does not yet carry a healing flag.
//!
//! Undead and Death units (the no-heal component) do not heal. Units heal only by location; the
//! Life enchantments that heal a whole stack (Spring of Life, Herb Mastery) come later.

use alloc::collections::BTreeMap;
use alloc::string::{String, ToString};
use alloc::sync::Arc;
use alloc::vec::Vec;

use mysteries_core::battle::{FIGURES_KEY, HITS_KEY, WOUNDS_KEY};
use mysteries_core::phase::PhaseEvents;
use mysteries_core::state::{GameState, Unit, UnitWriter};
use mysteries_core::units::tile_of;
use mysteries_core::{conquest, Reject, Tx};
use mysteries_map::TileRef;
use mysteries_rules::{ContentId, CtxShape, I18nKey, Rules, RulesError, StatCtx, StatDef, StatId};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{UnitId, WizardId};
use mysteries_std::value::Value;

use crate::city::flat;
use crate::experience::held_abilities;
use crate::phase::city_owner;
use crate::setup::BUILDINGS;

/// The healing phase (UNT-05): units heal by location at the end of the turn.
pub const HEAL_PHASE: &str = "core:heal";
/// The heal share of a unit's total hits, in sixtieths (`HEAL_PARTS` / 60).
pub const HEAL_PARTS: StatId = StatId(241);
/// The sixtieths of the total hits that make one whole: a share is `parts / HEAL_UNIT`.
pub const HEAL_UNIT: i64 = 60;
/// The RNG stream fractional healing remainders draw from (`T-953`, design), keyed by unit ID.
pub const HEAL_STREAM: &str = "heal";
/// The no-heal tag: undead and Death units do not heal (UNT-05). Set by the caller until unit
/// tags come with content.
pub const NO_HEAL: &str = "core:component/no-heal";
/// The healer ability: a stack with one heals each of its units by the healer share (UNT-05).
pub const HEALER_ID: &str = "core:ability/healer";

/// The field share (5%, 3 sixtieths).
const FIELD_ID: ContentId = ContentId(1030);
/// The city share (10%, 6 sixtieths).
const CITY_ID: ContentId = ContentId(1031);
/// The Beastkeepers' Guild share (1/6, 10 sixtieths).
const GUILD_ID: ContentId = ContentId(1032);
/// The healer share (20%, 12 sixtieths).
const HEALER_SHARE_ID: ContentId = ContentId(1033);

/// Named integers the healing phase reads (`ruleConstants`), in sixtieths of total hits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HealConstants {
    /// The share healed in the field (3, which is 5%).
    pub field: i64,
    /// The share healed in a city (6, which is 10%).
    pub city: i64,
    /// The share healed in a city with an Beastkeepers' Guild (10, which is 1/6).
    pub guild: i64,
    /// The share a healer adds to its stack (12, which is 20%).
    pub healer: i64,
}

/// A `ruleConstants` key the healing phase needs and the table lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingHealConstant(pub &'static str);

impl HealConstants {
    /// Reads the constants from a `ruleConstants` table.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<HealConstants, MissingHealConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingHealConstant(key));
        Ok(HealConstants {
            field: get("healFieldParts")?,
            city: get("healCityParts")?,
            guild: get("healGuildParts")?,
            healer: get("healHealerParts")?,
        })
    }
}

/// Why the healing content cannot be built.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum HealContentError {
    Constant(MissingHealConstant),
    Rules(RulesError),
}

/// The healing phase's content: its constants, the Beastkeepers' Guild building ID and the
/// `HEAL_PARTS` stat it evaluates.
pub struct HealContent {
    pub constants: HealConstants,
    /// The building that gives a city the guild share (`None`: no building does).
    pub guild: Option<String>,
    rules: Rules,
}

impl HealContent {
    /// Builds the content from a `ruleConstants` table and the Beastkeepers' Guild building ID.
    pub fn new(
        values: &BTreeMap<String, i64>,
        guild: Option<String>,
    ) -> Result<HealContent, HealContentError> {
        let constants = HealConstants::from_values(values).map_err(HealContentError::Constant)?;
        let mut rules = Rules::new();
        define_heal_stats(&mut rules).map_err(HealContentError::Rules)?;
        Ok(HealContent {
            constants,
            guild,
            rules,
        })
    }
}

/// Defines `HEAL_PARTS`: no base, the sum of its flat modifiers, unclamped.
pub fn define_heal_stats(rules: &mut Rules) -> Result<(), RulesError> {
    rules.define_stat(StatDef {
        id: HEAL_PARTS,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    })?;
    for (id, key) in [
        (FIELD_ID, "core:heal.field"),
        (CITY_ID, "core:heal.city"),
        (GUILD_ID, "core:heal.guild"),
        (HEALER_SHARE_ID, "core:heal.healer"),
    ] {
        rules.define_label(id, I18nKey(key.to_string()))?;
    }
    Ok(())
}

/// Installs the `core:heal` phase on `state`. A pipeline that names [`HEAL_PHASE`] needs it first.
pub fn install_heal_phase(state: &mut GameState, content: HealContent) {
    let content = Arc::new(content);
    state
        .phase_rules_mut()
        .register_events(HEAL_PHASE, move |tx| heal_phase(tx, &content));
}

/// A unit's hit points: its figures, the hits per figure, and the wounds on the front figure.
pub(crate) struct Hits {
    pub(crate) figures: i64,
    pub(crate) per_figure: i64,
    pub(crate) wounds: i64,
}

fn int(unit: &Unit, key: &str) -> Option<i64> {
    match unit.c.get(key) {
        Some(Value::Int(n)) => Some(*n),
        _ => None,
    }
}

/// The unit's total hits now and at full strength. The component values the battle wrote win
/// over the record's profile, as in `mysteries_core::battle`.
pub(crate) fn hits_of(state: &GameState, unit: &Unit) -> (Hits, i64) {
    let typed = mysteries_core::battle::record_profile(state.ruleset(), unit);
    let per_figure = int(unit, HITS_KEY)
        .or_else(|| typed.map(|p| i64::from(p.hits)))
        .unwrap_or(1)
        .max(1);
    let max_figures = typed.map_or(1, |p| i64::from(p.figures)).max(1);
    let figures = int(unit, FIGURES_KEY).unwrap_or(max_figures).max(1);
    let wounds = int(unit, WOUNDS_KEY).unwrap_or(0).clamp(0, per_figure - 1);
    let max_total = max_figures * per_figure;
    (
        Hits {
            figures,
            per_figure,
            wounds,
        },
        max_total,
    )
}

/// The current total hits: the living figures' hits less the wounds on the front figure.
fn total(hits: &Hits) -> i64 {
    hits.figures * hits.per_figure - hits.wounds
}

/// The heal share of one unit, in sixtieths of its total hits: the location share, plus the
/// healer share when its stack holds a healer.
fn parts_ctx(content: &HealContent, location: Location, healer: bool) -> StatCtx {
    let mut ctx = StatCtx::default();
    let base = match location {
        Location::Field => (FIELD_ID, content.constants.field),
        Location::City => (CITY_ID, content.constants.city),
        Location::Guild => (GUILD_ID, content.constants.guild),
    };
    ctx.modifiers.push(flat(HEAL_PARTS, base.0, base.1));
    if healer {
        ctx.modifiers
            .push(flat(HEAL_PARTS, HEALER_SHARE_ID, content.constants.healer));
    }
    ctx
}

/// The `HEAL_PARTS` stat context for `unit_id`, for explain queries. Returns `None` when the
/// unit is missing, and an empty context (0 parts) when the unit carries [`NO_HEAL`].
pub fn unit_heal_parts_ctx(
    state: &GameState,
    content: &HealContent,
    unit_id: UnitId,
) -> Option<StatCtx> {
    let unit = state.units.get(&unit_id)?;
    if unit.c.contains_key(NO_HEAL) {
        return Some(StatCtx::default());
    }
    let tile = tile_of(unit);
    let location = location_of(state, content, unit, tile);
    let healer = state.units.iter().any(|(_, other)| {
        other.owner == unit.owner
            && tile_of(other) == tile
            && held_abilities(state, other).iter().any(|a| a == HEALER_ID)
    });
    Some(parts_ctx(content, location, healer))
}

/// Where a unit stands for healing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Location {
    Field,
    City,
    Guild,
}

/// The location of a unit: in a city of its owner, with or without the guild building.
fn location_of(state: &GameState, content: &HealContent, unit: &Unit, tile: TileRef) -> Location {
    let Some(city_id) = conquest::city_at(state, tile) else {
        return Location::Field;
    };
    let Some(city) = state.cities.get(&city_id) else {
        return Location::Field;
    };
    if city_owner(city) != unit.owner {
        return Location::Field;
    }
    let guilded = match (&content.guild, city.c.get(BUILDINGS)) {
        (Some(guild), Some(Value::List(list))) => list
            .iter()
            .any(|item| matches!(item, Value::Text(id) if id == guild)),
        _ => false,
    };
    if guilded {
        Location::Guild
    } else {
        Location::City
    }
}

/// The unit's own stack key: its tile and owner. Units on one key form a stack.
type StackKey = (TileRef, Option<WizardId>);

/// Whether a unit regenerates (T-816): its record or a granted ability is Regeneration, or an
/// enchantment on it grants the ability (`Ruleset::enchant_abilities`, Regeneration the spell).
pub fn regenerates(state: &GameState, id: UnitId, unit: &Unit) -> bool {
    let named = |name: &String| name == crate::abilities::REGENERATION_ID;
    if held_abilities(state, unit).iter().any(named) {
        return true;
    }
    if crate::items::held_item_abilities(state, id).contains(&crate::abilities::REGENERATION_ID) {
        return true;
    }
    state.enchantments.iter().any(|(_, e)| {
        e.target == mysteries_core::state::TargetRef::Unit(id)
            && state
                .ruleset()
                .enchant_abilities
                .get(&e.record)
                .is_some_and(|names| names.iter().any(named))
    })
}

/// A planned unit heal before the fractional remainder draw.
struct PlannedHeal {
    id: UnitId,
    current: i64,
    max_total: i64,
    per_figure: i64,
    whole_all: bool,
    parts: i64,
    extra: i64,
}

/// Inspects damaged units in ascending `UnitId` order and returns each candidate heal.
fn plan(state: &GameState, content: &HealContent) -> Vec<PlannedHeal> {
    let mut healers: BTreeMap<StackKey, bool> = BTreeMap::new();
    for (_, unit) in state.units.iter() {
        if held_abilities(state, unit).iter().any(|a| a == HEALER_ID) {
            healers.insert((tile_of(unit), unit.owner), true);
        }
    }
    let mut out = Vec::new();
    for (id, unit) in state.units.iter() {
        let tile = tile_of(unit);
        let (hits, max_total) = hits_of(state, unit);
        let current = total(&hits);
        if current >= max_total {
            continue;
        }
        // Regeneration has no overland rule: the unit heals as any other (standard,
        // design verification). Its full heal comes after a battle (`combat::end_battle`).
        if unit.c.contains_key(NO_HEAL) {
            continue;
        }
        // Spring of Life and Herb Mastery heal the whole stack in full (T-812, T-812b).
        let whole_all = unit.owner.is_some_and(|o| {
            mysteries_core::enchant::world_sum_by(state, o, "global:healAll") != 0
        }) || conquest::city_at(state, tile).is_some_and(|c| {
            mysteries_core::enchant::sum_on(
                state,
                mysteries_core::state::TargetRef::City(c),
                "city:heal",
            ) != 0
        });
        if whole_all {
            out.push(PlannedHeal {
                id: *id,
                current,
                max_total,
                per_figure: hits.per_figure,
                whole_all: true,
                parts: 0,
                extra: 0,
            });
            continue;
        }
        let location = location_of(state, content, unit, tile);
        let healer = healers.get(&(tile, unit.owner)).copied().unwrap_or(false);
        let ctx = parts_ctx(content, location, healer);
        let parts = content.rules.stat(HEAL_PARTS, &ctx).to_int(Rounding::Trunc);
        // Endurance heals more hits each turn (`unit:healHits`, T-820).
        let extra = mysteries_core::enchant::sum_on(
            state,
            mysteries_core::state::TargetRef::Unit(*id),
            "unit:healHits",
        )
        .max(0);
        out.push(PlannedHeal {
            id: *id,
            current,
            max_total,
            per_figure: hits.per_figure,
            whole_all: false,
            parts: parts.max(0),
            extra,
        });
    }
    out
}

/// The `core:heal` phase. Each damaged unit heals by its location (and a healer in its stack),
/// up to its full hits. When `max_total × parts` is not divisible by `HEAL_UNIT`, the remainder
/// `rem` (`1..60`) grants `+1` hit on a `1..=60` die roll (`roll <= rem`) on [`HEAL_STREAM`],
/// matching core `core rule`'s `Random(fraction)`. Whole-number shares draw no dice. Undamaged
/// units and units with the no-heal tag are not written.
pub fn heal_phase(tx: &mut Tx, content: &HealContent) -> Result<PhaseEvents, Reject> {
    let entries = plan(tx.state(), content);
    for entry in entries {
        if entry.whole_all {
            let mut writer = UnitWriter::new(tx, entry.id);
            writer.set_component(
                FIGURES_KEY.to_string(),
                Value::Int((entry.max_total + entry.per_figure - 1) / entry.per_figure),
            );
            writer.set_component(WOUNDS_KEY.to_string(), Value::Int(0));
            continue;
        }
        let numerator = entry.max_total.saturating_mul(entry.parts);
        let whole = numerator / HEAL_UNIT;
        let rem = numerator % HEAL_UNIT;
        let bonus = if rem > 0 {
            let roll = i64::from(tx.draw_die(HEAL_STREAM, u64::from(entry.id.0), HEAL_UNIT as u32));
            i64::from(roll <= rem)
        } else {
            0
        };
        let amount = whole + bonus + entry.extra;
        if amount <= 0 {
            continue;
        }
        let new_total = entry.current.saturating_add(amount).min(entry.max_total);
        let per = entry.per_figure;
        let figures = (new_total + per - 1) / per;
        let wounds = figures * per - new_total;
        let mut writer = UnitWriter::new(tx, entry.id);
        writer.set_component(FIGURES_KEY.to_string(), Value::Int(figures));
        writer.set_component(WOUNDS_KEY.to_string(), Value::Int(wounds));
    }
    Ok(Vec::new())
}
