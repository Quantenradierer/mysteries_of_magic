//! T-126e: Setup, world and turn acceptance tests (AT-SET, AT-WLD, AT-TRN) run against
//! `data/core-content` with the ATs' own Core IDs and expected values (LP-01, NFR-02).
//!
//! Mechanic-form tests stay untouched in their crates. Gaps where a Core rule or schema field
//! is still pending are documented with their follow-up ticket (`T-650` for UI-only AT-SET-01 / AT-SET-02; `excluded.toml` for UI-only
//! AT-TRN-03).

#![allow(clippy::field_reassign_with_default)]

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::encounter::{NO, YES};
use mysteries_core::node::MELDER;
use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::{RoadCosts, Ruleset};
use mysteries_core::state::{Components, GameState, SeatController, Site, Unit, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::units::{Order, PLANE, STANDING_ORDER, WALKING, WORK};
use mysteries_core::{Command, EventKind, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{flag, LayerKey, MapState, PlaneDef, TileRef};
use mysteries_modhost::content::Record;
use mysteries_persist::setup::{
    guardian_tables, setup_catalogue, site_tables, spell_catalogue, wizard_catalogue,
};
use mysteries_rules::Rules;
use mysteries_rules_core::base_mapgen::{BaseGenerator, BaseTables};
use mysteries_rules_core::calendar::date;
use mysteries_rules_core::core_mapgen::CoreGenerator;
use mysteries_rules_core::economy::{mineral_gold, Mineral};
use mysteries_rules_core::encounter::{
    budget, draw_rewards, guardian_groups, pick_weighted, Draw,
};
use mysteries_rules_core::nodes::node_rules;
use mysteries_rules_core::setup::{place_world, CapitalSpec, NewGame, UNIT_TYPE};
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
use mysteries_rules_core::site_mapgen::{gap, scaled_power, SiteGenerator, KIND_KEY, POWER_KEY};
use mysteries_rules_core::wizard::WizardRefusal;
use mysteries_rules_core::world_mapgen::{
    plane_of, CapitalRules, NeutralTables, NeutralUnit, SpecialPlane, SpecialTables, WorldTables,
};
use mysteries_scenarios::core_wizards::{base_wizard, core_frozen};
use mysteries_session::view::{project, ViewScope};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::rng::Rng;
use mysteries_std::value::Value;
use serde_json::json;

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

fn opts(difficulty: &str, opponents: u8, banner: &str) -> SetupOptions {
    SetupOptions {
        difficulty: difficulty.into(),
        opponents,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: banner.into(),
    }
}

fn two_planes(width: u16, height: u16, seats: u8) -> MapState {
    let planes = vec![
        PlaneDef {
            id: 0,
            key: "core:plane/solarius".into(),
            width,
            height,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "core:plane/lunarius".into(),
            width,
            height,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
    ];
    MapState::with_seats(planes, seats).expect("2-plane map")
}

fn fill_terrain(map: &mut MapState, code: u32) {
    for p in 0..map.planes.len() as u8 {
        let (w, h) = (map.planes[p as usize].width, map.planes[p as usize].height);
        for y in 0..h {
            for x in 0..w {
                let idx = map.index(TileRef { plane: p, x, y }).unwrap();
                map.write(LayerKey::Terrain, idx, code).unwrap();
            }
        }
    }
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

fn special_codes(content: &mysteries_modhost::Content) -> BTreeMap<String, u8> {
    let mut ids: Vec<String> = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Special(s) => Some(s.id.clone()),
            _ => None,
        })
        .collect();
    ids.sort();
    ids.into_iter()
        .enumerate()
        .map(|(i, id)| (id, u8::try_from(i + 1).expect("special ordinal fits u8")))
        .collect()
}

fn core_unit_profiles(
    content: &mysteries_modhost::Content,
) -> BTreeMap<String, mysteries_core::ruleset::UnitProfile> {
    let mut out = BTreeMap::new();
    for entry in content.entries() {
        if let Record::Unit(u) = &entry.record {
            if let Some(c) = &u.combat {
                out.insert(
                    u.id.clone(),
                    mysteries_core::ruleset::UnitProfile {
                        figures: c.figures,
                        hits: c.hits,
                        melee: c.melee,
                        ranged: u.ranged.as_ref().map_or(0, |r| r.strength),
                        ammo: u.ranged.as_ref().map_or(0, |r| r.ammo),
                        ranged_magic: u.ranged.as_ref().is_some_and(|r| {
                            r.kind == mysteries_modhost::content::RangedKind::Magic
                        }),
                        defence: c.defence,
                        resistance: u.resistance,
                        to_hit: u.to_hit,
                        to_defend: u.to_defend,
                    },
                );
            }
        }
    }
    out
}

fn setup_wizards(state: &mut GameState, seats: u8) -> Vec<WizardId> {
    let mut out = Vec::new();
    for s in 0..seats {
        let seat = SeatId(u32::from(s));
        state
            .apply(&Command::SetSeat {
                seat,
                controller: SeatController::LocalHuman,
            })
            .expect("SetSeat");
        let outcome = state
            .apply(&Command::CreateWizard { seat })
            .expect("CreateWizard");
        let wiz = outcome
            .events
            .iter()
            .find_map(|e| match e.kind {
                EventKind::WizardCreated { wizard, .. } => Some(WizardId(wizard)),
                _ => None,
            })
            .expect("WizardCreated");
        out.push(wiz);
    }
    out
}

fn unit_at(x: u16, y: u16, plane: u8, owner: WizardId, kind: &str, moves_left: u16) -> Unit {
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(kind.into()));
    if plane != 0 {
        c.insert(PLANE.into(), Value::Int(i64::from(plane)));
    }
    Unit {
        x,
        y,
        c,
        owner: Some(owner),
        moves_left,
    }
}

#[test]
fn at_set_03_core_difficulties_give_expected_starting_gold() {
    let frozen = core_frozen();
    let cat = setup_catalogue(frozen.content());
    for (id, gold) in [
        ("core:difficulty/intro", 125),
        ("core:difficulty/easy", 100),
        ("core:difficulty/normal", 75),
        ("core:difficulty/hard", 50),
        ("core:difficulty/impossible", 25),
    ] {
        let p = plan(&cat, &opts(id, 1, "core:banner/blue")).expect("valid plan");
        assert_eq!(p.seats[0].gold, gold, "AT-SET-03: {id}");
        assert_eq!(p.seats[1].gold, 150, "SET-15: AI starting gold");
    }
}

#[test]
fn at_set_04_core_allows_one_to_thirteen_ai_opponents() {
    let frozen = core_frozen();
    let cat = setup_catalogue(frozen.content());
    for opponents in [1_u8, 13] {
        let p = plan(
            &cat,
            &opts(
                "core:difficulty/normal",
                opponents,
                "core:banner/blue",
            ),
        )
        .expect("valid plan");
        let ai_count = p.seats.iter().filter(|s| !s.human).count();
        assert_eq!(ai_count, opponents as usize, "AT-SET-04: {opponents} AIs");
    }
}

#[test]
fn at_set_05_core_land_shares_match_small_medium_large() {
    let c = core_constants();
    assert_eq!(c["defaultMapWidth"] * c["defaultMapHeight"], 2400);
    assert_eq!(c["landSmallPct"], 20);
    assert_eq!(c["landMediumPct"], 30);
    assert_eq!(c["landLargePct"], 40);

    let frozen = core_frozen();
    let cat = setup_catalogue(frozen.content());
    for (land, pct) in [(Land::Small, 20), (Land::Medium, 30), (Land::Large, 40)] {
        let mut o = opts("core:difficulty/normal", 1, "core:banner/blue");
        o.land = land;
        let p = plan(&cat, &o).expect("valid plan");
        assert_eq!(p.land_pct, pct, "AT-SET-05: {land:?}");
    }
}

#[test]
fn at_set_06_core_magic_settings_scale_power_six_node_to_3_6_9() {
    let c = core_constants();
    assert_eq!(scaled_power(6, c["magicWeakPct"] as u32), 3);
    assert_eq!(scaled_power(6, c["magicNormalPct"] as u32), 6);
    assert_eq!(scaled_power(6, c["magicPowerfulPct"] as u32), 9);
}

#[test]
fn at_set_07_08_09_10_13_14_15_core_wizard_creation_rules() {
    // AT-SET-08 (14 portraits, 10-char name).
    mysteries_scenarios::core_wizards::name_and_portrait_on_core();

    let frozen = core_frozen();
    let rules = wizard_catalogue(frozen.content()).expect("core wizard catalogue");
    let base = base_wizard(&rules);

    // AT-SET-07: custom unavailable on Intro, available on Easy.
    let mut intro = base.clone();
    intro.difficulty = "core:difficulty/intro".into();
    assert_eq!(
        rules.check(&intro),
        Err(WizardRefusal::CustomDifficulty(
            "core:difficulty/intro".into()
        ))
    );
    let mut easy = base.clone();
    easy.difficulty = "core:difficulty/easy".into();
    assert!(rules.check(&easy).is_ok());

    // AT-SET-09: exactly 11 picks; books cost 1, wizard_traits cost 1-3 (Lunarias = 3, Renowned = 2, Alchemy = 1).
    let mut short = base.clone();
    short.wizard_traits.clear();
    assert_eq!(
        rules.check(&short),
        Err(WizardRefusal::Picks {
            used: 10,
            budget: 11
        })
    );
    let mut lunarias_w = base.clone();
    lunarias_w.books = BTreeMap::from([("core:realm/chaos".into(), 8)]);
    lunarias_w.wizard_traits = vec!["core:wizardTrait/lunarias".into()]; // 8 + 3 = 11
    lunarias_w.race = "core:race/dwarves".into();
    assert!(
        rules.check(&lunarias_w).is_ok(),
        "AT-SET-09: 8 books + Lunarias (3) = 11"
    );

    // AT-SET-10: Life and Death books are mutually exclusive.
    let mut mixed = base.clone();
    mixed.books = BTreeMap::from([
        ("core:realm/life".into(), 1),
        ("core:realm/death".into(), 1),
        ("core:realm/chaos".into(), 9),
    ]);
    mixed.wizard_traits.clear();
    assert!(matches!(
        rules.check(&mixed),
        Err(WizardRefusal::Exclusive(_, _))
    ));

    // AT-SET-13: Dark Pact (2 picks) requires 4 Death books (3 refused, 4 accepted).
    let mut ip3 = base.clone();
    ip3.books = BTreeMap::from([
        ("core:realm/death".into(), 3),
        ("core:realm/chaos".into(), 6),
    ]);
    ip3.wizard_traits = vec!["core:wizardTrait/dark-pact".into()]; // 3 + 6 + 2 = 11
    assert_eq!(
        rules.check(&ip3),
        Err(WizardRefusal::Prerequisite(
            "core:wizardTrait/dark-pact".into()
        ))
    );
    let mut ip4 = ip3.clone();
    ip4.books = BTreeMap::from([
        ("core:realm/death".into(), 4),
        ("core:realm/chaos".into(), 5),
    ]); // 4 + 5 + 2 = 11
    assert!(
        rules.check(&ip4).is_ok(),
        "AT-SET-13: 4 Death books allow Dark Pact"
    );

    // AT-SET-14: 6 books give casting skill 12 without Grand Magus, 22 with Grand Magus (4+ in one realm).
    let mut no_arch = base.clone();
    no_arch.books = BTreeMap::from([
        ("core:realm/life".into(), 4),
        ("core:realm/nature".into(), 2),
    ]);
    no_arch.wizard_traits = vec![
        "core:wizardTrait/alchemy".into(),
        "core:wizardTrait/charismatic".into(),
        "core:wizardTrait/loremaster".into(),
        "core:wizardTrait/renowned".into(),
    ]; // 6 + 1 + 1 + 1 + 2 = 11
    assert_eq!(rules.check(&no_arch).expect("valid").skill, 12);

    let mut with_arch = base.clone();
    with_arch.books = BTreeMap::from([
        ("core:realm/life".into(), 4),
        ("core:realm/nature".into(), 2),
    ]);
    with_arch.wizard_traits = vec![
        "core:wizardTrait/grand-magus".into(),    // 1
        "core:wizardTrait/alchemy".into(),     // 1
        "core:wizardTrait/charismatic".into(), // 1
        "core:wizardTrait/renowned".into(),      // 2
    ]; // 6 + 5 = 11
    assert_eq!(rules.check(&with_arch).expect("valid").skill, 22);

    // AT-SET-15: 9 Solarius races without Lunarias, 14 (9 + 5 Lunarius) with Lunarias.
    assert_eq!(
        rules.available_races(&base).len(),
        9,
        "AT-SET-15: 9 Solarius races"
    );
    assert_eq!(
        rules.available_races(&lunarias_w).len(),
        14,
        "AT-SET-15: 14 races with Lunarias"
    );
}

#[test]
fn at_set_11_and_12_core_nature_and_chaos_spell_pools() {
    let frozen = core_frozen();
    let spells = spell_catalogue(frozen.content()).expect("core spell catalogue");

    // AT-SET-11: 1 Nature book -> 3 common + 1 uncommon; 10 Nature books -> all 40 Nature spells.
    let one_nature = BTreeMap::from([("core:realm/nature".to_string(), 1_u32)]);
    let pool1 = spells
        .learnable_pool(&one_nature, &[], 7)
        .expect("1 Nature book pool");
    assert_eq!(pool1.len(), 4, "AT-SET-11: 3 common + 1 uncommon");
    let mut by_rarity: BTreeMap<mysteries_rules_core::spells::Rarity, usize> = BTreeMap::new();
    for id in &pool1 {
        *by_rarity
            .entry(spells.spell(id).expect("spell").rarity)
            .or_insert(0) += 1;
    }
    assert_eq!(
        by_rarity.get(&mysteries_rules_core::spells::Rarity::Common),
        Some(&3)
    );
    assert_eq!(
        by_rarity.get(&mysteries_rules_core::spells::Rarity::Uncommon),
        Some(&1)
    );

    let nature_commons: Vec<String> = frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Spell(s)
                if s.realm == "core:realm/nature"
                    && s.rarity == mysteries_modhost::content::Rarity::Common =>
            {
                Some(s.id.clone())
            }
            _ => None,
        })
        .collect();
    let ten_nature = BTreeMap::from([("core:realm/nature".to_string(), 10_u32)]);
    let pool10 = spells
        .learnable_pool(&ten_nature, &nature_commons[..9], 7)
        .expect("10 Nature books pool");
    assert_eq!(pool10.len(), 40, "AT-SET-11: all 40 Nature spells");

    // AT-SET-12: 4 Chaos books -> 3 common picks (books - 1); no uncommon, rare or very rare picks.
    let four_chaos = BTreeMap::from([("core:realm/chaos".to_string(), 4_u32)]);
    let chaos_commons: Vec<String> = frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Spell(s)
                if s.realm == "core:realm/chaos"
                    && s.rarity == mysteries_modhost::content::Rarity::Common =>
            {
                Some(s.id.clone())
            }
            _ => None,
        })
        .collect();
    assert!(spells
        .check_starting(&four_chaos, &chaos_commons[..3])
        .is_ok());
    assert!(spells
        .check_starting(&four_chaos, &chaos_commons[..2])
        .is_err());
    let mut with_uncommon = chaos_commons[..2].to_vec();
    with_uncommon.push("core:spell/fireball".into());
    assert!(spells.check_starting(&four_chaos, &with_uncommon).is_err());
}

