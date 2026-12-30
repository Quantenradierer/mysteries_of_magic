//! T-095a: AI relations drift toward their base, recover their temporary modifiers and start
//! from a personality base (DIP-02, DIP-13, AT-DIP-02). Relations are kept only by AI wizards,
//! and only for pairs in contact.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::state::{MetaWriter, Relation, RuleProfile, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, GameState, Tx};
use mysteries_rules_core::{install_diplomacy_phase, DiplomacyConstants, DIPLOMACY};
use mysteries_std::ids::{SeatId, WizardId};

const HUMAN: WizardId = WizardId(1);
const AI: WizardId = WizardId(2);

fn values() -> BTreeMap<String, i64> {
    [
        ("dip.dpMin", -100),
        ("dip.dpMax", 100),
        ("dip.drift", 1),
        ("dip.recover", 10),
        ("dip.base.default", 0),
        ("dip.base.peaceful", 20),
        ("dip.base.ruthless", -30),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn constants() -> DiplomacyConstants {
    DiplomacyConstants::from_values(&values()).expect("the constants are whole")
}

fn wizard(seat: u32, rule_profile: RuleProfile) -> Wizard {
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

/// A human (wizard 1) and an AI (wizard 2) that are not yet in contact.
fn game() -> GameState {
    let mut s = GameState::new(7, 4, 4);
    install_diplomacy_phase(&mut s, constants());
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        Ok(())
    })
    .unwrap();
    s
}

fn in_contact(s: &mut GameState) {
    transact(s, |tx: &mut Tx| {
        let pairs = BTreeSet::from([(HUMAN, AI)]);
        MetaWriter::new(tx, ()).set_contacts(pairs);
        Ok(())
    })
    .unwrap();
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

fn set_personality(s: &mut GameState, id: WizardId, personality: Option<&str>) {
    let personality = personality.map(str::to_string);
    transact(s, |tx| {
        WizardWriter::new(tx, id).set_personality(personality);
        Ok(())
    })
    .unwrap();
}

fn run_diplomacy(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: DIPLOMACY.into(),
            rule: DIPLOMACY.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

fn relation(s: &GameState) -> Relation {
    s.wizards
        .get(&AI)
        .and_then(|w| w.relations.get(&HUMAN).cloned())
        .expect("the AI keeps a relation toward the human")
}

fn rel(dp: i64, base: i64) -> Relation {
    Relation {
        dp,
        base,
        initialised: true,
        ..Relation::default()
    }
}

#[test]
fn at_dip_02_dp_30_with_base_10_is_25_after_five_turns() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(30, 10));
    for _ in 0..5 {
        run_diplomacy(&mut s);
    }
    assert_eq!(relation(&s).dp, 25);
    assert_eq!(relation(&s).base, 10, "the base does not move");
}

#[test]
fn dp_drifts_toward_base_and_stops_at_it() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(8, 10));
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).dp, 9);
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).dp, 10);
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).dp, 10, "no overshoot");
}

#[test]
fn dp_drifts_up_from_below_base_one_point_a_turn() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(-20, 0));
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).dp, -19);
}

#[test]
fn temporary_modifiers_recover_ten_a_turn_toward_zero() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            treaty: 25,
            peace: -25,
            exchange: 5,
            cold_shoulder: -20,
            initialised: true,
            ..rel(10, 10)
        },
    );
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert_eq!(
        (r.treaty, r.peace, r.exchange, r.cold_shoulder),
        (15, -15, 0, -10)
    );
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert_eq!(
        (r.treaty, r.peace, r.exchange, r.cold_shoulder),
        (5, -5, 0, 0)
    );
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert_eq!(
        (r.treaty, r.peace, r.exchange, r.cold_shoulder),
        (0, 0, 0, 0)
    );
}

#[test]
fn dp_is_kept_inside_the_range_from_data() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(150, 150));
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).dp, 100);
}

#[test]
fn a_new_relation_starts_at_the_personality_base() {
    let mut s = game();
    in_contact(&mut s);
    set_personality(&mut s, AI, Some("ruthless"));
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert!(r.initialised);
    assert_eq!((r.base, r.dp), (-30, -30));
}

#[test]
fn an_ai_without_a_known_personality_starts_at_the_default_base() {
    let mut s = game();
    in_contact(&mut s);
    set_personality(&mut s, AI, Some("unknown-personality"));
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).base, 0);
}

#[test]
fn a_human_keeps_no_relations_and_pairs_out_of_contact_get_none() {
    let mut s = game();
    run_diplomacy(&mut s);
    assert!(
        s.wizards.get(&AI).unwrap().relations.is_empty(),
        "no contact yet"
    );
    in_contact(&mut s);
    run_diplomacy(&mut s);
    assert!(
        s.wizards.get(&HUMAN).unwrap().relations.is_empty(),
        "only AI wizards keep relations"
    );
    assert!(s.wizards.get(&AI).unwrap().relations.contains_key(&HUMAN));
}

#[test]
fn a_phase_with_nothing_to_change_writes_nothing() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(10, 10));
    run_diplomacy(&mut s);
    let before = s.hash();
    run_diplomacy(&mut s);
    assert_eq!(s.hash(), before);
}

#[test]
fn missing_or_inverted_constants_are_refused_by_name() {
    let mut values = values();
    values.remove("dip.recover");
    assert!(DiplomacyConstants::from_values(&values).is_err());
    let mut values = self::values();
    values.insert("dip.dpMin".into(), 200);
    assert!(DiplomacyConstants::from_values(&values).is_err());
}

/// AT-DIP-04 (T-096): the AI refuses a Wizard Pact at DP 10 and accepts at 11, adding 20.
#[test]
fn at_dip_04_pact_refused_at_10_accepted_at_11() {
    let thresholds = mysteries_rules_core::treaty_rules_from_values(&BTreeMap::from([
        ("dip.pact.minDp".to_string(), 11),
        ("dip.pact.gain".to_string(), 20),
        ("dip.alliance.minDp".to_string(), 51),
        ("dip.alliance.gain".to_string(), 20),
        ("dip.threat.temp".to_string(), -50),
        ("dip.threat.core".to_string(), -30),
    ]))
    .expect("the thresholds are whole");
    for (dp, accepted, expect) in [(10, false, 10), (11, true, 31)] {
        let mut s = game();
        s.ruleset_mut().diplomacy = Some(thresholds.clone());
        in_contact(&mut s);
        set_ai_relation(&mut s, rel(dp, 0));
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::DiploPropose {
                to: AI.0,
                offer: mysteries_core::DiploOffer::Pact,
            },
        };
        s.apply_envelope(&env).unwrap();
        let got = relation(&s);
        assert_eq!(got.dp, expect, "DP after proposing at {dp}");
        assert_eq!(got.pact == 1, accepted, "pact after proposing at {dp}");
    }
}

/// AT-DIP-09 (T-096b): a threat costs the AI -50 on each temporary modifier and -30 core DP. The
/// threat is never accepted.
#[test]
fn at_dip_09_threat_costs_minus_50_temporary_and_minus_30_core() {
    let thresholds = mysteries_rules_core::treaty_rules_from_values(&BTreeMap::from([
        ("dip.pact.minDp".to_string(), 11),
        ("dip.pact.gain".to_string(), 20),
        ("dip.alliance.minDp".to_string(), 51),
        ("dip.alliance.gain".to_string(), 20),
        ("dip.threat.temp".to_string(), -50),
        ("dip.threat.core".to_string(), -30),
    ]))
    .expect("the thresholds are whole");
    let mut s = game();
    s.ruleset_mut().diplomacy = Some(thresholds);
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
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploPropose {
            to: AI.0,
            offer: mysteries_core::DiploOffer::Threat,
        },
    };
    s.apply_envelope(&env).unwrap();
    let got = relation(&s);
    assert_eq!(got.dp, 10, "core DP after a threat");
    assert_eq!(got.treaty, 10);
    assert_eq!(got.peace, -50);
    assert_eq!(got.exchange, -70);
    assert_eq!(got.cold_shoulder, -40);
    assert_eq!(got.pact, 0, "a threat is never a treaty");
}

