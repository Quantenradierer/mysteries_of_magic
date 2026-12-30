//! Transport ships and water movement (T-075; AT-UNT-09; UNT-09; design, design). Commands go
//! through `apply_envelope`, so each check is a real command. The records are inline: a trireme
//! carries two land units, a spearman walks, a swimmer survives its ship's loss.

use crate::common::{moves, row, run, set_terrain, two_seat_game};
use mysteries_core::debug::DebugOp;
use mysteries_core::ruleset::{Ruleset, UnitMovement, UnitProfile};
use mysteries_core::state::{Enchantment, TargetRef};
use mysteries_core::transport::{self, SAILING, TRANSPORT};
use mysteries_core::tx::transact;
use mysteries_core::units::WALKING;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_std::ids::{EnchId, UnitId, WizardId};
use mysteries_std::value::Value;

const PLAIN: u32 = 0;
const OCEAN: u32 = 3;

const TYPE_KEY: &str = "test:component/unit-type";
const TRIREME: &str = "test:unit/trireme";
const SPEARMAN: &str = "test:unit/spearman";
const SWIMMER: &str = "test:unit/swimmer";

/// Half points: walking pays 2 on plain; sailing pays 2 on ocean and nothing on land.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(WALKING, PLAIN as u8, 2);
    costs.set(SAILING, OCEAN as u8, 2);
    let mut profiles = std::collections::BTreeMap::new();
    for record in [TRIREME, SPEARMAN, SWIMMER] {
        profiles.insert(record.to_string(), UnitProfile::default());
    }
    let mut movement = std::collections::BTreeMap::new();
    movement.insert(
        TRIREME.to_string(),
        UnitMovement {
            profile: SAILING.into(),
            capacity: 2,
            moves: None,
        },
    );
    movement.insert(
        SWIMMER.to_string(),
        UnitMovement {
            profile: "swimming".into(),
            capacity: 0,
            moves: None,
        },
    );
    Ruleset {
        move_costs: costs,
        unit_type_key: TYPE_KEY.into(),
        unit_profiles: profiles,
        unit_movement: movement,
        max_stack: 9,
        vision_radius: 2,
        move_points: 20,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// Two seats with a wizard each, on a 60 × 40 map. Row 5 is shore, ocean, ocean, ocean, shore.
fn game() -> GameState {
    let mut s = two_seat_game(ruleset());
    for x in 11..=13 {
        set_terrain(&mut s, x, 5, OCEAN);
    }
    s
}

/// Spawns a unit of `record` on (x, y) for seat 0.
fn spawn(s: &mut GameState, x: u16, y: u16, record: &str) -> u32 {
    let out = run(s, 0, Command::Spawn { x, y }).unwrap();
    let id = match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    };
    run(
        s,
        0,
        Command::Debug {
            op: DebugOp::SetUnitType {
                unit: id,
                record: record.into(),
            },
        },
    )
    .unwrap();
    id
}

fn pos(s: &GameState, unit: u32) -> (u16, u16) {
    let u = row(s, unit);
    (u.x, u.y)
}

fn carried(s: &GameState, unit: u32) -> Option<i64> {
    match row(s, unit).c.get(TRANSPORT) {
        Some(Value::Int(id)) => Some(*id),
        _ => None,
    }
}

/// AT-UNT-09: a trireme with capacity 2 carries two land units to another shore and unloads
/// them; a third unit is refused at the boarding.
#[test]
fn a_ship_carries_two_land_units_across_and_refuses_a_third() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let a = spawn(&mut s, 10, 5, SPEARMAN);
    let b = spawn(&mut s, 10, 5, SPEARMAN);
    let c = spawn(&mut s, 10, 5, SPEARMAN);

    moves(&mut s, 0, &[a], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(carried(&s, a), Some(i64::from(ship)));
    moves(&mut s, 0, &[b], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(carried(&s, b), Some(i64::from(ship)));

    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[c], &[(10, 5), (11, 5)]),
        Err(Reject::TransportFull(ship))
    );
    assert_eq!(s.hash(), before, "a refused boarding changes nothing");
    assert_eq!(pos(&s, c), (10, 5));

    moves(&mut s, 0, &[ship], &[(11, 5), (12, 5), (13, 5)]).unwrap();
    assert_eq!(pos(&s, ship), (13, 5));
    assert_eq!(pos(&s, a), (13, 5), "a carried unit moves with its ship");
    assert_eq!(pos(&s, b), (13, 5));
    assert_eq!(
        row(&s, a).moves_left,
        row(&s, ship).moves_left,
        "carried units share the ship's points"
    );

    moves(&mut s, 0, &[a], &[(13, 5), (14, 5)]).unwrap();
    assert_eq!(pos(&s, a), (14, 5));
    assert_eq!(
        carried(&s, a),
        None,
        "an unloaded unit is no longer carried"
    );
    moves(&mut s, 0, &[b], &[(13, 5), (14, 5)]).unwrap();
    assert_eq!(pos(&s, b), (14, 5));
    assert_eq!(carried(&s, b), None);
}

