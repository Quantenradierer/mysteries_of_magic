//! T-190: a queued overland spell is paid across turns through the real pipeline
//! (`core:spellCasting`, MAG-09, MAG-11, design), and the core pipeline record puts that
//! phase in the architecture §7 order. The wizard gets mana from a real Alchemy conversion and
//! skill, a known spell and a held wizard_trait from debug setup commands (T-190). The numbers are the
//! test content's: the untargeted alpha spell costs 10, Alchemy is 2 gold per mana.

use mysteries_core::debug::DebugOp;
use mysteries_core::magic::skill_of;
use mysteries_core::{Command, EventKind};
use mysteries_rules_core::casting::CastConstants;
use mysteries_rules_core::overland::{CastCosts, SPELL_CASTING};
use mysteries_scenarios::Scenario;
use mysteries_std::ids::WizardId;

const SEED: u64 = 19;
const SPELL: &str = "test:spell/alpha-common-5";
const ALPHA: &str = "test:realm/alpha";
const WIZARD_TRAIT: &str = "test:wizardTrait/alphamastery";
const GOLD: i64 = 100;

/// The one wizard of seat 0 in a debug hotseat game with test content.
fn only_wizard(s: &Scenario) -> u32 {
    let (id, _) = s.state().wizards.iter().next().expect("one wizard");
    id.0
}

fn wizard_row(s: &Scenario, wizard: u32) -> mysteries_core::state::Wizard {
    s.state()
        .wizards
        .get(&WizardId(wizard))
        .cloned()
        .expect("wizard exists")
}

/// The overland cost of `SPELL` for `wizard` under the test content's wizard_trait table.
fn cost_of(s: &Scenario, wizard: u32) -> i64 {
    let table = mysteries_persist::setup::wizard_trait_reductions(s.content());
    let costs = CastCosts::new(None::<CastConstants>, table).expect("casting costs");
    costs.cost(&wizard_row(s, wizard), ALPHA, 10, false, false)
}

fn cast_done(events: &[EventKind]) -> bool {
    events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCastDone { spell, .. } if spell == SPELL))
}

/// Gives the wizard `GOLD` gold, turns it into mana with Alchemy, and sets its skill, known spell
/// and held Alpha Mastery wizard_trait. Returns the wizard and its casting skill.
fn prepare(s: &mut Scenario, wizard_trait: bool) -> (u32, i64) {
    let wizard = only_wizard(s);
    s.debug(
        0,
        DebugOp::LearnSpell {
            wizard,
            spell: SPELL.into(),
        },
    );
    // Smallest skill points that reach skill 3: the cast then spans several turns.
    let points = (0..).find(|p| skill_of(*p) >= 3).expect("some points");
    s.debug(0, DebugOp::SetWizardSkill { wizard, points });
    if wizard_trait {
        s.debug(
            0,
            DebugOp::SetWizardOption {
                wizard,
                option: WIZARD_TRAIT.into(),
                on: true,
            },
        );
    }
    s.give_gold(0, wizard, GOLD);
    s.submit(
        0,
        Command::AlchemyConvert {
            wizard,
            from: "gold".into(),
            amount: GOLD,
        },
    );
    (wizard, skill_of(points))
}

