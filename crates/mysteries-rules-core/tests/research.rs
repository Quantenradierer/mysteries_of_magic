//! T-081: research choices, progress, completion and other sources (MAG-04 to MAG-06, ECO-11;
//! AT-MAG-04, AT-MAG-05, AT-MAG-06 as mechanic forms). Pure bonus maths is in `research.rs`.

use mysteries_core::options::OptionValue;
use mysteries_core::state::{GameState, SeatController, Wizard, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject, Visibility};
use mysteries_rules::Rules;
use mysteries_rules_core::research::{
    self, define_research_stats, learn_spell, points_with_bonus, refill_offers, research_bonuses,
    research_cost_ctx, research_phase, research_points_ctx, RESEARCH_COST, RESEARCH_POINTS,
    LOREMASTER_WIZARD_TRAIT,
};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_std::fixed::Rounding;
use mysteries_std::ids::{SeatId, WizardId};

const LIFE: &str = "core:realm/life";

fn spell(id: &str, rarity: Rarity, cost: Option<i64>) -> SpellSpec {
    SpellSpec {
        category: String::new(),
        id: id.into(),
        realm: LIFE.into(),
        rarity,
        research_cost: cost,
        overland_cost: None,
        target: None,
        global: false,
        enchantment: false,
        upkeep: None,
    }
}

fn catalogue() -> SpellCatalogue {
    let mut spells = Vec::new();
    for i in 0..10 {
        spells.push(spell(&format!("life/c{i:02}"), Rarity::Common, Some(20)));
    }
    spells.push(spell("life/u1", Rarity::Uncommon, Some(300)));
    spells.push(spell("life/u2", Rarity::Uncommon, Some(300)));
    SpellCatalogue::new(SpellContent {
        spells,
        rows: vec![RankRow {
            books: 1,
            counts: [10, 2, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

/// A game with one human wizard (ID 1) and the research phase installed on `catalogue`.
fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    research::install(&mut s, catalogue());
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

/// Gives wizard 1 one Life book and the whole Life pool, as a pool drawn at setup would.
fn learnable_life(s: &mut GameState) {
    transact(s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(1));
        w.set_realm_books([(LIFE.to_string(), 1)].into_iter().collect());
        w.set_learnable(
            (0..10)
                .map(|i| format!("life/c{i:02}"))
                .chain(["life/u1".to_string(), "life/u2".to_string()])
                .collect(),
        );
        Ok(())
    })
    .unwrap();
}

fn wizard(s: &GameState) -> Wizard {
    s.wizards.get(&WizardId(1)).cloned().expect("wizard 1")
}

fn refill(s: &mut GameState) {
    let cat = catalogue();
    transact(s, |tx| refill_offers(tx, &cat, WizardId(1))).unwrap();
}

fn run_research(s: &mut GameState) {
    let cat = catalogue();
    transact(s, |tx| research_phase(tx, &cat)).unwrap();
}

fn bank(s: &mut GameState, points: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_research(points);
        Ok(())
    })
    .unwrap();
}

#[test]
fn offer_is_capped_at_eight_and_takes_the_lowest_rarity() {
    // AT-MAG-04: at most 8 choices; the uncommons stay out while commons are left.
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    let w = wizard(&s);
    assert_eq!(w.offered.len(), research::OFFER_SIZE);
    assert!(
        w.offered.iter().all(|id| id.starts_with("life/c")),
        "{:?}",
        w.offered
    );
    // Refilling a full list draws nothing more.
    refill(&mut s);
    assert_eq!(wizard(&s).offered, w.offered);
}

#[test]
fn a_pick_must_be_offered_and_only_one_spell_at_a_time() {
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    let offered: Vec<String> = wizard(&s).offered.iter().cloned().collect();
    let not_offered = s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: "life/u1".into(),
    });
    assert!(
        matches!(not_offered, Err(Reject::NotOffered(_))),
        "{not_offered:?}"
    );
    s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: offered[0].clone(),
    })
    .unwrap();
    assert_eq!(wizard(&s).researching.as_deref(), Some(offered[0].as_str()));
    let second = s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: offered[1].clone(),
    });
    assert_eq!(second.err(), Some(Reject::AlreadyResearching));
}

#[test]
fn completed_research_adds_the_spell_and_offers_a_new_pick() {
    // AT-MAG-05: research of a 20-point spell completes in one phase with 20 banked points.
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    let target = wizard(&s).offered.iter().next().cloned().unwrap();
    s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: target.clone(),
    })
    .unwrap();
    bank(&mut s, 12);
    run_research(&mut s);
    let w = wizard(&s);
    assert!(w.known.is_empty(), "not yet: 12 of 20 points");
    assert_eq!(w.research_spent, 12);
    bank(&mut s, 8);
    run_research(&mut s);
    let w = wizard(&s);
    assert!(w.known.contains(&target));
    assert!(!w.offered.contains(&target));
    assert_eq!(w.researching, None);
    assert_eq!(w.research_spent, 0);
    assert_eq!(
        w.offered.len(),
        research::OFFER_SIZE,
        "a new pick is offered"
    );
}

