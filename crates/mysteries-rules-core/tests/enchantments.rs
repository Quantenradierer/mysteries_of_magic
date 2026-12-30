//! Enchantment upkeep, cancel and the mana shortfall removal (MAG-14, ECO-13, T-084).

use std::collections::BTreeMap;

use mysteries_core::enchant;
use mysteries_core::state::{Enchantment, GameState, SeatController, TargetRef, WizardWriter};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope};
use mysteries_rules_core::UpkeepContent;
use mysteries_std::ids::{EnchId, SeatId, WizardId};

fn game() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    mysteries_rules_core::install(&mut s);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let values: BTreeMap<String, i64> = [("upkeepGoldDivisor", 50), ("goldCap", 30000)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
    let upkeep = UpkeepContent::new(&values, Vec::new(), Vec::new()).unwrap();
    mysteries_rules_core::install_upkeep_phases(&mut s, upkeep);
    s
}

/// Casts an enchantment on wizard 1 with the given upkeep and returns its ID.
fn cast(s: &mut GameState, upkeep: i64) -> EnchId {
    transact(s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target: TargetRef::Wizard(WizardId(1)),
            caster: WizardId(1),
            record: "test:spell/ward".into(),
            upkeep,
            cost: 0,
        }))
    })
    .unwrap()
    .0
}

fn set_mana(s: &mut GameState, mana: i64) {
    transact(s, |tx| {
        WizardWriter::new(tx, WizardId(1)).set_mana(mana);
        Ok(())
    })
    .unwrap();
}

fn run_upkeep(s: &mut GameState) {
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
}

fn mana(s: &GameState) -> i64 {
    s.wizards.get(&WizardId(1)).unwrap().mana
}

fn cancel(s: &mut GameState, seat: SeatId, id: EnchId) -> Result<(), mysteries_core::Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat,
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::EnchCancel { enchantment: id.0 },
    };
    s.apply_envelope(&env).map(|_| ())
}

#[test]
fn an_enchantment_costs_its_upkeep_each_turn_from_the_reserve() {
    let mut s = game();
    cast(&mut s, 10);
    set_mana(&mut s, 50);
    run_upkeep(&mut s);
    assert_eq!(mana(&s), 40);
    assert_eq!(enchant::mana_upkeep(&s, WizardId(1)), 10);
}

#[test]
fn cancelling_an_own_enchantment_stops_its_upkeep_next_turn() {
    // AT-MAG-14: cancel the caster's enchantment; the next upkeep phase charges nothing.
    let mut s = game();
    let id = cast(&mut s, 10);
    cancel(&mut s, SeatId(0), id).unwrap();
    assert!(s.enchantments.get(&id).is_none());
    set_mana(&mut s, 50);
    run_upkeep(&mut s);
    assert_eq!(mana(&s), 50);
}

#[test]
fn another_seats_cancel_is_refused_and_changes_nothing() {
    let mut s = game();
    let id = cast(&mut s, 10);
    let before = s.hash();
    assert!(cancel(&mut s, SeatId(1), id).is_err());
    assert!(s.enchantments.get(&id).is_some());
    assert_eq!(s.hash(), before);
}

#[test]
fn a_mana_shortfall_removes_the_newest_enchantments_until_the_rest_is_covered() {
    // Reserve 15, two enchantments of 10: the newer one goes, the older one (10) fits.
    let mut s = game();
    let older = cast(&mut s, 10);
    let newer = cast(&mut s, 10);
    set_mana(&mut s, 15);
    run_upkeep(&mut s);
    assert!(s.enchantments.get(&newer).is_none());
    assert!(s.enchantments.get(&older).is_some());
    assert_eq!(mana(&s), 5);
}

#[test]
fn a_shortfall_that_removes_the_only_enchantment_keeps_the_reserve_whole() {
    // Upkeep 30 against a reserve of 10: the one enchantment goes and nothing is charged.
    let mut s = game();
    let id = cast(&mut s, 30);
    set_mana(&mut s, 10);
    run_upkeep(&mut s);
    assert!(s.enchantments.get(&id).is_none());
    assert_eq!(mana(&s), 10);
}

fn water_game() -> (GameState, mysteries_std::ids::UnitId) {
    use mysteries_core::state::{Components, Unit};
    use mysteries_map::{
        path::{CostTable, IMPASSABLE},
        LayerKey, TileRef,
    };
    use mysteries_std::value::Value;

    let mut s = game();
    s.apply(&Command::SetSeat {
        seat: SeatId(1),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(1) }).unwrap();
    // Tile (1, 1) is Ocean (terrain = 1).
    let idx = s
        .map
        .index(TileRef {
            plane: 0,
            x: 1,
            y: 1,
        })
        .unwrap();
    s.map.write(LayerKey::Terrain, idx, 1).unwrap();

    let mut costs = CostTable::default();
    costs.set("walking", 0, 2);
    costs.set("walking", 1, IMPASSABLE);
    costs.set("sailing", 0, IMPASSABLE);
    costs.set("sailing", 1, 2);
    costs.set("swimming", 0, 2);
    costs.set("swimming", 1, 2);
    costs.set("flying", 0, 2);
    costs.set("flying", 1, 2);

    let rs = s.ruleset_mut();
    rs.move_costs = costs;
    rs.enchant_rules.insert(
        String::from("core:spell/water-walking"),
        vec![(String::from("unit:swimming"), 1)],
    );
    rs.enchant_rules.insert(
        String::from("core:spell/flight"),
        vec![(String::from("unit:flying"), 1)],
    );
    rs.enchant_rules.insert(
        String::from("core:spell/wind-walking"),
        vec![(String::from("unit:windWalking"), 1)],
    );

    let (unit, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(String::from("core:unit/plane"), Value::Int(0));
        Ok(tx.create_unit(Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 2,
        }))
    })
    .unwrap();
    (s, unit)
}

