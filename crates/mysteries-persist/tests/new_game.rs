//! T-030d acceptance: a new game is built from its `GameSetup` (the map and capitals through
//! `new_game`), its setup commands are logged, and a save of it loads to the same hashes.

use crate::common::meta;
use std::collections::BTreeMap;

use mysteries_core::state::{SeatController, OWNER};
use mysteries_core::{Command, EventKind};
use mysteries_persist::{
    initial_state, load, open, save, save_compact, seal, GameSetup, InitialError, NewGameSetup,
    SaveError, FORMAT,
};
use mysteries_rules_core::mapgen::GenError;
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::SeatId;
use serde_json::json;

const SEATS: u8 = 2;

fn setup() -> GameSetup {
    GameSetup {
        seed: 11,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: SEATS,
            ocean: 3,
            terrains: vec![0, 1, 2],
            min_distance: 10,
            map_params: json!({ "width": 60, "height": 40 }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 3,
                fortress: true,
                buildings: vec![
                    "test:building/barracks".into(),
                    "test:building/granary".into(),
                ],
                units: vec!["test:unit/spearman".into(), "test:unit/swordsman".into()],
            },
            unit_profiles: Default::default(),
            spawn_unit: String::new(),
            unit_movement: Default::default(),
            unit_abilities: Default::default(),
            unit_ability_values: Default::default(),
            enchant_effects: Default::default(),
            rule_constants: Default::default(),
            difficulty: 0,
            random_events_off: false,
            fog_of_war_off: false,
            core_world: None,
        }),
        online: false,
        turn: mysteries_persist::TurnMode::Sequential,
        map_demo: false,
        script_mods: Vec::new(),
    }
}

fn seat(n: u8) -> SeatId {
    SeatId(n.into())
}

/// Builds the game as the host does: each seat's controller and wizard, then each capital's
/// owner, all as logged setup commands. The last of them is the seq of the last setup input.
fn new_game_host(setup: &GameSetup) -> SessionHost {
    let kinds: BTreeMap<SeatId, ControllerKind> = (0..SEATS)
        .map(|s| (seat(s), ControllerKind::Local))
        .collect();
    let mut host = SessionHost::sequential(initial_state(setup).expect("builds"), kinds);
    let mut wizards = Vec::new();
    for s in 0..SEATS {
        host.submit(
            seat(s),
            Command::SetSeat {
                seat: seat(s),
                controller: SeatController::LocalHuman,
            },
        )
        .expect("set seat");
        let msg = host
            .submit(seat(s), Command::CreateWizard { seat: seat(s) })
            .expect("create wizard");
        let wizard = msg
            .events
            .iter()
            .find_map(|e| match e.kind {
                EventKind::WizardCreated { wizard, .. } => Some(wizard),
                _ => None,
            })
            .expect("a wizard event");
        wizards.push(wizard);
    }
    let cities: Vec<u32> = host.state().cities.iter().map(|(id, _)| id.0).collect();
    assert_eq!(cities.len(), usize::from(SEATS), "one capital per seat");
    for (city, wizard) in cities.into_iter().zip(wizards) {
        host.submit(seat(0), Command::SetCityOwner { city, wizard })
            .expect("set owner");
    }
    host
}

#[test]
fn a_new_game_has_an_owned_capital_per_seat_before_any_turn() {
    let host = new_game_host(&setup());
    let owners: Vec<bool> = host
        .state()
        .cities
        .iter()
        .map(|(_, city)| city.c.contains_key(OWNER))
        .collect();
    assert_eq!(owners, vec![true, true]);
}

#[test]
fn a_new_game_saved_in_full_loads_to_the_same_hashes_and_continues() {
    let setup = setup();
    let mut host = new_game_host(&setup);
    let bytes = save(&host, &setup, meta("new game")).expect("saves");

    let mut loaded = load(&bytes).expect("the save loads and every entry replays");
    assert_eq!(loaded.state().hash(), host.state().hash());
    assert_eq!(loaded.log(), host.log());

    host.turn_ready(seat(0)).unwrap();
    loaded.turn_ready(seat(0)).unwrap();
    let want = host.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
    let got = loaded.submit(seat(1), Command::Roll { sides: 6 }).unwrap();
    assert_eq!(got.hash, want.hash);
    assert_eq!(got.seq, want.seq);
}