fn break_values() -> BTreeMap<String, i64> {
    [
        ("dip.pact.minDp", 11),
        ("dip.pact.gain", 20),
        ("dip.alliance.minDp", 51),
        ("dip.alliance.gain", 20),
        ("dip.threat.temp", -50),
        ("dip.threat.core", -30),
        ("dip.break.relationDie", 20),
        ("dip.break.modifier", -200),
        ("dip.break.others", -5),
        ("dip.break.oathPact", -10),
        ("dip.break.oathAlliance", -20),
        ("dip.break.oathFactor.lawful", 2),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

/// The diplomacy phase with the proximity rules (DIP-15; standard `standard rule` numbers) and
/// the treaty-breaking rules installed; an AI city at (0,0).
fn near_game() -> GameState {
    let mut values = values();
    for (k, v) in [
        ("dip.near.radius", 2),
        ("dip.near.chancePct", 5),
        ("dip.near.die", 5),
        ("dip.near.breakTurns", 3),
        ("dip.near.breakLoss", 5),
    ] {
        values.insert(k.to_string(), v);
    }
    let mut s = GameState::new(7, 4, 4);
    install_diplomacy_phase(
        &mut s,
        DiplomacyConstants::from_values(&values).expect("the constants are whole"),
    );
    s.ruleset_mut().diplomacy =
        Some(mysteries_rules_core::treaty_rules_from_values(&break_values()).unwrap());
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            mysteries_core::state::OWNER.into(),
            mysteries_std::value::Value::Int(i64::from(AI.0)),
        );
        tx.create_city(mysteries_core::state::City { x: 0, y: 0, c });
        Ok(())
    })
    .unwrap();
    in_contact(&mut s);
    s
}

fn human_unit_at(s: &mut GameState, x: u16, y: u16) {
    transact(s, |tx| {
        tx.create_unit(mysteries_core::state::Unit {
            x,
            y,
            c: Default::default(),
            owner: Some(HUMAN),
            moves_left: 0,
        });
        Ok(())
    })
    .unwrap();
}

/// AT-DIP-07 (T-096a): under a pact, a human unit ending its turn one square from the AI's city
/// costs DP on the first turn and breaks the pact after the third.
#[test]
fn at_dip_07_unit_next_to_ai_city_costs_dp_on_turn_1_and_breaks_the_pact_after_turn_3() {
    let mut s = near_game();
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_PACT,
            ..rel(40, 40)
        },
    );
    human_unit_at(&mut s, 1, 1);
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert!(
        (35..=39).contains(&r.dp),
        "turn 1 costs 1d5 DP, got {}",
        r.dp
    );
    assert_eq!(
        r.pact,
        mysteries_core::diplomacy::TREATY_PACT,
        "still a pact"
    );
    run_diplomacy(&mut s);
    assert_eq!(relation(&s).pact, mysteries_core::diplomacy::TREATY_PACT);
    let before = relation(&s).dp;
    run_diplomacy(&mut s);
    let r = relation(&s);
    assert_eq!(
        r.pact,
        mysteries_core::diplomacy::TREATY_NONE,
        "broken after turn 3"
    );
    assert!(r.dp < before, "the break costs DP");
    assert_eq!((r.treaty, r.exchange, r.peace), (-200, -200, -200));
    assert_eq!(
        mysteries_core::diplomacy::broken_treaty(&s, AI, HUMAN),
        Some(mysteries_core::diplomacy::TREATY_PACT)
    );
}

#[test]
fn a_unit_that_leaves_resets_the_warning_and_a_far_unit_costs_nothing() {
    let mut s = near_game();
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_PACT,
            ..rel(40, 40)
        },
    );
    human_unit_at(&mut s, 0, 3);
    for _ in 0..5 {
        run_diplomacy(&mut s);
    }
    let r = relation(&s);
    assert_eq!((r.dp, r.pact), (40, mysteries_core::diplomacy::TREATY_PACT));
    assert!(s.meta().accumulators.is_empty(), "no warning counter");
}

#[test]
fn with_no_treaty_a_nearby_unit_sometimes_costs_dp() {
    let mut s = near_game();
    set_ai_relation(&mut s, rel(0, 0));
    human_unit_at(&mut s, 1, 0);
    let mut losses = 0;
    for _ in 0..200 {
        run_diplomacy(&mut s);
        if relation(&s).dp < 0 {
            losses += 1;
            set_ai_relation(&mut s, rel(0, 0));
        }
    }
    assert!((1..40).contains(&losses), "about 5% of turns, got {losses}");
}

/// The diplomacy phase with the war check (DIP-16) installed: an AI with one 10-cost unit, a human
/// with none, the AI's DP toward the human -100, at `turn`.
fn war_game(turn: u32) -> GameState {
    let mut values = values();
    for (k, v) in [
        ("dip.war.startTurn", 100),
        ("dip.war.checkDie", 20),
        ("dip.war.threshold", -150),
        ("dip.war.superiorityCap", 100),
        ("dip.war.superiorityOffset", 50),
        ("dip.war.personality.peaceful", 50),
    ] {
        values.insert(k.to_string(), v);
    }
    let mut s = GameState::new(7, 4, 4);
    install_diplomacy_phase(
        &mut s,
        DiplomacyConstants::from_values(&values).expect("the constants are whole"),
    );
    s.ruleset_mut().unit_type_key = "test:unit/type".into();
    s.ruleset_mut().builds.insert(
        "test:unit/spear".into(),
        mysteries_core::ruleset::Build {
            cost: 10,
            unit: true,
            ..Default::default()
        },
    );
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            "test:unit/type".into(),
            mysteries_std::value::Value::Text("test:unit/spear".into()),
        );
        tx.create_unit(mysteries_core::state::Unit {
            x: 3,
            y: 3,
            c,
            owner: Some(AI),
            moves_left: 0,
        });
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok(())
    })
    .unwrap();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(-100, -100));
    s
}

fn diplomacy_events(s: &mut GameState) -> Vec<mysteries_core::EventKind> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: DIPLOMACY.into(),
            rule: DIPLOMACY.into(),
        },
    };
    let out = s.apply_envelope(&env).unwrap();
    out.events
        .into_iter()
        .map(|e| e.kind)
        .filter(|k| matches!(k, mysteries_core::EventKind::WarDeclared { .. }))
        .collect()
}

/// AT-DIP-08 (T-096c2): an AI at DP -100 never declares war on the human on turn 99, however often
/// its check runs; from turn 100 it does.
#[test]
fn at_dip_08_no_ai_initiated_war_before_turn_100_possible_from_100() {
    let mut s = war_game(99);
    for _ in 0..300 {
        assert!(
            diplomacy_events(&mut s).is_empty(),
            "no war before turn 100"
        );
        set_ai_relation(&mut s, rel(-100, -100));
    }
    assert!(!mysteries_core::diplomacy::at_war(&s, AI, HUMAN));
    let mut s = war_game(100);
    let mut declared = None;
    for round in 0..300 {
        let events = diplomacy_events(&mut s);
        if events.iter().any(|e| {
            matches!(e, mysteries_core::EventKind::WarDeclared { by, on } if *by == AI.0 && *on == HUMAN.0)
        }) {
            declared = Some(round);
            break;
        }
        set_ai_relation(&mut s, rel(-100, -100));
    }
    assert!(declared.is_some(), "war is possible from turn 100");
    assert!(mysteries_core::diplomacy::at_war(&s, AI, HUMAN));
    assert_eq!(relation(&s).pact, mysteries_core::diplomacy::TREATY_WAR);
}

#[test]
fn a_score_above_the_threshold_declares_no_war() {
    let mut s = war_game(100);
    set_personality(&mut s, AI, Some("peaceful"));
    // -100 DP, -100 superiority, +50 peaceful: -150 is still war; DP -99 is not.
    for _ in 0..300 {
        set_ai_relation(&mut s, rel(-99, -99));
        assert!(diplomacy_events(&mut s).is_empty());
    }
}

