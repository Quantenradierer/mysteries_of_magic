//! T-825: a city sees the largest sight radius among its buildings and the enchantments on it
//! (WLD-04, Oracle 4, Nature's Eye 5), and never less than a unit's radius.

use mysteries_core::ruleset::CityKeys;
use mysteries_core::state::{City, Components, Enchantment, SeatController, TargetRef};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_map::{FogLayer, MapState, TileRef};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const BUILDINGS: &str = "test:component/buildings";

/// A game with seat 0's wizard and a city (no owner yet) at (10, 10).
fn setup(city_vision: &[(&str, u8)]) -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    let rules = s.ruleset_mut();
    rules.vision_radius = 2;
    rules.city_keys = CityKeys {
        buildings: BUILDINGS.into(),
        ..CityKeys::default()
    };
    rules.city_vision = city_vision
        .iter()
        .map(|(id, r)| ((*id).to_string(), *r))
        .collect();
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(
            BUILDINGS.into(),
            Value::List(vec![Value::Text("test:building/oracle".into())]),
        );
        Ok::<u32, Reject>(tx.create_city(City { x: 10, y: 10, c }))
    })
    .unwrap();
    (s, city)
}

fn explored(s: &GameState, x: u16, y: u16) -> bool {
    let i = s.map.index(TileRef { plane: 0, x, y }).unwrap();
    s.map.fog(FogLayer::Explored, 0, i) == Some(1)
}

#[test]
fn a_building_widens_the_cities_sight() {
    let (mut s, city) = setup(&[("test:building/oracle", 4)]);
    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();
    assert!(explored(&s, 14, 10), "radius 4 is seen");
    assert!(!explored(&s, 15, 10), "radius 5 is not");
}

#[test]
fn a_city_enchantment_widens_the_cities_sight() {
    let (mut s, city) = setup(&[("test:spell/eye", 5)]);
    transact(&mut s, |tx| {
        Ok::<_, Reject>(tx.create_enchantment(Enchantment {
            target: TargetRef::City(mysteries_std::ids::CityId(city)),
            caster: WizardId(1),
            record: "test:spell/eye".into(),
            upkeep: 0,
            cost: 0,
        }))
    })
    .unwrap();
    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();
    assert!(explored(&s, 15, 10), "radius 5 is seen");
    assert!(!explored(&s, 16, 10), "radius 6 is not");
}

#[test]
fn without_a_table_a_city_sees_the_unit_radius() {
    let (mut s, city) = setup(&[]);
    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();
    assert!(explored(&s, 12, 10));
    assert!(!explored(&s, 13, 10));
}
