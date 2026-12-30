//! T-033: city production and gold as stats with explain traces (CTY-10, ECO-01, ECO-02;
//! design, design). The formulas are checked with literal constants here; the acceptance
//! tests read the same numbers from test content (mysteries-scenarios).

use std::collections::BTreeMap;

use mysteries_core::options::OptionValue;
use mysteries_core::state::{RuleProfile, Wizard};
use mysteries_core::tx::transact;
use mysteries_core::GameState;
use mysteries_rules::{ContentId, I18nKey, Rules};
use mysteries_rules_core::city::{define_city_stats, Bonus, CityConstants, CityFacts};
use mysteries_rules_core::economy::{
    define_economy_stats, gold_ctx, gold_ctx_with_minerals, gold_total_ctx, mineral_gold,
    production_ctx, tax_rate, EconomyConstants, Mineral, TaxRate, DEFAULT_CITY_GOLD_CAP, GOLD_TAX,
    GOLD_TOTAL, PRODUCTION, TAX_OPTION,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{SeatId, WizardId};

/// The tax option key is Core-namespaced (T-140, design): it is stored in a wizard's options.
#[test]
fn tax_option_key_is_core_namespaced() {
    assert_eq!(TAX_OPTION, "core:option/tax-rate");
}

const HILLFOLK: ContentId = ContentId(100);
const SAWMILL: ContentId = ContentId(101);
const MARKET: ContentId = ContentId(102);

fn city_constants() -> CityConstants {
    CityConstants {
        farmer_food: 2,
        citizen_food: 1,
        unit_food: 1,
        max_size: 25,
        growth_scale: 10,
        room_divisor: 2,
    }
}

fn economy_constants() -> EconomyConstants {
    EconomyConstants {
        worker_production: 2,
        farmer_production_tenths: 5,
        default_tax_half_gold: 2,
        tax_unrest: (0..=6).map(|step| (step, step * 10)).collect(),
        rebel_rounding: Rounding::Trunc,
    }
}

fn rules() -> Rules {
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &city_constants()).expect("city stats define once");
    define_economy_stats(&mut rules, DEFAULT_CITY_GOLD_CAP).expect("economy stats define once");
    for (content, key) in [
        (HILLFOLK, "test:race/hillfolk"),
        (SAWMILL, "test:building/sawmill"),
        (MARKET, "test:building/market"),
    ] {
        rules
            .define_label(content, I18nKey(key.into()))
            .expect("one label per source");
    }
    rules
}

fn facts(population: u32, farmers: u32) -> CityFacts {
    CityFacts {
        population,
        farmers,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    }
}

fn production(rules: &Rules, facts: &CityFacts, worker: Bonus, pct: &[Bonus]) -> Fx {
    let ctx = production_ctx(facts, &economy_constants(), worker, pct);
    rules.stat(PRODUCTION, &ctx)
}

#[test]
fn production_is_workers_at_the_race_rate_plus_the_farmer_share() {
    // CTY-10: 3 workers at 3 make 9; 2 farmers at 0.5 make 1. Total 10, no buildings.
    let rules = rules();
    let worker = Bonus {
        content: HILLFOLK,
        value: 3,
    };
    assert_eq!(
        production(&rules, &facts(5, 2), worker, &[]),
        Fx::from_int(10)
    );
}

#[test]
fn a_sawmill_adds_25_percent_and_the_result_rounds_down() {
    // AT-CTY-09 mechanic: (9 + 1) × 1.25 = 12.5, rounded down by the stat's rounding to 12.
    let rules = rules();
    let worker = Bonus {
        content: HILLFOLK,
        value: 3,
    };
    let sawmill = [Bonus {
        content: SAWMILL,
        value: 25,
    }];
    let ctx = production_ctx(&facts(5, 2), &economy_constants(), worker, &sawmill);
    assert_eq!(rules.stat(PRODUCTION, &ctx), Fx::from_int(12));
    assert_eq!(
        rules.stat(PRODUCTION, &ctx).to_int(Rounding::Trunc),
        12,
        "production rounds down"
    );
}

