//! T-142: the remaining city economy terms (CTY-10, ECO-01; design): the race's worker rate and
//! the Dwarves' doubled gold, the terrain production percentages, Trade Goods gold after the
//! percentages, the trade cap before the buildings, and the 255 gold cap. Each number is worked
//! out here on hand-made states, through the panel the cities and gold phases share.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{City, Components, GameState, BUILD, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::Reject;
use mysteries_map::LayerKey;
use mysteries_rules::StatCtx;
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::city::{Bonus, CityFacts};
use mysteries_rules_core::city_view::{city_ctx, city_numbers};
use mysteries_rules_core::economy::{
    capped_trade, gold_ctx, mineral_gold_for, trade_goods_gold, Mineral, TaxRate, GOLD_TAX,
    GOLD_TOTAL, TRADE,
};
use mysteries_rules_core::phase::{BuildingBonus, CityContent, RaceTrait};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK};
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::CityId;
use mysteries_std::value::Value;

const GEMS: u8 = 1;
const MOUNTAIN: u8 = 2;
const GUILD: &str = "test:building/miners-guild";
const MARKET: &str = "test:building/market";
const TRADE_BUILD: &str = "test:build/trade-goods";
const DWARF: &str = "test:race/dwarf";
const HUMAN: &str = "test:race/human";

fn values() -> BTreeMap<String, i64> {
    [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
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
    .collect()
}

fn building(id: &str, index: u32) -> BuildingBonus {
    BuildingBonus {
        id: id.into(),
        content: mysteries_rules_core::city::content_source(index),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        trade_goods: false,
        special_pct: 0,
        power: 0,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    }
}

/// The content: a Miners' Guild (+50% specials), a Marketplace (+50% gold), and the Trade Goods
/// build. Dwarves are the race with the doubled gold and a rate of 3.
fn content() -> CityContent {
    content_from(values())
}

/// The city content with `values` as its `ruleConstants`, so a test can add a key.
fn content_from(values: BTreeMap<String, i64>) -> CityContent {
    let mut guild = building(GUILD, 0);
    guild.special_pct = 50;
    let mut market = building(MARKET, 1);
    market.gold_pct = 50;
    let mut trade = building(TRADE_BUILD, 2);
    trade.trade_goods = true;
    let mut land = Landscape::default();
    land.food_tenths.insert(0, 15);
    land.production_pct.insert(MOUNTAIN, 5);
    land.specials.insert(
        GEMS,
        mysteries_rules_core::catchment::SpecialYield {
            gold: 5,
            max_size: 0,
            weapon_grade: 0,
            outpost_growth: 0,
            power: 0,
            unit_cost_pct: 0,
        },
    );
    let races = [
        (
            DWARF,
            RaceTrait {
                production: Some(3),
                double_gold: true,
                outpost_growth: 0,
                trade_gold: 0,
                growth: 0,
            },
        ),
        (
            HUMAN,
            RaceTrait {
                production: None,
                double_gold: false,
                outpost_growth: 0,
                trade_gold: 0,
                growth: 0,
            },
        ),
    ]
    .into_iter()
    .map(|(id, t)| (id.to_string(), t))
    .collect();
    CityContent::new(&values, vec![guild, market, trade], land)
        .unwrap()
        .with_races(races)
}

/// A state with one city per position, all owned by wizard 1, each with `population` citizens,
/// `farmers` farmers, the race, the buildings and an optional build.
struct Spec<'a> {
    population: i64,
    farmers: i64,
    race: &'a str,
    buildings: &'a [&'a str],
    build: Option<&'a str>,
}

