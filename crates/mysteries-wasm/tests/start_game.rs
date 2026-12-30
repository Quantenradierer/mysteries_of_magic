//! T-302: `GameHandle::start_game` builds a game from the new-game options and the Core content
//! files; the game saves and loads back to the same hash.

use std::path::PathBuf;

use mysteries_wasm::GameHandle;
use serde_json::json;

/// The Core content rows, files concatenated in sorted-filename order. `read_dir` hands back
/// filesystem order, which varies by OS; the Node checker (`core-start-node.mjs`) sorts filenames,
/// and the fixtures match the sorted order, so native and WASM/Node agree.
fn content_rows() -> Vec<serde_json::Value> {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content/content");
    let mut paths: Vec<std::path::PathBuf> = std::fs::read_dir(dir)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|e| e == "json"))
        .collect();
    paths.sort_by_key(|p| p.file_name().map(|n| n.to_owned()));
    let mut rows: Vec<serde_json::Value> = Vec::new();
    for path in paths {
        let text = std::fs::read_to_string(path).unwrap();
        rows.extend(serde_json::from_str::<Vec<serde_json::Value>>(&text).unwrap());
    }
    rows
}

/// The setup numbers the page reads from the Core content rows (`startRequest` in the client).
fn request(opponents: u32, land: &str) -> Vec<u8> {
    request_with(opponents, land, json!({}))
}

/// The same, with `extra` members merged into the request (the unit tables, the capital).
pub fn request_with(opponents: u32, land: &str, extra: serde_json::Value) -> Vec<u8> {
    let rows = content_rows();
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
    let mut body = json!({
        "content": if extra.get("withContent").is_some() { json!(rows) } else { json!([]) },
        "content_schema": 1,
        "seed": "7", "difficulty": "core:difficulty/normal", "opponents": opponents,
        "land": land, "magic": "normal", "width": 60, "height": 40, "banner": "",
        "difficulties": diffs.iter().map(|r| json!([r["id"], r["startingGold"]])).collect::<Vec<_>>(),
        "banners": banners.iter().map(|r| r["id"].clone()).collect::<Vec<_>>(),
        "constants": constants, "ocean": ocean, "terrains": land_codes,
    });
    // Every seat is a Human wizard unless `extra` names the races; the AI profile is the record's.
    let ai_profile = of_kind("aiProfile")[0]["id"].clone();
    let races = vec!["core:race/human"; opponents as usize + 1];
    body["ai_profile"] = ai_profile;
    body["races"] = json!(races);
    let mut extra = extra.as_object().unwrap().clone();
    extra.remove("withContent");
    body.as_object_mut().unwrap().extend(extra);
    rmp_serde::to_vec_named(&body).unwrap()
}

#[test]
fn the_inner_start_has_one_seat_per_wizard() {
    let req: mysteries_wasm::start::StartRequest =
        rmp_serde::from_slice(&request(2, "medium")).unwrap();
    let (setup, host, _) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    assert_eq!(setup.new_game.unwrap().seats, 3);
    assert_eq!(host.state().wizards.iter().count(), 3);
}

#[test]
fn start_game_builds_a_game_that_saves_and_loads() {
    let game = GameHandle::start_game(&request(2, "medium")).expect("starts");
    let hash = game.hash();
    let bytes = game.save("t", "2026-01-01T00:00:00Z").expect("saves");
    let loaded = GameHandle::load(&bytes).expect("loads");
    assert_eq!(loaded.hash(), hash);
    // Three wizards: one capital each, seat 0 sees its own.
    assert!(!game.seat_view(0).is_empty());
}

#[test]
fn the_same_options_give_the_same_game() {
    let a = GameHandle::start_game(&request(1, "small")).unwrap();
    let b = GameHandle::start_game(&request(1, "small")).unwrap();
    assert_eq!(a.hash(), b.hash());
}