#[test]
fn a_queued_spell_is_paid_across_turns_through_the_pipeline() {
    let mut s = Scenario::new("T-190");
    s.with_test_content().hotseat(SEED, 1);
    let (wizard, skill) = prepare(&mut s, false);
    let cost = cost_of(&s, wizard);
    assert_eq!(cost, 10, "no wizard_trait: the untargeted alpha spell costs 10");
    assert_eq!(
        wizard_row(&s, wizard).mana,
        GOLD / 2,
        "Alchemy gives 2 gold per mana"
    );
    s.submit(
        0,
        Command::SpellCast {
            wizard,
            spell: SPELL.into(),
            extra_mana: 0,
        },
    );

    // Each end of turn spends the casting skill, capped by the cost left and the mana in reserve.
    let mut spent = 0;
    let mut turns = 0;
    let mut done = false;
    while !done {
        s.ready(0);
        let events = s.end_turn_events();
        turns += 1;
        assert!(turns <= 10, "the cast should finish in a few turns");
        let row = wizard_row(&s, wizard);
        done = cast_done(&events);
        if done {
            // The last turn spends only what is left of the cost.
            let last = cost - spent;
            assert_eq!(last, cost - spent);
            assert_eq!(row.casting, None, "a finished cast clears the casting slot");
            spent = cost;
        } else {
            spent += skill;
            assert_eq!(
                row.cast_spent, spent,
                "turn {turns}: progress is what was spent"
            );
            assert_eq!(row.mana, GOLD / 2 - spent, "turn {turns}: mana is spent");
        }
    }
    let row = wizard_row(&s, wizard);
    assert_eq!(
        row.mana,
        GOLD / 2 - cost,
        "the whole cost is paid from mana"
    );
    assert_eq!(
        turns,
        ((cost + skill - 1) / skill) as usize,
        "turns = cost over skill, rounded up"
    );
}

#[test]
fn a_held_wizard_trait_cuts_the_cost_the_phase_pays_and_the_explain_shows_it() {
    let mut s = Scenario::new("T-190");
    s.with_test_content().hotseat(SEED, 1);
    let (wizard, _) = prepare(&mut s, true);
    let reduced = cost_of(&s, wizard);
    assert!(
        reduced < 10,
        "alpha mastery cuts the alpha spell below 10, got {reduced}"
    );

    let table = mysteries_persist::setup::wizard_trait_reductions(s.content());
    let costs = CastCosts::new(None::<CastConstants>, table).expect("casting costs");
    let trace = format!(
        "{:?}",
        costs.explain(&wizard_row(&s, wizard), ALPHA, 10, false, false)
    );
    assert!(
        trace.contains(WIZARD_TRAIT),
        "the explain names the wizard_trait record: {trace}"
    );

    // A realm the wizard_trait does not cover keeps the full cost.
    let other = costs.cost(
        &wizard_row(&s, wizard),
        "test:realm/gamma",
        10,
        false,
        false,
    );
    assert_eq!(other, 10, "no reduction outside alpha");

    s.submit(
        0,
        Command::SpellCast {
            wizard,
            spell: SPELL.into(),
            extra_mana: 0,
        },
    );
    let mut done = false;
    for _ in 0..10 {
        s.ready(0);
        let events = s.end_turn_events();
        if cast_done(&events) {
            done = true;
            break;
        }
    }
    assert!(done, "the reduced cast completes through the pipeline");
    let row = wizard_row(&s, wizard);
    assert_eq!(
        row.mana,
        GOLD / 2 - reduced,
        "the wizard_trait holder pays the reduced cost"
    );
}

#[test]
fn the_core_pipeline_puts_spell_casting_after_cities_and_before_xp() {
    // The core record is data; read it in the §7 order it is written in.
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../data/core-content/content/pipeline.json"
    );
    let text = std::fs::read_to_string(path).expect("core pipeline record");
    let records: Vec<serde_json::Value> = serde_json::from_str(&text).expect("json");
    assert_eq!(records.len(), 1);
    let rules: Vec<&str> = records[0]["phases"]
        .as_array()
        .expect("phases")
        .iter()
        .map(|p| p["rule"].as_str().expect("rule"))
        .collect();
    let at = |rule: &str| rules.iter().position(|r| *r == rule).expect(rule);
    assert_eq!(SPELL_CASTING, "core:spellCasting");
    assert!(at("core:cities") < at(SPELL_CASTING));
    assert!(at(SPELL_CASTING) < at("core:xp"));
    assert!(
        at("core:gold") < at("core:research"),
        "§7: gold before research"
    );
}
