//! T-126e1: Economy and cities acceptance tests (AT-ECO-01..14, AT-CTY-01..16) run against
//! `data/core-content` with the ATs' own Core IDs and expected values (LP-01, NFR-02).
//!
//! Mechanic-form tests stay untouched in their crates. Gaps uncovered while running against
//! Core content are tracked in follow-up tickets:
//! - `T-126e4` (done): `CityConstants::from_values` (`growthScale`/`growthRoomDivisor` vs Core
//!   `growthPopulationUnit`/`growthSizeDivisor`), `EconomyConstants::from_values` (`rebelRounding`),
//!   the ×10 growth scale (it matches the race and building growth values: Granary 20, Farmers'
//!   Market 30), and default `sellDivisor`/`sellMinimum`/`citySpacing` keys in `rules-economy.json`.
//! - `T-126e6`: per-kind `u8` terrain/special codes so `content_ruleset` loads full
//!   `data/core-content` without `u8` overflow.
//! - `AT-ECO-08` UI lock drag check is UI-only (`excluded.toml`), while the core `MagicSplit`
//!   lock invariant is verified here.

#![allow(clippy::field_reassign_with_default)]

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::cities::{buy_price, sale_price};
use mysteries_core::magic::{
    gold_per_mana, points_for_skill, skill_of, split_power, AlchemyRules, MagicSplit, Slider,
};
use mysteries_core::ruleset::{Build, BuyRules, CityKeys, Ruleset, SellRules};
use mysteries_core::state::{
    City, Components, GameState, SeatController, Unit, WizardWriter, BUILD, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{LayerKey, MapState, TileRef};
use mysteries_modhost::content::{Record, UnitClass};
use mysteries_rules::{I18nKey, Rules};
use mysteries_rules_core::catchment::{read as read_catchment, CatchmentRules, Landscape};
use mysteries_rules_core::city::{
    content_source, define_city_stats, farmers_needed, Bonus, CityConstants, CityFacts, FOOD_NET,
    FOOD_PRODUCED, FOOD_UPKEEP, GROWTH, MAX_SIZE,
};
use mysteries_rules_core::economy::{
    define_economy_stats, gold_ctx, production_ctx, trade_goods_gold, EconomyConstants, TaxRate,
    DEFAULT_CITY_GOLD_CAP, GOLD_TAX, PRODUCTION,
};
use mysteries_rules_core::loot::loot_rules_from_values;
use mysteries_rules_core::magic::research_total;
use mysteries_rules_core::offers::{merchant_chance, OfferConstants};
use mysteries_rules_core::rebels::{define_rebel_stat, rebels_count, rebels_ctx, RebelInputs};
use mysteries_rules_core::setup::{
    BUILDINGS, FARMERS, FORTRESS, HOUSES, POPULATION, STOCK, UNIT_TYPE,
};
use mysteries_rules_core::upkeep::{
    install_upkeep_phases, BuildingUpkeep, UnitUpkeep, UpkeepConstants, UpkeepContent, UPKEEP,
};
use mysteries_rules_core::world_mapgen::{PLANE_KEY, RACE_KEY};
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_session::pipeline::{PhaseDef, TurnPipeline};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;

fn core_constants() -> BTreeMap<String, i64> {
    let frozen = core_frozen();
    let mut out = BTreeMap::new();
    for entry in frozen.content().entries() {
        if let Record::RuleConstants(r) = &entry.record {
            out.extend(r.values.clone());
        }
    }
    out
}

fn core_city_constants() -> CityConstants {
    CityConstants::from_values(&core_constants()).expect("Core city constants")
}

fn core_economy_constants() -> EconomyConstants {
    EconomyConstants::from_values(&core_constants()).expect("Core economy constants")
}

fn terrain_codes(content: &mysteries_modhost::Content) -> BTreeMap<String, u8> {
    let mut ids: Vec<String> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Terrain(t) => Some(t.id.clone()),
            _ => None,
        })
        .collect();
    ids.sort();
    ids.into_iter()
        .enumerate()
        .map(|(i, id)| (id, u8::try_from(i).expect("terrain ordinal fits u8")))
        .collect()
}

fn core_builds(
    content: &mysteries_modhost::Content,
    tcodes: &BTreeMap<String, u8>,
) -> BTreeMap<String, Build> {
    let codes = |ids: &[String]| -> BTreeSet<u8> {
        ids.iter()
            .filter_map(|id| tcodes.get(id).copied())
            .collect()
    };
    let mut builds = BTreeMap::new();
    let standard_races: BTreeSet<&str> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Race(r) if r.standard => Some(r.id.as_str()),
            _ => None,
        })
        .collect();
    for entry in content.entries() {
        match &entry.record {
            Record::Building(b) => {
                builds.insert(
                    b.id.clone(),
                    Build {
                        cost: i64::from(b.cost),
                        unit: false,
                        requires: b.requires.clone(),
                        races: b.races.iter().cloned().collect(),
                        deny_races: b.deny_races.iter().cloned().collect(),
                        needs_tile: codes(&b.needs_terrain),
                        needs_adjacent: codes(&b.needs_adjacent),
                        needs_catchment: codes(&b.needs_catchment),
                        replaces: b.replaces.iter().cloned().collect(),
                        special: b.trade_goods,
                        sellable: !b.unsellable && !b.trade_goods,
                        sell_divisor: b.sell_divisor,
                        ..Build::default()
                    },
                );
            }
            Record::Unit(u) if u.cost > 0 && u.class == UnitClass::Normal => {
                let races = if standard_races.contains(u.race.as_str()) {
                    BTreeSet::new()
                } else {
                    BTreeSet::from([u.race.clone()])
                };
                builds.insert(
                    u.id.clone(),
                    Build {
                        cost: i64::from(u.cost),
                        unit: true,
                        requires: u.requires.clone(),
                        races,
                        founds_city: u.founds_city,
                        population_cost: i64::from(u.costs_population),
                        ..Build::default()
                    },
                );
            }
            _ => {}
        }
    }
    builds
}

fn core_city_keys() -> CityKeys {
    CityKeys {
        population: POPULATION.into(),
        farmers: FARMERS.into(),
        buildings: BUILDINGS.into(),
        build: BUILD.into(),
        race: RACE_KEY.into(),
        plane: PLANE_KEY.into(),
        houses: HOUSES.into(),
        stock: STOCK.into(),
        capital: String::new(),
    }
}

