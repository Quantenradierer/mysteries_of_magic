//! Outpost growth and shrink chances (CTY-02; design).
//!
//! Both chances are stat queries (`mysteries-rules`), like the city stats: each term is a flat modifier
//! that names its source, so the explain trace lists every term. Nothing here is a float.
//!
//! Growth (standard `core rule`): the maximum population term, half the catchment's
//! food (x1.5 with Gaia's Blessing), with no cap and no granary or wild game; the minerals of the
//! catchment (Iron and Silver +5, other minerals +10, from the special records); the race's
//! outpost growth; Spring of Life +10; Gaia's Blessing +20. Shrink: the base 5 percent, and the
//! curses Chaos Rift, Famine, Pestilence (+10 each) and Evil Presence (+5).
//!
//! core option (core): the minerals term reads one catchment square, chosen by the outpost's city number
//! (`city mod squares`), and adds it once per catchment square. It does not read each square.

use mysteries_core::RuleProfile;
use mysteries_rules::{
    ContentId, CtxShape, I18nKey, Modifier, Op, Phase, Rules, RulesError, SourceRank, StatCtx,
    StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};

use crate::city::{flat, CATCHMENT};
use crate::phase::OutpostRules;

/// The growth chance of an outpost, in percent (CTY-02).
pub const OUTPOST_GROWTH: StatId = StatId(214);
/// The shrink chance of an outpost, in percent (CTY-02).
pub const OUTPOST_SHRINK: StatId = StatId(215);

/// The minerals term of the growth chance.
pub const MINERAL: ContentId = ContentId(40);
/// The race's outpost growth (CTY-02, race records).
pub const RACE_GROWTH: ContentId = ContentId(41);
/// Spring of Life, a city enchantment (CTY-02).
pub const SPRING_OF_LIFE: ContentId = ContentId(42);
/// Gaia's Blessing, a city enchantment (CTY-02).
pub const GAIAS_BLESSING: ContentId = ContentId(43);
/// The base shrink chance (`outpostShrinkChance`).
pub const SHRINK_BASE: ContentId = ContentId(44);
/// The difficulty outpost multiplier on growth, a percentage term (AI-03, design).
pub const OUTPOST_DIFFICULTY: ContentId = ContentId(49);

/// Game option: the game's difficulty index, 0 (Intro) to 4 (Impossible). Absent means 0.
pub const DIFFICULTY_OPTION: &str = "core:option/difficulty";
/// Chaos Rift, a city curse (CTY-02).
pub const CHAOS_RIFT: ContentId = ContentId(45);
/// Famine, a city curse (CTY-02).
pub const FAMINE: ContentId = ContentId(46);
/// Pestilence, a city curse (CTY-02).
pub const PESTILENCE: ContentId = ContentId(47);
/// Evil Presence, a city curse (CTY-02).
pub const EVIL_PRESENCE: ContentId = ContentId(48);

/// The enchantments and curses on an outpost that its chances read (CTY-02). Enchantments are not
/// stored in the state yet, so the outposts phase passes none; the chances take them as input.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct OutpostEnchantments {
    pub spring_of_life: bool,
    pub gaias_blessing: bool,
    pub chaos_rift: bool,
    pub famine: bool,
    pub pestilence: bool,
    pub evil_presence: bool,
}

/// What the growth chance reads from an outpost: its city ID, its catchment
/// (half food, and each square's mineral growth in shape order) and its race's growth.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OutpostFacts {
    pub city: u32,
    pub half_food: i64,
    /// The mineral growth of each non-excluded catchment square, in shape order (0 for none).
    pub mineral_squares: alloc::vec::Vec<i64>,
    pub race_growth: i64,
    /// The difficulty's outpost percentage (100 for none): AI-03, design. Applied as a percent
    /// term on growth, after the flat terms (see [`difficulty_pct`] for who takes it).
    pub difficulty_pct: i64,
}

/// The difficulty percentage an outpost's growth takes (AI-03, AI-09; design). Only an AI
/// wizard's outposts take `table_pct`; human and neutral outposts take 100.
pub fn difficulty_pct(profile: Option<RuleProfile>, _all_outposts: bool, table_pct: i64) -> i64 {
    match profile {
        Some(RuleProfile::Ai) => table_pct,
        _ => 100,
    }
}