/// The starting wizards of the AI seats (AI-10), through the page's own start: single player,
/// hotseat and watched games, on several seeds (so some AI is Lunarias).
#[test]
fn every_ai_seat_starts_with_books_spells_and_casting_skill() {
    let rows = content_rows();
    let races: Vec<serde_json::Value> = rows
        .iter()
        .filter(|r| r["kind"] == "race")
        .map(|r| r["id"].clone())
        .collect();
    let city = rows.iter().find(|r| r["kind"] == "startingCity").unwrap();
    let mut lunarias = 0;
    for n in 1..=12u32 {
        let seed = n.to_string();
        let (humans, spectate) = match n % 4 {
            0 => (Some(&[0u8, 2][..]), false),
            1 => (None, false),
            2 => (Some(&[1u8][..]), false),
            _ => (Some(&[][..]), true),
        };
        let extra = json!({
            "withContent": true,
            "seed": seed,
            "difficulty": "core:difficulty/impossible",
            "spectate": spectate,
            "races": vec![json!("core:race/human"); 4],
            "ai_profile_spec": rows.iter().find(|r| r["kind"] == "aiProfile").unwrap(),
            "capital": {"population": city["population"], "farmers": city["farmers"],
                "fortress": city["fortress"], "buildings": city["buildings"],
                "units": city["units"], "units_by_race": city["unitsByRace"]},
        });
        assert!(races.len() > 10);
        let req: mysteries_wasm::start::StartRequest =
            rmp_serde::from_slice(&request_with(3, "large", extra)).unwrap();
        let (setup, host, _) = mysteries_wasm::start::start_with(req, humans)
            .unwrap_or_else(|e| panic!("seed {seed}: {e}"));
        let new = setup.new_game.unwrap();
        let human = |seat: u32| match humans {
            Some(h) => h.contains(&(seat as u8)),
            None => seat == 0,
        };
        let mut seen = 0;
        let before = lunarias;
        for (_, w) in host.state().wizards.iter() {
            if human(w.seat.0) {
                continue;
            }
            seen += 1;
            assert!(
                w.realm_books.values().sum::<i64>() >= 6,
                "{:?}",
                w.realm_books
            );
            assert!(w.skill_points > 0, "seed {seed} seat {}", w.seat.0);
            assert!(w.known.len() > 3, "{:?}", w.known);
            assert!(!w.learnable.is_empty() && w.researching.is_some() || !w.offered.is_empty());
            assert!(w.personality.is_some());
            let seat = w.seat.0 as usize;
            if w.options.contains_key("core:wizardTrait/lunarias") {
                lunarias += 1;
                assert_eq!(new.capital_planes[seat], 1);
                assert!(["beastborn", "dark-elves", "drakes", "dwarves", "trolls"]
                    .iter()
                    .any(|r| new.capital_races[seat].ends_with(r)));
            }
        }
        assert_eq!(seen, 4 - (0..4).filter(|s| human(*s)).count());
        // Above Normal, four wizards have one or two Lunarias AI wizards (#21).
        let drawn = lunarias - before;
        assert!((1..=2).contains(&drawn), "seed {seed}: {drawn} Lunarias AI");
        assert_ai_banners_follow_realms(&host, &rows, &human);
    }
}

/// An AI wizard with more than three books of a realm flies that realm's banner, unless a human
/// or an earlier seat has it (#21).
fn assert_ai_banners_follow_realms(
    host: &mysteries_session::SessionHost,
    rows: &[serde_json::Value],
    human: &dyn Fn(u32) -> bool,
) {
    let mut palette: Vec<&serde_json::Value> =
        rows.iter().filter(|r| r["kind"] == "banner").collect();
    palette.sort_by_key(|r| r["index"].as_u64());
    let mut wizards: Vec<_> = host.state().wizards.iter().map(|(_, w)| w).collect();
    wizards.sort_by_key(|w| w.seat.0);
    let banner = |w: &mysteries_core::state::Wizard| {
        let Some(mysteries_core::options::OptionValue::Int(i)) =
            w.options.get("core:wizard/banner")
        else {
            panic!("seat {} has no banner", w.seat.0)
        };
        let i = *i as usize;
        palette[i]["id"].as_str().unwrap().to_string()
    };
    let mut taken: Vec<String> = wizards
        .iter()
        .filter(|w| human(w.seat.0))
        .map(|w| banner(w))
        .collect();
    for w in wizards.iter().filter(|w| !human(w.seat.0)) {
        let expected = [
            ("nature", "green"),
            ("chaos", "red"),
            ("sorcery", "blue"),
            ("death", "purple"),
        ]
        .iter()
        .filter(|(realm, _)| w.realm_books.get(&format!("core:realm/{realm}")) > Some(&3))
        .map(|(_, colour)| format!("core:banner/{colour}"))
        .find(|b| !taken.contains(b));
        if let Some(expected) = expected {
            assert_eq!(banner(w), expected, "seat {}", w.seat.0);
        }
        assert!(!taken.contains(&banner(w)), "banners are unique");
        taken.push(banner(w));
    }
}

#[test]
fn a_core_start_with_ai_wizards_is_repeatable_and_loads() {
    let extra = json!({"withContent": true, "difficulty": "core:difficulty/hard"});
    let bytes = request_with(3, "large", extra);
    let game = GameHandle::start_game(&bytes).expect("starts");
    let again = GameHandle::start_game(&bytes).expect("starts");
    assert_eq!(game.hash(), again.hash());
    let save = game.save("t", "2026-01-01T00:00:00Z").expect("saves");
    let rows = rmp_serde::from_slice::<serde_json::Value>(&bytes).unwrap()["content"].clone();
    let loaded = GameHandle::load_core(&save, &rmp_serde::to_vec_named(&rows).unwrap(), Some(1))
        .expect("loads");
    assert_eq!(loaded.hash(), game.hash());
}

