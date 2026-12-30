//! The historian record (WIN-07, T-260a): the `core:history` phase stores each wizard's
//! power-related stats per turn, sparsely, in the accumulators.

use std::collections::BTreeMap;

use mysteries_core::state::{SeatController, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::history::{self, HISTORY};
use mysteries_rules_core::phase::CityContent;
use mysteries_std::ids::{SeatId, WizardId};

const WIZARD: WizardId = WizardId(1);

/// The city phases need content; these are the test content's numbers.
fn city_content() -> CityContent {
    let values: BTreeMap<String, i64> = [
        ("farmerFood", 2),
        ("citizenFood", 1),
        ("unitFood", 1),
        ("maxCitySize", 25),
        ("growthScale", 10),
        ("growthRoomDivisor", 2),
        ("workerProduction", 2),
        ("farmerProductionTenths", 5),
        ("defaultTaxHalfGold", 2),
        ("tradeGoodsGoldPct", 50),
        ("growthThreshold", 100),
        ("starvationScale", 5),
        ("catchmentRadius", 2),
        ("catchmentCornersCut", 1),
        ("catchmentExcludedFlags", 4),
        ("taxUnrest0", 0),
        ("taxUnrest1", 10),
        ("taxUnrest2", 20),
        ("taxUnrest3", 30),
        ("taxUnrest4", 45),
        ("taxUnrest5", 60),
        ("taxUnrest6", 75),
        ("rebelRounding", 0),
        ("outpostCityHouses", 10),
        ("outpostGrowthDie", 3),
        ("outpostShrinkChance", 5),
        ("outpostStreamOfLife", 10),
        ("outpostGaiasBlessing", 20),
        ("outpostChaosRift", 10),
        ("outpostFamine", 10),
        ("outpostPestilence", 10),
        ("outpostEvilPresence", 5),
        ("outpostShrinkDie", 2),
        ("unitTableLimit", 1000),
        ("unitRefuseHuman", 980),
        ("unitRefuseAi", 950),
    ]
    .into_iter()
    .map(|(k, v)| (k.to_string(), v))
    .collect();
    let landscape = Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    };
    CityContent::new(&values, Vec::new(), landscape).unwrap()
}

/// Seat 0 with wizard 1 and the base ruleset, the city phases and the historian installed.
fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    mysteries_rules_core::install_city_phases(&mut s, city_content());
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn run_history(s: &mut GameState) {
    s.apply(&Command::SysPhase {
        phase: HISTORY.into(),
        rule: HISTORY.into(),
    })
    .unwrap();
}

fn set_stocks(s: &mut GameState, mana: i64, research: i64, skill: i64) {
    transact(s, |tx| {
        let mut w = WizardWriter::new(tx, WIZARD);
        w.set_mana(mana);
        w.set_research(research);
        w.set_skill_points(skill);
        Ok(())
    })
    .unwrap();
}

#[test]
fn the_history_phase_records_each_wizards_stats_for_the_turn() {
    let mut s = game();
    set_stocks(&mut s, 12, 7, 3);
    let turn = s.meta().turn;
    run_history(&mut s);
    assert_eq!(
        history::recorded(&s, history::MANA_FIELD, WIZARD, turn),
        Some(12)
    );
    assert_eq!(
        history::recorded(&s, history::RESEARCH_FIELD, WIZARD, turn),
        Some(7)
    );
    assert_eq!(
        history::recorded(&s, history::SKILL_FIELD, WIZARD, turn),
        Some(3)
    );
    // With no city and no node the wizard makes no power this turn.
    assert_eq!(
        history::recorded(&s, history::POWER_FIELD, WIZARD, turn),
        Some(0)
    );
}

#[test]
fn each_turn_keeps_its_own_record() {
    let mut s = game();
    set_stocks(&mut s, 1, 0, 0);
    let first = s.meta().turn;
    run_history(&mut s);
    set_stocks(&mut s, 5, 0, 0);
    transact(&mut s, |tx| {
        mysteries_core::state::MetaWriter::new(tx, ()).set_turn(first + 1);
        Ok(())
    })
    .unwrap();
    run_history(&mut s);
    assert_eq!(
        history::recorded(&s, history::MANA_FIELD, WIZARD, first),
        Some(1)
    );
    assert_eq!(
        history::recorded(&s, history::MANA_FIELD, WIZARD, first + 1),
        Some(5)
    );
}

#[test]
fn a_save_without_the_record_reads_as_no_history() {
    let s = game();
    assert_eq!(
        history::recorded(&s, history::MANA_FIELD, WIZARD, s.meta().turn),
        None
    );
}

#[test]
fn the_record_is_sparse_and_only_adds_keys() {
    let mut s = game();
    let before = s.meta().accumulators.clone();
    run_history(&mut s);
    let after = &s.meta().accumulators;
    for (k, v) in &before {
        assert_eq!(after.get(k), Some(v), "{k} is unchanged");
    }
    assert!(after
        .keys()
        .all(|k| before.contains_key(k) || k.starts_with(history::HISTORY_PREFIX)));
}
