//! T-510: an overland cast passes `spell.beforeCast`, so a rival's Suppress Magic stops it (MAG-16).
//! The mana stays spent, no effect is made, and a public `spell.countered` event is raised.

use mysteries_core::state::{GameState, SeatController, TargetRef, WizardWriter};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, Reject};
use mysteries_rules_core::defense::cast_global;
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_rules_core::turn_skip::TIME_STOP;
use mysteries_std::ids::{SeatId, WizardId};

const CASTER: WizardId = WizardId(1);
const RIVAL: WizardId = WizardId(2);
const COST: i64 = 10;
const SUPPRESS: &str = "test:spell/suppress-magic";
/// Far above any cost, so the strong dispel always lands (`chance_percent` is near 100).
const STRONG: i64 = 1_000_000;

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![SpellSpec {
            category: String::new(),
            id: TIME_STOP.into(),
            realm: "core:realm/time".into(),
            rarity: Rarity::Rare,
            research_cost: Some(20),
            overland_cost: Some(COST),
            target: None::<TargetRule>,
            global: false,
            enchantment: false,
            upkeep: None,
        }],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap()
}

fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    overland::install(&mut s, catalogue(), CastCosts::plain());
    s.ruleset_mut().suppress_magic_record = SUPPRESS.into();
    s.ruleset_mut().suppress_magic_strength = STRONG;
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, CASTER);
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known([TIME_STOP.to_string()].into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn cast_suppress(s: &mut GameState, caster: WizardId) {
    transact(s, |tx| cast_global(tx, caster, SUPPRESS, 0, 0)).unwrap();
}

fn cast_time_stop(s: &mut GameState) -> Vec<EventKind> {
    s.apply(&Command::SpellCast {
        wizard: CASTER.0,
        spell: TIME_STOP.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    let (events, _) = transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
    events.into_iter().map(|(kind, _)| kind).collect()
}

#[test]
fn a_rival_suppress_magic_stops_a_completed_cast() {
    let mut s = game();
    cast_suppress(&mut s, RIVAL);

    let events = cast_time_stop(&mut s);

    assert!(events.iter().any(|e| matches!(
        e,
        EventKind::SpellCountered { wizard: 1, spell, .. } if spell == TIME_STOP
    )));
    assert!(!events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCastDone { .. })));
    // No effect: the Time Stop row was not created, only the rival's Suppress Magic exists.
    assert!(!s.enchantments.iter().any(|(_, e)| e.record == TIME_STOP));
    let w = s.wizards.get(&CASTER).unwrap();
    assert_eq!(w.casting, None);
    // The mana is spent all the same.
    assert_eq!(w.mana, 100 - COST);
}

#[test]
fn the_casters_own_suppress_magic_does_not_stop_it() {
    let mut s = game();
    cast_suppress(&mut s, CASTER);

    let events = cast_time_stop(&mut s);

    assert!(!events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCountered { .. })));
    assert!(events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCastDone { .. })));
    assert!(s
        .enchantments
        .iter()
        .any(|(_, e)| e.record == TIME_STOP && e.target == TargetRef::World));
}

#[test]
fn without_a_suppress_record_in_content_nothing_is_countered() {
    let mut s = game();
    s.ruleset_mut().suppress_magic_record = String::new();
    cast_suppress(&mut s, RIVAL);

    let events = cast_time_stop(&mut s);

    assert!(events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCastDone { .. })));
}

/// T-531: the ruleset `install` builds carries the core record and strength, so a rival's
/// Suppress Magic stops a spell with no test wiring. Strength 500 against a cost-10 spell stops
/// 98% of casts; the seed here fixes the draw.
#[test]
fn the_installed_ruleset_stops_a_rival_spell() {
    let mut s = game();
    s.ruleset_mut().suppress_magic_record = String::new();
    s.ruleset_mut().suppress_magic_strength = 0;
    mysteries_rules_core::install(&mut s);
    assert_eq!(
        s.ruleset().suppress_magic_record,
        "core:spell/suppress-magic"
    );
    assert_eq!(s.ruleset().suppress_magic_strength, 500);
    transact(&mut s, |tx| {
        cast_global(tx, RIVAL, "core:spell/suppress-magic", 0, 0)
    })
    .unwrap();

    let events = cast_time_stop(&mut s);

    assert!(events
        .iter()
        .any(|e| matches!(e, EventKind::SpellCountered { .. })));
}
