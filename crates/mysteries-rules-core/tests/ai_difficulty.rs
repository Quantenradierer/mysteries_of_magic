//! T-097b: the difficulty percentages of AI wizards' cities (AI-03, AI-09, AT-AI-03 mechanic form;
//! design). The hardest difficulty gives an AI city with 10 production 40 and halves the AI's unit
//! gold upkeep; the human's and neutral cities never take the percentages.

use std::collections::BTreeMap;

use mysteries_core::ruleset::{CityKeys, Ruleset};
use mysteries_core::state::{
    City, Components, GameState, RuleProfile, SeatController, Wizard, BUILD, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Reject};
use mysteries_rules::ContentId;
use mysteries_rules_core::ai_difficulty::AiCityPcts;
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::city_view::{city_ctx, city_numbers};
use mysteries_rules_core::economy::PRODUCTION;
use mysteries_rules_core::phase::{BuildingBonus, CityContent};
use mysteries_rules_core::setup::{BUILDINGS, FARMERS, POPULATION, STOCK, UNIT_TYPE};
use mysteries_rules_core::{UnitUpkeep, UpkeepContent};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

use mysteries_rules_core::outpost::DIFFICULTY_OPTION;

const HARDEST: usize = 4;

/// The tab's Impossible row (AI-09).
fn impossible() -> AiCityPcts {
    AiCityPcts {
        pop_growth: 400,
        production: 400,
        gold: 400,
        mana: 400,
        food: 400,
        research: 150,
        building_upkeep: 30,
        unit_gold_upkeep: 50,
    }
}

fn table() -> Vec<AiCityPcts> {
    let mut t = vec![AiCityPcts::default(); HARDEST];
    t.push(impossible());
    t
}

