//! T-126f: the magic acceptance tests (AT-MAG-02, 04 to 07, 09 to 17) run on `data/core-content`
//! with the ATs' own Core spells, wizard_traits and expected values (LP-01, NFR-02). The mechanic-form
//! tests stay in their crates; AT-MAG-01 and AT-MAG-03 are `core_spells_arcane.rs`, AT-MAG-08 is
//! a UI check (`excluded.toml`).
//!
//! Research costs: every Core spell record carries its research cost (standard's spell data table,
//! T-126f4), so AT-MAG-04 to 06 read them from the content.
//!
//! T-126f also let `CastConstants::from_values` read the Core key names
//! (`castingBookFreeCount`, `castingBookReductionPct`), which it did not before.

use std::collections::BTreeMap;

use crate::core_f_common::{catalogue, constant, constants, spell};
use mysteries_core::conquest::{is_banished, magic_victor};
use mysteries_core::dispel::chance_percent;
use mysteries_core::enchant;
use mysteries_core::magic::points_for_skill;
use mysteries_core::options::OptionValue;
use mysteries_core::ruleset::ConquestRules;
use mysteries_core::state::{
    City, Components, Enchantment, GameState, Relation, SeatController, TargetRef, WizardWriter,
    OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, EventKind, Reject, Visibility};
use mysteries_rules::{ContentId, Rules};
use mysteries_rules_core::casting::{
    cast_ctx, core_distance_table, define_cast_stats, distance_base, distance_cap, reductions,
    wizard_trait_sources, spell_cost, CastConstants, CastKind, DistanceTable, CAST_COST,
};
use mysteries_rules_core::overland::{
    self, spell_casting_phase, CastCosts, ULTIMATE_RELATION_PENALTY,
};
use mysteries_rules_core::research::{
    self, define_research_stats, learn_spell, refill_offers, research_bonuses, research_phase,
    research_points_ctx, LOREMASTER_WIZARD_TRAIT, RESEARCH_POINTS,
};
use mysteries_rules_core::setup::FORTRESS;
use mysteries_rules_core::spells::Rarity;
use mysteries_scenarios::core_wizards::core_frozen;
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::{CityId, SeatId, WizardId};
use mysteries_std::value::Value;

const CHAOS: &str = "core:realm/chaos";
const LIFE: &str = "core:realm/life";
const SORCERY: &str = "core:realm/sorcery";
const RECALL: &str = "core:spell/rite-of-recall";
const DOMINION: &str = "core:spell/spell-of-dominion";

fn cast_constants() -> CastConstants {
    CastConstants::from_values(&constants()).expect("Core casting constants")
}

fn rules() -> Rules {
    let mut rules = Rules::new();
    define_cast_stats(&mut rules).expect("casting stats define once");
    rules
}

fn realm_spells(realm: &str) -> Vec<String> {
    let frozen = core_frozen();
    frozen
        .content()
        .entries()
        .iter()
        .filter_map(|e| match &e.record {
            mysteries_modhost::content::Record::Spell(s) if s.realm == realm => Some(s.id.clone()),
            _ => None,
        })
        .collect()
}

/// A game with `n` human wizards (IDs 1..=n) and the Core spell catalogue installed for
/// research and casting.
fn game(wizards: u32) -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    research::install(&mut s, catalogue());
    overland::install(&mut s, catalogue(), CastCosts::plain());
    for seat in 0..wizards {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    s
}

fn wizard(s: &GameState, id: u32) -> mysteries_core::state::Wizard {
    s.wizards.get(&WizardId(id)).cloned().expect("wizard")
}

fn give(s: &mut GameState, id: u32, skill: i64, mana: i64, known: &[&str]) {
    let known: Vec<String> = known.iter().map(|k| k.to_string()).collect();
    transact(s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(id));
        w.set_skill_points(skill);
        w.set_mana(mana);
        w.set_known(known.into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
}

fn turn(s: &mut GameState) -> Vec<(EventKind, Visibility)> {
    let cat = catalogue();
    transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain()))
        .unwrap()
        .0
}

fn cast(s: &mut GameState, wizard: u32, spell: &str) -> Result<(), Reject> {
    s.apply(&Command::SpellCast {
        wizard,
        spell: spell.into(),
        extra_mana: 0,
    })
    .map(|_| ())
}