/// A ship moves only over water; a walker cannot step onto the ocean from the shore.
#[test]
fn a_walker_cannot_step_onto_water_and_a_ship_cannot_step_onto_land() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let land = spawn(&mut s, 10, 5, SPEARMAN);
    assert!(moves(&mut s, 0, &[land], &[(10, 5), (11, 5), (12, 5)]).is_err());
    assert!(moves(&mut s, 0, &[ship], &[(11, 5), (10, 5)]).is_err());
}

/// A ship's room counts the units already aboard: a stack that would fill past capacity is refused.
#[test]
fn the_room_counts_the_units_aboard() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let far = spawn(&mut s, 9, 5, SPEARMAN);
    let a = spawn(&mut s, 10, 5, SPEARMAN);
    assert!(moves(&mut s, 0, &[far], &[(9, 5), (10, 5), (11, 5)]).is_ok());
    assert_eq!(carried(&s, far), Some(i64::from(ship)));
    let stack = spawn(&mut s, 10, 5, SPEARMAN);
    assert!(moves(&mut s, 0, &[a], &[(10, 5), (11, 5)]).is_ok());
    assert_eq!(
        moves(&mut s, 0, &[stack], &[(10, 5), (11, 5)]),
        Err(Reject::TransportFull(ship)),
        "the second place is taken, so a third unit is refused"
    );
}

/// Two ships on one tile: a walker boards the one with room instead of the move being refused.
#[test]
fn with_two_ships_on_a_tile_boarding_takes_the_one_with_room() {
    let mut s = game();
    let first = spawn(&mut s, 11, 5, TRIREME);
    let second = spawn(&mut s, 11, 5, TRIREME);
    let walkers: Vec<u32> = (0..5).map(|_| spawn(&mut s, 10, 5, SPEARMAN)).collect();
    for &w in &walkers[..4] {
        moves(&mut s, 0, &[w], &[(10, 5), (11, 5)]).unwrap();
    }
    let aboard: Vec<_> = walkers[..4].iter().map(|&w| carried(&s, w)).collect();
    for ship in [first, second] {
        let count = aboard
            .iter()
            .filter(|c| **c == Some(i64::from(ship)))
            .count();
        assert_eq!(count, 2);
    }
    assert_eq!(
        moves(&mut s, 0, &[walkers[4]], &[(10, 5), (11, 5)]),
        Err(Reject::TransportFull(first))
    );
}

/// Losing a ship loses the walkers aboard; a swimmer aboard stays on the water, no longer carried.
#[test]
fn losing_a_ship_loses_its_walkers_and_keeps_its_swimmers() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let walker = spawn(&mut s, 10, 5, SPEARMAN);
    let swimmer = spawn(&mut s, 10, 5, SWIMMER);
    moves(&mut s, 0, &[walker], &[(10, 5), (11, 5)]).unwrap();
    moves(&mut s, 0, &[swimmer], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(carried(&s, swimmer), Some(i64::from(ship)));

    assert_eq!(
        run(&mut s, 0, Command::UnitDisband { units: vec![ship] }),
        Err(Reject::InvalidOption("transport-loaded".into())),
        "a loaded transport cannot be disbanded"
    );
    transact(&mut s, |tx| {
        transport::lose(tx, UnitId(ship));
        Ok::<(), Reject>(())
    })
    .unwrap();
    assert!(s.units.get(&UnitId(ship)).is_none());
    assert!(s.units.get(&UnitId(walker)).is_none(), "the walker drowns");
    assert_eq!(pos(&s, swimmer), (11, 5));
    assert_eq!(carried(&s, swimmer), None);
}

