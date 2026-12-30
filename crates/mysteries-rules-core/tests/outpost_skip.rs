//! T-084e: while Time Stop is live, the rivals' outposts do not grow (CTY-02, SYS-07). The caster's
//! outposts still grow, and with no Time Stop the rival's outpost grows too. Owner-less outposts
//! are never skipped.

use std::collections::BTreeMap;

use mysteries_core::state::{
    City, Components, Enchantment, GameState, SeatController, TargetRef, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, Tx};
use mysteries_rules_core::catchment::Landscape;
use mysteries_rules_core::phase::{CityContent, OUTPOSTS};
use mysteries_rules_core::setup::POPULATION;
use mysteries_rules_core::turn_skip::TIME_STOP;
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const CASTER: WizardId = WizardId(1);
const RIVAL: WizardId = WizardId(2);
const HOUSES: &str = "core:component/houses";

fn values() -> BTreeMap<String, i64> {
    [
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
    .collect()
}

/// Every square is terrain 0 at 1.5 food, so the outposts have a real growth chance.
fn landscape() -> Landscape {
    Landscape {
        food_tenths: [(0u8, 15i64)].into_iter().collect(),
        ..Default::default()
    }
}

fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.ruleset_mut().city_keys.houses = HOUSES.into();
    let content = CityContent::new(&values(), Vec::new(), landscape()).unwrap();
    mysteries_rules_core::install_city_phases(&mut s, content);
    for seat in [SeatId(0), SeatId(1)] {
        s.apply(&Command::SetSeat {
            seat,
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat }).unwrap();
    }
    s
}

/// An outpost of `owner` (none when `None`) at (x, y) with 5 houses and no population.
fn outpost(s: &mut GameState, x: u16, y: u16, owner: Option<WizardId>) -> u32 {
    transact(s, |tx: &mut Tx| {
        let mut c = Components::new();
        if let Some(owner) = owner {
            c.insert(OWNER.into(), Value::Int(i64::from(owner.0)));
        }
        c.insert(HOUSES.into(), Value::Int(5));
        Ok(tx.create_city(City { x, y, c }))
    })
    .unwrap()
    .0
}

fn houses(s: &GameState, id: u32) -> Option<i64> {
    let city = s.cities.get(&mysteries_std::ids::CityId(id))?;
    assert!(!city.c.contains_key(POPULATION));
    match city.c.get(HOUSES) {
        Some(Value::Int(n)) => Some(*n),
        _ => None,
    }
}

fn run_outposts(s: &mut GameState) {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::SysPhase {
            phase: OUTPOSTS.into(),
            rule: OUTPOSTS.into(),
        },
    };
    s.apply_envelope(&env).unwrap();
}

fn time_stop(s: &mut GameState) {
    transact(s, |tx| {
        tx.create_enchantment(Enchantment {
            target: TargetRef::World,
            caster: CASTER,
            record: TIME_STOP.into(),
            upkeep: 0,
            cost: 0,
        });
        Ok(())
    })
    .unwrap();
}

#[test]
fn a_rival_outpost_does_not_grow_while_time_stop_is_live() {
    let mut s = game();
    time_stop(&mut s);
    let rival = outpost(&mut s, 3, 3, Some(RIVAL));
    let mine = outpost(&mut s, 9, 9, Some(CASTER));
    let mut mine_changed = false;
    for _ in 0..20 {
        run_outposts(&mut s);
        assert_eq!(houses(&s, rival), Some(5), "the rival outpost is skipped");
        mine_changed |= houses(&s, mine) != Some(5);
    }
    assert!(mine_changed, "the caster's outpost still changes");
}

#[test]
fn a_rival_outpost_changes_once_time_stop_is_gone() {
    // Control: the same rival outpost, with no Time Stop, does change within 20 turns.
    let mut s = game();
    let rival = outpost(&mut s, 3, 3, Some(RIVAL));
    let changed = (0..20).any(|_| {
        run_outposts(&mut s);
        houses(&s, rival) != Some(5)
    });
    assert!(
        changed,
        "without Time Stop the rival outpost grows or shrinks"
    );
}

#[test]
fn an_owner_less_outpost_is_not_skipped_by_time_stop() {
    let mut s = game();
    time_stop(&mut s);
    let neutral = outpost(&mut s, 3, 3, None);
    let changed = (0..20).any(|_| {
        run_outposts(&mut s);
        houses(&s, neutral) != Some(5)
    });
    assert!(changed, "a neutral outpost is not a rival's, so it changes");
}