fn read_files(root: &std::path::Path, dir: &std::path::Path) -> mysteries_modhost::ModFiles {
    let mut out = mysteries_modhost::ModFiles::new();
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            out.extend(read_files(root, &path));
        } else {
            let key = path
                .strip_prefix(root)
                .unwrap()
                .to_string_lossy()
                .replace('\\', "/");
            out.insert(key, std::fs::read(&path).unwrap());
        }
    }
    out
}

/// T-310: a game started with the Core unit tables keeps them in its setup, minus the abilities
/// the core registry lacks, and the capital comes from the `startingCity` record.
#[test]
fn started_games_carry_the_core_unit_records() {
    use mysteries_modhost::{build_content, load_mods, ModSource, Record};
    use mysteries_persist::setup::{
        unit_abilities, unit_ability_values, unit_movement, unit_profiles,
    };
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_files(&dir, &dir),
    };
    let loaded = load_mods(vec![source], &semver::Version::new(1, 0, 0)).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let city = content
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::StartingCity(c) => Some(c.clone()),
            _ => None,
        })
        .expect("Core content has a startingCity record");
    assert_eq!((city.population, city.farmers, city.fortress), (4, 3, true));
    let extra = json!({
        "capital": {"population": city.population, "farmers": city.farmers,
            "fortress": city.fortress, "buildings": city.buildings, "units": city.units,
            "units_by_race": city.units_by_race},
        "unit_profiles": unit_profiles(&content),
        "unit_movement": unit_movement(&content),
        "unit_abilities": unit_abilities(&content),
        "unit_ability_values": unit_ability_values(&content),
        "enchant_effects": mysteries_persist::setup::enchant_effects(&content),
    });
    assert!(extra["unit_abilities"]
        .to_string()
        .contains("core:ability/create-outpost"));
    let req: mysteries_wasm::start::StartRequest =
        rmp_serde::from_slice(&request_with(1, "small", extra)).unwrap();
    let (setup, host, _) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    let new = setup.new_game.unwrap();
    assert!(new.unit_profiles.as_object().unwrap().len() > 100);
    assert!(new
        .unit_movement
        .as_object()
        .unwrap()
        .contains_key("core:unit/warship"));
    let abilities = new.unit_abilities.to_string();
    assert!(!abilities.contains("create-outpost"));
    assert!(abilities.contains("core:ability/first-strike"));
    assert_eq!(new.capital.buildings.len(), 3);
    assert!(host.state().cities.iter().count() > 0);
    // T-720: the enchantment effects reach the ruleset (Regeneration's tag is in the registry).
    let rules = host.state().ruleset();
    assert_eq!(
        rules.enchant_abilities["core:spell/regeneration"],
        vec!["core:ability/regeneration".to_string()]
    );
    assert!(rules
        .enchant_modifiers
        .contains_key("core:spell/holy-armor"));
}

/// T-350: every started capital holds its race's two starting units, each seat's by its own race.
#[test]
fn each_capital_holds_its_races_starting_units() {
    use mysteries_modhost::{build_content, load_mods, ModSource, Record};
    use mysteries_rules_core::setup::UNIT_TYPE;
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_files(&dir, &dir),
    };
    let loaded = load_mods(vec![source], &semver::Version::new(1, 0, 0)).expect("loads");
    let content = build_content(&loaded).expect("builds");
    let city = content
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::StartingCity(c) => Some(c.clone()),
            _ => None,
        })
        .expect("startingCity record");
    let extra = json!({
        "capital": {"population": city.population, "farmers": city.farmers,
            "fortress": city.fortress, "buildings": city.buildings, "units": city.units,
            "units_by_race": city.units_by_race},
        "races": ["core:race/dwarves", "core:race/orcs", "core:race/human"],
    });
    let req: mysteries_wasm::start::StartRequest =
        rmp_serde::from_slice(&request_with(2, "medium", extra)).unwrap();
    let (setup, host, _) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    assert_eq!(setup.new_game.as_ref().unwrap().capital_races.len(), 3);
    let mut want: Vec<Vec<String>> = vec![
        vec![
            "core:unit/dwarves-swordsmen",
            "core:unit/dwarves-swordsmen",
        ],
        vec!["core:unit/orcs-spearmen", "core:unit/orcs-swordsmen"],
        vec![
            "core:unit/human-spearmen",
            "core:unit/human-swordsmen",
        ],
    ]
    .into_iter()
    .map(|units| units.into_iter().map(String::from).collect())
    .collect();
    want.sort();
    let mut got: Vec<Vec<String>> = host
        .state()
        .cities
        .iter()
        .map(|(_, c)| {
            let mut types: Vec<String> = host
                .state()
                .units
                .iter()
                .filter(|(_, u)| u.x == c.x && u.y == c.y)
                .filter_map(|(_, u)| match u.c.get(UNIT_TYPE) {
                    Some(mysteries_std::value::Value::Text(t)) => Some(t.clone()),
                    _ => None,
                })
                .collect();
            types.sort();
            types
        })
        .collect();
    got.sort();
    assert_eq!(got, want);
}