/// The helper functions agree with the records: a ship is a sailing unit with capacity, and a
/// walker is neither.
#[test]
fn ships_and_passengers_are_read_from_the_records() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let land = spawn(&mut s, 10, 5, SPEARMAN);
    assert!(transport::is_ship(&s, UnitId(ship)));
    assert!(!transport::is_ship(&s, UnitId(land)));
}

fn enchant_on(s: &mut GameState, target: TargetRef) -> EnchId {
    transact(s, |tx| {
        Ok(tx.create_enchantment(Enchantment {
            target,
            caster: WizardId(0),
            record: "test:spell/ward".into(),
            upkeep: 0,
            cost: 10,
        }))
    })
    .unwrap()
    .0
}

/// A lost unit takes its enchantments with it, so no enchantment row is left targeting a unit
/// that no longer exists (cleanup; T-162).
#[test]
fn a_lost_unit_takes_its_enchantments_with_it() {
    let mut s = game();
    let unit = spawn(&mut s, 2, 5, SPEARMAN);
    let on_unit = enchant_on(&mut s, TargetRef::Unit(UnitId(unit)));
    let on_world = enchant_on(&mut s, TargetRef::World);
    run(&mut s, 0, Command::UnitDisband { units: vec![unit] }).unwrap();
    assert!(s.units.get(&UnitId(unit)).is_none());
    assert!(
        !s.enchantments.contains(&on_unit),
        "the enchantment on the lost unit goes with it"
    );
    assert!(
        s.enchantments.contains(&on_world),
        "enchantments on other targets stay"
    );
}

#[test]
fn stack_path_preview_sails_regardless_of_unit_order() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let walker = spawn(&mut s, 10, 5, SPEARMAN);
    // Board the ship at (11, 5).
    moves(&mut s, 0, &[walker], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(carried(&s, walker), Some(i64::from(ship)));

    let dest = mysteries_map::TileRef {
        plane: 0,
        x: 13,
        y: 5,
    };
    let forward = mysteries_core::units::stack_path_preview(
        &s,
        mysteries_std::ids::SeatId(0),
        &[walker, ship],
        dest,
    )
    .expect("land_unit + ship should preview ocean path");
    let reverse = mysteries_core::units::stack_path_preview(
        &s,
        mysteries_std::ids::SeatId(0),
        &[ship, walker],
        dest,
    )
    .expect("ship + land_unit should preview ocean path");
    assert_eq!(forward, reverse);
    assert_eq!(forward.0.last(), Some(&dest));

    let coords: Vec<(u16, u16)> = forward.0.iter().map(|t| (t.x, t.y)).collect();
    moves(&mut s, 0, &[walker, ship], &coords).unwrap();
    assert_eq!(pos(&s, ship), (13, 5));
    assert_eq!(pos(&s, walker), (13, 5));
}

#[test]
fn non_corporeal_unit_crosses_ocean_at_one_mp_per_tile() {
    let mut rs = ruleset();
    rs.move_costs
        .set(mysteries_core::transport::FLYING, PLAIN as u8, 2);
    rs.move_costs
        .set(mysteries_core::transport::FLYING, OCEAN as u8, 2);
    const SPIRIT: &str = "test:unit/spirit";
    rs.unit_profiles
        .insert(SPIRIT.to_string(), UnitProfile::default());
    rs.unit_abilities.insert(
        SPIRIT.to_string(),
        vec!["core:ability/non-corporeal".to_string()],
    );
    rs.non_corporeal_ability = "core:ability/non-corporeal".to_string();

    let mut s = two_seat_game(rs);
    for x in 11..=13 {
        set_terrain(&mut s, x, 5, OCEAN);
    }
    let spirit = spawn(&mut s, 10, 5, SPIRIT);
    let dest = mysteries_map::TileRef {
        plane: 0,
        x: 13,
        y: 5,
    };
    let (path, cost) = mysteries_core::units::path_preview(
        &s,
        mysteries_std::ids::SeatId(0),
        UnitId(spirit),
        dest,
    )
    .expect("non-corporeal unit should preview across ocean");
    assert_eq!(path.last(), Some(&dest));
    assert_eq!(cost, 6, "3 ocean tiles at 1 MP (2 half-points) each");

    let coords: Vec<(u16, u16)> = path.iter().map(|t| (t.x, t.y)).collect();
    moves(&mut s, 0, &[spirit], &coords).unwrap();
    assert_eq!(pos(&s, spirit), (13, 5));

    // A mixed stack with a walking unit cannot cross ocean.
    let walker = spawn(&mut s, 10, 5, SPEARMAN);
    let spirit2 = spawn(&mut s, 10, 5, SPIRIT);
    assert!(
        mysteries_core::units::stack_path_preview(
            &s,
            mysteries_std::ids::SeatId(0),
            &[spirit2, walker],
            dest
        )
        .is_none(),
        "non-corporeal unit should not carry a walking unit across ocean"
    );
}

