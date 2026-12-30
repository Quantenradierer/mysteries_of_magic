//! T-836: the Core world generator places every site and every capital on (nearly) every seed,
//! so the browser start's seed retry (T-803, `SEED_RETRIES`) is a rare safety net and not the rule.
//!
//! The test starts a Core game through the same path the page uses (`mysteries_wasm::start::start`,
//! which retries following seeds) and counts the seeds whose *first* attempt fails with
//! `GenError::Unreachable`. The retry is bypassed by building the setup once and calling
//! `start_game_with` directly, so a failure is visible instead of hidden.
//!
//! The default run is 200 seeds per land size (Small, Medium, Large) at the default wizard count
//! (one opponent, so two wizards), which is the ticket's acceptance criterion. The full 1000-seed
//! run is `#[ignore]`d and documented in the ticket.

use std::path::PathBuf;

use mysteries_persist::setup::{core_world, rule_constants, start_game_with};
use mysteries_persist::{GameSetup, NewGameSetup, TurnMode};
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
use mysteries_rules_core::wizard::WizardStart;
use serde_json::json;

/// Seeds measured per land size in the default run (the ticket's acceptance criterion).
const SEEDS: u64 = 200;
/// Seeds measured per land size in the full run (`cargo test -- --ignored`).
const SEEDS_FULL: u64 = 1000;
/// The Core Solarius races cycled for multi-wizard worldgen tests.
const SOLARIUS_RACES: [&str; 5] = [
    "core:race/human",
    "core:race/mantids",
    "core:race/high-elves",
    "core:race/halflings",
    "core:race/steppefolk",
];

/// The content rows the page reads from `data/core-content/content` (as `start_game.rs` does).
fn rows() -> &'static Vec<serde_json::Value> {
    static ROWS: std::sync::OnceLock<Vec<serde_json::Value>> = std::sync::OnceLock::new();
    ROWS.get_or_init(|| {
        let dir =
            PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content/content");
        let mut rows: Vec<serde_json::Value> = Vec::new();
        for e in std::fs::read_dir(dir).unwrap() {
            let text = std::fs::read_to_string(e.unwrap().path()).unwrap();
            rows.extend(serde_json::from_str::<Vec<serde_json::Value>>(&text).unwrap());
        }
        rows
    })
}

fn core_content() -> &'static mysteries_modhost::Content {
    static CONTENT: std::sync::OnceLock<mysteries_modhost::Content> = std::sync::OnceLock::new();
    CONTENT.get_or_init(|| {
        mysteries_modhost::build_content_from_rows(
            rows(),
            mysteries_modhost::migrate::OLDEST_SCHEMA_VERSION,
        )
        .expect("content builds")
    })
}