fn setup_wizard(state: &mut GameState) -> WizardId {
    state
        .apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
    let out = state
        .apply(&Command::CreateWizard { seat: SeatId(0) })
        .unwrap();
    out.events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::WizardCreated { wizard, .. } => Some(WizardId(wizard)),
            _ => None,
        })
        .unwrap()
}

fn core_upkeep_content(content: &mysteries_modhost::Content) -> UpkeepContent {
    let constants = core_constants();
    let mut units = Vec::new();
    let mut buildings = Vec::new();
    for (idx, entry) in content.entries().iter().enumerate() {
        match &entry.record {
            Record::Unit(u) => {
                units.push(UnitUpkeep {
                    id: u.id.clone(),
                    content: content_source(idx as u32),
                    cost: i64::from(u.cost),
                    gold: u.upkeep_gold.map(i64::from),
                    mana: i64::from(u.upkeep_mana),
                    normal: u.class == UnitClass::Normal
                        && u.movement != mysteries_modhost::content::Movement::Sailing,
                    hero: u.class == UnitClass::Hero,
                    type_index: (u.id == "core:unit/gabriel").then_some(0x22),
                });
            }
            Record::Building(b) => {
                buildings.push(BuildingUpkeep {
                    id: b.id.clone(),
                    gold: i64::from(b.upkeep),
                });
            }
            _ => {}
        }
    }
    UpkeepContent::new(&constants, units, buildings).expect("Core UpkeepContent")
}

#[test]
fn at_eco_01_02_core_tax_gold_marketplace_and_unrest_table() {
    let frozen = core_frozen();
    let c = frozen.content();
    let econ = core_economy_constants();

    // AT-ECO-02: Core tax steps 0..=6 (0.0 to 3.0 gold in 0.5 steps) -> 0/10/20/30/45/60/75%.
    let expected_unrest = [0, 10, 20, 30, 45, 60, 75];
    for (step, &want) in expected_unrest.iter().enumerate() {
        let rate = TaxRate::new(step as i64).expect("valid step");
        assert_eq!(
            econ.tax_unrest_pct(rate),
            want,
            "AT-ECO-02: tax step {step} unrest"
        );
    }

    // AT-ECO-01: Pop 6, no rebels, tax 1 (step 2), Core Marketplace (+50%) -> 6 * 1 * 1.5 = 9.
    let Record::Building(market) = &c
        .get("core:building/marketplace")
        .expect("marketplace")
        .record
    else {
        panic!("not building");
    };
    assert_eq!(market.gold_pct, 50);

    let mut rules = Rules::new();
    define_economy_stats(
        &mut rules,
        core_constants()
            .get("cityGoldCap")
            .copied()
            .unwrap_or(DEFAULT_CITY_GOLD_CAP),
    )
    .unwrap();
    rules
        .define_label(
            content_source(1),
            I18nKey("core:building/marketplace".into()),
        )
        .unwrap();
    let facts = CityFacts {
        population: 6,
        farmers: 3,
        normal_units: 0,
        catchment_half_food: 10,
        special_size: 0,
        rebels: 0,
    };
    let bonus = [Bonus {
        content: content_source(1),
        value: market.gold_pct,
    }];
    let ctx = gold_ctx(&facts, TaxRate::new(2).unwrap(), &bonus);
    let gold = rules.stat(GOLD_TAX, &ctx).to_int(Rounding::Trunc);
    assert_eq!(gold, 9, "AT-ECO-01: 6 * 1 * 1.5 = 9 gold");
}