fn add_city(s: &mut GameState, owner: u32, fortress: bool, x: u16) -> CityId {
    let mut c = Components::new();
    c.insert(OWNER.into(), Value::Int(i64::from(owner)));
    if fortress {
        c.insert(FORTRESS.into(), Value::Int(1));
    }
    let (id, _) = transact(s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City { x, y: 1, c }))
    })
    .unwrap();
    CityId(id)
}

fn conquest(s: &mut GameState) {
    s.ruleset_mut().conquest = Some(ConquestRules {
        fortress_key: FORTRESS.into(),
        return_spells: [RECALL.to_string()].into_iter().collect(),
        ..Default::default()
    });
}

#[test]
fn at_mag_02_two_sorcery_books_give_five_common_two_uncommon_one_rare() {
    let cat = catalogue();
    let row = cat.row(2).expect("a two-book row");
    assert_eq!(row.counts, [5, 2, 1, 0]);
    // The pool a two-book Sorcery wizard draws has exactly those counts.
    let books: BTreeMap<String, u32> = [(SORCERY.to_string(), 2)].into_iter().collect();
    let commons: Vec<String> = realm_spells(SORCERY)
        .into_iter()
        .filter(|id| cat.spell(id).unwrap().rarity == Rarity::Common)
        .collect();
    let picks = vec![commons[0].clone()];
    let pool = cat.learnable_pool(&books, &picks, 11).expect("pool draws");
    let count = |r: Rarity| {
        pool.iter()
            .filter(|id| cat.spell(id).unwrap().rarity == r)
            .count()
    };
    assert_eq!(
        (
            count(Rarity::Common),
            count(Rarity::Uncommon),
            count(Rarity::Rare)
        ),
        (5, 2, 1)
    );
    assert!(pool
        .iter()
        .all(|id| cat.spell(id).unwrap().realm == SORCERY));
}

/// Wizard 1 with five Chaos books and the whole Chaos realm learnable.
fn chaos_researcher() -> GameState {
    let mut s = game(1);
    let all = realm_spells(CHAOS);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(1));
        w.set_realm_books([(CHAOS.to_string(), 5)].into_iter().collect());
        w.set_learnable(all.into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    let cat = catalogue();
    transact(&mut s, |tx| refill_offers(tx, &cat, WizardId(1))).unwrap();
    s
}

#[test]
fn at_mag_04_at_most_eight_choices_lowest_rarity_first() {
    let s = chaos_researcher();
    let w = wizard(&s, 1);
    let cat = catalogue();
    assert_eq!(w.offered.len(), 8);
    assert!(
        w.offered
            .iter()
            .all(|id| cat.spell(id).unwrap().rarity == Rarity::Common),
        "{:?}",
        w.offered
    );
}

#[test]
fn at_mag_05_completed_research_of_fire_bolt_adds_it_and_offers_a_new_pick() {
    let mut s = chaos_researcher();
    let fire_bolt = "core:spell/fire-bolt".to_string();
    assert!(wizard(&s, 1).offered.contains(&fire_bolt));
    let cost = catalogue()
        .spell(&fire_bolt)
        .unwrap()
        .research_cost
        .unwrap();
    s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: fire_bolt.clone(),
    })
    .unwrap();
    let cat = catalogue();
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_research(cost);
        Ok::<(), Reject>(())
    })
    .unwrap();
    transact(&mut s, |tx| research_phase(tx, &cat)).unwrap();
    let w = wizard(&s, 1);
    assert!(w.known.contains(&fire_bolt));
    assert!(!w.offered.contains(&fire_bolt));
    assert_eq!(w.researching, None);
    assert_eq!(w.offered.len(), 8, "a new pick is offered");
}

#[test]
fn at_mag_06_a_spell_gained_another_way_is_learned_without_research() {
    let mut s = chaos_researcher();
    let target = "core:spell/fire-bolt".to_string();
    let cost = catalogue().spell(&target).unwrap().research_cost.unwrap();
    transact(&mut s, |tx| {
        learn_spell(tx, WizardId(1), &target, Some(cost))
    })
    .unwrap();
    let w = wizard(&s, 1);
    assert!(w.known.contains(&target));
    assert_eq!(w.researching, None);
    assert!(!w.offered.contains(&target));
    assert_eq!(research::ultimate_cut(&s, WizardId(1)), cost / 2);
    let (again, _) = transact(&mut s, |tx| {
        learn_spell(tx, WizardId(1), &target, Some(cost))
    })
    .unwrap();
    assert!(!again, "learning it twice writes nothing");
}

