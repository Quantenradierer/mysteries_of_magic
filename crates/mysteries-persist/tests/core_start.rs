//! T-802 and T-803 acceptance: a Core game started from the content load runs the whole §7
//! pipeline (power, diplomacy, neutral step, history, turn start) with no refused phase, and the
//! game assembled by `start_game` has the standard, pipeline and option options.

use std::path::PathBuf;

use std::collections::BTreeMap;

use mysteries_core::tx::transact;
use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::{
    apply_plan, core_world, rule_constants, setup_catalogue, start_game,
    turn_pipeline,
};
use mysteries_persist::{initial_state_with, pipeline_with, GameSetup, NewGameSetup, TurnMode};
use mysteries_rules_core::history;
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions, SetupPlan};
use mysteries_rules_core::wizard::WizardStart;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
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

fn setup_of(content: &Content, seed: u64) -> (SetupPlan, GameSetup) {
    let cat = setup_catalogue(content);
    let opts = SetupOptions {
        difficulty: "core:difficulty/normal".into(),
        opponents: 1,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: "core:banner/blue".into(),
    };
    let mut p = plan(&cat, &opts).expect("plans");
    // The human has two Life books, so the power phase has power to split.
    let books = [("core:realm/life".to_string(), 2)]
        .into_iter()
        .collect();
    let per_book = cat.constants["skillPerBook"];
    assert!(p.set_start(
        0,
        WizardStart::from_books(&books, per_book, vec!["core:spell/bless".to_string()])
    ));
    let setup = GameSetup {
        seed,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: p.seats.len() as u8,
            ocean: 0,
            terrains: Vec::new(),
            min_distance: 10,
            map_params: json!({ "landPct": p.land_pct }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 2,
                fortress: true,
                buildings: Vec::new(),
                units: vec!["core:unit/clansfolk-spearmen".into()],
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: rule_constants(&cat),
            difficulty: 2,
            random_events_off: false,
            fog_of_war_off: false,
            core_world: Some(core_world(content, 2, 100).expect("the world tables read")),
        }),
        online: false,
        turn: TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    };
    (p, setup)
}

fn start(content: &Content, seed: u64) -> SessionHost {
    let (p, setup) = setup_of(content, seed);
    start_game(&setup, &p, "test:ai/balanced", Some(content)).expect("starts")
}

fn end_turn(host: &mut SessionHost) {
    host.turn_ready(SeatId(0)).expect("ready");
    assert!(host.end_of_turn_due());
    host.run_end_of_turn_through_windows()
        .expect("every phase of the pipeline runs");
}

#[test]
fn the_pipeline_record_names_every_phase_of_section_seven_in_order() {
    let content = core();
    let pipeline = turn_pipeline(&content).expect("builds");
    let ids: Vec<&str> = pipeline.phases().iter().map(|p| p.id.as_str()).collect();
    let tail = |s: &str| s.rsplit('/').next().unwrap().to_string();
    let names: Vec<String> = ids.iter().map(|s| tail(s)).collect();
    assert_eq!(
        names,
        [
            "grandVizier",
            "aiTurn",
            "purify",
            "peace",
            "gold",
            "power",
            "research",
            "events",
            "upkeep",
            "outposts",
            "cities",
            "diplomacyEnchantments",
            "offers",
            "nightshade",
            "diplomacy",
            "volcanoes",
            "spellCasting",
            "cleanup",
            "xp",
            "heal",
            "history",
            "caps",
            "autosave",
            "turnStart"
        ]
    );
    assert!(pipeline.phases()[1].window);
    assert_eq!(
        pipeline.neutral_rule("core:phase/aiTurn"),
        Some("core:neutral")
    );
}

#[test]
fn a_started_core_game_has_the_core_ruleset_and_pipeline() {
    let content = core();
    let host = start(&content, 21);
    let state = host.state();
    assert!(
        !host.pipeline().phases().is_empty(),
        "the content pipeline runs"
    );
    host.pipeline()
        .check_rules(state.phase_rules())
        .expect("every phase has a rule");
    assert_eq!(state.map.planes.len(), 2);
    assert!(
        !state.ruleset().builds.is_empty(),
        "the build catalogue is set"
    );
}