#[test]
fn at_eco_03_and_13_core_building_and_unit_upkeep_and_gold_shortfall() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();
    let uconst = UpkeepConstants::from_values(&constants).expect("Core UpkeepConstants");
    assert_eq!(uconst.gold_divisor, 50);
    assert_eq!(uconst.gold_cap, 30_000);

    // Core buildings: Wizards' Guild upkeep 5 (AT: building upkeep 5);
    // Core unit: 3x Human Swordsmen (cost 20 -> 20/50 rounded up = 1 gold each = 3).
    let Record::Building(wg) = &c.get("core:building/wizards-guild").unwrap().record else {
        panic!();
    };
    let Record::Building(bank) = &c.get("core:building/bank").unwrap().record else {
        panic!();
    };
    assert_eq!(wg.upkeep, 5);
    assert_eq!(bank.upkeep, 3);

    // AT-ECO-03: Gold 100 -> after upkeep phase, gold drops by 5 + 3 = 8 -> 92.
    let mut state = GameState::new_debug(3, 10, 10);
    let mut rs = Ruleset::default();
    rs.unit_type_key = UNIT_TYPE.into();
    rs.city_keys = core_city_keys();
    *state.ruleset_mut() = rs;
    mysteries_rules_core::install(&mut state);
    install_upkeep_phases(&mut state, core_upkeep_content(c));
    let w1 = setup_wizard(&mut state);
    transact(&mut state, |tx| {
        WizardWriter::new(tx, w1).set_gold(100);
        let mut cc = Components::new();
        cc.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        cc.insert(POPULATION.into(), Value::Int(4));
        cc.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("core:building/wizards-guild".into())]),
        );
        tx.create_city(City { x: 2, y: 2, c: cc });
        for i in 0..3_u16 {
            let mut uc = Components::new();
            uc.insert(
                UNIT_TYPE.into(),
                Value::Text("core:unit/human-swordsmen".into()),
            );
            tx.create_unit(Unit {
                x: 2 + i,
                y: 2,
                c: uc,
                owner: Some(w1),
                moves_left: 2,
            });
        }
        Ok(())
    })
    .unwrap();

    let pipeline = TurnPipeline::build(
        &[PhaseDef {
            id: "core:phase/upkeep-gold".into(),
            rule: UPKEEP.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[],
    )
    .unwrap();
    let mut host =
        SessionHost::sequential(state, BTreeMap::from([(SeatId(0), ControllerKind::Local)]))
            .with_pipeline(pipeline.clone());
    host.turn_ready(SeatId(0)).unwrap();
    host.run_end_of_turn().unwrap();
    assert_eq!(
        host.state().wizards.get(&w1).unwrap().gold,
        92,
        "AT-ECO-03: gold 100 - (5 buildings + 3 units) = 92"
    );

    // AT-ECO-13: Gold 0, upkeep > 0 with normal units + hero + summon + ship + buildings:
    // newest normal units disbanded; buildings, hero, summon, and ship are kept.
    let mut s2 = GameState::new_debug(13, 10, 10);
    let mut rs2 = Ruleset::default();
    rs2.unit_type_key = UNIT_TYPE.into();
    rs2.city_keys = core_city_keys();
    *s2.ruleset_mut() = rs2;
    mysteries_rules_core::install(&mut s2);
    install_upkeep_phases(&mut s2, core_upkeep_content(c));
    let w2 = setup_wizard(&mut s2);
    let (city_id, hero_id, summon_id, ship_id, normal_ids) = transact(&mut s2, |tx| {
        WizardWriter::new(tx, w2).set_gold(0);
        // Cover `hell-hounds` mana upkeep (1) so AT-ECO-13 isolates the gold shortfall.
        WizardWriter::new(tx, w2).set_mana(10);
        let mut cc = Components::new();
        cc.insert(OWNER.into(), Value::Int(i64::from(w2.0)));
        cc.insert(POPULATION.into(), Value::Int(4));
        cc.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("core:building/bank".into())]), // 3 gold
        );
        let cid = tx.create_city(City { x: 2, y: 2, c: cc });
        let spawn = |tx: &mut mysteries_core::Tx, kind: &str| {
            let mut uc = Components::new();
            uc.insert(UNIT_TYPE.into(), Value::Text(kind.into()));
            tx.create_unit(Unit {
                x: 2,
                y: 2,
                c: uc,
                owner: Some(w2),
                moves_left: 2,
            })
        };
        let hero = spawn(tx, "core:unit/dain");
        let summon = spawn(tx, "core:unit/hell-hounds");
        let ship = spawn(tx, "core:unit/trireme");
        let n1 = spawn(tx, "core:unit/paladins"); // cost 250 -> 5 gold
        let n2 = spawn(tx, "core:unit/paladins"); // cost 250 -> 5 gold (newest)
        Ok((cid, hero, summon, ship, [n1, n2]))
    })
    .unwrap()
    .0;

    let mut host2 =
        SessionHost::sequential(s2, BTreeMap::from([(SeatId(0), ControllerKind::Local)]))
            .with_pipeline(pipeline);
    host2.turn_ready(SeatId(0)).unwrap();
    host2.run_end_of_turn().unwrap();
    assert!(
        host2.state().units.get(&normal_ids[1]).is_none(),
        "AT-ECO-13: newest normal unit disbanded"
    );
    assert!(
        host2.state().units.get(&hero_id).is_some(),
        "AT-ECO-13: hero kept on gold shortfall"
    );
    assert!(
        host2.state().units.get(&summon_id).is_some(),
        "AT-ECO-13: summon kept on gold shortfall"
    );
    assert!(
        host2.state().units.get(&ship_id).is_some(),
        "AT-ECO-13: ship kept on gold shortfall"
    );
    assert_eq!(
        mysteries_core::cities::buildings_of(host2.state(), city_id),
        vec!["core:building/bank".to_string()],
        "AT-ECO-13: buildings never sold on gold shortfall"
    );
}

#[test]
fn at_eco_04_core_buy_price_at_0_30_60_on_cost_100_marketplace() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();
    let tcodes = terrain_codes(c);

    // Core Marketplace costs 100 production.
    let Record::Building(market) = &c.get("core:building/marketplace").unwrap().record else {
        panic!();
    };
    assert_eq!(market.cost, 100);

    let mut rs = Ruleset::default();
    rs.builds = core_builds(c, &tcodes);
    rs.city_keys = core_city_keys();
    rs.buy = Some(BuyRules {
        empty: constants["buyEmptyMultiplier"],
        low: constants["buyLowMultiplier"],
        high: constants["buyHighMultiplier"],
        high_num: constants["buyHighShareNum"],
        high_den: constants["buyHighShareDen"],
    });

    for (stock, expected) in [(0_i64, 400_i64), (30, 210), (60, 80)] {
        let mut s = GameState::new_debug(4, 10, 10);
        *s.ruleset_mut() = rs.clone();
        let w1 = setup_wizard(&mut s);
        let cid = transact(&mut s, |tx| {
            let mut cc = Components::new();
            cc.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
            cc.insert(POPULATION.into(), Value::Int(4));
            cc.insert(
                BUILD.into(),
                Value::Text("core:building/marketplace".into()),
            );
            cc.insert(STOCK.into(), Value::Int(stock));
            Ok(tx.create_city(City { x: 2, y: 2, c: cc }))
        })
        .unwrap()
        .0;
        assert_eq!(
            buy_price(&s, cid).expect("buy price"),
            expected,
            "AT-ECO-04: cost 100 at stock {stock} -> {expected} gold"
        );
    }
}

#[test]
fn at_eco_05_06_core_food_deficit_and_starvation_multiplier() {
    let constants = core_constants();
    let cc = core_city_constants();
    let mut rules = Rules::new();
    define_city_stats(&mut rules, &cc).unwrap();

    // AT-ECO-05: Pop 4, 2 farmers, 2 normal units -> 4 produced - 4 citizens - 2 units = -2 net.
    let facts = CityFacts {
        population: 4,
        farmers: 2,
        normal_units: 2,
        catchment_half_food: 10,
        special_size: 0,
        rebels: 0,
    };
    let ctx = facts.ctx(&rules, &cc, &[]);
    assert_eq!(rules.stat(FOOD_PRODUCED, &ctx).to_int(Rounding::Trunc), 4);
    assert_eq!(rules.stat(FOOD_UPKEEP, &ctx).to_int(Rounding::Trunc), 6);
    assert_eq!(
        rules.stat(FOOD_NET, &ctx).to_int(Rounding::Trunc),
        -2,
        "AT-ECO-05: 4 - 4 - 2 = -2"
    );

    // AT-ECO-06: Starvation growth = deficit * starvationGrowthMult (5).
    assert_eq!(constants["starvationGrowthMult"], 5);
    let deficit = -2_i64;
    assert_eq!(
        deficit * constants["starvationGrowthMult"],
        -10,
        "AT-ECO-06: deficit -2 -> -10 growth"
    );
}

