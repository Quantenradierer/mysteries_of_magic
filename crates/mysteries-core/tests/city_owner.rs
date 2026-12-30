//! T-030c: a setup command sets a city's owner, a wizard, through the city's component map
//!. It is accepted only in the setup window, only for a city and wizard that
//! exist, and a refusal changes nothing.

use mysteries_core::state::{City, Components, SeatController, OWNER};
use mysteries_core::tx::transact;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_std::ids::SeatId;
use mysteries_std::value::Value;

/// Seat 0 with a wizard (wizard 1), and one city (city 2) placed through a transaction.
fn setup() -> (GameState, u32) {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City {
            x: 3,
            y: 4,
            c: Components::new(),
        }))
    })
    .unwrap();
    (s, city)
}

fn owner_of(s: &GameState, city: u32) -> Option<Value> {
    s.cities
        .get(&mysteries_std::ids::CityId(city))
        .and_then(|c| c.c.get(OWNER).cloned())
}

#[test]
fn set_city_owner_writes_the_owner_component_and_logs_an_event() {
    let (mut s, city) = setup();
    assert_eq!(owner_of(&s, city), None);
    let out = s
        .apply(&Command::SetCityOwner { city, wizard: 1 })
        .expect("accepted in the setup window");
    assert_eq!(owner_of(&s, city), Some(Value::Int(1)));
    assert!(out
        .events
        .iter()
        .any(|e| { e.kind == EventKind::CityOwnerSet { city, wizard: 1 } }));
}

#[test]
fn set_city_owner_is_refused_after_turn_one_and_changes_nothing() {
    let (mut s, city) = setup();
    s.apply(&Command::EndTurn).unwrap();
    let before = s.hash();
    assert_eq!(
        s.apply(&Command::SetCityOwner { city, wizard: 1 })
            .map(|_| ()),
        Err(Reject::NotSetupWindow)
    );
    assert_eq!(s.hash(), before);
    assert_eq!(owner_of(&s, city), None);
}

#[test]
fn set_city_owner_refuses_an_unknown_city_or_wizard_and_changes_nothing() {
    let (mut s, city) = setup();
    let before = s.hash();
    assert_eq!(
        s.apply(&Command::SetCityOwner {
            city: city + 50,
            wizard: 1,
        })
        .map(|_| ()),
        Err(Reject::UnknownCity(city + 50))
    );
    assert_eq!(
        s.apply(&Command::SetCityOwner { city, wizard: 9 })
            .map(|_| ()),
        Err(Reject::UnknownWizard(9))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn set_city_owner_changes_the_hash() {
    let (mut s, city) = setup();
    let before = s.hash();
    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();
    assert_ne!(s.hash(), before);
}

/// T-046d: a capital's owner stamps the owner's seat vision from the capital's tile, so a seat sees
/// its capital from the setup on (WLD-04, design). Only the owning seat's fog changes.
#[test]
fn setting_a_capital_owner_stamps_the_owners_vision_from_the_capital() {
    use mysteries_map::{FogLayer, MapState, TileRef};

    let mut s = GameState::new(7, 60, 40);
    s.map = MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s.ruleset_mut().vision_radius = 2;
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    let (city, _) = transact(&mut s, |tx| {
        Ok::<u32, Reject>(tx.create_city(City {
            x: 3,
            y: 4,
            c: Components::new(),
        }))
    })
    .unwrap();
    let explored = |s: &GameState, seat: u8, x: u16, y: u16| {
        let i = s.map.index(TileRef { plane: 0, x, y }).unwrap();
        s.map.fog(FogLayer::Explored, seat, i) == Some(1)
    };
    assert!(!explored(&s, 0, 3, 4), "no vision before the owner is set");
    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();
    assert!(explored(&s, 0, 3, 4), "the capital's tile is seen");
    assert!(explored(&s, 0, 5, 4), "radius 2 around the capital is seen");
    assert!(!explored(&s, 0, 6, 4), "beyond the radius is not seen");
    assert!(!explored(&s, 1, 3, 4), "the other seat sees nothing");
}

#[test]
fn setting_a_capital_owner_promotes_hero_units_and_respects_hero_cap() {
    use mysteries_core::battle::HERO_MARK;
    use mysteries_core::ruleset::{HeroRandom, HeroRequirement};
    use mysteries_core::state::Unit;
    use mysteries_std::ids::UnitId;
    use mysteries_std::value::Value;

    let mut s = GameState::new(11, 10, 10);
    s.ruleset_mut().city_keys.capital = "core:component/fortress".into();
    s.ruleset_mut().unit_type_key = "core:component/unitType".into();
    s.ruleset_mut().max_heroes = 1;
    s.ruleset_mut()
        .hero_requirements
        .insert("test:unit/hero-a".into(), HeroRequirement::default());
    s.ruleset_mut()
        .hero_requirements
        .insert("test:unit/hero-b".into(), HeroRequirement::default());
    s.ruleset_mut().hero_random.insert(
        "test:unit/hero-a".into(),
        HeroRandom {
            table: vec!["test:ability/lucky".into()],
            picks: 1,
        },
    );
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();

    let ((city, u_hero_a, u_hero_dup, u_hero_cap, u_norm), _) = transact(&mut s, |tx| {
        let mut cc = Components::new();
        cc.insert("core:component/fortress".into(), Value::Bool(true));
        let city = tx.create_city(City { x: 2, y: 2, c: cc });
        let spawn = |tx: &mut mysteries_core::tx::Tx, kind: &str| {
            let mut uc = Components::new();
            uc.insert(
                "core:component/unitType".into(),
                Value::Text(kind.into()),
            );
            tx.create_unit(Unit {
                x: 2,
                y: 2,
                c: uc,
                owner: None,
                moves_left: 2,
            })
        };
        let u_hero_a = spawn(tx, "test:unit/hero-a");
        let u_hero_dup = spawn(tx, "test:unit/hero-a");
        let u_hero_cap = spawn(tx, "test:unit/hero-b");
        let u_norm = spawn(tx, "test:unit/spearmen");
        Ok::<_, Reject>((city, u_hero_a, u_hero_dup, u_hero_cap, u_norm))
    })
    .unwrap();

    s.apply(&Command::SetCityOwner { city, wizard: 1 }).unwrap();

    let h = s.units.get(&u_hero_a).expect("first hero kept");
    assert_eq!(h.owner, Some(mysteries_std::ids::WizardId(1)));
    assert_eq!(h.c.get(HERO_MARK), Some(&Value::Bool(true)));
    assert_eq!(
        h.c.get("core:component/experience"),
        Some(&Value::Int(0))
    );
    assert_eq!(
        h.c.get("core:component/abilities"),
        Some(&Value::List(vec![Value::Text("test:ability/lucky".into())]))
    );
    assert!(
        !s.units.contains(&u_hero_dup),
        "duplicate hero removed for same wizard"
    );
    assert!(
        !s.units.contains(&u_hero_cap),
        "hero beyond max_heroes removed"
    );
    let n = s.units.get(&u_norm).expect("normal unit kept");
    assert_eq!(n.owner, Some(mysteries_std::ids::WizardId(1)));
    assert!(!n.c.contains_key(HERO_MARK));
    let _ = UnitId(0);
}
