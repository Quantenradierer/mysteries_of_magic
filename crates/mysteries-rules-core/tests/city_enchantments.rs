//! T-812, T-812a, T-812b: city enchantments, curses and globals change the city panel's numbers
//! while their rows exist, and stop when the row is removed (MAG-14). The city and its numbers are
//! those of `city_view.rs`: food 0, production 5, gold 4, growth 60 at population 4.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{Build, CityKeys, Ruleset};
use mysteries_core::state::{City, Components, Enchantment, GameState, TargetRef, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_rules_core::catchment::Landscape;

/// Every map square is terrain code 0 at 1.5 food: the old fixed half-food of 15.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}
use mysteries_rules_core::city_view::city_numbers;
use mysteries_rules_core::phase::CityContent;
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_std::ids::{CityId, EnchId, WizardId};
use mysteries_std::value::Value;

const SPEARMAN: &str = "test:unit/spearman";

fn content() -> CityContent {
    let values: BTreeMap<String, i64> = [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
        ("taxUnrest0", 0),
        ("taxUnrest1", 10),
        ("taxUnrest2", 20),
        ("taxUnrest3", 30),
        ("taxUnrest4", 45),
        ("taxUnrest5", 60),
        ("taxUnrest6", 75),
        ("rebelRounding", 0),
        ("outpostCityHouses", 10),
        ("outpostGrowthDie", 3),
        ("outpostShrinkChance", 5),
        ("outpostStreamOfLife", 10),
        ("outpostGaiasBlessing", 20),
        ("outpostChaosRift", 10),
        ("outpostFamine", 10),
        ("outpostPestilence", 10),
        ("outpostEvilPresence", 5),
        ("outpostShrinkDie", 2),
        ("unitTableLimit", 1000),
        ("unitRefuseHuman", 980),
        ("unitRefuseAi", 950),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    CityContent::new(&values, Vec::new(), landscape()).unwrap()
}

/// A state with one city of population 4 and 2 farmers, owned by wizard 1 (or no one), building
/// a spearman with a stock of 3.
fn game(owner: Option<i64>) -> (GameState, CityId) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        builds: BTreeMap::from([(
            SPEARMAN.to_string(),
            Build {
                cost: 4,
                unit: true,
                requires: Vec::new(),
                ..Default::default()
            },
        )]),
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    };
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(POPULATION.into(), Value::Int(4));
        c.insert(FARMERS.into(), Value::Int(2));
        c.insert(BUILDINGS.into(), Value::List(Vec::new()));
        c.insert(STOCK.into(), Value::Int(3));
        c.insert(BUILD.into(), Value::Text(SPEARMAN.into()));
        if let Some(owner) = owner {
            c.insert(OWNER.into(), Value::Int(owner));
        }
        Ok::<u32, Reject>(tx.create_city(City { x: 3, y: 4, c }))
    })
    .unwrap();
    (s, CityId(city))
}

fn rules(s: &mut GameState) {
    let table: &[(&str, &[(&str, i64)])] = &[
        ("t:prosperity", &[("city:goldPct", 100)]),
        ("t:inspirations", &[("city:productionPct", 100)]),
        ("t:stream", &[("city:growthMulPct", 200)]),
        ("t:dark", &[("city:growthModPct", -25), ("city:rebels", 1)]),
        ("t:gaia", &[("city:terrainFoodPct", 50)]),
        (
            "t:famine",
            &[
                ("city:farmerFoodMulPct", 50),
                ("city:terrainFoodMulPct", 50),
                ("city:rebelPct", 25),
            ],
        ),
        ("t:cursed", &[("city:productionHalve", 1)]),
        ("t:armageddon", &[("global:rebelsRival", 2)]),
        ("t:justcause", &[("global:rebelsOwn", -1)]),
    ];
    s.ruleset_mut().enchant_rules = table
        .iter()
        .map(|(r, list)| {
            (
                r.to_string(),
                list.iter().map(|(k, v)| (k.to_string(), *v)).collect(),
            )
        })
        .collect();
}

