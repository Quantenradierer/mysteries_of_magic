//! T-082: casting cost and the combat distance multiplier (MAG-11, MAG-12; AT-MAG-11, AT-MAG-12,
//! the cost part of AT-MAG-07). Pure stat checks on `mysteries-rules`, no game state.

use std::collections::BTreeMap;

use mysteries_rules::{ContentId, Phase, Rules, StatCtx};
use mysteries_rules_core::casting::{
    cast_ctx, core_distance_table, define_cast_stats, distance_base, distance_cap, reductions,
    wizard_trait_sources, spell_cost, CastConstants, CastKind, ReductionScope, WizardTraitReduction,
    BOOK_REDUCTION, CAST_COST, COMBAT_DISTANCE_MULT,
};
use mysteries_rules_core::city::MissingConstant;
use mysteries_std::fixed::{Fx, Rounding};

/// The Ley-Weaver's content ID in these tests (a wizard_trait source).
const LEY_WEAVER: ContentId = ContentId(200);
const MASTERY: ContentId = ContentId(201);
const RUNEMASTER: ContentId = ContentId(202);

fn rules() -> Rules {
    let mut rules = Rules::new();
    define_cast_stats(&mut rules).expect("casting stats define once");
    rules
}

fn constants() -> CastConstants {
    CastConstants {
        book_from: 8,
        book_percent: 10,
        reduction_cap: None,
    }
}

/// The cost of a cast of `mana` from a spell, with `books` books in its realm and `sources`
/// (masteries, wizard_traits), and in battle at `distance` tiles with `caps` on the distance multiplier.
fn cost(
    rules: &Rules,
    mana: i64,
    books: u32,
    sources: &[(ContentId, i64)],
    battle: Option<(u32, Vec<mysteries_rules::Modifier>)>,
) -> i64 {
    let distance = battle.map(|(d, caps)| {
        let mut mods = vec![distance_base(&core_distance_table(), d, false)];
        mods.extend(caps);
        mods
    });
    let ctx = cast_ctx(
        rules,
        spell_cost(mana),
        reductions(&constants(), books, sources),
        distance,
    );
    rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc)
}

#[test]
fn at_mag_11_battle_eight_tiles_out_costs_one_and_a_half_times_the_base() {
    let rules = rules();
    // Fire Bolt, 10 mana, 8 tiles from the fortress: ×3/2 gives 15 (AT-MAG-11).
    assert_eq!(cost(&rules, 10, 0, &[], Some((8, vec![]))), 15);
    // Overland casts ignore the distance (no battle): the base cost stands.
    assert_eq!(cost(&rules, 10, 0, &[], None), 10);
}

#[test]
fn at_mag_11_ley_weaver_caps_the_multiplier_at_one() {
    let rules = rules();
    let ley_weaver = vec![distance_cap(LEY_WEAVER, 100)];
    // With Ley-Weaver the ×3/2 is capped at ×1: 10 mana (AT-MAG-11).
    assert_eq!(cost(&rules, 10, 0, &[], Some((8, ley_weaver.clone()))), 10);
    // The fortress's ×1/2 is below the cap and survives it.
    assert_eq!(cost(&rules, 10, 0, &[], Some((0, ley_weaver))), 5);
}

#[test]
fn the_explain_trace_shows_base_then_multiplier_then_cap() {
    let rules = rules();
    let distance = vec![
        distance_base(&core_distance_table(), 8, false),
        distance_cap(LEY_WEAVER, 100),
    ];
    let cap_trace = rules.explain(
        COMBAT_DISTANCE_MULT,
        &StatCtx {
            unit: None,
            wizard: None,
            modifiers: distance.clone(),
        },
    );
    let labels: Vec<&str> = cap_trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.iter().any(|l| l.contains("distance-band")));
    assert!(cap_trace.steps.iter().any(|s| s.phase == Phase::Cap));
    assert_eq!(cap_trace.value, Fx::from_int(100).0, "capped to ×1");

    let ctx = cast_ctx(
        &rules,
        spell_cost(10),
        Vec::new(),
        Some(vec![distance_base(&core_distance_table(), 8, false)]),
    );
    let cost_trace = rules.explain(CAST_COST, &ctx);
    let factor: Vec<i64> = cost_trace
        .steps
        .iter()
        .filter(|s| s.label.0.contains("distance-factor"))
        .map(|s| s.operand)
        .collect();
    assert_eq!(factor, vec![1500], "×3/2 is 1.5");
    assert_eq!(cost_trace.value, Fx::from_int(15).0);
}