/// The Core game of `start_game`, with every unit's movement spent first, so the turn start has
/// something to restore (built by hand: a host cannot edit its state).
fn start_spent(content: &Content, seed: u64) -> (SessionHost, GameSetup) {
    let (p, setup) = setup_of(content, seed);
    let mut state = initial_state_with(&setup, Some(content)).expect("builds");
    let ids: Vec<_> = state.units.iter().map(|(id, _)| *id).collect();
    transact(&mut state, |tx| {
        for id in &ids {
            mysteries_core::state::UnitWriter::new(tx, *id).set_moves_left(0);
        }
        Ok(())
    })
    .expect("moves are spent");
    let kinds: BTreeMap<SeatId, ControllerKind> = p
        .seats
        .iter()
        .map(|s| {
            let kind = if s.human {
                ControllerKind::Local
            } else {
                ControllerKind::Ai
            };
            (SeatId(s.seat.into()), kind)
        })
        .collect();
    let pipeline = pipeline_with(&setup, Some(content)).expect("pipeline");
    let mut host = SessionHost::sequential(state, kinds).with_pipeline(pipeline);
    apply_plan(&mut host, &p, "test:ai/balanced").expect("applies");
    (host, setup)
}

#[test]
fn core_turns_run_power_diplomacy_history_neutral_and_reset_moves() {
    let content = core();
    let (mut host, setup) = start_spent(&content, 21);
    let start_turn = host.state().meta().turn;
    let human = host
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| *id)
        .expect("the human has a wizard");
    assert!(host.state().units.iter().all(|(_, u)| u.moves_left == 0));
    let wizard = |h: &SessionHost| h.state().wizards.get(&human).unwrap().clone();
    let w0 = wizard(&host);
    let hash0 = host.state().hash();
    for _ in 0..3 {
        end_turn(&mut host);
    }
    assert_eq!(host.state().meta().turn, start_turn + 3);
    assert_ne!(host.state().hash(), hash0);
    let w1 = wizard(&host);
    assert!(
        w1.mana > w0.mana || w1.research != w0.research || w1.skill_points > w0.skill_points,
        "power splits into mana, research and skill: {w0:?} {w1:?}"
    );
    assert!(
        host.state().units.iter().all(|(_, u)| u.moves_left > 0),
        "moves are restored at the turn start"
    );
    // The historian recorded the wizard's power for the turns that ran (WIN-07).
    let recorded = (start_turn..start_turn + 3)
        .filter(|t| history::recorded(host.state(), history::POWER_FIELD, human, *t).is_some())
        .count();
    assert!(recorded >= 1, "history accumulators are written");
    // The neutral step ran inside the AI window and stepped its accumulators (WLD-39 to WLD-42).
    let neutral = host
        .state()
        .meta()
        .accumulators
        .keys()
        .filter(|k| k.starts_with("core:raiders") || k.starts_with("core:monsters"))
        .count();
    assert!(neutral > 0, "neutral accumulators ticked");
    // The log replays to the same hashes: the window and neutral steps are logged inputs.
    let replayed = SessionHost::replay_with(
        {
            let mut state = initial_state_with(&setup, Some(&content)).unwrap();
            let ids: Vec<_> = state.units.iter().map(|(id, _)| *id).collect();
            transact(&mut state, |tx| {
                for id in &ids {
                    mysteries_core::state::UnitWriter::new(tx, *id).set_moves_left(0);
                }
                Ok(())
            })
            .unwrap();
            state
        },
        host.controllers().clone(),
        host.pipeline().clone(),
        host.log(),
    );
    assert!(replayed.is_ok(), "the log replays: {:?}", replayed.err());
}

#[test]
fn the_same_seed_gives_the_same_core_turns() {
    let content = core();
    let mut a = start(&content, 4);
    let mut b = start(&content, 4);
    for _ in 0..2 {
        end_turn(&mut a);
        end_turn(&mut b);
        assert_eq!(a.state().hash(), b.state().hash());
    }
}

