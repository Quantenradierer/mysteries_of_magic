//! Unit orders (T-031a; UNT-07, TRN-02, AT-UNT-07 subset). Orders go through `apply_envelope`,
//! so each check is a real command. Turn-start behaviour is in mysteries-rules-core's tests.

use crate::common::{moves, order, run, set_terrain, spawn, t, two_seat_game, wizard};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::units::{self, Order};
use mysteries_core::{Command, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_std::ids::UnitId;

const PLAIN: u32 = 0;
const OCEAN: u32 = 3;

fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        ..Default::default()
    }
}

/// Two seats with a wizard each, on a 60 × 40 map.
fn game() -> GameState {
    two_seat_game(ruleset())
}

fn pos(s: &GameState, unit: u32) -> (u16, u16) {
    let u = s.units.get(&UnitId(unit)).unwrap();
    (u.x, u.y)
}

fn go_to(path: &[(u16, u16)]) -> Order {
    Order::GoTo {
        path: path.iter().map(|&(x, y)| t(x, y)).collect(),
    }
}

fn step(
    s: &mut GameState,
    seat: u32,
    units: &[u32],
    path: &[(u16, u16)],
) -> Result<Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitMove {
            units: units.to_vec(),
            path: path.iter().map(|&(x, y)| t(x, y)).collect(),
        },
    )
}

#[test]
fn done_wait_and_sentry_are_stored_on_the_unit() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    let b = spawn(&mut s, 0, 9, 9);
    order(&mut s, 0, &[a], Order::Done).unwrap();
    order(&mut s, 0, &[b], Order::Wait).unwrap();
    assert_eq!(units::turn_order(&s, UnitId(a)), Some(Order::Done));
    assert_eq!(units::turn_order(&s, UnitId(b)), Some(Order::Wait));
    order(&mut s, 0, &[a], Order::Sentry).unwrap();
    assert_eq!(units::standing_order(&s, UnitId(a)), Some(Order::Sentry));
    assert_eq!(
        units::turn_order(&s, UnitId(a)),
        Some(Order::Done),
        "Done and Sentry are separate"
    );
}

#[test]
fn go_to_is_stored_and_moves_nothing_yet() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let points = s.units.get(&UnitId(u)).unwrap().moves_left;
    order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5), (7, 5)])).unwrap();
    assert_eq!(pos(&s, u), (5, 5));
    assert_eq!(s.units.get(&UnitId(u)).unwrap().moves_left, points);
    assert_eq!(
        units::standing_order(&s, UnitId(u)),
        Some(go_to(&[(5, 5), (6, 5), (7, 5)]))
    );
}

#[test]
fn illegal_go_to_paths_are_refused_with_a_reason_and_change_nothing() {
    let mut s = game();
    set_terrain(&mut s, 6, 5, OCEAN);
    let u = spawn(&mut s, 0, 5, 5);
    let before = s.hash();
    assert_eq!(
        order(&mut s, 0, &[u], go_to(&[(5, 5)])).map(|_| ()),
        Err(Reject::PathTooShort)
    );
    assert_eq!(
        order(&mut s, 0, &[u], go_to(&[(5, 5), (7, 5)])).map(|_| ()),
        Err(Reject::PathBroken(1))
    );
    assert_eq!(
        order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5)])).map(|_| ()),
        Err(Reject::PathBlocked(1)),
        "ocean is closed to walkers"
    );
    assert_eq!(
        order(&mut s, 0, &[u], go_to(&[(4, 5), (5, 5)])).map(|_| ()),
        Err(Reject::NotOnPathStart(u))
    );
    assert_eq!(
        order(&mut s, 0, &[u], go_to(&[(5, 5), (5, u16::MAX)])).map(|_| ()),
        Err(Reject::OutOfBounds),
        "a tile off the map north of row 0 is refused"
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn only_the_owning_seat_gives_orders_and_stacks_are_checked() {
    let mut s = game();
    let mine = spawn(&mut s, 0, 5, 5);
    let theirs = spawn(&mut s, 1, 5, 5);
    let before = s.hash();
    assert_eq!(
        order(&mut s, 0, &[theirs], Order::Sentry).map(|_| ()),
        Err(Reject::NotYourUnit(theirs))
    );
    assert_eq!(
        order(&mut s, 0, &[mine, mine], Order::Done).map(|_| ()),
        Err(Reject::DuplicateUnit(mine))
    );
    assert_eq!(
        order(&mut s, 0, &[], Order::Wait).map(|_| ()),
        Err(Reject::EmptyStack)
    );
    assert_eq!(
        order(&mut s, 0, &[99], Order::Done).map(|_| ()),
        Err(Reject::UnknownUnit(99))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn a_stack_takes_the_same_go_to() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    let b = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[a, b], go_to(&[(5, 5), (6, 5)])).unwrap();
    assert_eq!(
        units::standing_order(&s, UnitId(a)),
        Some(go_to(&[(5, 5), (6, 5)]))
    );
    assert_eq!(
        units::standing_order(&s, UnitId(b)),
        Some(go_to(&[(5, 5), (6, 5)]))
    );
}

#[test]
fn a_moved_unit_wakes_a_sentry_and_drops_its_go_to() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    let b = spawn(&mut s, 0, 9, 9);
    order(&mut s, 0, &[a], Order::Sentry).unwrap();
    order(&mut s, 0, &[b], go_to(&[(9, 9), (10, 9)])).unwrap();
    step(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    step(&mut s, 0, &[b], &[(9, 9), (10, 9)]).unwrap();
    assert_eq!(
        units::standing_order(&s, UnitId(a)),
        None,
        "the sentry woke"
    );
    assert_eq!(
        units::standing_order(&s, UnitId(b)),
        None,
        "the Go To was dropped"
    );
}

#[test]
fn a_move_leaves_done_and_wait_alone() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[a], Order::Wait).unwrap();
    step(&mut s, 0, &[a], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(units::turn_order(&s, UnitId(a)), Some(Order::Wait));
}