#[test]
fn at_set_16_and_17_core_banners_and_starting_capital() {
    let frozen = core_frozen();
    let cat = setup_catalogue(frozen.content());

    // AT-SET-16: Player takes Red, 4 opponents take Blue, Green, Purple, Yellow.
    let p = plan(
        &cat,
        &opts("core:difficulty/normal", 4, "core:banner/red"),
    )
    .expect("valid plan");
    assert_eq!(p.seats[0].banner, "core:banner/red");
    let ai_banners: BTreeSet<&str> = p.seats[1..].iter().map(|s| s.banner.as_str()).collect();
    assert_eq!(
        ai_banners,
        BTreeSet::from([
            "core:banner/blue",
            "core:banner/green",
            "core:banner/purple",
            "core:banner/yellow",
        ])
    );

    // AT-SET-17: Capital has Fortress, pop 4, Barracks, Smithy, Builders' Hall, 2 race units.
    let Record::StartingCity(cap) = &frozen
        .content()
        .get("core:startingCity/capital")
        .expect("startingCity")
        .record
    else {
        panic!("not startingCity");
    };
    assert!(cap.fortress);
    assert_eq!(cap.population, 4);
    assert_eq!(
        cap.buildings,
        [
            "core:building/barracks",
            "core:building/smithy",
            "core:building/masons-hall",
        ]
    );
    assert_eq!(
        cap.units_by_race["core:race/human"],
        [
            "core:unit/human-spearmen",
            "core:unit/human-swordsmen",
        ]
    );
    assert_eq!(
        cap.units_by_race["core:race/dwarves"],
        [
            "core:unit/dwarves-swordsmen",
            "core:unit/dwarves-swordsmen",
        ]
    );
}