#[test]
fn production_explain_lists_the_race_the_farmers_and_the_sawmill() {
    let rules = rules();
    let worker = Bonus {
        content: HILLFOLK,
        value: 3,
    };
    let sawmill = [Bonus {
        content: SAWMILL,
        value: 25,
    }];
    let ctx = production_ctx(&facts(5, 2), &economy_constants(), worker, &sawmill);
    let trace = rules.explain(PRODUCTION, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    for want in [
        "test:race/hillfolk",
        "core:city.farmers",
        "test:building/sawmill",
    ] {
        assert!(labels.contains(&want), "no step for {want} in {labels:?}");
    }
    // The trace ends at the rounded value; the Pct step before it is 12.5.
    assert_eq!(trace.value, Fx::from_int(12).0);
    let pct = trace
        .steps
        .iter()
        .find(|s| s.label.0 == "test:building/sawmill")
        .expect("the sawmill step");
    assert_eq!(pct.result, Fx(12_500).0);
}

#[test]
fn a_race_without_its_own_rate_uses_the_default_worker_rate() {
    // CTY-10: workers make 2 each unless the race says otherwise. 3 workers, no farmers: 6.
    let rules = rules();
    let default_worker = Bonus {
        content: ContentId(7),
        value: 2,
    };
    assert_eq!(
        production(&rules, &facts(3, 0), default_worker, &[]),
        Fx::from_int(6)
    );
}

#[test]
fn gold_tax_is_citizens_times_the_rate_times_the_market() {
    // AT-ECO-01 mechanic: population 6, tax 1 gold (two half-gold steps), market +50%: 9.
    let rules = rules();
    let rate = TaxRate::new(2).expect("1 gold is a step");
    let market = [Bonus {
        content: MARKET,
        value: 50,
    }];
    let ctx = gold_ctx(&facts(6, 0), rate, &market);
    assert_eq!(rules.stat(GOLD_TAX, &ctx), Fx::from_int(9));
    let trace = rules.explain(GOLD_TAX, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"test:building/market"), "{labels:?}");
    assert!(labels.contains(&"core:city.tax"), "{labels:?}");
}

#[test]
fn tax_steps_are_half_gold_from_zero_to_three() {
    // ECO-02: 0 to 3 gold in 0.5 steps, so half-gold values 0 to 6.
    for step in 0..=6 {
        assert!(TaxRate::new(step).is_some(), "step {step} is a tax step");
    }
    assert_eq!(TaxRate::new(-1), None);
    assert_eq!(TaxRate::new(7), None);

    // Half a gold on 3 citizens is 1.5, rounded down to 1 by the stat's rounding.
    let rules = rules();
    let ctx = gold_ctx(&facts(3, 0), TaxRate::new(1).unwrap(), &[]);
    assert_eq!(rules.stat(GOLD_TAX, &ctx), Fx::from_int(1));
}

#[test]
fn gold_total_is_the_tax_until_other_sources_arrive() {
    // ECO-01: trade and specials come later (T-065, T-067, T-070); the total is the tax now.
    let rules = rules();
    let ctx = gold_ctx(&facts(6, 0), TaxRate::new(2).unwrap(), &[]);
    let tax = rules.stat(GOLD_TAX, &ctx).to_int(Rounding::Trunc);
    let total_ctx = gold_total_ctx(&rules, &ctx, 0);
    assert_eq!(rules.stat(GOLD_TOTAL, &total_ctx), Fx::from_int(tax));
    assert_eq!(tax, 6);
    let trace = rules.explain(GOLD_TOTAL, &total_ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"core:city.gold.tax"), "{labels:?}");
}

