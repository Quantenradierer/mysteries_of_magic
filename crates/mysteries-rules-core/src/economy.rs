//! City production and gold (T-033; CTY-10, ECO-01, ECO-02; design, design, design).
//!
//! Three stats are queries like the food stats: their inputs come in as modifiers that
//! name their source, so every explain trace lists each contributing source. Workers and farmers
//! come from [`CityFacts`]; the race rate and the building percentages come from the caller, who
//! reads the content records. Constants come from `ruleConstants`. Nothing here is a float.
//!
//! Building percentages add to one another and apply once to the base (design, superseding the
//! compounding of design and design). Each one is an exact additive step on the base, so the
//! explain trace keeps every source; the stat rounds down once at the end.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};

use mysteries_core::options::OptionValue;
use mysteries_core::state::GameState;
use mysteries_rules::{
    ContentId, I18nKey, Modifier, Op, Phase, Rules, RulesError, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{mul_div, Fx, Rounding};
use mysteries_std::ids::WizardId;

use crate::city::{flat, flat_fx, Bonus, CityFacts, MissingConstant, FARMERS};

/// City production (CTY-10), in whole production points after the stat's rounding.
pub const PRODUCTION: StatId = StatId(206);
/// Gold from the city's taxes (ECO-01), in whole gold.
pub const GOLD_TAX: StatId = StatId(207);
/// Gold income of the city (ECO-01). Only the tax for now; trade and specials come later.
pub const GOLD_TOTAL: StatId = StatId(208);
/// City unit production cost reduction percent from Iron Ore / Coal squares (WLD-10), capped at 50%.
pub const UNIT_COST_REDUCTION: StatId = StatId(246);

/// The default worker rate, for a race with no rate of its own (CTY-10: 2 each).
pub const WORKERS: ContentId = ContentId(7);
/// The tax on the city's citizens at the wizard's rate (ECO-02).
pub const TAXES: ContentId = ContentId(8);
/// The city's tax as a source of the gold total.
pub const TAX_TOTAL: ContentId = ContentId(9);
/// Gold from the city's mineral squares (ECO-01), after the Miners' Guild and halving.
pub const MINERALS: ContentId = ContentId(10);
/// The Dwarves' doubled tax term, added before the building percentages (ECO-01).
pub const DWARVES: ContentId = ContentId(15);
/// The trade percent of the city (water and roads, ECO-01), capped at 3 × population.
pub const TRADE: ContentId = ContentId(16);
/// Gold from a city building Trade Goods: production / 2, added after the percentages (ECO-01).
pub const TRADE_GOODS: ContentId = ContentId(17);
/// The production percent the city's terrain squares add (CTY-10, ECO-01).
pub const TERRAIN_PRODUCTION: ContentId = ContentId(18);
/// The gold a city's food surplus pays at the turn's gold step (ECO-01, design): the explain
/// source of the food-to-gold term.
pub const FOOD_SURPLUS: ContentId = ContentId(19);

/// The most gold one city keeps per turn (ECO-01, standard): the total is
/// clamped to it. Read from `ruleConstants` (`cityGoldCap`); content without the key falls back
/// to this core limit so test content is unchanged (T-825a).
pub const DEFAULT_CITY_GOLD_CAP: i64 = 255;

/// The wizard option that holds the tax rate, in half-gold steps (ECO-02). A wizard without it,
/// or with a value that is not a tax step, pays the default from `ruleConstants`. The command that
/// sets it and its registry row arrive with T-065.
pub const TAX_OPTION: &str = "core:option/tax-rate";

/// Half a gold in milli-gold: one half-gold step is 500 milli.
const HALF_GOLD_MILLI: i64 = 500;
/// The highest tax step: 3 gold is six half-gold steps (ECO-02).
const MAX_TAX_HALF_GOLD: i64 = 6;

/// The `ruleConstants` keys of the unrest table, one per tax step from 0 to 3 gold (ECO-02).
const TAX_UNREST_KEYS: [&str; 7] = [
    "taxUnrest0",
    "taxUnrest1",
    "taxUnrest2",
    "taxUnrest3",
    "taxUnrest4",
    "taxUnrest5",
    "taxUnrest6",
];

/// Named integers the production and gold stats read (`ruleConstants`). Missing keys are refused
/// by name.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EconomyConstants {
    /// Production per worker when the race has no rate of its own.
    pub worker_production: i64,
    /// Production per farmer in tenths: 5 is the 0.5 of CTY-10.
    pub farmer_production_tenths: i64,
    /// The tax rate in half-gold steps when a wizard has not set one (2 is 1 gold).
    pub default_tax_half_gold: i64,
    /// Unrest in percent of citizens for each half-gold tax step (ECO-02, `taxUnrest0`..`6`).
    /// Its keys are the tax steps the ruleset lists.
    pub tax_unrest: BTreeMap<i64, i64>,
    /// How rebels round (`rebelRounding`: 0 down, 1 to nearest, 2 up; CTY-07).
    pub rebel_rounding: Rounding,
}