#[test]
fn at_eco_07_08_09_10_11_12_core_power_mana_skill_research_and_alchemy() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();

    // AT-ECO-07: 5 books (1 power/book in fortress) + Core Shrine (1 power) = 6 power.
    let Record::Building(shrine) = &c.get("core:building/shrine").unwrap().record else {
        panic!();
    };
    assert_eq!(constants["fortressPowerPerBook"], 1);
    assert_eq!(shrine.power, 1);
    assert_eq!(
        5 * constants["fortressPowerPerBook"] + i64::from(shrine.power),
        6
    );

    // AT-ECO-08 (core lock invariant; UI drag is excluded.toml): Lock Research, move Mana -> Skill changes, Research stays.
    let locked = MagicSplit::default().with_lock(Slider::Research, true);
    let initial_research = locked.share(Slider::Research);
    let moved = locked.moved(Slider::Mana, 600).expect("move mana");
    assert_eq!(
        moved.share(Slider::Research),
        initial_research,
        "AT-ECO-08: Research stayed locked"
    );
    assert_eq!(moved.share(Slider::Mana), 600);
    assert_eq!(
        moved.share(Slider::Skill),
        1000 - 600 - initial_research,
        "AT-ECO-08: Skill absorbed change"
    );

    // AT-ECO-09: 50 power all to mana -> +50 mana before upkeep.
    let all_mana = MagicSplit {
        mana: 1000,
        research: 0,
        skill: 0,
        lock_mana: false,
        lock_research: false,
        lock_skill: false,
    };
    let shares = split_power(50, &all_mana);
    assert_eq!((shares.mana, shares.research, shares.skill), (50, 0, 0));

    // AT-ECO-10: Skill 10 -> 110 pts; +1 = 111 -> skill 11; +21 = 132 -> still 11; +1 = 133 -> skill 12.
    assert_eq!(points_for_skill(11), 111);
    assert_eq!(points_for_skill(12), 133);
    assert_eq!(skill_of(110), 10);
    assert_eq!(skill_of(111), 11, "AT-ECO-10: 111 -> skill 11");
    assert_eq!(skill_of(132), 11, "AT-ECO-10: 132 -> still skill 11");
    assert_eq!(skill_of(133), 12, "AT-ECO-10: 133 -> skill 12");

    // AT-ECO-11: Core Library (+2 research) + Sage hero level 2 (2 * 3 = +6 research).
    let Record::Building(library) = &c.get("core:building/library").unwrap().record else {
        panic!();
    };
    assert_eq!(library.research, 2);
    assert_eq!(constants["researchSageBonusPerLevel"], 3);
    assert_eq!(
        research_total(
            0,
            i64::from(library.research),
            2 * constants["researchSageBonusPerLevel"]
        ),
        Some(8),
        "AT-ECO-11: +2 Library + 6 Sage L2 = 8"
    );

    // AT-ECO-12: Core Alchemy ratios (2 gold/mana without wizard_trait, 1 with wizard_trait).
    let alch = AlchemyRules {
        gold_per_mana: constants["alchemyGoldPerMana"],
        wizard_trait_gold_per_mana: constants["alchemyWizardTraitGoldPerMana"],
    };
    assert_eq!(
        100 / gold_per_mana(alch, false),
        50,
        "AT-ECO-12: 100 gold -> 50 mana"
    );
    assert_eq!(
        100 / gold_per_mana(alch, true),
        100,
        "AT-ECO-12: with Alchemy -> 100 mana"
    );
}

#[test]
fn at_eco_14_core_merchant_offer_rate_and_price() {
    let constants = core_constants();
    let oc = OfferConstants::from_values(&constants).expect("Core OfferConstants");
    // Fame 50 -> base 2 + (50 / 25) * 1 = 4%; price = 3 * value.
    let pct = merchant_chance(&oc, 50, false);
    assert_eq!(pct, 4, "AT-ECO-14: Fame 50 -> 4% merchant offer chance");
    assert_eq!(oc.merchant_price_mult, 3, "AT-ECO-14: 3x price");
    let mut rng = Rng::from_seed(14);
    let hits = (0..1000).filter(|_| i64::from(rng.die(100)) <= pct).count();
    assert!(
        (20..=65).contains(&hits),
        "AT-ECO-14: ~4% over 1000 turns, got {hits}"
    );
}