#[test]
fn the_wizards_tax_rate_is_its_own_with_the_default_from_data() {
    let mut state = GameState::new(1, 10, 10);
    let (with_tax, without) = transact(&mut state, |tx| {
        let mut options = BTreeMap::new();
        options.insert(TAX_OPTION.to_string(), OptionValue::Int(4));
        let with_tax = tx.create_wizard(wizard(options));
        let mut wrong = BTreeMap::new();
        wrong.insert(TAX_OPTION.to_string(), OptionValue::Bool(true));
        let without = tx.create_wizard(wizard(wrong));
        Ok::<(WizardId, WizardId), mysteries_core::Reject>((with_tax, without))
    })
    .expect("wizards are created")
    .0;
    let c = economy_constants();
    assert_eq!(tax_rate(&state, with_tax, &c), TaxRate::new(4).unwrap());
    // A value of the wrong kind, or one out of range, falls back to the default from data.
    assert_eq!(tax_rate(&state, without, &c), TaxRate::new(2).unwrap());
    assert_eq!(
        tax_rate(&state, WizardId(9_999), &c),
        TaxRate::new(2).unwrap(),
        "an absent wizard reads the default"
    );
}

#[test]
fn economy_constants_refuse_a_missing_key_by_name() {
    let mut values = BTreeMap::new();
    values.insert("workerProduction".to_string(), 2);
    values.insert("farmerProductionTenths".to_string(), 5);
    let err = EconomyConstants::from_values(&values).unwrap_err();
    assert_eq!(err.0, "defaultTaxHalfGold");
    values.insert("defaultTaxHalfGold".to_string(), 9);
    assert_eq!(
        EconomyConstants::from_values(&values).unwrap_err().0,
        "defaultTaxHalfGold",
        "a default outside the tax steps is refused"
    );
}

#[test]
fn defining_the_economy_stats_twice_is_refused() {
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &city_constants()).unwrap();
    define_economy_stats(&mut rules, DEFAULT_CITY_GOLD_CAP).unwrap();
    assert!(define_economy_stats(&mut rules, DEFAULT_CITY_GOLD_CAP).is_err());
}

fn wizard(options: BTreeMap<String, OptionValue>) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(0),
        rule_profile: RuleProfile::Human,
        options,
        fame: 0,
        books: 0,
        realm_books: Default::default(),
        learnable: Default::default(),
        known: Default::default(),
        researching: None,
        research_spent: 0,
        offered: Default::default(),
        personality: None,
        relations: Default::default(),
        casting: None,
        cast_spent: 0,
    }
}

// T-141: building percentages add to one another and apply once to the base. Each
// source stays its own step in the explain trace.

fn plain_worker(rate: i64) -> Bonus {
    Bonus {
        content: HILLFOLK,
        value: rate,
    }
}

#[test]
fn two_production_percentages_add_rather_than_compound() {
    // 5 workers at 2 make 10. Sawmill 25 and Miners' 50 add to +75: 10 × 1.75 = 17.5, rounded
    // down to 17. Compounding would give 10 × 1.25 × 1.5 = 18.75, rounded down to 18.
    let rules = rules();
    let pct = [
        Bonus {
            content: SAWMILL,
            value: 25,
        },
        Bonus {
            content: MARKET,
            value: 50,
        },
    ];
    let ctx = production_ctx(
        &facts(5, 0),
        &economy_constants(),
        plain_worker_default(),
        &pct,
    );
    assert_eq!(rules.stat(PRODUCTION, &ctx), Fx::from_int(17));
    let trace = rules.explain(PRODUCTION, &ctx);
    for want in ["test:building/sawmill", "test:building/market"] {
        assert!(
            trace.steps.iter().any(|s| s.label.0 == want),
            "no step for {want}"
        );
    }
}

#[test]
fn production_truncates_once_after_the_percentages() {
    // 5 workers at 1 make 5. +30 and +10 add to +40: 5 × 1.4 = 7 exactly. Truncating after each
    // percentage would give 5 × 1.3 = 6.5 → 6, then 6 × 1.1 = 6.6 → 6.
    let rules = rules();
    let pct = [
        Bonus {
            content: SAWMILL,
            value: 30,
        },
        Bonus {
            content: MARKET,
            value: 10,
        },
    ];
    let ctx = production_ctx(&facts(5, 0), &economy_constants(), plain_worker(1), &pct);
    assert_eq!(rules.stat(PRODUCTION, &ctx), Fx::from_int(7));
}

