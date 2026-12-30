//! T-083: overland casting and the casting skill limit (MAG-08, MAG-09; AT-MAG-09 as a mechanic
//! form on neutral test content). The turn arithmetic is in `overland.rs`.

use mysteries_core::magic::points_for_skill;
use mysteries_core::options::OptionValue;

use mysteries_core::state::{GameState, SeatController, WizardWriter};
use mysteries_core::targeting::{TargetRule, SPELL_TARGET_KIND};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, Visibility};
use mysteries_rules_core::casting::{
    CastConstants, ReductionScope, WizardTraitReduction, WIZARD_TRAIT_SOURCE_BASE,
};
use mysteries_rules_core::city::content_source;
use mysteries_rules_core::overland::{
    self, spell_casting_phase, spellbook, CastCosts, SpellbookEntry,
};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::ids::{SeatId, WizardId};

const LIFE: &str = "core:realm/life";
const WIZARD: u32 = 1;

fn spell(id: &str, overland_cost: Option<i64>, targeted: bool) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity: Rarity::Common,
        research_cost: Some(20),
        overland_cost,
        target: targeted.then(|| TargetRule::parse("unit").unwrap()),
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![
            spell("life/long", Some(50), false),
            spell("life/short", Some(10), false),
            spell("life/aimed", Some(10), true),
            spell("life/combat-only", None, false),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

/// A game with one human wizard (ID 1), the casting phase installed, and the given casting skill
/// (as improvement points), mana and known spells.
fn game(skill: i64, mana: i64, known: &[&str]) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let known: Vec<String> = known.iter().map(|k| k.to_string()).collect();
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(WIZARD));
        w.set_skill_points(skill);
        w.set_mana(mana);
        w.set_known(known.into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

/// Skill 20: the improvement points that reach it.
fn skill20() -> i64 {
    points_for_skill(20)
}

fn cast(s: &mut GameState, spell: &str) -> Result<(), Reject> {
    s.apply(&Command::SpellCast {
        wizard: WIZARD,
        spell: spell.into(),
        extra_mana: 0,
    })
    .map(|_| ())
}

fn turn(s: &mut GameState) -> Vec<(EventKind, Visibility)> {
    let cat = catalogue();
    transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain()))
        .unwrap()
        .0
}

fn wizard(s: &GameState) -> &mysteries_core::state::Wizard {
    s.wizards.get(&WizardId(WIZARD)).unwrap()
}

#[test]
fn at_mag_09_skill_20_cost_50_takes_three_turns() {
    let mut s = game(skill20(), 100, &["life/long"]);
    cast(&mut s, "life/long").unwrap();

    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s).mana, 80);
    assert_eq!(wizard(&s).cast_spent, 20);

    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s).mana, 60);
    assert_eq!(wizard(&s).cast_spent, 40);

    let events = turn(&mut s);
    assert_eq!(
        events,
        vec![(
            EventKind::SpellCastDone {
                wizard: WIZARD,
                spell: "life/long".into(),
            },
            Visibility::All,
        )]
    );
    assert_eq!(wizard(&s).mana, 50);
    assert_eq!(wizard(&s).casting, None);
    assert_eq!(wizard(&s).cast_spent, 0);
}

#[test]
fn cancel_keeps_the_mana_spent_and_refunds_nothing() {
    let mut s = game(skill20(), 100, &["life/long"]);
    cast(&mut s, "life/long").unwrap();
    turn(&mut s);
    assert_eq!(wizard(&s).mana, 80);

    let out = s.apply(&Command::SpellCancel { wizard: WIZARD }).unwrap();
    assert_eq!(out.events.len(), 1);
    assert_eq!(
        out.events[0].kind,
        EventKind::SpellCastCancelled {
            wizard: WIZARD,
            spell: "life/long".into(),
            spent: 20,
        }
    );
    assert_eq!(wizard(&s).casting, None);

    // Nothing more is spent, and the 20 mana stays gone.
    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s).mana, 80);
}