#[test]
fn the_superiority_term_follows_core() {
    let war = DiplomacyConstants::from_values(&{
        let mut v = values();
        for (k, x) in [
            ("dip.war.startTurn", 100),
            ("dip.war.checkDie", 20),
            ("dip.war.threshold", -150),
            ("dip.war.superiorityCap", 100),
            ("dip.war.superiorityOffset", 50),
        ] {
            v.insert(k.to_string(), x);
        }
        v
    })
    .unwrap()
    .war
    .unwrap();
    use mysteries_rules_core::diplomacy::superiority;
    assert_eq!(superiority(0, 10, &war), -100, "no invader army");
    assert_eq!(
        superiority(10, 30, &war),
        -350,
        "defender three times stronger"
    );
    assert_eq!(superiority(30, 10, &war), 250);
    assert_eq!(superiority(10, 0, &war), 100, "no defender army");
    assert_eq!(superiority(0, 0, &war), 100);
}

// --- T-097a: hostility levels (AI-07, AT-AI-05; design) --------------------------------------

use mysteries_rules_core::hostility::{
    climb_percent, evaluate, HostilityCase, HostilityRules, HOSTILITY_ANNOYED, HOSTILITY_JIHAD,
    HOSTILITY_NONE, HOSTILITY_WARLIKE,
};

fn hostility_values() -> BTreeMap<String, i64> {
    [
        ("dip.hostility.startTurn", 100),
        ("dip.hostility.intervalBase", 15),
        ("dip.hostility.intervalDie", 10),
        ("dip.hostility.negBase", 50),
        ("dip.hostility.negDivisor", 2),
        ("dip.hostility.posDivisor", 4),
        ("dip.hostility.masteryBonus", 50),
        ("dip.hostility.personality.maniacal", 40),
        ("dip.hostility.personality.ruthless", 20),
        ("dip.hostility.personality.aggressive", 10),
        ("dip.hostility.personality.chaotic", 10),
        ("dip.hostility.personality.lawful", -40),
        ("dip.hostility.personality.peaceful", -20),
        ("dip.hostility.subtractOnHidden.lawful", 1),
        ("dip.hostility.jihad.maniacal", 40),
        ("dip.hostility.jihad.ruthless", 20),
        ("dip.hostility.jihad.chaotic", 10),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn hostility_rules() -> HostilityRules {
    HostilityRules::from_values(&hostility_values())
        .unwrap()
        .expect("the group is present")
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

/// Re-evaluates `n` times with a seeded die; returns the counts of None, Annoyed, Warlike, Jihad.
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
    let rules = hostility_rules();
    // DP -60: 60 / 2 + 50 = 80, then the personality's term: Maniacal +40, Peaceful -20.
    assert_eq!(climb_percent(&rules, &case("maniacal", -60)), 120);
    assert_eq!(climb_percent(&rules, &case("peaceful", -60)), 60);
    // DP 20: (100 - 20) / 4 = 20.
    assert_eq!(climb_percent(&rules, &case("ruthless", 20)), 40);
    // Lawful subtracts its term while the hidden relation is below 0, and adds the hidden relation.
    let mut lawful = case("lawful", 20);
    lawful.hidden = -10;
    assert_eq!(climb_percent(&rules, &lawful), 20 + 40 - 10);
    lawful.hidden = 10;
    assert_eq!(climb_percent(&rules, &lawful), 20 - 40 + 10);

    // 1,000 re-evaluations. A die from 1 to 100 below p is p - 1 in 100.
    let m = rates(&rules, &case("maniacal", -60), 1000);
    assert_eq!(m[usize::from(HOSTILITY_NONE)], 0, "120 never fails");
    assert_eq!(
        m[usize::from(HOSTILITY_WARLIKE)],
        1000,
        "all three tries pass"
    );
    let p = rates(&rules, &case("peaceful", -60), 1000);
    let climbed = 1000 - p[usize::from(HOSTILITY_NONE)];
    assert!(
        (540..=640).contains(&climbed),
        "59 percent climb, got {climbed}"
    );
    let warlike = p[usize::from(HOSTILITY_WARLIKE)];
    assert!(
        (150..=260).contains(&warlike),
        "0.59^3 is 20 percent, got {warlike}"
    );
    assert!(
        p[usize::from(HOSTILITY_ANNOYED)] > 0 && climbed < 1000 - m[0],
        "the peaceful AI climbs less than the maniacal one"
    );
}

#[test]
fn at_war_the_level_is_warlike_with_a_personality_chance_of_jihad() {
    let rules = hostility_rules();
    let mut war = case("maniacal", -60);
    war.at_war = true;
    let m = rates(&rules, &war, 1000);
    let jihad = m[usize::from(HOSTILITY_JIHAD)];
    assert!((340..=460).contains(&jihad), "40 percent, got {jihad}");
    assert_eq!(m[usize::from(HOSTILITY_WARLIKE)] + jihad, 1000);
    war.personality = Some("ruthless");
    let r = rates(&rules, &war, 1000);
    assert!((150..=250).contains(&r[usize::from(HOSTILITY_JIHAD)]));
    // Aggressive has no chance: always Warlike.
    war.personality = Some("aggressive");
    assert_eq!(
        rates(&rules, &war, 200)[usize::from(HOSTILITY_WARLIKE)],
        200
    );
}

#[test]
fn a_treaty_sets_none_unless_the_other_wizard_casts_the_spell_of_dominion() {
    let rules = hostility_rules();
    let mut c = case("maniacal", -60);
    c.treaty = true;
    assert_eq!(rates(&rules, &c, 100)[usize::from(HOSTILITY_NONE)], 100);
    c.mastery_caster = true;
    assert_eq!(climb_percent(&rules, &c), 170);
    assert_eq!(rates(&rules, &c, 100)[usize::from(HOSTILITY_WARLIKE)], 100);
}

fn hostility_game(turn: u32) -> GameState {
    let mut v = values();
    v.extend(hostility_values());
    let mut s = GameState::new(7, 4, 4);
    install_diplomacy_phase(&mut s, DiplomacyConstants::from_values(&v).unwrap());
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        MetaWriter::new(tx, ()).set_turn(turn);
        Ok(())
    })
    .unwrap();
    in_contact(&mut s);
    set_personality(&mut s, AI, Some("maniacal"));
    set_ai_relation(&mut s, rel(-60, -60));
    s
}

#[test]
fn the_phase_evaluates_from_the_start_turn_on_the_data_interval() {
    use mysteries_core::diplomacy::hostility;
    // Before the start turn nothing is read or written.
    let mut s = hostility_game(99);
    let before = s.canonical_bytes();
    run_diplomacy(&mut s);
    assert_eq!(hostility(&s, AI, HUMAN), HOSTILITY_NONE);
    assert!(!s
        .meta()
        .accumulators
        .keys()
        .any(|k| k.starts_with("dip.hostility")));
    let _ = before;

    // From turn 100 the first phase evaluates (maniacal at DP -60 is always Warlike) and sets the
    // countdown to 15 + 1d10; the evaluation does not repeat until it runs out.
    let mut s = hostility_game(100);
    run_diplomacy(&mut s);
    assert_eq!(hostility(&s, AI, HUMAN), HOSTILITY_WARLIKE);
    let wait = s.meta().accumulators[&format!("dip.hostilityCountdown.{}", AI.0)];
    assert!((16..=25).contains(&wait), "{wait}");
    // A treaty now would show only at the next evaluation: the level holds while counting down.
    set_ai_relation(&mut s, rel(80, 80));
    for _ in 0..(wait - 1) {
        run_diplomacy(&mut s);
        assert_eq!(hostility(&s, AI, HUMAN), HOSTILITY_WARLIKE);
    }
    // The countdown ran out: DP 80 gives (100 - 80) / 4 + 40 = 45 percent; the level is re-rolled.
    let mut changed = false;
    for _ in 0..40 {
        run_diplomacy(&mut s);
        changed |= hostility(&s, AI, HUMAN) != HOSTILITY_WARLIKE;
    }
    assert!(
        changed,
        "a re-evaluation at 45 percent changes it at least once"
    );
}

#[test]
fn a_game_without_the_hostility_group_keeps_no_levels() {
    let mut s = game();
    in_contact(&mut s);
    transact(&mut s, |tx| {
        MetaWriter::new(tx, ()).set_turn(200);
        Ok(())
    })
    .unwrap();
    run_diplomacy(&mut s);
    assert!(s.meta().accumulators.is_empty());
}