fn game(at: &[(u16, u16)], spec: &Spec) -> (GameState, Vec<CityId>) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        city_keys: CityKeys {
            population: POPULATION.into(),
            farmers: FARMERS.into(),
            buildings: BUILDINGS.into(),
            build: BUILD.into(),
            ..Default::default()
        },
        ..Ruleset::default()
    };
    let ids = at
        .iter()
        .map(|&(x, y)| {
            let (id, _) = transact(&mut s, |tx| {
                let mut c = Components::new();
                c.insert(POPULATION.into(), Value::Int(spec.population));
                c.insert(FARMERS.into(), Value::Int(spec.farmers));
                let list = spec
                    .buildings
                    .iter()
                    .map(|b| Value::Text((*b).into()))
                    .collect();
                c.insert(BUILDINGS.into(), Value::List(list));
                c.insert(STOCK.into(), Value::Int(0));
                c.insert(OWNER.into(), Value::Int(1));
                c.insert(RACE_KEY.into(), Value::Text(spec.race.into()));
                if let Some(build) = spec.build {
                    c.insert(BUILD.into(), Value::Text(build.into()));
                }
                Ok::<u32, Reject>(tx.create_city(City { x, y, c }))
            })
            .unwrap();
            CityId(id)
        })
        .collect();
    (s, ids)
}

fn index(s: &GameState, x: u16, y: u16) -> u32 {
    s.map
        .index(mysteries_map::TileRef { plane: 0, x, y })
        .unwrap()
}

fn dwarves(population: i64, farmers: i64) -> Spec<'static> {
    Spec {
        population,
        farmers,
        race: DWARF,
        buildings: &[],
        build: None,
    }
}

/// The source of the Marketplace's percentage in the direct gold calls (no city content).
const MARKET_SOURCE: mysteries_rules::ContentId = mysteries_rules::ContentId(40);

fn plain(pop: i64, farmers: i64) -> Spec<'static> {
    Spec {
        population: pop,
        farmers,
        race: HUMAN,
        buildings: &[],
        build: None,
    }
}

#[test]
fn a_dwarf_city_works_at_three_and_its_tax_doubles_before_the_percentages() {
    // Four citizens, two farmers, the Dwarves' rate 3: 2 workers make 6, the farmers 1: 7 points.
    // The tax is 4 gold at 1 gold a citizen, doubled to 8 by the Dwarves.
    let c = content();
    let (s, ids) = game(&[(10, 10)], &dwarves(4, 2));
    let n = city_numbers(&s, ids[0], &c).expect("the city");
    assert_eq!(n.production, 7);
    assert_eq!(n.gold, 8);

    // The same city with the default race: 2 workers at 2 make 4, plus 1 is 5; the tax is 4.
    let (s, ids) = game(&[(10, 10)], &plain(4, 2));
    let n = city_numbers(&s, ids[0], &c).expect("the city");
    assert_eq!(n.production, 5);
    assert_eq!(n.gold, 4);
}

#[test]
fn the_dwarves_double_before_the_marketplace_and_show_it_as_a_source() {
    // Tax 4 doubles to 8 before the percentages; the Marketplace then adds half of 8: 12. The
    // doubling shows as its own source in the explain of the tax.
    let c = content();
    let spec = Spec {
        buildings: &[MARKET],
        ..dwarves(4, 2)
    };
    let (s, ids) = game(&[(10, 10)], &spec);
    assert_eq!(city_numbers(&s, ids[0], &c).expect("the city").gold, 12);
    let ctx: StatCtx = city_ctx(&s, ids[0], &c).expect("the city");
    let trace = c
        .rules
        .explain(mysteries_rules_core::economy::GOLD_TAX, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"core:city.dwarves"), "{labels:?}");
}

#[test]
fn the_dwarves_double_mineral_gold_per_square_before_the_guild() {
    // Gems give 5; a Dwarf city doubles them to 10 and a Miners' Guild makes 15. The tax is 4.
    let c = content();
    let (mut s, ids) = game(&[(10, 10)], &dwarves(4, 2));
    s.map
        .write(LayerKey::Special, index(&s, 10, 11), u32::from(GEMS))
        .unwrap();
    // Tax 4 doubles to 8 for the Dwarves, and the doubled gems add 10: 18.
    assert_eq!(city_numbers(&s, ids[0], &c).expect("the city").gold, 8 + 10);
    let gems = [Mineral {
        gold: 5,
        shared: false,
    }];
    assert_eq!(mineral_gold_for(&gems, 50, true), 15);
    let shared = [Mineral {
        gold: 5,
        shared: true,
    }];
    assert_eq!(
        mineral_gold_for(&shared, 50, true),
        7,
        "10 × 3 / 2 = 15, halved to 7"
    );
}

