//! T-126f1: the diplomacy, AI and event acceptance tests (AT-DIP-01 to 11, AT-AI-01 to 06,
//! AT-EVT-01 to 07) run on `data/core-content`: the rule constants are the Core `dip.*`,
//! `ai.*` and event records, units and spells are Core records, and the expected values are the
//! ATs' own. The mechanic-form tests stay in their crates; AT-DIP-03 is a UI check
//! (`excluded.toml`).

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::conquest::{is_banished, is_eliminated};
use mysteries_core::diplomacy::{
    at_war, broken_treaty, hidden_relation, peace_key, peace_turns, TREATY_NONE, TREATY_PACT,
    TREATY_WAR,
};
use mysteries_core::options::OptionValue;
use mysteries_core::ruleset::ConquestRules;
use mysteries_core::state::{
    City, Components, MetaWriter, Relation, RuleProfile, Wizard, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, DiploOffer, EventKind, GameState, Outcome, Reject};
use mysteries_rules_core::hostility::{
    climb_percent, evaluate, HostilityCase, HostilityRules, HOSTILITY_ANNOYED, HOSTILITY_JIHAD,
    HOSTILITY_NONE, HOSTILITY_WARLIKE,
};
use mysteries_rules_core::loot::loot_rules_from_values;
use mysteries_rules_core::setup::{FORTRESS, POPULATION};
use mysteries_rules_core::{
    install_diplomacy_phase, treaty_rules_from_values, DiplomacyConstants, DIPLOMACY,
};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

use crate::core_f_common::battle::{game_with, run, spawn, t, wizard_of};
use crate::core_f_common::{constants, unit};

const HUMAN: WizardId = WizardId(1);
const AI: WizardId = WizardId(2);

fn wizard_row(seat: u32, rule_profile: RuleProfile) -> Wizard {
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

/// A human (wizard 1) and an AI (wizard 2), with the Core diplomacy constants installed and the
/// Core treaty rules in the ruleset.
fn dip_game() -> GameState {
    dip_game_seeded(7)
}

fn dip_game_seeded(seed: u64) -> GameState {
    let c = constants();
    let mut s = GameState::new(seed, 4, 4);
    install_diplomacy_phase(
        &mut s,
        DiplomacyConstants::from_values(&c).expect("dip constants"),
    );
    s.ruleset_mut().diplomacy = Some(treaty_rules_from_values(&c).expect("treaty rules"));
    transact(&mut s, |tx| {
        tx.create_wizard(wizard_row(0, RuleProfile::Human));
        tx.create_wizard(wizard_row(1, RuleProfile::Ai));
        Ok(())
    })
    .unwrap();
    s
}

fn in_contact(s: &mut GameState) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_contacts(BTreeSet::from([(HUMAN, AI)]));
        Ok(())
    })
    .unwrap();
}

fn rel(dp: i64, base: i64) -> Relation {
    Relation {
        dp,
        base,
        initialised: true,
        ..Relation::default()
    }
}

fn set_ai_relation(s: &mut GameState, rel: Relation) {
    transact(s, |tx| {
        let mut relations = BTreeMap::new();
        relations.insert(HUMAN, rel.clone());
        WizardWriter::new(tx, AI).set_relations(relations);
        Ok(())
    })
    .unwrap();
}

fn relation(s: &GameState) -> Relation {
    s.wizards
        .get(&AI)
        .and_then(|w| w.relations.get(&HUMAN).cloned())
        .expect("relation")
}

fn envelope(s: &GameState, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    }
}

fn run_diplomacy(s: &mut GameState) -> Outcome {
    let env = envelope(
        s,
        Command::SysPhase {
            phase: DIPLOMACY.into(),
            rule: DIPLOMACY.into(),
        },
    );
    s.apply_envelope(&env).unwrap()
}

fn propose(s: &mut GameState, offer: DiploOffer) -> Result<Outcome, Reject> {
    let env = envelope(s, Command::DiploPropose { to: AI.0, offer });
    s.apply_envelope(&env)
}

#[test]
fn at_dip_01_diplomacy_is_not_available_before_contact_and_is_after() {
    let mut s = game_with(7, 2, &[]);
    let a = spawn(&mut s, 0, 10, 10);
    spawn(&mut s, 1, 30, 10);
    let w1 = wizard_of(&s, 1);
    let parley = |s: &mut GameState| run(s, 0, Command::Parley { wizard: w1.0 });
    assert_eq!(parley(&mut s).map(|_| ()), Err(Reject::NoContact(w1.0)));
    let path: Vec<_> = (10..=28).map(|x| t(x, 10)).collect();
    run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![a],
            path,
        },
    )
    .unwrap();
    assert!(parley(&mut s).is_ok());
}