/// The setup of one Core game with `opponents` AI wizards, as the page builds it.
fn setup_with_opponents(
    rows: &[serde_json::Value],
    land: &str,
    seed: u64,
    opponents: u8,
) -> (GameSetup, mysteries_rules_core::setup_options::SetupPlan) {
    let of_kind = |k: &str| {
        rows.iter()
            .filter(move |r| r["kind"] == k)
            .collect::<Vec<_>>()
    };
    let mut diffs = of_kind("difficulty");
    diffs.sort_by_key(|r| r["index"].as_u64());
    let mut banners = of_kind("banner");
    banners.sort_by_key(|r| r["index"].as_u64());
    let mut constants = serde_json::Map::new();
    for r in of_kind("ruleConstants") {
        constants.extend(r["values"].as_object().unwrap().clone());
    }
    let mut terrains = of_kind("terrain");
    terrains.sort_by_key(|r| r["id"].as_str().unwrap().to_string());
    let ocean = terrains.iter().position(|r| r["sailable"] == true).unwrap();
    let land_codes: Vec<usize> = (0..terrains.len())
        .filter(|&i| i != ocean && terrains[i]["moveCost"].as_u64() > Some(0))
        .collect();
    let cat = mysteries_rules_core::setup_options::Catalogue {
        difficulties: diffs
            .iter()
            .map(|r| {
                (
                    r["id"].as_str().unwrap().to_string(),
                    r["startingGold"].as_i64().unwrap(),
                )
            })
            .collect(),
        banners: banners
            .iter()
            .map(|r| r["id"].as_str().unwrap().to_string())
            .collect(),
        constants: constants
            .iter()
            .map(|(k, v)| (k.clone(), v.as_i64().unwrap()))
            .collect(),
        ai_start: Default::default(),
    };
    let land_kind = match land {
        "small" => Land::Small,
        "medium" => Land::Medium,
        "large" => Land::Large,
        other => panic!("unknown land {other}"),
    };
    let opts = SetupOptions {
        difficulty: "core:difficulty/normal".into(),
        opponents,
        land: land_kind,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: banners[0]["id"].as_str().unwrap().to_string(),
    };
    let mut p = plan(&cat, &opts).expect("plans");
    let books = [("core:realm/life".to_string(), 2)]
        .into_iter()
        .collect();
    let per_book = cat.constants["skillPerBook"];
    assert!(p.set_start(
        0,
        WizardStart::from_books(&books, per_book, vec!["core:spell/bless".to_string()])
    ));
    let city = rows.iter().find(|r| r["kind"] == "startingCity").unwrap();
    let capital_races = (0..=usize::from(opponents))
        .map(|i| SOLARIUS_RACES[i % SOLARIUS_RACES.len()].to_string())
        .collect();
    let setup = GameSetup {
        seed,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            seats: opponents + 1,
            ocean: ocean as u8,
            terrains: land_codes.iter().map(|&i| i as u8).collect(),
            min_distance: 10,
            map_params: json!({ "landPct": p.land_pct }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: city["population"].as_u64().unwrap() as u32,
                farmers: city["farmers"].as_u64().unwrap() as u32,
                fortress: city["fortress"].as_bool().unwrap(),
                buildings: city["buildings"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| v.as_str().unwrap().to_string())
                    .collect(),
                units: city["units"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .map(|v| v.as_str().unwrap().to_string())
                    .collect(),
            },
            capital_races,
            capital_planes: Vec::new(),
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: rule_constants(&cat),
            difficulty: 2,
            core_world: Some(core_world_from_rows(rows, 2, 100).expect("world tables")),
            random_events_off: false,
            fog_of_war_off: false,
        }),
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    };
    (setup, p)
}

/// The setup of one Core game at the default 2-wizard count.
fn setup_of(
    rows: &[serde_json::Value],
    land: &str,
    seed: u64,
) -> (GameSetup, mysteries_rules_core::setup_options::SetupPlan) {
    setup_with_opponents(rows, land, seed, 1)
}

/// The Core world tables, built from the content rows the page sends.
fn core_world_from_rows(
    _rows: &[serde_json::Value],
    difficulty: u32,
    node_power_pct: u32,
) -> Result<mysteries_persist::setup::CoreWorld, String> {
    core_world(core_content(), difficulty, node_power_pct).map_err(|e| format!("world: {e}"))
}

/// Whether the first attempt at `seed` fails with `GenError::Unreachable`.
fn unreachable(
    base_setup: &GameSetup,
    p: &mysteries_rules_core::setup_options::SetupPlan,
    content: &mysteries_modhost::Content,
    ai_profile: &str,
    land: &str,
    seed: u64,
) -> bool {
    let mut setup = base_setup.clone();
    setup.seed = seed;
    match start_game_with(&setup, p, ai_profile, Some(content), true) {
        Ok(_) => false,
        Err(mysteries_persist::setup::StartError::Initial(
            mysteries_persist::InitialError::NewGame(e),
        )) if format!("{e:?}").contains("Unreachable") => true,
        Err(mysteries_persist::setup::StartError::Initial(
            mysteries_persist::InitialError::NewGame(e),
        )) => {
            panic!("seed {seed} on {land} failed with NewGame({e:?})")
        }
        Err(e) => panic!("seed {seed} on {land} failed with {e:?}"),
    }
}

/// The failure rate of one land size, over `seeds` seeds.
fn failures(land: &str, seeds: u64) -> (u64, u64) {
    let rows = rows();
    let content = core_content();
    let ai_profile = rows
        .iter()
        .find(|r| r["kind"] == "aiProfile")
        .map(|r| r["id"].as_str().unwrap().to_string())
        .expect("an aiProfile row");
    let (base_setup, plan) = setup_of(rows, land, 1);
    let workers = 4u64.min(seeds.max(1));
    let chunk = seeds.div_ceil(workers);
    let failed: u64 = std::thread::scope(|s| {
        (0..workers)
            .map(|w| {
                let start = w * chunk + 1;
                let end = ((w + 1) * chunk).min(seeds);
                let base_setup = &base_setup;
                let plan = &plan;
                let ai_profile = &ai_profile;
                s.spawn(move || {
                    let mut count = 0u64;
                    for seed in start..=end {
                        if unreachable(base_setup, plan, content, ai_profile, land, seed) {
                            count += 1;
                        }
                    }
                    count
                })
            })
            .collect::<Vec<_>>()
            .into_iter()
            .map(|h| h.join().unwrap())
            .sum()
    });
    (failed, seeds)
}