#[test]
fn a_mountain_square_adds_five_percent_of_production_and_a_shared_one_adds_two() {
    // Forty citizens at the default tax of 1 gold have 20% unrest: 8 rebels, so 32 workers make
    // 64 points. A mountain in the catchment adds 5%: 64 × 1.05 = 67.2, so 67.
    let c = content();
    let (mut s, ids) = game(&[(10, 10)], &plain(40, 0));
    assert_eq!(
        city_numbers(&s, ids[0], &c).expect("the city").production,
        64
    );
    s.map
        .write(LayerKey::Terrain, index(&s, 10, 11), u32::from(MOUNTAIN))
        .unwrap();
    assert_eq!(
        city_numbers(&s, ids[0], &c).expect("the city").production,
        67
    );

    // Two cities one square apart share the mountain: half of 5 rounded down is 2, so 64 × 1.02
    // = 65.28, which is 65.
    let (mut s, ids) = game(&[(10, 10), (11, 10)], &plain(40, 0));
    s.map
        .write(LayerKey::Terrain, index(&s, 10, 11), u32::from(MOUNTAIN))
        .unwrap();
    assert_eq!(
        city_numbers(&s, ids[0], &c).expect("the city").production,
        65
    );
}

#[test]
fn trade_goods_add_half_the_production_after_the_marketplace_unmodified() {
    // The city builds Trade Goods: production 20 (ten workers) is not stocked; it adds 10 gold
    // after the Marketplace. The tax is 10 gold, the Marketplace makes it 15, so the total is 25.
    let c = content();
    let spec = Spec {
        population: 10,
        farmers: 0,
        race: HUMAN,
        buildings: &[MARKET],
        build: Some(TRADE_BUILD),
    };
    let (s, ids) = game(&[(10, 10)], &spec);
    let n = city_numbers(&s, ids[0], &c).expect("the city");
    assert_eq!(n.gold, 20);
    let ctx = city_ctx(&s, ids[0], &c).expect("the city");
    let trace = c.rules.explain(GOLD_TOTAL, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"core:city.trade-goods"), "{labels:?}");
    assert_eq!(trade_goods_gold(21, 50), 10, "21 / 2 rounds down");
    assert_eq!(trade_goods_gold(20, 50), 10);
}

#[test]
fn the_trade_percent_is_capped_at_three_times_the_population_before_the_buildings() {
    // Population 10 caps trade at 30%. With the Marketplace's 50% the tax of 10 is 10 × 1.8 = 18.
    let sourced = |value| Bonus {
        content: TRADE,
        value,
    };
    assert_eq!(capped_trade(10, 3, &[sourced(100)]).unwrap().value, 30);
    assert_eq!(
        capped_trade(10, 3, &[sourced(5), sourced(7)])
            .unwrap()
            .value,
        12
    );
    assert!(capped_trade(10, 3, &[]).is_none());
    let c = content();
    let market = Bonus {
        content: MARKET_SOURCE,
        value: 50,
    };
    let facts = CityFacts {
        population: 10,
        farmers: 0,
        normal_units: 0,
        catchment_half_food: 0,
        special_size: 0,
        rebels: 0,
    };
    let pct = [capped_trade(10, 3, &[sourced(100)]).unwrap(), market];
    let ctx = gold_ctx(&facts, TaxRate::new(2).unwrap(), &pct);
    assert_eq!(c.rules.stat(GOLD_TAX, &ctx).to_int(Rounding::Trunc), 18);
}

#[test]
fn the_city_gold_is_capped_at_255_after_the_dwarves_double() {
    // 300 citizens with 20% unrest pay 240 gold, under the cap; the Dwarves double that to 480,
    // which the cap holds at 255.
    let c = content();
    let (s, ids) = game(&[(10, 10)], &plain(300, 0));
    assert_eq!(city_numbers(&s, ids[0], &c).expect("the city").gold, 240);
    let (s, ids) = game(&[(10, 10)], &dwarves(300, 0));
    assert_eq!(city_numbers(&s, ids[0], &c).expect("the city").gold, 255);
}

