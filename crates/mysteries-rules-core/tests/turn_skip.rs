//! Turn-skip global enchantment: Time Stop skips the rivals' phases and costs its caster
//! 200 mana a turn until the reserve runs out (SYS-07, AT-SYS-05 mechanic form, T-084b).

use std::collections::BTreeMap;

use mysteries_core::state::{Enchantment, GameState, SeatController, TargetRef, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope};
use mysteries_rules_core::turn_skip::TIME_STOP;
use mysteries_rules_core::UpkeepContent;
use mysteries_std::ids::{EnchId, SeatId, WizardId};

const CASTER: WizardId = WizardId(1);
const RIVAL: WizardId = WizardId(2);

fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    let values: BTreeMap<String, i64> = [("upkeepGoldDivisor", 50), ("goldCap", 30000)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
    let upkeep = UpkeepContent::new(&values, Vec::new(), Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    s
}

fn cast(s: &mut GameState, caster: WizardId, record: &str, upkeep: i64) -> EnchId {
    transact(s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(caster),
            caster,
            record: record.into(),
            upkeep,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

fn set_mana(s: &mut GameState, wizard: WizardId, mana: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, wizard).set_mana(mana);
        Ok(())
    })
    .unwrap();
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

/// One turn: the upkeep phase, then the turn-start phase that moves the counter on.
fn run_turn(s: &mut GameState) {
    run_phase(s, mysteries_rules_core::upkeep::UPKEEP);
    run_phase(s, mysteries_rules_core::phase::TURN_START);
}

fn mana(s: &GameState, wizard: WizardId) -> i64 {
    s.wizards.get(&wizard).unwrap().mana
}

#[test]
fn time_stop_costs_200_a_turn_then_ends_while_rivals_are_skipped() {
    // AT-SYS-05 mechanic: mana 500, Time Stop 200 a turn => 300, 100, then it ends.
    let mut s = game();
    let time_stop = cast(&mut s, CASTER, TIME_STOP, 200);
    // The rival has an enchantment of its own; while skipped it pays nothing.
    cast(&mut s, RIVAL, "test:spell/ward", 10);
    set_mana(&mut s, CASTER, 500);
    set_mana(&mut s, RIVAL, 100);
    let turn0 = s.meta().turn;

    run_turn(&mut s);
    assert_eq!(mana(&s, CASTER), 300);
    assert_eq!(mana(&s, RIVAL), 100, "rival's upkeep is skipped");
    assert_eq!(s.meta().turn, turn0 + 1, "the turn counter still advances");

    run_turn(&mut s);
    assert_eq!(mana(&s, CASTER), 100);
    assert_eq!(mana(&s, RIVAL), 100);
    assert_eq!(s.meta().turn, turn0 + 2);

    // 200 is due against 100: the shortfall ends Time Stop and nothing is charged.
    run_turn(&mut s);
    assert!(s.enchantments.get(&time_stop).is_none());
    assert_eq!(mana(&s, CASTER), 100);
    assert_eq!(s.meta().turn, turn0 + 3);

    // With Time Stop gone the rival is processed again: its 10 mana upkeep is paid.
    run_turn(&mut s);
    assert_eq!(mana(&s, RIVAL), 90);
}

#[test]
fn the_caster_keeps_its_own_turn_while_its_time_stop_is_live() {
    // The caster's other enchantment still costs its upkeep; only the rivals are skipped.
    let mut s = game();
    cast(&mut s, CASTER, TIME_STOP, 200);
    cast(&mut s, CASTER, "test:spell/ward", 10);
    set_mana(&mut s, CASTER, 500);
    run_turn(&mut s);
    assert_eq!(mana(&s, CASTER), 290);
}

/// Spawns a unit for `seat` at (x, y) and returns its ID (T-084c).
fn spawn_for(s: &mut GameState, seat: SeatId, x: u16, y: u16) -> u32 {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Spawn { x, y },
    };
    let out = s.apply_envelope(&env).unwrap();
    match out.events[0].kind {
        mysteries_core::EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

fn moves_left(s: &GameState, unit: u32) -> u16 {
    s.units
        .get(&mysteries_std::ids::UnitId(unit))
        .unwrap()
        .moves_left
}

#[test]
fn time_stop_keeps_rival_unit_points_at_turn_start() {
    // T-084c: rival units do not refill points while Time Stop is live; the caster's do.
    let mut s = game();
    s.ruleset_mut().move_points = 2;
    cast(&mut s, CASTER, TIME_STOP, 200);
    set_mana(&mut s, CASTER, 500);
    let mine = spawn_for(&mut s, SeatId(0), 3, 3);
    let theirs = spawn_for(&mut s, SeatId(1), 5, 5);
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(mine))
            .set_moves_left(0);
        mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(theirs))
            .set_moves_left(0);
        Ok(())
    })
    .unwrap();

    run_phase(&mut s, mysteries_rules_core::phase::TURN_START);
    assert!(moves_left(&s, mine) > 0, "the caster's unit refills");
    assert_eq!(
        moves_left(&s, theirs),
        0,
        "the rival's unit keeps its points"
    );
}