#[test]
fn a_compact_save_of_a_new_game_loads_to_the_same_hash() {
    let setup = setup();
    let host = new_game_host(&setup);
    let snapshot_seq = host.log().last().expect("setup is logged").seq;
    let bytes = save_compact(&host, &setup, meta("compact new game"), snapshot_seq)
        .expect("compacts at the end of setup");

    let (_, body) = open(&bytes).expect("opens");
    assert_eq!(body.snapshots.len(), 1);
    assert_eq!(body.log.len(), 0, "the snapshot is the whole log");

    let loaded = load(&bytes).expect("the compact save loads");
    assert_eq!(loaded.state().hash(), host.state().hash());
}

#[test]
fn a_new_game_setup_that_changed_its_capitals_is_refused() {
    let setup = setup();
    let bytes = save(&new_game_host(&setup), &setup, meta("capitals")).expect("saves");
    let (header, mut body) = open(&bytes).expect("opens");
    let spec = body.setup.new_game.as_mut().expect("a new game");
    spec.capital.population += 1;
    assert_eq!(
        load(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::SetupMismatch)
    );
}

#[test]
fn a_debug_new_game_is_refused() {
    let mut setup = setup();
    setup.debug = true;
    assert_eq!(
        initial_state(&setup).map(|_| ()),
        Err(InitialError::DebugNewGame)
    );
}

#[test]
fn a_generator_that_refuses_the_terrains_refuses_the_setup() {
    let mut setup = setup();
    setup.new_game.as_mut().expect("a new game").terrains = vec![3];
    assert_eq!(
        initial_state(&setup).map(|_| ()),
        Err(InitialError::Generator(GenError::Terrains))
    );
}

#[test]
fn a_format_two_save_is_refused_until_a_migration_exists() {
    assert_eq!(FORMAT, 3);
    let bytes = save(&new_game_host(&setup()), &setup(), meta("old")).expect("saves");
    let (mut header, body) = open(&bytes).expect("opens");
    header.format = 2;
    assert_eq!(
        mysteries_persist::read_header(&seal(&header, &body)).map(|_| ()),
        Err(SaveError::UnsupportedFormat(2))
    );
}

/// T-046f: a setup's copied unit profiles reach the ruleset, a spawned unit is typed
/// A unit profile's `to_hit` and `to_defend` bonuses (T-089d) load from the setup's block, and a
/// field left out is zero.
#[test]
fn unit_profiles_read_the_to_hit_and_to_defend_bonuses() {
    use mysteries_core::ruleset::UnitProfile;

    let mut setup = setup();
    let new = setup.new_game.as_mut().unwrap();
    new.unit_profiles =
        json!({ "test:unit/spearman": { "melee": 1, "to_hit": 10, "to_defend": 5, "ranged": 3 } });
    new.spawn_unit = "test:unit/spearman".into();
    let state = initial_state(&setup).expect("builds");
    assert_eq!(
        state.ruleset().unit_profiles.get("test:unit/spearman"),
        Some(&UnitProfile {
            figures: 1,
            hits: 1,
            melee: 1,
            defence: 0,
            to_hit: 10,
            to_defend: 5,
            ranged: 3,
            ammo: 0,
            ranged_magic: false,
            resistance: 0,
        })
    );
}

/// with the setup's spawn record, and the save keeps both, so it loads to the same hashes.
#[test]
fn a_setup_with_unit_profiles_types_spawned_units_and_saves_them() {
    use mysteries_core::ruleset::UnitProfile;
    use mysteries_rules_core::setup::UNIT_TYPE;
    use mysteries_std::value::Value;

    let spearman = UnitProfile {
        figures: 1,
        hits: 1,
        melee: 1,
        defence: 0,
        ..Default::default()
    };
    let mut setup = setup();
    let new = setup.new_game.as_mut().unwrap();
    new.unit_profiles = json!({ "test:unit/spearman": { "melee": 1 } });
    new.spawn_unit = "test:unit/spearman".into();
    let state = initial_state(&setup).expect("builds");
    assert_eq!(state.ruleset().unit_type_key, UNIT_TYPE);
    assert_eq!(
        state.ruleset().unit_profiles.get("test:unit/spearman"),
        Some(&spearman)
    );

    let mut host = new_game_host(&setup);
    let out = host
        .submit(seat(0), Command::Spawn { x: 5, y: 5 })
        .expect("spawns");
    let unit = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::Spawned { unit, .. } => Some(unit),
            _ => None,
        })
        .expect("a spawn event");
    let row = host
        .state()
        .units
        .get(&mysteries_std::ids::UnitId(unit))
        .expect("the unit");
    assert_eq!(
        row.c.get(UNIT_TYPE),
        Some(&Value::Text("test:unit/spearman".into()))
    );

    let bytes = save(&host, &setup, meta("typed units")).expect("saves");
    let (_, body) = open(&bytes).expect("opens");
    assert_eq!(body.setup, setup, "the save keeps the copied profiles");
    let loaded = load(&bytes).expect("loads");
    assert_eq!(loaded.state().hash(), host.state().hash());
}