fn peace_values() -> BTreeMap<String, i64> {
    [
        ("dip.pact.minDp", 11),
        ("dip.pact.gain", 20),
        ("dip.alliance.minDp", 51),
        ("dip.alliance.gain", 20),
        ("dip.threat.temp", -50),
        ("dip.threat.core", -30),
        ("dip.peace.gain", 40),
        ("dip.peace.durationBase", 7),
        ("dip.peace.durationDie", 6),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect()
}

fn spawn_unit_with_cost(s: &mut GameState, owner: WizardId, unit_type: &str, cost: i64) {
    let key = "test:unit/type";
    s.ruleset_mut().unit_type_key = key.into();
    s.ruleset_mut().builds.insert(
        unit_type.into(),
        mysteries_core::ruleset::Build {
            cost,
            unit: true,
            ..Default::default()
        },
    );
    transact(s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            key.into(),
            mysteries_std::value::Value::Text(unit_type.into()),
        );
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
}

fn propose_peace(s: &mut GameState) -> Result<mysteries_core::Outcome, mysteries_core::Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploPropose {
            to: AI.0,
            offer: mysteries_core::DiploOffer::Peace,
        },
    };
    s.apply_envelope(&env)
}

fn peace_accepted(out: &mysteries_core::Outcome) -> bool {
    out.events.iter().any(|e| {
        matches!(
            e.kind,
            mysteries_core::EventKind::DiplomacyProposal {
                offer: mysteries_core::DiploOffer::Peace,
                accepted: true,
                ..
            }
        )
    })
}

/// AT-DIP-05 (T-096, DIP-14): at war, Peace Treaty is accepted only while the AI is losing,
/// adds +40 DP, ends the war, and lasts 8–13 turns (7 + 1d6), counting down each turn.
#[test]
fn at_dip_05_peace_accepted_only_while_losing_and_lasts_8_to_13_turns() {
    let rules = mysteries_rules_core::treaty_rules_from_values(&peace_values())
        .expect("peace treaty rules parse");

    // 1. AI winning (stronger army): peace is refused, war continues, DP unchanged.
    let mut s = game();
    s.ruleset_mut().diplomacy = Some(rules.clone());
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_WAR,
            ..rel(-30, -30)
        },
    );
    spawn_unit_with_cost(&mut s, HUMAN, "test:unit/weak", 20);
    spawn_unit_with_cost(&mut s, AI, "test:unit/strong", 100);
    let out = propose_peace(&mut s).expect("command succeeds with refusal");
    assert!(!peace_accepted(&out), "winning AI refuses peace");
    assert!(
        mysteries_core::diplomacy::at_war(&s, HUMAN, AI),
        "war continues"
    );
    assert_eq!(relation(&s).dp, -30);
    assert_eq!(mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI), 0);

    // 2. Tied strength: still not losing, refused.
    spawn_unit_with_cost(&mut s, HUMAN, "test:unit/mid", 80);
    let out = propose_peace(&mut s).expect("command succeeds with refusal");
    assert!(!peace_accepted(&out), "tied AI refuses peace");
    assert!(mysteries_core::diplomacy::at_war(&s, HUMAN, AI));

    // 3. AI losing (human army stronger): peace accepted, +40 DP, war ends, lasts 8..=13 turns.
    spawn_unit_with_cost(&mut s, HUMAN, "test:unit/extra", 50);
    let out = propose_peace(&mut s).expect("peace accepted");
    assert!(peace_accepted(&out), "losing AI accepts peace");
    assert!(
        !mysteries_core::diplomacy::at_war(&s, HUMAN, AI),
        "war ends"
    );
    assert_eq!(relation(&s).dp, 10, "-30 + 40 = 10");
    let turns = mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI);
    assert!(
        (8..=13).contains(&turns),
        "truce duration {turns} must be 8..=13"
    );

    // Truce counts down by 1 each diplomacy phase and clears at 0.
    for left in (1..turns).rev() {
        run_diplomacy(&mut s);
        assert_eq!(mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI), left);
    }
    run_diplomacy(&mut s);
    assert_eq!(mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI), 0);
    assert!(
        !s.meta()
            .accumulators
            .contains_key(&mysteries_core::diplomacy::peace_key(HUMAN, AI)),
        "expired truce key is removed"
    );

    // Across many seeds, duration spans the full 8..=13 range.
    let mut seen = BTreeSet::new();
    for seed in 1..=60u64 {
        let mut s = GameState::new(seed, 4, 4);
        install_diplomacy_phase(&mut s, constants());
        s.ruleset_mut().diplomacy = Some(rules.clone());
        transact(&mut s, |tx| {
            tx.create_wizard(wizard(0, RuleProfile::Human));
            tx.create_wizard(wizard(1, RuleProfile::Ai));
            Ok(())
        })
        .unwrap();
        in_contact(&mut s);
        set_ai_relation(
            &mut s,
            Relation {
                pact: mysteries_core::diplomacy::TREATY_WAR,
                ..rel(-20, -20)
            },
        );
        spawn_unit_with_cost(&mut s, HUMAN, "test:unit/strong", 100);
        let out = propose_peace(&mut s).unwrap();
        assert!(peace_accepted(&out));
        let d = mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI);
        assert!((8..=13).contains(&d), "seed {seed}: {d}");
        seen.insert(d);
    }
    assert!(seen.contains(&8) && seen.contains(&13), "saw {seen:?}");
}

#[test]
fn peace_proposal_without_war_is_refused() {
    let rules = mysteries_rules_core::treaty_rules_from_values(&peace_values()).unwrap();
    let mut s = game();
    s.ruleset_mut().diplomacy = Some(rules);
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(0, 0));
    assert_eq!(
        propose_peace(&mut s).unwrap_err(),
        mysteries_core::Reject::NoWar(AI.0)
    );
}

/// DIP-14, option pair for `core.peace-core`: the +40 is an 8-bit add that wraps a relation of 88
/// Peace treaty raises relation without wrapping and ticks truce down by 1 per turn.
#[test]
fn peace_treaty_adds_relation_and_ticks_truce_by_one() {
    let rules = mysteries_rules_core::treaty_rules_from_values(&peace_values())
        .expect("peace treaty rules parse");
    let mut s = game();
    s.ruleset_mut().diplomacy = Some(rules);
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_WAR,
            ..rel(90, 90)
        },
    );
    spawn_unit_with_cost(&mut s, HUMAN, "test:unit/strong", 100);
    let out = propose_peace(&mut s).expect("peace accepted");
    assert!(peace_accepted(&out));
    assert_eq!(relation(&s).dp, 130);
    let turns = mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI);
    run_diplomacy(&mut s);
    let left = mysteries_core::diplomacy::peace_turns(&s, HUMAN, AI);
    assert_eq!(left, turns - 1);
}

/// T-822 part 1: the new offers exist in the type, keep old variant indices, and are refused
/// without a state change until T-822b gives them a handler.
#[test]
fn t_822_new_offers_are_appended_and_refused_without_a_write() {
    use mysteries_core::DiploOffer;
    let idx = |o: DiploOffer| postcard::to_allocvec(&o).unwrap()[0];
    assert_eq!(idx(DiploOffer::War), 4, "old variants keep their index");
    assert_eq!(idx(DiploOffer::Tribute), 5);
    assert_eq!(idx(DiploOffer::BreakAlliance), 8);
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(40, 0));
    for offer in [
        DiploOffer::Tribute,
        DiploOffer::ExchangeSpells,
        DiploOffer::AskJoinWar,
        DiploOffer::BreakAlliance,
    ] {
        let before = s.hash();
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::DiploPropose { to: AI.0, offer },
        };
        assert!(s.apply_envelope(&env).is_err(), "{offer:?} is refused");
        assert_eq!(s.hash(), before);
    }
}

fn offer_values() -> BTreeMap<String, i64> {
    let mut v = peace_values();
    for (k, val) in [
        ("dip.favourableExchange", 5),
        ("dip.exchange.temp", -10),
        ("dip.exchange.failedTemp", -20),
        ("dip.break.relationDie", 20),
        ("dip.break.modifier", -200),
        ("dip.break.others", -5),
        ("dip.break.oathPact", -10),
        ("dip.break.oathAlliance", -20),
        ("dip.break.oathFactor.lawful", 2),
        ("dip.offer.tributeGoldPerDp", 25),
        ("dip.offer.threatPayoutPct", 25),
        ("dip.offer.exchangeMinDp", 20),
        ("dip.offer.exchangeRollBase", 50),
        ("dip.offer.joinWarMinDp", 51),
        ("dip.offer.joinWarGain", 10),
    ] {
        v.insert(k.to_string(), val);
    }
    v
}

