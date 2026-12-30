//! Casting cost and the combat distance multiplier (T-082; MAG-11, MAG-12; design to design).
//!
//! Two stats are queries (`mysteries-rules`), so every reduction and multiplier shows in an explain
//! trace. `spell.castCost` starts from the spell's own cost (base phase), takes every percentage
//! reduction as one summed group (pct phase: book count, masteries and other wizard_traits, the optional
//! total cap), and in battle multiplies by `spell.combatDistanceMult` (mult phase). The distance
//! multiplier comes from a distance table and the caps wizard_traits put on it (Ley-Weaver).
//!
//! The distance multiplier is a whole percentage (150 is ×3/2): the stat's rounding phase would
//! truncate a fraction to a whole number, so the stat is kept in whole percent instead. The cost
//! multiplies by that percentage in fixed point and rounds once at the end, as every stat does.
//!
//! Numbers come from `ruleConstants`, the spell and wizard_trait records, and the distance table the
//! caller builds from data. Nothing here is a float, and nothing is stored in state.

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_rules::{
    Aggregate, ContentId, CtxShape, GroupId, I18nKey, Modifier, Op, Phase, Rules, RulesError,
    SourceRank, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{mul_div, Fx, Rounding};

use crate::city::MissingConstant;

/// The mana a cast costs, after reductions and the combat distance multiplier (MAG-12, MAG-11).
pub const CAST_COST: StatId = StatId(230);
/// The combat distance multiplier in whole percent (MAG-11): 50, 100, 150 and so on.
pub const COMBAT_DISTANCE_MULT: StatId = StatId(231);

/// The first `content_source` index of a wizard_trait's cast-cost reduction. WizardTrait sources
/// are `content_source(WIZARD_TRAIT_SOURCE_BASE + n)`, so they do not meet the race and building indices.
pub const WIZARD_TRAIT_SOURCE_BASE: u32 = 300;

/// The group that sums every percentage reduction of a cast.
pub const COST_REDUCTION: GroupId = GroupId(230);

/// The spell's own cost, from its record.
pub const SPELL_COST: ContentId = ContentId(30);
/// The book count reduction (MAG-12): the realm's books from the threshold up, one step each.
pub const BOOK_REDUCTION: ContentId = ContentId(31);
/// The correction that holds the summed reductions at the cap.
pub const REDUCTION_CAP: ContentId = ContentId(32);
/// A distance band of the table (MAG-11).
pub const DISTANCE_BAND: ContentId = ContentId(33);
/// The other plane's multiplier (MAG-11).
pub const OTHER_PLANE: ContentId = ContentId(34);
/// The distance multiplier as a factor of the cast cost (battle casts only).
pub const DISTANCE_FACTOR: ContentId = ContentId(35);
/// Ley-Weaver's cap on the combat distance multiplier (MAG-11, T-814).
pub const LEY_WEAVER_CAP: ContentId = ContentId(46);
/// The Ley-Weaver wizard_trait, whose holder's combat distance multiplier is capped (MAG-11).
pub const LEY_WEAVER: &str = "core:wizardTrait/ley-weaver";
/// Evil Omens' factor on an overland Life or Nature cast (MAG-12, T-082a).
pub const EVIL_OMENS: ContentId = ContentId(45);
/// The spell record of Evil Omens. The core record comes with the content tickets (T-125).
pub const EVIL_OMENS_RECORD: &str = "core:spell/evil-omens";
/// The realms whose overland casts Evil Omens raises (MAG-12, core).
pub const EVIL_OMENS_REALMS: [&str; 2] = ["core:realm/life", "core:realm/nature"];
/// The `ruleConstants` key of Evil Omens' percent (150 in core, core `casting-cost` record).
pub const EVIL_OMENS_PERCENT_KEY: &str = "castingEvilOmensLifeNaturePct";

/// Labels for the built-in sources, in the explain traces.
const LABELS: [(ContentId, &str); 8] = [
    (LEY_WEAVER_CAP, "core:cast.ley-weaver-cap"),
    (EVIL_OMENS, "core:cast.evil-omens"),
    (SPELL_COST, "core:cast.spell-cost"),
    (BOOK_REDUCTION, "core:cast.book-reduction"),
    (REDUCTION_CAP, "core:cast.reduction-cap"),
    (DISTANCE_BAND, "core:cast.distance-band"),
    (OTHER_PLANE, "core:cast.other-plane"),
    (DISTANCE_FACTOR, "core:cast.distance-factor"),
];

/// Named integers the casting stats read (`ruleConstants`). A missing key is refused by name.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CastConstants {
    /// The book count where the book reduction starts (8 in core, MAG-12).
    pub book_from: u32,
    /// The reduction per book from that count on, in percent (10).
    pub book_percent: i64,
    /// The most the reductions may total, in percent. `None` is no cap, as in core (MAG-12).
    pub reduction_cap: Option<i64>,
}