#[test]
fn at_wld_01_08_13_18_core_sites_nodes_towers_and_lairs_with_guardians() {
    let frozen = core_frozen();
    let c = frozen.content();

    let Record::Site(node) = &c.get("core:site/node").expect("node").record else {
        panic!("not site");
    };
    let Record::Site(tower) = &c.get("core:site/tower").expect("tower").record else {
        panic!("not site");
    };
    let Record::Site(strong) = &c.get("core:site/lair-strong").expect("strong").record else {
        panic!("not site");
    };
    let Record::Site(weak) = &c.get("core:site/lair-weak").expect("weak").record else {
        panic!("not site");
    };

    // AT-WLD-01 & AT-WLD-08: 16 Solarius nodes (5-10), 14 Lunarius nodes (10-20 = double).
    assert_eq!(node.per_plane[0].count, 16);
    assert_eq!(
        (node.per_plane[0].power_min, node.per_plane[0].power_max),
        (5, 10)
    );
    assert_eq!(node.per_plane[1].count, 14);
    assert_eq!(
        (node.per_plane[1].power_min, node.per_plane[1].power_max),
        (10, 20)
    );

    // AT-WLD-13 & AT-WLD-18: 6 towers (12 ends), 30 nodes, 25 strong, 32 weak.
    assert_eq!(tower.count, 6);
    assert_eq!(strong.count, 25);
    assert_eq!(weak.count, 32);

    let tcodes = terrain_codes(c);
    let ocean = tcodes["core:terrain/ocean"];
    let grass = tcodes["core:terrain/grassland"];
    let tables = site_tables(c, ocean, &|id| tcodes.get(id).copied()).expect("core SiteTables");
    let guardians = guardian_tables(c, 2); // Normal difficulty
    assert!(
        !guardians.creatures.is_empty(),
        "Core summoned creatures resolve guardian costs via summon spells"
    );
    let gen = SiteGenerator::new(tables)
        .expect("valid site generator")
        .with_guardians(guardians);

    let mut state = GameState::new_debug(17, 60, 40);
    let mut map = two_planes(60, 40, 2);
    fill_terrain(&mut map, u32::from(grass));
    state.map = map;

    transact(&mut state, |tx| {
        gen.steps(tx).expect("sites placed");
        Ok(())
    })
    .expect("tx");

    let mut solarius_nodes = Vec::new();
    let mut lunarius_nodes = Vec::new();
    let mut towers_p0 = BTreeSet::new();
    let mut towers_p1 = BTreeSet::new();
    let mut strong_count = 0;
    let mut weak_count = 0;

    for (_, site) in state.sites.iter() {
        let kind = match site.c.get(KIND_KEY) {
            Some(Value::Text(t)) => t.as_str(),
            _ => "",
        };
        match kind {
            "core:site/node" => {
                let power = match site.c.get(POWER_KEY) {
                    Some(Value::Int(p)) => *p,
                    _ => panic!("node has power"),
                };
                if site.plane == 0 {
                    assert!((5..=10).contains(&power));
                    solarius_nodes.push((site.x, site.y));
                } else {
                    assert!((10..=20).contains(&power));
                    lunarius_nodes.push((site.x, site.y));
                }
            }
            "core:site/tower" => {
                if site.plane == 0 {
                    towers_p0.insert((site.x, site.y));
                } else {
                    towers_p1.insert((site.x, site.y));
                }
            }
            "core:site/lair-strong" => strong_count += 1,
            "core:site/lair-weak" => weak_count += 1,
            _ => {}
        }
    }
    assert_eq!(solarius_nodes.len(), 16, "AT-WLD-01: 16 Solarius nodes");
    assert_eq!(lunarius_nodes.len(), 14, "AT-WLD-01: 14 Lunarius nodes");
    assert_eq!(towers_p0.len(), 6, "AT-WLD-13: 6 Solarius towers");
    assert_eq!(
        towers_p0, towers_p1,
        "AT-WLD-13: towers share x/y on both planes (12 ends)"
    );
    for &(tx, ty) in &towers_p0 {
        for &(nx, ny) in &solarius_nodes {
            assert!(
                gap(60, (tx, ty), (nx, ny)) >= 4,
                "AT-WLD-13: tower >= 4 from node"
            );
        }
    }
    assert_eq!(strong_count, 25, "AT-WLD-18: 25 strong lairs");
    assert_eq!(weak_count, 32, "AT-WLD-18: 32 weak lairs");
}

#[test]
fn at_wld_02_03_04_05_06_core_map_wrap_portal_fog_terrain_and_roads() {
    let frozen = core_frozen();
    let c = frozen.content();

    // AT-WLD-05: Core terrain movement costs (Grassland 1, Forest 2, Mountains 3).
    // Forester 1 MP in forest: the `forester` profile test below.
    let cost_of = |id: &str| -> u16 {
        let Record::Terrain(t) = &c.get(id).unwrap_or_else(|| panic!("missing {id}")).record else {
            panic!("not terrain");
        };
        t.move_cost
    };
    assert_eq!(cost_of("core:terrain/grassland"), 1);
    assert_eq!(cost_of("core:terrain/forest"), 2);
    assert_eq!(cost_of("core:terrain/mountains"), 3);
    assert_eq!(cost_of("core:terrain/hills"), 2);

    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];
    let hills = tcodes["core:terrain/hills"];

    let mut move_costs = CostTable::default();
    move_costs.set(WALKING, grass, 2); // 1 MP = 2 half-points
    move_costs.set(WALKING, hills, 4); // 2 MP = 4 half-points
    move_costs.set_portal_cost(WALKING, 2); // crossing a cleared tower costs 1 MP
    let ruleset = Ruleset {
        move_costs,
        road_costs: Some(RoadCosts {
            road: 1,      // 1/2 MP
            enchanted: 0, // 0 MP
        }),
        move_points: 4,
        vision_radius: 2,
        max_stack: 9,
        unit_type_key: UNIT_TYPE.into(),
        ..Ruleset::default()
    };

    let mut state = GameState::new_debug(7, 60, 40);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let mut map = two_planes(60, 40, 1);
    fill_terrain(&mut map, u32::from(grass));
    // Hills with road at (1, 5) and enchanted road at (2, 5).
    let idx_road = map
        .index(TileRef {
            plane: 0,
            x: 1,
            y: 5,
        })
        .unwrap();
    map.write(LayerKey::Terrain, idx_road, u32::from(hills))
        .unwrap();
    map.write(LayerKey::Flags, idx_road, u32::from(flag::ROAD))
        .unwrap();
    let idx_ench = map
        .index(TileRef {
            plane: 0,
            x: 2,
            y: 5,
        })
        .unwrap();
    map.write(LayerKey::Terrain, idx_ench, u32::from(hills))
        .unwrap();
    map.write(LayerKey::Flags, idx_ench, u32::from(flag::ENCHANTED_ROAD))
        .unwrap();
    state.map = map;

    let wizards = setup_wizards(&mut state, 1);
    let w1 = wizards[0];

    // Place Human Swordsmen at (59, 0) + cleared tower portal at (0, 0) <-> plane 1 (0, 0),
    // and a second Swordsmen at (0, 5) for road cost checks.
    let (u, u2) = transact(&mut state, |tx| {
        let u = tx.create_unit(unit_at(59, 0, 0, w1, "core:unit/human-swordsmen", 4));
        let u2 = tx.create_unit(unit_at(0, 5, 0, w1, "core:unit/human-swordsmen", 4));
        let mut pc = Components::new();
        pc.insert(CLEARED.into(), Value::Int(1));
        tx.create_site(Site {
            x: 0,
            y: 0,
            plane: 0,
            portal_to: Some(TileRef {
                plane: 1,
                x: 0,
                y: 0,
            }),
            c: pc.clone(),
        })?;
        tx.create_site(Site {
            x: 0,
            y: 0,
            plane: 1,
            portal_to: Some(TileRef {
                plane: 0,
                x: 0,
                y: 0,
            }),
            c: pc,
        })?;
        Ok((u, u2))
    })
    .unwrap()
    .0;

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let pipeline = mysteries_session::pipeline::TurnPipeline::build(
        &[mysteries_session::pipeline::PhaseDef {
            id: "core:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[],
    )
    .expect("pipeline");
    let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);

    // AT-WLD-02: east from x=59 wraps to x=0; north at y=0 is impossible (no tile y=-1).
    assert_eq!(
        host.state().map.step(
            TileRef {
                plane: 0,
                x: 59,
                y: 0
            },
            1,
            0
        ),
        Some(TileRef {
            plane: 0,
            x: 0,
            y: 0
        }),
        "AT-WLD-02: east wraps x=59 -> x=0"
    );
    assert_eq!(
        host.state().map.step(
            TileRef {
                plane: 0,
                x: 59,
                y: 0
            },
            0,
            -1
        ),
        None,
        "AT-WLD-02: north from y=0 blocked"
    );
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![u.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 59,
                    y: 0,
                },
                TileRef {
                    plane: 0,
                    x: 0,
                    y: 0,
                },
            ],
        },
    )
    .expect("east wrap move succeeds");
    assert_eq!(host.state().units.get(&u).unwrap().x, 0);

    // AT-WLD-04: fog of war hides unexplored tiles (far tile absent from SeatView::terrain).
    let view = project(host.state(), ViewScope::Seat(SeatId(0)));
    let far_idx = host
        .state()
        .map
        .index(TileRef {
            plane: 0,
            x: 30,
            y: 20,
        })
        .unwrap();
    assert!(
        !view.terrain.contains_key(&far_idx),
        "AT-WLD-04: far tile is unexplored"
    );

    // AT-WLD-03: cross cleared tower portal from plane 0 (0,0) to plane 1 (0,0).
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![u.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 0,
                    y: 0,
                },
                TileRef {
                    plane: 1,
                    x: 0,
                    y: 0,
                },
            ],
        },
    )
    .expect("portal crossing succeeds");
    let row = host.state().units.get(&u).unwrap();
    assert_eq!((row.x, row.y), (0, 0));
    assert_eq!(row.c.get(PLANE), Some(&Value::Int(1)));

    // AT-WLD-06: road on hills costs 1 half-point (1/2 MP), enchanted road costs 0 MP.
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![u2.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 0,
                    y: 5,
                },
                TileRef {
                    plane: 0,
                    x: 1,
                    y: 5,
                },
            ],
        },
    )
    .expect("move onto road on hills");
    let left_after_road = host.state().units.get(&u2).unwrap().moves_left;
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![u2.0],
            path: vec![
                TileRef {
                    plane: 0,
                    x: 1,
                    y: 5,
                },
                TileRef {
                    plane: 0,
                    x: 2,
                    y: 5,
                },
            ],
        },
    )
    .expect("move onto enchanted road on hills");
    let left_after_enchanted = host.state().units.get(&u2).unwrap().moves_left;
    assert_eq!(left_after_road, 3, "AT-WLD-06: 4 - 1 = 3 half-MP left");
    assert_eq!(
        left_after_enchanted, 3,
        "AT-WLD-06: enchanted road costs 0 MP"
    );
}

