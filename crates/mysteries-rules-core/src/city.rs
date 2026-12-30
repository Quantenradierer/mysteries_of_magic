//! City food, maximum size and growth (T-032; ECO-05, CTY-03, CTY-04; design).
//!
//! Four stats are queries (`mysteries-rules`): their inputs come in as flat modifiers that name their
//! source, so every explain trace lists each contributing source. The city's facts come from its
//! components and the units on its tile; the numbers come from `ruleConstants` and from
//! the content records that give growth bonuses. Nothing here is a float.

use mysteries_core::state::GameState;
use mysteries_rules::{
    ContentId, CtxShape, I18nKey, Modifier, Op, Phase, Rules, RulesError, SourceRank, StatCtx,
    StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::CityId;

use crate::catchment::Reading;

/// Food produced by the city's farmers (ECO-05), upkeep, and the net of the two.
pub const FOOD_PRODUCED: StatId = StatId(201);
pub const FOOD_UPKEEP: StatId = StatId(202);
pub const FOOD_NET: StatId = StatId(203);
/// Maximum size (CTY-03), before the cap from the constants.
pub const MAX_SIZE: StatId = StatId(204);
/// Growth per turn in tenths of a citizen (CTY-04, AT-CTY-04).
pub const GROWTH: StatId = StatId(205);

/// Built-in sources. Content sources take IDs from [`content_source`], which starts above these.
pub const FARMERS: ContentId = ContentId(1);
pub const CITIZENS: ContentId = ContentId(2);
pub const UNIT_FOOD: ContentId = ContentId(3);
pub const CATCHMENT: ContentId = ContentId(4);
pub const GROWTH_ROOM: ContentId = ContentId(5);
pub const GROWTH_SCALE: ContentId = ContentId(6);
/// Maximum population the city's specials add (Wild Game, WLD-09; T-067).
pub const SPECIAL_SIZE: ContentId = ContentId(14);
/// Race growth modifier (CTY-04).
pub const RACE_GROWTH: ContentId = ContentId(20);

/// The first content ID a caller may give a content source (a race or building bonus).
const CONTENT_BASE: u32 = 100;

/// The content ID for the `index`th content source. Labels for it are the record's ID string.
pub fn content_source(index: u32) -> ContentId {
    ContentId(CONTENT_BASE + index)
}

/// Named integers the city stats read (`ruleConstants`). Missing keys are refused by name.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CityConstants {
    pub farmer_food: i64,
    pub citizen_food: i64,
    pub unit_food: i64,
    /// The largest size a city can reach (CTY-03). Maximum size is clamped to it.
    pub max_size: i64,
    pub growth_scale: i64,
    pub room_divisor: i64,
}

/// A `ruleConstants` key the city stats need and the record lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingConstant(pub &'static str);

impl CityConstants {
    /// Reads the city constants from a `ruleConstants` table.
    pub fn from_values(
        values: &alloc::collections::BTreeMap<alloc::string::String, i64>,
    ) -> Result<CityConstants, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        // The Core names come first (T-126e4); the neutral test names stay as aliases, since
        // saved setups carry them.
        let get_either = |key: &'static str, alias: &'static str| {
            values
                .get(key)
                .or_else(|| values.get(alias))
                .copied()
                .ok_or(MissingConstant(key))
        };
        Ok(CityConstants {
            farmer_food: get("farmerFood")?,
            citizen_food: get("citizenFood")?,
            unit_food: get("unitFood")?,
            max_size: get("maxCitySize")?,
            growth_scale: get_either("growthPopulationUnit", "growthScale")?,
            room_divisor: get_either("growthSizeDivisor", "growthRoomDivisor")?,
        })
    }
}

/// A bonus from a content record: a race's or a building's growth, or a building's
/// percentage of production or gold.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Bonus {
    pub content: ContentId,
    pub value: i64,
}

/// What the city stats need to know about one city.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CityFacts {
    pub population: u32,
    pub farmers: u32,
    /// Units on the city's tile. Every unit is normal until heroes and summons have their own
    /// records (T-040 onwards).
    pub normal_units: u32,
    /// Half the food of the catchment, from the map (CTY-03, T-067).
    pub catchment_half_food: i64,
    /// Maximum population the city's specials add (WLD-09, T-067).
    pub special_size: i64,
    /// Rebels in the city (CTY-07). They eat but do not work or pay tax. `read` leaves it at
    /// zero: `phase::city_rebels` computes it from the rebel rules.
    pub rebels: u32,
}