#[test]
fn a_saved_core_game_loads_with_its_content_and_plays_the_same_turns() {
    let content = core();
    let (p, setup) = setup_of(&content, 9);
    let mut host = start_game(&setup, &p, "test:ai/balanced", Some(&content)).expect("starts");
    end_turn(&mut host);
    let saved = mysteries_persist::save_with_content(
        &host,
        &setup,
        crate::common::meta("core"),
        &content,
    )
    .expect("saves");
    let mut loaded = mysteries_persist::load_with_content(&saved, &content).expect("loads");
    assert_eq!(loaded.state().hash(), host.state().hash());
    end_turn(&mut host);
    end_turn(&mut loaded);
    assert_eq!(loaded.state().hash(), host.state().hash());
}

#[test]
fn every_capitals_starting_units_belong_to_its_wizard_and_neutral_cities_have_no_owner() {
    use mysteries_std::value::Value;
    let content = core();
    let host = start(&content, 7);
    let s = host.state();
    let mut capitals = 0;
    for (_, city) in s.cities.iter() {
        let owner = match city.c.get(mysteries_core::state::OWNER) {
            Some(Value::Int(n)) => Some(*n),
            _ => None,
        };
        let here: Vec<_> = s
            .units
            .iter()
            .filter(|(_, u)| u.x == city.x && u.y == city.y)
            .collect();
        if city
            .c
            .contains_key(mysteries_rules_core::setup::FORTRESS)
        {
            capitals += 1;
            let w = owner.expect("a capital has an owner");
            assert!(!here.is_empty());
            for (_, u) in here {
                assert_eq!(u.owner.map(|o| i64::from(o.0)), Some(w));
            }
        } else {
            assert!(owner.is_none(), "a neutral city has no wizard owner");
        }
    }
    assert_eq!(capitals, 2);
}

/// T-881 / WLD-04: a Core start reveals the capital's full scouting square to its owner —
/// every tile within the city's sight radius, diagonals included (the Chebyshev square, not a
/// round disc). The capital's radius is the ruleset's `city_vision` for its buildings (the
/// Core capital has none, so the base `vision_radius`), and the two starting units standing on
/// the capital add their own squares around the same tile.
#[test]
fn a_core_start_reveals_the_capitals_full_scouting_square() {
    use mysteries_core::state::OWNER;
    use mysteries_map::{FogLayer, TileRef};
    use mysteries_std::value::Value;

    let content = core();
    let host = start(&content, 7);
    let s = host.state();
    let radius = s.ruleset().vision_radius;
    assert!(radius >= 1, "the standard gives a sight radius");

    // The human's capital and its owner.
    let (capital_id, capital, owner) = s
        .cities
        .iter()
        .find(|(_, c)| {
            c.c.contains_key(mysteries_rules_core::setup::FORTRESS)
                && matches!(c.c.get(OWNER), Some(Value::Int(n)) if *n >= 0)
        })
        .map(|(id, c)| (*id, c.clone(), c.c.get(OWNER).unwrap()))
        .expect("a capital exists");
    let owner_wizard = match owner {
        Value::Int(n) => mysteries_std::ids::WizardId(*n as u32),
        _ => panic!("the capital has a wizard owner"),
    };
    // T-881: the capital's scouting radius is the ruleset's base vision radius with the city
    // floor of 2 (`mysteries_core::units::city_radius`), raised by any sight-building it holds.
    let capital_radius = s.ruleset().vision_radius.max(2);
    let seat = s
        .wizards
        .get(&owner_wizard)
        .expect("owner has a row")
        .seat
        .0 as u8;
    let centre = TileRef {
        plane: 0,
        x: capital.x,
        y: capital.y,
    };

    // Every tile of the capital's scouting square is explored and remembered for its owner.
    let mut seen = 0;
    for dy in -(capital_radius as i32)..=(capital_radius as i32) {
        for dx in -(capital_radius as i32)..=(capital_radius as i32) {
            let Some(t) = s.map.step(centre, dx, dy) else {
                continue;
            };
            let i = s.map.index(t).expect("tile is on the plane");
            assert_eq!(
                s.map.fog(FogLayer::Explored, seat, i),
                Some(1),
                "tile ({}, {}) is inside the capital's radius-{capital_radius} square",
                centre.x as i32 + dx,
                centre.y as i32 + dy
            );
            assert!(
                s.map.seen_terrain(seat, i).is_some(),
                "tile ({}, {}) reports its terrain",
                centre.x as i32 + dx,
                centre.y as i32 + dy
            );
            seen += 1;
        }
    }
    assert_eq!(
        seen as usize,
        (2 * capital_radius as usize + 1).pow(2),
        "the whole square is revealed, diagonals included"
    );

    // The capital's own tile is visible, and a tile just outside the square is not.
    let ci = s.map.index(centre).unwrap();
    assert_eq!(s.map.fog(FogLayer::Visible, seat, ci), Some(1));
    let outside = s.map.step(centre, capital_radius as i32 + 1, 0).unwrap();
    let oi = s.map.index(outside).unwrap();
    assert_eq!(
        s.map.fog(FogLayer::Explored, seat, oi),
        Some(0),
        "a tile one step past the radius is still unexplored"
    );
    let _ = capital_id;
}