#[test]
fn mana_in_reserve_caps_the_turn_spend() {
    let mut s = game(skill20(), 5, &["life/long"]);
    cast(&mut s, "life/long").unwrap();
    turn(&mut s);
    assert_eq!(wizard(&s).mana, 0);
    assert_eq!(wizard(&s).cast_spent, 5);
    // No mana left: the cast holds, spending nothing.
    turn(&mut s);
    assert_eq!(wizard(&s).cast_spent, 5);
    assert_eq!(wizard(&s).casting.as_deref(), Some("life/long"));
}

#[test]
fn an_untargeted_spell_resolves_on_the_turn_it_completes() {
    let mut s = game(skill20(), 100, &["life/short"]);
    cast(&mut s, "life/short").unwrap();
    let events = turn(&mut s);
    assert_eq!(events.len(), 1);
    assert_eq!(wizard(&s).casting, None);
    assert_eq!(wizard(&s).mana, 90);
}

#[test]
fn a_targeted_spell_opens_a_target_prompt_and_waits() {
    // T-083a: the completed cast asks its seat for a target once, and holds until it answers.
    let mut s = game(skill20(), 100, &["life/aimed"]);
    cast(&mut s, "life/aimed").unwrap();
    let events = turn(&mut s);
    assert_eq!(events.len(), 1);
    assert!(matches!(
        &events[0].0,
        EventKind::DecisionRequired { seat: 0, kind, .. } if kind == SPELL_TARGET_KIND
    ));
    assert_eq!(wizard(&s).casting.as_deref(), Some("life/aimed"));
    assert_eq!(wizard(&s).cast_spent, 10);
    assert_eq!(wizard(&s).mana, 90);
    // The next turn spends nothing and does not prompt again.
    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s).mana, 90);
}

#[test]
fn a_spell_without_an_overland_cost_is_dropped() {
    let mut s = game(skill20(), 100, &["life/combat-only"]);
    cast(&mut s, "life/combat-only").unwrap();
    let events = turn(&mut s);
    assert_eq!(
        events,
        vec![(
            EventKind::SpellCastCancelled {
                wizard: WIZARD,
                spell: "life/combat-only".into(),
                spent: 0,
            },
            Visibility::All,
        )]
    );
    assert_eq!(wizard(&s).casting, None);
}

#[test]
fn casting_refuses_an_unknown_spell_and_a_second_cast() {
    let mut s = game(skill20(), 100, &["life/long"]);
    assert_eq!(
        cast(&mut s, "life/short"),
        Err(Reject::NotKnown("life/short".into()))
    );
    cast(&mut s, "life/long").unwrap();
    assert_eq!(cast(&mut s, "life/long"), Err(Reject::AlreadyCasting));
}

#[test]
fn cancel_refuses_when_nothing_is_cast() {
    let mut s = game(skill20(), 100, &["life/long"]);
    assert_eq!(
        s.apply(&Command::SpellCancel { wizard: WIZARD }).err(),
        Some(Reject::NotCasting)
    );
}

#[test]
fn the_spellbook_lists_known_overland_spells_with_turns() {
    let s = game(
        skill20(),
        100,
        &["life/long", "life/combat-only", "life/short"],
    );
    let entries = spellbook(&catalogue(), &CastCosts::plain(), wizard(&s), false);
    assert_eq!(
        entries,
        vec![
            SpellbookEntry {
                spell: "life/long".into(),
                cost: 50,
                turns: Some(3),
            },
            SpellbookEntry {
                spell: "life/short".into(),
                cost: 10,
                turns: Some(1),
            },
        ]
    );
}

#[test]
fn a_zero_skill_wizard_never_finishes_a_spell() {
    let s = game(0, 100, &["life/long"]);
    let entries = spellbook(&catalogue(), &CastCosts::plain(), wizard(&s), false);
    assert_eq!(entries[0].turns, None);
}

// T-186: the overland cost includes the casting-cost reductions (MAG-11, MAG-12, design).