#[test]
fn at_dip_02_dp_30_with_base_10_is_25_after_five_turns() {
    let mut s = dip_game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(30, 10));
    for _ in 0..5 {
        run_diplomacy(&mut s);
    }
    assert_eq!(relation(&s).dp, 25);
    assert_eq!(relation(&s).base, 10);
}

#[test]
fn at_dip_04_a_pact_is_refused_at_dp_10_and_accepted_at_11() {
    for (dp, accepted, expect) in [(10, false, 10), (11, true, 31)] {
        let mut s = dip_game();
        in_contact(&mut s);
        set_ai_relation(&mut s, rel(dp, 0));
        propose(&mut s, DiploOffer::Pact).unwrap();
        let got = relation(&s);
        assert_eq!(got.dp, expect, "DP after proposing at {dp}");
        assert_eq!(got.pact == 1, accepted);
    }
}

fn peace_accepted(out: &Outcome) -> bool {
    out.events.iter().any(|e| {
        matches!(
            e.kind,
            EventKind::DiplomacyProposal {
                offer: DiploOffer::Peace,
                accepted: true,
                ..
            }
        )
    })
}

fn give_unit(s: &mut GameState, owner: WizardId, record: &str) -> i64 {
    let cost = i64::from(unit(record).cost);
    let key = "core:component/unit-type";
    s.ruleset_mut().unit_type_key = key.into();
    s.ruleset_mut().builds.insert(
        record.into(),
        mysteries_core::ruleset::Build {
            cost,
            unit: true,
            ..Default::default()
        },
    );
    transact(s, |tx| {
        let mut c = Components::new();
        c.insert(key.into(), Value::Text(record.into()));
        tx.create_unit(mysteries_core::state::Unit {
            owner: Some(owner),
            x: 1,
            y: 1,
            moves_left: 2,
            c,
        });
        Ok(())
    })
    .unwrap();
    cost
}

#[test]
fn at_dip_05_peace_is_accepted_only_while_losing_and_lasts_8_to_13_turns() {
    let mut s = dip_game();
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            pact: TREATY_WAR,
            ..rel(-30, -30)
        },
    );
    // The AI fields Paladins (200); the human adds Troll Halberdiers (120), then Pikemen (80) for a
    // tie, then Cavalry (40) to out-muscle it.
    let ai_power = give_unit(&mut s, AI, "core:unit/paladins");
    let mut human = give_unit(&mut s, HUMAN, "core:unit/trolls-halberdiers");
    assert!(human < ai_power);
    let out = propose(&mut s, DiploOffer::Peace).unwrap();
    assert!(!peace_accepted(&out), "a winning AI refuses peace");
    assert!(at_war(&s, HUMAN, AI));
    assert_eq!(relation(&s).dp, -30);
    human += give_unit(&mut s, HUMAN, "core:unit/steppefolk-pikemen");
    assert_eq!(human, ai_power, "tied strength");
    assert!(!peace_accepted(
        &propose(&mut s, DiploOffer::Peace).unwrap()
    ));
    give_unit(&mut s, HUMAN, "core:unit/human-cavalry");
    let out = propose(&mut s, DiploOffer::Peace).unwrap();
    assert!(peace_accepted(&out), "a losing AI accepts peace");
    assert!(!at_war(&s, HUMAN, AI));
    assert_eq!(relation(&s).dp, -30 + 40);
    let turns = peace_turns(&s, HUMAN, AI);
    assert!((8..=13).contains(&turns), "{turns}");
    for left in (1..turns).rev() {
        run_diplomacy(&mut s);
        assert_eq!(peace_turns(&s, HUMAN, AI), left);
    }
    run_diplomacy(&mut s);
    assert_eq!(peace_turns(&s, HUMAN, AI), 0);
    assert!(!s.meta().accumulators.contains_key(&peace_key(HUMAN, AI)));
    // Across seeds the duration spans 8 to 13.
    let mut seen = BTreeSet::new();
    for seed in 1..=60u64 {
        let mut s = dip_game_seeded(seed);
        in_contact(&mut s);
        set_ai_relation(
            &mut s,
            Relation {
                pact: TREATY_WAR,
                ..rel(-20, -20)
            },
        );
        give_unit(&mut s, HUMAN, "core:unit/paladins");
        assert!(peace_accepted(&propose(&mut s, DiploOffer::Peace).unwrap()));
        seen.insert(peace_turns(&s, HUMAN, AI));
    }
    assert!(seen.contains(&8) && seen.contains(&13), "saw {seen:?}");
}