/// Without profiles the setup's bytes leave both fields out, so saves written before design do
/// not change.
#[test]
fn a_setup_without_unit_profiles_writes_neither_field() {
    let bytes = rmp_serde::to_vec_named(&setup()).unwrap();
    let text = String::from_utf8_lossy(&bytes);
    assert!(!text.contains("unit_profiles"));
    assert!(!text.contains("spawn_unit"));
}

/// A `unit_profiles` copy that is not an object of combat blocks of bytes builds no game.
#[test]
fn a_setup_with_malformed_unit_profiles_builds_no_game() {
    for bad in [
        json!([1, 2]),
        json!({ "test:unit/spearman": 3 }),
        json!({ "test:unit/spearman": { "melee": 300 } }),
        json!({ "test:unit/spearman": { "melee": "one" } }),
    ] {
        let mut setup = setup();
        setup.new_game.as_mut().unwrap().unit_profiles = bad.clone();
        assert_eq!(
            initial_state(&setup).err(),
            Some(InitialError::UnitProfiles),
            "{bad}"
        );
    }
}

/// AT-UNT-06 (setup form, design): a unit record's ability IDs reach the ruleset, and an ID the
/// core registry lacks is refused when the state is built.
#[test]
fn unit_abilities_reach_the_ruleset_and_unknown_ones_are_refused() {
    let mut good = setup();
    if let Some(new) = good.new_game.as_mut() {
        new.unit_abilities = json!({ "test:unit/knight": ["core:ability/first-strike"] });
    }
    let state = initial_state(&good).expect("a registry ability builds");
    assert_eq!(
        state.ruleset().unit_abilities["test:unit/knight"],
        vec!["core:ability/first-strike".to_string()]
    );

    let mut bad = setup();
    if let Some(new) = bad.new_game.as_mut() {
        new.unit_abilities = json!({ "test:unit/knight": ["core:ability/laser"] });
    }
    assert_eq!(
        initial_state(&bad).err(),
        Some(InitialError::UnknownAbility("core:ability/laser".into()))
    );
}

/// T-198: the Time Stop upkeep is read from the setup's `timeStopManaPerTurn` copy, and a setup
/// without the key keeps the core 200 that `install` sets.
#[test]
fn time_stop_upkeep_comes_from_the_setup_constants() {
    let mut with = setup();
    if let Some(new) = with.new_game.as_mut() {
        new.rule_constants = json!({ "timeStopManaPerTurn": 150 });
    }
    let state = mysteries_persist::initial_state(&with).unwrap();
    assert_eq!(state.ruleset().time_stop_upkeep, 150);

    let state = mysteries_persist::initial_state(&setup()).unwrap();
    assert_eq!(state.ruleset().time_stop_upkeep, 200);
}

/// A non-integer Time Stop upkeep builds no game.
#[test]
fn a_malformed_time_stop_upkeep_builds_no_game() {
    let mut bad = setup();
    if let Some(new) = bad.new_game.as_mut() {
        new.rule_constants = json!({ "timeStopManaPerTurn": "many" });
    }
    assert!(matches!(
        mysteries_persist::initial_state(&bad),
        Err(InitialError::RuleConstants)
    ));
}

/// T-854: the Random Events switch in the setup is read into the game option at start.
#[test]
fn random_events_off_in_setup_sets_the_game_option() {
    let on = initial_state(&setup()).expect("builds");
    assert!(mysteries_core::options::random_events_on(&on));
    let mut off_setup = setup();
    off_setup
        .new_game
        .as_mut()
        .expect("new game")
        .random_events_off = true;
    let off = initial_state(&off_setup).expect("builds");
    assert!(!mysteries_core::options::random_events_on(&off));
}