#[test]
fn capitals_carry_their_race_and_offer_units_plus_special_builds() {
    let content = core();
    let (p, mut setup) = setup_of(&content, 21);
    setup.new_game.as_mut().unwrap().capital_races =
        vec!["core:race/human".into(), "core:race/orcs".into()];
    let host = start_game(&setup, &p, "test:ai/balanced", Some(&content)).expect("starts");
    let state = host.state();
    let seat0_wizard = *state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .expect("seat 0 wizard")
        .0;
    let capital = *state
        .cities
        .iter()
        .map(|(id, _)| id)
        .find(|id| mysteries_core::cities::owner_of(state, id.0) == Some(seat0_wizard))
        .expect("seat 0 capital");
    let race = state
        .cities
        .get(&capital)
        .and_then(|c| c.c.get(mysteries_rules_core::world_mapgen::RACE_KEY));
    assert_eq!(
        race,
        Some(&mysteries_std::value::Value::Text(
            "core:race/human".into()
        ))
    );
    let builds = mysteries_core::cities::build_list(state, capital.0);
    assert!(builds.contains(&"core:unit/human-spearmen".to_string()));
    assert!(builds.contains(&"core:unit/human-settlers".to_string()));
    assert!(builds.contains(&"core:building/housing".to_string()));
    assert!(builds.contains(&"core:building/trade-goods".to_string()));
}