/// Seat 0 a human, seats 1 and 2 AIs, all in contact, with the Core treaty rules.
fn three_seats() -> GameState {
    let mut s = game_with(7, 3, &[1, 2]);
    s.ruleset_mut().diplomacy = Some(treaty_rules_from_values(&constants()).unwrap());
    let ids: Vec<WizardId> = (0..3).map(|seat| wizard_of(&s, seat)).collect();
    transact(&mut s, |tx| {
        let mut pairs = BTreeSet::new();
        for a in &ids {
            for b in &ids {
                if a < b {
                    pairs.insert((*a, *b));
                }
            }
        }
        MetaWriter::new(tx, ()).set_contacts(pairs);
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

#[test]
fn at_dip_06_attacking_a_pact_partner_breaks_the_pact_with_penalties() {
    let mut s = three_seats();
    let (human, ai, other) = (wizard_of(&s, 0), wizard_of(&s, 1), wizard_of(&s, 2));
    transact(&mut s, |tx| {
        let mut relations = BTreeMap::new();
        relations.insert(
            human,
            Relation {
                dp: 40,
                base: 40,
                initialised: true,
                pact: TREATY_PACT,
                ..Relation::default()
            },
        );
        WizardWriter::new(tx, ai).set_relations(relations);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let attacker = spawn(&mut s, 0, 1, 1);
    spawn(&mut s, 1, 2, 1);
    run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![attacker],
            path: vec![t(1, 1), t(2, 1)],
        },
    )
    .unwrap();
    let r = s.wizards.get(&ai).unwrap().relations[&human].clone();
    assert_eq!(r.pact, TREATY_NONE);
    assert!((20..=39).contains(&r.dp), "DP falls by 1d20, got {}", r.dp);
    assert_eq!((r.treaty, r.exchange, r.peace), (-200, -200, -200));
    assert_eq!(broken_treaty(&s, human, ai), Some(TREATY_PACT));
    assert_eq!(
        hidden_relation(&s, other, human),
        -5,
        "other AIs' relations fall"
    );
    assert_eq!(hidden_relation(&s, ai, human), -10);
    assert!(!at_war(&s, human, ai));
}

fn near_game() -> GameState {
    let mut s = dip_game();
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(AI.0)));
        tx.create_city(City { x: 0, y: 0, c });
        Ok(())
    })
    .unwrap();
    in_contact(&mut s);
    s
}

#[test]
fn at_dip_07_a_unit_next_to_an_ai_city_costs_dp_on_turn_1_and_breaks_the_pact_after_turn_3() {
    let mut s = near_game();
    set_ai_relation(
        &mut s,
        Relation {
            pact: TREATY_PACT,
            ..rel(40, 40)
        },
    );
    transact(&mut s, |tx| {
        tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c: Default::default(),
            owner: Some(HUMAN),
            moves_left: 0,
        });
        Ok(())
    })
    .unwrap();
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert!(
        (35..=39).contains(&r.dp),
        "turn 1 costs 1d5 DP, got {}",
        r.dp
    );
    assert_eq!(r.pact, TREATY_PACT);
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).pact, TREATY_PACT);
    let before = relation(&s).dp;
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert_eq!(r.pact, TREATY_NONE, "broken after turn 3");
    assert!(r.dp < before);
    assert_eq!((r.treaty, r.exchange, r.peace), (-200, -200, -200));
}

fn war_events(s: &mut GameState) -> Vec<EventKind> {
    run_diplomacy(s)
        .events
        .into_iter()
        .map(|e| e.kind)
        .filter(|k| matches!(k, EventKind::WarDeclared { .. }))
        .collect()
}

fn war_game(turn: u32) -> GameState {
    let mut s = dip_game();
    give_unit(&mut s, AI, "core:unit/clansfolk-spearmen");
    transact(&mut s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok(())
    })
    .unwrap();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(-100, -100));
    s
}

#[test]
fn at_dip_08_no_ai_initiated_war_before_turn_100_possible_from_100() {
    assert_eq!(constants()["dip.war.startTurn"], 100);
    let mut s = war_game(99);
    for _ in 0..300 {
        assert!(war_events(&mut s).is_empty(), "no war before turn 100");
        set_ai_relation(&mut s, rel(-100, -100));
    }
    assert!(!at_war(&s, AI, HUMAN));
    let mut s = war_game(100);
    let mut declared = false;
    for _ in 0..300 {
        if war_events(&mut s).iter().any(
            |e| matches!(e, EventKind::WarDeclared { by, on } if *by == AI.0 && *on == HUMAN.0),
        ) {
            declared = true;
            break;
        }
        set_ai_relation(&mut s, rel(-100, -100));
    }
    assert!(declared, "war is possible from turn 100");
    assert_eq!(relation(&s).pact, TREATY_WAR);
}