/// T-836: at most 1% of seeds fail with `Unreachable` on each land size, at the default wizard
/// count. 200 seeds per land size is the ticket's acceptance criterion.
#[test]
fn at_most_one_percent_of_seeds_fail_on_every_land_size() {
    let results = std::thread::scope(|s| {
        ["small", "medium", "large"]
            .into_iter()
            .map(|land| s.spawn(move || (land, failures(land, SEEDS))))
            .collect::<Vec<_>>()
            .into_iter()
            .map(|h| h.join().unwrap())
            .collect::<Vec<_>>()
    });

    for (land, (failed, seeds)) in results {
        let pct = failed * 100 / seeds;
        assert!(
            pct <= 1,
            "{land}: {failed} of {seeds} seeds ({pct}%) failed with Unreachable"
        );
    }
}

/// T-836: maximum wizard count (14) fits on every land size without failing with `NoCapitalSite`.
#[test]
fn fourteen_wizards_fit_on_every_land_size() {
    const SEED_RETRIES: u64 = 32;
    let rows = rows();
    let content = core_content();
    let ai_profile = rows
        .iter()
        .find(|r| r["kind"] == "aiProfile")
        .map(|r| r["id"].as_str().unwrap().to_string())
        .expect("an aiProfile row");
    let city_names = mysteries_persist::setup::ruleset_from_content(content)
        .expect("ruleset")
        .city_names;
    for land in ["small", "medium", "large"] {
        let (base_setup, p) = setup_with_opponents(rows, land, 1, 13);
        let new = base_setup.new_game.as_ref().expect("new_game");
        let world = new.core_world.as_ref().expect("core_world");
        let generator = world.generator().expect("generator");
        let planes =
            mysteries_persist::setup::CoreWorld::planes(base_setup.width, base_setup.height);
        let mut game = mysteries_rules_core::setup::NewGame {
            seed: 1,
            width: base_setup.width,
            height: base_setup.height,
            ocean: new.ocean,
            capitals: new.seats,
            min_distance: new.min_distance,
            map_params: new.map_params.clone(),
            capital: new.capital.clone(),
            capital_races: new.capital_races.clone(),
            capital_planes: new.capital_planes.clone(),
        };
        for base_seed in 1..=10u64 {
            let mut attempt = 0u64;
            loop {
                let seed = base_seed.wrapping_add(attempt);
                game.seed = seed;
                match mysteries_rules_core::setup::new_game_named(
                    &generator,
                    &mysteries_rules::Rules::new(),
                    &game,
                    false,
                    Some(planes.clone()),
                    city_names.clone(),
                ) {
                    Ok(_) => {
                        if base_seed == 1 && land == "small" {
                            let mut setup = base_setup.clone();
                            setup.seed = seed;
                            let _ = start_game_with(&setup, &p, &ai_profile, Some(content), true)
                                .expect("smoke start_game_with");
                        }
                        break;
                    }
                    Err(e)
                        if format!("{e:?}").contains("Unreachable") && attempt < SEED_RETRIES =>
                    {
                        attempt += 1;
                    }
                    Err(e) => {
                        panic!("seed {base_seed} (attempt {attempt}) on {land} failed with {e:?}")
                    }
                }
            }
        }
    }
}

/// The full run: 1000 seeds per land size. `cargo test -- --ignored worldgen`.
#[test]
#[ignore = "the full 1000-seed run; the default run above is the acceptance criterion"]
fn at_most_one_percent_of_a_thousand_seeds_fail_on_every_land_size() {
    for land in ["small", "medium", "large"] {
        let (failed, seeds) = failures(land, SEEDS_FULL);
        let pct = failed * 100 / seeds;
        assert!(
            pct <= 1,
            "{land}: {failed} of {seeds} seeds ({pct}%) failed with Unreachable"
        );
    }
}