fn cast(s: &mut GameState, record: &str, target: TargetRef, caster: u32) -> EnchId {
    transact(s, |tx| {
        Ok::<EnchId, Reject>(tx.create_enchantment(Enchantment {
            target,
            caster: WizardId(caster),
            record: record.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

fn cancel(s: &mut GameState, id: EnchId) {
    transact(s, |tx| {
        mysteries_core::enchant::remove(tx, id, false);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn numbers(s: &GameState, city: CityId) -> mysteries_rules_core::city_view::CityNumbers {
    city_numbers(s, city, &content()).unwrap()
}

#[test]
fn prosperity_and_inspirations_double_gold_and_production_until_cancelled() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    let a = cast(&mut s, "t:prosperity", TargetRef::City(city), 1);
    let b = cast(&mut s, "t:inspirations", TargetRef::City(city), 1);
    let n = numbers(&s, city);
    assert_eq!((n.gold, n.production), (8, 10));
    cancel(&mut s, a);
    cancel(&mut s, b);
    let n = numbers(&s, city);
    assert_eq!((n.gold, n.production), (4, 5));
}

#[test]
fn spring_of_life_doubles_growth_and_dark_rituals_slows_it_and_adds_a_rebel() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    let a = cast(&mut s, "t:stream", TargetRef::City(city), 1);
    assert_eq!(numbers(&s, city).growth, 120);
    cancel(&mut s, a);
    cast(&mut s, "t:dark", TargetRef::City(city), 1);
    let n = numbers(&s, city);
    assert_eq!(n.growth, 45);
    assert_eq!(n.rebels, 1);
    assert_eq!(n.gold, 3, "the rebel pays no tax");
}

#[test]
fn gaias_blessing_raises_the_terrain_food_and_so_the_growth_room() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    cast(&mut s, "t:gaia", TargetRef::City(city), 1);
    // Half food 15 becomes 22: room (22 - 4 + 1) / 2 = 9 points, times 10.
    assert_eq!(numbers(&s, city).growth, 90);
}

#[test]
fn famine_halves_farmer_food_and_adds_unrest() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    cast(&mut s, "t:famine", TargetRef::City(city), 2);
    let n = numbers(&s, city);
    assert_eq!(n.food, -2, "two farmers make 2 instead of 4");
    assert_eq!(n.rebels, 1, "25% of 4 citizens");
}

#[test]
fn cursed_lands_halves_production_rounding_up() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    cast(&mut s, "t:cursed", TargetRef::City(city), 2);
    assert_eq!(numbers(&s, city).production, 3, "5 halves to 3");
}

#[test]
fn a_rivals_armageddon_adds_rebels_and_righteous_cause_removes_one_in_own_cities() {
    let (mut s, city) = game(Some(1));
    rules(&mut s);
    cast(&mut s, "t:armageddon", TargetRef::World, 2);
    assert_eq!(numbers(&s, city).rebels, 2);
    let own = cast(&mut s, "t:armageddon", TargetRef::World, 1);
    cancel(&mut s, own);
    let (mut s2, city2) = game(Some(1));
    rules(&mut s2);
    cast(&mut s2, "t:justcause", TargetRef::World, 1);
    assert_eq!(numbers(&s2, city2).rebels, 0, "never below zero");
}

fn turn(s: &mut GameState) {
    transact(s, |tx| {
        mysteries_rules_core::enchant_turn::run(tx, &content()).map_err(|_| Reject::Overflow)
    })
    .unwrap();
}

#[test]
fn pestilence_costs_population_over_the_turns_and_a_clean_city_loses_none() {
    let (mut s, city) = game(Some(1));
    s.ruleset_mut().enchant_rules =
        [("t:pest".to_string(), vec![("city:popLoss".to_string(), 10)])]
            .into_iter()
            .collect();
    let pop = |s: &GameState| numbers(s, city).population;
    for _ in 0..5 {
        turn(&mut s);
    }
    assert_eq!(pop(&s), 4, "no enchantment, no loss");
    cast(&mut s, "t:pest", TargetRef::City(city), 2);
    for _ in 0..40 {
        turn(&mut s);
    }
    assert!(pop(&s) < 4, "a d10 below the population takes a citizen");
    assert!(pop(&s) >= 1);
}

#[test]
fn consecration_removes_rival_curses_and_keeps_own_enchantments() {
    let (mut s, city) = game(Some(1));
    s.ruleset_mut().enchant_rules = [
        ("t:cons".to_string(), vec![("city:cleanse".to_string(), 1)]),
        ("t:curse".to_string(), vec![("city:rebels".to_string(), 1)]),
    ]
    .into_iter()
    .collect();
    cast(&mut s, "t:cons", TargetRef::City(city), 1);
    cast(&mut s, "t:curse", TargetRef::City(city), 2);
    cast(&mut s, "t:curse", TargetRef::City(city), 1);
    turn(&mut s);
    let left: Vec<u32> = s.enchantments.iter().map(|(_, e)| e.caster.0).collect();
    assert_eq!(left, vec![1, 1], "the rival's curse is gone");
}

#[test]
fn a_warp_node_enchantment_warps_the_site_until_removed() {
    let (mut s, _) = game(Some(1));
    s.ruleset_mut().enchant_rules = [("t:warp".to_string(), vec![("node:warp".to_string(), 1)])]
        .into_iter()
        .collect();
    let (site, _) = transact(&mut s, |tx| {
        tx.create_site(mysteries_core::state::Site {
            x: 1,
            y: 1,
            plane: 0,
            portal_to: None,
            c: Components::new(),
        })
    })
    .unwrap();
    let id = site;
    let row = s.sites.get(&id).unwrap().clone();
    assert!(!mysteries_core::node::is_warped(&s, id, &row));
    let e = cast(&mut s, "t:warp", TargetRef::Site(id), 2);
    assert!(mysteries_core::node::is_warped(&s, id, &row));
    cancel(&mut s, e);
    assert!(!mysteries_core::node::is_warped(&s, id, &row));
}

/// Doom Mastery (T-812c): a normal unit built in the caster's city gains Chaos Channels (the
/// Demon Skin mutation); a rival's city and a cancelled enchantment give nothing.
#[test]
fn doom_mastery_gives_units_built_in_the_casters_cities_chaos_channels() {
    use mysteries_rules_core::combat_effects::DEMON_SKIN_KEY;
    for (cast_by, expect) in [(Some(1), true), (Some(2), false), (None, false)] {
        let (mut s, _city) = game(Some(1));
        s.ruleset_mut().enchant_rules = [(
            "t:doom".to_string(),
            vec![("global:doomMastery".to_string(), 1)],
        )]
        .into_iter()
        .collect();
        if let Some(caster) = cast_by {
            cast(&mut s, "t:doom", TargetRef::World, caster);
        }
        mysteries_rules_core::phase::install_city_phases(&mut s, content());
        let cities = s
            .phase_rules()
            .get(mysteries_rules_core::phase::CITIES)
            .expect("the cities phase is installed");
        for _ in 0..4 {
            if s.units.iter().next().is_none() {
                transact(&mut s, |tx| cities(tx)).unwrap();
            }
        }
        let unit = s
            .units
            .iter()
            .next()
            .map(|(_, u)| u.clone())
            .expect("a unit is built");
        assert_eq!(
            unit.c.get(DEMON_SKIN_KEY) == Some(&Value::Bool(true)),
            expect,
            "cast by {cast_by:?}"
        );
    }
}

#[test]
fn spring_of_life_removes_city_unrest() {
    let (mut s, city) = game(None);
    s.ruleset_mut().enchant_rules = [(
        "t:stream".to_string(),
        vec![
            ("city:growthMulPct".to_string(), 200),
            ("city:noUnrest".to_string(), 1),
        ],
    )]
    .into_iter()
    .collect();
    let owner = transact(&mut s, |tx| {
        let mut options = BTreeMap::new();
        options.insert(
            mysteries_rules_core::economy::TAX_OPTION.to_string(),
            mysteries_core::options::OptionValue::Int(6),
        );
        let w = tx.create_wizard(mysteries_core::state::Wizard {
            gold: 0,
            power: 0,
            mana: 0,
            research: 0,
            skill_points: 0,
            split: Default::default(),
            seat: mysteries_std::ids::SeatId(0),
            rule_profile: mysteries_core::state::RuleProfile::Human,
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
        });
        let mut c = tx.state().cities.get(&city).unwrap().c.clone();
        c.insert(OWNER.into(), Value::Int(i64::from(w.0)));
        mysteries_core::state::CityWriter::new(tx, city).set_c(c);
        Ok::<_, Reject>(w)
    })
    .unwrap()
    .0;
    // 75% of 4 citizens = 3 rebels at 6 half-gold tax.
    assert_eq!(numbers(&s, city).rebels, 3);
    cast(&mut s, "t:stream", TargetRef::City(city), owner.0);
    assert_eq!(
        numbers(&s, city).rebels,
        0,
        "Spring of Life removes all unrest"
    );
    let c = content();
    let ctx = mysteries_rules_core::city_view::city_ctx(&s, city, &c).unwrap();
    let trace = c
        .rules
        .explain(mysteries_rules_core::rebels::REBELS, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .any(|step| step.label.0 == "core:city.enchantment"),
        "explain trace should include enchantment relief: {:?}",
        trace.steps
    );
}

#[test]
fn destroying_city_cleans_up_city_enchantments_and_upkeep() {
    let mut s = GameState::new(9, 10, 10);
    let (caster, city) = transact(&mut s, |tx| {
        let w = tx.create_wizard(mysteries_core::state::Wizard {
            gold: 0,
            power: 0,
            mana: 0,
            research: 0,
            skill_points: 0,
            split: Default::default(),
            seat: mysteries_std::ids::SeatId(0),
            rule_profile: mysteries_core::state::RuleProfile::Human,
            options: Default::default(),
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
        });
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w.0)));
        c.insert(POPULATION.into(), Value::Int(1));
        let city = mysteries_std::ids::CityId(tx.create_city(City { x: 2, y: 2, c }));
        Ok::<_, Reject>((w, city))
    })
    .unwrap()
    .0;
    transact(&mut s, |tx| {
        tx.create_enchantment(mysteries_core::state::Enchantment {
            target: TargetRef::City(city),
            caster,
            record: "t:stream".into(),
            upkeep: 8,
            cost: 100,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert_eq!(mysteries_core::enchant::mana_upkeep(&s, caster), 8);

    transact(&mut s, |tx| {
        mysteries_core::conquest::destroy_city(tx, city);
        Ok::<_, Reject>(())
    })
    .unwrap();
    assert!(!s.cities.contains(&city));
    assert!(s.enchantments.is_empty());
    assert_eq!(mysteries_core::enchant::mana_upkeep(&s, caster), 0);
}
