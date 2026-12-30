//! The city panel's numbers (T-044a, design): population, food, production, gold, the reserve
//! and the growth per turn. Each number is a stat of the city rules, so the explain popover shows
//! the same modifiers the cities phase reads. Nothing here is a float and nothing is stored.

use alloc::string::String;

use mysteries_core::state::{GameState, BUILD};
use mysteries_rules::StatCtx;
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

use crate::city::{FOOD_NET, GROWTH, MAX_SIZE};
use crate::economy::{GOLD_TOTAL, PRODUCTION};
use crate::magic::{city_power_ctx, city_research_ctx, CITY_POWER, CITY_RESEARCH};
use crate::phase::{
    build_cost, city_bonuses, city_gold_ctx, city_int, city_owner, city_production_ctx,
    city_rebels, city_unit_cost_ctx, CityContent,
};
use crate::rebels::REBELS;
use crate::setup::{GROWTH_STOCK, STOCK};

/// The numbers of one city as the panel shows them. Food, production, gold and growth come from
/// the stats; the reserve is the city's stock component; the build is the item it builds next.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CityNumbers {
    pub population: i64,
    pub farmers: i64,
    /// The maximum population the city can reach (`MAX_SIZE`).
    pub max_pop: i64,
    /// Food surplus per turn (`FOOD_NET`); negative when the city starves.
    pub food: i64,
    /// Production per turn (`PRODUCTION`).
    pub production: i64,
    /// Gold income per turn of the city (`GOLD_TOTAL`); zero for a city with no owner.
    pub gold: i64,
    /// Magic power produced by the city per turn (`CITY_POWER`); zero for a city with no owner.
    pub power: i64,
    /// Research produced by the city's buildings per turn (`CITY_RESEARCH`); zero for a city with no owner.
    pub research: i64,
    /// Production stored toward the build (the stock component).
    pub reserve: i64,
    /// Growth points stored toward the next citizen (`GROWTH_STOCK` component).
    pub growth_stock: i64,
    /// Growth per turn in tenths of a citizen (`GROWTH`); zero when the city cannot grow.
    pub growth: i64,
    /// Rebels after relief (`REBELS`), in whole citizens (T-108).
    pub rebels: i64,
    /// The build ID the city works on, if any.
    pub build: Option<String>,
    /// The cost of that build in production points; zero when there is none.
    pub build_cost: i64,
}

/// Every modifier the city's food, production, growth and gold stats read, in one context. The
/// stats are keyed apart, so one context serves them all and `explain` can read any of them.
/// `None` when the city or its components are missing.
pub fn city_ctx(state: &GameState, city: CityId, c: &CityContent) -> Option<StatCtx> {
    let row = state.cities.get(&city)?;
    let (facts, site, rebels) = city_rebels(state, city, c)?;
    let bonuses = city_bonuses(state, city, row, c);
    let food = c.food_ctx(state, city, row, &facts, &bonuses);
    let production = city_production_ctx(state, city, row, &facts, &site, c);
    let mut ctx = StatCtx::default();
    ctx.modifiers.extend(food.modifiers);
    ctx.modifiers.extend(production.modifiers);
    ctx.modifiers.extend(rebels.modifiers);
    ctx.modifiers
        .extend(city_unit_cost_ctx(state, city, row, &site, c).modifiers);
    // A city with no owner pays no tax (the gold phase skips it), so it has no gold modifiers.
    if let Some(owner) = city_owner(row) {
        let gold = city_gold_ctx(state, city, row, owner, &facts, &site, c);
        ctx.modifiers.extend(gold.modifiers);
        ctx.modifiers
            .extend(city_power_ctx(state, city, row, c).modifiers);
        ctx.modifiers
            .extend(city_research_ctx(state, city, row, c).modifiers);
    }
    Some(ctx)
}

/// The panel's numbers for a city, read from its state and the caller's city content.
pub fn city_numbers(state: &GameState, city: CityId, c: &CityContent) -> Option<CityNumbers> {
    let row = state.cities.get(&city)?;
    let (facts, reading, _) = city_rebels(state, city, c)?;
    let bonuses = city_bonuses(state, city, row, c);
    let ctx = city_ctx(state, city, c)?;
    let rules = &c.rules;
    let population = i64::from(facts.population);
    let max_pop = rules.stat(MAX_SIZE, &ctx).to_int(Rounding::Trunc);
    let surplus = rules.stat(FOOD_NET, &ctx) >= mysteries_std::fixed::Fx::ZERO;
    let room = max_pop > population;
    let growth = if surplus && room {
        rules.stat(GROWTH, &ctx).to_int(Rounding::Trunc)
    } else {
        0
    };
    let build = match row.c.get(BUILD) {
        Some(Value::Text(item)) => Some(item.clone()),
        _ => None,
    };
    let build_cost = build
        .as_ref()
        .and_then(|item| {
            state
                .ruleset()
                .builds
                .get(item)
                .map(|spec| build_cost(state, row, item, spec, &reading, &bonuses, c))
        })
        .unwrap_or(0);
    Some(CityNumbers {
        population,
        max_pop,
        farmers: i64::from(facts.farmers),
        food: rules.stat(FOOD_NET, &ctx).to_int(Rounding::Trunc),
        production: rules.stat(PRODUCTION, &ctx).to_int(Rounding::Trunc),
        gold: rules.stat(GOLD_TOTAL, &ctx).to_int(Rounding::Trunc),
        power: rules.stat(CITY_POWER, &ctx).to_int(Rounding::Trunc),
        research: rules.stat(CITY_RESEARCH, &ctx).to_int(Rounding::Trunc),
        reserve: city_int(row, STOCK).unwrap_or(0),
        growth_stock: city_int(row, GROWTH_STOCK).unwrap_or(0),
        growth,
        rebels: rules.stat(REBELS, &ctx).to_int(Rounding::Trunc),
        build,
        build_cost,
    })
}