#[test]
fn at_mag_07_nine_chaos_books_and_chaos_mastery_cut_cost_35_and_speed_research() {
    let content = core_frozen();
    let table = mysteries_persist::setup::wizard_trait_reductions(content.content());
    let rules = rules();
    let c = cast_constants();
    let held = vec!["core:wizardTrait/chaos-mastery".to_string()];
    let sources = wizard_trait_sources(
        &table,
        &held,
        CastKind {
            realm: CHAOS,
            summon: false,
            item: false,
        },
    );
    assert_eq!(sources.len(), 1);
    // A 100-mana Chaos spell: -(20 + 15)% = 65.
    let ctx = cast_ctx(&rules, spell_cost(100), reductions(&c, 9, &sources), None);
    assert_eq!(rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc), 65);
    // The Core constants carry the figures the AT states.
    assert_eq!(constant("castingMasteryPct"), 15);
    assert_eq!(c.book_percent_for(9), Some(20));

    // Research is faster by the stated bonuses: 9 books +20% and the mastery +15% = 35%.
    let mut s = game(1);
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(1));
        w.set_realm_books([(CHAOS.to_string(), 9)].into_iter().collect());
        let mut options = BTreeMap::new();
        options.insert(
            "core:wizardTrait/chaos-mastery".to_string(),
            OptionValue::Bool(true),
        );
        w.set_options(options);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let w = wizard(&s, 1);
    let spec = catalogue()
        .spell("core:spell/fire-bolt")
        .cloned()
        .unwrap();
    let parts: Vec<i64> = research_bonuses(&w, &spec).iter().map(|b| b.pct).collect();
    assert_eq!(parts, vec![15, 20]);
    let mut rules = Rules::new();
    define_research_stats(&mut rules).unwrap();
    let ctx = research_points_ctx(&research_bonuses(&w, &spec), 100);
    assert_eq!(
        rules.stat(RESEARCH_POINTS, &ctx).to_int(Rounding::Trunc),
        135
    );
    assert_eq!(LOREMASTER_WIZARD_TRAIT, "core:wizardTrait/loremaster");
}

#[test]
fn at_mag_09_skill_20_cost_50_takes_three_turns() {
    // Nature's Cures is untargeted and costs 50 overland.
    let id = "core:spell/natures-cures";
    assert_eq!(spell(id).overland_cost, Some(50));
    let mut s = game(1);
    give(&mut s, 1, points_for_skill(20), 100, &[id]);
    cast(&mut s, 1, id).unwrap();
    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s, 1).mana, 80);
    assert!(turn(&mut s).is_empty());
    assert_eq!(wizard(&s, 1).mana, 60);
    let events = turn(&mut s);
    assert!(events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::SpellCastDone { spell, .. } if spell == id)));
    assert_eq!(wizard(&s, 1).mana, 50);
    assert_eq!(wizard(&s, 1).casting, None);
    // Cancelling mid-cast refunds nothing.
    cast(&mut s, 1, id).unwrap();
    turn(&mut s);
    s.apply(&Command::SpellCancel { wizard: 1 }).unwrap();
    assert_eq!(wizard(&s, 1).mana, 30, "the 20 spent stay spent");
}

#[test]
fn at_mag_10_wall_of_fire_refuses_an_enemy_city_and_accepts_an_own_city() {
    let id = "core:spell/wall-of-fire";
    let mut s = game(2);
    let enemy = add_city(&mut s, 2, false, 5);
    let own = add_city(&mut s, 1, false, 9);
    give(&mut s, 1, points_for_skill(150), 1000, &[id]);
    cast(&mut s, 1, id).unwrap();
    let decision = turn(&mut s)
        .iter()
        .find_map(|(k, _)| match k {
            EventKind::DecisionRequired { decision, .. } => Some(*decision),
            _ => None,
        })
        .expect("a finished targeted cast asks for a target");
    let before = s.hash();
    let refused = s.apply(&Command::Decide {
        decision,
        option: format!("city:{}", enemy.0),
    });
    assert_eq!(
        refused.err(),
        Some(Reject::InvalidOption(format!("city:{}", enemy.0)))
    );
    assert_eq!(s.hash(), before);
    let out = s
        .apply(&Command::Decide {
            decision,
            option: format!("city:{}", own.0),
        })
        .unwrap();
    assert!(out.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::SpellCastDone { spell, .. } if spell == id
    )));
}