/// The content with the food-to-gold rate set (ECO-01, design).
fn content_with_food_rate(per_gold: i64) -> CityContent {
    let mut v = values();
    v.insert("foodSurplusPerGold".to_string(), per_gold);
    content_from(v)
}

#[test]
fn two_cities_with_food_surplus_three_each_pay_two_gold_not_three() {
    // Three farmers make 6 food; three citizens eat 3, so each city has a surplus of 3. Rounded
    // down per city, 3 / 2 is 1 for each city: two gold in all. Pooled, 6 / 2 would be three.
    let with = content_with_food_rate(2);
    let without = content();
    let spec = plain(3, 3);
    let (s, ids) = game(&[(10, 10), (30, 30)], &spec);
    let gold = |c: &CityContent| -> i64 {
        ids.iter()
            .map(|id| city_numbers(&s, *id, c).expect("the city").gold)
            .sum()
    };
    assert_eq!(gold(&with) - gold(&without), 2);
}

#[test]
fn a_food_surplus_of_five_pays_two_gold_at_two_food_per_gold() {
    // Five farmers make 10 food; five citizens eat 5: a surplus of 5, which pays 5 / 2 = 2 gold.
    // (T-442: with a surplus of 3, a rate of 2 and of 3 both pay 1, so the test above cannot tell
    // the rate apart.)
    let spec = plain(5, 5);
    let (s, ids) = game(&[(10, 10)], &spec);
    let with = city_numbers(&s, ids[0], &content_with_food_rate(2))
        .expect("the city")
        .gold;
    let without = city_numbers(&s, ids[0], &content()).expect("the city").gold;
    assert_eq!(with - without, 2);
}

#[test]
fn a_city_in_food_deficit_pays_nothing_and_loses_no_gold() {
    // One farmer makes 2 food for 3 citizens: a deficit. The record changes no gold.
    let spec = plain(3, 1);
    let (s, ids) = game(&[(10, 10)], &spec);
    let with = city_numbers(&s, ids[0], &content_with_food_rate(2))
        .expect("the city")
        .gold;
    let without = city_numbers(&s, ids[0], &content()).expect("the city").gold;
    assert_eq!(with, without);
}

#[test]
fn the_food_gold_term_is_named_in_the_explain() {
    let c = content_with_food_rate(2);
    let spec = plain(3, 3);
    let (s, ids) = game(&[(10, 10)], &spec);
    let ctx = city_ctx(&s, ids[0], &c).expect("the city");
    let trace = c.rules.explain(GOLD_TOTAL, &ctx);
    let labels: Vec<&str> = trace.steps.iter().map(|s| s.label.0.as_str()).collect();
    assert!(labels.contains(&"core:city.gold.food"), "{labels:?}");
}

