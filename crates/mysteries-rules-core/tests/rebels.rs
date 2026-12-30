//! T-065: rebels, their relief and the tax unrest table (CTY-07, CTY-08, ECO-02; design to
//! design). The acceptance tests read the same numbers from test content in mysteries-scenarios.

use mysteries_rules::{ContentId, I18nKey, Rules};
use mysteries_rules_core::city::{define_city_stats, Bonus, CityConstants, CityFacts};
use mysteries_rules_core::economy::{
    define_economy_stats, gold_ctx, production_ctx, EconomyConstants, TaxRate,
    DEFAULT_CITY_GOLD_CAP, GOLD_TAX, PRODUCTION,
};
use mysteries_rules_core::rebels::{
    define_rebel_stat, rebels_count, rebels_ctx, RebelInputs, GARRISON, RACIAL_TENSION, REBELS,
    TAX_UNREST,
};
use mysteries_std::fixed::{Fx, Rounding};

const HILLFOLK: ContentId = ContentId(100);
const SHRINE: ContentId = ContentId(101);
const FAMINE: ContentId = ContentId(102);
const PESTILENCE: ContentId = ContentId(103);

fn economy(rounding: Rounding) -> EconomyConstants {
    EconomyConstants {
        worker_production: 2,
        farmer_production_tenths: 5,
        default_tax_half_gold: 2,
        tax_unrest: [0, 10, 20, 30, 45, 60, 75]
            .into_iter()
            .enumerate()
            .map(|(step, pct)| (step as i64, pct))
            .collect(),
        rebel_rounding: rounding,
    }
}

fn rules(rounding: Rounding) -> Rules {
    let mut rules = Rules::new();
    let city = CityConstants {
        farmer_food: 2,
        citizen_food: 1,
        unit_food: 1,
        max_size: 25,
        growth_scale: 10,
        room_divisor: 2,
    };
    define_city_stats(&mut rules, &city).expect("city stats define once");
    define_economy_stats(&mut rules, DEFAULT_CITY_GOLD_CAP).expect("economy stats define once");
    define_rebel_stat(&mut rules, rounding).expect("rebel stat defines once");
    for (content, key) in [
        (HILLFOLK, "test:race/hillfolk"),
        (SHRINE, "test:building/shrine"),
        (FAMINE, "test:enchantment/famine"),
        (PESTILENCE, "test:enchantment/pestilence"),
    ] {
        rules
            .define_label(content, I18nKey(key.into()))
            .expect("one label per source");
    }
    rules
}

fn facts(population: u32, normal_units: u32) -> CityFacts {
    CityFacts {
        population,
        farmers: 0,
        normal_units,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    }
}

/// Rebels of a city at `half_gold` tax, with `racial` percent racial tension.
fn count(rules: &Rules, c: &EconomyConstants, f: &CityFacts, input: RebelInputs) -> u32 {
    let ctx = rebels_ctx(f, c, &input);
    rebels_count(rules, &ctx)
}

fn at_rate(half_gold: i64) -> RebelInputs {
    RebelInputs {
        rate: TaxRate::new(half_gold),
        ..RebelInputs::default()
    }
}

#[test]
fn each_tax_step_adds_the_unrest_of_the_table() {
    // AT-ECO-02 mechanic: steps of 0.5 gold from 0 to 3 give 0, 10, 20, 30, 45, 60 and 75 percent
    // of the citizens. 200 citizens make the percentage exactly.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let f = facts(200, 0);
    let got: Vec<u32> = (0..=6).map(|s| count(&rules, &c, &f, at_rate(s))).collect();
    assert_eq!(got, vec![0, 20, 40, 60, 90, 120, 150]);
    // Read as a share of the citizens, the table comes back exactly.
    let pct: Vec<u32> = got.iter().map(|n| n * 100 / 200).collect();
    assert_eq!(pct, vec![0, 10, 20, 30, 45, 60, 75]);
}

#[test]
fn tax_and_racial_tension_add_to_fifty_percent() {
    // AT-CTY-07 mechanic: tax 1.5 gold (step 3, 30%) under a 20% racial tension is 50% of 10.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let input = RebelInputs {
        racial_pct: 20,
        ..at_rate(3)
    };
    let ctx = rebels_ctx(&facts(10, 0), &c, &input);
    assert_eq!(rebels_count(&rules, &ctx), 5);
    let trace = rules.explain(REBELS, &ctx);
    for id in [TAX_UNREST, RACIAL_TENSION] {
        assert!(
            trace.steps.iter().any(|s| s.label.0 == label_of(id)),
            "no step for {id:?}"
        );
    }
}