#[test]
fn at_mag_11_a_battle_eight_tiles_from_the_fortress_costs_fifteen_and_ten_with_ley_weaver() {
    let rules = rules();
    // The band table the Core constants describe equals the engine's table.
    let table = DistanceTable::new(
        &[
            (0, constant("spellRangeFortressPct")),
            (
                u32::try_from(constant("spellRangeBand1Tiles")).unwrap(),
                constant("spellRangeTiles1Pct"),
            ),
            (
                u32::try_from(constant("spellRangeBand2Tiles")).unwrap(),
                constant("spellRangeTiles6Pct"),
            ),
            (
                u32::try_from(constant("spellRangeBand3Tiles")).unwrap(),
                constant("spellRangeTiles11Pct"),
            ),
            (
                u32::try_from(constant("spellRangeBand4Tiles")).unwrap(),
                constant("spellRangeTiles16Pct"),
            ),
        ],
        constant("spellRangeTiles21Pct"),
        constant("spellRangeTiles21Pct"),
    )
    .unwrap();
    assert_eq!(table, core_distance_table());
    // Fire Bolt takes 5 mana at least; the AT casts it with 10.
    assert!(spell("core:spell/fire-bolt").combat_cost.unwrap() <= 10);
    let cost = |caps: Vec<mysteries_rules::Modifier>| {
        let mut mods = vec![distance_base(&table, 8, false)];
        mods.extend(caps);
        let ctx = cast_ctx(&rules, spell_cost(10), Vec::new(), Some(mods));
        rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc)
    };
    assert_eq!(cost(vec![]), 15);
    let ley_weaver = distance_cap(ContentId(200), constant("spellRangeLeyWeaverMaxPct"));
    assert_eq!(cost(vec![ley_weaver]), 10);
}

#[test]
fn at_mag_12_eight_life_books_make_holy_armor_ten_percent_cheaper() {
    let holy = spell("core:spell/holy-armor");
    let rules = rules();
    let c = cast_constants();
    let cost = |mana: i64, books: u32| {
        let ctx = cast_ctx(&rules, spell_cost(mana), reductions(&c, books, &[]), None);
        rules.stat(CAST_COST, &ctx).to_int(Rounding::Trunc)
    };
    assert_eq!(holy.realm, LIFE);
    let overland = i64::from(holy.overland_cost.unwrap());
    assert_eq!(overland, 90);
    assert_eq!(cost(overland, 8), 81, "10% cheaper: 90 becomes 81");
    assert_eq!(cost(overland, 7), 90, "seven books give no reduction");
    assert_eq!(cost(i64::from(holy.combat_cost.unwrap()), 8), 16);
}

#[test]
fn at_mag_13_a_banished_wizard_can_cast_only_the_rite_of_recall() {
    let mut s = game(1);
    conquest(&mut s);
    give(
        &mut s,
        1,
        points_for_skill(150),
        5000,
        &[RECALL, "core:spell/natures-cures"],
    );
    add_city(&mut s, 1, false, 1);
    assert!(is_banished(&s, WizardId(1)));
    assert_eq!(
        cast(&mut s, 1, "core:spell/natures-cures"),
        Err(Reject::Banished("core:spell/natures-cures".into()))
    );
    assert_eq!(cast(&mut s, 1, RECALL), Ok(()));
}

