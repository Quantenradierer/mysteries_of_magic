//! T-032: city food, maximum size and growth as stats with explain traces (ECO-05, CTY-03, CTY-04).
//! The formulas are checked here with literal constants; the acceptance tests read the same
//! numbers from test content (mysteries-scenarios).

use mysteries_rules::{ContentId, I18nKey, Rules, StatId};
use mysteries_rules_core::catchment::Reading;
use mysteries_rules_core::city::{
    define_city_stats, Bonus, CityConstants, CityFacts, FOOD_NET, FOOD_PRODUCED, FOOD_UPKEEP,
    GROWTH, MAX_SIZE,
};
use mysteries_std::fixed::Fx;

const RACE: ContentId = ContentId(100);
const GRANARY: ContentId = ContentId(101);

fn constants() -> CityConstants {
    CityConstants {
        farmer_food: 2,
        citizen_food: 1,
        unit_food: 1,
        max_size: 25,
        growth_scale: 10,
        room_divisor: 2,
    }
}

fn rules() -> Rules {
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &constants()).expect("city stats define once");
    rules
        .define_label(RACE, I18nKey("test:race/plainsfolk".into()))
        .unwrap();
    rules
        .define_label(GRANARY, I18nKey("test:building/granary".into()))
        .unwrap();
    rules
}

fn value(rules: &Rules, stat: StatId, facts: &CityFacts, growth: &[Bonus]) -> i64 {
    let ctx = facts.ctx(rules, &constants(), growth);
    rules
        .stat(stat, &ctx)
        .to_int(mysteries_std::fixed::Rounding::Trunc)
}

