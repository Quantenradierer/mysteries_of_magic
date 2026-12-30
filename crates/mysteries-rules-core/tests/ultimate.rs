//! T-087b: the ultimate spell (MAG-18, MAG-19, WIN-02; AT-MAG-16 and AT-MAG-17 as mechanic forms
//! on neutral test content). Research offer, relation penalty, notice, banishment and victory.
use mysteries_core::conquest::{is_banished, magic_victor};
use mysteries_core::magic::points_for_skill;
use mysteries_core::ruleset::ConquestRules;
use mysteries_core::state::{
    City, Components, GameState, Relation, SeatController, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, Visibility};
use mysteries_rules_core::overland::{
    self, spell_casting_phase, CastCosts, ULTIMATE_RELATION_PENALTY,
};
use mysteries_rules_core::research::{self, ULTIMATE_SPELL};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const FORTRESS: &str = "test:city/fortress";
const CASTER: u32 = 1;
const RIVAL: u32 = 2;

fn spell(id: &str, research: Option<i64>, cost: Option<i64>) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: "test:realm/alpha".into(),
        rarity: Rarity::Common,
        research_cost: research,
        overland_cost: cost,
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![spell(ULTIMATE_SPELL, Some(60_000), Some(40))],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

/// Two wizards (the caster and a rival, each with a seat), the casting phase and the conquest
/// rules naming the fortress. The caster knows the ultimate spell and has the given skill and mana.
fn game(skill: i64, mana: i64) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.ruleset_mut().conquest = Some(ConquestRules {
        fortress_key: FORTRESS.into(),
        ..Default::default()
    });
    for seat in [0, 1] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(CASTER));
        w.set_skill_points(skill);
        w.set_mana(mana);
        w.set_known([ULTIMATE_SPELL.to_string()].into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn add_city(s: &mut GameState, owner: u32, fortress: bool) -> CityId {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner)));
    if fortress {
        c.insert(FORTRESS.into(), Value::Int(1));
    }
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City { x: 1, y: 1, c }))
    })
    .unwrap();
    CityId(id)
}

fn turn(s: &mut GameState) -> Vec<(EventKind, Visibility)> {
    let cat = catalogue();
    transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain()))
        .unwrap()
        .0
}

/// Starts the ultimate spell with all but its last 10 mana already spent (one turn from done).
fn start_near_completion(s: &mut GameState) {
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: ULTIMATE_SPELL.into(),
        extra_mana: 0,
    })
    .unwrap();
    transact(s, |tx| {
        WizardWriter::new(tx, WizardId(CASTER)).set_cast_spent(30);
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn has_fortress(s: &GameState, city: CityId) -> bool {
    s.cities
        .get(&city)
        .is_some_and(|c| c.c.contains_key(FORTRESS))
}

fn rival_dp(s: &GameState) -> i64 {
    s.wizards
        .get(&WizardId(RIVAL))
        .and_then(|w| w.relations.get(&WizardId(CASTER)))
        .map_or(0, |r| r.dp)
}

#[test]
fn the_ultimate_spell_is_offered_once_the_other_choices_run_out() {
    let mut s = game(points_for_skill(20), 100);
    let cat = catalogue();
    // Not yet known: the caster has learned nothing and has no learnable spells.
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(CASTER)).set_known(Default::default());
        Ok::<(), Reject>(())
    })
    .unwrap();
    transact(&mut s, |tx| {
        research::refill_offers(tx, &cat, WizardId(CASTER))
    })
    .unwrap();
    // The caster has no learnable spells, so the pool is empty and the ultimate spell takes a slot.
    let offered = &s.wizards.get(&WizardId(CASTER)).unwrap().offered;
    assert!(offered.contains(ULTIMATE_SPELL), "offered: {offered:?}");
}

#[test]
fn starting_the_ultimate_spell_notifies_all_and_lowers_rival_relations() {
    // AT-MAG-16: mana too low to finish in one turn, so the cast is still running after it.
    let mut s = game(points_for_skill(20), 100);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(RIVAL));
        let mut rel = std::collections::BTreeMap::new();
        rel.insert(
            WizardId(CASTER),
            Relation {
                dp: 40,
                ..Relation::default()
            },
        );
        w.set_relations(rel);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let start = s
        .apply(&Command::SpellCast {
            wizard: CASTER,
            spell: ULTIMATE_SPELL.into(),
            extra_mana: 0,
        })
        .unwrap();
    assert!(start.events.iter().any(|e| matches!(
        e.kind,
        EventKind::UltimateCastStarted { wizard: CASTER, .. }
    ) && e.vis == Visibility::All));
    let events = turn(&mut s);
    assert_eq!(rival_dp(&s), 40 - ULTIMATE_RELATION_PENALTY);
    assert_eq!(ULTIMATE_RELATION_PENALTY, 25);
    // No war is declared, and the cast carries on.
    assert!(!events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::VictoryMagic { .. })));
    assert_eq!(magic_victor(&s), None);
}

#[test]
fn one_turn_from_completion_banishes_the_rivals_and_wins() {
    // AT-MAG-17: the cast finishes this turn.
    let mut s = game(points_for_skill(20), 100);
    let rival_city = add_city(&mut s, RIVAL, true);
    let caster_city = add_city(&mut s, CASTER, true);
    start_near_completion(&mut s);
    let events = turn(&mut s);
    assert!(events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::VictoryMagic { wizard: CASTER })));
    assert!(
        !has_fortress(&s, rival_city),
        "the rival's fortress is gone"
    );
    assert!(is_banished(&s, WizardId(RIVAL)));
    assert!(
        has_fortress(&s, caster_city),
        "the caster keeps its fortress"
    );
    assert!(!is_banished(&s, WizardId(CASTER)));
    assert_eq!(magic_victor(&s), Some(WizardId(CASTER)));
}