impl EconomyConstants {
    /// Reads the constants from a `ruleConstants` table. The default tax must be a tax step.
    pub fn from_values(
        values: &BTreeMap<String, i64>,
    ) -> Result<EconomyConstants, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        let default_tax_half_gold = get("defaultTaxHalfGold")?;
        if !(0..=MAX_TAX_HALF_GOLD).contains(&default_tax_half_gold) {
            return Err(MissingConstant("defaultTaxHalfGold"));
        }
        let mut tax_unrest = BTreeMap::new();
        for (step, key) in TAX_UNREST_KEYS.iter().enumerate() {
            tax_unrest.insert(step as i64, get(key)?);
        }
        let rebel_rounding = match get("rebelRounding")? {
            0 => Rounding::Trunc,
            1 => Rounding::HalfUp,
            2 => Rounding::Ceil,
            _ => return Err(MissingConstant("rebelRounding")),
        };
        Ok(EconomyConstants {
            worker_production: get("workerProduction")?,
            farmer_production_tenths: get("farmerProductionTenths")?,
            default_tax_half_gold,
            tax_unrest,
            rebel_rounding,
        })
    }

    /// The tax steps a wizard may set: the steps of the unrest table (ECO-02).
    pub fn tax_steps(&self) -> BTreeSet<i64> {
        self.tax_unrest.keys().copied().collect()
    }

    /// Unrest in percent of citizens at `rate` (ECO-02).
    pub fn tax_unrest_pct(&self, rate: TaxRate) -> i64 {
        self.tax_unrest.get(&rate.half_gold()).copied().unwrap_or(0)
    }
}

/// A mineral square in a city's catchment: its gold before any guild (Silver 2, Gold 3, Gems 5 in
/// the rules), and whether the square is shared with another city (ECO-01, design).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Mineral {
    pub gold: i64,
    pub shared: bool,
}

/// The gold of a city's mineral squares (ECO-01, WLD-10). Each square gains `special_pct` percent
/// of its gold (a Miners' Guild gives 50), rounded down per square. A shared square then halves,
/// rounded down.
pub fn mineral_gold(minerals: &[Mineral], special_pct: i64) -> i64 {
    mineral_gold_for(minerals, special_pct, false)
}

/// [`mineral_gold`] for a city whose race doubles its mineral gold when `dwarven` (ECO-01): each
/// square doubles before the Miners' Guild, and the halving of a shared square stays last.
pub fn mineral_gold_for(minerals: &[Mineral], special_pct: i64, dwarven: bool) -> i64 {
    let doubling = if dwarven { 2 } else { 1 };
    minerals
        .iter()
        .map(|m| {
            let gold = m.gold * doubling * (100 + special_pct) / 100;
            if m.shared {
                gold / 2
            } else {
                gold
            }
        })
        .sum()
}

fn square_unit_cost_reduction(
    pct: i64,
    shared: bool,
    dwarven: bool,
    special_pct: i64,
) -> i64 {
    let mut cut = pct.abs();
    if dwarven {
        cut *= 2;
    }
    if special_pct > 0 {
        cut = mul_div(cut, 100 + special_pct, 100, Rounding::Trunc);
    }
    if shared {
        cut = mul_div(cut, 1, 2, Rounding::Trunc);
    }
    cut
}