/// Evil Omens' percent from the rule constants, or `None` when the ruleset lacks it (no omens).
pub fn evil_omens_percent(values: &BTreeMap<String, i64>) -> Option<i64> {
    values.get(EVIL_OMENS_PERCENT_KEY).copied()
}

impl CastConstants {
    /// Reads the casting constants. `castCostReductionCap` is optional: absent means no cap.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<CastConstants, MissingConstant> {
        let get = |key: &'static str| values.get(key).copied().ok_or(MissingConstant(key));
        // The Core names are `castingBookFreeCount` (7: the 8th book is the first that
        // reduces) and `castingBookReductionPct` (T-126f); the neutral names stay for test content.
        let book_from = match values.get("castingBookFreeCount") {
            Some(free) => free.saturating_add(1),
            None => get("castCostBookFrom")?,
        };
        let book_percent = match values.get("castingBookReductionPct") {
            Some(pct) => *pct,
            None => get("castCostBookPercent")?,
        };
        Ok(CastConstants {
            book_from: u32::try_from(book_from).map_err(|_| MissingConstant("castCostBookFrom"))?,
            book_percent,
            reduction_cap: values.get("castCostReductionCap").copied(),
        })
    }

    /// The book reduction for `books` books in the realm, in percent: `(books - from + 1) × step`
    /// from the threshold up (8 books give 10%, 9 give 20%), `None` below it.
    pub fn book_percent_for(&self, books: u32) -> Option<i64> {
        if books < self.book_from || books == 0 {
            return None;
        }
        let steps = i64::from(books - self.book_from) + 1;
        Some(steps.saturating_mul(self.book_percent))
    }
}

/// The combat distance table (MAG-11): a band is the first whose largest distance is at least the
/// distance, the last band is open upwards, and the other plane has its own value. Values are whole
/// percent.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DistanceTable {
    bands: Vec<(u32, i64)>,
    beyond: i64,
    other_plane: i64,
}

/// Why a distance table cannot be used.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DistanceError {
    /// The band limits are not strictly ascending.
    NotAscending,
}

impl DistanceTable {
    /// A table from `(largest distance, percent)` bands, the value beyond the last band and the
    /// other plane's value.
    pub fn new(
        bands: &[(u32, i64)],
        beyond: i64,
        other_plane: i64,
    ) -> Result<DistanceTable, DistanceError> {
        if bands.windows(2).any(|w| w[0].0 >= w[1].0) {
            return Err(DistanceError::NotAscending);
        }
        Ok(DistanceTable {
            bands: bands.to_vec(),
            beyond,
            other_plane,
        })
    }

    /// The percentage for `distance` tiles from the fortress on this plane.
    pub fn percent(&self, distance: u32) -> i64 {
        self.bands
            .iter()
            .find(|(max, _)| distance <= *max)
            .map_or(self.beyond, |(_, pct)| *pct)
    }
}

/// The core table (MAG-11): ×1/2 at the fortress, ×1 to 5 tiles, ×3/2 to 10, ×2 to 15, ×5/2 to 20,
/// ×3 beyond or on the other plane. Provisional until the core data carries it.
pub fn core_distance_table() -> DistanceTable {
    DistanceTable {
        bands: alloc::vec![(0, 50), (5, 100), (10, 150), (15, 200), (20, 250)],
        beyond: 300,
        other_plane: 300,
    }
}

/// The combat distance table from the `spellRange*` rule constants (MAG-11, T-814): the fortress
/// square, the four bands and the far band, which is also the other plane's. Falls back to
/// [`core_distance_table`] when the constants are absent.
pub fn distance_table_from(values: &BTreeMap<String, i64>) -> DistanceTable {
    let get = |k: &str| values.get(k).copied();
    let (Some(fort), Some(t1), Some(t6), Some(t11), Some(t16), Some(t21)) = (
        get("spellRangeFortressPct"),
        get("spellRangeTiles1Pct"),
        get("spellRangeTiles6Pct"),
        get("spellRangeTiles11Pct"),
        get("spellRangeTiles16Pct"),
        get("spellRangeTiles21Pct"),
    ) else {
        return core_distance_table();
    };
    let band = |k: &str, d: u32| get(k).and_then(|v| u32::try_from(v).ok()).unwrap_or(d);
    let bands = [
        (0, fort),
        (band("spellRangeBand1Tiles", 5), t1),
        (band("spellRangeBand2Tiles", 10), t6),
        (band("spellRangeBand3Tiles", 15), t11),
        (band("spellRangeBand4Tiles", 20), t16),
    ];
    DistanceTable::new(&bands, t21, t21).unwrap_or_else(|_| core_distance_table())
}