fn offer_game_seed(seed: u64) -> GameState {
    use mysteries_rules_core::spells::{Rarity, SpellCatalogue, SpellContent, SpellSpec};
    let mut s = GameState::new(seed, 4, 4);
    install_diplomacy_phase(&mut s, constants());
    transact(&mut s, |tx| {
        tx.create_wizard(wizard(0, RuleProfile::Human));
        tx.create_wizard(wizard(1, RuleProfile::Ai));
        Ok(())
    })
    .unwrap();
    s.ruleset_mut().diplomacy =
        Some(mysteries_rules_core::treaty_rules_from_values(&offer_values()).unwrap());
    let spell = |id: &str, realm: &str, cost: Option<i64>| SpellSpec {
        id: id.into(),
        realm: realm.into(),
        rarity: Rarity::Common,
        research_cost: cost,
        overland_cost: None,
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
        category: String::new(),
    };
    let spells = std::sync::Arc::new(
        SpellCatalogue::new(SpellContent {
            spells: vec![
                spell("sorc/a", "core:realm/sorcery", Some(30)),
                spell("sorc/b", "core:realm/sorcery", Some(35)),
                spell("life/a", "core:realm/life", Some(20)),
                spell("death/a", "core:realm/death", Some(20)),
                spell("unres/a", "core:realm/sorcery", None),
            ],
            rows: Vec::new(),
        })
        .unwrap(),
    );
    let exclusive = BTreeMap::from([
        (
            "core:realm/life".to_string(),
            vec!["core:realm/death".to_string()],
        ),
        (
            "core:realm/death".to_string(),
            vec!["core:realm/life".to_string()],
        ),
    ]);
    mysteries_rules_core::diplomacy::install_diplomacy_hooks(&mut s, spells, exclusive);
    s
}

fn offer_game() -> GameState {
    offer_game_seed(7)
}

fn propose_terms(
    s: &mut GameState,
    to: WizardId,
    offer: mysteries_core::DiploOffer,
    terms: mysteries_core::DiploTerms,
) -> Result<mysteries_core::Outcome, mysteries_core::Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploProposeTerms {
            to: to.0,
            offer,
            terms,
        },
    };
    s.apply_envelope(&env)
}

#[test]
fn t_822b_tribute_transfers_gold_raises_dp_and_refuses_cleanly() {
    use mysteries_core::{DiploOffer, DiploTerms, Reject};
    let mut s = offer_game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(10, 0));
    transact(&mut s, |tx| {
        WizardWriter::new(tx, HUMAN).set_gold(150);
        WizardWriter::new(tx, AI).set_gold(40);
        Ok::<(), Reject>(())
    })
    .unwrap();

    let out = propose_terms(
        &mut s,
        AI,
        DiploOffer::Tribute,
        DiploTerms {
            gold: 100,
            ..Default::default()
        },
    )
    .expect("tribute succeeds");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Tribute,
            accepted: true,
            ..
        }
    )));
    assert_eq!(s.wizards.get(&HUMAN).unwrap().gold, 50);
    assert_eq!(s.wizards.get(&AI).unwrap().gold, 140);
    assert_eq!(relation(&s).dp, 14);

    // Insufficient gold and non-positive tribute refuse with no state change.
    let before = s.hash();
    assert!(matches!(
        propose_terms(
            &mut s,
            AI,
            DiploOffer::Tribute,
            DiploTerms {
                gold: 100,
                ..Default::default()
            }
        ),
        Err(Reject::InsufficientGold { .. })
    ));
    assert_eq!(s.hash(), before);
    assert!(propose_terms(&mut s, AI, DiploOffer::Tribute, DiploTerms::default()).is_err());
    assert_eq!(s.hash(), before);

    // Another human wizard refuses cleanly with NotAi.
    transact(&mut s, |tx| {
        let third = tx.create_wizard(wizard(2, RuleProfile::Human));
        MetaWriter::new(tx, ()).set_contacts(BTreeSet::from([(HUMAN, AI), (HUMAN, third)]));
        Ok::<(), Reject>(())
    })
    .unwrap();
    let before = s.hash();
    assert!(matches!(
        propose_terms(
            &mut s,
            WizardId(3),
            DiploOffer::Tribute,
            DiploTerms {
                gold: 10,
                ..Default::default()
            }
        ),
        Err(Reject::NotAi(3))
    ));
    assert_eq!(s.hash(), before);
}

#[test]
fn t_822b_exchange_spells_checks_exclusivity_and_acceptance_roll() {
    use mysteries_core::{DiploOffer, DiploTerms, Reject};

    let setup = |seed: u64| -> GameState {
        let mut s = offer_game_seed(seed);
        in_contact(&mut s);
        set_ai_relation(&mut s, rel(20, 0));
        transact(&mut s, |tx| {
            WizardWriter::new(tx, HUMAN).set_known(BTreeSet::from([
                "sorc/a".into(),
                "death/a".into(),
                "unres/a".into(),
            ]));
            WizardWriter::new(tx, AI).set_known(BTreeSet::from(["sorc/b".into()]));
            WizardWriter::new(tx, AI)
                .set_realm_books(BTreeMap::from([("core:realm/life".into(), 2)]));
            Ok::<(), Reject>(())
        })
        .unwrap();
        s
    };

    // Realm exclusivity and unresearchable spell refuse without state mutation.
    let mut s = setup(7);
    let before = s.hash();
    assert!(propose_terms(
        &mut s,
        AI,
        DiploOffer::ExchangeSpells,
        DiploTerms {
            give: Some("death/a".into()),
            take: Some("sorc/b".into()),
            ..Default::default()
        }
    )
    .is_err());
    assert_eq!(s.hash(), before);
    assert!(propose_terms(
        &mut s,
        AI,
        DiploOffer::ExchangeSpells,
        DiploTerms {
            give: Some("unres/a".into()),
            take: Some("sorc/b".into()),
            ..Default::default()
        }
    )
    .is_err());
    assert_eq!(s.hash(), before);

    // Find a seed where the 50% acceptance roll fails (roll > 50) so diverges live.
    let failing_seed = (1..200u64)
        .find(|&seed| {
            let mut probe = setup(seed);
            let out = propose_terms(
                &mut probe,
                AI,
                DiploOffer::ExchangeSpells,
                DiploTerms {
                    give: Some("sorc/a".into()),
                    take: Some("sorc/b".into()),
                    ..Default::default()
                },
            )
            .unwrap();
            out.events.iter().any(|e| {
                matches!(
                    e.kind,
                    mysteries_core::EventKind::DiplomacyProposal {
                        offer: DiploOffer::ExchangeSpells,
                        accepted: false,
                        ..
                    }
                )
            })
        })
        .expect("a failing roll seed exists");

    let mut off = setup(failing_seed);
    let out_off = propose_terms(
        &mut off,
        AI,
        DiploOffer::ExchangeSpells,
        DiploTerms {
            give: Some("sorc/a".into()),
            take: Some("sorc/b".into()),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(out_off.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::ExchangeSpells,
            accepted: false,
            ..
        }
    )));
    assert!(!off.wizards.get(&HUMAN).unwrap().known.contains("sorc/b"));
    assert_eq!(relation(&off).exchange, -20);
}