#[test]
fn unit_cycle_skips_done_wait_sentry_and_go_to() {
    let mut s = game();
    let ids: Vec<u32> = (0..5).map(|i| spawn(&mut s, 0, 10 + i, 10)).collect();
    order(&mut s, 0, &[ids[0]], Order::Done).unwrap();
    order(&mut s, 0, &[ids[1]], Order::Wait).unwrap();
    order(&mut s, 0, &[ids[2]], Order::Sentry).unwrap();
    order(&mut s, 0, &[ids[3]], go_to(&[(13, 10), (14, 10)])).unwrap();
    let w = wizard(&s, 0);
    assert_eq!(
        units::unit_cycle(&s, w, None),
        Some(UnitId(ids[4])),
        "only the unordered unit is ready"
    );
    assert_eq!(units::unit_cycle(&s, w, Some(UnitId(ids[4]))), None);
    assert_eq!(
        units::unit_cycle(&s, wizard(&s, 1), None),
        None,
        "another wizard's units"
    );
}

#[test]
fn unit_cycle_walks_ready_units_in_id_order() {
    let mut s = game();
    let a = spawn(&mut s, 0, 10, 10);
    let b = spawn(&mut s, 0, 11, 10);
    let c = spawn(&mut s, 0, 12, 10);
    let w = wizard(&s, 0);
    assert_eq!(units::unit_cycle(&s, w, None), Some(UnitId(a)));
    assert_eq!(units::unit_cycle(&s, w, Some(UnitId(a))), Some(UnitId(b)));
    assert_eq!(units::unit_cycle(&s, w, Some(UnitId(b))), Some(UnitId(c)));
}

#[test]
fn a_refused_order_changes_nothing() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let before = s.hash();
    let _ = order(&mut s, 0, &[u], go_to(&[(5, 5), (7, 5)]));
    assert_eq!(s.hash(), before);
}

/// An enemy city founded on the path of a Go To is walked around; an order onto the
/// city itself is refused ().
#[test]
fn a_goto_goes_around_an_enemy_city_founded_on_its_path() {
    use mysteries_core::state::{City, Components, OWNER};
    use mysteries_core::tx::transact;
    use mysteries_std::value::Value;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5), (7, 5), (8, 5)])).unwrap();
    // An enemy city founded on (7, 5) after the order stands.
    let foe = wizard(&s, 1);
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(OWNER.into(), Value::Int(i64::from(foe.0)));
        tx.create_city(City { x: 7, y: 5, c });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let blocked = spawn(&mut s, 0, 5, 5);
    let to_target = go_to(&[(5, 5), (6, 5), (7, 5)]);
    assert!(order(&mut s, 0, &[blocked], to_target).is_err());
    for _ in 0..3 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
        assert_ne!(pos(&s, u), (7, 5), "never onto the enemy city");
    }
    assert_eq!(pos(&s, u), (8, 5), "around the enemy city");
    assert_eq!(units::standing_order(&s, UnitId(u)), None, "arrived");
}

