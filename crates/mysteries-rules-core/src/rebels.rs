//! Rebels and their relief (T-065; CTY-07, CTY-08, ECO-02; design to design).
//!
//! Rebels are a stat query like the city stats. Unrest is a share of the citizens: the tax step's
//! percentage (`taxUnrest`), the racial tension and any enchantment percentage, summed exactly. Flat
//! rebels (enchantments) add whole rebels. Relief removes rebels: each religious building removes
//! `value` rebels, and garrisoned normal units remove one per two, counted only while the relief so
//! far is below the rebel count. The stat rounds once, with `rebelRounding`. Nothing here is a float.

use alloc::vec::Vec;

use mysteries_rules::{ContentId, CtxShape, I18nKey, Rules, RulesError, StatCtx, StatDef, StatId};
use mysteries_std::fixed::{Fx, Rounding};

use crate::city::{flat, flat_fx, Bonus, CityFacts};
use crate::economy::{EconomyConstants, TaxRate};

/// Rebels in a city (CTY-07), after relief, in whole citizens.
pub const REBELS: StatId = StatId(209);

/// The tax step's unrest, as a source of rebels.
pub const TAX_UNREST: ContentId = ContentId(11);
/// Racial tension with the capital's race (CTY-07).
pub const RACIAL_TENSION: ContentId = ContentId(12);
/// Garrisoned normal units, as relief (CTY-08).
pub const GARRISON: ContentId = ContentId(13);

/// What the rebel stat reads besides the city's facts.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct RebelInputs {
    /// The owner's tax rate (ECO-02); an unowned city reads the default.
    pub rate: Option<TaxRate>,
    /// Racial tension in percent of citizens (CTY-07). Zero until race records give it.
    pub racial_pct: i64,
    /// Enchantment unrest, in percent of citizens (Famine +25).
    pub unrest_pct: Vec<Bonus>,
    /// Flat rebels from enchantments and curses (Pestilence +2, Noble Cause −1).
    pub flat: Vec<Bonus>,
    /// Relief from buildings: each removes `value` rebels (a religious building, CTY-08).
    pub relief: Vec<Bonus>,
    /// Removes all unrest in the city (Spring of Life).
    pub no_unrest: Option<ContentId>,
}

/// Defines the rebel stat and the labels of its built-in sources. Its rounding is the one
/// `EconomyConstants::rebel_rounding` gives, and it never falls below zero.
pub fn define_rebel_stat(rules: &mut Rules, rounding: Rounding) -> Result<(), RulesError> {
    rules.define_stat(StatDef {
        id: REBELS,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: rounding,
        clamp: Some((Fx::ZERO, Fx(i64::MAX))),
    })?;
    let labels = [
        (TAX_UNREST, "core:city.tax-unrest"),
        (RACIAL_TENSION, "core:city.racial-tension"),
        (GARRISON, "core:city.garrison"),
    ];
    for (content, key) in labels {
        rules.define_label(content, I18nKey(alloc::string::String::from(key)))?;
    }
    Ok(())
}

/// The modifiers of the rebel stat for a city (CTY-07, CTY-08). Each unrest part is exact; the
/// stat rounds the total once. Garrison relief is computed from the rounded count before it, so it
/// is counted only while the relief so far is below the rebels (CTY-08).
pub fn rebels_ctx(facts: &CityFacts, c: &EconomyConstants, input: &RebelInputs) -> StatCtx {
    let rate = input.rate.unwrap_or(crate::economy::default_tax_rate(c));
    let pop = i64::from(facts.population);
    // A percentage of the citizens, in milli-rebels: pop × pct / 100 × 1000 = pop × pct × 10.
    let share = |pct: i64| Fx(pop * pct * 10);
    let mut parts = Vec::new();
    parts.push((TAX_UNREST, share(c.tax_unrest_pct(rate))));
    parts.push((RACIAL_TENSION, share(input.racial_pct)));
    for b in &input.unrest_pct {
        parts.push((b.content, share(b.value)));
    }
    for b in &input.flat {
        parts.push((b.content, Fx::from_int(b.value)));
    }
    let mut ctx = StatCtx::default();
    let base: i64 = parts.iter().map(|(_, fx)| fx.0).sum();
    for (content, fx) in parts {
        ctx.modifiers.push(flat_fx(REBELS, content, fx));
    }
    let count = Fx(base).to_int(c.rebel_rounding);
    if let Some(source) = input.no_unrest {
        if base > 0 {
            ctx.modifiers.push(flat_fx(REBELS, source, Fx(-base)));
        }
        return ctx;
    }
    let mut relief_total = 0;
    for b in &input.relief {
        relief_total += b.value;
        ctx.modifiers.push(flat(REBELS, b.content, -b.value));
    }
    let garrison = (i64::from(facts.normal_units) / 2).min((count - relief_total).max(0));
    if garrison > 0 {
        ctx.modifiers.push(flat(REBELS, GARRISON, -garrison));
    }
    ctx
}

/// The city's rebels as a whole number, from the rebel stat in `rules` (never negative).
pub fn rebels_count(rules: &Rules, ctx: &StatCtx) -> u32 {
    let n = rules.stat(REBELS, ctx).to_int(Rounding::Trunc).max(0);
    u32::try_from(n).unwrap_or(u32::MAX)
}