#[test]
fn t_822b_threat_payout_and_war_peace() {
    use mysteries_core::{DiploOffer, Reject};

    let mut s = offer_game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(30, 0));
    transact(&mut s, |tx| {
        WizardWriter::new(tx, HUMAN).set_gold(10);
        WizardWriter::new(tx, AI).set_gold(200);
        Ok::<(), Reject>(())
    })
    .unwrap();

    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploPropose {
            to: AI.0,
            offer: DiploOffer::Threat,
        },
    };
    let out = s.apply_envelope(&env).expect("threat succeeds");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Threat,
            accepted: true,
            ..
        }
    )));
    // 25% of 200 = 50 gold paid by AI to human.
    assert_eq!(s.wizards.get(&HUMAN).unwrap().gold, 60);
    assert_eq!(s.wizards.get(&AI).unwrap().gold, 150);
    assert_eq!(relation(&s).dp, 0);
    assert_eq!(relation(&s).cold_shoulder, -50);

    // At war, a threat does not automatically end the war.
    let mut s = offer_game();
    in_contact(&mut s);
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_WAR,
            ..rel(0, 0)
        },
    );
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::DiploPropose {
            to: AI.0,
            offer: DiploOffer::Threat,
        },
    };
    let out = s.apply_envelope(&env).expect("threat at war succeeds");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Threat,
            accepted: false,
            ..
        }
    )));
    assert!(mysteries_core::diplomacy::at_war(&s, HUMAN, AI));
}

#[test]
fn t_822b_ask_join_war_and_break_alliance() {
    use mysteries_core::{DiploOffer, DiploTerms, Reject};
    let mut s = offer_game();
    let (third, _) = transact(&mut s, |tx| {
        let third = tx.create_wizard(wizard(2, RuleProfile::Ai));
        MetaWriter::new(tx, ()).set_contacts(BTreeSet::from([(HUMAN, AI)]));
        Ok::<_, Reject>(third)
    })
    .unwrap();

    // Below join_war_min_dp (51): AI refuses without declaring war.
    set_ai_relation(&mut s, rel(30, 0));
    let out = propose_terms(
        &mut s,
        AI,
        DiploOffer::AskJoinWar,
        DiploTerms {
            third: Some(third.0),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::AskJoinWar,
            accepted: false,
            ..
        }
    )));
    assert!(!mysteries_core::diplomacy::at_war(&s, AI, third));

    // At or above join_war_min_dp (51): AI joins the war and gains +10 DP.
    set_ai_relation(
        &mut s,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_ALLIANCE,
            ..rel(55, 0)
        },
    );
    let out = propose_terms(
        &mut s,
        AI,
        DiploOffer::AskJoinWar,
        DiploTerms {
            third: Some(third.0),
            ..Default::default()
        },
    )
    .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::AskJoinWar,
            accepted: true,
            ..
        }
    )));
    assert!(mysteries_core::diplomacy::at_war(&s, AI, third));
    assert_eq!(relation(&s).dp, 65);

    // BreakAlliance ends the active alliance, then refuses if called again without a treaty.
    let out = propose_terms(&mut s, AI, DiploOffer::BreakAlliance, DiploTerms::default()).unwrap();
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::BreakAlliance,
            accepted: true,
            ..
        }
    )));
    assert_eq!(
        mysteries_core::diplomacy::status(&s, HUMAN, AI),
        mysteries_core::diplomacy::TREATY_NONE
    );
    let before = s.hash();
    assert!(propose_terms(&mut s, AI, DiploOffer::BreakAlliance, DiploTerms::default()).is_err());
    assert_eq!(s.hash(), before);
}

fn ai_treaty_values(check_die: i64) -> BTreeMap<String, i64> {
    let mut v = values();
    v.extend(offer_values());
    for (k, val) in [
        ("dip.ai.checkDie", check_die),
        ("dip.ai.tributeMinGold", 200),
        ("dip.ai.tributePct", 10),
        ("dip.ai.breakDp", -40),
        ("dip.near.radius", 2),
        ("dip.near.chancePct", 0),
        ("dip.near.die", 5),
        ("dip.near.breakTurns", 3),
        ("dip.near.breakLoss", 5),
        ("dip.war.startTurn", 100),
        ("dip.war.checkDie", 20),
        ("dip.war.threshold", -150),
        ("dip.war.superiorityCap", 100),
        ("dip.war.superiorityOffset", 50),
    ] {
        v.insert(k.to_string(), val);
    }
    v
}

fn set_rel(s: &mut GameState, from: WizardId, to: WizardId, r: Relation) {
    transact(s, |tx| {
        let mut relations = tx
            .state()
            .wizards
            .get(&from)
            .map(|w| w.relations.clone())
            .unwrap_or_default();
        relations.insert(to, r);
        WizardWriter::new(tx, from).set_relations(relations);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
}

fn all_diplomacy_events(s: &mut GameState) -> Vec<mysteries_core::EventKind> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: DIPLOMACY.into(),
            rule: DIPLOMACY.into(),
        },
    };
    s.apply_envelope(&env)
        .unwrap()
        .events
        .into_iter()
        .map(|e| e.kind)
        .collect()
}

fn ai_wizards_game(seed: u64, count: u32, extra: &[(&str, i64)]) -> (GameState, Vec<WizardId>) {
    let mut v = ai_treaty_values(1);
    for (k, val) in extra {
        v.insert((*k).to_string(), *val);
    }
    let mut s = GameState::new(seed, 8, 8);
    install_diplomacy_phase(&mut s, DiplomacyConstants::from_values(&v).unwrap());
    s.ruleset_mut().diplomacy =
        Some(mysteries_rules_core::treaty_rules_from_values(&v).unwrap());
    let mut ids = Vec::new();
    let mut contacts = BTreeSet::new();
    transact(&mut s, |tx| {
        for seat in 0..count {
            ids.push(tx.create_wizard(wizard(seat, RuleProfile::Ai)));
        }
        for i in 0..ids.len() {
            for j in (i + 1)..ids.len() {
                contacts.insert((ids[i], ids[j]));
            }
        }
        MetaWriter::new(tx, ()).set_contacts(contacts);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    (s, ids)
}

#[test]
fn t_822c_ai_pairs_form_pact_and_alliance_using_shared_thresholds() {
    let (mut s, ids) = ai_wizards_game(7, 2, &[]);
    let (a, b) = (ids[0], ids[1]);
    // Both initialised below pact threshold (11): stays TREATY_NONE with no diplomacy proposals.
    set_rel(&mut s, a, b, rel(5, 5));
    set_rel(&mut s, b, a, rel(5, 5));
    let events = all_diplomacy_events(&mut s);
    assert!(
        events
            .iter()
            .all(|e| !matches!(e, mysteries_core::EventKind::DiplomacyProposal { .. })),
        "unexpected proposal events: {events:?}"
    );
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_NONE
    );

    // At pact threshold (11): forms Pact and writes it symmetrically on both AI rows.
    set_rel(&mut s, a, b, rel(12, 12));
    set_rel(&mut s, b, a, rel(12, 12));
    let events = all_diplomacy_events(&mut s);
    assert!(events.iter().any(|e| matches!(
        e,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: mysteries_core::DiploOffer::Pact,
            accepted: true,
            ..
        }
    )));
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_PACT
    );
    assert_eq!(
        s.wizards.get(&a).unwrap().relations[&b].pact,
        mysteries_core::diplomacy::TREATY_PACT
    );
    assert_eq!(
        s.wizards.get(&b).unwrap().relations[&a].pact,
        mysteries_core::diplomacy::TREATY_PACT
    );

    // At alliance threshold (51): upgrades Pact to Alliance symmetrically.
    let pact_rel = Relation {
        pact: mysteries_core::diplomacy::TREATY_PACT,
        ..rel(55, 55)
    };
    set_rel(&mut s, a, b, pact_rel.clone());
    set_rel(&mut s, b, a, pact_rel);
    let events = all_diplomacy_events(&mut s);
    assert!(events.iter().any(|e| matches!(
        e,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: mysteries_core::DiploOffer::Alliance,
            accepted: true,
            ..
        }
    )));
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_ALLIANCE
    );
    assert_eq!(
        s.wizards.get(&a).unwrap().relations[&b].pact,
        mysteries_core::diplomacy::TREATY_ALLIANCE
    );
    assert_eq!(
        s.wizards.get(&b).unwrap().relations[&a].pact,
        mysteries_core::diplomacy::TREATY_ALLIANCE
    );
}

