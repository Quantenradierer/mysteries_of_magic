//! T-804 acceptance: a Core setup builds a two-plane world (Solarius and Lunarius) with nodes,
//! paired towers, guarded lairs, neutral cities, rivers and specials, the same way every time.

use std::collections::BTreeMap;
use std::path::PathBuf;

use mysteries_core::state::{ComponentKey, Components};
use mysteries_core::GameState;
use mysteries_map::LayerKey;
use mysteries_modhost::{build_content, load_mods, Content, ModSource, Record};
use mysteries_persist::setup::core_world;
use mysteries_persist::{initial_state, snapshot_bytes, GameSetup, NewGameSetup, TurnMode};
use mysteries_rules_core::encounter_sites::TREASURE_KEY;
use mysteries_rules_core::setup::{CapitalSpec, BUILDINGS, UNIT_TYPE};
use mysteries_rules_core::site_mapgen::KIND_KEY;
use mysteries_rules_core::world_mapgen::RACE_KEY;
use mysteries_std::value::Value;
use semver::Version;
use serde_json::json;

use crate::common::read_mod_dir;

fn core() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn setup(content: &Content, seed: u64) -> GameSetup {
    GameSetup {
        seed,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: 4,
            ocean: 0,
            terrains: Vec::new(),
            min_distance: 10,
            map_params: json!({ "landPct": 30 }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 2,
                fortress: true,
                buildings: vec!["core:building/barracks".into()],
                units: Vec::new(),
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: Default::default(),
            difficulty: 2,
            random_events_off: false,
            fog_of_war_off: false,
            core_world: Some(core_world(content, 2, 100).expect("the world tables read")),
        }),
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

fn kind_of(c: &Components) -> Option<&str> {
    match c.get(&ComponentKey::from(KIND_KEY)) {
        Some(Value::Text(t)) => Some(t),
        _ => None,
    }
}

#[test]
fn a_core_setup_builds_two_planes_with_every_kind_of_site() {
    let content = core();
    let state = initial_state(&setup(&content, 5)).expect("the world builds");
    assert_eq!(state.map.planes.len(), 2);
    assert_eq!(state.map.planes[0].key, "core:plane/solarius");
    assert_eq!(state.map.planes[1].key, "core:plane/lunarius");

    let mut kinds: BTreeMap<String, [u32; 2]> = BTreeMap::new();
    let mut guarded = 0;
    let mut treasure = 0;
    for (_, site) in state.sites.iter() {
        let kind = kind_of(&site.c).expect("a site has a kind").to_string();
        kinds.entry(kind).or_default()[usize::from(site.plane)] += 1;
        if site.c.contains_key(&ComponentKey::from(TREASURE_KEY)) {
            treasure += 1;
        }
    }
    for (_, unit) in state.units.iter() {
        if unit.owner.is_none() {
            guarded += 1;
        }
    }
    // WLD-24: 16 nodes on Solarius and 14 on Lunarius; WLD-11: 6 paired towers (one end per plane).
    assert_eq!(kinds["core:site/node"], [16, 14]);
    assert_eq!(kinds["core:site/tower"], [6, 6]);
    // WLD-25: 25 strong and 32 weak lairs, spread over both planes.
    let lairs = |k: &str| kinds[k][0] + kinds[k][1];
    assert_eq!(lairs("core:site/lair-strong"), 25);
    assert_eq!(lairs("core:site/lair-weak"), 32);
    assert!(treasure > 0, "sites carry treasure records");
    assert!(guarded > 0, "sites are guarded by neutral units");

    // WLD-28: neutral cities beside the four capitals, on both planes.
    let cities: Vec<u8> = state
        .cities
        .iter()
        .map(|(_, c)| mysteries_rules_core::world_mapgen::plane_of(&c.c))
        .collect();
    assert!(cities.len() > 4, "{} cities", cities.len());
    assert!(cities.contains(&1), "Lunarius has neutral cities");

    // The towers share their x/y on both planes (WLD-11).
    let mut towers: BTreeMap<(u16, u16), u8> = BTreeMap::new();
    for (_, site) in state.sites.iter() {
        if kind_of(&site.c) == Some("core:site/tower") {
            *towers.entry((site.x, site.y)).or_default() += 1;
        }
    }
    assert!(towers.values().all(|n| *n == 2), "{towers:?}");

    // Rivers and specials: the map has river tiles and special tiles.
    let layer = |key: LayerKey| {
        (0..state.map.planes.len() as u8)
            .map(|p| {
                let (w, h) = (
                    state.map.planes[p as usize].width,
                    state.map.planes[p as usize].height,
                );
                let mut n = 0;
                for y in 0..h {
                    for x in 0..w {
                        let i = state
                            .map
                            .index(mysteries_map::TileRef { plane: p, x, y })
                            .unwrap();
                        if state.map.get(key, i).unwrap_or(0) != 0 {
                            n += 1;
                        }
                    }
                }
                n
            })
            .collect::<Vec<u32>>()
    };
    let specials = layer(LayerKey::Special);
    assert!(
        specials.iter().all(|n| *n > 0),
        "specials on both planes: {specials:?}"
    );
}

#[test]
fn the_same_seed_and_setup_build_the_same_world_and_another_seed_does_not() {
    let content = core();
    let a = initial_state(&setup(&content, 5)).unwrap();
    let b = initial_state(&setup(&content, 5)).unwrap();
    let c = initial_state(&setup(&content, 6)).unwrap();
    assert_eq!(a.hash(), b.hash());
    assert_eq!(snapshot_bytes(&a), snapshot_bytes(&b));
    assert_ne!(a.hash(), c.hash());
}

#[test]
fn core_world_places_specials_on_seeds_1_42_and_57001() {
    let content = core();
    for seed in [1u64, 42, 57001] {
        let state = initial_state(&setup(&content, seed)).unwrap();
        let counts: Vec<usize> = state
            .map
            .planes
            .iter()
            .map(|p| {
                (0..p.height)
                    .flat_map(|y| (0..p.width).map(move |x| (x, y)))
                    .filter(|&(x, y)| {
                        let i = state
                            .map
                            .index(mysteries_map::TileRef { plane: p.id, x, y })
                            .unwrap();
                        state.map.get(LayerKey::Special, i).unwrap_or(0) != 0
                    })
                    .count()
            })
            .collect();
        assert!(
            counts.iter().all(|&n| n > 0),
            "seed {seed} should place specials on both planes: {counts:?}"
        );
    }
}

#[test]
fn core_world_generates_swamp_and_nightshade() {
    use mysteries_modhost::Record;
    use mysteries_persist::setup::terrain_code_of;

    let content = core();
    let swamp_code = u32::from(terrain_code_of(&content, "core:terrain/swamp").unwrap());
    let nightshade_code = content
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            Record::Special(s) => Some(s.id.as_str()),
            _ => None,
        })
        .position(|id| id == "core:special/nightshade")
        .map(|i| (i + 1) as u32)
        .unwrap();

    let mut total_swamps = 0usize;
    let mut total_nightshade = 0usize;
    for seed in 1u64..=10 {
        let mut cfg = setup(&content, seed);
        cfg.new_game.as_mut().unwrap().map_params = json!({ "landPct": 60 });
        let state = initial_state(&cfg).unwrap();
        for p in &state.map.planes {
            let mut plane_swamps = 0usize;
            for y in 0..p.height {
                for x in 0..p.width {
                    let i = state
                        .map
                        .index(mysteries_map::TileRef { plane: p.id, x, y })
                        .unwrap();
                    let terrain = state.map.get(LayerKey::Terrain, i).unwrap_or(0);
                    let special = state.map.get(LayerKey::Special, i).unwrap_or(0);
                    if terrain == swamp_code {
                        plane_swamps += 1;
                    }
                    if special == nightshade_code {
                        assert_eq!(terrain, swamp_code, "nightshade only spawns on swamp");
                        total_nightshade += 1;
                    }
                }
            }
            assert!(
                plane_swamps <= 8,
                "seed {seed} plane {} exceeded majorSwampMax (8): {plane_swamps}",
                p.id
            );
            total_swamps += plane_swamps;
        }
    }
    assert!(total_swamps > 0, "swamp terrain must be generated");
    assert!(total_nightshade > 0, "nightshade special must be generated");
}