#[test]
fn at_dip_09_a_threat_costs_minus_50_temporary_and_minus_30_core() {
    let mut s = dip_game();
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            treaty: 60,
            peace: 0,
            exchange: -20,
            cold_shoulder: 10,
            ..rel(40, 0)
        },
    );
    propose(&mut s, DiploOffer::Threat).unwrap();
    let got = relation(&s);
    assert_eq!(got.dp, 10);
    assert_eq!(got.treaty, 10);
    assert_eq!(got.peace, -50);
    assert_eq!(got.exchange, -70);
    assert_eq!(got.cold_shoulder, -40);
    assert_eq!(got.pact, 0);
}

/// A game where seat 1's wizard holds a target city (3 citizens) at (3, 1) with the fortress and a
/// second city, seat 0's attacker stands at (1, 1), and the Core conquest and loot rules apply.
pub(crate) fn conquest_game(second_city: bool) -> (GameState, u32, WizardId, WizardId) {
    let c = constants();
    let mut s = game_with(7, 2, &[1]);
    s.ruleset_mut().city_keys.population = POPULATION.into();
    s.ruleset_mut().conquest = Some(ConquestRules {
        size_floors: vec![
            1,
            c["citySizeVillage"],
            c["citySizeTown"],
            c["citySizeCity"],
            c["citySizeCapital"],
        ],
        occupy_fame: vec![
            0,
            0,
            c["fameConquestTown"],
            c["fameConquestCity"],
            c["fameConquestCapital"],
        ],
        raze_divisor: 10,
        fortress_key: FORTRESS.into(),
        summon_key: mysteries_rules_core::combat::SUMMONED.into(),
        ..Default::default()
    });
    s.ruleset_mut().loot = Some(loot_rules_from_values(&c).expect("Core loot constants"));
    let (w0, w1) = (wizard_of(&s, 0), wizard_of(&s, 1));
    let make = |s: &mut GameState, x: u16, y: u16, fortress: bool| {
        transact(s, |tx| {
            let mut cc = Components::new();
            cc.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
            cc.insert(POPULATION.into(), Value::Int(3));
            if fortress {
                cc.insert(FORTRESS.into(), Value::Int(1));
            }
            Ok::<u32, Reject>(tx.create_city(City { x, y, c: cc }))
        })
        .unwrap()
        .0
    };
    let target = make(&mut s, 3, 1, true);
    if second_city {
        make(&mut s, 9, 9, false);
    }
    run(
        &mut s,
        0,
        Command::SetOption {
            wizard: w0.0,
            option: mysteries_core::options::RAZE_CITY.into(),
            value: OptionValue::Bool(false),
        },
    )
    .unwrap();
    (s, target, w0, w1)
}

pub(crate) fn take_fortress(s: &mut GameState) -> Outcome {
    let unit = spawn(s, 0, 1, 1);
    run(
        s,
        0,
        Command::UnitMove {
            units: vec![unit],
            path: vec![t(1, 1), t(2, 1), t(3, 1)],
        },
    )
    .unwrap()
}

#[test]
fn at_dip_10_a_fortress_falling_banishes_a_rival_with_two_cities_and_the_last_city_eliminates() {
    let (mut s, target, _w0, w1) = conquest_game(true);
    take_fortress(&mut s);
    assert!(!s
        .cities
        .get(&CityId(target))
        .unwrap()
        .c
        .contains_key(FORTRESS));
    assert!(is_banished(&s, w1));
    assert!(!is_eliminated(&s, w1));
    // The rival's last city falls: it is eliminated and its summons vanish.
    let (mut s, _target, _w0, w1) = conquest_game(false);
    let summon = spawn(&mut s, 1, 6, 6);
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(summon))
            .set_component(
                mysteries_rules_core::combat::SUMMONED.into(),
                Value::Int(1),
            );
        Ok::<(), Reject>(())
    })
    .unwrap();
    take_fortress(&mut s);
    assert!(is_eliminated(&s, w1));
    assert!(s.units.get(&mysteries_std::ids::UnitId(summon)).is_none());
}