const DEATH: &str = "core:realm/death";
const WIZARD_TRAIT: &str = "core:wizardTrait/life-mastery";

/// A 20% wizard_trait in the life realm, as the content load would build it.
fn life_mastery() -> Vec<WizardTraitReduction> {
    vec![WizardTraitReduction {
        wizard_trait: WIZARD_TRAIT.into(),
        content: content_source(WIZARD_TRAIT_SOURCE_BASE),
        percent: 20,
        scope: ReductionScope::Realm(LIFE.into()),
    }]
}

/// Sets wizard_trait options and realm books on wizard 1 through the state's own writer.
fn set_wizard_traits(s: &mut GameState, wizard_traits: &[&str], life_books: i64) {
    let mut options = wizard(s).options.clone();
    for key in wizard_traits {
        options.insert((*key).into(), OptionValue::Bool(true));
    }
    let mut books = wizard(s).realm_books.clone();
    books.insert(LIFE.into(), life_books);
    transact(s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(WIZARD));
        w.set_options(options.clone());
        w.set_realm_books(books.clone());
        Ok::<(), Reject>(())
    })
    .unwrap();
}

#[test]
fn a_held_wizard_trait_cuts_the_overland_cost_the_phase_spends_against() {
    // Cost 50 less 20% is 40: skill 20 takes two turns, and the mana is 60 after them.
    let mut s = game(skill20(), 100, &["life/long"]);
    set_wizard_traits(&mut s, &[WIZARD_TRAIT], 0);
    let costs = CastCosts::new(None, life_mastery()).unwrap();
    let cat = catalogue();
    cast(&mut s, "life/long").unwrap();

    transact(&mut s, |tx| spell_casting_phase(tx, &cat, &costs)).unwrap();
    assert_eq!(wizard(&s).cast_spent, 20);
    let (events, _) = transact(&mut s, |tx| spell_casting_phase(tx, &cat, &costs)).unwrap();
    assert!(events
        .iter()
        .any(|(kind, _)| matches!(kind, EventKind::SpellCastDone { .. })));
    assert_eq!(wizard(&s).mana, 60);
}

#[test]
fn the_reduction_shows_in_the_explain_trace_under_the_wizard_trait() {
    let mut s = game(skill20(), 100, &["life/long"]);
    set_wizard_traits(&mut s, &[WIZARD_TRAIT], 0);
    let costs = CastCosts::new(None, life_mastery()).unwrap();
    assert_eq!(costs.cost(wizard(&s), LIFE, 50, false, false), 40);
    let trace = costs.explain(wizard(&s), LIFE, 50, false, false);
    assert!(trace.steps.iter().any(|step| step.label.0 == WIZARD_TRAIT));
}

#[test]
fn a_wizard_trait_does_not_reduce_other_realms_or_when_not_held() {
    let mut s = game(skill20(), 100, &["life/long"]);
    let costs = CastCosts::new(None, life_mastery()).unwrap();
    assert_eq!(
        costs.cost(wizard(&s), LIFE, 50, false, false),
        50,
        "not held"
    );
    set_wizard_traits(&mut s, &[WIZARD_TRAIT], 0);
    assert_eq!(
        costs.cost(wizard(&s), DEATH, 50, false, false),
        50,
        "other realm"
    );
}

#[test]
fn nine_life_books_give_twenty_percent_with_the_book_constants() {
    let mut s = game(skill20(), 100, &["life/long"]);
    set_wizard_traits(&mut s, &[], 9);
    let mut values = std::collections::BTreeMap::new();
    values.insert("castCostBookFrom".to_string(), 8);
    values.insert("castCostBookPercent".to_string(), 10);
    let constants = CastConstants::from_values(&values).unwrap();
    let costs = CastCosts::new(Some(constants), Vec::new()).unwrap();
    assert_eq!(costs.cost(wizard(&s), LIFE, 50, false, false), 40);
    assert_eq!(
        CastCosts::plain().cost(wizard(&s), LIFE, 50, false, false),
        50
    );
}