#[test]
fn half_a_farmer_point_rounds_up_before_the_percentages() {
    // One farmer makes 0.5, which rounds half up to 1 point before any percentage (CTY-10).
    // A +100 building then gives 2. Applying it to the raw 0.5 would give 1.
    let rules = rules();
    let pct = [Bonus {
        content: SAWMILL,
        value: 100,
    }];
    let ctx = production_ctx(
        &facts(1, 1),
        &economy_constants(),
        plain_worker_default(),
        &pct,
    );
    assert_eq!(rules.stat(PRODUCTION, &ctx), Fx::from_int(2));
}

#[test]
fn two_gold_percentages_add_rather_than_compound() {
    // 6 citizens at 1 gold make 6. Market 50 and another 50 add to +100: 12. Compounding would
    // give 6 × 1.5 × 1.5 = 13.5, rounded down to 13.
    let rules = rules();
    let pct = [
        Bonus {
            content: MARKET,
            value: 50,
        },
        Bonus {
            content: SAWMILL,
            value: 50,
        },
    ];
    let ctx = gold_ctx(&facts(6, 0), TaxRate::new(2).unwrap(), &pct);
    assert_eq!(rules.stat(GOLD_TAX, &ctx), Fx::from_int(12));
    let trace = rules.explain(GOLD_TAX, &ctx);
    for want in [
        "test:building/market",
        "test:building/sawmill",
        "core:city.tax",
    ] {
        assert!(
            trace.steps.iter().any(|s| s.label.0 == want),
            "no step for {want}"
        );
    }
}

#[test]
fn gold_truncates_once_after_the_percentages() {
    // 3 citizens at half a gold make 1.5. +30 and +10 add to +40: 1.5 × 1.4 = 2.1, rounded down
    // to 2. Truncating after each percentage would give 1.5 × 1.3 = 1.95 → 1, then 1.1 → 1.
    let rules = rules();
    let pct = [
        Bonus {
            content: MARKET,
            value: 30,
        },
        Bonus {
            content: SAWMILL,
            value: 10,
        },
    ];
    let ctx = gold_ctx(&facts(3, 0), TaxRate::new(1).unwrap(), &pct);
    assert_eq!(rules.stat(GOLD_TAX, &ctx), Fx::from_int(2));
}

#[test]
fn mineral_gold_is_per_square_with_the_miners_guild_rounded_down() {
    // Gems give 5 gold. A Miners' Guild makes it (5 × 3) / 2 = 7, rounded down per square.
    let gems = [Mineral {
        gold: 5,
        shared: false,
    }];
    assert_eq!(mineral_gold(&gems, 0), 5);
    assert_eq!(mineral_gold(&gems, 50), 7);
    // Two gem squares: 7 + 7 = 14. Applying the guild to the 10 total would give 15.
    let two = [gems[0], gems[0]];
    assert_eq!(mineral_gold(&two, 50), 14);
}

#[test]
fn shared_mineral_squares_are_halved_last() {
    // A shared square halves after the guild: 7 / 2 = 3. Without the guild, 5 / 2 = 2.
    let shared = [Mineral {
        gold: 5,
        shared: true,
    }];
    assert_eq!(mineral_gold(&shared, 0), 2);
    assert_eq!(mineral_gold(&shared, 50), 3);
}

#[test]
fn building_percentages_apply_to_mineral_gold_as_well() {
    // Minerals join the base before the percentages: 7 gold of gems and no citizens, Marketplace
    // +50%: 7 × 1.5 = 10.5, rounded down to 10.
    let rules = rules();
    let market = [Bonus {
        content: MARKET,
        value: 50,
    }];
    let ctx = gold_ctx_with_minerals(&facts(0, 0), TaxRate::new(2).unwrap(), 7, false, &market);
    assert_eq!(rules.stat(GOLD_TAX, &ctx), Fx::from_int(10));
}

fn plain_worker_default() -> Bonus {
    Bonus {
        content: ContentId(7),
        value: 2,
    }
}