/// T-390: the human's books, spells and ranks rows in the request; the picks are checked.
fn picks_request(picks: serde_json::Value) -> Vec<u8> {
    let extra = json!({
        "books": {"core:realm/life": 1},
        "picks": picks,
        "spells": [
            {"id": "t:bless", "realm": "core:realm/life", "rarity": "common"},
            {"id": "t:star", "realm": "core:realm/life", "rarity": "common"},
            {"id": "t:doom", "realm": "core:realm/death", "rarity": "common"},
        ],
        "spell_ranks": [{"books": 1, "counts": [3, 1, 0, 0], "starts": [1, 0, 0]}],
    });
    request_with(1, "small", extra)
}

fn start_inner(bytes: &[u8]) -> Result<mysteries_session::SessionHost, String> {
    let req: mysteries_wasm::start::StartRequest = rmp_serde::from_slice(bytes).unwrap();
    mysteries_wasm::start::start(req).map(|(_, host, _)| host)
}

#[test]
fn picks_become_the_human_wizards_known_spells() {
    let host = start_inner(&picks_request(json!(["t:bless"]))).unwrap_or_else(|e| panic!("{e}"));
    let (_, human) = host.state().wizards.iter().next().expect("a wizard");
    assert!(human.known.contains("t:bless"), "{:?}", human.known);
    // The AI wizard did not take them.
    assert!(host
        .state()
        .wizards
        .iter()
        .skip(1)
        .all(|(_, w)| !w.known.contains("t:bless")));
}

#[test]
fn picks_the_books_do_not_allow_are_refused() {
    // A Death spell with only Life books, and a pick count that is not the row's.
    assert!(start_inner(&picks_request(json!(["t:doom"]))).is_err());
    assert!(start_inner(&picks_request(json!(["t:bless", "t:star"]))).is_err());
    assert!(start_inner(&picks_request(json!([]))).is_err());
}

/// T-803: with the content rows the game is a Core game: two planes, the content pipeline and
/// the Core phase rules, so ending turns runs the whole §7 pipeline; it saves and loads with
/// its content, and the same start gives the same hash.
/// T-844: every city of a Core start, capitals included, has a default name of at most 12 chars.
#[test]
fn every_city_of_a_core_start_is_named() {
    use mysteries_core::state::{NAME, NAME_MAX_CHARS};
    let host = start_inner(&request_with(2, "medium", json!({ "withContent": true }))).unwrap();
    let mut names = std::collections::BTreeSet::new();
    assert!(host.state().cities.iter().count() >= 3);
    for (id, city) in host.state().cities.iter() {
        match city.c.get(NAME) {
            Some(mysteries_std::value::Value::Text(n)) => {
                assert!((1..=NAME_MAX_CHARS).contains(&n.chars().count()), "{n}");
                assert!(names.insert(n.clone()), "{n} is used twice");
            }
            other => panic!("city {} has no name: {other:?}", id.0),
        }
    }
}

#[test]
fn a_start_with_content_is_a_core_game_with_the_content_pipeline() {
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let req: mysteries_wasm::start::StartRequest = rmp_serde::from_slice(&bytes).unwrap();
    let (_, mut host, content) =
        mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    assert!(content.is_some());
    assert_eq!(host.state().map.planes.len(), 2);
    assert!(host.pipeline().phases().len() >= 24);
    host.pipeline()
        .check_rules(host.state().phase_rules())
        .expect("every phase has a rule");
    let turn = host.state().meta().turn;
    host.turn_ready(mysteries_std::ids::SeatId(0))
        .expect("ready");
    host.run_end_of_turn_through_windows()
        .expect("the turn runs");
    assert_eq!(host.state().meta().turn, turn + 1);
}

#[test]
fn a_core_game_saves_and_loads_with_its_content() {
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let game = GameHandle::start_game(&bytes).expect("starts");
    let again = GameHandle::start_game(&bytes).expect("starts");
    assert_eq!(game.hash(), again.hash());
    let save = game.save("t", "2026-01-01T00:00:00Z").expect("saves");
    let rows = rmp_serde::from_slice::<serde_json::Value>(&bytes).unwrap()["content"].clone();
    let loaded = GameHandle::load_core(&save, &rmp_serde::to_vec_named(&rows).unwrap(), Some(1))
        .expect("loads");
    assert_eq!(loaded.hash(), game.hash());
}

/// T-803: `EndTurn` on a started Core game runs the content pipeline: the turn advances and the
/// wizard's power is split, where the core's own `EndTurn` would only move the counter.
#[test]
fn end_turn_on_a_core_game_runs_the_pipeline() {
    use mysteries_core::Command;
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let mut game = GameHandle::start_game(&bytes).expect("starts");
    let before = game.hash();
    let reply = game.submit(0, &rmp_serde::to_vec_named(&Command::EndTurn).unwrap());
    let reply: serde_json::Value = rmp_serde::from_slice(&reply).unwrap();
    assert_eq!(reply["t"], "Ok", "{reply}");
    assert_ne!(game.hash(), before);
    let events = reply["events"].to_string();
    assert!(events.contains("phase") || events.len() > 2, "{events}");
}