/// A guardian (owner-less unit) on the path of a Go To is walked around; an order onto the
/// guardian itself is refused ().
#[test]
fn a_goto_goes_around_a_guardian_on_its_path() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5), (7, 5), (8, 5)])).unwrap();
    // A guardian settles on (7, 5) after the order stands.
    transact(&mut s, |tx| {
        tx.create_unit(Unit {
            x: 7,
            y: 5,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let blocked = spawn(&mut s, 0, 5, 5);
    let to_target = go_to(&[(5, 5), (6, 5), (7, 5)]);
    assert!(order(&mut s, 0, &[blocked], to_target).is_err());
    for _ in 0..3 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
        assert_ne!(pos(&s, u), (7, 5), "never onto the guardian");
    }
    assert_eq!(pos(&s, u), (8, 5), "around the guardian");
    assert_eq!(units::standing_order(&s, UnitId(u)), None, "arrived");
}

/// an explorer never steps onto a tile held by guardians (owner-less units).
#[test]
fn an_explorer_never_steps_onto_guardian_tiles() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let neighbours = [
        (-1i32, -1i32),
        (0, -1),
        (1, -1),
        (-1, 0),
        (1, 0),
        (-1, 1),
        (0, 1),
        (1, 1),
    ];
    transact(&mut s, |tx| {
        for (dx, dy) in neighbours {
            tx.create_unit(Unit {
                x: (5 + dx) as u16,
                y: (5 + dy) as u16,
                c: Components::new(),
                owner: None,
                moves_left: 2,
            });
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    order(&mut s, 0, &[u], Order::Explore).unwrap();
    for _ in 0..5 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
    }
    assert_eq!(pos(&s, u), (5, 5), "every neighbour holds a guardian");
}

/// an explorer respects `max_stack`: a neighbour already holding a full stack blocks the step.
#[test]
fn an_explorer_respects_max_stack() {
    use mysteries_core::tx::transact;
    let mut s = game();
    s.ruleset_mut().max_stack = 1;
    let u = spawn(&mut s, 0, 5, 5);
    let neighbours = [
        (-1i32, -1i32),
        (0, -1),
        (1, -1),
        (-1, 0),
        (1, 0),
        (-1, 1),
        (0, 1),
        (1, 1),
    ];
    for (dx, dy) in neighbours {
        spawn(&mut s, 0, (5 + dx) as u16, (5 + dy) as u16);
    }
    order(&mut s, 0, &[u], Order::Explore).unwrap();
    for _ in 0..5 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
    }
    assert_eq!(pos(&s, u), (5, 5), "every neighbour holds a full stack");
}

/// a Sentry wakes when an enemy moves into its adjacent range, and stays asleep while
/// the enemy keeps away.
#[test]
fn a_sentry_wakes_when_an_enemy_moves_adjacent() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let sentry = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[sentry], Order::Sentry).unwrap();
    let foe = spawn(&mut s, 1, 8, 5);
    assert_eq!(
        units::standing_order(&s, UnitId(sentry)),
        Some(Order::Sentry),
        "the spawn is not beside the sentry"
    );
    // The enemy steps to two squares away: still not beside the sentry.
    moves(&mut s, 1, &[foe], &[(8, 5), (7, 5)]).unwrap();
    assert_eq!(
        units::standing_order(&s, UnitId(sentry)),
        Some(Order::Sentry),
        "the enemy is still two squares away"
    );
    // One more step — next turn, points refilled — brings it beside the sentry.
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    moves(&mut s, 1, &[foe], &[(7, 5), (6, 5)]).unwrap();
    assert_eq!(
        units::standing_order(&s, UnitId(sentry)),
        None,
        "an enemy beside a sentry wakes it"
    );
}

/// `Clear` takes back the turn order and the standing order: the unit has no order component left,
/// is ready again in the unit cycle, and does not walk at the next turn start.
#[test]
fn clear_takes_back_every_order() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let clean = s.units.get(&UnitId(u)).unwrap().c.clone();
    order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5), (7, 5)])).unwrap();
    order(&mut s, 0, &[u], Order::Done).unwrap();
    order(&mut s, 0, &[u], Order::Clear).unwrap();
    assert_eq!(s.units.get(&UnitId(u)).unwrap().c, clean);
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(pos(&s, u), (5, 5));
}

