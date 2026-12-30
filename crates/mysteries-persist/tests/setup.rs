//! T-056 acceptance: the new-game options are setup data. The plan is checked against the core
//! content and refuses impossible setups with typed reasons; applying it gives the human the
//! difficulty's starting gold, the AI wizards their profile and gold, and the banners are unique
//! with the AIs taking the colours the human left.

use crate::common::read_mod_dir;
use std::collections::BTreeMap;
use std::path::PathBuf;

use mysteries_core::state::{SeatController, OWNER};
use mysteries_modhost::{build_content, load_mods, Content, ModSource};
use mysteries_persist::setup::{
    apply_plan, rule_constants, setup_catalogue, start_game as start_new_game, wizard_catalogue,
};
use mysteries_persist::{initial_state, GameSetup, NewGameSetup};
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{
    plan, Land, Magic, SetupOptions, SetupPlan, SetupRefusal,
};
use mysteries_rules_core::wizard::{WizardCatalogue, WizardSpec};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;
use semver::Version;
use serde_json::json;

fn content() -> Content {
    let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../data/core-content");
    let source = ModSource {
        label: "data/core-content".into(),
        files: read_mod_dir(&dir),
    };
    let loaded = load_mods(vec![source], &Version::new(1, 0, 0)).expect("loads");
    build_content(&loaded).expect("builds")
}