/// T-803: the hashes of a started Core game and of its first end of turn are the fixture's, which
/// `packages/client-web/scripts/core-start-node.mjs` checks against the WASM build, so native and
/// WASM agree on a Core start. Re-record on purpose with `MYSTERIES_WRITE_CORE_START=1`.
#[test]
fn core_start_matches_the_fixture() {
    use mysteries_core::Command;
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/core-start.json");
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let mut game = GameHandle::start_game(&bytes).expect("starts");
    let start_hash = game.hash();
    game.submit(0, &rmp_serde::to_vec_named(&Command::EndTurn).unwrap());
    let turn_hash = game.hash();
    if std::env::var_os("MYSTERIES_WRITE_CORE_START").is_some()
        || std::env::var_os("MYSTERIES_RECORD_GOLDEN").is_some()
    {
        let text = serde_json::to_string_pretty(&json!({
            "seed": "7", "opponents": 1, "land": "medium",
            "start_hash": start_hash, "turn_hash": turn_hash,
        }))
        .unwrap()
            + "\n";
        crate::write_if_changed(&path, text.as_bytes());
    }
    let fixture: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(&path).expect("fixtures/core-start.json"))
            .unwrap();
    assert_eq!(fixture["start_hash"], start_hash.as_str());
    assert_eq!(fixture["turn_hash"], turn_hash.as_str());
}

/// T-803/T-881 contract: the content rows the native request sends are in sorted-filename order,
/// exactly like `packages/client-web/scripts/core-start-node.mjs` concatenates them (its
/// `readdirSync(...).sort()`), which the fixture hashes assume. `read_dir` order varies by OS, so
/// this pins the row order independently of the directory enumeration.
#[test]
fn core_rows_are_in_sorted_file_order() {
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let body: serde_json::Value = rmp_serde::from_slice(&bytes).unwrap();
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content/content");
    let mut names: Vec<String> = std::fs::read_dir(&dir)
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .filter(|n| n.ends_with(".json"))
        .collect();
    names.sort();
    let mut expected: Vec<serde_json::Value> = Vec::new();
    for name in names {
        let text = std::fs::read_to_string(dir.join(name)).unwrap();
        expected.extend(serde_json::from_str::<Vec<serde_json::Value>>(&text).unwrap());
    }
    assert_eq!(body["content"], serde_json::to_value(expected).unwrap());
}

/// The members the page adds from the content rows: the capital (with its race units) and each
/// difficulty's `aiStart` block (`contentSetup` in the client).
fn page_rows() -> serde_json::Value {
    let rows = content_rows();
    let city = rows.iter().find(|r| r["kind"] == "startingCity").unwrap();
    let ai_start: serde_json::Map<String, serde_json::Value> = rows
        .iter()
        .filter(|r| r["kind"] == "difficulty" && r.get("aiStart").is_some())
        .map(|r| (r["id"].as_str().unwrap().to_string(), r["aiStart"].clone()))
        .collect();
    json!({
        "capital": {
            "population": city["population"], "farmers": city["farmers"], "fortress": city["fortress"],
            "buildings": city["buildings"], "units": city["units"], "units_by_race": city["unitsByRace"],
        },
        "ai_start": ai_start,
    })
}

/// T-805: a core start whose human holds the Lunarias wizard_trait and the given race.
fn lunarias_request(race: &str, wizard_traits: serde_json::Value) -> Vec<u8> {
    let mut extra = page_rows();
    extra["withContent"] = json!(true);
    extra["wizard_traits"] = wizard_traits;
    let bytes = request_with(1, "medium", extra);
    let mut body: serde_json::Value = rmp_serde::from_slice(&bytes).unwrap();
    body["races"] = json!([race, "core:race/human"]);
    rmp_serde::to_vec_named(&body).unwrap()
}

/// The plane a city row stands on and whether its seat sees a tile near it (WLD-31, WLD-04).
fn capital_plane(host: &mysteries_session::SessionHost, seat: u8) -> (u8, u16, u16) {
    use mysteries_std::ids::{CityId, WizardId};
    let state = host.state();
    let (wizard, _) = state
        .wizards
        .iter()
        .find(|(_, w)| w.seat.0 == u32::from(seat))
        .expect("a wizard");
    let wizard: WizardId = *wizard;
    let city = state
        .cities
        .iter()
        .map(|(id, _): (&CityId, _)| id.0)
        .find(|id| mysteries_core::cities::owner_of(state, *id) == Some(wizard))
        .expect("the wizard's capital");
    let tile = mysteries_core::cities::city_tile(state, city).expect("a tile");
    (tile.plane, tile.x, tile.y)
}

fn sees(host: &mysteries_session::SessionHost, seat: u8, plane: u8, x: u16, y: u16) -> bool {
    use mysteries_map::{FogLayer, TileRef};
    let map = &host.state().map;
    let index = map.index(TileRef { plane, x, y }).unwrap();
    map.fog(FogLayer::Visible, seat, index) == Some(1)
}