/// An enemy unit moving via `Order::GoTo` or `Order::Explore` at turn start wakes adjacent
/// `Order::Sentry` units, just like spec movement.
#[test]
fn explore_and_goto_wake_enemy_sentries() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let sentry_goto = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[sentry_goto], Order::Sentry).unwrap();
    let goto_foe = spawn(&mut s, 1, 7, 5);
    order(&mut s, 1, &[goto_foe], go_to(&[(7, 5), (6, 5)])).unwrap();

    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(pos(&s, goto_foe), (6, 5));
    assert_eq!(
        units::standing_order(&s, UnitId(sentry_goto)),
        None,
        "an enemy GoTo beside a sentry wakes it"
    );

    // Now test Explore: surround an exploring foe with sentries on all 8 neighbours so any step
    // wakes at least one sentry, or place a sentry on the tile the explorer actually steps onto.
    let mut s2 = game();
    let explorer = spawn(&mut s2, 1, 5, 5);
    order(&mut s2, 1, &[explorer], Order::Explore).unwrap();
    let mut sentries = Vec::new();
    for dy in -1i32..=1 {
        for dx in -1i32..=1 {
            if (dx, dy) == (0, 0) {
                continue;
            }
            // Place sentries 2 tiles away in every direction so any 1-step explorer lands adjacent
            // to a sentry without being blocked by an enemy stack.
            let x = (5 + dx * 2) as u16;
            let y = (5 + dy * 2) as u16;
            let sid = spawn(&mut s2, 0, x, y);
            order(&mut s2, 0, &[sid], Order::Sentry).unwrap();
            sentries.push(sid);
        }
    }
    transact(&mut s2, mysteries_core::units::turn_start).unwrap();
    assert_ne!(pos(&s2, explorer), (5, 5), "explorer should step");
    assert!(
        sentries
            .iter()
            .any(|&sid| units::standing_order(&s2, UnitId(sid)).is_none()),
        "an enemy Explore stepping beside a sentry wakes it"
    );
}

#[test]
fn stack_goto_moves_together_at_slowest_unit_speed() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::state::UnitWriter;
    use mysteries_core::tx::transact;
    use mysteries_std::value::Value;
    let mut rs = ruleset();
    rs.unit_type_key = "core:unit/type".into();
    rs.unit_movement.insert(
        "fast".into(),
        UnitMovement {
            profile: units::WALKING.into(),
            capacity: 0,
            moves: Some(4),
        },
    );
    let mut s = two_seat_game(rs);
    let slow = spawn(&mut s, 0, 5, 5);
    let fast = spawn(&mut s, 0, 5, 5);
    transact(&mut s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(fast));
        w.set_component("core:unit/type".into(), Value::Text("fast".into()));
        w.set_moves_left(4);
        Ok(())
    })
    .unwrap();

    order(
        &mut s,
        0,
        &[slow, fast],
        go_to(&[(5, 5), (6, 5), (7, 5), (8, 5)]),
    )
    .unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(pos(&s, slow), (6, 5));
    assert_eq!(
        pos(&s, fast),
        (6, 5),
        "fast unit stays with slow unit on GoTo"
    );
    assert_eq!(s.units.get(&UnitId(slow)).unwrap().moves_left, 0);
    assert_eq!(s.units.get(&UnitId(fast)).unwrap().moves_left, 2);

    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(pos(&s, slow), (7, 5));
    assert_eq!(pos(&s, fast), (7, 5), "stack continues together on turn 2");
}

#[test]
fn stack_explore_moves_together_at_slowest_unit_speed() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::state::UnitWriter;
    use mysteries_core::tx::transact;
    use mysteries_std::value::Value;
    let mut rs = ruleset();
    rs.unit_type_key = "core:unit/type".into();
    rs.unit_movement.insert(
        "fast".into(),
        UnitMovement {
            profile: units::WALKING.into(),
            capacity: 0,
            moves: Some(4),
        },
    );
    let mut s = two_seat_game(rs);
    let slow = spawn(&mut s, 0, 5, 5);
    let fast = spawn(&mut s, 0, 5, 5);
    transact(&mut s, |tx| {
        let mut w = UnitWriter::new(tx, UnitId(fast));
        w.set_component("core:unit/type".into(), Value::Text("fast".into()));
        w.set_moves_left(4);
        Ok(())
    })
    .unwrap();

    order(&mut s, 0, &[slow, fast], Order::Explore).unwrap();
    for turn in 0..4 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
        assert_eq!(
            pos(&s, slow),
            pos(&s, fast),
            "exploring stack stays together on turn {turn}"
        );
    }
}