/// Unit production cost reduction percent from Iron Ore / Coal squares (WLD-10, capped at 50%).
pub fn mineral_unit_cost_reduction(
    _state: &GameState,
    squares: &[(i64, bool)],
    dwarven: bool,
    special_pct: i64,
) -> i64 {
    let total: i64 = squares
        .iter()
        .map(|&(pct, shared)| square_unit_cost_reduction(pct, shared, dwarven, special_pct))
        .sum();
    total.min(50)
}

/// Stat context for [`UNIT_COST_REDUCTION`] (WLD-10), listing each Iron Ore / Coal square's
/// contribution under [`MINERALS`].
pub fn unit_cost_reduction_ctx(
    _state: &GameState,
    squares: &[(i64, bool)],
    dwarven: bool,
    special_pct: i64,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    for &(pct, shared) in squares {
        let cut = square_unit_cost_reduction(pct, shared, dwarven, special_pct);
        if cut > 0 {
            ctx.modifiers.push(flat(UNIT_COST_REDUCTION, MINERALS, cut));
        }
    }
    ctx
}

/// Production cost of building `item` in a city with `unit_cost_squares`, applying Iron/Coal
/// reductions for eligible units (skipping buildings, ships, Purify units, and Fireball/Doom Bolt casters).
pub fn effective_unit_cost(
    state: &GameState,
    item: &str,
    spec: &mysteries_core::ruleset::Build,
    unit_cost_squares: &[(i64, bool)],
    special_pct: i64,
    dwarven: bool,
    excluded: &BTreeSet<String>,
) -> i64 {
    if !spec.unit
        || spec.cost <= 0
        || unit_cost_squares.is_empty()
        || state
            .ruleset()
            .unit_movement
            .get(item)
            .is_some_and(|m| m.profile == mysteries_core::transport::SAILING)
        || state.ruleset().purifiers.contains(item)
        || excluded.contains(item)
    {
        return spec.cost;
    }
    let cut = mineral_unit_cost_reduction(state, unit_cost_squares, dwarven, special_pct);
    if cut <= 0 {
        return spec.cost;
    }
    mul_div(spec.cost, 100 - cut, 100, Rounding::Trunc)
}

/// A tax rate in half-gold steps per citizen: 0 to 3 gold in 0.5 steps (ECO-02).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TaxRate(i64);

impl TaxRate {
    /// The rate for `half_gold` half-gold steps, or `None` if it is not a tax step.
    pub fn new(half_gold: i64) -> Option<TaxRate> {
        (0..=MAX_TAX_HALF_GOLD)
            .contains(&half_gold)
            .then_some(TaxRate(half_gold))
    }

    /// The rate in half-gold steps.
    pub fn half_gold(self) -> i64 {
        self.0
    }
}

/// The tax rate of one wizard: its option when it holds a tax step, else the default from data.
/// An absent wizard reads the default. Read only: nothing here writes the option.
pub fn tax_rate(state: &GameState, wizard: WizardId, c: &EconomyConstants) -> TaxRate {
    let default = default_tax_rate(c);
    let set = state
        .wizards
        .get(&wizard)
        .and_then(|w| w.options.get(TAX_OPTION));
    match set {
        Some(OptionValue::Int(n)) => TaxRate::new(*n).unwrap_or(default),
        _ => default,
    }
}

/// The tax rate of a wizard who has not set one, and of a city with no owner (ECO-02).
pub fn default_tax_rate(c: &EconomyConstants) -> TaxRate {
    TaxRate::new(c.default_tax_half_gold).expect("default is a tax step")
}