/// The stat definitions and the labels of the built-in sources. Both stats are
/// unbounded: a total reduction of 100% or more makes a spell free or negative (MAG-12).
pub fn define_cast_stats(rules: &mut Rules) -> Result<(), RulesError> {
    rules.define_group(COST_REDUCTION, Aggregate::Sum)?;
    let stat = |id| StatDef {
        id,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: None,
    };
    rules.define_stat(stat(CAST_COST))?;
    rules.define_stat(stat(COMBAT_DISTANCE_MULT))?;
    for (content, key) in LABELS {
        rules.define_label(content, I18nKey(String::from(key)))?;
    }
    Ok(())
}

/// Evil Omens' multiplier on an overland cast of `realm` (MAG-12, T-082a). `percent` is the
/// effect's whole percent (150 is ×3/2). Only Life and Nature casts are raised. It is a mult step,
/// so it is applied in the same order as the distance factor, and the caller decides whether the
/// world has an active Evil Omens; a battle cast takes it unless `core.evil-omens-core` is on (T-200).
pub fn evil_omens(percent: i64, realm: &str) -> Option<Modifier> {
    if !EVIL_OMENS_REALMS.contains(&realm) {
        return None;
    }
    Some(Modifier {
        phase: Phase::Mult,
        priority: 0,
        source: SourceRank(0),
        content: EVIL_OMENS,
        entity: None,
        stat: CAST_COST,
        op: Op::Mul,
        operand: Fx(mul_div(
            percent.saturating_mul(1000),
            1,
            100,
            Rounding::Trunc,
        )),
        round: None,
        group: None,
    })
}

/// A percentage reduction of the cast cost from `content` (pct phase, summed with the group).
pub fn reduction(content: ContentId, percent: i64) -> Modifier {
    Modifier {
        phase: Phase::Pct,
        priority: 0,
        source: SourceRank(0),
        content,
        entity: None,
        stat: CAST_COST,
        op: Op::Pct,
        operand: Fx::from_int(-percent),
        round: None,
        group: Some(COST_REDUCTION),
    }
}

/// Every percentage reduction of one cast: the book reduction for `books` books in the
/// realm, then `sources` (masteries, wizard_traits; each `(content, percent)`). With a cap in the
/// constants and a larger total, one correction member holds the total at the cap.
pub fn reductions(c: &CastConstants, books: u32, sources: &[(ContentId, i64)]) -> Vec<Modifier> {
    let mut all: Vec<(ContentId, i64)> = Vec::new();
    if let Some(pct) = c.book_percent_for(books) {
        all.push((BOOK_REDUCTION, pct));
    }
    all.extend_from_slice(sources);
    let total = all.iter().fold(0i64, |acc, (_, p)| acc.saturating_add(*p));
    let mut out: Vec<Modifier> = all
        .into_iter()
        .map(|(content, pct)| reduction(content, pct))
        .collect();
    if let Some(cap) = c.reduction_cap {
        if total > cap {
            out.push(reduction(REDUCTION_CAP, cap - total));
        }
    }
    out
}

/// Which casts a wizard_trait's reduction applies to (MAG-12, design). The realm is a `realm` ID.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ReductionScope {
    Realm(String),
    Summon,
    Item,
}

/// One reduction a wizard_trait record gives: the wizard_trait it comes from, the content ID its
/// explain step carries (the caller's `content_source`, labelled with the wizard_trait ID), the percent
/// and the scope.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct WizardTraitReduction {
    pub wizard_trait: String,
    pub content: ContentId,
    pub percent: i64,
    pub scope: ReductionScope,
}

/// The kind of cast a reduction scope is checked against: its realm, and whether it summons or
/// creates an item.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct CastKind<'a> {
    pub realm: &'a str,
    pub summon: bool,
    pub item: bool,
}

/// Whether a spell's category makes it a summoning spell for the Summoner's summon scope (MAG-07).
/// The spec's Type column says `Summoning` or `Combat summoning`; the match is a case-insensitive
/// word search for `summoning`. Callers pass `SpellSpec::category` (T-580).
pub fn is_summon_category(category: &str) -> bool {
    category.to_ascii_lowercase().contains("summoning")
}