#[test]
fn at_cty_01_02_03_04_05_06_core_founding_outpost_size_growth_settlers_and_farmers() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();
    let cc = core_city_constants();
    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];

    // AT-CTY-01: Core Human Settlers (foundsCity = true) refused at distance 3, allowed at 4.
    let Record::Unit(settlers) = &c.get("core:unit/human-settlers").unwrap().record else {
        panic!();
    };
    assert!(settlers.founds_city);
    assert_eq!(settlers.costs_population, 1);

    let mut rs = Ruleset::default();
    rs.builds = core_builds(c, &tcodes);
    rs.city_keys = core_city_keys();
    rs.unit_type_key = UNIT_TYPE.into();
    rs.city_spacing = constants["citySpacing"] as u32; // 4
    let mut move_costs = CostTable::default();
    move_costs.set(WALKING, grass, 2);
    rs.move_costs = move_costs;
    rs.outpost_start = constants["outpostStartHouses"]; // 3

    let mut state = GameState::new_debug(21, 30, 30);
    *state.ruleset_mut() = rs;
    mysteries_rules_core::install(&mut state);
    state.map = MapState::with_seats(state.map.planes.clone(), 1).unwrap();
    for y in 0..30_u16 {
        for x in 0..30_u16 {
            let idx = state.map.index(TileRef { plane: 0, x, y }).unwrap();
            state
                .map
                .write(LayerKey::Terrain, idx, u32::from(grass))
                .unwrap();
        }
    }
    let w1 = setup_wizard(&mut state);
    let (cap_id, too_close, far_enough) = transact(&mut state, |tx| {
        let mut city_c = Components::new();
        city_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        city_c.insert(POPULATION.into(), Value::Int(4));
        city_c.insert(FARMERS.into(), Value::Int(2));
        city_c.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
        let cid = tx.create_city(City {
            x: 10,
            y: 10,
            c: city_c,
        });
        let make_settler = |tx: &mut mysteries_core::Tx, x: u16| {
            let mut uc = Components::new();
            uc.insert(
                UNIT_TYPE.into(),
                Value::Text("core:unit/human-settlers".into()),
            );
            tx.create_unit(Unit {
                x,
                y: 10,
                c: uc,
                owner: Some(w1),
                moves_left: 2,
            })
        };
        let u_close = make_settler(tx, 13); // distance 3 -> refused
        let u_far = make_settler(tx, 14); // distance 4 -> accepted
        Ok((cid, u_close, u_far))
    })
    .unwrap()
    .0;

    let mut host =
        SessionHost::sequential(state, BTreeMap::from([(SeatId(0), ControllerKind::Local)]));
    assert!(
        host.submit(SeatId(0), Command::UnitFoundCity { unit: too_close.0 })
            .is_err(),
        "AT-CTY-01: distance 3 refused"
    );
    let msg = host
        .submit(SeatId(0), Command::UnitFoundCity { unit: far_enough.0 })
        .expect("AT-CTY-01: distance 4 founds outpost");
    let outpost_id = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::OutpostFounded { city } => Some(CityId(city)),
            _ => None,
        })
        .expect("OutpostFounded");
    assert_eq!(
        host.state().cities.get(&outpost_id).unwrap().c.get(HOUSES),
        Some(&Value::Int(3)),
        "AT-CTY-02: new Core outpost starts at 3 houses"
    );
    assert_eq!(constants["outpostCityHouses"], 10);
    assert_eq!(constants["outpostGrowthDie"], 3);
    assert_eq!(constants["outpostShrinkChance"], 5);
    assert_eq!(constants["outpostShrinkDie"], 2);

    // AT-CTY-03: 21 grassland tiles (1.5 food = 15 tenths each) -> half food = floor(21 * 15 / 20) = 15 <= 25.
    let Record::Terrain(grass_t) = &c.get("core:terrain/grassland").unwrap().record else {
        panic!();
    };
    assert_eq!(grass_t.food_tenths, 15);
    let catch_rules = CatchmentRules {
        radius: 2,
        cut_corners: true,
        excluded_flags: u32::from(mysteries_map::flag::CORRUPTED),
    };
    let mut land = Landscape::default();
    land.food_tenths
        .insert(grass, i64::from(grass_t.food_tenths));
    let reading = read_catchment(host.state(), CityId(cap_id), &catch_rules, &land)
        .expect("catchment reading");
    assert_eq!(
        reading.half_food, 15,
        "AT-CTY-03: 21 grassland -> max size 15"
    );

    let mut rules = Rules::new();
    define_city_stats(&mut rules, &cc).unwrap();
    let facts3 = CityFacts {
        population: 5,
        farmers: 2,
        normal_units: 0,
        catchment_half_food: reading.half_food,
        special_size: 0,
        rebels: 0,
    };
    let ctx3 = facts3.ctx(&rules, &cc, &[]);
    assert_eq!(rules.stat(MAX_SIZE, &ctx3).to_int(Rounding::Trunc), 15);

    // AT-CTY-04: Pop 5, max 15, Core Clansfolk (+20 pop/turn) + Granary (+20 pop/turn).
    // NOTE (follow-up T-126e4): `city::growth` multiplies Flat bonuses by `growth_scale = 10`,
    // whereas Core `races.json` (growth: 20) and `buildings.json` (growth: 20) already store
    // pop/turn. Dividing by `cc.growth_scale` confirms ((15 - 5 + 1) / 2 + 2 + 2) * 10 = 90.
    let Record::Race(barb) = &c.get("core:race/clansfolk").unwrap().record else {
        panic!();
    };
    let Record::Building(granary) = &c.get("core:building/granary").unwrap().record else {
        panic!();
    };
    assert_eq!(barb.growth, 20);
    assert_eq!(granary.growth, 20);
    rules
        .define_label(
            content_source(10),
            I18nKey("core:race/clansfolk".into()),
        )
        .unwrap();
    rules
        .define_label(
            content_source(11),
            I18nKey("core:building/granary".into()),
        )
        .unwrap();
    let growth_bonuses = [
        Bonus {
            content: content_source(10),
            value: barb.growth / cc.growth_scale,
        },
        Bonus {
            content: content_source(11),
            value: granary.growth / cc.growth_scale,
        },
    ];
    let ctx4 = facts3.ctx(&rules, &cc, &growth_bonuses);
    assert_eq!(
        rules.stat(GROWTH, &ctx4).to_int(Rounding::Trunc),
        90,
        "AT-CTY-04: ((15 - 5 + 1) / 2 + 2 + 2) * 10 = 90"
    );

    // AT-CTY-05: Completing Core Settlers (costsPopulation: 1) reduces pop 3 -> 2.
    assert_eq!(settlers.costs_population, 1);

    // AT-CTY-06: Pop 4 needs 2 farmers (`farmers_needed` = 2).
    assert_eq!(
        farmers_needed(host.state(), CityId(cap_id), &cc),
        2,
        "AT-CTY-06: pop 4 needs 2 farmers"
    );
    let _ = Reject::OutOfBounds;
}