fn options(difficulty: &str, opponents: u8, banner: &str) -> SetupOptions {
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

fn built(opts: &SetupOptions) -> (SetupPlan, GameSetup) {
    built_with_units(opts, Vec::new())
}

/// The setup of `opts` with each capital given `units` as its starting units (T-147).
fn built_with_units(opts: &SetupOptions, units: Vec<String>) -> (SetupPlan, GameSetup) {
    let content = content();
    let cat = setup_catalogue(&content);
    let p = plan(&cat, opts).expect("plans");
    let setup = GameSetup {
        seed: 11,
        width: opts.width,
        height: opts.height,
        debug: false,
        new_game: Some(NewGameSetup {
            capital_races: Vec::new(),
            capital_planes: Vec::new(),
            seats: p.seats.len() as u8,
            ocean: 3,
            terrains: vec![0, 1, 2],
            min_distance: 10,
            map_params: json!({ "width": opts.width, "height": opts.height }),
            capital: CapitalSpec {
                units_by_race: Default::default(),
                population: 4,
                farmers: 3,
                fortress: true,
                buildings: Vec::new(),
                units,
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
    (p, setup)
}

/// A host for the plan's seats, the setup applied as logged commands.
fn game(opts: &SetupOptions) -> (SetupPlan, SessionHost) {
    let (p, setup) = built(opts);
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
    apply_plan(&mut host, &p, "test:ai/balanced").expect("applies");
    (p, host)
}

fn cat() -> mysteries_rules_core::setup_options::Catalogue {
    setup_catalogue(&content())
}

// --- validation -----------------------------------------------------------------------------

#[test]
fn fourteen_wizards_fit_the_smallest_map_and_a_smaller_one_is_refused() {
    // SET-03/WLD-27: capitals 10 squares apart; 4 x 4 cells of 10 hold 14 capitals, 3 x 4 do not.
    let mut small = options("core:difficulty/normal", 13, "core:banner/blue");
    small.width = 40;
    small.height = 40;
    assert!(plan(&cat(), &small).is_ok());

    small.width = 30;
    small.height = 40;
    assert_eq!(
        plan(&cat(), &small),
        Err(SetupRefusal::MapTooSmall {
            width: 30,
            height: 40,
            wizards: 14
        })
    );
}

#[test]
fn a_map_of_240_by_160_is_accepted_and_241_by_160_is_refused() {
    let mut big = options("core:difficulty/normal", 1, "core:banner/blue");
    big.width = 240;
    big.height = 160;
    assert!(plan(&cat(), &big).is_ok());

    big.width = 241;
    assert_eq!(
        plan(&cat(), &big),
        Err(SetupRefusal::MapSize {
            width: 241,
            height: 160
        })
    );
}

#[test]
fn opponents_must_leave_two_to_fourteen_wizards() {
    let refused = |n| {
        plan(
            &cat(),
            &options("core:difficulty/normal", n, "core:banner/blue"),
        )
    };
    assert_eq!(refused(0), Err(SetupRefusal::Opponents(0)));
    assert!(refused(1).is_ok());
    assert!(refused(13).is_ok());
    assert_eq!(refused(14), Err(SetupRefusal::Opponents(14)));
}

#[test]
fn an_unknown_difficulty_or_banner_is_refused_with_its_name() {
    assert_eq!(
        plan(
            &cat(),
            &options("core:difficulty/divine", 1, "core:banner/blue")
        ),
        Err(SetupRefusal::UnknownDifficulty(
            "core:difficulty/divine".into()
        ))
    );
    assert_eq!(
        plan(
            &cat(),
            &options("core:difficulty/normal", 1, "core:banner/teal-ish")
        ),
        Err(SetupRefusal::UnknownBanner(
            "core:banner/teal-ish".into()
        ))
    );
}

#[test]
fn land_and_magic_map_to_their_content_numbers() {
    let mut opts = options("core:difficulty/normal", 1, "core:banner/blue");
    opts.magic = Magic::Powerful;
    opts.land = Land::Small;
    let p = plan(&cat(), &opts).expect("plans");
    assert_eq!(p.node_power_pct, 150);
    assert!(p.land_pct > 0);
}

// --- AT-SET-03: starting gold per difficulty -------------------------------------------------

#[test]
fn starting_gold_per_difficulty_comes_from_the_difficulty_records() {
    let expect = [
        ("core:difficulty/intro", 125),
        ("core:difficulty/easy", 100),
        ("core:difficulty/normal", 75),
        ("core:difficulty/hard", 50),
        ("core:difficulty/impossible", 25),
    ];
    for (difficulty, gold) in expect {
        let (_, host) = game(&options(difficulty, 1, "core:banner/red"));
        let human = host
            .state()
            .wizards
            .iter()
            .map(|(_, w)| w)
            .find(|w| w.seat == SeatId(0))
            .expect("the human's wizard");
        assert_eq!(human.gold, gold, "{difficulty}");
        let ai = host
            .state()
            .wizards
            .iter()
            .map(|(_, w)| w)
            .find(|w| w.seat == SeatId(1))
            .expect("the AI's wizard");
        assert_eq!(ai.gold, 150, "every AI wizard gets the flat AI gold");
    }
}

// --- AT-SET-04: opponents make AI wizards ----------------------------------------------------

#[test]
fn one_four_and_thirteen_opponents_make_that_many_ai_wizards() {
    for n in [1u8, 4, 13] {
        let (p, host) = game(&options(
            "core:difficulty/normal",
            n,
            "core:banner/blue",
        ));
        let ai_seats = host
            .state()
            .seats
            .iter()
            .filter(|(_, s)| matches!(s.controller, SeatController::AiProfile { .. }))
            .count();
        assert_eq!(ai_seats, usize::from(n), "{n} opponents");
        assert_eq!(host.state().wizards.len(), usize::from(n) + 1);
        assert_eq!(
            host.state().cities.len(),
            usize::from(n) + 1,
            "one capital each"
        );
        assert_eq!(p.seats.len(), usize::from(n) + 1);
    }
}

#[test]
fn the_capitals_are_owned_by_their_seats_wizards() {
    let (_, host) = game(&options(
        "core:difficulty/normal",
        2,
        "core:banner/blue",
    ));
    for (id, city) in host.state().cities.iter() {
        let owner = city.c.get(OWNER).expect("an owned capital");
        let Value::Int(owner) = owner else {
            panic!("the owner is a wizard ID: {id:?}");
        };
        let wizard = WizardId(u32::try_from(*owner).expect("a wizard ID"));
        assert!(host.state().wizards.contains(&wizard), "{id:?}");
    }
}

// --- AT-SET-16: banners ----------------------------------------------------------------------

#[test]
fn banners_are_unique_and_the_ais_take_the_colours_left() {
    let (p, _) = game(&options(
        "core:difficulty/normal",
        4,
        "core:banner/red",
    ));
    let banners: Vec<&str> = p.seats.iter().map(|s| s.banner.as_str()).collect();
    assert_eq!(banners[0], "core:banner/red");
    assert_eq!(
        &banners[1..],
        &[
            "core:banner/blue",
            "core:banner/green",
            "core:banner/purple",
            "core:banner/yellow",
        ]
    );
    let mut unique = banners.clone();
    unique.sort();
    unique.dedup();
    assert_eq!(unique.len(), banners.len());
}

#[test]
fn fourteen_wizards_get_fourteen_different_banners() {
    let (p, _) = game(&options(
        "core:difficulty/normal",
        13,
        "core:banner/yellow",
    ));
    let mut banners: Vec<&str> = p.seats.iter().map(|s| s.banner.as_str()).collect();
    banners.sort();
    banners.dedup();
    assert_eq!(banners.len(), 14);
}

#[test]
fn a_palette_too_short_for_the_wizards_is_refused() {
    let mut small = cat();
    small.banners.truncate(3);
    assert_eq!(
        plan(
            &small,
            &options("core:difficulty/normal", 4, "core:banner/blue")
        ),
        Err(SetupRefusal::NotEnoughBanners)
    );
}

// --- T-147: setup writes the wizard's books, starting skill and Alchemy starting units ---------

/// A wizard of ten Life books with `wizard_traits`, which the rules must accept (SET-08, SET-09).
fn wizard_with(rules: &WizardCatalogue, wizard_traits: &[&str]) -> WizardSpec {
    let mut w = WizardSpec {
        name: "Lumina".into(),
        portrait: 0,
        difficulty: "core:difficulty/normal".into(),
        race: String::new(),
        books: [("core:realm/life".to_string(), 10)]
            .into_iter()
            .collect(),
        wizard_traits: wizard_traits.iter().map(|r| r.to_string()).collect(),
    };
    w.race = rules.available_races(&w)[0].clone();
    w
}

/// A two-seat game whose human seat carries `wizard_traits`, with `units` in each capital.
fn start_game(wizard_traits: &[&str], units: Vec<String>) -> (SetupPlan, SessionHost) {
    let content = content();
    let rules = wizard_catalogue(&content).expect("the wizard rules load");
    let opts = options("core:difficulty/normal", 1, "core:banner/blue");
    let (mut p, setup) = built_with_units(&opts, units);
    let start = rules
        .start(&wizard_with(&rules, wizard_traits))
        .expect("the picks are legal");
    assert!(p.set_start(0, start), "seat 0 exists");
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
    apply_plan(&mut host, &p, "test:ai/balanced").expect("applies");
    (p, host)
}

fn seat_wizard(host: &SessionHost, seat: u32) -> &mysteries_core::state::Wizard {
    host.state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(seat))
        .map(|(_, w)| w)
        .expect("the seat has a wizard")
}

#[test]
fn grand_magus_adds_ten_starting_skill_and_is_explained_and_off_adds_nothing() {
    let content = content();
    let rules = wizard_catalogue(&content).expect("the wizard rules load");
    let on = rules
        .start(&wizard_with(&rules, &["core:wizardTrait/grand-magus"]))
        .unwrap();
    let off = rules
        .start(&wizard_with(&rules, &["core:wizardTrait/charismatic"]))
        .unwrap();
    // Ten books at 2 skill each, plus Grand Magus's +10 (ECO-10, SET-16).
    assert_eq!(on.skill_points, mysteries_core::magic::points_for_skill(30));
    assert_eq!(
        off.skill_points,
        mysteries_core::magic::points_for_skill(20)
    );
    assert!(on.explain.contains(&("books".into(), 20)));
    assert!(on
        .explain
        .contains(&("wizard_trait:core:wizardTrait/grand-magus".into(), 10)));
    assert!(off
        .explain
        .iter()
        .all(|(term, _)| !term.contains("grand-magus")));
    // The books and skill are written to the wizard row.
    let (_, host) = start_game(&["core:wizardTrait/grand-magus"], Vec::new());
    let w = seat_wizard(&host, 0);
    assert_eq!(w.books, 10);
    assert_eq!(w.realm_books.get("core:realm/life"), Some(&10));
    assert_eq!(w.skill_points, mysteries_core::magic::points_for_skill(30));
    let (_, host) = start_game(&["core:wizardTrait/charismatic"], Vec::new());
    assert_eq!(
        seat_wizard(&host, 0).skill_points,
        mysteries_core::magic::points_for_skill(20)
    );
}

#[test]
fn no_picks_write_no_books_and_no_skill() {
    let (_, host) = game(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    let w = seat_wizard(&host, 0);
    assert_eq!((w.books, w.skill_points), (0, 0));
    assert!(w.realm_books.is_empty());
}

#[test]
fn alchemy_sets_the_option_and_gives_capital_units_the_magic_grade() {
    let units = vec!["core:unit/swordsmen".to_string()];
    let (p, host) = start_game(&["core:wizardTrait/alchemy"], units.clone());
    let owner = seat_wizard(&host, 0);
    assert_eq!(
        owner.options.get(mysteries_core::magic::ALCHEMY_WIZARD_TRAIT),
        Some(&mysteries_core::options::OptionValue::Bool(true))
    );
    // The Magic grade is 1 (UNT-03, design): the `alchemyWizardTraitWeaponGrade` record.
    let wizard_id = host
        .state()
        .wizards
        .iter()
        .find(|(_, w)| w.seat == SeatId(0))
        .map(|(id, _)| id.0)
        .unwrap();
    let mut seen = 0;
    for (_, unit) in host.state().units.iter() {
        let city = host
            .state()
            .cities
            .iter()
            .find(|(_, c)| c.x == unit.x && c.y == unit.y)
            .expect("a capital holds each unit");
        let owned_by_seat0 = city.1.c.get(OWNER) == Some(&Value::Int(i64::from(wizard_id)));
        let graded = unit.c.get("core:component/weapon-grade") == Some(&Value::Int(1));
        assert_eq!(
            graded, owned_by_seat0,
            "only the Alchemy seat's units are graded"
        );
        seen += 1;
    }
    assert_eq!(seen, units.len() * p.seats.len());
    // Off: the charismatic seat's units carry no grade.
    let (_, host) = start_game(&["core:wizardTrait/charismatic"], units);
    assert!(host
        .state()
        .units
        .iter()
        .all(|(_, u)| !u.c.contains_key("core:component/weapon-grade")));
}

/// T-194: the Core treaty constants (DIP-14) load from `data/core-content` and
/// `treaty_rules_from_values` reads them without a missing-key error.
#[test]
fn core_treaty_constants_load_and_build_treaty_rules() {
    let constants = cat().constants;
    let rules = mysteries_rules_core::treaty_rules_from_values(&constants)
        .expect("the Core content has every dip.* treaty constant");
    assert_eq!(rules.pact_min_dp, 11);
    assert_eq!(rules.pact_gain, 20);
    assert_eq!(rules.alliance_min_dp, 51);
    assert_eq!(rules.alliance_gain, 20);
    assert_eq!(rules.threat_temp, -50);
    assert_eq!(rules.threat_core, -30);
    // T-096a: the DIP-15 treaty-breaking penalties.
    let breaking = rules.breaking.expect("the Core content has dip.break.*");
    assert_eq!(breaking.relation_die, 20);
    assert_eq!(breaking.modifier, -200);
    assert_eq!(breaking.others, -5);
    assert_eq!((breaking.oath_pact, breaking.oath_alliance), (-10, -20));
    assert_eq!(breaking.oath_factors.get("lawful"), Some(&2));
}

/// T-087a: the Core conquest loot numbers (DIP-10) load from `data/core-content`.
#[test]
fn core_conquest_loot_constants_load_and_build_loot_rules() {
    let constants = cat().constants;
    let rules = mysteries_rules_core::loot::loot_rules_from_values(&constants)
        .expect("the Core content has every loot.* constant");
    assert_eq!(rules.mana_share_pct, 50);
    assert_eq!(rules.gold_share_pct, 50);
    assert_eq!(rules.spells_max, 2);
    assert_eq!(rules.fame, 5);
}

/// T-195: a new Core game built through `initial_state` has its treaty (DIP-14) and conquest
/// loot (DIP-10) rules set from content, and the setup survives a save round trip as JSON.
#[test]
fn a_core_game_has_treaty_and_loot_rules_from_content() {
    let (_, setup) = built(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    let state = initial_state(&setup).expect("builds");
    let diplomacy = state.ruleset().diplomacy.clone().expect("treaty rules set");
    assert_eq!(diplomacy.pact_min_dp, 11);
    assert_eq!(diplomacy.alliance_min_dp, 51);
    let loot = state.ruleset().loot.expect("loot rules set");
    assert_eq!(loot.gold_share_pct, 50);
    assert_eq!(loot.fame, 5);

    let copy = setup
        .new_game
        .as_ref()
        .expect("a new game")
        .rule_constants
        .as_object()
        .expect("an object");
    assert!(copy.keys().all(|k| k.starts_with("dip.")
        || k.starts_with("loot.")
        || k.starts_with("score")
        || k == "timeStopManaPerTurn"
        || k == "suppressMagicStrength"));
}

/// T-531: the Core Suppress Magic strength (standard's 500) is a rule constant the new game copies
/// into the ruleset, next to the record ID `install` sets.
#[test]
fn core_suppress_magic_strength_reaches_the_ruleset() {
    assert_eq!(cat().constants.get("suppressMagicStrength"), Some(&500));
    let (_, setup) = built(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    let new = setup.new_game.as_ref().expect("a new game");
    assert_eq!(new.rule_constants["suppressMagicStrength"], 500);
    let state = initial_state(&setup).expect("a state");
    assert_eq!(state.ruleset().suppress_magic_strength, 500);
    assert_eq!(
        state.ruleset().suppress_magic_record,
        "core:spell/suppress-magic"
    );
}

/// T-195: a setup copy with some treaty keys but not all is refused with the missing key.
#[test]
fn a_partial_treaty_group_is_refused() {
    let (_, mut setup) = built(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    let new = setup.new_game.as_mut().expect("a new game");
    new.rule_constants
        .as_object_mut()
        .expect("an object")
        .remove("dip.pact.gain");
    assert_eq!(
        initial_state(&setup).err(),
        Some(mysteries_persist::InitialError::MissingConstant(
            "dip.pact.gain"
        ))
    );
}

/// T-192: the Core node production percents (CTY-10, WLD-06) load from `data/core-content`.
/// Sorcery nodes have no production row, so only Chaos and Nature are keyed.
#[test]
fn core_node_production_constants_load() {
    let constants = cat().constants;
    assert_eq!(constants.get("chaosNodeProductionPct"), Some(&5));
    assert_eq!(constants.get("natureNodeProductionPct"), Some(&3));
    assert_eq!(constants.get("sorceryNodeProductionPct"), None);
}

/// T-104a: the Core score terms (WIN-05) load from `data/core-content` and
/// `score_constants_from_values` reads them; the AT-WIN-04 example scores 1,620 (20%).
#[test]
fn core_score_constants_load_and_score_at_win_04() {
    let constants = cat().constants;
    let k = mysteries_rules_core::score::score_constants_from_values(&constants)
        .expect("the Core content has every score.* constant");
    let s = mysteries_rules_core::score::score(
        &k,
        &mysteries_rules_core::score::ScoreInputs {
            fame: 20,
            spells_known: 60,
            population: 40,
            defeated_wizards: 2,
            fortress_kept: true,
            cast_mastery: false,
            rival_cast_mastery: false,
            turn: 300,
            difficulty: 2,
        },
    )
    .unwrap();
    assert_eq!((s.score, s.percent), (1620, 20));
}

/// T-297: a victory in a game built from Core content carries a score. The score hook comes
/// from the setup's `score*` copy (`install_score_rule`). The conquest rules are set by hand, as
/// the victory tests do: no production path sets them yet.
#[test]
fn a_core_victory_carries_a_score() {
    let (p, host) = game(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    assert_eq!(p.seats.len(), 2);
    let winner = host.wizard_for(SeatId(0)).expect("the human seat's wizard");
    let rival = host.wizard_for(SeatId(1)).expect("the rival's wizard");
    let mut state = host.state().clone();
    state.ruleset_mut().conquest = Some(mysteries_core::ruleset::ConquestRules::default());
    let rival_city = state
        .cities
        .iter()
        .find(|(_, city)| city.c.get(OWNER) == Some(&Value::Int(i64::from(rival.0))))
        .map(|(id, _)| *id)
        .expect("the rival owns a capital");
    // Occupy at once: no raze-or-occupy prompt.
    mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::state::WizardWriter::new(tx, winner).set_option(
            mysteries_core::options::RAZE_CITY.into(),
            mysteries_core::options::OptionValue::Bool(false),
        );
        Ok::<(), mysteries_core::Reject>(())
    })
    .expect("the option is set");
    let (events, _) = mysteries_core::tx::transact(&mut state, |tx| {
        mysteries_core::conquest::begin(tx, rival_city, winner)
    })
    .expect("the capture is accepted");
    let ended: Vec<(u32, bool, Option<i64>, Option<i64>)> = events
        .iter()
        .filter_map(|(e, _)| match e {
            mysteries_core::EventKind::GameEnded {
                wizard,
                victory,
                score,
                percent,
            } => Some((*wizard, *victory, *score, *percent)),
            _ => None,
        })
        .collect();
    let won = ended
        .iter()
        .find(|(w, ..)| *w == winner.0)
        .expect("the winner's GameEnded");
    assert!(won.1, "the capturing wizard wins");
    assert!(
        won.2.is_some() && won.3.is_some(),
        "the victory carries a score: {ended:?}"
    );
}

#[test]
fn start_game_gives_the_plans_seats_and_wizards_and_matches_the_test_host() {
    // T-105b: the browser start path builds the same game as the test helper `game`.
    let opts = options("core:difficulty/normal", 3, "core:banner/blue");
    let (p, setup) = built(&opts);
    let host = start_new_game(&setup, &p, "test:ai/balanced", None).expect("starts");
    let (_, reference) = game(&opts);
    assert_eq!(host.state().wizards.len(), p.seats.len());
    assert_eq!(host.state().wizards.len(), reference.state().wizards.len());
    assert_eq!(host.state().hash(), reference.state().hash());
}

/// T-720: the Core enchantment records name their battle effects, the new game copies them, and
/// a battle built from that setup applies them: Holy Armor adds 2 defence, Regeneration grants the
/// Regeneration tag, Invulnerability the Weapon Immunity tag, Guardian Wind the Missile Immunity tag.
#[test]
fn core_enchantment_records_apply_in_a_content_loaded_battle() {
    use mysteries_core::state::{BattleKind, Components, Enchantment, TargetRef, Unit};
    use mysteries_core::tx::transact;
    use mysteries_core::Reject;
    use mysteries_map::TileRef;
    use mysteries_rules::Holder;
    use mysteries_rules_core::abilities::{
        battle_index, MISSILE_IMMUNITY, REGENERATION, WEAPON_IMMUNITY,
    };
    use mysteries_rules_core::combat::UNIT_DEFENCE;

    let content = content();
    let effects = mysteries_persist::setup::enchant_effects(&content);
    assert_eq!(
        effects["core:spell/holy-armor"],
        json!(["combat:modifier=unitDefence,2"])
    );
    let (_, mut setup) = built(&options(
        "core:difficulty/normal",
        1,
        "core:banner/blue",
    ));
    setup.new_game.as_mut().expect("a new game").enchant_effects = effects;
    let mut s = initial_state(&setup).expect("builds");
    assert_eq!(
        s.ruleset().enchant_abilities["core:spell/regeneration"],
        vec!["core:ability/regeneration".to_string()]
    );
    assert_eq!(
        s.ruleset().enchant_modifiers["core:spell/holy-armor"].len(),
        1
    );

    s.ruleset_mut().battle_width = 21;
    s.ruleset_mut().battle_height = 22;
    let owner = WizardId(1);
    let site = TileRef {
        plane: 0,
        x: 5,
        y: 5,
    };
    let (ids, _) = transact(&mut s, |tx| {
        let mut ids = Vec::new();
        for x in [4, 5] {
            ids.push(tx.create_unit(Unit {
                owner: Some(owner),
                x,
                y: 5,
                moves_left: 2,
                c: Components::new(),
            }));
        }
        Ok::<_, Reject>(ids)
    })
    .unwrap();
    transact(&mut s, |tx| {
        mysteries_core::battle::start(
            tx,
            site,
            BattleKind::Field,
            (None, vec![ids[1]]),
            (Some(owner), vec![ids[0]]),
        )
    })
    .unwrap();
    let battle = *s.battles.iter().next().map(|(id, _)| id).expect("battle");
    let holder = Holder::Unit { id: ids[0], owner };
    let plain = battle_index(&s, battle);
    assert!(plain
        .modifiers(UNIT_DEFENCE, holder, &[])
        .unwrap()
        .is_empty());
    assert!(!plain.has_tag(REGENERATION, holder, &[]).unwrap());

    transact(&mut s, |tx| {
        for record in [
            "core:spell/holy-armor",
            "core:spell/regeneration",
            "core:spell/invulnerability",
            "core:spell/guardian-wind",
        ] {
            tx.create_enchantment(Enchantment {
                target: TargetRef::Unit(ids[0]),
                caster: owner,
                record: record.into(),
                upkeep: 0,
                cost: 0,
            });
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    let index = battle_index(&s, battle);
    assert_eq!(
        index.modifiers(UNIT_DEFENCE, holder, &[]).unwrap().len(),
        1,
        "Holy Armor"
    );
    assert!(index.has_tag(REGENERATION, holder, &[]).unwrap());
    assert!(index.has_tag(WEAPON_IMMUNITY, holder, &[]).unwrap());
    assert!(index.has_tag(MISSILE_IMMUNITY, holder, &[]).unwrap());
}

#[test]
fn core_ruleset_populates_prisoner_heroes_excluding_no_offer() {
    let c = content();
    let ruleset = mysteries_persist::setup::ruleset_from_content(&c).expect("standard");
    assert!(
        !ruleset.prisoner_heroes.is_empty(),
        "prisoner_heroes must be populated from core hero records"
    );
    assert!(
        !ruleset
            .prisoner_heroes
            .iter()
            .any(|id| id == "core:unit/gabriel"),
        "noOffer heroes like Gabriel must be excluded from prisoner_heroes"
    );
}