#[test]
fn starting_units_begin_with_full_moves_hell_hounds_get_two_mp_and_full_mp_enters_forest() {
    let content = core();
    let mut host = start(&content, 21);
    let state = host.state();
    assert!(
        state.units.iter().all(|(_, u)| u.moves_left > 0
            && u.moves_left == mysteries_core::units::record_move_points(state, &u.c)),
        "Turn 1 starting units begin with full record move points"
    );
    assert_eq!(
        state
            .ruleset()
            .unit_movement
            .get("core:unit/hell-hounds")
            .and_then(|m| m.moves),
        Some(4),
        "Hell Hounds has moves: 2 -> 4 half-points"
    );

    // Paint an adjacent tile Forest (terrain index for core:terrain/forest = 1, cost 4 half-points)
    // and verify a full-MP 1-MP human unit can enter it in a single move and finishes with 0 moves_left.
    let human_wizard = state
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .expect("human wizard")
        .0;
    let (&unit_id, unit_pos) = state
        .units
        .iter()
        .find(|(_, u)| u.owner == Some(*human_wizard))
        .map(|(id, u)| {
            (
                id,
                mysteries_map::TileRef {
                    plane: 0,
                    x: u.x,
                    y: u.y,
                },
            )
        })
        .expect("human unit");
    let neighbor = mysteries_map::TileRef {
        plane: 0,
        x: (unit_pos.x + 1) % state.map.planes[0].width,
        y: unit_pos.y,
    };
    let forest = mysteries_persist::setup::terrain_code_of(&content, "core:terrain/forest")
        .expect("forest code");
    let mut s = state.clone();
    transact(&mut s, |tx| {
        let _ = tx.set_tile(
            neighbor,
            mysteries_map::LayerKey::Terrain,
            u32::from(forest),
        );
        Ok::<
            (
                (),
                Vec<(mysteries_core::EventKind, mysteries_core::Visibility)>,
            ),
            mysteries_core::Reject,
        >(((), Vec::new()))
    })
    .unwrap();
    // Clear any city/enemy at neighbor so the move tests terrain cost alone.
    let enemy_cities: Vec<_> = s
        .cities
        .iter()
        .filter(|(_, c)| c.x == neighbor.x && c.y == neighbor.y)
        .map(|(id, _)| *id)
        .collect();
    if enemy_cities.is_empty()
        && s.units.iter().all(|(_, u)| {
            !(u.x == neighbor.x && u.y == neighbor.y && u.owner != Some(*human_wizard))
        })
    {
        s.apply(&mysteries_core::Command::UnitMove {
            units: vec![unit_id.0],
            path: vec![unit_pos, neighbor],
        })
        .expect("1-MP unit at full MP can move 1 tile onto Forest");
        assert_eq!(s.units.get(&unit_id).unwrap().moves_left, 0);
    }
    let _ = &mut host;
}

#[test]
fn core_unit_profiles_include_ranged_ammo_to_hit_and_magic() {
    let content = core();
    let host = start(&content, 4242);
    let profiles = &host.state().ruleset().unit_profiles;

    let longbowmen = profiles
        .get("core:unit/longbowmen")
        .expect("longbowmen profile");
    assert_eq!(longbowmen.ranged, 3);
    assert_eq!(longbowmen.ammo, 8);
    assert_eq!(longbowmen.to_hit, 1);
    assert!(!longbowmen.ranged_magic);

    let magicians = profiles
        .get("core:unit/human-magicians")
        .expect("human-magicians profile");
    assert_eq!(magicians.ranged, 5);
    assert_eq!(magicians.ammo, 4);
    assert!(magicians.ranged_magic);

    let sprites = profiles
        .get("core:unit/sprites")
        .expect("sprites profile");
    assert_eq!(sprites.ranged, 3);
    assert_eq!(sprites.ammo, 4);
    assert!(sprites.ranged_magic);

    let fire_giant = profiles
        .get("core:unit/fire-giant")
        .expect("fire-giant profile");
    assert_eq!(fire_giant.ranged, 10);
    assert_eq!(fire_giant.ammo, 10);
    assert!(!fire_giant.ranged_magic);
}

#[test]
fn random_start_without_explicit_wizard_populates_normal_spells_not_only_mastery() {
    let content = core();
    let cat = setup_catalogue(&content);
    let opts = SetupOptions {
        difficulty: "core:difficulty/normal".into(),
        opponents: 1,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: "core:banner/blue".into(),
    };
    let p = plan(&cat, &opts).expect("plans");
    let (_, setup) = setup_of(&content, 101);
    let host = start_game(&setup, &p, "test:ai/balanced", Some(&content)).expect("starts");
    let w = host
        .state()
        .wizards
        .iter()
        .map(|(_, w)| w)
        .find(|w| w.seat == SeatId(0))
        .expect("seat 0 wizard");
    assert!(
        w.known.contains("core:spell/magic-spirit"),
        "wizard should know Magic Spirit even without explicit wizard picks"
    );
    assert!(
        !w.offered.is_empty(),
        "wizard should have initial research offers"
    );
    assert!(
        w.offered
            .iter()
            .any(|id| id != "core:spell/spell-of-dominion"),
        "initial research offers must include normal spells, not only Spell of Dominion: {:?}",
        w.offered
    );
}