fn values() -> BTreeMap<String, i64> {
    [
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
        ("taxUnrest1", 0),
        ("taxUnrest2", 0),
        ("taxUnrest3", 0),
        ("taxUnrest4", 0),
        ("taxUnrest5", 0),
        ("taxUnrest6", 0),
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
        ("upkeepGoldDivisor", 50),
        ("goldCap", 30_000),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn content() -> CityContent {
    let land = Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    };
    let hall = BuildingBonus {
        id: "test:building/hall".into(),
        content: ContentId(300),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food: 0,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        special_pct: 0,
        trade_goods: false,
        power: 0,
        research: 3,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    CityContent::new(&values(), vec![hall], land)
        .unwrap()
        .with_ai_city_pcts(table())
}

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
    Wizard {
        gold: 0,
        power: 0,
        mana: 0,
        research: 0,
        skill_points: 0,
        split: Default::default(),
        seat: SeatId(seat),
        rule_profile,
        options: BTreeMap::new(),
        fame: 0,
        books: 0,
        realm_books: BTreeMap::new(),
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

const HUMAN: WizardId = WizardId(1);
const AI: WizardId = WizardId(2);

/// A human (wizard 1), an AI (wizard 2) and three cities of population 5 with no farmers (10
/// production): the human's, the AI's and one with no owner. The game's difficulty is `level`.
fn game(level: i64) -> (GameState, [CityId; 3]) {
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
    let (cities, _) = transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        let mut ids = [0u32; 3];
        for (i, owner) in [Some(HUMAN), Some(AI), None].into_iter().enumerate() {
            let mut c = Components::new();
            c.insert(POPULATION.into(), Value::Int(5));
            c.insert(FARMERS.into(), Value::Int(0));
            c.insert(
                BUILDINGS.into(),
                Value::List(vec![Value::Text("test:building/hall".into())]),
            );
            c.insert(STOCK.into(), Value::Int(0));
            if let Some(owner) = owner {
                c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
            }
            ids[i] = tx.create_city(City {
                x: 3 + 5 * i as u16,
                y: 4,
                c,
            });
        }
        Ok::<_, Reject>(ids)
    })
    .unwrap();
    mysteries_core::options::set_game_option(
        &mut s,
        DIFFICULTY_OPTION,
        mysteries_core::options::OptionValue::Int(level),
    );
    (s, cities.map(CityId))
}

#[test]
fn at_ai_03_the_hardest_difficulty_gives_an_ai_city_with_10_production_40() {
    let (s, [human, ai, neutral]) = game(HARDEST as i64);
    let c = content();
    let production = |city| city_numbers(&s, city, &c).unwrap().production;
    assert_eq!(production(ai), 40, "10 production at 400 percent");
    assert_eq!(production(human), 10, "the human's city is unchanged");
    assert_eq!(production(neutral), 10, "so is a neutral city");
    // The trace names the term.
    let ctx = city_ctx(&s, ai, &c).unwrap();
    let why = c.rules.explain(PRODUCTION, &ctx);
    assert!(
        format!("{why:?}").contains("core:ai.difficulty"),
        "{why:?}"
    );
    // A lower difficulty reads its own row: the easiest has no change.
    let (s, [_, ai, _]) = game(0);
    assert_eq!(city_numbers(&s, ai, &c).unwrap().production, 10);
}

#[test]
fn the_other_city_numbers_scale_with_their_percentages() {
    let (s, [human, ai, neutral]) = game(HARDEST as i64);
    let c = content();
    let n = |city| city_numbers(&s, city, &c).unwrap();
    // Tax: 5 citizens at 1 gold each is 5, times 400 percent.
    assert_eq!((n(human).gold, n(ai).gold), (5, 20));
    assert_eq!(n(neutral).gold, 0, "no owner pays no tax");
    // Food: no farmers make none, the 5 citizens eat 5: the food made is scaled, the net stays -5.
    assert_eq!((n(human).food, n(ai).food), (-5, -5));
    // The city starves (net -5), so the panel shows no growth for either.
    assert_eq!((n(human).growth, n(ai).growth), (0, 0));
}

#[test]
fn the_food_a_farmer_makes_and_the_growth_scale_with_their_percentages() {
    let (mut s, [human, ai, _]) = game(HARDEST as i64);
    transact(&mut s, |tx| {
        for id in [human, ai] {
            mysteries_core::state::CityWriter::new(tx, id)
                .set_component(FARMERS.into(), Value::Int(3));
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let c = content();
    let n = |city| city_numbers(&s, city, &c).unwrap();
    // 3 farmers make 6, 5 citizens eat 5: +1 for the human, and 6 * 400% - 5 = +19 for the AI.
    assert_eq!(n(human).food, 1);
    assert_eq!(n(ai).food, 19);
    // The growth points are the AI's 400 percent of the human's for the same city.
    assert!(n(human).growth > 0);
    assert_eq!(n(ai).growth, 4 * n(human).growth);
}

fn upkeep(units: &[(&str, i64)]) -> UpkeepContent {
    let rows: Vec<UnitUpkeep> = units
        .iter()
        .enumerate()
        .map(|(i, (id, gold))| UnitUpkeep {
            id: (*id).into(),
            content: ContentId(900 + i as u32),
            cost: 10,
            gold: Some(*gold),
            mana: 0,
            normal: true,
            hero: false,
            type_index: None,
        })
        .collect();
    UpkeepContent::new(
        &values(),
        rows,
        vec![mysteries_rules_core::BuildingUpkeep {
            id: "test:building/hall".into(),
            gold: 10,
        }],
    )
    .unwrap()
    .with_ai_city_pcts(table())
}

/// The gold left after the upkeep phase for one wizard owning one city with a hall (upkeep 10)
/// and one unit that costs 4 gold.
fn gold_after_upkeep(profile: RuleProfile, level: i64) -> i64 {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: match profile {
            RuleProfile::Human => SeatController::LocalHuman,
            RuleProfile::Ai => SeatController::AiProfile {
                profile: "test:ai".into(),
            },
        },
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    mysteries_core::options::set_game_option(
        &mut s,
        DIFFICULTY_OPTION,
        mysteries_core::options::OptionValue::Int(level),
    );
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep(&[("test:unit/spear", 4)]));
    let wizard = WizardId(1);
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        c.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("test:building/hall".into())]),
        );
        tx.create_city(City { x: 3, y: 4, c });
        let mut u = Components::new();
        u.insert(UNIT_TYPE.into(), Value::Text("test:unit/spear".into()));
        tx.create_unit(mysteries_core::state::Unit {
            x: 3,
            y: 4,
            c: u,
            owner: Some(wizard),
            moves_left: 0,
        });
        mysteries_core::state::WizardWriter::new(tx, wizard).set_gold(1000);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: mysteries_rules_core::upkeep::UPKEEP.into(),
            rule: mysteries_rules_core::upkeep::UPKEEP.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
    s.wizards.get(&wizard).unwrap().gold
}

#[test]
fn at_ai_03_unit_gold_upkeep_is_halved_and_building_upkeep_follows_its_percentage() {
    // The human pays the unit's 4 and the hall's 10.
    assert_eq!(
        gold_after_upkeep(RuleProfile::Human, HARDEST as i64),
        1000 - 14
    );
    // The hardest AI pays half the unit gold (2) and 30 percent of the hall's 10 (3).
    assert_eq!(gold_after_upkeep(RuleProfile::Ai, HARDEST as i64), 1000 - 5);
    // The easiest difficulty leaves the AI's upkeep alone.
    assert_eq!(gold_after_upkeep(RuleProfile::Ai, 0), 1000 - 14);
}