fn set_plane_explored(s: &mut GameState, seat: u8, explored: bool, except: &[(u16, u16)]) {
    use mysteries_core::tx::transact;
    use mysteries_map::FogLayer;

    let plane = s.map.plane(0).unwrap().clone();
    let val = u32::from(explored);
    let other = u32::from(!explored);
    transact(s, |tx| {
        for y in 0..plane.height {
            for x in 0..plane.width {
                let v = if except.contains(&(x, y)) { other } else { val };
                tx.set_fog(t(x, y), seat, FogLayer::Explored, v)?;
            }
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
}

/// exploring units prefer passable steps that reveal the most unexplored tiles.
#[test]
fn explore_prefers_step_revealing_most_unexplored_tiles() {
    use mysteries_core::tx::transact;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    // Mark the whole plane explored except 5 tiles to the east (revealed only by stepping to
    // (6, 5)) and 1 tile to the west (revealed by stepping to (4, 5)).
    let unexplored = [(8, 3), (8, 4), (8, 5), (8, 6), (8, 7), (2, 5)];
    set_plane_explored(&mut s, 0, true, &unexplored);

    order(&mut s, 0, &[u], Order::Explore).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u),
        (6, 5),
        "explorer should step east to reveal all 5 unexplored tiles"
    );
}

/// when every adjacent move reveals 0 new tiles, explorer heads toward the nearest
/// unexplored frontier on the plane.
#[test]
fn explore_heads_toward_nearest_unexplored_frontier_when_adjacent_explored() {
    use mysteries_core::tx::transact;
    use mysteries_map::FogLayer;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    set_plane_explored(&mut s, 0, true, &[(12, 5)]);

    order(&mut s, 0, &[u], Order::Explore).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u),
        (6, 5),
        "explorer should step toward the distant unexplored tile at (12, 5)"
    );
    // Keep exploring until (12, 5) is within sight radius (x >= 10).
    for _ in 0..4 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
    }
    let idx = s.map.index(t(12, 5)).unwrap();
    assert_eq!(
        s.map.fog(FogLayer::Explored, 0, idx),
        Some(1),
        "explorer should reach and reveal the distant frontier"
    );
}

/// when the entire plane is already explored, explorer falls back to a passable step.
#[test]
fn explore_falls_back_when_plane_is_fully_explored() {
    use mysteries_core::tx::transact;

    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    set_plane_explored(&mut s, 0, true, &[]);

    order(&mut s, 0, &[u], Order::Explore).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_ne!(
        pos(&s, u),
        (5, 5),
        "explorer still steps to a passable neighbour when everything is explored"
    );
}

/// a 1-MP exploring unit (2 half-points) crosses woods/hills (cost > 2) toward
/// unexplored tiles instead of rejecting them and moving randomly on surrounding plains.
#[test]
fn explore_crosses_woods_and_hills_toward_unexplored_tiles() {
    use mysteries_core::tx::transact;
    use mysteries_map::FogLayer;

    const FOREST: u32 = 1;
    const HILLS: u32 = 2;

    let mut rs = ruleset();
    rs.move_costs.set(units::WALKING, FOREST as u8, 4);
    rs.move_costs.set(units::WALKING, HILLS as u8, 6);
    let mut s = two_seat_game(rs);

    // Surround the east side with forest and hills; leave plains to the west so a buggy
    // explorer that rejects cost > points would flee west instead of crossing woods/hills.
    for y in 0..11 {
        set_terrain(&mut s, 6, y, FOREST);
        set_terrain(&mut s, 7, y, HILLS);
        set_terrain(&mut s, 8, y, FOREST);
    }
    let u = spawn(&mut s, 0, 5, 5);
    set_plane_explored(&mut s, 0, true, &[(10, 5)]);

    order(&mut s, 0, &[u], Order::Explore).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u),
        (6, 5),
        "explorer should enter the forest tile toward the unexplored frontier"
    );
    assert_eq!(
        s.units.get(&UnitId(u)).unwrap().moves_left,
        0,
        "entering a higher-cost forest tile spends all remaining movement points"
    );

    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u),
        (7, 5),
        "explorer should continue into the hills tile toward the unexplored frontier"
    );

    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u).0,
        8,
        "explorer should step into the forest column x = 8 to reveal (10, 5)"
    );
    let idx = s.map.index(t(10, 5)).unwrap();
    assert_eq!(
        s.map.fog(FogLayer::Explored, 0, idx),
        Some(1),
        "explorer should reveal (10, 5) after crossing woods and hills"
    );
}