#[test]
fn farmers_cannot_exceed_population_minus_rebels() {
    use mysteries_core::{Command, CommandEnvelope, Reject};
    use mysteries_rules_core::phase::{install_city_phases, CITIES};
    use mysteries_std::ids::SeatId;

    let setup_city = |farmers: i64| {
        let (mut s, ids) = game(&[(10, 10)], &plain(10, farmers));
        s.ruleset_mut().tax_steps = [0, 1, 2, 3, 4, 5, 6].into_iter().collect();
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: mysteries_core::state::SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        let wiz = s.wizards.iter().next().map(|(id, _)| id.0).unwrap();
        transact(&mut s, |tx| {
            mysteries_core::state::CityWriter::new(tx, ids[0])
                .set_component(OWNER.into(), Value::Int(i64::from(wiz)));
            Ok::<(), Reject>(())
        })
        .unwrap();
        install_city_phases(&mut s, content());
        s.apply_envelope(&CommandEnvelope {
            seq: 10,
            seat: SeatId(0),
            turn: 0,
            client_ref: None,
            cmd: Command::WizardSetTax {
                wizard: wiz,
                half_gold: 6,
            },
        })
        .expect("set high tax");
        (s, ids[0])
    };

    let c = content();
    let (mut s, city_id) = setup_city(6);
    let n = city_numbers(&s, city_id, &c).expect("the city");
    assert!(n.rebels > 0, "high tax creates rebels: {}", n.rebels);
    let max_farmers = u32::try_from(n.population - n.rebels).unwrap();
    assert!(max_farmers < u32::try_from(n.population).unwrap());

    // Setting farmers above population - rebels is rejected.
    let err = s
        .apply_envelope(&CommandEnvelope {
            seq: 11,
            seat: SeatId(0),
            turn: 0,
            client_ref: None,
            cmd: Command::CitySetFarmers {
                city: city_id.0,
                farmers: max_farmers + 1,
            },
        })
        .unwrap_err();
    assert_eq!(err, Reject::FarmersExceedPopulation(city_id.0));

    // Setting farmers at population - rebels is accepted.
    s.apply_envelope(&CommandEnvelope {
        seq: 12,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::CitySetFarmers {
            city: city_id.0,
            farmers: max_farmers,
        },
    })
    .expect("farmers == population - rebels is allowed");

    // If farmers was already higher before rebels rose, cities_phase clamps it.
    let (mut s2, city_id2) = setup_city(9);
    s2.apply_envelope(&CommandEnvelope {
        seq: 100,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: CITIES.into(),
            rule: CITIES.into(),
        },
    })
    .expect("cities phase runs");
    let n2 = city_numbers(&s2, city_id2, &c).expect("the city");
    assert!(
        n2.farmers + n2.rebels <= n2.population,
        "farmers {} + rebels {} must not exceed population {}",
        n2.farmers,
        n2.rebels,
        n2.population
    );

    // When taxes drop and rebels clear, cities_phase raises farmers back toward farmers_min.
    let wizard = s2.wizards.iter().next().map(|(id, _)| id.0).unwrap();
    s2.apply_envelope(&CommandEnvelope {
        seq: 101,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::WizardSetTax {
            wizard,
            half_gold: 0,
        },
    })
    .expect("tax lowered");
    s2.apply_envelope(&CommandEnvelope {
        seq: 102,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: CITIES.into(),
            rule: CITIES.into(),
        },
    })
    .expect("cities phase runs after tax drop");
    let n3 = city_numbers(&s2, city_id2, &c).expect("the city");
    let min_farmers = i64::from(s2.city_rules().farmers_minimum(&s2, city_id2));
    assert_eq!(n3.rebels, 0);
    assert!(
        n3.farmers >= min_farmers.min(n3.population),
        "farmers {} should be raised back to at least farmers_min {}",
        n3.farmers,
        min_farmers
    );
    assert_eq!(
        n3.farmers, 9,
        "farmers should be restored to the player's pre-clamp setting (9), not just farmers_min ({})",
        min_farmers
    );

    // If the player manually sets farmers while clamped, the saved count is cleared.
    let (mut s3, city_id3) = setup_city(9);
    s3.apply_envelope(&CommandEnvelope {
        seq: 200,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: CITIES.into(),
            rule: CITIES.into(),
        },
    })
    .expect("cities phase clamps farmers");
    s3.apply_envelope(&CommandEnvelope {
        seq: 201,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::CitySetFarmers {
            city: city_id3.0,
            farmers: max_farmers,
        },
    })
    .expect("spec set_farmers succeeds");
    let wizard3 = s3.wizards.iter().next().map(|(id, _)| id.0).unwrap();
    s3.apply_envelope(&CommandEnvelope {
        seq: 202,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::WizardSetTax {
            wizard: wizard3,
            half_gold: 0,
        },
    })
    .expect("tax lowered");
    s3.apply_envelope(&CommandEnvelope {
        seq: 203,
        seat: SeatId(0),
        turn: 0,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: CITIES.into(),
            rule: CITIES.into(),
        },
    })
    .expect("cities phase runs after tax drop");
    let n4 = city_numbers(&s3, city_id3, &c).expect("the city");
    assert_eq!(
        n4.farmers,
        min_farmers,
        "spec set_farmers clears saved pre-clamp target (9), but farmers still rise to farmers_min ({min_farmers})"
    );
}