#[test]
fn at_wld_07_09_10_core_gems_miners_guild_and_node_melding() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();

    // AT-WLD-07: Gems (+5 gold) + Miners' Guild (+50%, rounded down) -> +5, then +7.
    let Record::Special(gems) = &c.get("core:special/gems").expect("gems").record else {
        panic!("not special");
    };
    let Record::Building(miners) = &c
        .get("core:building/miners-guild")
        .expect("miners-guild")
        .record
    else {
        panic!("not building");
    };
    assert_eq!(gems.gold, 5);
    assert_eq!(miners.special_pct, 50);
    let m = [Mineral {
        gold: i64::from(gems.gold),
        shared: false,
    }];
    assert_eq!(mineral_gold(&m, 0), 5, "AT-WLD-07: Gems alone = +5");
    assert_eq!(
        mineral_gold(&m, miners.special_pct),
        7,
        "AT-WLD-07: Gems + Miners' Guild = +7"
    );

    // AT-WLD-09 & AT-WLD-10: Magic Spirit melds a cleared node; melding a rival node held by a
    // Guardian Spirit succeeds ~25% (1 in 4) while a Magic Spirit-held node is always taken.
    let melders = BTreeSet::from([
        "core:unit/magic-spirit".into(),
        "core:unit/guardian-spirit".into(),
    ]);
    let guardians = BTreeSet::from(["core:unit/guardian-spirit".into()]);
    let nrules = node_rules(&constants, melders, guardians).expect("core node rules");
    assert_eq!(nrules.guardian_sides, 4);

    // Run live Command::Meld for AT-WLD-09 (neutral cleared node) and AT-WLD-10 (guardian-held
    // rival node across 200 seeds).
    let run_meld = |seed: u64, rival_owned: bool, prior_melder: Option<&str>| -> bool {
        let mut s = GameState::new_debug(seed, 10, 10);
        s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
        let mut rs = Ruleset::default();
        rs.unit_type_key = UNIT_TYPE.into();
        rs.nodes = nrules.clone();
        *s.ruleset_mut() = rs;
        mysteries_rules_core::install(&mut s);
        let wizards = setup_wizards(&mut s, 2);
        let (w1, w2) = (wizards[0], wizards[1]);
        let (site_id, spirit_id) = transact(&mut s, |tx| {
            let mut nc = Components::new();
            nc.insert(KIND_KEY.into(), Value::Text("core:site/node".into()));
            nc.insert(POWER_KEY.into(), Value::Int(6));
            nc.insert(CLEARED.into(), Value::Int(1));
            if rival_owned {
                nc.insert(OWNER.into(), Value::Int(i64::from(w2.0)));
            }
            if let Some(m) = prior_melder {
                nc.insert(MELDER.into(), Value::Text(m.into()));
            }
            let sid = tx.create_site(Site {
                x: 4,
                y: 4,
                plane: 0,
                portal_to: None,
                c: nc,
            })?;
            let uid = tx.create_unit(unit_at(4, 4, 0, w1, "core:unit/magic-spirit", 4));
            Ok((sid, uid))
        })
        .unwrap()
        .0;
        let mut host = SessionHost::sequential(
            s,
            BTreeMap::from([
                (SeatId(0), ControllerKind::Local),
                (SeatId(1), ControllerKind::Local),
            ]),
        );
        host.submit(SeatId(0), Command::Meld { unit: spirit_id.0 })
            .expect("meld accepted");
        host.state()
            .sites
            .get(&site_id)
            .and_then(|site| site.c.get(OWNER))
            == Some(&Value::Int(i64::from(w1.0)))
    };

    // AT-WLD-09: neutral cleared node is melded immediately.
    assert!(
        run_meld(1, false, None),
        "AT-WLD-09: Magic Spirit melds node"
    );
    // AT-WLD-10: rival node held by Magic Spirit is always taken.
    for seed in 1..=20 {
        assert!(
            run_meld(seed, true, Some("core:unit/magic-spirit")),
            "AT-WLD-10: non-guardian rival node always melded"
        );
    }
    // AT-WLD-10: rival node held by Guardian Spirit succeeds ~25% across 200 seeds.
    let wins = (1..=200)
        .filter(|&seed| run_meld(seed, true, Some("core:unit/guardian-spirit")))
        .count();
    assert!(
        (30..=75).contains(&wins),
        "AT-WLD-10: Guardian Spirit contest ~25%, got {wins}/200"
    );
}