/// Defines the production and gold stats and the labels of their built-in sources. Call after
/// [`crate::city::define_city_stats`]: the farmers' label is defined there and shared here.
/// `gold_cap` is the most gold one city keeps per turn (ECO-01, `cityGoldCap`).
pub fn define_economy_stats(rules: &mut Rules, gold_cap: i64) -> Result<(), RulesError> {
    let stat = |id| StatDef {
        id,
        ctx: mysteries_rules::CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    };
    rules.define_stat(stat(PRODUCTION))?;
    rules.define_stat(stat(GOLD_TAX))?;
    // The city keeps at most `gold_cap` gold a turn (ECO-01), clamped after rounding.
    rules.define_stat(StatDef {
        clamp: Some((Fx::ZERO, Fx::from_int(gold_cap))),
        ..stat(GOLD_TOTAL)
    })?;
    // Unit production cost reduction from Iron Ore / Coal is capped at 50% (WLD-10).
    rules.define_stat(StatDef {
        clamp: Some((Fx::ZERO, Fx::from_int(50))),
        ..stat(UNIT_COST_REDUCTION)
    })?;
    let labels = [
        (WORKERS, "core:city.workers"),
        (TAXES, "core:city.tax"),
        (TAX_TOTAL, "core:city.gold.tax"),
        (MINERALS, "core:city.minerals"),
        (DWARVES, "core:city.dwarves"),
        (TRADE, "core:city.trade"),
        (TRADE_GOODS, "core:city.trade-goods"),
        (TERRAIN_PRODUCTION, "core:city.terrain"),
        (FOOD_SURPLUS, "core:city.gold.food"),
        (crate::ai_difficulty::AI_DIFFICULTY, "core:ai.difficulty"),
    ];
    for (content, key) in labels {
        rules.define_label(content, I18nKey(key.to_string()))?;
    }
    Ok(())
}

/// Production for a city (CTY-10, design). Workers (population minus farmers) make
/// `worker.value` each, the race's rate or the default. Farmers make `farmer_production_tenths`
/// tenths each, and that share rounds half up to whole points before any percentage. The base is
/// then whole points, and each building percentage in `pct` adds its share of it. The stat rounds
/// down once at the end.
pub fn production_ctx(
    facts: &CityFacts,
    c: &EconomyConstants,
    worker: Bonus,
    pct: &[Bonus],
) -> StatCtx {
    // Rebels do not work (CTY-07), so they come off the workers; farmers still farm.
    let workers = i64::from(
        facts
            .population
            .saturating_sub(facts.farmers)
            .saturating_sub(facts.rebels),
    );
    let farmers = i64::from(facts.farmers);
    // Workers make whole points (the rates are integers), so only the farmers' share needs
    // rounding: this is the round-half-up of the whole base.
    let farmer_points = (farmers * c.farmer_production_tenths + 5).div_euclid(10);
    let base = Fx::from_int(workers * worker.value + farmer_points);
    let mut ctx = StatCtx::default();
    ctx.modifiers
        .push(flat(PRODUCTION, worker.content, workers * worker.value));
    ctx.modifiers.push(flat(PRODUCTION, FARMERS, farmer_points));
    for bonus in pct {
        ctx.modifiers.push(percent_of(PRODUCTION, base, bonus));
    }
    ctx
}

/// Tax income of a city at `rate` (ECO-01): each citizen pays the rate, then each building
/// percentage in `pct` applies (the Marketplace is +50%). Mineral gold is zero and the race does
/// not double; see [`gold_ctx_with_minerals`].
pub fn gold_ctx(facts: &CityFacts, rate: TaxRate, pct: &[Bonus]) -> StatCtx {
    gold_ctx_with_minerals(facts, rate, 0, false, pct)
}

/// Gold of a city (ECO-01, design, design): the citizens' tax and `minerals` gold (from
/// [`mineral_gold_for`]) form the base. A Dwarven city (`dwarven`) doubles the tax term before the
/// percentages, as a source of its own. Each building percentage then adds its share of the base.
/// The stat rounds down once at the end, so half-gold steps stay exact.
pub fn gold_ctx_with_minerals(
    facts: &CityFacts,
    rate: TaxRate,
    minerals: i64,
    dwarven: bool,
    pct: &[Bonus],
) -> StatCtx {
    let mut ctx = StatCtx::default();
    // Only the citizens who are not rebels pay tax (CTY-07).
    let citizens = i64::from(facts.population.saturating_sub(facts.rebels));
    let tax = Fx(citizens * rate.half_gold() * HALF_GOLD_MILLI);
    ctx.modifiers.push(flat_fx(GOLD_TAX, TAXES, tax));
    let mut base = tax.0;
    if dwarven {
        ctx.modifiers.push(flat_fx(GOLD_TAX, DWARVES, tax));
        base += tax.0;
    }
    if minerals != 0 {
        ctx.modifiers.push(flat(GOLD_TAX, MINERALS, minerals));
    }
    let base = Fx(base + Fx::from_int(minerals).0);
    for bonus in pct {
        ctx.modifiers.push(percent_of(GOLD_TAX, base, bonus));
    }
    ctx
}