#[test]
fn spellbook_lists_the_reduced_cost() {
    let mut s = game(skill20(), 100, &["life/long"]);
    set_wizard_traits(&mut s, &[WIZARD_TRAIT], 0);
    let costs = CastCosts::new(None, life_mastery()).unwrap();
    let entries = spellbook(&catalogue(), &costs, wizard(&s), false);
    assert_eq!(entries[0].cost, 40);
    assert_eq!(entries[0].turns, Some(2));
}

const NATURE: &str = "core:realm/nature";
const SORCERY: &str = "core:realm/sorcery";

/// Puts an Evil Omens enchantment on the world (T-082a). Its caster is wizard 1.
fn with_evil_omens(s: &mut GameState) {
    transact(s, |tx| {
        Ok(tx.create_enchantment(mysteries_core::state::Enchantment {
            target: mysteries_core::state::TargetRef::World,
            caster: WizardId(WIZARD),
            record: mysteries_rules_core::casting::EVIL_OMENS_RECORD.into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
}

#[test]
fn evil_omens_raises_an_overland_life_or_nature_cast_by_half_for_the_caster() {
    let mut s = game(skill20(), 100, &["life/long"]);
    let costs = CastCosts::plain().with_evil_omens(150);
    assert!(!overland::evil_omens_active(&s));
    with_evil_omens(&mut s);
    assert!(overland::evil_omens_active(&s));
    assert_eq!(
        costs.cost(wizard(&s), LIFE, 50, true, false),
        75,
        "life, caster included"
    );
    assert_eq!(
        costs.cost(wizard(&s), NATURE, 50, true, false),
        75,
        "nature"
    );
    assert_eq!(
        costs.cost(wizard(&s), DEATH, 50, true, false),
        50,
        "other realms are not raised"
    );
    assert_eq!(
        costs.cost(wizard(&s), SORCERY, 50, true, false),
        50,
        "other realms are not raised"
    );
    assert_eq!(
        costs.cost(wizard(&s), LIFE, 50, false, false),
        50,
        "no active omens"
    );
}

#[test]
fn evil_omens_without_a_percent_in_the_ruleset_changes_nothing() {
    let mut s = game(skill20(), 100, &["life/long"]);
    with_evil_omens(&mut s);
    assert_eq!(
        CastCosts::plain().cost(wizard(&s), LIFE, 50, true, false),
        50
    );
}

#[test]
fn evil_omens_shows_in_the_explain_trace_and_the_spellbook() {
    let mut s = game(skill20(), 100, &["life/long"]);
    with_evil_omens(&mut s);
    let costs = CastCosts::plain().with_evil_omens(150);
    let trace = costs.explain(wizard(&s), LIFE, 50, true, false);
    assert!(trace
        .steps
        .iter()
        .any(|step| step.label.0 == "core:cast.evil-omens"));
    let entries = spellbook(&catalogue(), &costs, wizard(&s), true);
    assert_eq!(entries[0].cost, 75);
}

/// T-240c (MAG-16, MAG-17): a completed global spell goes through `defense::cast_global`, and a
/// second copy already in effect is cancelled with no second row.
mod global_cast {
    use super::*;
    use mysteries_core::state::TargetRef;

    const SUN: &str = "life/sunshine";

    fn global_catalogue() -> SpellCatalogue {
        let mut sun = spell(SUN, Some(10), false);
        sun.global = true;
        sun.upkeep = Some(3);
        SpellCatalogue::new(SpellContent {
            spells: vec![sun],
            rows: vec![RankRow {
                books: 1,
                counts: [4, 0, 0, 0],
                starts: [0; 4],
            }],
        })
        .unwrap()
    }

    fn turn_global(s: &mut GameState) -> Vec<(EventKind, Visibility)> {
        let cat = global_catalogue();
        transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain()))
            .unwrap()
            .0
    }

    fn game_global(mana: i64) -> GameState {
        let mut s = GameState::new(7, 60, 40);
        mysteries_rules_core::install(&mut s);
        overland::install(&mut s, global_catalogue(), CastCosts::plain());
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
        transact(&mut s, |tx| {
            let mut w = WizardWriter::new(tx, WizardId(WIZARD));
            w.set_skill_points(skill20());
            w.set_mana(mana);
            w.set_known([SUN.to_string()].into_iter().collect());
            Ok::<(), Reject>(())
        })
        .unwrap();
        s
    }

    #[test]
    fn a_completed_global_is_created_on_the_world_and_announced() {
        let mut s = game_global(100);
        cast(&mut s, SUN).unwrap();
        let events = turn_global(&mut s);
        assert!(events.iter().any(|(e, _)| matches!(
            e,
            EventKind::GlobalCast { wizard: WIZARD, spell } if spell == SUN
        )));
        let world: Vec<_> = s
            .enchantments
            .iter()
            .filter(|(_, e)| e.target == TargetRef::World)
            .collect();
        assert_eq!(world.len(), 1);
        assert_eq!(world[0].1.record, SUN);
        assert_eq!(world[0].1.upkeep, 3);
        assert_eq!(world[0].1.cost, 10);
        assert!(wizard(&s).casting.is_none());
    }

    #[test]
    fn a_second_copy_of_a_live_global_is_refused_with_already_in_effect() {
        let mut s = game_global(100);
        cast(&mut s, SUN).unwrap();
        turn_global(&mut s);
        let rows = s.enchantments.len();

        assert_eq!(cast(&mut s, SUN), Err(Reject::AlreadyInEffect(SUN.into())));
        assert_eq!(s.enchantments.len(), rows);
        assert!(wizard(&s).casting.is_none());
    }
}

/// T-580: a Summoner-style 25% summon reduction reads each spell's category. The summoning
/// spell is cheaper, the unit enchantment of the same cost is not, in the spellbook and in the
/// casting phase.
#[test]
fn a_summon_reduction_applies_to_summoning_spells_only() {
    let with_category = |id: &str, category: &str| SpellSpec {
        category: category.into(),
        ..spell(id, Some(40), false)
    };
    let cat = SpellCatalogue::new(SpellContent {
        spells: vec![
            with_category("life/summon", "summoning"),
            with_category("life/combat-summon", "combat summoning"),
            with_category("life/ward", "unit enchantment"),
        ],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap();
    let summoner = vec![WizardTraitReduction {
        wizard_trait: "core:wizardTrait/summoner".into(),
        content: content_source(WIZARD_TRAIT_SOURCE_BASE),
        percent: 25,
        scope: ReductionScope::Summon,
    }];
    let costs = CastCosts::new(None, summoner).unwrap();
    let mut s = game(
        skill20(),
        100,
        &["life/summon", "life/combat-summon", "life/ward"],
    );
    set_wizard_traits(&mut s, &["core:wizardTrait/summoner"], 0);
    let cost_of = |entries: &[SpellbookEntry], id: &str| {
        entries.iter().find(|e| e.spell == id).map(|e| e.cost)
    };
    let entries = spellbook(&cat, &costs, wizard(&s), false);
    assert_eq!(cost_of(&entries, "life/summon"), Some(30));
    assert_eq!(cost_of(&entries, "life/ward"), Some(40));
    let plain = spellbook(&cat, &CastCosts::plain(), wizard(&s), false);
    assert_eq!(cost_of(&plain, "life/summon"), Some(40));

    // The casting phase spends against the reduced cost: 30 at skill 20 finishes in two turns.
    cast(&mut s, "life/summon").unwrap();
    transact(&mut s, |tx| spell_casting_phase(tx, &cat, &costs)).unwrap();
    assert_eq!(wizard(&s).cast_spent, 20);
    let (events, _) = transact(&mut s, |tx| spell_casting_phase(tx, &cat, &costs)).unwrap();
    assert!(events
        .iter()
        .any(|(kind, _)| matches!(kind, EventKind::SpellCastDone { .. })));
    assert_eq!(wizard(&s).mana, 70);
}