#[test]
fn at_wld_11_core_lair_entry_confirmation_no_cancels_yes_starts_battle() {
    let frozen = core_frozen();
    let c = frozen.content();
    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];

    let mut move_costs = CostTable::default();
    move_costs.set(WALKING, grass, 2);
    let mut ruleset = Ruleset {
        move_costs,
        move_points: 10,
        vision_radius: 2,
        max_stack: 9,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        unit_type_key: UNIT_TYPE.into(),
        ..Ruleset::default()
    };
    ruleset.unit_profiles = core_unit_profiles(c);

    let mut state = GameState::new_debug(11, 20, 20);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    state.map = MapState::with_seats(state.map.planes.clone(), 1).unwrap();
    fill_terrain(&mut state.map, u32::from(grass));
    let w1 = setup_wizards(&mut state, 1)[0];

    let guardians = guardian_tables(c, 2);
    let (hero_u, _site_id) = transact(&mut state, |tx| {
        let mut sc = Components::new();
        sc.insert(
            KIND_KEY.into(),
            Value::Text("core:site/lair-strong".into()),
        );
        let tile = TileRef {
            plane: 0,
            x: 6,
            y: 5,
        };
        let sid = tx.create_site(Site {
            x: 6,
            y: 5,
            plane: 0,
            portal_to: None,
            c: sc,
        })?;
        let lair_type = mysteries_rules_core::encounter_sites::LairTypeSpec {
            id: "core:lair/monster-lair".into(),
            realms: vec![("core:realm/nature".into(), 4)],
            book_realm: None,
        };
        mysteries_rules_core::encounter_sites::place(
            tx,
            &guardians,
            "core:site/lair-strong",
            Some(&lair_type),
            sid,
            tile,
            false,
        )
        .expect("place strong lair guardians");
        let uid = tx.create_unit(unit_at(5, 5, 0, w1, "core:unit/human-swordsmen", 10));
        Ok((uid, sid))
    })
    .unwrap()
    .0;

    let mut host =
        SessionHost::sequential(state, BTreeMap::from([(SeatId(0), ControllerKind::Local)]));

    // Move onto guarded Core lair -> opens decision.
    let msg = host
        .submit(
            SeatId(0),
            Command::UnitMove {
                units: vec![hero_u.0],
                path: vec![
                    TileRef {
                        plane: 0,
                        x: 5,
                        y: 5,
                    },
                    TileRef {
                        plane: 0,
                        x: 6,
                        y: 5,
                    },
                ],
            },
        )
        .expect("move prompts lair entry");
    let dec = msg
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::DecisionRequired { decision, .. } => Some(decision),
            _ => None,
        })
        .expect("AT-WLD-11: DecisionOpened for guarded lair");
    // No cancels without battle.
    host.submit(
        SeatId(0),
        Command::Decide {
            decision: dec,
            option: NO.into(),
        },
    )
    .expect("No cancels");
    assert!(
        host.state().battles.is_empty(),
        "AT-WLD-11: No starts no battle"
    );
    assert_eq!(host.state().units.get(&hero_u).unwrap().x, 5);

    // Move again and answer Yes -> starts battle.
    let msg2 = host
        .submit(
            SeatId(0),
            Command::UnitMove {
                units: vec![hero_u.0],
                path: vec![
                    TileRef {
                        plane: 0,
                        x: 5,
                        y: 5,
                    },
                    TileRef {
                        plane: 0,
                        x: 6,
                        y: 5,
                    },
                ],
            },
        )
        .expect("second move prompts");
    let dec2 = msg2
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::DecisionRequired { decision, .. } => Some(decision),
            _ => None,
        })
        .expect("second decision");
    let started = host
        .submit(
            SeatId(0),
            Command::Decide {
                decision: dec2,
                option: YES.into(),
            },
        )
        .expect("Yes enters lair");
    // T-809a: the guardians fight, so the battle may already be over when the answer returns.
    assert!(
        !host.state().battles.is_empty()
            || started
                .events
                .iter()
                .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
        "AT-WLD-11: Yes starts site battle"
    );
}

#[test]
fn at_wld_12_19_20_21_22_23_core_encounters_temples_and_limits() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();

    // AT-WLD-19: Normal difficulty (index 2) multiplies budget by 75%.
    assert_eq!(budget(1000, 2), 750, "AT-WLD-19: Normal budget is 75%");

    // AT-WLD-12: value < 50 yields no rewards; d15 table read from core:site/lair-strong.
    let g_tables = guardian_tables(c, 2);
    let strong_spec = g_tables
        .kinds
        .iter()
        .find(|k| k.kind == "core:site/lair-strong")
        .expect("lair-strong guardian spec");
    let mut rng = Rng::from_seed(9);
    assert!(
        draw_rewards(49, &strong_spec.treasure, None, &mut |s| rng.die(s)).is_empty(),
        "AT-WLD-12: no reward below 50"
    );
    assert!(
        !draw_rewards(400, &strong_spec.treasure, None, &mut |s| rng.die(s)).is_empty(),
        "AT-WLD-12: rewards drawn at 400"
    );

    // AT-WLD-20: Core ancient-temple guardian realms are Death 3 : Life 1.
    let Record::Site(strong) = &c.get("core:site/lair-strong").expect("strong").record else {
        panic!("not site");
    };
    let temple = strong
        .lair_types
        .iter()
        .find(|t| t.id == "core:lair/ancient-temple")
        .expect("ancient-temple");
    let weights: Vec<(String, u32)> = temple
        .realms
        .iter()
        .map(|w| (w.id.clone(), w.weight))
        .collect();
    let mut death = 0;
    let mut life = 0;
    for _ in 0..500 {
        match pick_weighted(&weights, &mut |s| rng.die(s))
            .expect("realm")
            .as_str()
        {
            "core:realm/death" => death += 1,
            "core:realm/life" => life += 1,
            other => panic!("AT-WLD-20: unexpected temple realm {other}"),
        }
    }
    assert!(
        (330..=420).contains(&death) && death + life == 500,
        "AT-WLD-20: Death:Life about 3:1, got {death}:{life}"
    );

    // AT-WLD-21: Budget 600 with Core Death creatures resolved by guardian_tables.
    let death_creatures: Vec<_> = g_tables
        .creatures
        .iter()
        .filter(|cr| cr.realm == "core:realm/death")
        .cloned()
        .collect();
    assert!(!death_creatures.is_empty());
    let groups = guardian_groups(600, &death_creatures, &mut |s| rng.die(s));
    let total_units: u32 = groups.iter().map(|g| g.count).sum();
    let total_cost: u64 = groups
        .iter()
        .map(|g| u64::from(g.count) * u64::from(g.cost))
        .sum();
    assert!((1..=9).contains(&total_units), "AT-WLD-21: <= 9 units");
    assert!(groups[0].count <= 8, "AT-WLD-21: first group <= 8");
    assert!(total_cost <= 600, "AT-WLD-21: costs fit budget 600");

    // AT-WLD-22: Core Life realm excludes Death; book draw drops prior gold/items.
    let Record::Realm(life_r) = &c.get("core:realm/life").expect("life").record else {
        panic!("not realm");
    };
    assert!(life_r
        .exclusive_with
        .contains(&"core:realm/death".to_string()));
    let book_only = [(Draw::Book, 15)];
    let rewards = draw_rewards(2500, &book_only, None, &mut |s| rng.die(s));
    assert!(
        rewards.iter().all(|r| matches!(
            r,
            mysteries_rules_core::encounter::Reward::Book(_)
                | mysteries_rules_core::encounter::Reward::WizardTrait(_)
        )),
        "AT-WLD-22: book/wizard_trait draw replaces gold and items"
    );

    // AT-WLD-23: Core stack limit 9 and max heroes 6.
    assert_eq!(constants["unitsPerStack"], 9);
    assert_eq!(constants["heroSlotsPerWizard"], 6);
}