#[test]
fn at_mag_12_eight_books_make_a_spell_ten_percent_cheaper() {
    let rules = rules();
    // Holy Armor-style cost of 30 with 8 Life books: 10% off, 27 (AT-MAG-12).
    assert_eq!(cost(&rules, 30, 8, &[], None), 27);
    // Seven books give no reduction.
    assert_eq!(cost(&rules, 30, 7, &[], None), 30);
}

#[test]
fn at_mag_07_cost_two_reductions_add_in_one_group() {
    let rules = rules();
    // Nine Chaos books (20%) and Chaos Mastery (15%): 35% off in one group, not 1 − 0.8 × 0.85.
    // A base of 100 gives 65; multiplying the steps would give 68.
    assert_eq!(cost(&rules, 100, 9, &[(MASTERY, 15)], None), 65);
    // A third source joins the same sum.
    assert_eq!(
        cost(&rules, 100, 9, &[(MASTERY, 15), (RUNEMASTER, 25)], None),
        40
    );
}

#[test]
fn the_explain_trace_lists_every_member_of_the_reduction_group() {
    let rules = rules();
    // Nine Chaos books (20%), Chaos Mastery (15%) and Runemaster (25%): three sources in one group
    //. Each has its own step, and the value of 100 moves once, to 40.
    let ctx = cast_ctx(
        &rules,
        spell_cost(100),
        reductions(&constants(), 9, &[(MASTERY, 15), (RUNEMASTER, 25)]),
        None,
    );
    let trace = rules.explain(CAST_COST, &ctx);
    let reduction_steps: Vec<_> = trace
        .steps
        .iter()
        .filter(|s| s.phase == Phase::Pct)
        .collect();
    let sources: Vec<ContentId> = reduction_steps
        .iter()
        .map(|s| match &s.source {
            mysteries_rules::SourceRef::Modifier { content, .. } => *content,
            other => panic!("reduction step without a modifier source: {other:?}"),
        })
        .collect();
    assert_eq!(sources, vec![BOOK_REDUCTION, MASTERY, RUNEMASTER]);
    let operands: Vec<i64> = reduction_steps.iter().map(|s| s.operand).collect();
    assert_eq!(operands, vec![-20_000, -15_000, -25_000]);
    // The running value stays at 100 until the group's last member, then reads 40.
    let results: Vec<i64> = reduction_steps.iter().map(|s| s.result).collect();
    assert_eq!(results, vec![100_000, 100_000, 40_000]);
    assert_eq!(trace.value, Fx::from_int(40).0);
}

#[test]
fn reductions_have_no_cap_by_default_so_a_total_of_100_or_more_is_free_or_negative() {
    let rules = rules();
    assert_eq!(cost(&rules, 10, 0, &[(MASTERY, 100)], None), 0);
    assert_eq!(cost(&rules, 10, 0, &[(MASTERY, 150)], None), -5);
}

#[test]
fn a_configured_cap_holds_the_total_reduction() {
    let rules = rules();
    let capped = CastConstants {
        reduction_cap: Some(50),
        ..constants()
    };
    let ctx = cast_ctx(
        &rules,
        spell_cost(100),
        reductions(&capped, 9, &[(MASTERY, 15), (RUNEMASTER, 25)]),
        None,
    );
    // 20 + 15 + 25 = 60 is held to 50: a cost of 50.
    assert_eq!(rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc), 50);
}

#[test]
fn other_plane_casts_are_times_three() {
    let rules = rules();
    let ctx = cast_ctx(
        &rules,
        spell_cost(10),
        Vec::new(),
        Some(vec![distance_base(&core_distance_table(), 0, true)]),
    );
    assert_eq!(rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc), 30);
    let factor = rules.explain(CAST_COST, &ctx);
    assert!(factor
        .steps
        .iter()
        .any(|s| s.label.0.contains("distance-factor")));
}

#[test]
fn the_constants_come_from_rule_constants_and_a_missing_key_is_named() {
    let mut values = BTreeMap::new();
    values.insert("castCostBookFrom".to_string(), 8);
    values.insert("castCostBookPercent".to_string(), 10);
    let c = CastConstants::from_values(&values).expect("both keys present");
    assert_eq!(c, constants());
    values.remove("castCostBookPercent");
    assert_eq!(
        CastConstants::from_values(&values),
        Err(MissingConstant("castCostBookPercent"))
    );
}

