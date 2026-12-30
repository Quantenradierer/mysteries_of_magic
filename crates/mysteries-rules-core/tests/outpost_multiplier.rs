//! T-068a2: the difficulty outpost multiplier (AI-03, AI-09; design). An AI wizard's outposts
//! always take the difficulty's percentage on growth. The core bug (`core.outpost-multiplier-all`)
//! also gives the human's outposts the percentage; with the flag off only AI outposts take it.
//! Neutral outposts (no owner) never take it.

use mysteries_core::RuleProfile;
use mysteries_rules::Rules;
use mysteries_rules_core::outpost::{
    define_outpost_stats, difficulty_pct, growth_ctx, OutpostEnchantments, OutpostFacts,
    OUTPOST_GROWTH,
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

/// An outpost with half food 10 and specials 2 (a base growth of 12), no minerals, no race term.
fn facts(difficulty_pct: i64) -> OutpostFacts {
    OutpostFacts {
        city: 1,
        half_food: 10,
        mineral_squares: Vec::new(),
        race_growth: 0,
        difficulty_pct,
    }
}

fn growth(facts: &OutpostFacts) -> i64 {
    let mut rules = Rules::new();
    define_outpost_stats(&mut rules).expect("the outpost stats define");
    let ctx = growth_ctx(&terms(), facts, NONE);
    rules.stat(OUTPOST_GROWTH, &ctx).to_int(Rounding::Trunc)
}

#[test]
fn an_ai_outpost_always_takes_the_difficulty_percentage() {
    assert_eq!(difficulty_pct(Some(RuleProfile::Ai), false, 400), 400);
    assert_eq!(difficulty_pct(Some(RuleProfile::Ai), true, 400), 400);
}

#[test]
fn the_human_outpost_never_takes_the_difficulty_percentage() {
    assert_eq!(difficulty_pct(Some(RuleProfile::Human), false, 400), 100);
}

#[test]
fn a_neutral_outpost_never_takes_the_percentage() {
    assert_eq!(difficulty_pct(None, true, 400), 100);
    assert_eq!(difficulty_pct(None, false, 400), 100);
}

#[test]
fn the_percentage_scales_the_growth_chance_as_a_named_term() {
    // Base 10 (half food 10, no specials term). Normal 150 percent gives 15; Hard 200 gives 20; the
    // Impossible 400 gives 40. 100 gives the base unchanged.
    assert_eq!(growth(&facts(100)), 10);
    assert_eq!(growth(&facts(150)), 15);
    assert_eq!(growth(&facts(200)), 20);
    assert_eq!(growth(&facts(400)), 40);
}

#[test]
fn the_scaled_growth_is_clamped_to_one_hundred() {
    // Half food 25: the base is 25, and 400 percent of it is 100 exactly; the clamp holds the top.
    let big = OutpostFacts {
        half_food: 25,
        ..facts(400)
    };
    assert_eq!(growth(&big), 100);
}

/// AI-03: the difficulty percentage only applies to AI outposts, never human outposts.
#[test]
fn outpost_multiplier_only_speeds_ai_outposts() {
    assert_eq!(difficulty_pct(Some(RuleProfile::Human), false, 400), 100);
    assert_eq!(difficulty_pct(Some(RuleProfile::Ai), false, 400), 400);
}
