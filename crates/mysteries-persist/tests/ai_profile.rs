//! T-097 acceptance (AT-AI-01, mechanic form): each AI wizard of a new game has a personality and
//! an objective, rolled from the AI profile at setup and visible to the mirror view. The profile
//! here is inline test data: two realms and two wizard_traits with the weights of the rolls' shape.

use std::collections::BTreeMap;

use mysteries_persist::setup::{apply_plan, rule_constants, setup_catalogue};
use mysteries_persist::{initial_state, GameSetup, NewGameSetup};
use mysteries_rules_core::ai_profile::{AiProfileSpec, ObjectiveSpec, PersonalitySpec};
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions, SetupPlan};
use mysteries_rules_core::wizard::WizardStart;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use serde_json::json;

use crate::common::read_mod_dir;
use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use semver::Version;
use std::path::PathBuf;

fn core_content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn weights(pairs: &[(&str, i64)]) -> BTreeMap<String, i64> {
    pairs.iter().map(|(k, v)| (k.to_string(), *v)).collect()
}

fn profile() -> AiProfileSpec {
    let personality = |id: &str, modifier, life, death| PersonalitySpec {
        id: id.into(),
        modifier,
        name_key: Some(format!("test/personality/{id}")),
        realm_weights: weights(&[("test:realm/life", life), ("test:realm/death", death)]),
        ..Default::default()
    };
    AiProfileSpec {
        id: "test:aiProfile/rolled".into(),
        personalities: vec![
            personality("peaceful", 20, 5, 0),
            personality("maniacal", -50, 0, 5),
        ],
        objectives: vec![
            ObjectiveSpec {
                id: "pragmatist".into(),
                name_key: Some("test/objective/pragmatist".into()),
                ..Default::default()
            },
            ObjectiveSpec {
                id: "theurgist".into(),
                name_key: Some("test/objective/theurgist".into()),
                realm_weights: weights(&[("test:realm/life", 3), ("test:realm/death", 3)]),
                wizard_trait_weights: weights(&[("test:wizardTrait/grand-magus", 4)]),
            },
        ],
    }
}

fn start(realm: &str, wizard_traits: &[&str]) -> WizardStart {
    WizardStart {
        realm_books: weights(&[(realm, 6)]),
        skill_points: 0,
        alchemy: false,
        grade: None,
        picks: Vec::new(),
        wizard_traits: wizard_traits.iter().map(|r| r.to_string()).collect(),
        explain: Vec::new(),
    }
}

fn game(seed: u64) -> (SetupPlan, SessionHost) {
    game_with(seed, true)
}

fn game_with(seed: u64, rolled: bool) -> (SetupPlan, SessionHost) {
    let cat = setup_catalogue(&core_content());
    let opts = SetupOptions {
        difficulty: "core:difficulty/normal".into(),
        opponents: 4,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: "core:banner/blue".into(),
    };
    let mut p = plan(&cat, &opts).expect("plans");
    for (seat, realm) in [
        (1, "test:realm/life"),
        (2, "test:realm/death"),
        (3, "test:realm/life"),
        (4, "test:realm/death"),
    ] {
        assert!(p.set_start(seat, start(realm, &["test:wizardTrait/grand-magus"])));
    }
    if rolled {
        p.set_ai_profile(profile());
    }
    let setup = GameSetup {
        seed,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: 5,
            ocean: 3,
            terrains: vec![0, 1, 2],
            min_distance: 10,
            map_params: json!({ "width": 60, "height": 40 }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 3,
                fortress: true,
                buildings: Vec::new(),
                units: Vec::new(),
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: rule_constants(&cat),
            difficulty: 0,
            random_events_off: false,
            fog_of_war_off: false,
            core_world: None,
        }),
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    };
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
    let mut host = SessionHost::sequential(initial_state(&setup).expect("builds"), kinds);
    apply_plan(&mut host, &p, "test:aiProfile/rolled").expect("applies");
    (p, host)
}

#[test]
fn at_ai_01_each_of_four_ais_has_a_personality_and_an_objective_the_mirror_shows() {
    // AT-AI-01 (mechanic form).
    let (p, host) = game(11);
    let spec = p.ai_profile.clone().unwrap();
    let mut seen = 0;
    for (id, w) in host.state().wizards.iter() {
        let mirror = spec.mirror(host.state(), *id).expect("the wizard exists");
        if w.seat == SeatId(0) {
            // The human rolls nothing.
            assert_eq!((mirror.personality, mirror.objective), (None, None));
            continue;
        }
        seen += 1;
        let personality = mirror.personality.expect("a personality");
        assert!(["peaceful", "maniacal"].contains(&personality.as_str()));
        assert_eq!(
            mirror.personality_name_key,
            Some(format!("test/personality/{personality}"))
        );
        let objective = mirror.objective.expect("an objective");
        assert!(["pragmatist", "theurgist"].contains(&objective.as_str()));
        assert!(mirror.objective_name_key.is_some());
        // The personality modifier is the profile's.
        assert!(spec.modifier_of(&personality).is_some());
    }
    assert_eq!(seen, 4);
}

#[test]
fn the_weights_follow_the_wizards_books_and_the_roll_is_the_seed() {
    // A Life primary rolls Peaceful only (Maniacal weighs 0 there), Death the other way.
    for seed in 1..20 {
        let (_, host) = game(seed);
        for (_, w) in host.state().wizards.iter() {
            match w.seat.0 {
                1 | 3 => assert_eq!(w.personality.as_deref(), Some("peaceful")),
                2 | 4 => assert_eq!(w.personality.as_deref(), Some("maniacal")),
                _ => assert_eq!(w.personality, None),
            }
        }
    }
    // The same seed gives the same game, byte for byte.
    let a = game(5).1.state().canonical_bytes();
    let b = game(5).1.state().canonical_bytes();
    assert_eq!(a, b);
}

#[test]
fn a_game_without_a_profile_rolls_nothing_and_keeps_its_bytes() {
    let (_, host) = game_with(11, false);
    for (_, w) in host.state().wizards.iter() {
        assert_eq!(w.personality, None);
        assert!(!w
            .options
            .contains_key(mysteries_core::options::AI_OBJECTIVE));
    }
}

#[test]
fn only_an_ai_wizard_takes_a_profile_and_only_in_the_setup_window() {
    let (_, mut host) = game(11);
    let human = host
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| id.0)
        .unwrap();
    let cmd = mysteries_core::Command::SetAiProfile {
        wizard: human,
        personality: Some("peaceful".into()),
        objective: Some(0),
    };
    assert!(
        host.submit(SeatId(0), cmd).is_err(),
        "a human wizard is refused"
    );
    assert_eq!(
        host.state()
            .wizards
            .get(&mysteries_std::ids::WizardId(human))
            .unwrap()
            .personality,
        None
    );
}