/// explorer pathfinds around impassable barriers and ignores unreachable unexplored
/// islands, rather than oscillating against a shore.
#[test]
fn explore_routes_around_ocean_toward_reachable_frontier() {
    use mysteries_core::tx::transact;

    let mut s = game();
    // Enclose an unexplored island at (9, 5) in ocean so it is unreachable by walking.
    for x in 7..=11 {
        for y in 3..=7 {
            if (x, y) != (9, 5) {
                set_terrain(&mut s, x, y, OCEAN);
            }
        }
    }
    // Place a reachable unexplored tile to the west at (1, 5), farther geometrically than (9, 5).
    let u = spawn(&mut s, 0, 5, 5);
    set_plane_explored(&mut s, 0, true, &[(9, 5), (1, 5)]);

    order(&mut s, 0, &[u], Order::Explore).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    assert_eq!(
        pos(&s, u),
        (4, 5),
        "explorer should head west toward reachable (1, 5) instead of walking into the ocean toward (9, 5)"
    );
}

/// A Go To looks for its way again at every turn start: a foe that steps onto the path is walked around.
#[test]
fn goto_walks_around_a_foe_that_steps_onto_the_path() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    order(
        &mut s,
        0,
        &[u],
        go_to(&[(5, 5), (6, 5), (7, 5), (8, 5), (9, 5)]),
    )
    .unwrap();
    let foe = spawn(&mut s, 1, 6, 5);
    for _ in 0..6 {
        transact(&mut s, units::turn_start).unwrap();
        assert_ne!(pos(&s, u), pos(&s, foe));
    }
    assert_eq!(pos(&s, u), (9, 5));
}

/// A foe on explored ground out of sight neither refuses the order nor ends it: the stack finds it on
/// the way and goes around. A direct move stops before it.
#[test]
fn a_foe_out_of_sight_neither_refuses_nor_ends_a_walk() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let scout = spawn(&mut s, 0, 10, 5);
    let u = spawn(&mut s, 0, 4, 5);
    // The scout has seen the ground and goes away; then the foe comes.
    transact(&mut s, |tx| {
        units::teleport(tx, UnitId(scout), t(40, 30));
        units::stamp_wizard(tx, wizard(tx.state(), 0))
    })
    .unwrap();
    let foe = spawn(&mut s, 1, 9, 5);
    let path: Vec<(u16, u16)> = (4..=12).map(|x| (x, 5)).collect();
    order(&mut s, 0, &[u], go_to(&path)).unwrap();
    for _ in 0..12 {
        transact(&mut s, units::turn_start).unwrap();
        assert_ne!(pos(&s, u), pos(&s, foe));
    }
    assert_eq!(pos(&s, u), (12, 5));
}

/// A foe seen on the target ends the Go To: the stack does not advance and never attacks by itself.
#[test]
fn a_goto_ends_when_a_foe_is_seen_on_its_target() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[u], go_to(&[(5, 5), (6, 5), (7, 5)])).unwrap();
    spawn(&mut s, 1, 7, 5);
    transact(&mut s, units::turn_start).unwrap();
    assert_eq!(pos(&s, u), (5, 5));
    assert_eq!(units::standing_order(&s, UnitId(u)), None);
}

/// design: a patrolling unit guards its place. It stays through any number of turns, also with
/// unexplored land beside it and an enemy next to it, and keeps the order.
#[test]
fn a_patrol_stays_where_it_is_until_it_gets_another_order() {
    use mysteries_core::tx::transact;
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    order(&mut s, 0, &[u], Order::Patrol).unwrap();
    let foe = spawn(&mut s, 1, 8, 5);
    for _ in 0..5 {
        transact(&mut s, mysteries_core::units::turn_start).unwrap();
        assert_eq!(pos(&s, u), (5, 5));
    }
    moves(&mut s, 1, &[foe], &[(8, 5), (7, 5)]).unwrap();
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    moves(&mut s, 1, &[foe], &[(7, 5), (6, 5)]).unwrap();
    assert_eq!(units::standing_order(&s, UnitId(u)), Some(Order::Patrol));
    transact(&mut s, mysteries_core::units::turn_start).unwrap();
    moves(&mut s, 0, &[u], &[(5, 5), (4, 5)]).unwrap();
    assert_eq!(units::standing_order(&s, UnitId(u)), None, "a move ends it");
}
