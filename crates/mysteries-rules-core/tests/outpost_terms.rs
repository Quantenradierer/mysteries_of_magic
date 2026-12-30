//! T-068a1: an outpost's growth and shrink chances take every spec term (CTY-02; design). Each
//! term is a named modifier, so the explain trace names its source. The numbers are worked out
//! here by hand: half food (uncapped, T-068a), the minerals, the
//! race, Spring of Life, Gaia's Blessing, and the shrink base with the curses.

use mysteries_rules::{Rules, SourceRef, StatCtx};
use mysteries_rules_core::city::CATCHMENT;
use mysteries_rules_core::outpost::{
    define_outpost_stats, growth_ctx, shrink_ctx, OutpostEnchantments, OutpostFacts, CHAOS_RIFT,
    EVIL_PRESENCE, FAMINE, GAIAS_BLESSING, MINERAL, OUTPOST_GROWTH, OUTPOST_SHRINK, PESTILENCE,
    RACE_GROWTH, SHRINK_BASE, SPRING_OF_LIFE,
};
use mysteries_rules_core::phase::OutpostRules;
use mysteries_std::fixed::Rounding;

const NONE: OutpostEnchantments = OutpostEnchantments {
    spring_of_life: false,
    gaias_blessing: false,
    chaos_rift: false,
    famine: false,
    pestilence: false,
    evil_presence: false,
};

/// The `ruleConstants` of the outposts phase, as the content gives them.
fn terms() -> OutpostRules {
    OutpostRules {
        city_houses: 10,
        growth_die: 3,
        shrink_chance: 5,
        shrink_die: 2,
        spring_of_life: 10,
        gaias_blessing: 20,
        chaos_rift: 10,
        famine: 10,
        pestilence: 10,
        evil_presence: 5,
    }
}

fn stats() -> Rules {
    let mut rules = Rules::new();
    define_outpost_stats(&mut rules).expect("the outpost stats define");
    rules
}

/// Facts of an outpost of city `city`, with the given half food, mineral squares and race growth.
fn facts(city: u32, half_food: i64, minerals: &[i64], race: i64) -> OutpostFacts {
    OutpostFacts {
        city,
        half_food,
        mineral_squares: minerals.to_vec(),
        race_growth: race,
        difficulty_pct: 100,
    }
}

fn growth(facts: &OutpostFacts, e: OutpostEnchantments) -> i64 {
    let rules = stats();
    let ctx: StatCtx = growth_ctx(&terms(), facts, e);
    rules.stat(OUTPOST_GROWTH, &ctx).to_int(Rounding::Trunc)
}

fn shrink(e: OutpostEnchantments) -> i64 {
    let rules = stats();
    let ctx = shrink_ctx(&terms(), e);
    rules.stat(OUTPOST_SHRINK, &ctx).to_int(Rounding::Trunc)
}

#[test]
fn growth_adds_each_term_as_a_named_modifier() {
    // Half food 10, minerals Iron 5, Gold 10, a plain 0: minerals sum 5 + 10 = 15. Race +15,
    // Spring of Life +10, Gaia's Blessing +20 and half food 10 × 1.5 = 15 (Gaia's).
    // Total 15 + 15 + 15 + 10 + 20 = 75.
    let e = OutpostEnchantments {
        spring_of_life: true,
        gaias_blessing: true,
        ..NONE
    };
    let f = facts(7, 10, &[5, 10, 0], 15);
    assert_eq!(growth(&f, e), 75);

    let rules = stats();
    let ctx = growth_ctx(&terms(), &f, e);
    let trace = rules.explain(OUTPOST_GROWTH, &ctx).steps;
    let named = |content: mysteries_rules::ContentId| {
        trace
            .iter()
            .filter(
                |s| matches!(&s.source, SourceRef::Modifier { content: c, .. } if *c == content),
            )
            .count()
    };
    assert_eq!(named(CATCHMENT), 1, "half food is named");
    assert_eq!(
        named(MINERAL),
        2,
        "each non-zero mineral square is named once"
    );
    assert_eq!(named(RACE_GROWTH), 1, "the race term is named");
    assert_eq!(named(SPRING_OF_LIFE), 1, "Spring of Life is named");
    assert_eq!(named(GAIAS_BLESSING), 1, "Gaia's Blessing is named");
}

#[test]
fn the_mineral_term_sums_every_catchment_square_regardless_of_city_number() {
    assert_eq!(growth(&facts(8, 0, &[5, 10, 0], 0), NONE), 15);
    assert_eq!(growth(&facts(6, 0, &[5, 10, 0], 0), NONE), 15);
}

#[test]
fn the_maximum_population_term_is_half_food_with_no_cap() {
    // standard: half food, with no 25 cap and no specials term.
    assert_eq!(growth(&facts(1, 30, &[], 0), NONE), 30);
    assert_eq!(growth(&facts(1, 5, &[], 0), NONE), 5);
    // Gaia's Blessing multiplies the food by 1.5 (30 × 3 / 2 = 45), plus its flat 20.
    let gaia = OutpostEnchantments {
        gaias_blessing: true,
        ..NONE
    };
    assert_eq!(growth(&facts(1, 30, &[], 0), gaia), 65);
}

#[test]
fn a_growth_chance_is_clamped_to_one_hundred() {
    let all = OutpostEnchantments {
        spring_of_life: true,
        gaias_blessing: true,
        ..NONE
    };
    assert_eq!(growth(&facts(1, 30, &[10, 10], 100), all), 100);
}

#[test]
fn shrink_is_the_base_and_each_curse_is_named() {
    assert_eq!(shrink(NONE), 5, "the 5 percent base");
    let all = OutpostEnchantments {
        chaos_rift: true,
        famine: true,
        pestilence: true,
        evil_presence: true,
        ..NONE
    };
    assert_eq!(shrink(all), 5 + 10 + 10 + 10 + 5);
    let one = OutpostEnchantments {
        chaos_rift: true,
        ..NONE
    };
    assert_eq!(shrink(one), 15);

    let rules = stats();
    let ctx = shrink_ctx(&terms(), all);
    let trace = rules.explain(OUTPOST_SHRINK, &ctx).steps;
    let has = |content: mysteries_rules::ContentId| {
        trace
            .iter()
            .any(|s| matches!(&s.source, SourceRef::Modifier { content: c, .. } if *c == content))
    };
    assert!(has(SHRINK_BASE));
    assert!(has(CHAOS_RIFT));
    assert!(has(FAMINE));
    assert!(has(PESTILENCE));
    assert!(has(EVIL_PRESENCE));
}

#[test]
fn a_shrink_chance_is_clamped_to_one_hundred() {
    let rules = OutpostRules {
        chaos_rift: 60,
        ..terms()
    };
    let rules_stats = stats();
    let e = OutpostEnchantments {
        chaos_rift: true,
        ..NONE
    };
    let ctx = shrink_ctx(&rules, e);
    assert_eq!(
        rules_stats
            .stat(OUTPOST_SHRINK, &ctx)
            .to_int(Rounding::Trunc),
        65
    );
    let capped = OutpostRules {
        chaos_rift: 200,
        ..terms()
    };
    let ctx = shrink_ctx(&capped, e);
    assert_eq!(
        rules_stats
            .stat(OUTPOST_SHRINK, &ctx)
            .to_int(Rounding::Trunc),
        100
    );
}