#[test]
fn at_mag_14_cancelling_an_own_enchantment_stops_its_upkeep_next_turn() {
    let mut s = game(1);
    let values = constants();
    let upkeep =
        mysteries_rules_core::UpkeepContent::new(&values, Vec::new(), Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    let wall = "core:spell/wall-of-fire";
    let per_turn = i64::from(spell(wall).upkeep.unwrap());
    let (id, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(WizardId(1)),
            caster: WizardId(1),
            record: wall.into(),
            upkeep: per_turn,
            cost: 0,
        }))
    })
    .unwrap();
    assert_eq!(enchant::mana_upkeep(&s, WizardId(1)), per_turn);
    let run = |s: &mut GameState| {
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::SysPhase {
                phase: mysteries_rules_core::upkeep::UPKEEP.into(),
                rule: mysteries_rules_core::upkeep::UPKEEP.into(),
            },
        };
        s.apply_envelope(&env).unwrap();
    };
    give(&mut s, 1, 0, 50, &[]);
    run(&mut s);
    assert_eq!(wizard(&s, 1).mana, 50 - per_turn);
    s.apply_envelope(&CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::EnchCancel { enchantment: id.0 },
    })
    .unwrap();
    give(&mut s, 1, 0, 50, &[]);
    run(&mut s);
    assert_eq!(wizard(&s, 1).mana, 50, "no upkeep after the cancel");
}

#[test]
fn at_mag_15_dispel_chance_is_fifty_percent_and_thirty_three_against_a_grand_magus() {
    let base = constant("dispelCostFactorBase");
    let grand_magus = base + constant("dispelCostFactorGrandMagus");
    assert_eq!(chance_percent(100, 100, base), Some(50));
    assert_eq!(chance_percent(100, 100, grand_magus), Some(33));
    // 1,000 casts with the spec's d100 roll land near each chance.
    for (factor, expected) in [(base, 50.0_f64), (grand_magus, 33.0)] {
        let pct = i64::from(chance_percent(100, 100, factor).unwrap());
        let mut rng =
            mysteries_std::rng::Rng::from_seed(mysteries_std::hash::stream_seed(15, "mag15", 0));
        let hits = (0..1000).filter(|_| i64::from(rng.die(100)) <= pct).count() as f64;
        assert!((hits / 10.0 - expected).abs() < 5.0, "{hits} vs {expected}");
    }
}

/// Two wizards, the caster knowing Spell of Dominion with skill 20.
fn ultimate_game(mana: i64) -> GameState {
    let mut s = game(2);
    conquest(&mut s);
    give(&mut s, 1, points_for_skill(20), mana, &[DOMINION]);
    s
}

#[test]
fn at_mag_16_starting_spell_of_dominion_notifies_all_and_lowers_rival_relations_by_25() {
    assert_eq!(spell(DOMINION).overland_cost, Some(5000));
    let mut s = ultimate_game(1000);
    transact(&mut s, |tx| {
        let mut rel = BTreeMap::new();
        rel.insert(
            WizardId(1),
            Relation {
                dp: 40,
                ..Relation::default()
            },
        );
        WizardWriter::new(tx, WizardId(2)).set_relations(rel);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let start = s
        .apply(&Command::SpellCast {
            wizard: 1,
            spell: DOMINION.into(),
            extra_mana: 0,
        })
        .unwrap();
    assert!(start.events.iter().any(|e| matches!(
        e.kind,
        EventKind::UltimateCastStarted { wizard: 1, .. }
    ) && e.vis == Visibility::All));
    let events = turn(&mut s);
    assert_eq!(ULTIMATE_RELATION_PENALTY, 25);
    assert_eq!(wizard(&s, 2).relations[&WizardId(1)].dp, 40 - 25);
    assert!(!events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::VictoryMagic { .. })));
    assert_eq!(magic_victor(&s), None, "no automatic war");
}

#[test]
fn at_mag_17_one_turn_from_completion_banishes_the_rivals_and_wins() {
    let mut s = ultimate_game(1000);
    let rival_city = add_city(&mut s, 2, true, 3);
    let own_city = add_city(&mut s, 1, true, 7);
    s.apply(&Command::SpellCast {
        wizard: 1,
        spell: DOMINION.into(),
        extra_mana: 0,
    })
    .unwrap();
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_cast_spent(5000 - 20);
        Ok::<(), Reject>(())
    })
    .unwrap();
    let events = turn(&mut s);
    assert!(events
        .iter()
        .any(|(e, _)| matches!(e, EventKind::VictoryMagic { wizard: 1 })));
    let has = |c: CityId| s.cities.get(&c).is_some_and(|c| c.c.contains_key(FORTRESS));
    assert!(!has(rival_city));
    assert!(has(own_city));
    assert!(is_banished(&s, WizardId(2)));
    assert_eq!(magic_victor(&s), Some(WizardId(1)));
}
