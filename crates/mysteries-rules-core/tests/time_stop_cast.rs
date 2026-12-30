//! T-198: Time Stop cast through the spell catalogue. A completed cast of the Time Stop record
//! creates its turn-skip enchantment on the world, with the ruleset's upkeep, and the rivals are
//! skipped from then on (SYS-07, MAG-09).

use mysteries_core::state::TargetRef;
use mysteries_core::state::{GameState, SeatController, WizardWriter};
use mysteries_core::targeting::TargetRule;
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Reject};
use mysteries_rules_core::overland::{self, spell_casting_phase, CastCosts};
use mysteries_rules_core::spells::{RankRow, Rarity, SpellCatalogue, SpellContent, SpellSpec};
use mysteries_rules_core::turn_skip::{skipper, skips, TIME_STOP, TIME_STOP_MANA_PER_TURN};
use mysteries_std::ids::{SeatId, WizardId};

const CASTER: u32 = 1;
const RIVAL: WizardId = WizardId(2);
const TIME_STOP_COST: i64 = 10;

fn catalogue() -> SpellCatalogue {
    SpellCatalogue::new(SpellContent {
        spells: vec![SpellSpec {
            category: String::new(),
            id: TIME_STOP.into(),
            realm: "core:realm/time".into(),
            rarity: Rarity::Rare,
            research_cost: Some(20),
            overland_cost: Some(TIME_STOP_COST),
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
    for (seat, _) in [(SeatId(0), 1), (SeatId(1), 2)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    transact(&mut s, |tx| {
        let mut w = WizardWriter::new(tx, WizardId(CASTER));
        w.set_skill_points(mysteries_core::magic::points_for_skill(20));
        w.set_mana(100);
        w.set_known([TIME_STOP.to_string()].into_iter().collect());
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

#[test]
fn a_completed_time_stop_cast_creates_the_skip_with_the_content_upkeep() {
    let mut s = game();
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: TIME_STOP.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    transact(&mut s, |tx| {
        spell_casting_phase(tx, &cat, &CastCosts::plain())
    })
    .unwrap();

    assert_eq!(skipper(&s), Some(WizardId(CASTER)));
    assert!(skips(&s, RIVAL));
    assert!(!skips(&s, WizardId(CASTER)));
    let row = s
        .enchantments
        .iter()
        .find(|(_, e)| e.record == TIME_STOP)
        .map(|(_, e)| e.clone())
        .unwrap();
    assert_eq!(row.target, TargetRef::World);
    assert_eq!(row.upkeep, TIME_STOP_MANA_PER_TURN);
    assert_eq!(row.cost, TIME_STOP_COST);
    // The cast spent its cost from the caster's mana.
    assert_eq!(
        s.wizards.get(&WizardId(CASTER)).unwrap().mana,
        100 - TIME_STOP_COST
    );
}

/// T-220: the enchantment a completed cast creates reaches the effect index, under the record's
/// effects from the catalogue (the enchant family wiring of spell completion).
#[test]
fn a_completed_time_stop_cast_reaches_the_effect_index() {
    use mysteries_rules::{ContentId, Holder, StatId};
    use mysteries_rules_core::enchant_effects::{global_modifier, index, Catalogue};

    let mut s = game();
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: TIME_STOP.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    transact(&mut s, |tx| {
        spell_casting_phase(tx, &cat, &CastCosts::plain())
    })
    .unwrap();

    let mut effects = Catalogue::new();
    effects.insert(
        TIME_STOP,
        vec![global_modifier(ContentId(900), StatId(1), 5)],
    );
    let idx = index(&s, &effects);
    let found = idx.modifiers(StatId(1), Holder::World, &[]).unwrap();
    assert!(
        !found.is_empty(),
        "the world holder sees the cast enchantment"
    );
}

/// T-220: while Time Stop is live, a rival unit keeps its Done or Wait order through turn start,
/// and the caster's own unit loses it as usual.
#[test]
fn time_stop_keeps_rival_unit_done_and_wait_flags() {
    use mysteries_core::units::turn_order;
    use mysteries_core::units::Order;
    use mysteries_std::ids::UnitId;

    for order in [Order::Done, Order::Wait] {
        let mut s = game();
        cast_time_stop(&mut s);
        let mine = spawn_for(&mut s, SeatId(0), 3, 3);
        let theirs = spawn_for(&mut s, SeatId(1), 5, 5);
        for unit in [mine, theirs] {
            let seat = if unit == mine { SeatId(0) } else { SeatId(1) };
            let env = CommandEnvelope {
                seq: 0,
                seat,
                turn: s.meta().turn,
                client_ref: None,
                cmd: Command::UnitOrder {
                    units: vec![unit],
                    order: order.clone(),
                },
            };
            s.apply_envelope(&env).unwrap();
        }
        run_phase(&mut s, mysteries_rules_core::phase::TURN_START);
        assert_eq!(turn_order(&s, UnitId(theirs)), Some(order.clone()));
        assert_eq!(turn_order(&s, UnitId(mine)), None);
    }
}

fn cast_time_stop(s: &mut GameState) {
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: TIME_STOP.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = catalogue();
    transact(s, |tx| spell_casting_phase(tx, &cat, &CastCosts::plain())).unwrap();
}

fn spawn_for(s: &mut GameState, seat: SeatId, x: u16, y: u16) -> u32 {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Spawn { x, y },
    };
    match s.apply_envelope(&env).unwrap().events[0].kind {
        mysteries_core::EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

fn run_phase(s: &mut GameState, phase: &str) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: phase.into(),
            rule: phase.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

#[test]
fn global_time_stop_creates_single_world_enchantment() {
    let mut s = game();
    s.apply(&Command::SpellCast {
        wizard: CASTER,
        spell: TIME_STOP.into(),
        extra_mana: 0,
    })
    .unwrap();
    let cat = SpellCatalogue::new(SpellContent {
        spells: vec![SpellSpec {
            category: String::new(),
            id: TIME_STOP.into(),
            realm: "core:realm/sorcery".into(),
            rarity: Rarity::Rare,
            research_cost: Some(20),
            overland_cost: Some(TIME_STOP_COST),
            target: None::<TargetRule>,
            global: true,
            enchantment: true,
            upkeep: Some(TIME_STOP_MANA_PER_TURN),
        }],
        rows: vec![RankRow {
            books: 1,
            counts: [4, 0, 0, 0],
            starts: [0; 4],
        }],
    })
    .unwrap();
    transact(&mut s, |tx| {
        spell_casting_phase(tx, &cat, &CastCosts::plain())
    })
    .unwrap();
    let count = s
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::World && e.record == TIME_STOP)
        .count();
    assert_eq!(count, 1, "global Time Stop must not create duplicate rows");
}