/// Whether `unit` is a normal unit that eats food upkeep (not a hero, summon, or undead).
fn is_food_upkeep_unit(
    state: &GameState,
    id: mysteries_std::ids::UnitId,
    unit: &mysteries_core::state::Unit,
) -> bool {
    if unit.c.contains_key(crate::combat::HERO) || unit.c.contains_key(crate::combat::SUMMONED) {
        return false;
    }
    let type_key = state.ruleset().unit_type_key.as_str();
    if let Some(mysteries_std::value::Value::Text(record)) = unit.c.get(type_key) {
        if state.ruleset().unit_realms.contains_key(record) {
            return false;
        }
    }
    !crate::combat_spells::abilities_of(state, id)
        .iter()
        .any(|a| a == "core:ability/undead")
}

impl CityFacts {
    /// Reads a city's population and farmers from its components, counts the units on its tile and
    /// takes its catchment reading. `None` if the city is absent or its components are missing or
    /// not whole numbers.
    pub fn read(state: &GameState, city: CityId, catchment: &Reading) -> Option<CityFacts> {
        let row = state.cities.get(&city)?;
        let int = |key: &str| match row.c.get(key)? {
            mysteries_std::value::Value::Int(n) => u32::try_from(*n).ok(),
            _ => None,
        };
        let city_owner = mysteries_core::cities::owner_of(state, city.0);
        let city_tile = mysteries_core::cities::city_tile(state, city.0);
        let normal_units = state
            .units
            .iter()
            .filter(|(uid, u)| {
                let on_tile = city_tile.map_or_else(
                    || u.x == row.x && u.y == row.y,
                    |t| mysteries_core::units::tile_of(u) == t,
                );
                on_tile && u.owner == city_owner && is_food_upkeep_unit(state, **uid, u)
            })
            .count();
        Some(CityFacts {
            population: int(crate::setup::POPULATION)?,
            farmers: int(crate::setup::FARMERS)?,
            normal_units: u32::try_from(normal_units).ok()?,
            catchment_half_food: catchment.half_food,
            special_size: catchment.special_size,
            rebels: 0,
        })
    }

    /// The context for the city stats. Maximum size is evaluated from the first modifiers, so
    /// the growth room uses the same clamped maximum that `MAX_SIZE` reports.
    pub fn ctx(&self, rules: &Rules, c: &CityConstants, growth: &[Bonus]) -> StatCtx {
        self.ctx_with(rules, c, growth, &[], &[])
    }

    /// The context for the city stats, including building food and maximum-size bonuses.
    pub fn ctx_with(
        &self,
        rules: &Rules,
        c: &CityConstants,
        growth: &[Bonus],
        food_bonuses: &[Bonus],
        max_size_bonuses: &[Bonus],
    ) -> StatCtx {
        let mut ctx = StatCtx::default();
        let pop = i64::from(self.population);
        let farmers = i64::from(self.farmers);
        let units = i64::from(self.normal_units);
        let produced = farmers * c.farmer_food;
        let upkeep_citizens = pop * c.citizen_food;
        let upkeep_units = units * c.unit_food;

        ctx.modifiers.push(flat(FOOD_PRODUCED, FARMERS, produced));
        for bonus in food_bonuses {
            ctx.modifiers
                .push(flat(FOOD_PRODUCED, bonus.content, bonus.value));
        }
        ctx.modifiers
            .push(flat(FOOD_UPKEEP, CITIZENS, upkeep_citizens));
        ctx.modifiers
            .push(flat(FOOD_UPKEEP, UNIT_FOOD, upkeep_units));
        ctx.modifiers.push(flat(FOOD_NET, FARMERS, produced));
        for bonus in food_bonuses {
            ctx.modifiers
                .push(flat(FOOD_NET, bonus.content, bonus.value));
        }
        ctx.modifiers
            .push(flat(FOOD_NET, CITIZENS, -upkeep_citizens));
        ctx.modifiers.push(flat(FOOD_NET, UNIT_FOOD, -upkeep_units));
        ctx.modifiers
            .push(flat(MAX_SIZE, CATCHMENT, self.catchment_half_food));
        ctx.modifiers
            .push(flat(MAX_SIZE, SPECIAL_SIZE, self.special_size));
        for bonus in max_size_bonuses {
            ctx.modifiers
                .push(flat(MAX_SIZE, bonus.content, bonus.value));
        }

        // Growth: ((max - pop + 1) div divisor + bonuses) * scale. Floor division, so a city
        // over its maximum shrinks rather than rounding toward zero.
        let max = rules.stat(MAX_SIZE, &ctx).to_int(Rounding::Trunc);
        let room = (max - pop + 1).div_euclid(c.room_divisor);
        ctx.modifiers.push(flat(GROWTH, GROWTH_ROOM, room));
        for bonus in growth {
            ctx.modifiers.push(flat(GROWTH, bonus.content, bonus.value));
        }
        ctx.modifiers.push(Modifier {
            phase: Phase::Mult,
            priority: 0,
            source: SourceRank(0),
            content: GROWTH_SCALE,
            entity: None,
            stat: GROWTH,
            op: Op::Mul,
            operand: Fx::from_int(c.growth_scale),
            round: None,
            group: None,
        });
        ctx
    }
}