/// The `(content, percent)` sources of a cast's wizard_trait reductions: every reduction of
/// a wizard_trait the wizard holds whose scope matches the cast. Table order is kept, so the table's
/// order (sorted by the caller) fixes the trace.
pub fn wizard_trait_sources(
    table: &[WizardTraitReduction],
    held: &[String],
    cast: CastKind<'_>,
) -> Vec<(ContentId, i64)> {
    table
        .iter()
        .filter(|r| held.contains(&r.wizard_trait))
        .filter(|r| match &r.scope {
            ReductionScope::Realm(realm) => realm == cast.realm,
            ReductionScope::Summon => cast.summon,
            ReductionScope::Item => cast.item,
        })
        .map(|r| (r.content, r.percent))
        .collect()
}

/// Defines the label of every wizard_trait reduction's content: the wizard_trait's ID (explain traces).
pub fn define_wizard_trait_labels(
    rules: &mut Rules,
    table: &[WizardTraitReduction],
) -> Result<(), RulesError> {
    for r in table {
        rules.define_label(r.content, I18nKey(r.wizard_trait.clone()))?;
    }
    Ok(())
}

/// The spell's own cost in mana (base phase). `mana` is the record's overland or combat cost.
pub fn spell_cost(mana: i64) -> Modifier {
    Modifier {
        phase: Phase::Base,
        priority: 0,
        source: SourceRank(0),
        content: SPELL_COST,
        entity: None,
        stat: CAST_COST,
        op: Op::Add,
        operand: Fx::from_int(mana),
        round: None,
        group: None,
    }
}

/// The distance multiplier's base for a cast `distance` tiles from the fortress, or on the other
/// plane (base phase of `COMBAT_DISTANCE_MULT`).
pub fn distance_base(table: &DistanceTable, distance: u32, other_plane: bool) -> Modifier {
    let (content, percent) = if other_plane {
        (OTHER_PLANE, table.other_plane)
    } else {
        (DISTANCE_BAND, table.percent(distance))
    };
    Modifier {
        phase: Phase::Base,
        priority: 0,
        source: SourceRank(0),
        content,
        entity: None,
        stat: COMBAT_DISTANCE_MULT,
        op: Op::Add,
        operand: Fx::from_int(percent),
        round: None,
        group: None,
    }
}

/// A cap on the distance multiplier, such as Ley-Weaver's ×1 (cap phase). `percent` is 100 for ×1.
pub fn distance_cap(content: ContentId, percent: i64) -> Modifier {
    Modifier {
        phase: Phase::Cap,
        priority: 0,
        source: SourceRank(0),
        content,
        entity: None,
        stat: COMBAT_DISTANCE_MULT,
        op: Op::Cap,
        operand: Fx::from_int(percent),
        round: None,
        group: None,
    }
}

/// The context of `spell.castCost`: the spell's cost, its reductions, and for a battle cast the
/// distance multiplier from `distance` (the distance base and any caps, see [`distance_base`] and
/// [`distance_cap`]). The multiplier is evaluated here and enters the cost as one mult step.
pub fn cast_ctx(
    rules: &Rules,
    cost: Modifier,
    reductions: Vec<Modifier>,
    distance: Option<Vec<Modifier>>,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(cost);
    ctx.modifiers.extend(reductions);
    if let Some(mods) = distance {
        let dist_ctx = StatCtx {
            unit: None,
            wizard: None,
            modifiers: mods,
        };
        let percent = rules.stat(COMBAT_DISTANCE_MULT, &dist_ctx);
        // Whole percent to a factor: 150 becomes 1.5 (exact in milli-units).
        let factor = Fx(mul_div(percent.0, 1, 100, Rounding::Trunc));
        ctx.modifiers.push(Modifier {
            phase: Phase::Mult,
            priority: 0,
            source: SourceRank(0),
            content: DISTANCE_FACTOR,
            entity: None,
            stat: CAST_COST,
            op: Op::Mul,
            operand: factor,
            round: None,
            group: None,
        });
    }
    ctx
}

#[cfg(test)]
mod tests {
    use super::*;

    fn constants() -> CastConstants {
        CastConstants {
            book_from: 8,
            book_percent: 10,
            reduction_cap: None,
        }
    }

    #[test]
    fn book_reduction_starts_at_the_threshold_and_steps_per_book() {
        let c = constants();
        assert_eq!(c.book_percent_for(7), None);
        assert_eq!(c.book_percent_for(8), Some(10));
        assert_eq!(c.book_percent_for(9), Some(20));
    }

    #[test]
    fn the_table_bands_are_inclusive_and_open_upwards() {
        let t = core_distance_table();
        assert_eq!(t.percent(0), 50);
        assert_eq!(t.percent(1), 100);
        assert_eq!(t.percent(8), 150);
        assert_eq!(t.percent(21), 300);
    }

    #[test]
    fn a_table_with_unsorted_bands_is_refused() {
        assert_eq!(
            DistanceTable::new(&[(5, 100), (5, 150)], 300, 300),
            Err(DistanceError::NotAscending)
        );
    }
}