#[test]
fn the_magic_banishment_is_permanent() {
    let mut s = game(points_for_skill(20), 100);
    let rival_city = add_city(&mut s, RIVAL, true);
    start_near_completion(&mut s);
    turn(&mut s);
    // A later restore attempt for the rival changes nothing.
    let restored = transact(&mut s, |tx| {
        mysteries_core::conquest::restore_fortress(tx, WizardId(RIVAL))
    })
    .unwrap()
    .0;
    assert!(!restored);
    assert!(!has_fortress(&s, rival_city));
}

#[test]
fn the_start_notice_comes_from_the_start_command_not_the_first_turn() {
    let mut s = game(points_for_skill(20), 100);
    let start = s
        .apply(&Command::SpellCast {
            wizard: CASTER,
            spell: ULTIMATE_SPELL.into(),
            extra_mana: 0,
        })
        .unwrap();
    assert!(start
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::UltimateCastStarted { .. })));
    // The casting phase raises no second notice.
    let events = turn(&mut s);
    assert!(!events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::UltimateCastStarted { .. })));
}

#[test]
fn a_human_rival_without_a_relation_row_gets_one_and_loses_the_penalty() {
    let mut s = game(points_for_skill(20), 100);
    // The rival has no relation row toward the caster (a human).
    assert!(s
        .wizards
        .get(&WizardId(RIVAL))
        .is_some_and(|w| !w.relations.contains_key(&WizardId(CASTER))));
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: ULTIMATE_SPELL.into(),
        extra_mana: 0,
    })
    .unwrap();
    turn(&mut s);
    assert_eq!(rival_dp(&s), -ULTIMATE_RELATION_PENALTY);
}

#[test]
fn the_ultimate_cost_takes_off_the_cut_and_the_eleven_book_reduction() {
    use mysteries_rules_core::research::{research_cost_of, ULTIMATE_BOOK_REDUCTION};
    let mut w = game(0, 0).wizards.get(&WizardId(CASTER)).cloned().unwrap();
    // Full cost with no cut and no 11-book realm.
    assert_eq!(research_cost_of(&w, 0, ULTIMATE_SPELL, 60_000), 60_000);
    // The cut comes off the ultimate spell only.
    assert_eq!(research_cost_of(&w, 12_000, ULTIMATE_SPELL, 60_000), 48_000);
    assert_eq!(research_cost_of(&w, 12_000, "other:spell", 60_000), 60_000);
    // The cut floors at zero.
    assert_eq!(research_cost_of(&w, 100_000, ULTIMATE_SPELL, 60_000), 0);
    // Eleven books in one realm take 3,000 more off.
    w.realm_books.insert("test:realm/alpha".into(), 11);
    assert_eq!(
        research_cost_of(&w, 0, ULTIMATE_SPELL, 60_000),
        60_000 - ULTIMATE_BOOK_REDUCTION
    );
}

/// MAG-18: each casting turn an AI rival has a 10 percent roll to declare war on the caster.
#[test]
fn mastery_war_roll_declares_war() {
    use mysteries_core::state::RuleProfile;
    let mut s = game(points_for_skill(20), 100);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(RIVAL)).set_rule_profile(RuleProfile::Ai);
        Ok::<(), Reject>(())
    })
    .unwrap();
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: ULTIMATE_SPELL.into(),
        extra_mana: 0,
    })
    .unwrap();
    let mut declared = 0;
    for _ in 0..60 {
        transact(&mut s, |tx| {
            let mut w = WizardWriter::new(tx, WizardId(CASTER));
            w.set_cast_spent(0);
            w.set_mana(0);
            Ok::<(), Reject>(())
        })
        .unwrap();
        declared += turn(&mut s)
            .iter()
            .filter(|(e, _)| matches!(e, EventKind::WarDeclared { .. }))
            .count();
    }
    assert!(declared > 0, "a 10 percent roll over 60 turns");
}

#[test]
fn site_spell_reward_never_teaches_spell_of_dominion() {
    let mut arcane_mastery = spell(ULTIMATE_SPELL, Some(60_000), Some(5_000));
    arcane_mastery.realm = "core:realm/arcane".into();
    arcane_mastery.rarity = Rarity::VeryRare;
    let mut other_arcane = spell("core:spell/magic-spirit", Some(80), Some(30));
    other_arcane.realm = "core:realm/arcane".into();
    other_arcane.rarity = Rarity::Common;

    let spells = SpellCatalogue::new(SpellContent {
        spells: vec![other_arcane, arcane_mastery],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap();

    let mut s = game(0, 0);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(CASTER)).set_known(Default::default());
        Ok::<(), Reject>(())
    })
    .unwrap();
    // Repeatedly draw site spell rewards; once the only eligible non-ultimate Arcane spell is
    // learned, subsequent draws must return None rather than teaching Spell of Dominion.
    for _ in 0..10 {
        let learned = transact(&mut s, |tx| {
            research::site_spell_reward(tx, &spells, WizardId(CASTER), 4)
        })
        .unwrap();
        assert_ne!(learned.0.as_deref(), Some(ULTIMATE_SPELL));
    }
    let known = &s.wizards.get(&WizardId(CASTER)).unwrap().known;
    assert!(
        !known.contains(ULTIMATE_SPELL),
        "site rewards must never teach Spell of Dominion: {known:?}"
    );
}