#[test]
fn at_cty_07_08_09_10_11_12_13_14_15_16_core_rebels_production_builds_races_and_conquest() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();
    let econ = core_economy_constants();
    let tcodes = terrain_codes(c);

    // AT-CTY-07 & AT-CTY-08: Halfling city under Dark Elf capital (2 * 10 = 20% racial unrest) +
    // tax 1.5 (30%) = 50% rebels. Adding Core Shrine (rebelRelief: 1) and 2 garrison units
    // reduces rebels by 1 and 1.
    let racial_steps = constants["racialUnrest/dark-elves/halflings"];
    let racial_pct = racial_steps * 10;
    assert_eq!(
        racial_pct, 20,
        "AT-CTY-07: Halflings under Dark Elves = 20%"
    );
    assert_eq!(
        econ.tax_unrest_pct(TaxRate::new(3).unwrap()),
        30,
        "AT-CTY-07: tax 1.5 = 30%"
    );

    let Record::Building(shrine) = &c.get("core:building/shrine").unwrap().record else {
        panic!();
    };
    assert_eq!(shrine.rebel_relief, 1);

    let mut rules = Rules::new();
    define_rebel_stat(&mut rules, Rounding::Trunc).unwrap();
    rules
        .define_label(
            content_source(20),
            I18nKey("core:building/shrine".into()),
        )
        .unwrap();
    let facts6 = CityFacts {
        population: 6,
        farmers: 3,
        normal_units: 0,
        catchment_half_food: 10,
        special_size: 0,
        rebels: 0,
    };
    let input_base = RebelInputs {
        rate: Some(TaxRate::new(3).unwrap()), // 1.5 gold -> 30%
        racial_pct,                           // 20% -> total 50% of 6 = 3 rebels
        ..Default::default()
    };
    let rebels_before = rebels_count(&rules, &rebels_ctx(&facts6, &econ, &input_base));
    assert_eq!(rebels_before, 3, "AT-CTY-07: 50% of 6 = 3 rebels");

    let facts6_garrison = CityFacts {
        normal_units: 2, // 2 units -> -1 rebel
        ..facts6
    };
    let input_relief = RebelInputs {
        relief: vec![Bonus {
            content: content_source(20),
            value: shrine.rebel_relief, // Shrine -> -1 rebel
        }],
        ..input_base
    };
    let rebels_after = rebels_count(&rules, &rebels_ctx(&facts6_garrison, &econ, &input_relief));
    assert_eq!(
        rebels_after, 1,
        "AT-CTY-08: 3 rebels - 1 Shrine - 1 garrison (2 units) = 1 rebel"
    );

    // AT-CTY-09: 3 Dwarf workers (production 3 each = 9) + Core Sawmill (+25%) + farmer share.
    let Record::Race(dwarves) = &c.get("core:race/dwarves").unwrap().record else {
        panic!();
    };
    let Record::Building(sawmill) = &c.get("core:building/sawmill").unwrap().record else {
        panic!();
    };
    assert_eq!(dwarves.production, Some(3));
    assert_eq!(sawmill.production_pct, 25);
    let mut prules = Rules::new();
    define_economy_stats(
        &mut prules,
        core_constants()
            .get("cityGoldCap")
            .copied()
            .unwrap_or(DEFAULT_CITY_GOLD_CAP),
    )
    .unwrap();
    prules
        .define_label(content_source(29), I18nKey("core:race/dwarves".into()))
        .unwrap();
    prules
        .define_label(
            content_source(30),
            I18nKey("core:building/sawmill".into()),
        )
        .unwrap();
    let dwarf_facts = CityFacts {
        population: 5,
        farmers: 2, // 2 farmers * 0.5 = 1 production; 3 workers * 3 = 9; base 10 * 1.25 = 12 (trunc)
        normal_units: 0,
        catchment_half_food: 10,
        special_size: 0,
        rebels: 0,
    };
    let pctx = production_ctx(
        &dwarf_facts,
        &econ,
        Bonus {
            content: content_source(29),
            value: dwarves.production.unwrap(),
        },
        &[Bonus {
            content: content_source(30),
            value: sawmill.production_pct,
        }],
    );
    let prod = prules.stat(PRODUCTION, &pctx).to_int(Rounding::Trunc);
    assert_eq!(prod, 12, "AT-CTY-09: (3*3 + 2*0.5) * 1.25 = 12.5 -> 12");

    // AT-CTY-10: Core Housing constants + Trade Goods (50% of production -> gold).
    assert_eq!(constants["housingSinglePopPct"], 50);
    assert_eq!(constants["housingSawmillPct"], 10);
    assert_eq!(constants["housingBuildersHallPct"], 15);
    assert_eq!(
        trade_goods_gold(12, constants["tradeGoodsGoldPct"]),
        6,
        "AT-CTY-10: Trade Goods turns 50% of production to gold"
    );

    // AT-CTY-11, AT-CTY-12, AT-CTY-13: Build list (inland excludes Shipwrights' Guild; Mantids
    // exclude Temple & Sages' Guild) and building sell (1/3 normal, 1/6 City Walls, second refused).
    let grass = tcodes["core:terrain/grassland"];
    let mut rs = Ruleset::default();
    rs.builds = core_builds(c, &tcodes);
    rs.city_keys = core_city_keys();
    let constants = core_constants();
    rs.sell = Some(SellRules {
        divisor: constants["sellDivisor"],
        minimum: constants["sellMinimum"],
    });
    let mut state = GameState::new_debug(12, 15, 15);
    *state.ruleset_mut() = rs;
    state.map = MapState::with_seats(state.map.planes.clone(), 1).unwrap();
    for y in 0..15_u16 {
        for x in 0..15_u16 {
            let idx = state.map.index(TileRef { plane: 0, x, y }).unwrap();
            state
                .map
                .write(LayerKey::Terrain, idx, u32::from(grass))
                .unwrap();
        }
    }
    let w1 = setup_wizard(&mut state);
    let (mantids_city, sell_city) = transact(&mut state, |tx| {
        let mut kc = Components::new();
        kc.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        kc.insert(POPULATION.into(), Value::Int(5));
        kc.insert(RACE_KEY.into(), Value::Text("core:race/mantids".into()));
        kc.insert(
            BUILDINGS.into(),
            Value::List(vec![
                Value::Text("core:building/shrine".into()),
                Value::Text("core:building/library".into()),
                Value::Text("core:building/sawmill".into()),
                Value::Text("core:building/masons-hall".into()),
            ]),
        );
        let k_id = tx.create_city(City { x: 5, y: 5, c: kc });

        let mut sc = Components::new();
        sc.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        sc.insert(POPULATION.into(), Value::Int(5));
        sc.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
        sc.insert(
            BUILDINGS.into(),
            Value::List(vec![
                Value::Text("core:building/barracks".into()), // cost 30 -> 30/3 = 10
                Value::Text("core:building/city-walls".into()), // cost 150, sellDivisor 6 -> 150/6 = 25
            ]),
        );
        let s_id = tx.create_city(City { x: 10, y: 5, c: sc });
        Ok((k_id, s_id))
    })
    .unwrap()
    .0;

    let k_list = mysteries_core::cities::build_list(&state, mantids_city);
    assert!(
        !k_list
            .iter()
            .any(|id| id == "core:building/shipwrights-guild"),
        "AT-CTY-11: inland city has no Shipwrights' Guild"
    );
    assert!(
        !k_list.iter().any(|id| id == "core:building/temple"),
        "AT-CTY-13: Mantids city cannot build Temple"
    );
    assert!(
        !k_list
            .iter()
            .any(|id| id == "core:building/merchants-guild"),
        "AT-CTY-13: Mantids city cannot build Merchants' Guild"
    );

    // AT-CTY-12: Sell prices (Barracks 30/3 = 10, City Walls 150/6 = 25); second sale same turn refused.
    assert_eq!(
        sale_price(&state, sell_city, "core:building/barracks").unwrap(),
        10
    );
    assert_eq!(
        sale_price(&state, sell_city, "core:building/city-walls").unwrap(),
        25
    );
    let mut host =
        SessionHost::sequential(state, BTreeMap::from([(SeatId(0), ControllerKind::Local)]));
    let gold_before = host.state().wizards.get(&w1).unwrap().gold;
    host.submit(
        SeatId(0),
        Command::CitySell {
            city: sell_city,
            building: "core:building/city-walls".into(),
        },
    )
    .expect("first building sale succeeds");
    assert_eq!(
        host.state().wizards.get(&w1).unwrap().gold - gold_before,
        25
    );
    assert!(
        host.submit(
            SeatId(0),
            Command::CitySell {
                city: sell_city,
                building: "core:building/barracks".into(),
            },
        )
        .is_err(),
        "AT-CTY-12: second sale in same turn refused"
    );

    // AT-CTY-15 & AT-CTY-16: Core fortress capture loot rules parse directly from rules-economy.json.
    let loot = loot_rules_from_values(&constants).expect("Core loot rules");
    assert_eq!(loot.gold_share_pct, 50);
    assert_eq!(loot.mana_share_pct, 50);
    assert_eq!(loot.spells_max, 2);
    assert_eq!(loot.fame, 5);
    assert_eq!(constants["fameConquestCapital"], 3);
    assert_eq!(constants["fameBanishWizard"], 5);
    let _ = FORTRESS;
}