fn label_of(id: ContentId) -> &'static str {
    match id {
        TAX_UNREST => "core:city.tax-unrest",
        RACIAL_TENSION => "core:city.racial-tension",
        GARRISON => "core:city.garrison",
        SHRINE => "test:building/shrine",
        _ => "",
    }
}

#[test]
fn a_shrine_and_two_garrisoned_units_each_remove_one_rebel() {
    // AT-CTY-08 mechanic: 5 rebels; a shrine removes 1 and 2 units remove 1: 3 left. The explain
    // shows the shrine and the garrison.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let input = RebelInputs {
        racial_pct: 20,
        relief: vec![Bonus {
            content: SHRINE,
            value: 1,
        }],
        ..at_rate(3)
    };
    let f = facts(10, 2);
    let ctx = rebels_ctx(&f, &c, &input);
    assert_eq!(rebels_count(&rules, &ctx), 3);
    let trace = rules.explain(REBELS, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"test:building/shrine"), "{labels:?}");
    assert!(labels.contains(&"core:city.garrison"), "{labels:?}");
}

#[test]
fn garrison_counts_only_while_relief_is_below_the_rebels() {
    // One rebel and a shrine: the shrine covers it, so two garrisoned units remove nothing more.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let input = RebelInputs {
        relief: vec![Bonus {
            content: SHRINE,
            value: 1,
        }],
        ..at_rate(1)
    };
    let f = facts(10, 2);
    let ctx = rebels_ctx(&f, &c, &input);
    assert_eq!(rebels_count(&rules, &ctx), 0);
    let trace = rules.explain(REBELS, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .all(|s| s.label.0 != "core:city.garrison"),
        "the garrison does not relieve a rebel the shrine already removed"
    );
}

#[test]
fn rebels_never_fall_below_zero() {
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let input = RebelInputs {
        flat: vec![Bonus {
            content: PESTILENCE,
            value: -3,
        }],
        relief: vec![Bonus {
            content: SHRINE,
            value: 4,
        }],
        ..at_rate(0)
    };
    assert_eq!(count(&rules, &c, &facts(2, 4), input), 0);
}

#[test]
fn enchantment_percentages_and_flat_rebels_join_the_total() {
    // Famine +25% unrest on a 0-gold tax: 25% of 10 is 2.5, down to 2. Pestilence +2 flat: 4.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let input = RebelInputs {
        unrest_pct: vec![Bonus {
            content: FAMINE,
            value: 25,
        }],
        flat: vec![Bonus {
            content: PESTILENCE,
            value: 2,
        }],
        ..at_rate(0)
    };
    let ctx = rebels_ctx(&facts(10, 0), &c, &input);
    assert_eq!(rebels_count(&rules, &ctx), 4);
    // Without the flat rebels the 2.5 rounds down to 2 once, not 2.5 + 2 rounded again.
    let only_famine = RebelInputs {
        unrest_pct: vec![Bonus {
            content: FAMINE,
            value: 25,
        }],
        ..at_rate(0)
    };
    assert_eq!(count(&rules, &c, &facts(10, 0), only_famine), 2);
}

#[test]
fn the_rebel_rounding_comes_from_data() {
    // 25% of 10 citizens is 2.5: down gives 2, up gives 3 (rebelRounding 2).
    let input = RebelInputs {
        unrest_pct: vec![Bonus {
            content: FAMINE,
            value: 25,
        }],
        ..at_rate(0)
    };
    let down = economy(Rounding::Trunc);
    let up = economy(Rounding::Ceil);
    assert_eq!(
        count(&rules(Rounding::Trunc), &down, &facts(10, 0), input.clone()),
        2
    );
    assert_eq!(count(&rules(Rounding::Ceil), &up, &facts(10, 0), input), 3);
}

#[test]
fn rebels_do_not_work_and_do_not_pay_tax() {
    // Five citizens at 3 production each make 15 for the workers alone. Two of them are rebels:
    // three workers at 2 make 6, and the rebels' 2 citizens pay no tax at 1 gold.
    let c = economy(Rounding::Trunc);
    let rules = rules(Rounding::Trunc);
    let mut f = facts(5, 0);
    f.rebels = 2;
    let worker = Bonus {
        content: ContentId(7),
        value: 2,
    };
    let production = rules.stat(PRODUCTION, &production_ctx(&f, &c, worker, &[]));
    assert_eq!(production, Fx::from_int(6));
    let tax = gold_ctx(&f, TaxRate::new(2).unwrap(), &[]);
    assert_eq!(rules.stat(GOLD_TAX, &tax), Fx::from_int(3));
}