#[test]
fn points_with_no_pick_are_lost() {
    // design: banked points with no spell picked are lost, as in core.
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    bank(&mut s, 50);
    run_research(&mut s);
    let w = wizard(&s);
    assert_eq!(w.research, 0);
    assert_eq!(w.research_spent, 0);
    assert!(w.known.is_empty());
}

#[test]
fn a_spell_gained_another_way_is_learned_without_research() {
    // AT-MAG-06: a site reward or trade adds the spell; progress on it is dropped.
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    let target = wizard(&s).offered.iter().next().cloned().unwrap();
    s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: target.clone(),
    })
    .unwrap();
    bank(&mut s, 5);
    run_research(&mut s);
    transact(&mut s, |tx| learn_spell(tx, WizardId(1), &target, Some(20))).unwrap();
    let w = wizard(&s);
    assert!(w.known.contains(&target));
    assert_eq!(w.researching, None);
    // design: half the learned spell's research cost (20) goes to the ultimate cut (10).
    assert_eq!(
        mysteries_rules_core::research::ultimate_cut(&s, WizardId(1)),
        10
    );
    assert_eq!(w.research_spent, 0);
    assert!(!w.offered.contains(&target));
    // Learning it again writes nothing.
    let (again, _) =
        transact(&mut s, |tx| learn_spell(tx, WizardId(1), &target, Some(20))).unwrap();
    assert!(!again);
}

// --- T-154: research as stats (AT-MAG-07 explain part, design) and the pick prompt ---

/// The Life common spell of the test catalogue (cost 20), as the research phase reads it.
fn life_common() -> SpellSpec {
    spell("life/c00", Rarity::Common, Some(20))
}

/// Wizard 1 with 9 Life books (+20%) and Loremaster (+25%): 45% on a Life spell.
fn boosted(s: &GameState) -> Wizard {
    let mut w = wizard(s);
    w.realm_books.insert(LIFE.to_string(), 9);
    w.options
        .insert(LOREMASTER_WIZARD_TRAIT.to_string(), OptionValue::Bool(true));
    w
}

#[test]
fn research_cost_is_the_record_cost_whatever_the_bonuses() {
    // MAG-07 as standard has it: the cost is never reduced by books or wizard_traits.
    let mut rules = Rules::new();
    define_research_stats(&mut rules).expect("research stats define once");
    let s = game();
    let w = boosted(&s);
    let ctx = research_cost_ctx(life_common().research_cost.unwrap());
    assert_eq!(rules.stat(RESEARCH_COST, &ctx).to_int(Rounding::Trunc), 20);
    assert!(rules
        .explain(RESEARCH_COST, &ctx)
        .steps
        .iter()
        .any(|st| st.label.0.contains("research.cost")));
    assert_eq!(research_bonuses(&w, &life_common()).len(), 2);
}

#[test]
fn research_points_match_the_bonus_maths_and_the_explain_shows_the_total() {
    // AT-MAG-07 explain part: 40 income, Loremaster 25% and 9 books 20%: 40 + 18 = 58.
    let mut rules = Rules::new();
    define_research_stats(&mut rules).expect("research stats define once");
    let s = game();
    let w = boosted(&s);
    let spec = life_common();
    let ctx = research_points_ctx(&research_bonuses(&w, &spec), 40);
    let value = rules.stat(RESEARCH_POINTS, &ctx).to_int(Rounding::Trunc);
    assert_eq!(value, 58);
    assert_eq!(
        value,
        points_with_bonus(40, research::research_bonus_pct(&w, &spec)).unwrap()
    );
    let trace = rules.explain(RESEARCH_POINTS, &ctx);
    assert!(
        trace
            .steps
            .iter()
            .any(|st| st.label.0.contains("research.income")),
        "the trace starts from the income"
    );
    // The bonus group's members each have their own step, with their own percentage in
    // milli-units. The group applies once, to the sum of 45%.
    let mut member_pcts: Vec<i64> = trace
        .steps
        .iter()
        .filter(|st| st.op == mysteries_rules::Op::Pct)
        .map(|st| st.operand)
        .collect();
    member_pcts.sort_unstable();
    assert_eq!(
        member_pcts,
        vec![20_000, 25_000],
        "one step per bonus source"
    );
    // Each source is listed with its own percent.
    let parts: Vec<i64> = research_bonuses(&w, &spec).iter().map(|b| b.pct).collect();
    assert_eq!(parts, vec![25, 20]);
}

