//! T-029b: the base ruleset registers its named rule functions; every rule name in the test
//! pipeline resolves against the core's defaults plus the base ruleset.

use mysteries_core::{Command, GameState};
use mysteries_rules_core::catchment::Landscape;

/// Every map square is terrain code 0 at 1.5 food: the old fixed half-food of 15.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}

fn pipeline_rule_names() -> Vec<String> {
    let text = include_str!("../../../data/test-content/content/pipeline.json");
    let records: serde_json::Value = serde_json::from_str(text).unwrap();
    let mut names = Vec::new();
    for record in records.as_array().unwrap() {
        for phase in record["phases"].as_array().unwrap() {
            let rule = phase["rule"].as_str().unwrap();
            if !rule.is_empty() {
                names.push(rule.to_string());
            }
        }
    }
    names
}

#[test]
fn the_base_ruleset_registers_turn_start_by_name() {
    let mut s = GameState::new(1, 60, 40);
    assert!(s.phase_rules().get("core:turnStart").is_none());
    mysteries_rules_core::install(&mut s);
    assert!(s.phase_rules().get("core:turnStart").is_some());
}

/// The city phases need content; these are the test content's numbers.
fn city_content() -> mysteries_rules_core::phase::CityContent {
    let values: std::collections::BTreeMap<String, i64> = [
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
    mysteries_rules_core::phase::CityContent::new(&values, Vec::new(), landscape()).unwrap()
}

fn upkeep_content() -> mysteries_rules_core::UpkeepContent {
    let values: std::collections::BTreeMap<String, i64> =
        [("upkeepGoldDivisor", 50), ("goldCap", 30000)]
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect();
    mysteries_rules_core::UpkeepContent::new(&values, Vec::new(), Vec::new()).unwrap()
}

fn xp_content() -> mysteries_rules_core::XpContent {
    let values: std::collections::BTreeMap<String, i64> = [
        ("xpRegular", 20),
        ("xpVeteran", 60),
        ("xpElite", 120),
        ("xpNormalCap", 120),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    mysteries_rules_core::XpContent::new(&values).unwrap()
}

fn heal_content() -> mysteries_rules_core::HealContent {
    let values: std::collections::BTreeMap<String, i64> = [
        ("healFieldParts", 3),
        ("healCityParts", 6),
        ("healGuildParts", 10),
        ("healHealerParts", 12),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    mysteries_rules_core::HealContent::new(&values, None).unwrap()
}

#[test]
fn every_rule_name_in_the_test_pipeline_resolves() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep_content());
    mysteries_rules_core::install_xp_phase(&mut s, xp_content());
    mysteries_rules_core::install_heal_phase(&mut s, heal_content());
    // The research phase is named by the test pipeline (T-154); no spells are needed to resolve it.
    let spells = mysteries_rules_core::spells::SpellCatalogue::new(Default::default())
        .expect("an empty spell catalogue");
    mysteries_rules_core::research::install(&mut s, spells);
    // The overland casting phase is named by the test pipeline (T-186); no spells are needed.
    let spells = mysteries_rules_core::spells::SpellCatalogue::new(Default::default())
        .expect("an empty spell catalogue");
    mysteries_rules_core::overland::install(
        &mut s,
        spells,
        mysteries_rules_core::overland::CastCosts::plain(),
    );
    let names = pipeline_rule_names();
    assert!(names.len() >= 3, "the test pipeline names its rules");
    for name in names {
        assert!(s.phase_rules().get(&name).is_some(), "{name} resolves");
    }
}

#[test]
fn the_registered_turn_start_advances_the_turn() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SysPhase {
        phase: "test:phase/turnStart".into(),
        rule: "core:turnStart".into(),
    })
    .unwrap();
    assert_eq!(s.meta().turn, 2);
}

#[test]
fn a_rule_the_base_ruleset_does_not_register_is_still_refused() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    let before = s.hash();
    assert!(s
        .apply(&Command::SysPhase {
            phase: "test:phase/ghost".into(),
            rule: "core:ghost".into(),
        })
        .is_err());
    assert_eq!(s.hash(), before);
}