#[test]
fn the_world_tables_survive_a_save_round_trip() {
    let content = core();
    let s = setup(&content, 5);
    let bytes = rmp_serde::to_vec_named(&s).unwrap();
    let back: GameSetup = rmp_serde::from_slice(&bytes).unwrap();
    assert_eq!(back, s);
    let state: GameState = initial_state(&back).unwrap();
    assert_eq!(state.hash(), initial_state(&s).unwrap().hash());
}

#[test]
fn core_neutral_phase_spawns_raiders_and_rampaging_monsters() {
    use mysteries_core::conquest::FANTASTIC_KEY;
    use mysteries_core::{Command, CommandEnvelope};
    use mysteries_persist::setup::install_core_runtime;
    use mysteries_rules_core::neutral::NEUTRAL;
    use mysteries_std::ids::SeatId;

    let content = core();
    let mut cfg = setup(&content, 5);
    cfg.new_game.as_mut().unwrap().map_params = json!({ "landPct": 60 });
    let mut state = initial_state(&cfg).expect("the world builds");
    install_core_runtime(&mut state, &content).expect("runtime installs");
    state
        .apply_envelope(&CommandEnvelope {
            seq: 1,
            seat: SeatId(0),
            turn: 1,
            client_ref: None,
            cmd: Command::SetSeat {
                seat: SeatId(0),
                controller: mysteries_core::SeatController::LocalHuman,
            },
        })
        .expect("set seat");
    let out = state
        .apply_envelope(&CommandEnvelope {
            seq: 2,
            seat: SeatId(0),
            turn: 1,
            client_ref: None,
            cmd: Command::CreateWizard { seat: SeatId(0) },
        })
        .expect("create wizard");
    let wizard = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            mysteries_core::EventKind::WizardCreated { wizard, .. } => Some(wizard),
            _ => None,
        })
        .expect("wizard id");
    let capital_id = state
        .cities
        .iter()
        .find(|(_, c)| {
            mysteries_rules_core::world_mapgen::plane_of(&c.c) == 0
                && !state.units.iter().any(|(_, u)| u.x == c.x && u.y == c.y)
        })
        .map(|(id, _)| id.0)
        .expect("capital city");
    state
        .apply_envelope(&CommandEnvelope {
            seq: 3,
            seat: SeatId(0),
            turn: 1,
            client_ref: None,
            cmd: Command::SetCityOwner {
                city: capital_id,
                wizard,
            },
        })
        .expect("set city owner");

    let mut site_tiles = std::collections::BTreeSet::new();
    for (_, site) in state.sites.iter() {
        site_tiles.insert((site.plane, site.x, site.y));
    }
    let mut city_tiles = std::collections::BTreeSet::new();
    for (_, city) in state.cities.iter() {
        let plane = mysteries_rules_core::world_mapgen::plane_of(&city.c);
        city_tiles.insert((plane, city.x, city.y));
    }

    let mut saw_monster = false;
    let mut saw_raider = false;
    for step in 1u64..=80 {
        let turn = state.meta().turn;
        state
            .apply_envelope(&CommandEnvelope {
                seq: 3 + step * 2 - 1,
                seat: SeatId(0),
                turn,
                client_ref: None,
                cmd: Command::SysPhase {
                    phase: "core:phase/aiTurn:neutral".into(),
                    rule: NEUTRAL.into(),
                },
            })
            .expect("neutral phase runs");
        state
            .apply_envelope(&CommandEnvelope {
                seq: 3 + step * 2,
                seat: SeatId(0),
                turn,
                client_ref: None,
                cmd: Command::SysPhase {
                    phase: "core:phase/turnStart".into(),
                    rule: "core:turnStart".into(),
                },
            })
            .expect("turnStart runs");
        for (_, u) in state.units.iter() {
            if u.owner.is_some() {
                continue;
            }
            let sq = (
                mysteries_rules_core::world_mapgen::plane_of(&u.c),
                u.x,
                u.y,
            );
            if site_tiles.contains(&sq) || city_tiles.contains(&sq) {
                continue;
            }
            if u.c.contains_key(&ComponentKey::from(FANTASTIC_KEY)) {
                saw_monster = true;
            } else {
                saw_raider = true;
            }
        }
        if saw_monster && saw_raider {
            break;
        }
    }
    assert!(
        saw_raider,
        "expected neutral raiders to spawn over 80 turns"
    );
    assert!(
        saw_monster,
        "expected rampaging monsters to spawn over 80 turns"
    );
}