/// The gold percent a city's terrain squares add to its tax base (ECO-01, T-825a): River 20, Shore
/// 10, halved on shared squares by the catchment reader. It joins the tax base before the building
/// percentages, as a source of its own, so the explain trace names it.
pub fn terrain_gold_pct(reading: &crate::catchment::Reading) -> i64 {
    reading.gold_pct
}

/// The trade percent of a city (ECO-01, design): the sum of its trade sources, capped at `cap_pct`
/// times its population (`tradeCapPerCitizenPct`), before the building percentages join. `None`
/// when there is no trade. The trade sources (shore, rivers, roads, Steppefolk) come from
/// [`crate::trade::trade_sources`]; callers pass them in.
pub fn capped_trade(population: u32, cap_pct: i64, trade: &[Bonus]) -> Option<Bonus> {
    let sum: i64 = trade.iter().map(|b| b.value).sum();
    if sum == 0 {
        return None;
    }
    let cap = cap_pct * i64::from(population);
    Some(Bonus {
        content: TRADE,
        value: sum.min(cap),
    })
}

/// The gold a city building Trade Goods adds (ECO-01, design, design): `production × pct /
/// 100`, with `pct` 50 for production / 2. It joins the total after the percentages, unmodified.
pub fn trade_goods_gold(production: i64, pct: i64) -> i64 {
    production * pct / 100
}

/// The gold total of a city: the tax from `tax_ctx` and the Trade Goods gold, each carried as a
/// source (ECO-01). The stat is clamped to [`GOLD_CAP`]. Specials will add their own sources here
/// (T-067, already in the minerals).
pub fn gold_total_ctx(rules: &Rules, tax_ctx: &StatCtx, trade_goods: i64) -> StatCtx {
    let tax = rules.stat(GOLD_TAX, tax_ctx).to_int(Rounding::Trunc);
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(GOLD_TOTAL, TAX_TOTAL, tax));
    if trade_goods != 0 {
        ctx.modifiers
            .push(flat(GOLD_TOTAL, TRADE_GOODS, trade_goods));
    }
    ctx
}

/// The food-to-gold term of a city (ECO-01, design): the food left after the citizens eat,
/// `food - population x citizenFood`, divided by `per_gold` and rounded down for this city alone.
/// A deficit (or no surplus) pays nothing: the term is never negative. `food` is the city's food
/// produced; the units' food upkeep stays in the food stats and is not part of this rule.
pub fn food_surplus_gold(food: i64, population: i64, citizen_food: i64, per_gold: i64) -> i64 {
    let surplus = (food - population * citizen_food).max(0);
    surplus / per_gold
}

/// The food-to-gold term as a gold-total context: one flat source, `FOOD_SURPLUS`, when it pays
/// anything. Callers add it to the gold total's context so the explain names it.
pub fn food_surplus_gold_ctx(food_gold: i64) -> StatCtx {
    let mut ctx = StatCtx::default();
    if food_gold != 0 {
        ctx.modifiers
            .push(flat(GOLD_TOTAL, FOOD_SURPLUS, food_gold));
    }
    ctx
}

/// A building percentage (whole percent: 25 is +25%) of `base`, as one additive step.
/// `base` is in milli-units and the share is exact: every base here is a whole number of
/// half-gold or points, so `base × percent / 100` has no remainder.
fn percent_of(stat: StatId, base: Fx, bonus: &Bonus) -> Modifier {
    Modifier {
        phase: Phase::Flat,
        priority: 0,
        source: mysteries_rules::SourceRank(0),
        content: bonus.content,
        entity: None,
        stat,
        op: Op::Add,
        operand: Fx(base.0 * bonus.value / 100),
        round: None,
        group: None,
    }
}