#[test]
fn starvation_at_population_one_never_drops_below_one_and_resets_growth_stock_to_five() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(1),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(0),
    );
    comp.insert(
        mysteries_rules_core::setup::GROWTH_STOCK.into(),
        mysteries_std::value::Value::Int(-95),
    );
    let city_id = mysteries_std::ids::CityId(
        mysteries_core::tx::transact(&mut s, |tx| {
            Ok((
                tx.create_city(mysteries_core::state::City {
                    x: 2,
                    y: 2,
                    c: comp,
                }),
                Vec::<()>::new(),
            ))
        })
        .unwrap()
        .0
         .0,
    );
    let turn_out = s
        .apply(&Command::SysPhase {
            phase: "test:phase/cities".into(),
            rule: mysteries_rules_core::phase::CITIES.into(),
        })
        .unwrap();
    let city = s.cities.get(&city_id).expect("pop-1 city survives famine");
    assert_eq!(
        city.c.get(mysteries_rules_core::setup::POPULATION),
        Some(&mysteries_std::value::Value::Int(1))
    );
    assert_eq!(
        city.c.get(mysteries_rules_core::setup::GROWTH_STOCK),
        Some(&mysteries_std::value::Value::Int(5))
    );
    assert!(!turn_out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::CityShrank { .. }
            | mysteries_core::EventKind::CityDestroyed { .. }
    )));
}

#[test]
fn cities_phase_leaves_an_outpost_with_houses_and_no_population_intact() {
    let mut s = GameState::new(1, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_rules_core::setup::HOUSES.into(),
        mysteries_std::value::Value::Int(3),
    );
    let outpost_id = mysteries_std::ids::CityId(
        mysteries_core::tx::transact(&mut s, |tx| {
            Ok((
                tx.create_city(mysteries_core::state::City {
                    x: 2,
                    y: 2,
                    c: comp,
                }),
                Vec::<()>::new(),
            ))
        })
        .unwrap()
        .0
         .0,
    );
    let turn_out = s
        .apply(&Command::SysPhase {
            phase: "test:phase/cities".into(),
            rule: mysteries_rules_core::phase::CITIES.into(),
        })
        .unwrap();
    assert!(
        s.cities.contains(&outpost_id),
        "outpost stays intact after cities phase"
    );
    assert!(!turn_out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::CityDestroyed { city } if city == outpost_id.0
    )));
}

#[test]
fn unit_built_in_lunarius_city_spawns_on_lunarius() {
    let mut s = GameState::new(1, 10, 10);
    let plane = |id: u8| mysteries_map::PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 10,
        height: 10,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = mysteries_map::MapState::new(vec![plane(0), plane(1)]).unwrap();
    s.ruleset_mut().builds.insert(
        "test:unit/swordsmen".into(),
        mysteries_core::ruleset::Build {
            cost: 10,
            unit: true,
            ..Default::default()
        },
    );
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    s.apply(&Command::SetSeat {
        seat: mysteries_std::ids::SeatId(0),
        controller: mysteries_core::state::SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard {
        seat: mysteries_std::ids::SeatId(0),
    })
    .unwrap();
    let wizard = s.wizards.iter().next().unwrap().0 .0;
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_core::state::OWNER.into(),
        mysteries_std::value::Value::Int(i64::from(wizard)),
    );
    comp.insert(
        mysteries_core::units::PLANE.into(),
        mysteries_std::value::Value::Int(1),
    );
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(4),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(2),
    );
    comp.insert(
        mysteries_core::state::BUILD.into(),
        mysteries_std::value::Value::Text("test:unit/swordsmen".into()),
    );
    comp.insert(
        mysteries_rules_core::setup::STOCK.into(),
        mysteries_std::value::Value::Int(20),
    );
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.create_city(mysteries_core::state::City {
            x: 4,
            y: 5,
            c: comp,
        });
        Ok(((), Vec::<()>::new()))
    })
    .unwrap();

    s.apply(&Command::SysPhase {
        phase: "test:phase/cities".into(),
        rule: mysteries_rules_core::phase::CITIES.into(),
    })
    .unwrap();

    assert_eq!(s.units.iter().count(), 1, "unit was built");
    let (_, unit) = s.units.iter().next().unwrap();
    assert_eq!(
        mysteries_core::units::tile_of(unit),
        mysteries_map::TileRef {
            plane: 1,
            x: 4,
            y: 5,
        },
        "unit built in a Lunarius city must spawn on Plane(1)"
    );
}