fn cast_on_unit(
    s: &mut GameState,
    wizard: WizardId,
    unit: mysteries_std::ids::UnitId,
    record: &str,
    upkeep: i64,
    cost: i64,
) -> EnchId {
    transact(s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            record: record.into(),
            caster: wizard,
            target: TargetRef::Unit(unit),
            upkeep,
            cost,
        }))
    })
    .unwrap()
    .0
}

#[test]
fn cancelling_water_walking_on_ocean_drowns_land_unit() {
    let (mut s, unit) = water_game();
    let ench = cast_on_unit(
        &mut s,
        WizardId(1),
        unit,
        "core:spell/water-walking",
        1,
        30,
    );
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::EnchCancel {
            enchantment: ench.0,
        },
    };
    let outcome = s.apply_envelope(&env).unwrap();
    assert!(s.enchantments.get(&ench).is_none());
    assert!(
        s.units.get(&unit).is_none(),
        "unit on Ocean must drown when Water Walking is cancelled"
    );
    assert!(outcome.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::EnchantmentRemoved { enchantment, .. } if enchantment == ench.0
    )));
    assert!(outcome.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::UnitDisbanded { unit: u, shortfall: false, .. } if u == unit.0
    )));
}

#[test]
fn upkeep_disbanding_flight_on_ocean_drowns_land_unit() {
    let (mut s, unit) = water_game();
    let ench = cast_on_unit(&mut s, WizardId(1), unit, "core:spell/flight", 10, 40);
    set_mana(&mut s, 0);
    run_upkeep(&mut s);
    assert!(s.enchantments.get(&ench).is_none());
    assert!(
        s.units.get(&unit).is_none(),
        "unit on Ocean must drown when Flight is disbanded for mana shortfall"
    );
}

#[test]
fn dispelling_wind_walking_on_ocean_drowns_supported_stack() {
    let (mut s, unit1) = water_game();
    s.ruleset_mut().max_stack = 9;
    let (unit2, _) = transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            String::from("core:unit/plane"),
            mysteries_std::value::Value::Int(0),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 2,
        }))
    })
    .unwrap();
    let ench = cast_on_unit(
        &mut s,
        WizardId(1),
        unit1,
        "core:spell/wind-walking",
        5,
        0,
    );
    transact(&mut s, |tx| {
        WizardWriter::new(tx, WizardId(2)).set_mana(100);
        Ok(())
    })
    .unwrap();
    // Cost 0 => 100% dispel chance.
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(1),
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Dispel {
            enchantment: ench.0,
            strength: 50,
            factor: 1,
            mana: 50,
        },
    };
    let outcome = s.apply_envelope(&env).unwrap();
    assert!(s.enchantments.get(&ench).is_none());
    assert!(s.units.get(&unit1).is_none(), "caster unit must drown");
    assert!(
        s.units.get(&unit2).is_none(),
        "stackmate supported only by Wind Walking must also drown"
    );
    let disbanded_count = outcome
        .events
        .iter()
        .filter(|e| matches!(e.kind, mysteries_core::EventKind::UnitDisbanded { .. }))
        .count();
    assert_eq!(disbanded_count, 2);
}

#[test]
fn moving_wind_walking_unit_off_ocean_drowns_unsupported_stackmate() {
    let (mut s, unit1) = water_game();
    s.ruleset_mut().max_stack = 9;
    // Make tile (2, 1) passable land so unit1 can fly/walk onto it.
    let dest_idx = s
        .map
        .index(mysteries_map::TileRef {
            plane: 0,
            x: 2,
            y: 1,
        })
        .unwrap();
    s.map
        .write(mysteries_map::LayerKey::Terrain, dest_idx, 0)
        .unwrap();
    let (unit2, _) = transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            String::from("core:unit/plane"),
            mysteries_std::value::Value::Int(0),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 2,
        }))
    })
    .unwrap();
    cast_on_unit(
        &mut s,
        WizardId(1),
        unit1,
        "core:spell/wind-walking",
        5,
        0,
    );

    let outcome = s
        .apply_envelope(&CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::UnitMove {
                units: vec![unit1.0],
                path: vec![
                    mysteries_map::TileRef {
                        plane: 0,
                        x: 1,
                        y: 1,
                    },
                    mysteries_map::TileRef {
                        plane: 0,
                        x: 2,
                        y: 1,
                    },
                ],
            },
        })
        .unwrap();
    assert!(s.units.get(&unit1).is_some(), "wind walker moves away");
    assert!(
        s.units.get(&unit2).is_none(),
        "unsupported stackmate left on ocean must drown"
    );
    assert!(outcome.events.iter().any(|e| matches!(
        e.kind,
        mysteries_core::EventKind::UnitDisbanded { unit, .. } if unit == unit2.0
    )));
}