#[test]
fn a_lunarias_wizard_starts_on_lunarius() {
    let wizard_traits = json!(["core:wizardTrait/lunarias"]);
    let host = start_inner(&lunarias_request("core:race/dark-elves", wizard_traits))
        .unwrap_or_else(|e| panic!("{e}"));
    let (plane, x, y) = capital_plane(&host, 0);
    assert_eq!(plane, 1, "the Lunarias capital is on Lunarius");
    // Its starting units stand on the capital's plane, and the seat sees the capital there only.
    let units: Vec<_> = host
        .state()
        .units
        .iter()
        .filter(|(_, u)| u.x == x && u.y == y)
        .collect();
    assert!(!units.is_empty());
    for (_, u) in &units {
        assert_eq!(mysteries_rules_core::world_mapgen::plane_of(&u.c), 1);
    }
    assert!(sees(&host, 0, 1, x, y));
    assert!(!sees(&host, 0, 0, x, y));
    // The AI seat has no Lunarias wizard_trait and starts on Solarius.
    assert_eq!(capital_plane(&host, 1).0, 0);
}

#[test]
fn a_non_lunarias_wizard_starts_on_solarius() {
    let host = start_inner(&lunarias_request("core:race/human", json!([])))
        .unwrap_or_else(|e| panic!("{e}"));
    let (plane, x, y) = capital_plane(&host, 0);
    assert_eq!(plane, 0);
    assert!(sees(&host, 0, 0, x, y));
}

#[test]
fn a_lunarias_race_needs_the_lunarias_wizard_trait() {
    // Refused without the wizard_trait, accepted with it.
    let err = start_inner(&lunarias_request("core:race/dark-elves", json!([])))
        .err()
        .expect("refused");
    assert!(err.contains("dark-elves"), "{err}");
    assert!(start_inner(&lunarias_request(
        "core:race/dark-elves",
        json!(["core:wizardTrait/lunarias"])
    ))
    .is_ok());
}

#[test]
fn an_ai_seat_takes_only_the_races_its_difficulty_lists() {
    // Hard lists five Solarius races: a Clansfolk AI on Hard is refused (WLD-31), a listed race is not.
    let mut extra = page_rows();
    extra["withContent"] = json!(true);
    extra["difficulty"] = json!("core:difficulty/hard");
    let bytes = request_with(1, "medium", extra);
    let mut body: serde_json::Value = rmp_serde::from_slice(&bytes).unwrap();
    body["races"] = json!(["core:race/human", "core:race/clansfolk"]);
    let err = start_inner(&rmp_serde::to_vec_named(&body).unwrap())
        .err()
        .expect("refused");
    assert!(err.contains("clansfolk"), "{err}");
    body["races"] = json!(["core:race/human", "core:race/mantids"]);
    assert!(start_inner(&rmp_serde::to_vec_named(&body).unwrap()).is_ok());
}

/// T-841, T-840: a real Core game hands the player its starting units (SET-15: two Swordsmen
/// for the Dwarves) and serves the city and screen views, also after a save and a load.
#[cfg(feature = "persist")]
#[test]
fn a_real_core_game_owns_its_units_and_serves_every_screen() {
    let bytes = lunarias_request("core:race/dwarves", json!(["core:wizardTrait/lunarias"]));
    let body: serde_json::Value = rmp_serde::from_slice(&bytes).unwrap();
    start_inner(&bytes).unwrap_or_else(|e| panic!("{e}"));
    let game = GameHandle::start_game(&bytes).expect("starts");

    let check = |game: &GameHandle| {
        let summary: serde_json::Value = rmp_serde::from_slice(&game.seat_summary(0)).unwrap();
        assert_eq!(summary["units"].as_array().unwrap().len(), 2, "{summary}");
        let pieces: serde_json::Value = rmp_serde::from_slice(&game.map_pieces(0)).unwrap();
        let mine = pieces["units"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|p| p["mine"] == true)
            .count();
        assert_eq!(mine, 2, "{pieces}");
        let city = summary["cities"][0]["id"].as_u64().unwrap() as u32;
        let view: serde_json::Value = rmp_serde::from_slice(&game.city_view(0, city)).unwrap();
        assert!(!view.is_null(), "city view {city} {pieces} {summary}");
        let overview: serde_json::Value = rmp_serde::from_slice(&game.ui_view(
            0,
            15,
            &rmp_serde::to_vec(&serde_json::Value::Null).unwrap(),
        ))
        .unwrap();
        let row = overview["cities"]
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["id"] == city)
            .expect("city in overview");
        assert_eq!(row["max_pop"], view["max_pop"], "overview includes max_pop");
        let tile = rmp_serde::to_vec(&(
            0u8,
            summary["cities"][0]["x"].as_u64().unwrap() as u16,
            summary["cities"][0]["y"].as_u64().unwrap() as u16,
        ))
        .unwrap();
        for kind in [0u8, 1, 2, 3, 5, 6, 8, 9] {
            let v: serde_json::Value =
                rmp_serde::from_slice(&game.ui_view(0, kind, &tile)).unwrap();
            assert!(!v.is_null(), "ui view {kind}");
        }
    };
    check(&game);

    let save = game.save("t", "2026-01-01T00:00:00Z").expect("saves");
    let rows = rmp_serde::to_vec_named(
        &serde_json::from_value::<Vec<serde_json::Value>>(body["content"].clone()).unwrap(),
    )
    .unwrap();
    let loaded = GameHandle::load_core(&save, &rows, Some(1)).expect("loads");
    check(&loaded);
}