#[test]
fn completing_oracle_stamps_city_vision_radius_4() {
    let mut s = GameState::new(1, 24, 20);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s.ruleset_mut().vision_radius = 2;
    s.ruleset_mut().city_keys.buildings = mysteries_rules_core::setup::BUILDINGS.into();
    s.ruleset_mut()
        .city_vision
        .insert("core:building/oracle".into(), 4);
    s.ruleset_mut().builds.insert(
        "core:building/oracle".into(),
        mysteries_core::ruleset::Build {
            cost: 10,
            ..Default::default()
        },
    );
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    s.apply(&Command::SetSeat {
        seat: mysteries_std::ids::SeatId(0),
        controller: mysteries_core::state::SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard {
        seat: mysteries_std::ids::SeatId(0),
    })
    .unwrap();
    let wizard = s.wizards.iter().next().unwrap().0 .0;
    let mut comp = mysteries_core::state::Components::new();
    comp.insert(
        mysteries_core::state::OWNER.into(),
        mysteries_std::value::Value::Int(i64::from(wizard)),
    );
    comp.insert(
        mysteries_rules_core::setup::POPULATION.into(),
        mysteries_std::value::Value::Int(4),
    );
    comp.insert(
        mysteries_rules_core::setup::FARMERS.into(),
        mysteries_std::value::Value::Int(2),
    );
    comp.insert(
        mysteries_core::state::BUILD.into(),
        mysteries_std::value::Value::Text("core:building/oracle".into()),
    );
    comp.insert(
        mysteries_rules_core::setup::STOCK.into(),
        mysteries_std::value::Value::Int(20),
    );
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.create_city(mysteries_core::state::City {
            x: 10,
            y: 10,
            c: comp,
        });
        Ok(((), Vec::<()>::new()))
    })
    .unwrap();

    let is_explored = |state: &GameState, x: u16, y: u16| {
        let i = state
            .map
            .index(mysteries_map::TileRef { plane: 0, x, y })
            .unwrap();
        state.map.fog(mysteries_map::FogLayer::Explored, 0, i) == Some(1)
    };
    let is_visible = |state: &GameState, x: u16, y: u16| {
        let i = state
            .map
            .index(mysteries_map::TileRef { plane: 0, x, y })
            .unwrap();
        state.map.fog(mysteries_map::FogLayer::Visible, 0, i) == Some(1)
    };

    s.apply(&Command::SysPhase {
        phase: "test:phase/cities".into(),
        rule: mysteries_rules_core::phase::CITIES.into(),
    })
    .unwrap();

    assert!(is_explored(&s, 13, 10), "radius 3 explored after Oracle");
    assert!(is_visible(&s, 13, 10), "radius 3 visible after Oracle");
    assert!(is_explored(&s, 14, 10), "radius 4 explored after Oracle");
    assert!(is_visible(&s, 14, 10), "radius 4 visible after Oracle");
    assert!(!is_explored(&s, 15, 10), "radius 5 not explored");

    s.apply(&Command::SysPhase {
        phase: "turnStart".into(),
        rule: mysteries_rules_core::phase::TURN_START.into(),
    })
    .unwrap();

    assert!(
        is_visible(&s, 14, 10),
        "radius 4 remains visible on turnStart"
    );
}
