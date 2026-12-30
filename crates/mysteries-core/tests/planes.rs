//! Plane-1 (Lunarius) regression tests for T-805a: city vision, diplomatic contact,
//! city-battle locking, and hero fortress item-send cost across planes.

use std::collections::BTreeMap;

use crate::common::{moves, wizard};
use mysteries_combat::Field;
use mysteries_core::battle::city_engaged;
use mysteries_core::diplomacy::in_contact;
use mysteries_core::items::{grant, ItemRules, NewItem};
use mysteries_core::ruleset::{ConquestRules, Ruleset};
use mysteries_core::state::{
    Battle, BattleKind, BattleSide, City, Components, SeatController, Unit, WizardWriter, OWNER,
};
use mysteries_core::tx::transact;
use mysteries_core::{units, Command, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{FogLayer, MapState, TileRef};
use mysteries_std::ids::{CityId, SeatId};
use mysteries_std::value::Value;

const FORTRESS_KEY: &str = "core:component/fortress";
const HERO_TYPE: &str = "test:unit/hero";
const SWORD: &str = "test:itemType/sword";

fn two_plane_game(seats: u8) -> GameState {
    let mut s = GameState::new_debug(7, 20, 20);
    let p0 = s.map.planes[0].clone();
    let mut p1 = p0.clone();
    p1.id = 1;
    s.map = MapState::with_seats(vec![p0, p1], seats).unwrap();

    let mut costs = CostTable::default();
    costs.set(units::WALKING, 0, 2);
    *s.ruleset_mut() = Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 20,
        battle_width: 21,
        battle_height: 22,
        unit_type_key: "core:unit/type".into(),
        ..Ruleset::default()
    };
    s.ruleset_mut().city_keys.plane = units::PLANE.into();
    for seat in 0..seats {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat.into()),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard {
            seat: SeatId(seat.into()),
        })
        .unwrap();
    }
    s
}

#[test]
fn stamp_wizard_reveals_plane_1_city_and_not_plane_0_at_same_xy() {
    let mut s = two_plane_game(1);
    let w0 = wizard(&s, 0);
    let city = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(units::PLANE.into(), Value::Int(1));
        Ok::<u32, Reject>(tx.create_city(City { x: 10, y: 10, c }))
    })
    .unwrap()
    .0;

    // Taking ownership stamps wizard 0's vision.
    s.apply(&Command::SetCityOwner { city, wizard: w0.0 })
        .unwrap();

    let idx_p1 = s
        .map
        .index(TileRef {
            plane: 1,
            x: 10,
            y: 10,
        })
        .unwrap();
    let idx_p0 = s
        .map
        .index(TileRef {
            plane: 0,
            x: 10,
            y: 10,
        })
        .unwrap();
    assert_eq!(
        s.map.fog(FogLayer::Visible, 0, idx_p1),
        Some(1),
        "plane-1 city reveals plane-1 fog"
    );
    assert_eq!(
        s.map.fog(FogLayer::Visible, 0, idx_p0),
        Some(0),
        "plane-1 city must not reveal plane-0 fog at the same (x, y)"
    );
}

#[test]
fn sighting_enemy_city_on_plane_1_establishes_contact() {
    let mut s = two_plane_game(2);
    let (w0, w1) = (wizard(&s, 0), wizard(&s, 1));

    // Wizard 1 owns a city on plane 1 at (10, 10).
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w1.0)));
        c.insert(units::PLANE.into(), Value::Int(1));
        tx.create_city(City { x: 10, y: 10, c });
        Ok::<(), Reject>(())
    })
    .unwrap();

    // Wizard 0 has a scout on plane 1 walking from (5, 10) to (8, 10) (within vision radius 2).
    let scout = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(units::PLANE.into(), Value::Int(1));
        Ok::<u32, Reject>(
            tx.create_unit(Unit {
                x: 5,
                y: 10,
                c,
                owner: Some(w0),
                moves_left: 20,
            })
            .0,
        )
    })
    .unwrap()
    .0;

    assert!(!in_contact(&s, w0, w1));
    s.apply(&Command::UnitMove {
        units: vec![scout],
        path: vec![
            TileRef {
                plane: 1,
                x: 5,
                y: 10,
            },
            TileRef {
                plane: 1,
                x: 6,
                y: 10,
            },
            TileRef {
                plane: 1,
                x: 7,
                y: 10,
            },
            TileRef {
                plane: 1,
                x: 8,
                y: 10,
            },
        ],
    })
    .unwrap();
    assert!(
        in_contact(&s, w0, w1),
        "sighting a Lunarius city establishes diplomatic contact"
    );

    // Control: a plane-0 scout walking to (8, 10) on plane 0 must NOT contact a plane-1 city.
    let mut s2 = two_plane_game(2);
    let (w0_b, w1_b) = (wizard(&s2, 0), wizard(&s2, 1));
    let p0_scout = transact(&mut s2, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(w1_b.0)));
        c.insert(units::PLANE.into(), Value::Int(1));
        tx.create_city(City { x: 10, y: 10, c });
        Ok::<u32, Reject>(
            tx.create_unit(Unit {
                x: 6,
                y: 10,
                c: Components::new(),
                owner: Some(w0_b),
                moves_left: 20,
            })
            .0,
        )
    })
    .unwrap()
    .0;
    moves(&mut s2, 0, &[p0_scout], &[(6, 10), (7, 10), (8, 10)]).unwrap();
    assert!(
        !in_contact(&s2, w0_b, w1_b),
        "plane-0 sight at same (x, y) must not contact a plane-1 city"
    );
}