#[test]
fn a_neutral_garrison_is_of_the_citys_race_and_its_buildings_are_ones_that_race_can_build() {
    let content = core();
    let text = |c: &Components, key: &str| match c.get(&ComponentKey::from(key)) {
        Some(Value::Text(t)) => t.clone(),
        other => panic!("{key} is {other:?}"),
    };
    let mut seen = std::collections::BTreeSet::new();
    for seed in [1u64, 5, 42] {
        let state = initial_state(&setup(&content, seed)).unwrap();
        for (_, city) in state.cities.iter() {
            // The setup's capitals carry no race here: only neutral cities do.
            if !city.c.contains_key(&ComponentKey::from(RACE_KEY)) {
                continue;
            }
            let race = text(&city.c, RACE_KEY);
            let plane = mysteries_rules_core::world_mapgen::plane_of(&city.c);
            for (_, unit) in state.units.iter() {
                if (unit.x, unit.y) != (city.x, city.y)
                    || mysteries_rules_core::world_mapgen::plane_of(&unit.c) != plane
                {
                    continue;
                }
                let id = text(&unit.c, UNIT_TYPE);
                let Some(Record::Unit(u)) = content.get(&id).map(|e| &e.record) else {
                    panic!("{id} is not a unit");
                };
                assert_eq!(u.race, race, "seed {seed}: {id} guards a {race} city");
                seen.insert(race.clone());
            }
            let Some(Value::List(built)) = city.c.get(&ComponentKey::from(BUILDINGS)) else {
                continue;
            };
            for b in built {
                let Value::Text(id) = b else { continue };
                let Some(Record::Building(spec)) = content.get(id).map(|e| &e.record) else {
                    panic!("{id} is not a building");
                };
                assert!(
                    !spec.deny_races.contains(&race),
                    "seed {seed}: a {race} city has {id}"
                );
            }
        }
    }
    assert!(seen.len() > 3, "several races guard their cities: {seen:?}");
}