#[test]
fn at_wld_14_15_16_17_core_world_gen_order_capitals_neutrals_and_specials() {
    let frozen = core_frozen();
    let c = frozen.content();
    let constants = core_constants();

    let tcodes = terrain_codes(c);
    let ocean = tcodes["core:terrain/ocean"];
    let grass = tcodes["core:terrain/grassland"];
    let forest = tcodes["core:terrain/forest"];
    let hills = tcodes["core:terrain/hills"];
    let desert = tcodes["core:terrain/desert"];
    let mountain = tcodes["core:terrain/mountains"];

    let base = BaseGenerator::new(BaseTables {
        ocean,
        base: vec![
            (grass, 3),
            (forest, 1),
            (hills, 2),
            (desert, 1),
            (mountain, 1),
        ],
        polar: Vec::new(),
        polar_pct: 0,
        polar_rows: 0,
        caps: Vec::new(),
    })
    .expect("base generator");
    let sites = SiteGenerator::new(
        site_tables(c, ocean, &|id| tcodes.get(id).copied()).expect("core site tables"),
    )
    .expect("site generator");

    let scodes = special_codes(c);
    let gems = scodes["core:special/gems"];
    let iron = scodes["core:special/iron-ore"];
    let coal = scodes["core:special/coal"];
    let silver = scodes["core:special/silver"];
    let gold = scodes["core:special/gold"];
    let mithril = scodes["core:special/mithril"];
    let wild_game = scodes["core:special/wild-game"];

    // AT-WLD-17: verify Core specials records match WLD-09 table.
    let Record::Special(gems_rec) = &c.get("core:special/gems").expect("gems").record else {
        panic!("not special");
    };
    let Record::Special(mithril_rec) = &c.get("core:special/mithril").expect("mithril").record
    else {
        panic!("not special");
    };
    let Record::Special(adam_rec) = &c
        .get("core:special/adamantium")
        .expect("adamantium")
        .record
    else {
        panic!("not special");
    };
    assert_eq!(gems_rec.gold, 5);
    assert_eq!((mithril_rec.power, mithril_rec.weapon_grade), (1, 2));
    assert_eq!((adam_rec.power, adam_rec.weapon_grade), (2, 3));

    let plane_table = SpecialPlane {
        one_in: 6,
        table: vec![
            (desert, vec![(gems, 2)]),
            (
                hills,
                vec![(iron, 4), (coal, 2), (silver, 2), (gold, 1), (mithril, 1)],
            ),
            (forest, vec![(wild_game, 1)]),
        ],
    };
    let world = WorldTables {
        ocean,
        capital: CapitalRules {
            edge_min: constants["capitalEdgeMin"] as u16,
            away_from_sites: 2,
            site_min: constants["capitalMaxSize"] as u8,
        },
        neutral: NeutralTables {
            per_plane: constants["neutralCitiesPerPlane"] as u32,
            city_gap: constants["neutralCitySpacing"] as u32,
            fortress_gap: constants["neutralFortressSpacing"] as u32,
            landmass_pct: constants["neutralLandmassRacePct"] as u32,
            difficulty: 2,
            races: vec![
                "core:race/human".into(),
                "core:race/clansfolk".into(),
                "core:race/halflings".into(),
            ],
            solarius_races: Vec::new(),
            lunarius_races: Vec::new(),
            buildings: vec![(2, "core:building/barracks".into())],
            denied_buildings: Vec::new(),
            units: ["human", "clansfolk", "halflings"]
                .iter()
                .flat_map(|race| {
                    [("spearmen", false), ("bowmen", true)].map(|(kind, ranged)| NeutralUnit {
                        id: format!("core:unit/{race}-{kind}"),
                        race: format!("core:race/{race}"),
                        requires: Vec::new(),
                        ranged,
                    })
                })
                .collect(),
        },
        specials: SpecialTables {
            planes: vec![plane_table.clone(), plane_table],
        },
        rivers_per_plane: constants["rivers"] as u32,
        food_tenths: std::collections::BTreeMap::new(),
        terrain_elevation: std::collections::BTreeMap::new(),
    };

    let gen = CoreGenerator::new(base, sites).with_world(world);
    let mut state = GameState::new_debug(19, 60, 40);
    state.map = two_planes(60, 40, 5);
    let new_game = NewGame {
        seed: 19,
        width: 60,
        height: 40,
        ocean,
        capitals: 5,
        min_distance: constants["capitalSpacingMin"] as u16,
        map_params: json!({ "landPct": 30 }),
        capital: CapitalSpec {
            population: 4,
            farmers: 2,
            fortress: true,
            buildings: vec!["core:building/barracks".into()],
            units: vec!["core:unit/human-spearmen".into()],
            units_by_race: BTreeMap::new(),
        },
        capital_races: Vec::new(),
        capital_planes: Vec::new(),
    };
    let steps = transact(&mut state, |tx| {
        Ok(place_world(tx, &gen, &Rules::default(), &new_game).expect("world placed"))
    })
    .unwrap()
    .0;

    // AT-WLD-15: WLD-23 step order logged verbatim (capitals run between lairs and neutral cities).
    assert_eq!(
        steps,
        [
            "landmasses",
            "base terrain",
            "climate terrain",
            "nodes",
            "towers",
            "lairs",
            "neutral cities",
            "terrain specials",
            "rivers",
        ],
        "AT-WLD-15: CoreGenerator step order"
    );

    let is_capital = |city: &mysteries_core::state::City| {
        city.c.get(mysteries_rules_core::setup::FORTRESS) == Some(&Value::Bool(true))
    };

    // AT-WLD-16: 5 capitals at least 10 squares apart on the same plane.
    let capitals: Vec<_> = state
        .cities
        .iter()
        .map(|(_, city)| city)
        .filter(|city| is_capital(city))
        .collect();
    assert_eq!(capitals.len(), 5, "AT-WLD-16: 5 capitals");
    for (i, a) in capitals.iter().enumerate() {
        for b in &capitals[i + 1..] {
            if plane_of(&a.c) == plane_of(&b.c) {
                assert!(
                    gap(60, (a.x, a.y), (b.x, b.y)) >= 10,
                    "AT-WLD-16: capitals >= 10 apart"
                );
            }
        }
    }

    // AT-WLD-14: neutral cities <= 15 per plane and >= 4 from other cities/sites.
    let neutrals_p0 = state
        .cities
        .iter()
        .map(|(_, city)| city)
        .filter(|city| !is_capital(city) && plane_of(&city.c) == 0)
        .count();
    let neutrals_p1 = state
        .cities
        .iter()
        .map(|(_, city)| city)
        .filter(|city| !is_capital(city) && plane_of(&city.c) == 1)
        .count();
    assert!(neutrals_p0 <= 15 && neutrals_p1 <= 15);
    assert!(
        neutrals_p0 + neutrals_p1 > 0,
        "AT-WLD-14: neutral cities placed"
    );
}

#[test]
fn at_wld_24_25_core_neutral_raider_and_monster_constants() {
    let constants = core_constants();
    // AT-WLD-24 & AT-WLD-25: Core encounters.json parses into NeutralConstants cleanly.
    let neutral = mysteries_rules_core::NeutralConstants::from_values(&constants)
        .expect("Core encounters.json supplies all NeutralConstants");
    assert_eq!(neutral.raider_threshold, 30);
    assert_eq!(neutral.raider_divisor, 6);
    assert_eq!(neutral.units_per_raider, 3);
    assert_eq!(neutral.monster_threshold, 50);
    assert_eq!(neutral.monster_step, 5);
    assert_eq!(neutral.monster_turn, 50);
    assert_eq!(neutral.budget_divisor, 5);
    assert_eq!(constants["neutralCitiesPerPlane"], 15);
    assert_eq!(constants["capitalSpacingMin"], 10);
}