#[test]
fn city_engaged_matches_battle_plane() {
    let mut s = two_plane_game(1);
    let w0 = wizard(&s, 0);
    let (c_p0, c_p1) = transact(&mut s, |tx| {
        let mut c0 = Components::new();
        c0.insert(OWNER.into(), Value::Int(i64::from(w0.0)));
        let id0 = tx.create_city(City { x: 7, y: 7, c: c0 });

        let mut c1 = Components::new();
        c1.insert(OWNER.into(), Value::Int(i64::from(w0.0)));
        c1.insert(units::PLANE.into(), Value::Int(1));
        let id1 = tx.create_city(City { x: 7, y: 7, c: c1 });

        tx.create_battle(Battle {
            site: TileRef {
                plane: 1,
                x: 7,
                y: 7,
            },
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
        });
        Ok::<(CityId, CityId), Reject>((CityId(id0), CityId(id1)))
    })
    .unwrap()
    .0;

    assert!(
        city_engaged(&s, s.cities.get(&c_p1).unwrap()),
        "plane-1 city under battle at plane 1 is engaged"
    );
    assert!(
        !city_engaged(&s, s.cities.get(&c_p0).unwrap()),
        "plane-0 city at the same (x, y) is not engaged by a plane-1 battle"
    );
}

#[test]
fn item_equip_charges_send_mana_when_hero_and_fortress_differ_in_plane() {
    let mut s = two_plane_game(1);
    let w0 = wizard(&s, 0);
    s.ruleset_mut().conquest = Some(ConquestRules {
        fortress_key: FORTRESS_KEY.into(),
        ..ConquestRules::default()
    });
    s.ruleset_mut().items = Some(ItemRules {
        vault_cap: 4,
        anvil_pct: 50,
        send_mana: 20,
        slot_of: BTreeMap::from([(SWORD.into(), "weapon".into())]),
        hero_slots: BTreeMap::from([(HERO_TYPE.into(), vec!["weapon".into()])]),
        prefabs: Vec::new(),
    });

    // Fortress on plane 0 at (4, 4); hero1 on plane 1 at (4, 4), hero0 on plane 0 at (4, 4).
    let (hero_other_plane, hero_same_plane, item_a, item_b) = transact(&mut s, |tx| {
        WizardWriter::new(tx, w0).set_mana(100);
        let mut fc = Components::new();
        fc.insert(OWNER.into(), Value::Int(i64::from(w0.0)));
        fc.insert(FORTRESS_KEY.into(), Value::Bool(true));
        tx.create_city(City { x: 4, y: 4, c: fc });

        let mut hc1 = Components::new();
        hc1.insert("core:unit/type".into(), Value::Text(HERO_TYPE.into()));
        hc1.insert(units::PLANE.into(), Value::Int(1));
        let h1 = tx.create_unit(Unit {
            x: 4,
            y: 4,
            c: hc1,
            owner: Some(w0),
            moves_left: 0,
        });

        let mut hc0 = Components::new();
        hc0.insert("core:unit/type".into(), Value::Text(HERO_TYPE.into()));
        let h0 = tx.create_unit(Unit {
            x: 4,
            y: 4,
            c: hc0,
            owner: Some(w0),
            moves_left: 0,
        });

        grant(
            tx,
            w0,
            NewItem {
                record: SWORD.into(),
                powers: vec![],
                value: 100,
                paid: 100,
                ..Default::default()
            },
        )?;
        grant(
            tx,
            w0,
            NewItem {
                record: SWORD.into(),
                powers: vec![],
                value: 100,
                paid: 100,
                ..Default::default()
            },
        )?;
        let ids: Vec<u32> = tx.state().items.iter().map(|(id, _)| id.0).collect();
        Ok::<(u32, u32, u32, u32), Reject>((h1.0, h0.0, ids[0], ids[1]))
    })
    .unwrap()
    .0;

    // Equipping hero on plane 1 at fortress (x, y) must charge send_mana (20).
    s.apply(&Command::ItemEquip {
        item: item_a,
        hero: hero_other_plane,
    })
    .unwrap();
    assert_eq!(
        s.wizards.get(&w0).unwrap().mana,
        80,
        "hero on plane 1 away from plane-0 fortress pays send_mana"
    );

    // Equipping hero on plane 0 at fortress (x, y) is free.
    s.apply(&Command::ItemEquip {
        item: item_b,
        hero: hero_same_plane,
    })
    .unwrap();
    assert_eq!(
        s.wizards.get(&w0).unwrap().mana,
        80,
        "hero on same plane at fortress equips for 0 mana"
    );
}