#[test]
fn t_822c_ai_offers_tribute_when_wealthy_and_below_pact_threshold() {
    let (mut s, ids) = ai_wizards_game(7, 2, &[]);
    let (a, b) = (ids[0], ids[1]);
    set_rel(&mut s, a, b, rel(0, 0));
    set_rel(&mut s, b, a, rel(0, 0));
    transact(&mut s, |tx| {
        WizardWriter::new(tx, a).set_gold(500);
        WizardWriter::new(tx, b).set_gold(10);
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();

    let events = all_diplomacy_events(&mut s);
    assert!(events.iter().any(|e| matches!(
        e,
        mysteries_core::EventKind::DiplomacyProposal {
            from,
            to,
            offer: mysteries_core::DiploOffer::Tribute,
            accepted: true,
        } if *from == a.0 && *to == b.0
    )));
    // Wizard `a` gave 10% (50 gold) to `b` (+2 DP), then `b`'s step drifted 2 -> 1 toward base 0,
    // and `b` (now 60 gold < 200) did not pay tribute back.
    assert_eq!(s.wizards.get(&a).unwrap().gold, 450);
    assert_eq!(s.wizards.get(&b).unwrap().gold, 60);
    assert_eq!(s.wizards.get(&b).unwrap().relations[&a].dp, 1);
}

#[test]
fn t_822c_ai_asks_ally_to_join_war_against_third_wizard() {
    let (mut s, ids) = ai_wizards_game(7, 3, &[]);
    let (a, b, c) = (ids[0], ids[1], ids[2]);
    let ally = Relation {
        pact: mysteries_core::diplomacy::TREATY_ALLIANCE,
        ..rel(60, 60)
    };
    set_rel(&mut s, a, b, ally.clone());
    set_rel(&mut s, b, a, ally);
    set_rel(
        &mut s,
        a,
        c,
        Relation {
            pact: mysteries_core::diplomacy::TREATY_WAR,
            ..rel(-80, -80)
        },
    );
    set_rel(&mut s, c, a, rel(-80, -80));
    set_rel(&mut s, b, c, rel(0, 0));
    set_rel(&mut s, c, b, rel(0, 0));

    let events = all_diplomacy_events(&mut s);
    assert!(events.iter().any(|e| matches!(
        e,
        mysteries_core::EventKind::DiplomacyProposal {
            from,
            to,
            offer: mysteries_core::DiploOffer::AskJoinWar,
            accepted: true,
        } if *from == a.0 && *to == b.0
    )));
    assert!(mysteries_core::diplomacy::at_war(&s, b, c));
    assert!(events.iter().any(
        |e| matches!(e, mysteries_core::EventKind::WarDeclared { by, on } if *by == b.0 && *on == c.0)
    ));
}

#[test]
fn t_822c_ai_breaks_treaty_on_low_dp_and_enforces_near_cities() {
    // (a) Low DP <= break_dp (-40) formally breaks the Pact/Alliance.
    let (mut s, ids) = ai_wizards_game(7, 2, &[]);
    let (a, b) = (ids[0], ids[1]);
    let soured = Relation {
        pact: mysteries_core::diplomacy::TREATY_PACT,
        ..rel(-45, -45)
    };
    set_rel(&mut s, a, b, soured.clone());
    set_rel(&mut s, b, a, soured);
    let events = all_diplomacy_events(&mut s);
    assert!(events.iter().any(|e| matches!(
        e,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: mysteries_core::DiploOffer::BreakAlliance,
            accepted: true,
            ..
        }
    )));
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_NONE
    );
    assert_eq!(
        mysteries_core::diplomacy::broken_treaty(&s, a, b),
        Some(mysteries_core::diplomacy::TREATY_PACT)
    );

    // (b) AI military unit parked near another AI's city under a Pact warns and breaks on turn 3.
    let (mut s, ids) = ai_wizards_game(7, 2, &[("dip.ai.checkDie", 1_000_000)]);
    let (a, b) = (ids[0], ids[1]);
    let pact = Relation {
        pact: mysteries_core::diplomacy::TREATY_PACT,
        ..rel(30, 30)
    };
    set_rel(&mut s, a, b, pact.clone());
    set_rel(&mut s, b, a, pact);
    transact(&mut s, |tx| {
        let mut city_c = BTreeMap::new();
        city_c.insert(
            mysteries_core::state::OWNER.into(),
            mysteries_std::value::Value::Int(i64::from(a.0)),
        );
        tx.create_city(mysteries_core::state::City {
            x: 2,
            y: 2,
            c: city_c,
        });
        tx.create_unit(mysteries_core::state::Unit {
            x: 3,
            y: 2,
            c: BTreeMap::new(),
            owner: Some(b),
            moves_left: 2,
        });
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    run_diplomacy(&mut s);
    run_diplomacy(&mut s);
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_PACT
    );
    run_diplomacy(&mut s);
    assert_eq!(
        mysteries_core::diplomacy::status(&s, a, b),
        mysteries_core::diplomacy::TREATY_NONE
    );
}

#[test]
fn t_822c_ai_to_ai_war_and_peace_resolution() {
    // Turn 1: AI `a` declares war on AI `b` via war_check (no turn-100 floor between AIs).
    // `dip.ai.checkDie` is already 1: at DP -90 (`<= break_dp`) without a treaty, `ai_diplomacy`
    // sends neither pact nor tribute, then `war_check` declares war.
    let (mut s, ids) = ai_wizards_game(7, 2, &[("dip.war.checkDie", 1)]);
    let (a, b) = (ids[0], ids[1]);
    set_rel(&mut s, a, b, rel(-90, -90));
    set_rel(&mut s, b, a, rel(0, 0));
    spawn_unit_with_cost(&mut s, a, "spearmen", 40);

    let events = all_diplomacy_events(&mut s);
    assert!(mysteries_core::diplomacy::at_war(&s, a, b));
    assert!(events
        .iter()
        .any(|e| matches!(e, mysteries_core::EventKind::WarDeclared { .. })));

    // Turn 2: `a` and `b` are at war and `b` is losing (army 0 < 40); `a` proposes Peace and `b` accepts.
    let events = all_diplomacy_events(&mut s);
    assert!(
        events.iter().any(|e| matches!(
            e,
            mysteries_core::EventKind::DiplomacyProposal {
                offer: mysteries_core::DiploOffer::Peace,
                accepted: true,
                ..
            }
        )),
        "expected Peace accepted event, got: {events:?}"
    );
    assert!(!mysteries_core::diplomacy::at_war(&s, a, b));
    assert!(mysteries_core::diplomacy::peace_turns(&s, a, b) >= 8);
}

#[test]
fn t_822c_ai_to_ai_diplomacy_is_deterministic_and_ordered_by_wizard_id() {
    let run = || {
        let (mut s, ids) = ai_wizards_game(19, 3, &[]);
        for &x in &ids {
            for &y in &ids {
                if x != y {
                    set_rel(&mut s, x, y, rel(20, 20));
                }
            }
        }
        let events = all_diplomacy_events(&mut s);
        let senders: Vec<u32> = events
            .iter()
            .filter_map(|e| match e {
                mysteries_core::EventKind::DiplomacyProposal { from, .. } => Some(*from),
                _ => None,
            })
            .collect();
        assert!(!senders.is_empty());
        assert!(senders.windows(2).all(|w| w[0] <= w[1]));
        (s.hash(), events)
    };
    assert_eq!(run(), run());
}

#[test]
fn t_822c_missing_ai_treaty_constant_is_refused_by_name() {
    let mut v = values();
    v.extend(offer_values());
    v.insert("dip.ai.checkDie".into(), 4);
    assert_eq!(
        DiplomacyConstants::from_values(&v).unwrap_err(),
        mysteries_rules_core::diplomacy::MissingDiplomacyConstant("dip.ai.tributeMinGold")
    );

    let mut full = ai_treaty_values(0);
    assert!(DiplomacyConstants::from_values(&full).is_err());
    full.insert("dip.ai.checkDie".into(), 4);
    full.insert("dip.ai.tributePct".into(), 101);
    assert!(DiplomacyConstants::from_values(&full).is_err());
}

#[test]
fn t_822c_hundred_turn_ai_only_diplomacy_run_is_deterministic() {
    let run_100 = || {
        let mut v = ai_treaty_values(2);
        v.insert("dip.war.checkDie".into(), 5);
        v.insert("dip.war.startTurn".into(), 1);
        let mut s = GameState::new(42, 8, 8);
        install_diplomacy_phase(&mut s, DiplomacyConstants::from_values(&v).unwrap());
        s.ruleset_mut().diplomacy =
            Some(mysteries_rules_core::treaty_rules_from_values(&v).unwrap());
        let mut ids = Vec::new();
        transact(&mut s, |tx| {
            for (seat, (pers, gold)) in [
                (Some("peaceful"), 500),
                (Some("lawful"), 400),
                (Some("ruthless"), 300),
                (None, 250),
            ]
            .into_iter()
            .enumerate()
            {
                let mut w = wizard(seat as u32, RuleProfile::Ai);
                w.personality = pers.map(str::to_string);
                w.gold = gold;
                ids.push(tx.create_wizard(w));
            }
            let mut contacts = BTreeSet::new();
            for i in 0..ids.len() {
                for j in (i + 1)..ids.len() {
                    contacts.insert((ids[i], ids[j]));
                }
            }
            MetaWriter::new(tx, ()).set_contacts(contacts);
            Ok::<(), mysteries_core::Reject>(())
        })
        .unwrap();
        // Give the ruthless wizard a larger army so war checks and peace strength checks differ.
        spawn_unit_with_cost(&mut s, ids[2], "spearmen", 60);
        let mut seen_proposals = 0usize;
        for turn in 1..=100u32 {
            transact(&mut s, |tx| {
                MetaWriter::new(tx, ()).set_turn(turn);
                Ok::<(), mysteries_core::Reject>(())
            })
            .unwrap();
            seen_proposals += all_diplomacy_events(&mut s)
                .into_iter()
                .filter(|e| matches!(e, mysteries_core::EventKind::DiplomacyProposal { .. }))
                .count();
        }
        (s.hash(), seen_proposals)
    };
    let (h1, p1) = run_100();
    let (h2, p2) = run_100();
    assert_eq!(h1, h2);
    assert_eq!(p1, p2);
    assert!(p1 > 0, "expected AI-to-AI diplomacy events over 100 turns");
}

#[test]
fn t_856_tribute_supports_mana_and_spell() {
    use mysteries_core::{DiploOffer, DiploTerms, Reject};
    let mut s = offer_game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(10, 0));
    transact(&mut s, |tx| {
        WizardWriter::new(tx, HUMAN).set_mana(150);
        WizardWriter::new(tx, HUMAN).set_known(BTreeSet::from(["sorc/a".into(), "death/a".into()]));
        WizardWriter::new(tx, AI).set_mana(25);
        WizardWriter::new(tx, AI)
            .set_realm_books(BTreeMap::from([("core:realm/life".into(), 2)]));
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Mana tribute transfers mana and raises DP.
    let out = propose_terms(
        &mut s,
        AI,
        DiploOffer::Tribute,
        DiploTerms {
            mana: 100,
            ..Default::default()
        },
    )
    .expect("mana tribute succeeds");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Tribute,
            accepted: true,
            ..
        }
    )));
    assert_eq!(s.wizards.get(&HUMAN).unwrap().mana, 50);
    assert_eq!(s.wizards.get(&AI).unwrap().mana, 125);
    assert_eq!(relation(&s).dp, 14);

    // Insufficient mana refuses cleanly without mutating state.
    let before = s.hash();
    assert!(matches!(
        propose_terms(
            &mut s,
            AI,
            DiploOffer::Tribute,
            DiploTerms {
                mana: 100,
                ..Default::default()
            }
        ),
        Err(Reject::InsufficientMana { .. })
    ));
    assert_eq!(s.hash(), before);

    // Unknown spell refuses cleanly.
    assert!(matches!(
        propose_terms(
            &mut s,
            AI,
            DiploOffer::Tribute,
            DiploTerms {
                give: Some("sorc/missing".into()),
                ..Default::default()
            }
        ),
        Err(Reject::SpellNotKnown(_))
    ));
    assert_eq!(s.hash(), before);

    // Spell tribute teaches the AI the spell and raises DP.
    let out = propose_terms(
        &mut s,
        AI,
        DiploOffer::Tribute,
        DiploTerms {
            give: Some("sorc/a".into()),
            ..Default::default()
        },
    )
    .expect("spell tribute succeeds");
    assert!(out.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::DiplomacyProposal {
            offer: DiploOffer::Tribute,
            accepted: true,
            ..
        }
    )));
    assert!(s.wizards.get(&AI).unwrap().known.contains("sorc/a"));
    assert!(relation(&s).dp > 14);

    // Offering a spell the rival already knows refuses cleanly.
    let before = s.hash();
    assert!(propose_terms(
        &mut s,
        AI,
        DiploOffer::Tribute,
        DiploTerms {
            give: Some("sorc/a".into()),
            ..Default::default()
        }
    )
    .is_err());
    assert_eq!(s.hash(), before);
}