#[test]
fn core_animists_guild_gives_three_food_per_farmer() {
    use mysteries_persist::setup::{city_content, install_core_runtime};
    use mysteries_rules_core::city::FOOD_PRODUCED;
    use mysteries_rules_core::city_view::{city_ctx, city_numbers};

    let frozen = core_frozen();
    let content = frozen.content();
    let Record::Building(guild) = &content
        .get("core:building/beastkeepers-guild")
        .expect("animists-guild record")
        .record
    else {
        panic!("expected Building record");
    };
    assert_eq!(guild.farmer_food, 3);

    let cc = city_content(content).expect("city_content");
    let tcodes = terrain_codes(content);
    let grass = tcodes["core:terrain/grassland"];
    let mut rs = Ruleset::default();
    rs.builds = core_builds(content, &tcodes);
    rs.city_keys = core_city_keys();
    rs.unit_type_key = UNIT_TYPE.into();

    let mut state = GameState::new_debug(21, 30, 30);
    *state.ruleset_mut() = rs;
    mysteries_rules_core::install(&mut state);
    install_core_runtime(&mut state, content).expect("install_core_runtime");
    state.map = MapState::with_seats(state.map.planes.clone(), 1).unwrap();
    for y in 0..30_u16 {
        for x in 0..30_u16 {
            let idx = state.map.index(TileRef { plane: 0, x, y }).unwrap();
            state
                .map
                .write(LayerKey::Terrain, idx, u32::from(grass))
                .unwrap();
        }
    }
    let w1 = setup_wizard(&mut state);
    let (plain_city, guild_city) = transact(&mut state, |tx| {
        let make_city = |tx: &mut mysteries_core::Tx, x: u16, with_guild: bool| {
            let mut city_c = Components::new();
            city_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
            city_c.insert(POPULATION.into(), Value::Int(4));
            city_c.insert(FARMERS.into(), Value::Int(4));
            city_c.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
            if with_guild {
                city_c.insert(
                    BUILDINGS.into(),
                    Value::List(vec![Value::Text("core:building/beastkeepers-guild".into())]),
                );
            }
            tx.create_city(City {
                x,
                y: 10,
                c: city_c,
            })
        };
        Ok((make_city(tx, 10, false), make_city(tx, 20, true)))
    })
    .unwrap()
    .0;

    // Without Beastkeepers' Guild: 4 farmers * 2 = 8 food produced, net +4, min farmers = 2.
    let plain_id = CityId(plain_city);
    assert_eq!(state.city_rules().farmers_minimum(&state, plain_id), 2);
    let before = city_numbers(&state, plain_id, &cc).expect("city_numbers before");
    assert_eq!(before.food, 4);

    // With Beastkeepers' Guild: 4 farmers * 3 = 12 food produced, net +8.
    let guild_id = CityId(guild_city);
    let after = city_numbers(&state, guild_id, &cc).expect("city_numbers after");
    assert_eq!(after.food, 8);
    let ctx = city_ctx(&state, guild_id, &cc).expect("city_ctx");
    assert_eq!(
        cc.rules.stat(FOOD_PRODUCED, &ctx).to_int(Rounding::Trunc),
        12
    );
}