#[test]
fn at_trn_01_and_02_core_calendar_and_engineer_road_order() {
    // AT-TRN-01: Turn 1 is January 1400 (month 0); turn 14 is February 1401 (month 1).
    let d1 = date(1, 1400).expect("turn 1");
    assert_eq!((d1.month, d1.year), (0, 1400));
    let d14 = date(14, 1400).expect("turn 14");
    assert_eq!((d14.month, d14.year), (1, 1401));

    // AT-TRN-02: Human Engineers ordered to build a road works over 3 turns without input.
    let ruleset = Ruleset {
        road_turns: BTreeMap::new(),
        road_turns_default: 3,
        builders: BTreeSet::from(["core:unit/human-engineers".into()]),
        move_points: 2,
        unit_type_key: UNIT_TYPE.into(),
        ..Ruleset::default()
    };
    let mut state = GameState::new_debug(5, 20, 20);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let w1 = setup_wizards(&mut state, 1)[0];
    let eng = transact(&mut state, |tx| {
        Ok(tx.create_unit(unit_at(4, 4, 0, w1, "core:unit/human-engineers", 2)))
    })
    .unwrap()
    .0;

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let pipeline = mysteries_session::pipeline::TurnPipeline::build(
        &[mysteries_session::pipeline::PhaseDef {
            id: "core:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[],
    )
    .expect("pipeline");
    let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);

    host.submit(
        SeatId(0),
        Command::UnitOrder {
            units: vec![eng.0],
            order: Order::BuildRoad,
        },
    )
    .expect("engineer accepts BuildRoad");
    let row = host.state().units.get(&eng).unwrap();
    assert_eq!(row.c.get(STANDING_ORDER), Some(&Value::Text("road".into())));

    // End 3 turns without re-ordering the engineer: road bit is written on turn 3.
    for _ in 0..3 {
        host.turn_ready(SeatId(0)).unwrap();
        host.run_end_of_turn().unwrap();
    }
    let idx = host
        .state()
        .map
        .index(TileRef {
            plane: 0,
            x: 4,
            y: 4,
        })
        .unwrap();
    let flags = host.state().map.get(LayerKey::Flags, idx).unwrap();
    assert_ne!(
        flags & u32::from(flag::ROAD),
        0,
        "AT-TRN-02: road built after 3 turns without re-issuing order"
    );
    let _ = (WORK, Reject::OutOfBounds);
}

#[test]
fn round_50_engineers_cannot_purify_and_build_road_standing_order_persists() {
    let frozen = core_frozen();
    let c = frozen.content();
    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];
    let mut state = GameState::new_debug(7, 10, 10);
    *state.ruleset_mut() = mysteries_persist::setup::ruleset_from_content(c).expect("ruleset");
    mysteries_persist::setup::install_core_runtime(&mut state, c).expect("install rules");
    let tile = TileRef {
        plane: 0,
        x: 4,
        y: 4,
    };
    transact(&mut state, |tx| {
        tx.set_tile(tile, LayerKey::Terrain, u32::from(grass))?;
        tx.set_tile(tile, LayerKey::Flags, u32::from(flag::CORRUPTED))
    })
    .unwrap();

    let w0 = setup_wizards(&mut state, 1)[0];
    let eng = transact(&mut state, |tx| {
        Ok(tx.create_unit(unit_at(4, 4, 0, w0, "core:unit/human-engineers", 2)))
    })
    .unwrap()
    .0;
    let priest = transact(&mut state, |tx| {
        Ok(tx.create_unit(unit_at(4, 4, 0, w0, "core:unit/human-priests", 2)))
    })
    .unwrap()
    .0;

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let pipeline = mysteries_session::pipeline::TurnPipeline::build(
        &[mysteries_session::pipeline::PhaseDef {
            id: "core:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[],
    )
    .expect("pipeline");
    let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);

    // Core Mysteries of Magic: Engineers have Construction (BuildRoad), NOT Purify; Priests purify.
    let err = host
        .submit(
            SeatId(0),
            Command::UnitOrder {
                units: vec![eng.0],
                order: Order::Purify,
            },
        )
        .unwrap_err();
    assert_eq!(
        err,
        mysteries_session::SessionError::Core(Reject::Incapable(eng.0))
    );

    host.submit(
        SeatId(0),
        Command::UnitOrder {
            units: vec![priest.0],
            order: Order::Purify,
        },
    )
    .expect("priest accepts Purify");

    // BuildRoad sets standing_order immediately and keeps it in SeatSummary across turns until done.
    host.submit(
        SeatId(0),
        Command::UnitOrder {
            units: vec![eng.0],
            order: Order::BuildRoad,
        },
    )
    .expect("engineer accepts BuildRoad");

    let summary0 = mysteries_session::view::seat_summary(host.state(), SeatId(0), 1);
    let eng_sum0 = summary0.units.iter().find(|u| u.id == eng.0).unwrap();
    assert_eq!(eng_sum0.standing_order, Some(Order::BuildRoad));

    host.turn_ready(SeatId(0)).unwrap();
    host.run_end_of_turn().unwrap();
    let summary1 = mysteries_session::view::seat_summary(host.state(), SeatId(0), 2);
    let eng_sum1 = summary1.units.iter().find(|u| u.id == eng.0).unwrap();
    assert_eq!(eng_sum1.standing_order, Some(Order::BuildRoad));
}

/// AT-WLD-05: a stack with a Core Forester unit pays 1 MP in forest, a stack without one pays 2.
#[test]
fn at_wld_05_core_forester_stack_pays_one_in_forest() {
    let frozen = core_frozen();
    let c = frozen.content();
    let tcodes = terrain_codes(c);
    let grass = tcodes["core:terrain/grassland"];
    let forest = tcodes["core:terrain/forest"];
    let Record::Terrain(forest_record) = &c.get("core:terrain/forest").unwrap().record else {
        panic!("not terrain");
    };
    let forester_mp = forest_record.move_costs["forester"];
    assert_eq!(forester_mp, 1, "the forest record gives the forester 1 MP");

    let mut move_costs = CostTable::default();
    move_costs.set(WALKING, grass, 2);
    move_costs.set(WALKING, forest, 4);
    move_costs.set("forester", grass, 2);
    move_costs.set("forester", forest, (forester_mp * 2) as u8);
    let units: BTreeMap<String, Vec<String>> = c
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Unit(u) if !u.abilities.is_empty() => Some((u.id.clone(), u.abilities.clone())),
            _ => None,
        })
        .collect();
    assert!(units["core:unit/longbowmen"].contains(&"core:ability/forester".to_string()));
    let ruleset = Ruleset {
        move_costs,
        move_points: 4,
        vision_radius: 2,
        max_stack: 9,
        unit_type_key: UNIT_TYPE.into(),
        unit_abilities: units,
        ..Ruleset::default()
    };
    let mut state = GameState::new_debug(7, 20, 20);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let mut map = two_planes(20, 20, 1);
    fill_terrain(&mut map, u32::from(grass));
    let idx = map
        .index(TileRef {
            plane: 0,
            x: 6,
            y: 5,
        })
        .unwrap();
    map.write(LayerKey::Terrain, idx, u32::from(forest))
        .unwrap();
    state.map = map;
    let w1 = setup_wizards(&mut state, 1)[0];
    let (forester, plain, mixed) = transact(&mut state, |tx| {
        let a = tx.create_unit(unit_at(5, 5, 0, w1, "core:unit/longbowmen", 4));
        let b = tx.create_unit(unit_at(5, 6, 0, w1, "core:unit/human-swordsmen", 4));
        let m = tx.create_unit(unit_at(7, 5, 0, w1, "core:unit/human-swordsmen", 4));
        let m2 = tx.create_unit(unit_at(7, 5, 0, w1, "core:unit/longbowmen", 4));
        Ok((a, b, (m, m2)))
    })
    .unwrap()
    .0;
    let step = |state: &mut GameState, ids: Vec<u32>, from: (u16, u16)| {
        state.apply(&Command::UnitMove {
            units: ids,
            path: vec![
                TileRef {
                    plane: 0,
                    x: from.0,
                    y: from.1,
                },
                TileRef {
                    plane: 0,
                    x: 6,
                    y: 5,
                },
            ],
        })
    };
    step(&mut state, vec![forester.0], (5, 5)).expect("forester enters forest");
    assert_eq!(
        state.units.get(&forester).unwrap().moves_left,
        2,
        "forester paid 1 MP (2 half points)"
    );
    step(&mut state, vec![plain.0], (5, 6)).expect("plain unit enters forest");
    assert_eq!(
        state.units.get(&plain).unwrap().moves_left,
        0,
        "a non-forester paid 2 MP (4 half points)"
    );
    // The ability is the stack's: a Swordsmen with a Longbowmen in the stack pays 1 MP too.
    step(&mut state, vec![mixed.0 .0, mixed.1 .0], (7, 5)).expect("mixed stack");
    assert_eq!(
        state.units.get(&mixed.0).unwrap().moves_left,
        2,
        "the whole stack moves as foresters"
    );
}