#[test]
fn boarding_does_not_drain_ship_and_zero_mp_passenger_sails_with_ship() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let walker = spawn(&mut s, 10, 5, SPEARMAN);
    s.units.get_mut(&UnitId(ship)).unwrap().moves_left = 4;
    s.units.get_mut(&UnitId(walker)).unwrap().moves_left = 2;
    let ship_start_moves = row(&s, ship).moves_left;
    assert!(ship_start_moves > row(&s, walker).moves_left);

    // Boarding does not drain the ship's remaining movement points.
    moves(&mut s, 0, &[walker], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(carried(&s, walker), Some(i64::from(ship)));
    assert_eq!(
        row(&s, ship).moves_left,
        ship_start_moves,
        "boarding must not drain the ship's moves"
    );

    // Even if the carried passenger has 0 moves left, [walker, ship] sails using the ship's moves.
    s.units.get_mut(&UnitId(walker)).unwrap().moves_left = 0;
    moves(&mut s, 0, &[walker, ship], &[(11, 5), (12, 5)]).unwrap();
    assert_eq!(pos(&s, ship), (12, 5));
    assert_eq!(pos(&s, walker), (12, 5));
    assert_eq!(
        row(&s, ship).moves_left,
        ship_start_moves - 2,
        "one ocean step costs 2 half-points from the ship's pool"
    );
}