#[test]
fn a_rule_stat_defines_once() {
    let mut rules = Rules::new();
    define_cast_stats(&mut rules).expect("first define");
    assert!(define_cast_stats(&mut rules).is_err());
}

#[test]
fn wizard_trait_reductions_follow_their_scope_and_the_held_wizard_traits() {
    let table = vec![
        WizardTraitReduction {
            wizard_trait: "test:wizardTrait/chaos-mastery".into(),
            content: ContentId(400),
            percent: 15,
            scope: ReductionScope::Realm("test:realm/chaos".into()),
        },
        WizardTraitReduction {
            wizard_trait: "test:wizardTrait/summoner".into(),
            content: ContentId(401),
            percent: 25,
            scope: ReductionScope::Summon,
        },
        WizardTraitReduction {
            wizard_trait: "test:wizardTrait/artificer".into(),
            content: ContentId(402),
            percent: 50,
            scope: ReductionScope::Item,
        },
    ];
    let held = vec![
        "test:wizardTrait/chaos-mastery".to_string(),
        "test:wizardTrait/summoner".to_string(),
    ];
    let chaos = CastKind {
        realm: "test:realm/chaos",
        summon: false,
        item: false,
    };
    // A chaos spell takes the mastery only; the summoner's summon scope does not apply to it.
    assert_eq!(
        wizard_trait_sources(&table, &held, chaos),
        vec![(ContentId(400), 15)]
    );
    // A summoning spell of another realm takes the summoner only.
    let summon = CastKind {
        realm: "test:realm/life",
        summon: true,
        item: false,
    };
    assert_eq!(
        wizard_trait_sources(&table, &held, summon),
        vec![(ContentId(401), 25)]
    );
    // The artificer is not held, so an item spell gets nothing.
    let item = CastKind {
        realm: "test:realm/sorcery",
        summon: false,
        item: true,
    };
    assert!(wizard_trait_sources(&table, &held, item).is_empty());
}

#[test]
fn evil_omens_percent_is_read_from_the_rule_constants_when_present() {
    // T-082b: the percent comes from `castingEvilOmensLifeNaturePct` (150 in core); a ruleset
    // without the key has no omens percent, so no Evil Omens reduction applies.
    use mysteries_rules_core::casting::{evil_omens_percent, EVIL_OMENS_PERCENT_KEY};
    let mut values = BTreeMap::new();
    assert_eq!(evil_omens_percent(&values), None);
    values.insert(EVIL_OMENS_PERCENT_KEY.to_string(), 150);
    assert_eq!(evil_omens_percent(&values), Some(150));
}

#[test]
fn the_summoner_scope_follows_the_spell_category() {
    use mysteries_rules_core::casting::is_summon_category;
    // The spec's Type column: `Summoning` (overland) and `Combat summoning` both summon.
    assert!(is_summon_category("Summoning"));
    assert!(is_summon_category("Combat summoning"));
    assert!(is_summon_category("Summoning (Gabriel)"));
    // Other categories do not, so the Summoner's 25% stays off their casts.
    assert!(!is_summon_category("Unit enchantment"));
    assert!(!is_summon_category("Combat instant"));
    // The category feeds the summon scope of wizard_trait_sources.
    let table = vec![WizardTraitReduction {
        wizard_trait: "test:wizardTrait/summoner".into(),
        content: ContentId(401),
        percent: 25,
        scope: ReductionScope::Summon,
    }];
    let held = vec!["test:wizardTrait/summoner".to_string()];
    let kind = CastKind {
        realm: "test:realm/life",
        summon: is_summon_category("Combat summoning"),
        item: false,
    };
    assert_eq!(
        wizard_trait_sources(&table, &held, kind),
        vec![(ContentId(401), 25)]
    );
}

#[test]
fn combat_casts_ignore_evil_omens_by_construction() {
    // MAG-12 (core bug, core rules): the Evil Omens factor is only added by the overland cost
    // (`overland.rs` `CastCosts::ctx`); `cast_ctx` with a distance has no omens modifier.
    let rules = rules();
    assert_eq!(cost(&rules, 10, 0, &[], Some((8, vec![]))), 15);
}