#[test]
fn at_dip_11_capturing_a_fortress_loots_200_mana_150_gold_two_spells_and_5_fame() {
    let (mut s, _target, w0, w1) = conquest_game(true);
    let spells = [
        "core:spell/fire-bolt",
        "core:spell/stone-skin",
        "core:spell/healing",
    ];
    transact(&mut s, |tx| {
        let mut victim = WizardWriter::new(tx, w1);
        victim.set_rule_profile(RuleProfile::Ai);
        victim.set_mana(400);
        victim.set_gold(300);
        victim.set_known(spells.iter().map(|x| x.to_string()).collect());
        let mut thief = WizardWriter::new(tx, w0);
        thief.set_fame(0);
        thief.set_gold(0);
        thief.set_known(
            ["core:spell/fire-bolt".to_string()]
                .into_iter()
                .collect(),
        );
        thief.set_learnable(spells.iter().map(|x| x.to_string()).collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    let out = take_fortress(&mut s);
    let gold = out
        .events
        .iter()
        .find_map(|e| match e.kind {
            EventKind::CityCaptured { gold, .. } => Some(gold),
            _ => None,
        })
        .expect("captured");
    let w = s.wizards.get(&w0).unwrap();
    assert_eq!(w.mana, 200);
    assert_eq!(w.gold, gold);
    assert_eq!(w.fame, 5);
    let learned: Vec<&String> = w
        .known
        .iter()
        .filter(|k| k.as_str() != "core:spell/fire-bolt")
        .collect();
    assert_eq!(learned.len(), 2, "at most two spells, both new");
    let _ = (HOSTILITY_JIHAD, hostility_fixture());
}

fn hostility_fixture() -> HostilityRules {
    HostilityRules::from_values(&constants())
        .unwrap()
        .expect("hostility group")
}

fn case<'a>(personality: &'a str, dp: i64) -> HostilityCase<'a> {
    HostilityCase {
        personality: Some(personality),
        at_war: false,
        treaty: false,
        mastery_caster: false,
        dp,
        hidden: 0,
    }
}

fn rates(rules: &HostilityRules, case: &HostilityCase, n: u32) -> [u32; 5] {
    let mut rng = mysteries_std::rng::Rng::from_seed(99);
    let mut counts = [0u32; 5];
    for _ in 0..n {
        counts[usize::from(evaluate(rules, case, &mut |sides| rng.die(sides)))] += 1;
    }
    counts
}

#[test]
fn at_ai_05_the_climb_chance_follows_the_formula_and_a_peaceful_ai_climbs_less() {
    let rules = hostility_fixture();
    // DP -60: 60 / 2 + 50 = 80, then the personality term: Maniacal +40, Peaceful -20.
    assert_eq!(climb_percent(&rules, &case("maniacal", -60)), 120);
    assert_eq!(climb_percent(&rules, &case("peaceful", -60)), 60);
    let m = rates(&rules, &case("maniacal", -60), 1000);
    assert_eq!(m[usize::from(HOSTILITY_NONE)], 0);
    assert_eq!(m[usize::from(HOSTILITY_WARLIKE)], 1000);
    let p = rates(&rules, &case("peaceful", -60), 1000);
    let climbed = 1000 - p[usize::from(HOSTILITY_NONE)];
    assert!((540..=640).contains(&climbed), "{climbed}");
    assert!(p[usize::from(HOSTILITY_ANNOYED)] > 0 && climbed < 1000 - m[0]);
    // At war a 40% Jihad chance for a Maniacal AI.
    let mut at_war_case = case("maniacal", -60);
    at_war_case.at_war = true;
    let w = rates(&rules, &at_war_case, 1000);
    let jihad = w[usize::from(HOSTILITY_JIHAD)];
    assert!((340..=460).contains(&jihad), "jihad {jihad} of 1000");
}

// --- AI ---

use std::path::PathBuf;

use mysteries_core::options::{set_game_option, RANDOM_EVENTS_OFF};
use mysteries_modhost::content::Record;
use mysteries_persist::setup::{apply_plan, rule_constants, setup_catalogue, wizard_catalogue};
use mysteries_persist::{initial_state, GameSetup, NewGameSetup};
use mysteries_rules_core::ai_difficulty::{scale, AiCityPcts};
use mysteries_rules_core::ai_start::ai_wizard;
use mysteries_rules_core::event_effects::{
    apply, apply_world, check, ends, loss_chance_pct, parse, parse_end,
};
use mysteries_rules_core::event_pick::{pick_type, pick_victim, EventType};
use mysteries_rules_core::events::{EventRules, EVENTS, LAST_EVENT};
use mysteries_rules_core::outpost::DIFFICULTY_OPTION;
use mysteries_rules_core::setup::CapitalSpec;
use mysteries_rules_core::setup_options::{plan, Land, Magic, SetupOptions};
use mysteries_rules_core::wizard::{WizardSpec, WizardStart};
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_session::{ControllerKind, SessionHost};
use serde_json::json;

fn setup_options(difficulty: &str, opponents: u8) -> SetupOptions {
    SetupOptions {
        difficulty: difficulty.into(),
        opponents,
        land: Land::Medium,
        magic: Magic::Normal,
        width: 60,
        height: 40,
        banner: "core:banner/blue".into(),
    }
}

/// A new Core game of a human and four AIs, planned from the Core setup records.
pub(crate) fn core_new_game() -> (
    mysteries_rules_core::ai_profile::AiProfileSpec,
    GameSetup,
    SessionHost,
) {
    let frozen = core_frozen();
    let content = frozen.content();
    let cat = setup_catalogue(content);
    let profile = mysteries_persist::setup::ai_profile_spec(content, "core:aiProfile/balanced")
        .expect("the Core AI profile");
    let mut p = plan(&cat, &setup_options("core:difficulty/normal", 4)).expect("plans");
    for (seat, realm) in [
        (1, "core:realm/life"),
        (2, "core:realm/death"),
        (3, "core:realm/chaos"),
        (4, "core:realm/nature"),
    ] {
        assert!(p.set_start(
            seat,
            WizardStart {
                realm_books: [(realm.to_string(), 6)].into_iter().collect(),
                skill_points: 0,
                alchemy: false,
                grade: None,
                picks: Vec::new(),
                wizard_traits: vec!["core:wizardTrait/grand-magus".into()],
                explain: Vec::new(),
            }
        ));
    }
    p.set_ai_profile(profile.clone());
    let setup = GameSetup {
        seed: 11,
        width: 60,
        height: 40,
        debug: false,
        new_game: Some(NewGameSetup {
            fog_of_war_off: false,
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
    apply_plan(&mut host, &p, "core:aiProfile/balanced").expect("applies");
    (profile, setup, host)
}

#[test]
fn at_ai_01_each_of_four_ais_has_a_personality_and_an_objective_the_mirror_shows() {
    let (profile, _setup, host) = core_new_game();
    let personalities: BTreeSet<&str> = profile
        .personalities
        .iter()
        .map(|x| x.id.as_str())
        .collect();
    assert_eq!(personalities.len(), 6, "the 6 Core personalities");
    let objectives: BTreeSet<&str> = profile.objectives.iter().map(|x| x.id.as_str()).collect();
    let mut seen = 0;
    for (id, w) in host.state().wizards.iter() {
        let mirror = profile
            .mirror(host.state(), *id)
            .expect("the wizard exists");
        if w.seat == SeatId(0) {
            assert_eq!((mirror.personality, mirror.objective), (None, None));
            continue;
        }
        seen += 1;
        assert!(personalities.contains(mirror.personality.expect("a personality").as_str()));
        assert!(objectives.contains(mirror.objective.expect("an objective").as_str()));
    }
    assert_eq!(seen, 4);
}

#[test]
fn at_ai_03_the_hardest_difficulty_gives_an_ai_city_400_percent_and_halves_unit_gold_upkeep() {
    let frozen = core_frozen();
    let impossible = frozen
        .content()
        .entries()
        .iter()
        .find_map(|e| match &e.record {
            Record::Difficulty(d) if d.id == "core:difficulty/impossible" => d.ai_city.clone(),
            _ => None,
        })
        .expect("the Impossible row");
    let pcts = AiCityPcts {
        pop_growth: impossible.pop_growth_percent.unwrap(),
        production: impossible.production_percent.unwrap(),
        gold: impossible.gold_percent.unwrap(),
        mana: impossible.mana_percent.unwrap(),
        food: impossible.food_percent.unwrap(),
        research: impossible.research_percent.unwrap(),
        building_upkeep: impossible.building_upkeep_percent.unwrap(),
        unit_gold_upkeep: impossible.unit_gold_upkeep_percent.unwrap(),
    };
    assert_eq!(
        scale(10, pcts.production),
        40,
        "10 production at 400 percent"
    );
    assert_eq!(
        scale(4, pcts.unit_gold_upkeep),
        2,
        "unit gold upkeep is halved"
    );
    assert_eq!(
        scale(10, pcts.building_upkeep),
        3,
        "30 percent of a hall's 10"
    );
    assert_eq!(scale(10, 100), 10, "the easier rows leave the city alone");
}

#[test]
fn at_ai_06_ai_wizards_spend_11_13_and_15_picks_on_the_three_top_rows() {
    let frozen = core_frozen();
    let content = frozen.content();
    let cat = setup_catalogue(content);
    let rules = wizard_catalogue(content).expect("the wizard rules load");
    for (difficulty, picks) in [
        ("intro", 11),
        ("easy", 11),
        ("normal", 11),
        ("hard", 13),
        ("impossible", 15),
    ] {
        let p = plan(
            &cat,
            &setup_options(&format!("core:difficulty/{difficulty}"), 3),
        )
        .expect("plans");
        assert_eq!(p.seats[0].ai_picks, None);
        for seat in &p.seats[1..] {
            assert_eq!(seat.ai_picks, Some(picks), "{difficulty}");
            let mut base = WizardSpec {
                name: "Lumina".into(),
                portrait: 0,
                difficulty: format!("core:difficulty/{difficulty}"),
                race: String::new(),
                books: [("core:realm/life".to_string(), 10)]
                    .into_iter()
                    .collect(),
                wizard_traits: vec!["core:wizardTrait/charismatic".into()],
            };
            base.race = rules.available_races(&base)[0].clone();
            let mut rng = mysteries_std::rng::Rng::from_seed(5);
            let start =
                ai_wizard(&rules, seat, &base, &mut |n| rng.die(n)).expect("a legal wizard");
            let books: i64 = start.realm_books.values().sum();
            assert!(books <= picks, "{difficulty}");
            assert!(
                books + start.wizard_traits.len() as i64 >= picks - 3,
                "{difficulty}: spent too few"
            );
        }
    }
    let _ = PathBuf::new();
}

// --- events ---

fn event_game(difficulty: i64) -> GameState {
    let mut s = GameState::new(11, 20, 20);
    mysteries_rules_core::install(&mut s);
    let numbers = EventRules::from_values(&constants()).expect("the Core record is whole");
    let no_strength: mysteries_rules_core::events::Strength = std::sync::Arc::new(|_, _| 0);
    mysteries_rules_core::events::register(s.phase_rules_mut(), numbers, no_strength);
    set_game_option(&mut s, DIFFICULTY_OPTION, OptionValue::Int(difficulty));
    let _ = RANDOM_EVENTS_OFF;
    s
}

fn set_clock(s: &mut GameState, turn: u32, last: Option<i64>) {
    transact(s, |tx| {
        MetaWriter::new(tx, ()).set_turn(turn);
        let mut all = BTreeMap::new();
        if let Some(last) = last {
            all.insert(LAST_EVENT.to_string(), last);
        }
        MetaWriter::new(tx, ()).set_accumulators(all);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn run_events(s: &mut GameState) -> bool {
    let env = envelope(
        s,
        Command::SysPhase {
            phase: EVENTS.into(),
            rule: EVENTS.into(),
        },
    );
    s.apply_envelope(&env)
        .expect("the events phase runs")
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::EventFired { .. }))
}

#[test]
fn at_evt_01_normal_twenty_turns_after_the_last_event_fires_about_15_in_512() {
    let mut s = event_game(2);
    let mut fired = 0;
    for _ in 0..10_000 {
        set_clock(&mut s, 20, Some(0));
        if run_events(&mut s) {
            fired += 1;
        }
    }
    assert!(
        (240..=350).contains(&fired),
        "fired {fired} times of 10,000"
    );
}

#[test]
fn at_evt_02_no_event_fires_in_the_first_five_turns() {
    let mut s = event_game(4);
    for turn in 1..=5 {
        set_clock(&mut s, turn, None);
        let quiet = s.hash();
        for _ in 0..200 {
            assert!(!run_events(&mut s), "fired on turn {turn}");
        }
        assert_eq!(quiet, s.hash());
    }
    set_clock(&mut s, 8, Some(3));
    for _ in 0..200 {
        assert!(!run_events(&mut s));
    }
}

#[test]
fn at_evt_03_the_strongest_wizard_is_the_most_frequent_bad_event_victim() {
    let mut counts: BTreeMap<WizardId, u32> = BTreeMap::new();
    let candidates = [(WizardId(0), 100), (WizardId(1), 100), (WizardId(2), 700)];
    let mut s = GameState::new(11, 20, 20);
    transact(&mut s, |tx| {
        for _ in 0..1_000 {
            let victim = pick_victim(tx, &candidates, false).expect("weights are not all zero");
            *counts.entry(victim).or_default() += 1;
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    let strongest = counts[&WizardId(2)];
    assert!(counts.values().all(|c| *c <= strongest), "{counts:?}");
    assert!(
        (700..=850).contains(&strongest),
        "strongest took {strongest}"
    );
}

fn core_event(id: &str) -> mysteries_modhost::content::Event {
    let frozen = core_frozen();
    match &frozen
        .content()
        .get(id)
        .unwrap_or_else(|| panic!("{id}"))
        .record
    {
        Record::Event(e) => e.clone(),
        other => panic!("not an event: {other:?}"),
    }
}

fn event_wizard(gold: i64) -> (GameState, WizardId) {
    let mut s = GameState::new(11, 20, 20);
    let (id, _) = transact(&mut s, |tx| {
        let id = tx.create_wizard(wizard_row(0, RuleProfile::Human));
        WizardWriter::new(tx, id).set_gold(gold);
        Ok::<_, Reject>(id)
    })
    .unwrap();
    (s, id)
}

#[test]
fn at_evt_04_a_minimum_turn_150_event_is_rejected_on_149_and_allowed_on_150() {
    let meteor = core_event("core:event/starfall");
    let types = [EventType {
        id: meteor.id.clone(),
        weight: meteor.weight,
        good: meteor.good,
        picks_victim: false,
        exclusivity_group: None,
        minimum_turn: meteor.minimum_turn,
        effects: Vec::new(),
        end: None,
    }];
    assert_eq!(meteor.minimum_turn, 150);
    let mut s = GameState::new(11, 20, 20);
    transact(&mut s, |tx| {
        for _ in 0..20 {
            assert!(pick_type(tx, &types, 149, &[]).is_none(), "turn 149");
        }
        for _ in 0..20 {
            let picked = pick_type(tx, &types, 150, &[]).map(|e| e.id.as_str());
            assert_eq!(picked, Some("core:event/starfall"));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn at_evt_05_piracy_on_1000_gold_loses_300_to_500_in_tens() {
    let record = core_event("core:event/piracy");
    let piracy = parse(&record.effects[0]).unwrap();
    let (mut s, w) = event_wizard(1000);
    let mut seen = (i64::MAX, i64::MIN);
    transact(&mut s, |tx| {
        for _ in 0..500 {
            WizardWriter::new(tx, w).set_gold(1000);
            apply(tx, w, std::slice::from_ref(&piracy));
            let lost = 1000 - tx.state().wizards.get(&w).expect("wizard").gold;
            assert!((300..=500).contains(&lost), "lost {lost}");
            assert_eq!(lost % 10, 0);
            seen = (seen.0.min(lost), seen.1.max(lost));
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(seen.0 < seen.1);
}

#[test]
fn at_evt_06_plague_in_a_pop_10_city_has_a_90_percent_chance_never_below_2_and_ends_only_after_turn_4(
) {
    let record = core_event("core:event/plague");
    let plague = parse(&record.effects[0]).unwrap();
    let end = parse_end(record.end_trigger.as_ref().unwrap()).unwrap();
    assert_eq!(loss_chance_pct(10, 1, 10), 90);
    let (mut s, w) = event_wizard(0);
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w.0)));
        c.insert(POPULATION.into(), Value::Int(10));
        Ok::<_, Reject>(CityId(tx.create_city(City { x: 3, y: 4, c })))
    })
    .unwrap();
    let mut dropped = false;
    transact(&mut s, |tx| {
        for _ in 0..20 {
            apply(tx, w, std::slice::from_ref(&plague));
            let pop = match tx.state().cities.get(&city).unwrap().c.get(POPULATION) {
                Some(Value::Int(p)) => *p,
                _ => unreachable!(),
            };
            assert!(pop >= 2, "pop {pop}");
            dropped |= pop < 10;
        }
        for turns_active in 0..=4 {
            for _ in 0..200 {
                assert!(!ends(tx, end, turns_active), "turn {turns_active}");
            }
        }
        let ended = (0..2000).filter(|_| ends(tx, end, 5)).count();
        assert!(
            (40..=170).contains(&ended),
            "5% of 2000 is about 100: {ended}"
        );
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(dropped);
}

#[test]
fn at_evt_07_remove_all_globals_is_rejected_when_none_exist() {
    use mysteries_core::state::{Enchantment, TargetRef};
    let record = core_event("core:event/sever-magic");
    let effects = [parse(&record.effects[0]).unwrap()];
    let (mut s, w) = event_wizard(0);
    assert_eq!(check(&s, &effects), Err(Reject::Unsupported));
    transact(&mut s, |tx| {
        for target in [TargetRef::World, TargetRef::Wizard(w)] {
            tx.create_enchantment(Enchantment {
                target,
                caster: w,
                record: "core:spell/detect-magic".into(),
                upkeep: 0,
                cost: 10,
            });
        }
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(check(&s, &effects), Ok(()));
    transact(&mut s, |tx| {
        apply_world(tx, &effects);
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert_eq!(
        s.enchantments.iter().count(),
        1,
        "only the wizard's remains"
    );
    assert_eq!(check(&s, &effects), Err(Reject::Unsupported));
}