#[test]
fn disbanding_wind_walking_unit_on_ocean_drowns_unsupported_stackmate() {
    let (mut s, unit1) = water_game();
    s.ruleset_mut().max_stack = 9;
    let (unit2, _) = transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            String::from("core:unit/plane"),
            mysteries_std::value::Value::Int(0),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 2,
        }))
    })
    .unwrap();
    cast_on_unit(
        &mut s,
        WizardId(1),
        unit1,
        "core:spell/wind-walking",
        5,
        0,
    );

    let outcome = s
        .apply_envelope(&CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd: Command::UnitDisband {
                units: vec![unit1.0],
            },
        })
        .unwrap();
    assert!(s.units.get(&unit1).is_none());
    assert!(
        s.units.get(&unit2).is_none(),
        "unsupported stackmate left on ocean after disband must drown"
    );
    let disbanded_count = outcome
        .events
        .iter()
        .filter(|e| matches!(e.kind, mysteries_core::EventKind::UnitDisbanded { .. }))
        .count();
    assert_eq!(disbanded_count, 2);
}

#[test]
fn losing_wind_walking_unit_in_ocean_battle_drowns_unsupported_stackmate() {
    let (mut s, unit1) = water_game();
    s.ruleset_mut().max_stack = 9;
    let (unit2, _) = transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            String::from("core:unit/plane"),
            mysteries_std::value::Value::Int(0),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 1,
            y: 1,
            c,
            owner: Some(WizardId(1)),
            moves_left: 2,
        }))
    })
    .unwrap();
    let (enemy, _) = transact(&mut s, |tx| {
        let mut c = mysteries_core::state::Components::new();
        c.insert(
            String::from("core:unit/plane"),
            mysteries_std::value::Value::Int(0),
        );
        Ok(tx.create_unit(mysteries_core::state::Unit {
            x: 2,
            y: 1,
            c,
            owner: Some(WizardId(2)),
            moves_left: 2,
        }))
    })
    .unwrap();
    cast_on_unit(
        &mut s,
        WizardId(1),
        unit1,
        "core:spell/wind-walking",
        5,
        0,
    );

    mysteries_rules_core::install(&mut s);
    s.ruleset_mut().battle_width = 21;
    s.ruleset_mut().battle_height = 22;
    let site = mysteries_map::TileRef {
        plane: 0,
        x: 1,
        y: 1,
    };
    let (battle_id, _) = transact(&mut s, |tx| {
        for (uid, melee) in [(unit1, 0), (unit2, 90), (enemy, 0)] {
            let mut w = mysteries_core::state::UnitWriter::new(tx, uid);
            w.set_component(
                mysteries_core::battle::FIGURES_KEY.into(),
                mysteries_std::value::Value::Int(1),
            );
            w.set_component(
                mysteries_core::battle::HITS_KEY.into(),
                mysteries_std::value::Value::Int(1),
            );
            w.set_component(
                mysteries_core::battle::MELEE_KEY.into(),
                mysteries_std::value::Value::Int(melee),
            );
            w.set_component(
                mysteries_core::battle::DEFENCE_KEY.into(),
                mysteries_std::value::Value::Int(0),
            );
        }
        mysteries_core::battle::start(
            tx,
            site,
            mysteries_core::state::BattleKind::Field,
            (Some(WizardId(1)), vec![unit1, unit2]),
            (Some(WizardId(2)), vec![enemy]),
        )?;
        let battle_id = *tx.state().battles.iter().next().unwrap().0;
        let mut combatants = tx
            .state()
            .battles
            .get(&battle_id)
            .unwrap()
            .combatants
            .clone();
        if let Some(c1) = combatants.get_mut(&unit1) {
            c1.figures = 0;
        }
        let enemy_at = combatants[&enemy].at;
        if let Some(c2) = combatants.get_mut(&unit2) {
            c2.at = mysteries_combat::Cell {
                x: enemy_at.x,
                y: enemy_at.y + 1,
            };
        }
        mysteries_core::state::BattleWriter::new(tx, battle_id).set_combatants(combatants);
        Ok::<_, mysteries_core::Reject>(battle_id)
    })
    .unwrap();
    crate::common::act(
        &mut s,
        0,
        battle_id,
        mysteries_combat::Act::Melee {
            unit: unit2.0,
            target: enemy.0,
        },
    )
    .unwrap();

    assert!(s.units.get(&unit1).is_none(), "fallen wind walker removed");
    assert!(
        s.units.get(&unit2).is_none(),
        "surviving non-flying stackmate on ocean must drown when wind walker dies in battle"
    );
}