#[test]
fn research_points_are_never_negative() {
    let mut rules = Rules::new();
    define_research_stats(&mut rules).expect("research stats define once");
    let s = game();
    let ctx = research_points_ctx(&research_bonuses(&wizard(&s), &life_common()), -5);
    assert_eq!(rules.stat(RESEARCH_POINTS, &ctx).to_int(Rounding::Trunc), 0);
}

#[test]
fn a_pick_prompt_is_raised_while_offers_wait_and_nothing_is_picked() {
    // design: `ResearchPickRequired` is owner-only; a picked spell stops the prompt.
    let mut s = game();
    learnable_life(&mut s);
    refill(&mut s);
    let cat = catalogue();
    let (events, _) = transact(&mut s, |tx| research_phase(tx, &cat)).unwrap();
    let prompt = (
        EventKind::ResearchPickRequired { wizard: 1 },
        Visibility::Owner(WizardId(1)),
    );
    assert_eq!(
        events,
        vec![prompt.clone()],
        "no pick: the prompt is raised"
    );
    let target = wizard(&s).offered.iter().next().cloned().unwrap();
    s.apply(&Command::ResearchPick {
        wizard: 1,
        spell: target,
    })
    .unwrap();
    let (events, _) = transact(&mut s, |tx| research_phase(tx, &cat)).unwrap();
    assert!(events.is_empty(), "a pick is in progress: no prompt");
}

#[test]
fn the_pipeline_does_not_wait_for_a_pick() {
    // design keeps the turn going: a phase with no pick and no offers raises nothing and does
    // not refuse, so end of turn is never blocked by research.
    let mut s = game();
    let cat = catalogue();
    let (events, _) = transact(&mut s, |tx| research_phase(tx, &cat)).unwrap();
    assert!(events.is_empty());
}

// --- T-154a: setup draws the learnable pool (MAG-02, design) --------------------------------

fn life_books(s: &mut GameState) {
    s.apply(&Command::SetStartingWizard {
        wizard: 1,
        realm_books: [(LIFE.to_string(), 1)].into_iter().collect(),
        skill_points: 0,
        alchemy: false,
    })
    .unwrap();
}

#[test]
fn starting_spells_draw_the_pool_from_the_books_and_keep_the_picks_known() {
    let mut s = game();
    life_books(&mut s);
    s.apply(&Command::SetStartingSpells {
        wizard: 1,
        picks: Vec::new(),
    })
    .unwrap();
    let w = s.wizards.get(&WizardId(1)).unwrap();
    assert_eq!(w.learnable.len(), 12, "10 commons and 2 uncommons");
    assert!(w.known.is_empty());
    // The same command from the same state draws the same pool.
    let mut again = game();
    life_books(&mut again);
    again
        .apply(&Command::SetStartingSpells {
            wizard: 1,
            picks: Vec::new(),
        })
        .unwrap();
    assert_eq!(s.hash(), again.hash());
}

#[test]
fn starting_spells_that_do_not_fit_the_books_are_refused_and_change_nothing() {
    let mut s = game();
    life_books(&mut s);
    let before = s.hash();
    let err = s
        .apply(&Command::SetStartingSpells {
            wizard: 1,
            picks: vec!["life/c00".to_string()],
        })
        .unwrap_err();
    assert!(matches!(err, Reject::SpellPool(_)), "{err:?}");
    assert_eq!(s.hash(), before);
}

#[test]
fn starting_spells_are_refused_for_a_wizard_of_another_seat() {
    let mut s = game();
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    let err = s
        .apply_envelope(&mysteries_core::CommandEnvelope {
            seq: 0,
            seat: SeatId(1),
            turn: 1,
            client_ref: None,
            cmd: Command::SetStartingSpells {
                wizard: 1,
                picks: Vec::new(),
            },
        })
        .unwrap_err();
    assert!(matches!(err, Reject::NotYourWizard(1)), "{err:?}");
}

#[test]
fn offered_list_sorts_by_turns_to_research_without_changing_state() {
    // design and design: turns are cost minus spent over the points, rounded up. The stored
    // set keeps its own order; the sort is a query.
    let mut s = game();
    learnable_life(&mut s);
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_offered(
            ["life/u1", "life/c00", "life/c01"]
                .iter()
                .map(|id| id.to_string())
                .collect(),
        );
        Ok(())
    })
    .unwrap();
    let before = s.hash();
    let cat = catalogue();
    // Income 10: the 20-point commons take 2 turns, the 300-point uncommon 30.
    let order = research::offered_by_turns(&s, &cat, WizardId(1), 10).unwrap();
    assert_eq!(order, ["life/c00", "life/c01", "life/u1"]);
    assert_eq!(s.hash(), before);
    // No income: every spell has zero points, so the cheapest cost comes first.
    let order = research::offered_by_turns(&s, &cat, WizardId(1), 0).unwrap();
    assert_eq!(order, ["life/c00", "life/c01", "life/u1"]);
}