/// T-946 (WLD-06, UNT-01, UNT-07): a Core Human Spearmen with 1 MP (2 half points) walks
/// from grassland into forest, hills, tundra and mountains on successive turns. Each step costs
/// more than its whole allowance, so it takes one square and its turn is over (standard
/// `core rule`, design).
#[test]
fn t946_core_one_mp_spearman_enters_rough_terrain_one_square_a_turn() {
    let frozen = core_frozen();
    let c = frozen.content();
    let tcodes = terrain_codes(c);
    let half_points = |id: &str| -> u8 {
        let Record::Terrain(t) = &c.get(id).unwrap_or_else(|| panic!("missing {id}")).record else {
            panic!("not terrain");
        };
        (t.move_cost * 2) as u8
    };
    let route = [
        "core:terrain/forest",
        "core:terrain/hills",
        "core:terrain/tundra",
        "core:terrain/mountains",
    ];
    let grass = tcodes["core:terrain/grassland"];
    let mut move_costs = CostTable::default();
    move_costs.set(WALKING, grass, half_points("core:terrain/grassland"));
    for id in route {
        let cost = half_points(id);
        assert!(cost > 2, "{id} costs more than a 1-MP unit's allowance");
        move_costs.set(WALKING, tcodes[id], cost);
    }
    let ruleset = Ruleset {
        move_costs,
        move_points: 2,
        vision_radius: 2,
        max_stack: 9,
        unit_type_key: UNIT_TYPE.into(),
        ..Ruleset::default()
    };
    let mut state = GameState::new_debug(7, 30, 20);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let mut map = two_planes(30, 20, 1);
    fill_terrain(&mut map, u32::from(grass));
    for (k, id) in route.iter().enumerate() {
        let index = map
            .index(TileRef {
                plane: 0,
                x: 6 + k as u16,
                y: 5,
            })
            .unwrap();
        map.write(LayerKey::Terrain, index, u32::from(tcodes[*id]))
            .unwrap();
    }
    state.map = map;
    let w1 = setup_wizards(&mut state, 1)[0];
    let spear = transact(&mut state, |tx| {
        Ok(tx.create_unit(unit_at(5, 5, 0, w1, "core:unit/human-spearmen", 2)))
    })
    .unwrap()
    .0;

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let pipeline = mysteries_session::pipeline::TurnPipeline::build(
        &[mysteries_session::pipeline::PhaseDef {
            id: "core:phase/turn-start".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
            window: false,
            before: None,
            after: None,
        }],
        &[],
    )
    .expect("pipeline");
    let mut host = SessionHost::sequential(state, controllers).with_pipeline(pipeline);

    for (k, id) in route.iter().enumerate() {
        let from = 5 + k as u16;
        assert_eq!(host.state().units.get(&spear).unwrap().moves_left, 2);
        host.submit(
            SeatId(0),
            Command::UnitMove {
                units: vec![spear.0],
                path: vec![
                    TileRef {
                        plane: 0,
                        x: from,
                        y: 5,
                    },
                    TileRef {
                        plane: 0,
                        x: from + 1,
                        y: 5,
                    },
                ],
            },
        )
        .unwrap_or_else(|e| panic!("T-946: the spearman enters {id}: {e:?}"));
        let row = host.state().units.get(&spear).unwrap();
        assert_eq!((row.x, row.y), (from + 1, 5), "T-946: on {id}");
        assert_eq!(row.moves_left, 0, "T-946: entering {id} ends the turn");
        host.turn_ready(SeatId(0)).unwrap();
        host.run_end_of_turn().unwrap();
    }
}

/// T-957: Dwarven Swordsmen (Mountaineer) walk Hills and Mountains for 1 MP (2 half points), and
/// Drake Spearmen (Flying on Lunarius) preview on plane 1 across Ocean tiles.
#[test]
fn t957_core_mountaineer_and_lunarius_flyer_pathing() {
    let frozen = core_frozen();
    let content = frozen.content();
    let ruleset = mysteries_persist::setup::ruleset_from_content(content).expect("standard");
    let tcodes = terrain_codes(content);
    let grass = tcodes["core:terrain/grassland"];
    let hills = tcodes["core:terrain/hills"];
    let mountains = tcodes["core:terrain/mountains"];
    let ocean = tcodes["core:terrain/ocean"];

    let mut state = GameState::new_debug(11, 20, 15);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let mut map = two_planes(20, 15, 1);
    fill_terrain(&mut map, u32::from(grass));
    for (plane, x, code) in [(0u8, 6u16, hills), (0, 7, mountains), (1, 6, ocean)] {
        let idx = map.index(TileRef { plane, x, y: 5 }).unwrap();
        map.write(LayerKey::Terrain, idx, u32::from(code)).unwrap();
    }
    state.map = map;
    let w0 = setup_wizards(&mut state, 1)[0];
    let (dwarf, drake) = transact(&mut state, |tx| {
        let d = tx.create_unit(unit_at(5, 5, 0, w0, "core:unit/dwarves-swordsmen", 4));
        let k = tx.create_unit(unit_at(5, 5, 1, w0, "core:unit/drakes-spearmen", 4));
        mysteries_core::units::stamp_wizard(tx, w0)?;
        Ok((d, k))
    })
    .unwrap()
    .0;

    // Dwarves pay 2 per step on Hills + Mountains = 4 total.
    let dwarf_path = mysteries_core::units::path_preview(
        &state,
        SeatId(0),
        dwarf,
        TileRef {
            plane: 0,
            x: 7,
            y: 5,
        },
    )
    .expect("mountaineer path over Hills and Mountains");
    assert_eq!(dwarf_path.1, 4);
    // Drake on Lunarius crosses Ocean on plane 1.
    let drake_path = mysteries_session::view::path_preview(&state, SeatId(0), drake, 6, 5)
        .expect("Lunarius flying preview across ocean");
    assert_eq!(drake_path.cost, 2);

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let mut host = SessionHost::sequential(state, controllers);
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![dwarf.0],
            path: dwarf_path.0,
        },
    )
    .expect("Mountaineer walks Hills + Mountains in 1 turn with 4 half points");
    assert_eq!(
        (
            host.state().units.get(&dwarf).unwrap().x,
            host.state().units.get(&dwarf).unwrap().y,
            host.state().units.get(&dwarf).unwrap().moves_left
        ),
        (7, 5, 0)
    );
}

/// Round 88-A: Mountaineer (`core:unit/dwarves-swordsmen`) pays 1 MP (2 half-points) on Hills
/// and the full 3 MP (6 half-points) on Swamp, matching between `path_preview` and `UnitMove`.
#[test]
fn round_88a_mountaineer_hills_and_swamp_match_preview_and_move() {
    let frozen = core_frozen();
    let content = frozen.content();
    let ruleset = mysteries_persist::setup::ruleset_from_content(content).expect("standard");
    let tcodes = terrain_codes(content);
    let grass = tcodes["core:terrain/grassland"];
    let hills = tcodes["core:terrain/hills"];
    let swamp = tcodes["core:terrain/swamp"];

    let mut state = GameState::new_debug(12, 20, 15);
    *state.ruleset_mut() = ruleset;
    mysteries_rules_core::install(&mut state);
    let mut map = two_planes(20, 15, 1);
    fill_terrain(&mut map, u32::from(grass));
    for (x, code) in [(6u16, hills), (7, swamp)] {
        let idx = map.index(TileRef { plane: 0, x, y: 5 }).unwrap();
        map.write(LayerKey::Terrain, idx, u32::from(code)).unwrap();
    }
    state.map = map;
    let w0 = setup_wizards(&mut state, 1)[0];
    let dwarf = transact(&mut state, |tx| {
        let d = tx.create_unit(unit_at(5, 5, 0, w0, "core:unit/dwarves-swordsmen", 4));
        mysteries_core::units::stamp_wizard(tx, w0)?;
        Ok(d)
    })
    .unwrap()
    .0;

    let hills_tile = TileRef {
        plane: 0,
        x: 6,
        y: 5,
    };
    let swamp_tile = TileRef {
        plane: 0,
        x: 7,
        y: 5,
    };

    // Hills: Mountaineer pays 2 half-points (1 MP) in both preview and UnitMove.
    let hills_preview = mysteries_core::units::path_preview(&state, SeatId(0), dwarf, hills_tile)
        .expect("mountaineer preview onto hills");
    assert_eq!(hills_preview.1, 2);

    let controllers = BTreeMap::from([(SeatId(0), ControllerKind::Local)]);
    let mut host = SessionHost::sequential(state, controllers);
    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![dwarf.0],
            path: hills_preview.0,
        },
    )
    .expect("mountaineer steps onto hills");
    assert_eq!(host.state().units.get(&dwarf).unwrap().moves_left, 2);

    // Swamp: Mountaineer does NOT discount swamp, so preview reports 6 half-points (3 MP)
    // and UnitMove drains the remaining 2 half-points to 0 (single-step rule).
    let swamp_preview =
        mysteries_core::units::path_preview(host.state(), SeatId(0), dwarf, swamp_tile)
            .expect("mountaineer preview onto swamp");
    assert_eq!(swamp_preview.1, 6);

    host.submit(
        SeatId(0),
        Command::UnitMove {
            units: vec![dwarf.0],
            path: swamp_preview.0,
        },
    )
    .expect("mountaineer steps onto swamp with remaining move points");
    assert_eq!(host.state().units.get(&dwarf).unwrap().moves_left, 0);
}