#[test]
fn food_net_is_production_minus_citizens_and_units() {
    // ECO-05: population 4, 2 farmers at 2 food, 2 normal units: 4 - 4 - 2 = -2.
    let rules = rules();
    let facts = CityFacts {
        population: 4,
        farmers: 2,
        normal_units: 2,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let ctx = facts.ctx(&rules, &constants(), &[]);
    assert_eq!(rules.stat(FOOD_PRODUCED, &ctx), Fx::from_int(4));
    assert_eq!(rules.stat(FOOD_UPKEEP, &ctx), Fx::from_int(6));
    assert_eq!(rules.stat(FOOD_NET, &ctx), Fx::from_int(-2));
}

#[test]
fn food_explain_lists_every_source() {
    let rules = rules();
    let facts = CityFacts {
        population: 4,
        farmers: 2,
        normal_units: 2,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let ctx = facts.ctx(&rules, &constants(), &[]);
    let net = rules.explain(FOOD_NET, &ctx);
    let labels: Vec<&str> = net.steps.iter().map(|s| s.label.0.as_str()).collect();
    for want in [
        "core:city.farmers",
        "core:city.citizens",
        "core:city.unit-food",
    ] {
        assert!(labels.contains(&want), "no step for {want} in {labels:?}");
    }
    assert_eq!(net.value, Fx::from_int(-2).0);
}

#[test]
fn max_size_is_the_catchment_half_food_capped_at_the_constant() {
    let rules = rules();
    let facts = |half, special| CityFacts {
        population: 1,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: half,
        special_size: special,
        rebels: 0,
    };
    assert_eq!(value(&rules, MAX_SIZE, &facts(15, 0), &[]), 15);
    assert_eq!(value(&rules, MAX_SIZE, &facts(40, 0), &[]), 25);
    // A special's size bonus adds to the catchment's food, under the same cap (T-442: no test
    // had a special in the city facts, so dropping the term went unnoticed).
    assert_eq!(value(&rules, MAX_SIZE, &facts(15, 2), &[]), 17);
    assert_eq!(value(&rules, MAX_SIZE, &facts(24, 2), &[]), 25);
}

#[test]
fn growth_is_the_room_plus_bonuses_times_ten() {
    // AT-CTY-04 mechanic: population 5, max 15, race +2, granary +2:
    // ((15 - 5 + 1) / 2 + 2 + 2) * 10 = 90.
    let rules = rules();
    let facts = CityFacts {
        population: 5,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    let bonuses = [
        Bonus {
            content: RACE,
            value: 2,
        },
        Bonus {
            content: GRANARY,
            value: 2,
        },
    ];
    assert_eq!(value(&rules, GROWTH, &facts, &bonuses), 90);
    let ctx = facts.ctx(&rules, &constants(), &bonuses);
    let trace = rules.explain(GROWTH, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    for want in [
        "core:city.growth.room",
        "test:race/plainsfolk",
        "test:building/granary",
        "core:city.growth.scale",
    ] {
        assert!(labels.contains(&want), "no step for {want} in {labels:?}");
    }
}

#[test]
fn housing_adds_its_growth_bonus_like_any_building() {
    // T-070, AT-CTY-10: Housing's growth (3 in test content) adds 3 to the bonus sum, so growth
    // is ((15 - 5 + 1) / 2 + 3) * 10 = 80 against 50 without it.
    const HOUSING: ContentId = ContentId(102);
    let rules = rules();
    let facts = CityFacts {
        population: 5,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 15,
        special_size: 0,
        rebels: 0,
    };
    assert_eq!(value(&rules, GROWTH, &facts, &[]), 50);
    let housing = [Bonus {
        content: HOUSING,
        value: 3,
    }];
    assert_eq!(value(&rules, GROWTH, &facts, &housing), 80);
}

#[test]
fn room_rounds_down_and_can_be_negative() {
    // Population above the maximum: (10 - 12 + 1) div 2 floors to -1, so growth is -10.
    let rules = rules();
    let facts = CityFacts {
        population: 12,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 10,
        special_size: 0,
        rebels: 0,
    };
    assert_eq!(value(&rules, GROWTH, &facts, &[]), -10);
}

#[test]
fn defining_the_city_stats_twice_is_refused() {
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &constants()).unwrap();
    assert!(define_city_stats(&mut rules, &constants()).is_err());
}

#[test]
fn facts_read_from_a_new_capital() {
    // A capital from new_game: population 4, 3 farmers, two starting units on its tile. Food:
    // 3 farmers at 2 make 6; 4 citizens and 2 units eat 6; net 0.
    use mysteries_rules_core::mapgen::SliceGenerator;
    use mysteries_rules_core::setup::{new_game, CapitalSpec, NewGame};

    let spec = CapitalSpec {
        units_by_race: Default::default(),
        population: 4,
        farmers: 3,
        fortress: true,
        buildings: vec![],
        units: vec!["test:unit/spearman".into(), "test:unit/swordsman".into()],
    };
    let setup = NewGame {
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
        seed: 3,
        width: 30,
        height: 20,
        ocean: 3,
        capitals: 1,
        min_distance: 10,
        map_params: serde_json::json!({}),
        capital: spec,
    };
    let generator = SliceGenerator::new(3, vec![0, 1, 2]).expect("valid terrains");
    let state = new_game(&generator, &Rules::new(), &setup).expect("setup builds");
    let (city, _) = state.cities.iter().next().expect("a capital");
    let facts = CityFacts::read(
        &state,
        *city,
        &Reading {
            half_food: 15,
            ..Default::default()
        },
    )
    .expect("the capital has its components");
    assert_eq!(facts.population, 4);
    assert_eq!(facts.farmers, 3);
    assert_eq!(facts.normal_units, 2);
    let rules = rules();
    let ctx = facts.ctx(&rules, &constants(), &[]);
    assert_eq!(rules.stat(FOOD_NET, &ctx), Fx::ZERO);
}

#[test]
fn city_facts_ignores_summoned_hero_other_plane_and_foreign_units() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;
    use mysteries_core::units::PLANE;
    use mysteries_rules_core::mapgen::SliceGenerator;
    use mysteries_rules_core::setup::{new_game, CapitalSpec, NewGame};
    use mysteries_std::ids::WizardId;
    use mysteries_std::value::Value;

    let spec = CapitalSpec {
        units_by_race: Default::default(),
        population: 4,
        farmers: 3,
        fortress: true,
        buildings: vec![],
        units: vec!["test:unit/spearman".into()],
    };
    let setup = NewGame {
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
        seed: 3,
        width: 30,
        height: 20,
        ocean: 3,
        capitals: 1,
        min_distance: 10,
        map_params: serde_json::json!({}),
        capital: spec.clone(),
    };
    let generator = SliceGenerator::new(3, vec![0, 1, 2]).expect("valid terrains");
    let mut state = new_game(&generator, &Rules::new(), &setup).expect("setup builds");
    let (city_id, city_row) = state.cities.iter().next().expect("a capital");
    let city = *city_id;
    let (cx, cy) = (city_row.x, city_row.y);
    let owner = mysteries_core::cities::owner_of(&state, city.0);

    transact(&mut state, |tx| {
        // Summoned unit on same tile & plane: ignored.
        let mut summon_c = Components::new();
        summon_c.insert(
            mysteries_rules_core::combat::SUMMONED.into(),
            Value::Bool(true),
        );
        tx.create_unit(Unit {
            x: cx,
            y: cy,
            c: summon_c,
            owner,
            moves_left: 0,
        });
        // Hero on same tile & plane: ignored.
        let mut hero_c = Components::new();
        hero_c.insert(
            mysteries_rules_core::combat::HERO.into(),
            Value::Bool(true),
        );
        tx.create_unit(Unit {
            x: cx,
            y: cy,
            c: hero_c,
            owner,
            moves_left: 0,
        });
        // Foreign unit on same tile & plane: ignored.
        tx.create_unit(Unit {
            x: cx,
            y: cy,
            c: Components::new(),
            owner: Some(WizardId(999)),
            moves_left: 0,
        });
        // Own normal unit on plane 1 (other plane) at same (x, y): ignored.
        let mut plane_c = Components::new();
        plane_c.insert(PLANE.into(), Value::Int(1));
        tx.create_unit(Unit {
            x: cx,
            y: cy,
            c: plane_c,
            owner,
            moves_left: 0,
        });
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();

    let facts = CityFacts::read(
        &state,
        city,
        &Reading {
            half_food: 15,
            ..Default::default()
        },
    )
    .expect("the capital has its components");
    assert_eq!(
        facts.normal_units, 1,
        "only the own living unit on plane 0 counts"
    );
}
