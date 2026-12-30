//! T-051: a city under battle takes no city commands until the battle ends, as an
//! engaged unit takes no unit commands. A refusal changes nothing.

use crate::common::{run, set_build};
use mysteries_combat::Field;
use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::{
    Battle, BattleKind, BattleSide, City, Components, SeatController, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_map::TileRef;
use mysteries_std::ids::SeatId;
use mysteries_std::value::Value;

/// Seat 0 with wizard 1, and city 1 owned by that wizard at (3, 4).
fn game() -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    *s.ruleset_mut() = Ruleset {
        battle_width: 21,
        battle_height: 21,
        ..Ruleset::default()
    };
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(1));
        Ok::<u32, Reject>(tx.create_city(City { x: 3, y: 4, c }))
    })
    .unwrap();
    (s, city)
}

fn battle_at(s: &mut GameState, x: u16, y: u16) -> u32 {
    let (id, _) = transact(s, |tx| {
        let battle = Battle {
            site: TileRef { plane: 0, x, y },
            kind: BattleKind::City,
            turn: 1,
            active: 0,
            sides: [
                BattleSide {
                    wizard: None,
                    units: vec![],
                    cast_turn: 0,
                },
                BattleSide {
                    wizard: None,
                    units: vec![],
                    cast_turn: 0,
                },
            ],
            field: Field::uniform(21, 21, 0),
            combatants: Default::default(),
        };
        Ok::<mysteries_std::ids::BattleId, Reject>(tx.create_battle(battle))
    })
    .unwrap();
    id.0
}

#[test]
fn a_city_under_battle_takes_no_city_commands_until_the_battle_ends() {
    let (mut s, city) = game();
    let battle = battle_at(&mut s, 3, 4);

    let refused = run(&mut s, 0, set_build(city, "test:building/sawmill"));
    assert_eq!(refused.err(), Some(Reject::Engaged(city)));

    s.battles.remove(&mysteries_std::ids::BattleId(battle));
    let after = run(&mut s, 0, set_build(city, "test:building/sawmill"));
    assert_ne!(after.err(), Some(Reject::Engaged(city)));
}

#[test]
fn a_battle_elsewhere_does_not_lock_the_city() {
    let (mut s, city) = game();
    battle_at(&mut s, 30, 30);
    let out = run(&mut s, 0, set_build(city, "test:building/sawmill"));
    assert_ne!(out.err(), Some(Reject::Engaged(city)));
}