/// T-851: a Core hotseat start: seats 0 and 1 are people, seat 2 an AI wizard; every seat has
/// a wizard and a view, and the seats' own capitals show.
#[test]
fn a_core_hotseat_start_has_a_wizard_and_a_view_per_seat() {
    let humans = rmp_serde::to_vec(&vec![0u8, 1]).unwrap();
    let hot = mysteries_wasm::HotseatHandle::start_core_checked(&request(2, "medium"), &humans)
        .unwrap_or_else(|e| panic!("{e}"));
    for seat in 0..3 {
        assert!(!hot.seat_view(seat).is_empty(), "seat {seat} has a view");
    }
}

#[test]
fn a_core_hotseat_start_needs_a_human_seat() {
    let humans = rmp_serde::to_vec(&Vec::<u8>::new()).unwrap();
    assert!(
        mysteries_wasm::HotseatHandle::start_core_checked(&request(2, "medium"), &humans)
            .is_err()
    );
}

/// B-07: a spectate start (AI vs AI) has no human seat and is accepted; every seat is an AI.
#[test]
fn a_core_spectate_start_has_no_human_seat() {
    let humans = rmp_serde::to_vec(&Vec::<u8>::new()).unwrap();
    let req = request_with(2, "medium", json!({ "spectate": true }));
    let hot = mysteries_wasm::HotseatHandle::start_core_checked(&req, &humans)
        .unwrap_or_else(|e| panic!("{e}"));
    for seat in 0..3 {
        assert!(!hot.seat_view(seat).is_empty(), "seat {seat} has a view");
    }
}

/// T-861: each human seat of a hotseat start gets its own books, spells and banner; the races are
/// the request's per-seat list; banners stay unique and a bad list is refused.
fn seats_request(seats: serde_json::Value) -> mysteries_wasm::start::StartRequest {
    let extra = json!({
        "spells": [
            {"id": "t:bless", "realm": "core:realm/life", "rarity": "common"},
            {"id": "t:doom", "realm": "core:realm/death", "rarity": "common"},
        ],
        "spell_ranks": [{"books": 1, "counts": [3, 1, 0, 0], "starts": [1, 0, 0]}],
        "seats": seats,
    });
    rmp_serde::from_slice(&request_with(2, "small", extra)).unwrap()
}

fn two_seats() -> serde_json::Value {
    json!([
        {"seat": 0, "banner": "core:banner/green", "books": {"core:realm/life": 1},
         "picks": ["t:bless"], "wizard_traits": []},
        {"seat": 1, "banner": "core:banner/red", "books": {"core:realm/death": 1},
         "picks": ["t:doom"], "wizard_traits": []},
    ])
}

#[test]
fn per_seat_wizard_starts_give_each_human_its_own_books_and_spells() {
    let (_, host, _) = mysteries_wasm::start::start_with(seats_request(two_seats()), Some(&[0, 1]))
        .unwrap_or_else(|e| panic!("{e}"));
    let wizards: Vec<_> = host
        .state()
        .wizards
        .iter()
        .map(|(_, w)| w.clone())
        .collect();
    assert!(wizards[0].known.contains("t:bless") && !wizards[0].known.contains("t:doom"));
    assert!(wizards[1].known.contains("t:doom") && !wizards[1].known.contains("t:bless"));
    assert_eq!(wizards[0].realm_books.get("core:realm/life"), Some(&1));
    assert_eq!(wizards[1].realm_books.get("core:realm/death"), Some(&1));
    assert_eq!(wizards[1].realm_books.get("core:realm/life"), None);
}

#[test]
fn per_seat_banners_must_be_unique_and_seats_human() {
    let mut dup = two_seats();
    dup[1]["banner"] = dup[0]["banner"].clone();
    assert!(mysteries_wasm::start::start_with(seats_request(dup), Some(&[0, 1])).is_err());
    let mut unknown = two_seats();
    unknown[1]["banner"] = json!("core:banner/none");
    assert!(mysteries_wasm::start::start_with(seats_request(unknown), Some(&[0, 1])).is_err());
    // Seat 1 is an AI seat here, so a start for it is refused.
    assert!(mysteries_wasm::start::start_with(seats_request(two_seats()), Some(&[0])).is_err());
}

