//! City enchantments in the city stats (T-812, T-812a, T-812b; MAG-13, MAG-14, CTY-04, CTY-07,
//! ECO-01). A spell record's `city:` and `global:` effect strings (`enchant_effects::RULE_KEYS`)
//! are read from the live enchantment rows each time a city stat is asked for, so a cancel or a
//! dispel stops the effect on the next read. Every term is one source, [`ENCHANTMENT`], in the
//! explain trace. Numbers come from the records; none is in this file.

use alloc::vec::Vec;

use mysteries_core::enchant::{sum_on, world_sum_by, world_sum_not_by};
use mysteries_core::state::{City, GameState, TargetRef};
use mysteries_rules::{ContentId, Modifier, Op, Phase, Rules, SourceRank, StatCtx};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::CityId;

use crate::city::{flat, Bonus, CityConstants, CityFacts, FOOD_NET, FOOD_PRODUCED, GROWTH};
use crate::economy::PRODUCTION;
use crate::phase::{city_owner, CityBonuses};
use crate::rebels::RebelInputs;

/// The source of every enchantment term in a city stat.
pub const ENCHANTMENT: ContentId = ContentId(1060);
const DEATH: &str = "core:realm/death";

fn on(s: &GameState, id: CityId, key: &str) -> i64 {
    sum_on(s, TargetRef::City(id), key)
}

/// Gold and production percentages of the city's enchantments (Prosperity, Inspirations).
pub(crate) fn add_bonuses(s: &GameState, id: CityId, _city: &City, out: &mut CityBonuses) {
    for (key, list) in [
        ("city:goldPct", &mut out.gold),
        ("city:productionPct", &mut out.production),
    ] {
        let value = on(s, id, key);
        if value != 0 {
            list.push(Bonus {
                content: ENCHANTMENT,
                value,
            });
        }
    }
}

/// Whether Evil Presence takes the religious buildings' relief: the owner holds no Death books.
pub(crate) fn relief_blocked(s: &GameState, id: CityId, city: &City) -> bool {
    on(s, id, "city:noRelief") != 0
        && !city_owner(city)
            .and_then(|o| s.wizards.get(&o))
            .is_some_and(|w| w.realm_books.get(DEATH).copied().unwrap_or(0) > 0)
}

/// Cursed Lands: production halves, rounding up, after the percentages.
pub(crate) fn halve_production(s: &GameState, id: CityId, rules: &Rules, ctx: &mut StatCtx) {
    if on(s, id, "city:productionHalve") != 0 {
        let units = rules.stat(PRODUCTION, ctx).to_int(Rounding::Trunc);
        ctx.modifiers
            .push(flat(PRODUCTION, ENCHANTMENT, -(units / 2)));
    }
}

/// The food stats' base context (CTY-03, CTY-04): Gaia's Blessing and Famine on the terrain food,
/// Famine on the farmers, Spring of Life and Dark Rituals on growth.
pub(crate) fn food_base(
    s: &GameState,
    id: CityId,
    rules: &Rules,
    c: &CityConstants,
    facts: &CityFacts,
    bonuses: &crate::phase::CityBonuses,
) -> StatCtx {
    let mut f = *facts;
    let mut half = f.catchment_half_food * (100 + on(s, id, "city:terrainFoodPct")) / 100;
    let famine = on(s, id, "city:terrainFoodMulPct");
    if famine != 0 {
        half = half * famine / 100;
    }
    f.catchment_half_food = half;
    let mut ctx = f.ctx_with(rules, c, &bonuses.growth, &bonuses.food, &bonuses.max_size);
    let farmer = on(s, id, "city:farmerFoodMulPct");
    if farmer != 0 {
        let made = i64::from(facts.farmers) * c.farmer_food;
        let lost = made - made * farmer / 100;
        ctx.modifiers.push(flat(FOOD_PRODUCED, ENCHANTMENT, -lost));
        ctx.modifiers.push(flat(FOOD_NET, ENCHANTMENT, -lost));
    }
    let mul = match on(s, id, "city:growthMulPct") {
        0 => 100,
        m => m,
    };
    // Population Boom multiplies the growth of its city (T-821a).
    let mul = mul * crate::event_effects::boom_pct(s, id) / 100;
    let pct = mul * (100 + on(s, id, "city:growthModPct") + bonuses.housing_pct) / 100;
    if pct != 100 {
        ctx.modifiers.push(Modifier {
            phase: Phase::Mult,
            priority: 0,
            source: SourceRank(0),
            content: ENCHANTMENT,
            entity: None,
            stat: GROWTH,
            op: Op::Mul,
            operand: Fx(pct * 10),
            round: None,
            group: None,
        });
    }
    ctx
}

/// The rebel inputs of the city's enchantments (CTY-07): Famine's unrest percentage, flat rebels
/// from curses and Dark Rituals, Noble Cause's relief. A rival's Armageddon or Great Wasting
/// replaces the relief and the flat terms with its own (standard `core rule`).
pub(crate) fn rebel_inputs(
    s: &GameState,
    id: CityId,
    city: &City,
    input: &mut RebelInputs,
    relief: Vec<Bonus>,
) {
    let pct = on(s, id, "city:rebelPct");
    if pct != 0 {
        input.unrest_pct.push(Bonus {
            content: ENCHANTMENT,
            value: pct,
        });
    }
    let owner = city_owner(city);
    let rival = owner.map_or(0, |o| world_sum_not_by(s, o, "global:rebelsRival"));
    let flat_rebels = if rival > 0 {
        rival
    } else {
        input.relief = relief;
        on(s, id, "city:rebels") + owner.map_or(0, |o| world_sum_by(s, o, "global:rebelsOwn"))
    };
    if flat_rebels != 0 {
        input.flat.push(Bonus {
            content: ENCHANTMENT,
            value: flat_rebels,
        });
    }
    if on(s, id, "city:noUnrest") != 0 {
        input.no_unrest = Some(ENCHANTMENT);
    }
}

/// The enchantments an outpost's growth and shrink chances read (CTY-02), from the city rows.
pub(crate) fn outpost_enchantments(
    s: &GameState,
    id: CityId,
) -> crate::outpost::OutpostEnchantments {
    let has = |key: &str| on(s, id, key) != 0;
    crate::outpost::OutpostEnchantments {
        spring_of_life: has("city:outpostStream"),
        gaias_blessing: has("city:outpostGaia"),
        chaos_rift: has("city:outpostChaosRift"),
        famine: has("city:outpostFamine"),
        pestilence: has("city:outpostPestilence"),
        evil_presence: has("city:outpostEvilPresence"),
    }
}