/// Defines the four city stats and the labels of the built-in sources. The maximum size is
/// clamped to `c.max_size`. Labels for content sources are the caller's to define.
pub fn define_city_stats(rules: &mut Rules, c: &CityConstants) -> Result<(), RulesError> {
    let stat = |id, clamp| StatDef {
        id,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp,
    };
    rules.define_stat(stat(FOOD_PRODUCED, None))?;
    rules.define_stat(stat(FOOD_UPKEEP, None))?;
    rules.define_stat(stat(FOOD_NET, None))?;
    rules.define_stat(stat(MAX_SIZE, Some((Fx::ZERO, Fx::from_int(c.max_size)))))?;
    rules.define_stat(stat(GROWTH, None))?;
    let labels = [
        (FARMERS, "core:city.farmers"),
        (CITIZENS, "core:city.citizens"),
        (UNIT_FOOD, "core:city.unit-food"),
        (CATCHMENT, "core:city.catchment"),
        (GROWTH_ROOM, "core:city.growth.room"),
        (GROWTH_SCALE, "core:city.growth.scale"),
        (SPECIAL_SIZE, "core:city.special-size"),
        (RACE_GROWTH, "core:city.race-growth"),
    ];
    for (content, key) in labels {
        rules.define_label(content, I18nKey(alloc::string::String::from(key)))?;
    }
    Ok(())
}

/// A flat addition of whole units from `content` to `stat`.
pub(crate) fn flat(stat: StatId, content: ContentId, value: i64) -> Modifier {
    flat_fx(stat, content, Fx::from_int(value))
}

/// A flat addition of `operand` (in milli-units) from `content` to `stat`.
pub(crate) fn flat_fx(stat: StatId, content: ContentId, operand: Fx) -> Modifier {
    Modifier {
        phase: Phase::Flat,
        priority: 0,
        source: SourceRank(0),
        content,
        entity: None,
        stat,
        op: Op::Add,
        operand,
        round: None,
        group: None,
    }
}

/// The fewest farmers that feed a city (CTY-06, ECO-05): its citizens and normal units eat, each
/// farmer makes `farmerFood`, and the answer is rounded up and capped at the population. Read from
/// the state, so it needs no catchment.
pub fn farmers_needed(state: &GameState, city: CityId, c: &CityConstants) -> u32 {
    farmers_needed_with_bonus(state, city, c, 0)
}

/// The fewest farmers that feed a city, accounting for flat `building_food` from buildings such as
/// Granary, Farmers' Market, and Forester's Guild.
pub fn farmers_needed_with_bonus(
    state: &GameState,
    city: CityId,
    c: &CityConstants,
    building_food: i64,
) -> u32 {
    let Some(facts) = CityFacts::read(state, city, &Reading::default()) else {
        return 0;
    };
    let eaten =
        i64::from(facts.population) * c.citizen_food + i64::from(facts.normal_units) * c.unit_food;
    let from_farmers = (eaten - building_food).max(0);
    let needed = (from_farmers + c.farmer_food - 1).div_euclid(c.farmer_food.max(1));
    u32::try_from(needed.min(i64::from(facts.population)).max(0)).unwrap_or(0)
}