#[test]
fn unit_view_exposes_own_order_only() {
    use mysteries_core::units::Order;
    use mysteries_core::Command;

    let bytes = lunarias_request("core:race/dwarves", json!(["core:wizardTrait/lunarias"]));
    let mut game = GameHandle::start_game(&bytes).expect("starts");
    let pieces: serde_json::Value = rmp_serde::from_slice(&game.map_pieces(0)).unwrap();
    let unit_id = pieces["units"]
        .as_array()
        .unwrap()
        .iter()
        .find(|u| u["mine"] == true)
        .and_then(|u| u["id"].as_u64())
        .map(|id| u32::try_from(id).unwrap())
        .expect("seat 0 has a starting unit");
    let before: serde_json::Value = rmp_serde::from_slice(&game.unit_view(0, unit_id)).unwrap();
    assert_eq!(before["order"], serde_json::Value::Null);

    game.submit(
        0,
        &rmp_serde::to_vec_named(&Command::UnitOrder {
            units: vec![unit_id],
            order: Order::Sentry,
        })
        .unwrap(),
    );
    let after: serde_json::Value = rmp_serde::from_slice(&game.unit_view(0, unit_id)).unwrap();
    assert_eq!(after["order"]["t"], "Sentry");
}

/// starting a Core game with `data/core-content` installs `core:spell/spring-of-life`
/// (including `city:noUnrest`) into `enchant_rules` without any `unknown effect` error.
#[test]
fn core_content_starts_with_spring_of_life_no_unrest() {
    let bytes = request_with(1, "medium", json!({ "withContent": true }));
    let req: mysteries_wasm::start::StartRequest = rmp_serde::from_slice(&bytes).unwrap();
    let (_, host, _) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    let stream = host
        .state()
        .ruleset()
        .enchant_rules
        .get("core:spell/spring-of-life")
        .expect("core:spell/spring-of-life is registered in enchant_rules");
    assert!(
        stream.contains(&(String::from("city:noUnrest"), 1)),
        "expected city:noUnrest in spring-of-life rules, got {stream:?}"
    );
}

/// Regression test: AI wizards in a Normal-difficulty Core game start with spellbooks and
/// fortress power, so `wizard_power`, `split_power(...).research`, and `history_phase`
/// (`core:history.power.<wizard>.1`) are all nonzero.
#[test]
fn ai_wizards_have_nonzero_power_and_research_at_normal_difficulty() {
    let rows = content_rows();
    let city_row = rows.iter().find(|r| r["kind"] == "startingCity").unwrap();
    let ai_start: serde_json::Map<String, serde_json::Value> = rows
        .iter()
        .filter(|r| r["kind"] == "difficulty" && r.get("aiStart").is_some())
        .map(|r| (r["id"].as_str().unwrap().to_string(), r["aiStart"].clone()))
        .collect();
    let bytes = request_with(
        4,
        "medium",
        json!({
            "withContent": true,
            "ai_start": ai_start,
            "capital": {
                "population": city_row["population"],
                "farmers": city_row["farmers"],
                "fortress": city_row["fortress"],
                "buildings": city_row["buildings"],
                "units": city_row["units"],
                "units_by_race": city_row["unitsByRace"],
            },
        }),
    );
    let req: mysteries_wasm::start::StartRequest = rmp_serde::from_slice(&bytes).unwrap();
    let (_, mut host, content) = mysteries_wasm::start::start(req).unwrap_or_else(|e| panic!("{e}"));
    let content = content.expect("core content");
    let city = mysteries_persist::setup::city_content(&content).unwrap();
    let ai_ids: Vec<mysteries_std::ids::WizardId> = host
        .state()
        .wizards
        .iter()
        .filter(|(_, w)| w.rule_profile == mysteries_core::state::RuleProfile::Ai)
        .map(|(id, _)| *id)
        .collect();
    assert_eq!(ai_ids.len(), 4, "expected 4 AI wizards");
    for id in &ai_ids {
        let w = host.state().wizards.get(id).unwrap();
        let power = mysteries_rules_core::magic::wizard_power(host.state(), *id, w, &city);
        let research = mysteries_core::magic::split_power(power, &w.split).research;
        assert!(
            power > 0,
            "wizard {} should have > 0 power, got {power}",
            id.0
        );
        assert!(
            research > 0,
            "wizard {} should have > 0 research, got {research}",
            id.0
        );
    }
    host.turn_ready_msgs(mysteries_std::ids::SeatId(0)).unwrap();
    if host.end_of_turn_due() {
        host.run_end_of_turn_through_windows().unwrap();
    }
    for id in &ai_ids {
        let key = mysteries_rules_core::history::key(
            mysteries_rules_core::history::POWER_FIELD,
            *id,
            1,
        );
        let hist_power = host.state().meta().accumulators.get(&key).copied();
        assert!(
            hist_power.unwrap_or(0) > 0,
            "wizard {} {key} should be > 0, got {hist_power:?}",
            id.0
        );
    }
}