#[test]
fn a_ship_can_sail_into_a_friendly_coastal_city_and_cannot_enter_enemy_city() {
    let mut s = game();
    let w0 = s
        .wizards
        .iter()
        .find_map(|(id, w)| (w.seat == mysteries_std::ids::SeatId(0)).then_some(*id))
        .unwrap();
    let w1 = s
        .wizards
        .iter()
        .find_map(|(id, w)| (w.seat == mysteries_std::ids::SeatId(1)).then_some(*id))
        .unwrap();
    // Friendly coastal city at (10, 5) on land, adjacent to ocean (11, 5).
    transact(&mut s, |tx| {
        let mut own_c = mysteries_core::state::Components::new();
        own_c.insert(
            mysteries_core::state::OWNER.into(),
            Value::Int(i64::from(w0.0)),
        );
        tx.create_city(mysteries_core::state::City {
            x: 10,
            y: 5,
            c: own_c,
        });
        // Enemy coastal city at (14, 5) on land, adjacent to ocean (13, 5).
        let mut enemy_c = mysteries_core::state::Components::new();
        enemy_c.insert(
            mysteries_core::state::OWNER.into(),
            Value::Int(i64::from(w1.0)),
        );
        tx.create_city(mysteries_core::state::City {
            x: 14,
            y: 5,
            c: enemy_c,
        });
        Ok::<(), Reject>(())
    })
    .unwrap();

    let ship = spawn(&mut s, 10, 5, TRIREME);
    // Sail out from friendly coastal city (10, 5) to ocean (11, 5).
    moves(&mut s, 0, &[ship], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(pos(&s, ship), (11, 5));

    // Preview and sail back into friendly coastal city (10, 5).
    let city_tile = mysteries_map::TileRef {
        plane: 0,
        x: 10,
        y: 5,
    };
    let preview = mysteries_core::units::path_preview(
        &s,
        mysteries_std::ids::SeatId(0),
        UnitId(ship),
        city_tile,
    )
    .expect("ship should preview path back into friendly coastal city");
    assert_eq!(
        preview.0,
        vec![
            mysteries_map::TileRef {
                plane: 0,
                x: 11,
                y: 5,
            },
            city_tile,
        ]
    );
    moves(&mut s, 0, &[ship], &[(11, 5), (10, 5)]).unwrap();
    assert_eq!(pos(&s, ship), (10, 5));

    // Cannot sail onto enemy coastal city (14, 5).
    moves(&mut s, 0, &[ship], &[(10, 5), (11, 5), (12, 5), (13, 5)]).unwrap();
    assert_eq!(
        moves(&mut s, 0, &[ship], &[(13, 5), (14, 5)]),
        Err(Reject::PathBlocked(1))
    );
}

#[test]
fn flying_unit_with_forester_uses_flying_profile_over_ocean() {
    const SPRITES: &str = "test:unit/sprites";
    const FORESTER_ABILITY: &str = "test:ability/forester";
    let mut s = game();
    {
        let r = s.ruleset_mut();
        r.forester_ability = FORESTER_ABILITY.into();
        r.move_costs.set(transport::FORESTER, PLAIN as u8, 2);
        r.move_costs.set(transport::FLYING, PLAIN as u8, 2);
        r.move_costs.set(transport::FLYING, OCEAN as u8, 2);
        r.unit_profiles
            .insert(SPRITES.into(), UnitProfile::default());
        r.unit_movement.insert(
            SPRITES.into(),
            UnitMovement {
                profile: transport::FLYING.into(),
                capacity: 0,
                moves: None,
            },
        );
        r.unit_abilities
            .insert(SPRITES.into(), vec![FORESTER_ABILITY.into()]);
    }
    let sprites = spawn(&mut s, 10, 5, SPRITES);
    assert_eq!(
        transport::stack_profile(&s, &[sprites]).unwrap(),
        transport::FLYING
    );
    moves(&mut s, 0, &[sprites], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(pos(&s, sprites), (11, 5));
}

#[test]
fn lose_with_drowned_reports_drowned_passengers_only() {
    let mut s = game();
    let ship = spawn(&mut s, 11, 5, TRIREME);
    let walker = spawn(&mut s, 10, 5, SPEARMAN);
    let swimmer = spawn(&mut s, 10, 5, SWIMMER);
    moves(&mut s, 0, &[walker], &[(10, 5), (11, 5)]).unwrap();
    moves(&mut s, 0, &[swimmer], &[(10, 5), (11, 5)]).unwrap();

    let (drowned, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(transport::lose_with_drowned(tx, UnitId(ship)))
    })
    .unwrap();
    assert_eq!(drowned, Some(vec![UnitId(walker)]));
    assert!(s.units.get(&UnitId(ship)).is_none());
    assert!(s.units.get(&UnitId(walker)).is_none());
    assert!(s.units.get(&UnitId(swimmer)).is_some());

    let (missing, _) = transact(&mut s, |tx| {
        Ok::<_, Reject>(transport::lose_with_drowned(tx, UnitId(ship)))
    })
    .unwrap();
    assert_eq!(missing, None);
}

#[test]
fn equipped_flight_item_allows_preview_path_and_move_over_ocean() {
    use mysteries_core::state::Item;
    use mysteries_core::units::path_preview;
    use mysteries_map::TileRef;
    use mysteries_std::ids::{ItemId, SeatId};

    let mut s = game();
    {
        let r = s.ruleset_mut();
        r.move_costs.set(transport::FLYING, PLAIN as u8, 2);
        r.move_costs.set(transport::FLYING, OCEAN as u8, 2);
    }
    let hero = spawn(&mut s, 10, 5, SPEARMAN);
    let ocean_dest = TileRef {
        plane: 0,
        x: 12,
        y: 5,
    };
    assert!(path_preview(&s, SeatId(0), UnitId(hero), ocean_dest).is_none());

    transact(&mut s, |tx| {
        tx.insert(
            ItemId(1),
            Item {
                record: "test:itemType/jewelry".into(),
                powers: vec!["core:itemPower/flight".into()],
                holder: Some(UnitId(hero)),
                owner: Some(WizardId(1)),
                ..Default::default()
            },
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    assert_eq!(
        transport::stack_profile(&s, &[hero]).unwrap(),
        transport::FLYING
    );
    let (path, cost) = path_preview(&s, SeatId(0), UnitId(hero), ocean_dest)
        .expect("flying item holder should preview path over ocean");
    assert_eq!(path.last().copied(), Some(ocean_dest));
    assert_eq!(cost, 4);

    moves(&mut s, 0, &[hero], &[(10, 5), (11, 5), (12, 5)]).unwrap();
    assert_eq!(pos(&s, hero), (12, 5));
}

#[test]
fn equipped_wraithform_and_pathfinding_items_grant_overland_profiles() {
    use mysteries_core::state::Item;
    use mysteries_core::units::path_preview;
    use mysteries_map::TileRef;
    use mysteries_std::ids::{ItemId, SeatId};

    let mut s = game();
    {
        let r = s.ruleset_mut();
        r.move_costs.set(transport::FLYING, PLAIN as u8, 2);
        r.move_costs.set(transport::FLYING, OCEAN as u8, 2);
        r.move_costs.set(transport::PATHFINDING, PLAIN as u8, 1);
    }
    let wraith_hero = spawn(&mut s, 10, 5, SPEARMAN);
    let path_hero = spawn(&mut s, 9, 5, SPEARMAN);
    transact(&mut s, |tx| {
        tx.insert(
            ItemId(1),
            Item {
                record: "test:itemType/jewelry".into(),
                powers: vec!["core:itemPower/wraithform".into()],
                holder: Some(UnitId(wraith_hero)),
                owner: Some(WizardId(1)),
                ..Default::default()
            },
        );
        tx.insert(
            ItemId(2),
            Item {
                record: "test:itemType/jewelry".into(),
                powers: vec!["core:itemPower/pathfinding".into()],
                holder: Some(UnitId(path_hero)),
                owner: Some(WizardId(1)),
                ..Default::default()
            },
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    assert_eq!(
        transport::stack_profile(&s, &[wraith_hero]).unwrap(),
        transport::FLYING
    );
    assert!(transport::survives_sinking(
        &s,
        UnitId(wraith_hero),
        &row(&s, wraith_hero)
    ));
    let ocean_dest = TileRef {
        plane: 0,
        x: 11,
        y: 5,
    };
    assert!(path_preview(&s, SeatId(0), UnitId(wraith_hero), ocean_dest).is_some());
    moves(&mut s, 0, &[wraith_hero], &[(10, 5), (11, 5)]).unwrap();
    assert_eq!(pos(&s, wraith_hero), (11, 5));

    assert_eq!(
        transport::stack_profile(&s, &[path_hero]).unwrap(),
        transport::PATHFINDING
    );
}

#[test]
fn held_water_walking_and_planar_travel_item_powers_work_overland() {
    use mysteries_core::state::Item;
    use mysteries_core::units::path_preview;
    use mysteries_map::TileRef;
    use mysteries_std::ids::{ItemId, SeatId};

    let mut s = game();
    {
        let r = s.ruleset_mut();
        r.move_costs.set(transport::SWIMMING, PLAIN as u8, 2);
        r.move_costs.set(transport::SWIMMING, OCEAN as u8, 2);
        r.planar_travel_ability = "core:ability/plane-shift-planar-travel".into();
    }
    let hero = spawn(&mut s, 10, 5, SPEARMAN);
    transact(&mut s, |tx| {
        tx.insert(
            ItemId(10),
            Item {
                record: "test:itemType/jewelry".into(),
                powers: vec![
                    "core:itemPower/water-walking".into(),
                    "core:itemPower/planar-travel".into(),
                ],
                holder: Some(UnitId(hero)),
                owner: Some(WizardId(1)),
                ..Default::default()
            },
        );
        Ok::<_, Reject>(())
    })
    .unwrap();

    assert_eq!(
        transport::stack_profile(&s, &[hero]).unwrap(),
        transport::SWIMMING
    );
    let ocean_dest = TileRef {
        plane: 0,
        x: 11,
        y: 5,
    };
    assert!(path_preview(&s, SeatId(0), UnitId(hero), ocean_dest).is_some());
    assert!(transport::has_ability(
        &s,
        &[hero],
        "core:ability/plane-shift-planar-travel"
    ));
}