#[test]
fn ai_diplomacy_excludes_defeated_wizards() {
    let mut v = ai_treaty_values(1);
    v.insert("dip.ai.checkDie".into(), 1);
    v.insert("dip.ai.tributeMinGold".into(), 100);
    v.insert("dip.ai.tributePct".into(), 10);
    let mut s = GameState::new(7, 8, 8);
    install_diplomacy_phase(&mut s, DiplomacyConstants::from_values(&v).unwrap());
    s.ruleset_mut().diplomacy =
        Some(mysteries_rules_core::treaty_rules_from_values(&v).unwrap());

    let ((sender, defeated), _) = transact(&mut s, |tx| {
        let mut w0 = wizard(0, RuleProfile::Ai);
        w0.gold = 500;
        let id0 = tx.create_wizard(w0);

        let mut w1 = wizard(1, RuleProfile::Ai);
        w1.gold = 0;
        let id1 = tx.create_wizard(w1);

        let mut contacts = BTreeSet::new();
        contacts.insert((id0, id1));
        MetaWriter::new(tx, ()).set_contacts(contacts);
        MetaWriter::new(tx, ()).set_turn(1);
        Ok::<_, mysteries_core::Reject>((id0, id1))
    })
    .unwrap();

    // Initialise relations between sender and defeated, then mark `defeated` as defeated.
    let _ = all_diplomacy_events(&mut s);
    transact(&mut s, |tx| {
        mysteries_core::outcome::after_neutral_loss(tx, defeated)?;
        Ok::<(), mysteries_core::Reject>(())
    })
    .unwrap();
    assert!(mysteries_core::outcome::is_defeated(&s, defeated));

    let gold_before = s.wizards.get(&defeated).unwrap().gold;
    let events = all_diplomacy_events(&mut s);
    assert!(
        !events.iter().any(|e| matches!(
            e,
            mysteries_core::EventKind::DiplomacyProposal { from, to, .. }
                if (*from == sender.0 && *to == defeated.0)
                    || (*from == defeated.0 && *to == sender.0)
        )),
        "defeated wizard must not participate in AI diplomacy: {events:?}"
    );
    assert_eq!(s.wizards.get(&defeated).unwrap().gold, gold_before);
}

#[test]
fn aura_of_majesty_increases_ai_relation_each_turn_past_base() {
    let mut s = game();
    in_contact(&mut s);
    set_ai_relation(&mut s, rel(0, 0));
    s.ruleset_mut().enchant_rules.insert(
        "core:spell/aura-of-majesty".into(),
        [("global:relation".into(), 1)].into_iter().collect(),
    );
    let (ench_id, _) = transact(&mut s, |tx| {
        let id = tx.create_enchantment(mysteries_core::state::Enchantment {
            record: "core:spell/aura-of-majesty".into(),
            target: mysteries_core::state::TargetRef::World,
            caster: HUMAN,
            upkeep: 5,
            cost: 400,
        });
        Ok::<_, mysteries_core::Reject>(id)
    })
    .unwrap();

    for expected in 1..=4 {
        run_diplomacy(&mut s);
        assert_eq!(
            relation(&s).dp,
            expected,
            "aura of majesty must increase dp on turn {expected}"
        );
    }

    s.apply(&mysteries_core::Command::EnchCancel {
        enchantment: ench_id.0,
    })
    .unwrap();
    run_diplomacy(&mut s);
    assert_eq!(
        relation(&s).dp,
        3,
        "after cancellation, dp drifts back toward base"
    );
}