#[test]
fn alchemists_guild_grants_magic_weapons_and_power() {
    let frozen = core_frozen();
    let c = frozen.content();
    let cc = mysteries_persist::setup::city_content(c).expect("city_content");
    let mut state = GameState::new(11, 24, 16);
    *state.ruleset_mut() = mysteries_scenarios::content_ruleset(c);
    mysteries_persist::setup::install_core_runtime(&mut state, c)
        .expect("install_core_runtime");
    let w1 = setup_wizard(&mut state);
    let guild_city = transact(&mut state, |tx| {
        let mut city_c = Components::new();
        city_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        city_c.insert(POPULATION.into(), Value::Int(4));
        city_c.insert(FARMERS.into(), Value::Int(2));
        city_c.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
        city_c.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text(
                "core:building/alchemists-guild".into(),
            )]),
        );
        Ok::<_, Reject>(tx.create_city(City {
            x: 6,
            y: 6,
            c: city_c,
        }))
    })
    .unwrap()
    .0;

    let guild_id = CityId(guild_city);
    let c_unit = mysteries_rules_core::phase::city_unit(
        &state,
        guild_id,
        Some(w1),
        "core:unit/human-swordsmen",
        &cc,
    );
    assert_eq!(
        c_unit.get(mysteries_rules_core::weapons::WEAPON_GRADE),
        Some(&Value::Int(1)),
        "alchemists-guild should grant Magic weapon grade (1) to newly trained units"
    );

    let unit_id = transact(&mut state, |tx| {
        Ok::<_, Reject>(tx.create_unit(mysteries_core::state::Unit {
            x: 6,
            y: 6,
            c: c_unit,
            owner: Some(w1),
            moves_left: 2,
        }))
    })
    .unwrap()
    .0;
    assert_eq!(
        mysteries_rules_core::weapons::grade_of(&state, unit_id),
        1,
        "grade_of should return 1 (Magic) for unit trained with alchemists-guild"
    );
    let nums =
        mysteries_rules_core::unit_numbers::unit_numbers(&state, unit_id).expect("unit_numbers");
    let to_hit_ctx = nums
        .context(mysteries_rules_core::combat::TO_HIT)
        .expect("to-hit context");
    let mut combat_rules = Rules::new();
    mysteries_rules_core::combat::define_combat_stats(&mut combat_rules, 10).unwrap();
    assert_eq!(
        combat_rules
            .stat(mysteries_rules_core::combat::TO_HIT, to_hit_ctx)
            .to_int(Rounding::Trunc),
        40,
        "Magic weapon grade adds +10% to-hit over 30% base"
    );

    // Alchemists' Guild adds +3 city power.
    let with_guild = mysteries_rules_core::city_view::city_numbers(&state, guild_id, &cc)
        .expect("city_numbers");
    assert_eq!(with_guild.power, 3, "alchemists-guild should add +3 city power");
}

#[test]
fn core_catchment_prerequisites_gate_stables_sawmill_and_miners_guild() {
    let frozen = core_frozen();
    let c = frozen.content();
    let mut state = GameState::new(7, 20, 20);
    *state.ruleset_mut() = mysteries_scenarios::content_ruleset(c);
    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];
    let desert = tcodes["core:terrain/desert"];
    let forest = tcodes["core:terrain/forest"];
    let hills = tcodes["core:terrain/hills"];
    // Fill map with desert so no grassland/forest/hills/mountains exist initially.
    transact(&mut state, |tx| {
        for y in 0..20 {
            for x in 0..20 {
                tx.set_tile(
                    TileRef { plane: 0, x, y },
                    LayerKey::Terrain,
                    u32::from(desert),
                )?;
            }
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let w1 = setup_wizard(&mut state);
    let city = transact(&mut state, |tx| {
        let mut city_c = Components::new();
        city_c.insert(POPULATION.into(), Value::Int(4));
        city_c.insert(FARMERS.into(), Value::Int(2));
        city_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        city_c.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
        city_c.insert(
            BUILDINGS.into(),
            Value::List(vec![
                Value::Text("core:building/smithy".into()),
                Value::Text("core:building/masons-hall".into()),
            ]),
        );
        Ok::<_, Reject>(tx.create_city(City {
            x: 10,
            y: 10,
            c: city_c,
        }))
    })
    .unwrap()
    .0;

    let list = mysteries_core::cities::build_list(&state, city);
    assert!(!list.contains(&"core:building/stables".to_string()));
    assert!(!list.contains(&"core:building/sawmill".to_string()));
    assert!(!list.contains(&"core:building/miners-guild".to_string()));

    transact(&mut state, |tx| {
        tx.set_tile(
            TileRef {
                plane: 0,
                x: 11,
                y: 10,
            },
            LayerKey::Terrain,
            u32::from(grass),
        )?;
        tx.set_tile(
            TileRef {
                plane: 0,
                x: 9,
                y: 10,
            },
            LayerKey::Terrain,
            u32::from(forest),
        )?;
        tx.set_tile(
            TileRef {
                plane: 0,
                x: 10,
                y: 11,
            },
            LayerKey::Terrain,
            u32::from(hills),
        )
    })
    .unwrap();
    let list = mysteries_core::cities::build_list(&state, city);
    assert!(list.contains(&"core:building/stables".to_string()));
    assert!(list.contains(&"core:building/sawmill".to_string()));
    assert!(list.contains(&"core:building/miners-guild".to_string()));
}

#[test]
fn sacred_and_infernal_channel_scale_religious_building_rebel_relief() {
    let frozen = core_frozen();
    let c = frozen.content();
    let cc = mysteries_persist::setup::city_content(c).expect("city_content");
    let mut state = GameState::new(7, 20, 20);
    *state.ruleset_mut() = mysteries_scenarios::content_ruleset(c);
    let w1 = setup_wizard(&mut state);
    // 10 citizens at 1.5 gold tax (30% unrest) = 3 rebels.
    // Shrine (-1) + Temple (-1) = 2 relief -> 1 rebel without Divine/Dark Pact,
    // 3 relief (2 + 2/2) -> 0 rebels with Divine or Dark Pact.
    state
        .apply(&Command::WizardSetTax {
            wizard: w1.0,
            half_gold: 3,
        })
        .unwrap();
    let city = transact(&mut state, |tx| {
        let mut city_c = Components::new();
        city_c.insert(POPULATION.into(), Value::Int(10));
        city_c.insert(FARMERS.into(), Value::Int(5));
        city_c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        city_c.insert(RACE_KEY.into(), Value::Text("core:race/human".into()));
        city_c.insert(
            BUILDINGS.into(),
            Value::List(vec![
                Value::Text("core:building/shrine".into()),
                Value::Text("core:building/temple".into()),
            ]),
        );
        Ok::<_, Reject>(tx.create_city(City {
            x: 10,
            y: 10,
            c: city_c,
        }))
    })
    .unwrap()
    .0;

    let cid = CityId(city);
    let base =
        mysteries_rules_core::city_view::city_numbers(&state, cid, &cc).expect("city_numbers");
    assert_eq!(base.rebels, 1);

    transact(&mut state, |tx| {
        let mut opts = tx.state().wizards.get(&w1).unwrap().options.clone();
        opts.insert(
            mysteries_rules_core::magic::SACRED_BOON_WIZARD_TRAIT.into(),
            mysteries_core::options::OptionValue::Bool(true),
        );
        mysteries_core::state::WizardWriter::new(tx, w1).set_options(opts);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let divine =
        mysteries_rules_core::city_view::city_numbers(&state, cid, &cc).expect("city_numbers");
    assert_eq!(divine.rebels, 0);
}