#[test]
fn the_ai_mana_and_research_percentages_scale_the_power_phase() {
    use mysteries_rules_core::magic::{power_ctx, wizard_power};
    let (mut s, _) = game(HARDEST as i64);
    let c = content();
    transact(&mut s, |tx| {
        // Wizard 2 (the AI) holds 10 power in stock.
        mysteries_core::state::WizardWriter::new(tx, AI).set_power(10);
        mysteries_core::state::WizardWriter::new(tx, HUMAN).set_power(10);
        Ok::<_, Reject>(())
    })
    .unwrap();
    let power = |id: WizardId| {
        let w = s.wizards.get(&id).unwrap().clone();
        let _ = power_ctx(&s, id, &w, &c);
        wizard_power(&s, id, &w, &c)
    };
    assert_eq!(power(HUMAN), 10);
    assert_eq!(power(AI), 40, "400 percent of the AI's power");
}

#[test]
fn the_ai_research_percentage_scales_the_buildings_research_in_the_power_phase() {
    let (mut s, _) = game(HARDEST as i64);
    // The cities are the human's (1), the AI's (2) and no one's; each wizard owns one hall (3).
    mysteries_rules_core::install_city_phases(&mut s, content());
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: mysteries_rules_core::magic::POWER.into(),
            rule: mysteries_rules_core::magic::POWER.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
    assert_eq!(s.wizards.get(&HUMAN).unwrap().research, 3);
    assert_eq!(
        s.wizards.get(&AI).unwrap().research,
        4,
        "3 at 150 percent, truncated"
    );
}

/// AI-09: a scaled city value above 255 does not wrap.
#[test]
fn scaled_food_above_255_does_not_wrap() {
    let (mut s, [human, ai, _]) = game(HARDEST as i64);
    transact(&mut s, |tx| {
        for id in [human, ai] {
            mysteries_core::state::CityWriter::new(tx, id)
                .set_component(FARMERS.into(), Value::Int(40));
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let c = content();
    let n = |city| city_numbers(&s, city, &c).unwrap().food;
    // 40 farmers make 80; 5 citizens eat 5. The human keeps 75. The AI makes 80 * 400% = 320.
    assert_eq!((n(human), n(ai)), (75, 315), "fixed: 320 stands");
}

#[test]
fn vizier_pick_guards_unguarded_town_and_prefers_food_and_gold_first() {
    use mysteries_core::ruleset::Build;
    use mysteries_rules_core::ai_build::{vizier_pick, BuildProfile, BuildQuery, Chooser};

    let (mut s, [human, _, _]) = game(HARDEST as i64);
    let mut b = |id: &str, cost: i64, unit: bool| {
        s.ruleset_mut().builds.insert(
            id.into(),
            Build {
                cost,
                unit,
                requires: vec![],
                races: Default::default(),
                deny_races: Default::default(),
                needs_tile: Default::default(),
                needs_adjacent: Default::default(),
                needs_catchment: Default::default(),
                replaces: Default::default(),
                founds_city: false,
                population_cost: 0,
                special: false,
                sellable: !unit,
                sell_divisor: None,
            },
        );
    };
    b("test:building/shrine", 20, false);
    b("test:building/granary", 60, false);
    b("test:unit/spearmen", 15, true);

    let bonus = |id: &str, content_id: u32, food: i64, power: i64| BuildingBonus {
        id: id.into(),
        content: ContentId(content_id),
        production_pct: 0,
        gold_pct: 0,
        growth: 0,
        food,
        max_size: 0,
        housing: false,
        rebel_relief: 0,
        special_pct: 0,
        trade_goods: false,
        power,
        research: 0,
        weapon_grade: 0,
        farmer_food: 0,
        terrain_food_tenths: Default::default(),
    };
    let mut c = CityContent::new(
        &values(),
        vec![
            bonus("test:building/shrine", 300, 0, 1),
            bonus("test:building/granary", 301, 2, 0),
        ],
        Landscape::default(),
    )
    .unwrap();

    let profile = BuildProfile::default();
    let q = BuildQuery {
        profile: &profile,
        objective: None,
        turn: 1,
        chooser: Chooser::Vizier,
        allow_settler: true,
    };

    // Unguarded town picks cheapest combat unit first.
    let pick = vizier_pick(&s, human, &c, &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:unit/spearmen"));

    // Once guarded, prefers food/gold (granary) over cheaper power (shrine).
    transact(&mut s, |tx| {
        let tile = mysteries_core::cities::city_tile(tx.state(), human.0).unwrap();
        let mut uc = mysteries_core::state::Components::new();
        uc.insert(
            "core:component/plane".into(),
            Value::Int(i64::from(tile.plane)),
        );
        tx.create_unit(mysteries_core::Unit {
            x: tile.x,
            y: tile.y,
            c: uc,
            owner: Some(WizardId(0)),
            moves_left: 0,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let pick = vizier_pick(&s, human, &c, &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/granary"));

    // Without food/gold buildings, falls back to other income (shrine).
    c.buildings.remove("test:building/granary");
    let pick = vizier_pick(&s, human, &c, &q, &mut |_| 1);
    assert_eq!(pick.as_deref(), Some("test:building/shrine"));
}