/// Defines the two chance stats and the labels of their sources. Both clamp to 0 to 100.
pub fn define_outpost_stats(rules: &mut Rules) -> Result<(), RulesError> {
    let stat = |id| StatDef {
        id,
        ctx: CtxShape::Global,
        base: |_, _| Fx::ZERO,
        round: Rounding::Trunc,
        clamp: Some((Fx::ZERO, Fx::from_int(100))),
    };
    rules.define_stat(stat(OUTPOST_GROWTH))?;
    rules.define_stat(stat(OUTPOST_SHRINK))?;
    let labels = [
        (MINERAL, "core:outpost.minerals"),
        (RACE_GROWTH, "core:outpost.race"),
        (SPRING_OF_LIFE, "core:outpost.spring-of-life"),
        (GAIAS_BLESSING, "core:outpost.gaias-blessing"),
        (SHRINK_BASE, "core:outpost.shrink-base"),
        (CHAOS_RIFT, "core:outpost.chaos-rift"),
        (FAMINE, "core:outpost.famine"),
        (PESTILENCE, "core:outpost.pestilence"),
        (EVIL_PRESENCE, "core:outpost.evil-presence"),
        (OUTPOST_DIFFICULTY, "core:outpost.difficulty"),
    ];
    for (content, key) in labels {
        rules.define_label(content, I18nKey(alloc::string::String::from(key)))?;
    }
    Ok(())
}

/// Always `false`: each mineral square contributes its own growth once.
pub fn wrong_square(_state: &mysteries_core::GameState) -> bool {
    false
}

/// The growth chance's modifiers for an outpost: each mineral square contributes its own growth once.
pub fn growth_ctx_with(
    rules: &OutpostRules,
    facts: &OutpostFacts,
    e: OutpostEnchantments,
    _wrong_square: bool,
) -> StatCtx {
    let mut ctx = StatCtx::default();
    let half = facts.half_food.max(0);
    let half = if e.gaias_blessing { half * 3 / 2 } else { half };
    ctx.modifiers.push(flat(OUTPOST_GROWTH, CATCHMENT, half));
    for &term in &facts.mineral_squares {
        if term != 0 {
            ctx.modifiers.push(flat(OUTPOST_GROWTH, MINERAL, term));
        }
    }
    ctx.modifiers
        .push(flat(OUTPOST_GROWTH, RACE_GROWTH, facts.race_growth));
    if facts.difficulty_pct != 100 {
        // A percent term in the Pct phase: 150 percent is +50 percent of the flat total (AI-03).
        ctx.modifiers.push(Modifier {
            phase: Phase::Pct,
            priority: 0,
            source: SourceRank(0),
            content: OUTPOST_DIFFICULTY,
            entity: None,
            stat: OUTPOST_GROWTH,
            op: Op::Pct,
            operand: Fx::from_int(facts.difficulty_pct - 100),
            round: None,
            group: None,
        });
    }
    if e.spring_of_life {
        ctx.modifiers
            .push(flat(OUTPOST_GROWTH, SPRING_OF_LIFE, rules.spring_of_life));
    }
    if e.gaias_blessing {
        ctx.modifiers
            .push(flat(OUTPOST_GROWTH, GAIAS_BLESSING, rules.gaias_blessing));
    }
    ctx
}

/// The growth chance's modifiers for an outpost.
pub fn growth_ctx(rules: &OutpostRules, facts: &OutpostFacts, e: OutpostEnchantments) -> StatCtx {
    growth_ctx_with(rules, facts, e, false)
}

/// The shrink chance's modifiers: the base and each curse on the outpost.
pub fn shrink_ctx(rules: &OutpostRules, e: OutpostEnchantments) -> StatCtx {
    let mut ctx = StatCtx::default();
    ctx.modifiers.push(flat(
        OUTPOST_SHRINK,
        SHRINK_BASE,
        i64::from(rules.shrink_chance),
    ));
    let curses = [
        (e.chaos_rift, CHAOS_RIFT, rules.chaos_rift),
        (e.famine, FAMINE, rules.famine),
        (e.pestilence, PESTILENCE, rules.pestilence),
        (e.evil_presence, EVIL_PRESENCE, rules.evil_presence),
    ];
    for (on, content, value) in curses {
        if on {
            ctx.modifiers.push(flat(OUTPOST_SHRINK, content, value));
        }
    }
    ctx
}
