//! Unit moves, orders, the unit cycle and vision on move (T-031; AT-UNT-07 subset, AT-WLD-02,
//! AT-WLD-04). Commands go through `apply_envelope`, so each check is a real command.

use crate::common::{moves, row, run, set_terrain, spawn, t, two_seat_game, wizard};
use mysteries_core::ruleset::Ruleset;
use mysteries_core::units;
use mysteries_core::{Command, EventKind, GameState, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::FogLayer;
use mysteries_std::ids::{SeatId, UnitId};

const PLAIN: u32 = 0;
const FOREST: u32 = 1;
const OCEAN: u32 = 3;
const MOUNTAIN: u32 = 4;

/// Half points: plain 2 (1 MP), forest 4 (2 MP), mountain 6 (3 MP); the forester pays 2 (1 MP) in
/// forest.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    costs.set(units::WALKING, FOREST as u8, 4);
    costs.set("forester", FOREST as u8, 2);
    costs.set(units::WALKING, MOUNTAIN as u8, 6);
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

/// Two seats with a wizard each, on a 60 × 40 map that wraps east–west.
fn game() -> GameState {
    two_seat_game(ruleset())
}

fn pos(s: &GameState, unit: u32) -> (u16, u16) {
    let u = row(s, unit);
    (u.x, u.y)
}

fn explored(s: &GameState, seat: u8, x: u16, y: u16) -> bool {
    let i = s.map.index(t(x, y)).unwrap();
    s.map.fog(FogLayer::Explored, seat, i) == Some(1)
}

#[test]
fn spawn_is_owned_by_the_seat_wizard_with_full_points_and_sees_around_it() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let r = row(&s, u);
    assert_eq!(r.owner, Some(wizard(&s, 0)));
    assert_eq!(r.moves_left, 2);
    assert!(explored(&s, 0, 7, 5), "radius 2 is seen");
    assert!(!explored(&s, 0, 8, 5));
    assert!(!explored(&s, 1, 5, 5), "the other seat sees nothing");
}

#[test]
fn a_move_across_the_seam_wraps_and_spends_the_points() {
    let mut s = game();
    let u = spawn(&mut s, 0, 59, 0);
    moves(&mut s, 0, &[u], &[(59, 0), (0, 0)]).unwrap();
    assert_eq!(pos(&s, u), (0, 0));
    assert_eq!(row(&s, u).moves_left, 0, "plain costs 2 half points");
}

#[test]
fn a_step_off_the_north_edge_is_refused_and_changes_nothing() {
    let mut s = game();
    let u = spawn(&mut s, 0, 0, 0);
    let before = s.hash();
    // North of row 0 is not on the map; the wire form has no negative rows.
    let refused = moves(&mut s, 0, &[u], &[(0, 0), (0, u16::MAX)]);
    assert_eq!(refused.map(|_| ()), Err(Reject::OutOfBounds));
    assert_eq!(s.hash(), before);
}

#[test]
fn a_partial_move_stops_where_the_points_run_out() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let out = moves(&mut s, 0, &[u], &[(5, 5), (6, 5), (7, 5)]).unwrap();
    assert_eq!(pos(&s, u), (6, 5));
    assert_eq!(row(&s, u).moves_left, 0);
    let moved: Vec<_> = out
        .events
        .iter()
        .filter(|e| matches!(e.kind, EventKind::Moved { .. }))
        .collect();
    assert_eq!(moved.len(), 1);
    assert_eq!(
        moved[0].vis,
        mysteries_core::Visibility::Tile {
            plane: 0,
            x: 6,
            y: 5
        }
    );
}

#[test]
fn a_unit_with_no_points_left_is_refused_and_changes_nothing() {
    let mut s = game();
    set_terrain(&mut s, 7, 5, FOREST);
    let u = spawn(&mut s, 0, 5, 5);
    moves(&mut s, 0, &[u], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(row(&s, u).moves_left, 0);
    let before = s.hash();
    for to in [(7, 5), (6, 6)] {
        assert_eq!(
            moves(&mut s, 0, &[u], &[(6, 5), to]).map(|_| ()),
            Err(Reject::NoMovePoints)
        );
    }
    assert_eq!(s.hash(), before);
}

/// T-946: a 1-MP unit (2 half points) with its full allowance enters forest (4) and mountains (6)
/// and ends with no points, one square a turn (standard `core rule`).
#[test]
fn a_one_mp_unit_always_takes_one_step_into_rough_terrain() {
    for (terrain, cost) in [(FOREST, 4), (MOUNTAIN, 6)] {
        let mut s = game();
        set_terrain(&mut s, 6, 5, terrain);
        set_terrain(&mut s, 7, 5, terrain);
        let u = spawn(&mut s, 0, 5, 5);
        let out = moves(&mut s, 0, &[u], &[(5, 5), (6, 5), (7, 5)]).unwrap();
        assert_eq!(pos(&s, u), (6, 5), "cost {cost}: one square, then stop");
        assert_eq!(row(&s, u).moves_left, 0);
        let moved = out
            .events
            .iter()
            .filter(|e| matches!(e.kind, EventKind::Moved { .. }))
            .count();
        assert_eq!(moved, 1);
    }
}

/// T-946: points left over from a cheaper step also start one dear step, which uses up the rest;
/// no step follows it.
#[test]
fn points_left_start_one_dear_step_and_the_walk_stops_there() {
    let mut s = game();
    s.ruleset_mut().move_points = 4;
    set_terrain(&mut s, 7, 5, MOUNTAIN);
    let u = spawn(&mut s, 0, 5, 5);
    assert_eq!(row(&s, u).moves_left, 4);
    moves(&mut s, 0, &[u], &[(5, 5), (6, 5), (7, 5), (8, 5)]).unwrap();
    assert_eq!(pos(&s, u), (7, 5));
    assert_eq!(row(&s, u).moves_left, 0);
}

/// T-946: a Go To across mountains advances one square a turn and arrives (it used to wait
/// forever, design).
#[test]
fn a_go_to_across_mountains_advances_one_square_a_turn() {
    let mut s = game();
    // A range too long to walk around.
    for y in 0..12 {
        set_terrain(&mut s, 6, y, MOUNTAIN);
        set_terrain(&mut s, 7, y, MOUNTAIN);
    }
    let u = spawn(&mut s, 0, 5, 5);
    run(
        &mut s,
        0,
        Command::UnitOrder {
            units: vec![u],
            order: units::Order::GoTo {
                path: vec![t(5, 5), t(6, 5), t(7, 5), t(8, 5)],
            },
        },
    )
    .unwrap();
    for expected in [(6, 5), (7, 5), (8, 5)] {
        mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
        assert_eq!(pos(&s, u), expected);
        assert_eq!(row(&s, u).moves_left, 0);
    }
    assert_eq!(units::standing_order(&s, UnitId(u)), None, "arrived");
}

#[test]
fn illegal_paths_are_refused_with_a_reason() {
    let mut s = game();
    set_terrain(&mut s, 6, 5, OCEAN);
    let u = spawn(&mut s, 0, 5, 5);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[u], &[(5, 5)]).map(|_| ()),
        Err(Reject::PathTooShort)
    );
    assert_eq!(
        moves(&mut s, 0, &[u], &[(5, 5), (7, 5)]).map(|_| ()),
        Err(Reject::PathBroken(1)),
        "two tiles apart is not one step"
    );
    assert_eq!(
        moves(&mut s, 0, &[u], &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::PathBlocked(1)),
        "ocean is closed to walkers"
    );
    assert_eq!(
        moves(&mut s, 0, &[u], &[(4, 5), (5, 5)]).map(|_| ()),
        Err(Reject::NotOnPathStart(u))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn only_the_owning_seat_moves_a_unit_and_stacks_are_checked() {
    let mut s = game();
    let mine = spawn(&mut s, 0, 5, 5);
    let theirs = spawn(&mut s, 1, 5, 5);
    assert_eq!(
        moves(&mut s, 0, &[theirs], &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::NotYourUnit(theirs))
    );
    assert_eq!(
        moves(&mut s, 0, &[mine, mine], &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::DuplicateUnit(mine))
    );
    assert_eq!(
        moves(&mut s, 0, &[], &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::EmptyStack)
    );
}

#[test]
fn a_step_into_sight_reports_the_revealed_flag() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let out = moves(&mut s, 0, &[u], &[(5, 5), (6, 5)]).unwrap();
    assert!(out.revealed, "a step east sees 8,5, which was out of sight");
    assert!(explored(&s, 0, 8, 5));
}

#[test]
fn a_stack_moves_together_up_to_the_stack_limit() {
    let mut s = game();
    let stack: Vec<u32> = (0..10).map(|_| spawn(&mut s, 0, 5, 5)).collect();
    assert_eq!(
        moves(&mut s, 0, &stack, &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::StackTooLarge(9))
    );
    moves(&mut s, 0, &stack[..9], &[(5, 5), (6, 5)]).unwrap();
    for u in &stack[..9] {
        assert_eq!(pos(&s, *u), (6, 5));
    }
    assert_eq!(pos(&s, stack[9]), (5, 5), "the tenth unit stayed behind");
}

#[test]
fn the_move_cost_query_reads_profile_costs_in_half_points() {
    let s = game();
    assert_eq!(units::move_cost(&s, units::WALKING, t(1, 1)), Some(2));
    let mut s = s;
    set_terrain(&mut s, 2, 2, FOREST);
    assert_eq!(units::move_cost(&s, units::WALKING, t(2, 2)), Some(4));
    assert_eq!(units::move_cost(&s, "forester", t(2, 2)), Some(2));
    set_terrain(&mut s, 3, 3, OCEAN);
    assert_eq!(units::move_cost(&s, units::WALKING, t(3, 3)), None);
}

/// T-156: a spawn on a tile the walking profile cannot enter is refused, and the
/// refusal changes nothing. A spawn on plain is unchanged.
#[test]
fn a_spawn_on_a_tile_the_walking_profile_cannot_enter_is_refused() {
    let mut s = game();
    s.ruleset_mut().unit_type_key = "core:unit/type".into();
    s.ruleset_mut().spawn_type = "spearmen".into();
    set_terrain(&mut s, 3, 3, OCEAN);
    let before = s.hash();
    assert_eq!(
        run(&mut s, 0, Command::Spawn { x: 3, y: 3 }).map(|_| ()),
        Err(Reject::SpawnClosed)
    );
    assert_eq!(s.hash(), before, "a refused spawn writes nothing");
}

/// T-156: an untyped spawn has no profile yet, so it is not checked (the transport tests type
/// their ships after the spawn).
#[test]
fn an_untyped_spawn_on_ocean_is_not_checked() {
    let mut s = game();
    set_terrain(&mut s, 3, 3, OCEAN);
    spawn(&mut s, 0, 3, 3);
}

#[test]
fn a_spawn_on_plain_is_unchanged() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    assert_eq!(pos(&s, u), (5, 5));
    assert_eq!(row(&s, u).moves_left, 2);
}

#[test]
fn a_path_preview_is_the_cheapest_path_over_explored_tiles_with_its_cost() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 10, 10);
    let (path, cost) =
        units::path_preview(&s, SeatId(0), UnitId(unit), t(12, 10)).expect("a path in sight");
    // Two steps; the middle tile is one of two equal-cost choices.
    assert_eq!(path.len(), 3);
    assert_eq!(path.first(), Some(&t(10, 10)));
    assert_eq!(path.last(), Some(&t(12, 10)));
    // Two plain steps at 2 half points each.
    assert_eq!(cost, 4);
}

#[test]
fn a_path_preview_reveals_nothing_the_seat_has_not_explored() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 10, 10);
    // (13, 10) is one step beyond the spawn's sight (radius 2 covers up to x = 12).
    assert!(!explored(&s, 0, 13, 10));
    let expected = units::path_preview(&s, SeatId(0), UnitId(unit), t(13, 10))
        .expect("unexplored tile can still be path-previewed");
    assert_eq!(expected.0.first(), Some(&t(10, 10)));
    assert_eq!(expected.0.last(), Some(&t(13, 10)));
    assert_eq!(expected.1, 6);
    // Whatever the hidden terrain is (Forest, Mountain, Ocean), the preview path and cost match.
    for terrain in [FOREST, MOUNTAIN, OCEAN, PLAIN] {
        set_terrain(&mut s, 13, 10, terrain);
        assert_eq!(
            units::path_preview(&s, SeatId(0), UnitId(unit), t(13, 10)),
            Some(expected.clone())
        );
    }
}

#[test]
fn only_the_owning_seat_gets_a_path_preview_and_unknown_units_get_none() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 10, 10);
    assert_eq!(
        units::path_preview(&s, SeatId(1), UnitId(unit), t(12, 10)),
        None
    );
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(999), t(12, 10)),
        None
    );
}

/// a move whose path runs over a tile a foe holds in fog must never stack the mover on
/// the foe: the path stops strictly before the foe tile (or is refused), and no battle is needed
/// for a tile the mover never enters.
#[test]
fn a_move_over_a_hidden_foe_stack_never_ends_on_the_foe_tile() {
    let mut s = game();
    let a = spawn(&mut s, 0, 5, 5);
    let foe = spawn(&mut s, 1, 8, 5);
    assert!(
        !explored(&s, 0, 8, 5),
        "the foe tile is beyond the spawn disc"
    );
    let before = s.hash();
    match moves(&mut s, 0, &[a], &[(5, 5), (6, 5), (7, 5), (8, 5), (9, 5)]) {
        Ok(_) => {
            assert_ne!(
                pos(&s, a),
                (8, 5),
                "the mover never stacks on the hidden foe tile"
            );
            assert!(s.battles.is_empty(), "no battle without a contact");
        }
        Err(Reject::EnemyOnPath(_)) | Err(Reject::Engaged(_)) => {
            assert_eq!(s.hash(), before, "a rejected command changes nothing");
        }
        Err(other) => panic!("unexpected rejection: {other:?}"),
    }
    assert_eq!(row(&s, foe).x, 8);
}

/// an enemy on the target tile of a move is an attack (the stack stops on the square
/// before it) — never a silent stack on the foe.
#[test]
fn a_move_onto_a_foe_tile_attacks_instead_of_stacking() {
    let mut s = game();
    *s.ruleset_mut() = Ruleset {
        move_points: 6,
        ..ruleset()
    };
    let a = spawn(&mut s, 0, 5, 5);
    let foe = spawn(&mut s, 1, 8, 5);
    let _ = foe;
    moves(&mut s, 0, &[a], &[(5, 5), (6, 5), (7, 5), (8, 5)]).unwrap();
    assert_eq!(pos(&s, a), (7, 5), "the mover stops before the foe tile");
    assert_eq!(
        s.battles.len(),
        1,
        "the move into the foe tile is an attack"
    );
}

/// a neutral creature (a unit with no owner, like a lair guardian) blocks a path like
/// an enemy: a move through its tile on explored ground is refused, and the mover never stacks
/// on it.
#[test]
fn a_move_through_a_neutral_stack_is_refused_not_walked_through() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    // (7, 5) sits inside the spawn disc of radius 2, so the neutral tile is explored.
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
    let a = spawn(&mut s, 0, 5, 5);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[a], &[(5, 5), (6, 5), (7, 5), (8, 5)]).map(|_| ()),
        Err(Reject::EnemyOnPath(2)),
        "the neutral tile on the path refuses the move"
    );
    assert_eq!(s.hash(), before, "a rejected command changes nothing");
    assert_ne!(pos(&s, a), (7, 5));
}

/// a Go To order whose path runs through a neutral creature's tile is refused at order
/// time, so the unit never walks into it at turn start.
#[test]
fn a_goto_through_a_neutral_stack_is_refused_at_order_time() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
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
    let a = spawn(&mut s, 0, 5, 5);
    let before = s.hash();
    assert_eq!(
        run(
            &mut s,
            0,
            Command::UnitOrder {
                units: vec![a],
                order: units::Order::GoTo {
                    path: vec![t(5, 5), t(6, 5), t(7, 5), t(8, 5)]
                },
            },
        )
        .map(|_| ()),
        Err(Reject::EnemyOnPath(2)),
    );
    assert_eq!(s.hash(), before);
}

/// the preview of a move to a tile only reachable through a visible neutral stack is
/// refused outright, while a preview ending on the stack itself (an attack or an encounter)
/// still shows the way to its square.
#[test]
fn a_path_preview_refuses_a_corridor_held_by_a_neutral_stack() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    // Reveal the far side so the ocean barrier around (7, 5) is explored, leaving (6, 5) as the only entry.
    spawn(&mut s, 0, 8, 5);
    for (ox, oy) in [(6, 4), (6, 6), (7, 4), (7, 6), (8, 4), (8, 5), (8, 6)] {
        set_terrain(&mut s, ox, oy, OCEAN);
    }
    transact(&mut s, |tx| {
        tx.create_unit(Unit {
            x: 6,
            y: 5,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let a = spawn(&mut s, 0, 5, 5);
    assert!(
        explored(&s, 0, 6, 5),
        "the neutral tile is in the spawn's sight"
    );
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(a), t(7, 5)),
        None,
        "the corridor is held: no legal path past it"
    );
    let (path, _cost) = units::path_preview(&s, SeatId(0), UnitId(a), t(6, 5))
        .expect("the neutral tile itself stays reachable as an encounter");
    assert_eq!(path.last(), Some(&t(6, 5)));
}

#[test]
fn a_path_preview_routes_around_a_visible_uncleared_portal_without_local_guardians() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 5, 5);
    // Place an uncleared portal at (6, 5) on plane 0 -> (6, 5) on plane 1.
    // On a client ViewHandle, the guardians on plane 1 are not visible/present, yet (6, 5) is
    // visible on plane 0. Path preview must still route around the uncleared portal.
    mysteries_core::tx::transact(&mut s, |tx| {
        let _ = tx.create_site(mysteries_core::state::Site {
            plane: 0,
            x: 6,
            y: 5,
            portal_to: Some(mysteries_map::TileRef {
                plane: 1,
                x: 6,
                y: 5,
            }),
            c: mysteries_core::state::Components::new(),
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let idx_portal = s.map.index(t(6, 5)).unwrap();
    assert_eq!(
        s.map.fog(mysteries_map::FogLayer::Visible, 0, idx_portal),
        Some(1)
    );
    let (path, _cost) = units::path_preview(&s, SeatId(0), UnitId(unit), t(7, 5))
        .expect("route around visible uncleared portal");
    assert!(
        !path.contains(&t(6, 5)),
        "path should route around visible uncleared portal: {path:?}"
    );
}

#[test]
fn a_path_preview_routes_around_an_explored_uncleared_site() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 5, 5);
    // Explore (6, 5) and (7, 5) and surrounding tiles, then place an uncleared site at (6, 5)
    // outside current vision.
    let idx_site = s.map.index(t(6, 5)).unwrap();
    let idx_dest = s.map.index(t(7, 5)).unwrap();
    let idx_up = s.map.index(t(6, 4)).unwrap();
    s.map
        .write_fog(mysteries_map::FogLayer::Explored, 0, idx_site, 1)
        .unwrap();
    s.map
        .write_fog(mysteries_map::FogLayer::Explored, 0, idx_dest, 1)
        .unwrap();
    s.map
        .write_fog(mysteries_map::FogLayer::Explored, 0, idx_up, 1)
        .unwrap();
    s.map
        .write_fog(mysteries_map::FogLayer::Visible, 0, idx_site, 0)
        .unwrap();
    mysteries_core::tx::transact(&mut s, |tx| {
        let _ = tx.create_site(mysteries_core::state::Site {
            plane: 0,
            x: 6,
            y: 5,
            portal_to: None,
            c: mysteries_core::state::Components::new(),
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let (path, _cost) = units::path_preview(&s, SeatId(0), UnitId(unit), t(7, 5))
        .expect("route around uncleared site");
    assert!(
        !path.contains(&t(6, 5)),
        "path should route around explored uncleared site: {path:?}"
    );
}

/// the path preview never routes through a tile a visible foe stack holds; it stops
/// before the foe tile (the mover would have to stop short anyway).
#[test]
fn a_path_preview_stops_before_a_visible_foe_stack() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 5, 5);
    // A second unit of seat 0 reveals the foe tile (radius 2 around (10, 5) covers (8, 5)).
    spawn(&mut s, 0, 10, 5);
    let foe = spawn(&mut s, 1, 8, 5);
    let _ = foe;
    assert!(explored(&s, 0, 8, 5), "the foe tile is in sight");
    let (path, _cost) =
        units::path_preview(&s, SeatId(0), UnitId(unit), t(10, 5)).expect("a path beyond the foe");
    assert!(
        !path.contains(&t(8, 5)),
        "the preview never routes through the foe tile: {path:?}"
    );
}

#[test]
fn a_path_preview_routes_around_a_visible_foreign_stack_on_shortest_route() {
    let mut s = game();
    let unit = spawn(&mut s, 0, 5, 5);
    // Foe stands directly on the first step (6, 5) toward (7, 5); a detour through (5, 4)->(6, 4)->(7, 5) is open.
    spawn(&mut s, 1, 6, 5);
    assert!(explored(&s, 0, 6, 5));
    let (path, _cost) = units::path_preview(&s, SeatId(0), UnitId(unit), t(7, 5))
        .expect("a detour around the foe exists");
    assert_eq!(path.first(), Some(&t(5, 5)));
    assert_eq!(path.last(), Some(&t(7, 5)));
    assert!(!path.contains(&t(6, 5)));
}

/// T-046d: the legacy `Move` stamps the mover's wizard vision, as `UnitMove` and `Spawn` do, so a
/// unit walked out of its spawn disc stays in its owner's view.
#[test]
fn a_legacy_move_stamps_the_movers_vision() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    assert!(
        !explored(&s, 0, 10, 5),
        "out of the spawn disc before the walk"
    );
    for _ in 0..3 {
        run(
            &mut s,
            0,
            Command::Move {
                unit: u,
                dx: 1,
                dy: 0,
            },
        )
        .unwrap();
    }
    assert_eq!(pos(&s, u), (8, 5));
    assert!(
        explored(&s, 0, 10, 5),
        "radius 2 around the moved unit is seen"
    );
    assert!(!explored(&s, 1, 8, 5), "the other seat sees nothing");
}

/// T-162: a patrol stream is dropped with its unit. Over many turns, with units spawned and
/// disbanded, the RNG rows follow the live patrollers and return to the baseline; they do not
/// grow with every unit that ever patrolled.
#[test]
fn patrol_streams_are_dropped_with_their_units() {
    let mut s = game();
    let baseline = s.rng.len();
    for round in 0..20u16 {
        let ids: Vec<u32> = (0..3)
            .map(|i| spawn(&mut s, 0, 5 + i, 5 + round % 5))
            .collect();
        run(
            &mut s,
            0,
            Command::UnitOrder {
                units: ids.clone(),
                order: units::Order::Explore,
            },
        )
        .unwrap();
        for _ in 0..5 {
            mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
        }
        assert_eq!(
            s.rng.len(),
            baseline + ids.len(),
            "one patrol stream per live patroller, round {round}"
        );
        let out = run(&mut s, 0, Command::UnitDisband { units: ids.clone() }).unwrap();
        let disbanded: Vec<u32> = out
            .events
            .iter()
            .filter_map(|e| match &e.kind {
                mysteries_core::EventKind::UnitDisbanded {
                    unit,
                    shortfall: false,
                    ..
                } => Some(*unit),
                _ => None,
            })
            .collect();
        assert_eq!(disbanded, ids, "disband emits UnitDisbanded per unit");
        assert_eq!(s.rng.len(), baseline, "round {round} left no stream behind");
    }
}

/// T-951: moving onto a square counts friendly non-cargo units already there against `max_stack`,
/// including partial stops, and Go To waits when the next square is full.
#[test]
fn t951_stack_limit_counts_existing_units_on_destination_and_go_to_waits() {
    let mut s = game();
    // 9 friendly units on (6, 5): a 10th unit cannot move onto it.
    let mut garrison: Vec<u32> = (0..9).map(|_| spawn(&mut s, 0, 6, 5)).collect();
    let extra = spawn(&mut s, 0, 5, 5);
    assert_eq!(
        moves(&mut s, 0, &[extra], &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::StackTooLarge(9))
    );
    assert_eq!(pos(&s, extra), (5, 5));

    // Partial move that would stop short on full (6, 5) is also refused.
    assert_eq!(
        moves(&mut s, 0, &[extra], &[(5, 5), (6, 5), (7, 5)]).map(|_| ()),
        Err(Reject::StackTooLarge(9))
    );
    assert_eq!(pos(&s, extra), (5, 5));

    // Disband 4 from (6, 5) -> 5 left. Moving a 5-unit stack fails; moving 4 succeeds (9 total).
    run(
        &mut s,
        0,
        Command::UnitDisband {
            units: garrison.drain(..4).collect(),
        },
    )
    .unwrap();
    let movers: Vec<u32> = (0..5).map(|_| spawn(&mut s, 0, 5, 5)).collect();
    assert_eq!(
        moves(&mut s, 0, &movers, &[(5, 5), (6, 5)]).map(|_| ()),
        Err(Reject::StackTooLarge(9))
    );
    moves(&mut s, 0, &movers[..4], &[(5, 5), (6, 5)]).unwrap();
    for u in &movers[..4] {
        assert_eq!(pos(&s, *u), (6, 5));
    }

    // (6, 5) now holds 9 units. A Go To through (6, 5) waits instead of overfilling it, then
    // advances once a slot frees.
    let walker = movers[4];
    run(
        &mut s,
        0,
        Command::UnitOrder {
            units: vec![walker],
            order: units::Order::GoTo {
                path: vec![t(5, 5), t(6, 5), t(7, 5)],
            },
        },
    )
    .unwrap();
    mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
    assert_eq!(pos(&s, walker), (5, 5), "waits while next square holds 9");
    assert!(matches!(
        units::standing_order(&s, UnitId(walker)),
        Some(units::Order::GoTo { .. })
    ));

    run(
        &mut s,
        0,
        Command::UnitDisband {
            units: vec![garrison[0]],
        },
    )
    .unwrap();
    mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
    assert_eq!(pos(&s, walker), (6, 5), "moves once a slot opens");
}

#[test]
fn t951_ship_cargo_does_not_count_against_square_stack_limit() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::transport;
    use mysteries_std::value::Value;

    let mut s = game();
    s.ruleset_mut()
        .move_costs
        .set(transport::SAILING, OCEAN as u8, 2);
    s.ruleset_mut().unit_type_key = "core:unit/type".into();
    s.ruleset_mut().unit_movement.insert(
        "test:ship".into(),
        UnitMovement {
            profile: transport::SAILING.into(),
            capacity: 4,
            moves: None,
        },
    );
    set_terrain(&mut s, 6, 5, OCEAN);

    // 8 units + 1 ship on (6, 5) = 9 non-cargo units on the square, plus 3 cargo units carried by
    // the ship (ship cargo does not count against the square's 9-unit limit).
    let ship = spawn(&mut s, 0, 6, 5);
    mysteries_core::tx::transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, UnitId(ship))
            .set_component("core:unit/type".into(), Value::Text("test:ship".into()));
        Ok::<_, Reject>(())
    })
    .unwrap();
    let cargo: Vec<u32> = (0..3).map(|_| spawn(&mut s, 0, 5, 5)).collect();
    moves(&mut s, 0, &cargo, &[(5, 5), (6, 5)]).unwrap();

    // Verify ship + 3 cargo are on (6, 5); moving the ship+cargo onto an adjacent ocean square
    // that already holds 8 friendly non-cargo units succeeds (only the ship counts as 1 -> 9).
    set_terrain(&mut s, 7, 5, OCEAN);
    for _ in 0..8 {
        spawn(&mut s, 0, 7, 5);
    }
    assert!(s
        .apply(&Command::UnitMove {
            units: vec![ship],
            path: vec![t(6, 5), t(7, 5)],
        })
        .is_ok());
}

/// T-952: stale `encounter.enter` prompts do not pile up across re-attempts, stack moves,
/// disbands, or turn ends, while answering `yes` on the latest prompt still starts the battle.
#[test]
fn t952_encounter_decisions_do_not_pile_up_when_retried_moved_or_ended() {
    use mysteries_core::encounter::{ENCOUNTER_KIND, NO, YES};
    use mysteries_core::state::{Components, Site, Unit};
    use mysteries_std::ids::DecisionId;
    use mysteries_std::value::Value;

    let mut s = game();
    s.ruleset_mut().move_points = 10;
    let guard_tile = t(6, 5);
    mysteries_core::tx::transact(&mut s, |tx| {
        tx.create_site(Site {
            x: guard_tile.x,
            y: guard_tile.y,
            plane: guard_tile.plane,
            portal_to: None,
            c: Components::new(),
        })?;
        tx.create_unit(Unit {
            x: guard_tile.x,
            y: guard_tile.y,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    let count_encounters = |state: &GameState| -> usize {
        state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == SeatId(0) && d.kind == ENCOUNTER_KIND)
            .count()
    };

    let attacker = spawn(&mut s, 0, 5, 5);

    // Attempt 1 on turn 1 opens one encounter.enter decision.
    let out1 = moves(&mut s, 0, &[attacker], &[(5, 5), (6, 5)]).unwrap();
    let d1 = out1
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(*decision)
            }
            _ => None,
        })
        .expect("attempt 1 opens encounter prompt");
    assert_eq!(count_encounters(&s), 1);

    // Re-attempting on the same turn closes d1 with "no" and keeps only d2 open.
    let out2 = moves(&mut s, 0, &[attacker], &[(5, 5), (6, 5)]).unwrap();
    assert!(out2.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::DecisionResolved { decision, option } if *decision == d1 && option == NO
    )));
    let d2 = out2
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(*decision)
            }
            _ => None,
        })
        .expect("attempt 2 opens new encounter prompt");
    assert_ne!(d1, d2);
    assert_eq!(count_encounters(&s), 1);
    assert!(s.decisions.get(&DecisionId(d1)).is_none());
    assert!(s.decisions.get(&DecisionId(d2)).is_some());

    // Ending the turn closes d2 automatically with "no".
    let end_out = run(&mut s, 0, Command::EndTurn).unwrap();
    assert!(end_out.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::DecisionResolved { decision, option } if *decision == d2 && option == NO
    )));
    assert_eq!(count_encounters(&s), 0);

    // Attempt on turn 2 opens d3, and moving the unit away closes d3 with "no".
    let out3 = moves(&mut s, 0, &[attacker], &[(5, 5), (6, 5)]).unwrap();
    let d3 = out3
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(*decision)
            }
            _ => None,
        })
        .expect("attempt 3 opens encounter prompt");
    assert_eq!(count_encounters(&s), 1);

    let away = moves(&mut s, 0, &[attacker], &[(5, 5), (4, 5)]).unwrap();
    assert!(away.events.iter().any(|e| matches!(
        &e.kind,
        EventKind::DecisionResolved { decision, option } if *decision == d3 && option == NO
    )));
    assert_eq!(count_encounters(&s), 0);

    // Walking back in and answering YES still starts the battle.
    let out4 = moves(&mut s, 0, &[attacker], &[(4, 5), (5, 5), (6, 5)]).unwrap();
    let d4 = out4
        .events
        .iter()
        .find_map(|e| match &e.kind {
            EventKind::DecisionRequired { decision, kind, .. } if kind == ENCOUNTER_KIND => {
                Some(*decision)
            }
            _ => None,
        })
        .expect("attempt 4 opens encounter prompt");
    let battle_out = run(
        &mut s,
        0,
        Command::Decide {
            decision: d4,
            option: YES.into(),
        },
    )
    .unwrap();
    assert!(battle_out
        .events
        .iter()
        .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })));
    assert_eq!(count_encounters(&s), 0);
    let _ = Value::Bool(true);
}

/// T-957: `path_preview` runs on the unit's current plane (e.g. Lunarius plane 1), uses its own
/// movement profile (flying / swimming / forester / mountaineer / forester_mountaineer), and
/// `UnitMove` / `GoTo` stop cleanly before hidden Ocean without leaking unexplored terrain.
#[test]
fn t957_path_preview_supports_lunarius_profiles_mountaineer_and_unexplored_stop() {
    use mysteries_core::ruleset::UnitMovement;
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::transport;
    use mysteries_map::{MapState, PlaneDef, TileRef};
    use mysteries_std::value::Value;

    const HILLS: u32 = 2;
    let mut s = two_seat_game(ruleset());
    s.map = MapState::with_seats(
        vec![
            PlaneDef {
                id: 0,
                key: "test:plane/0".into(),
                width: 20,
                height: 15,
                wrap_x: true,
                wrap_y: false,
                temporary: false,
            },
            PlaneDef {
                id: 1,
                key: "test:plane/1".into(),
                width: 20,
                height: 15,
                wrap_x: true,
                wrap_y: false,
                temporary: false,
            },
        ],
        2,
    )
    .unwrap();
    {
        let rules = s.ruleset_mut();
        rules.unit_type_key = "core:unit/type".into();
        rules.forester_ability = "test:ability/forester".into();
        rules.mountaineer_ability = "test:ability/mountaineer".into();
        for p in [
            units::WALKING,
            transport::FORESTER,
            transport::MOUNTAINEER,
            transport::FORESTER_MOUNTAINEER,
            transport::SWIMMING,
            transport::FLYING,
        ] {
            rules.move_costs.set(p, PLAIN as u8, 2);
            rules.move_costs.set(p, FOREST as u8, 4);
            rules.move_costs.set(p, HILLS as u8, 4);
            rules.move_costs.set(p, MOUNTAIN as u8, 6);
        }
        rules.move_costs.set(transport::FORESTER, FOREST as u8, 2);
        rules
            .move_costs
            .set(transport::FORESTER_MOUNTAINEER, FOREST as u8, 2);
        rules.move_costs.set(transport::MOUNTAINEER, HILLS as u8, 2);
        rules
            .move_costs
            .set(transport::MOUNTAINEER, MOUNTAIN as u8, 2);
        rules
            .move_costs
            .set(transport::FORESTER_MOUNTAINEER, HILLS as u8, 2);
        rules
            .move_costs
            .set(transport::FORESTER_MOUNTAINEER, MOUNTAIN as u8, 2);
        rules.move_costs.set(transport::SWIMMING, OCEAN as u8, 2);
        for tcode in [PLAIN, FOREST, HILLS, OCEAN, MOUNTAIN] {
            rules.move_costs.set(transport::FLYING, tcode as u8, 2);
        }
        rules.unit_movement.insert(
            "test:flyer".into(),
            UnitMovement {
                profile: transport::FLYING.into(),
                capacity: 0,
                moves: Some(4),
            },
        );
        rules.unit_movement.insert(
            "test:swimmer".into(),
            UnitMovement {
                profile: transport::SWIMMING.into(),
                capacity: 0,
                moves: Some(2),
            },
        );
        rules
            .unit_abilities
            .insert("test:dwarf".into(), vec!["test:ability/mountaineer".into()]);
        rules
            .unit_abilities
            .insert("test:elf".into(), vec!["test:ability/forester".into()]);
    }
    let w0 = wizard(&s, 0);
    let make_unit = |s: &mut GameState, plane: u8, x: u16, y: u16, rec: &str, moves_left: u16| {
        mysteries_core::tx::transact(s, |tx| {
            let mut c = Components::new();
            c.insert("core:unit/type".into(), Value::Text(rec.into()));
            if plane != 0 {
                c.insert(units::PLANE.into(), Value::Int(i64::from(plane)));
            }
            let id = tx.create_unit(Unit {
                x,
                y,
                c,
                owner: Some(w0),
                moves_left,
            });
            units::stamp_wizard(tx, w0)?;
            Ok(id.0)
        })
        .unwrap()
        .0
    };

    // Mountaineer on Lunarius (plane 1) previews and pays 2 half-points on hills and mountains.
    for (x, terrain) in [(6u16, HILLS), (7u16, MOUNTAIN)] {
        let idx = s.map.index(TileRef { plane: 1, x, y: 5 }).unwrap();
        s.map
            .write(mysteries_map::LayerKey::Terrain, idx, terrain)
            .unwrap();
    }
    let dwarf = make_unit(&mut s, 1, 5, 5, "test:dwarf", 4);
    assert_eq!(
        units::path_preview(
            &s,
            SeatId(0),
            UnitId(dwarf),
            TileRef {
                plane: 0,
                x: 6,
                y: 5
            }
        ),
        None,
        "wrong plane preview returns None"
    );
    let dwarf_preview = units::path_preview(
        &s,
        SeatId(0),
        UnitId(dwarf),
        TileRef {
            plane: 1,
            x: 7,
            y: 5,
        },
    )
    .expect("Lunarius preview on Hills+Mountains");
    assert_eq!(
        dwarf_preview.1, 4,
        "hills(2) + mountains(2) for Mountaineer"
    );
    moves_tiles(&mut s, 0, &[dwarf], &dwarf_preview.0).unwrap();
    assert_eq!(pos(&s, dwarf), (7, 5));
    assert_eq!(row(&s, dwarf).moves_left, 0);

    // Combined Forester + Mountaineer stack uses forester_mountaineer (forest=2, mountain=2).
    let elf = make_unit(&mut s, 0, 5, 5, "test:elf", 4);
    let dwarf0 = make_unit(&mut s, 0, 5, 5, "test:dwarf", 4);
    set_terrain(&mut s, 6, 5, FOREST);
    set_terrain(&mut s, 7, 5, MOUNTAIN);
    moves(&mut s, 0, &[elf, dwarf0], &[(5, 5), (6, 5), (7, 5)]).unwrap();
    assert_eq!(pos(&s, elf), (7, 5));
    assert_eq!(row(&s, elf).moves_left, 0);

    // Flyer and Swimmer preview across Ocean.
    set_terrain(&mut s, 6, 10, OCEAN);
    let flyer = make_unit(&mut s, 0, 5, 10, "test:flyer", 4);
    let swimmer = make_unit(&mut s, 0, 5, 10, "test:swimmer", 2);
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(flyer), t(6, 10)).map(|p| p.1),
        Some(2)
    );
    assert_eq!(
        units::path_preview(&s, SeatId(0), UnitId(swimmer), t(6, 10)).map(|p| p.1),
        Some(2)
    );

    // Unexplored Ocean stops UnitMove and GoTo cleanly without leaking hidden terrain upfront.
    let explorer = spawn(&mut s, 0, 10, 10);
    set_terrain(&mut s, 14, 10, OCEAN);
    assert!(!explored(&s, 0, 14, 10));
    let route = units::path_preview(&s, SeatId(0), UnitId(explorer), t(15, 10))
        .expect("unexplored target preview")
        .0;
    moves_tiles(&mut s, 0, &[explorer], &route).unwrap();
    assert_eq!(
        pos(&s, explorer),
        (route[1].x, route[1].y),
        "walks step 1 toward fog"
    );
    assert!(!explored(&s, 0, 14, 10));

    // Next turn GoTo across hidden Ocean at (14, 10) walks to (12, 10), then goes around it.
    run(
        &mut s,
        0,
        Command::UnitOrder {
            units: vec![explorer],
            order: units::Order::GoTo {
                path: vec![route[1], t(12, 10), t(13, 10), t(14, 10), t(15, 10)],
            },
        },
    )
    .unwrap();
    mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
    assert_eq!(pos(&s, explorer), (12, 10));
    assert!(explored(&s, 0, 14, 10), "ocean now revealed");
    mysteries_core::tx::transact(&mut s, units::turn_start).unwrap();
    assert_eq!(pos(&s, explorer).0, 13, "takes another way once ocean seen");
    let Some(units::Order::GoTo { path }) = units::standing_order(&s, UnitId(explorer)) else {
        panic!("the Go To goes on");
    };
    assert_eq!(path.last(), Some(&t(15, 10)));
    assert!(!path.contains(&t(14, 10)), "not through the ocean");
}

fn moves_tiles(
    s: &mut GameState,
    seat: u32,
    units: &[u32],
    path: &[mysteries_map::TileRef],
) -> Result<mysteries_core::Outcome, Reject> {
    run(
        s,
        seat,
        Command::UnitMove {
            units: units.to_vec(),
            path: path.to_vec(),
        },
    )
}

/// a stack with no movement points left cannot attack an adjacent foe for free.
#[test]
fn a_zero_mp_stack_cannot_attack_an_adjacent_foe() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let _foe = spawn(&mut s, 1, 7, 5);
    moves(&mut s, 0, &[u], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(row(&s, u).moves_left, 0);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[u], &[(6, 5), (7, 5)]).map(|_| ()),
        Err(Reject::NoMovePoints)
    );
    assert_eq!(s.hash(), before, "a refused attack changes nothing");
}

/// 0-cost steps (enchanted roads, Planar Travel, boarding) do not let a zero-MP stack
/// walk: `walk` with no points moves nowhere, whatever the costs.
#[test]
fn zero_cost_steps_do_not_let_a_zero_mp_stack_walk() {
    let mut s = game();
    s.ruleset_mut().move_costs.set(units::WALKING, 5, 0);
    set_terrain(&mut s, 7, 5, 5);
    let u = spawn(&mut s, 0, 5, 5);
    moves(&mut s, 0, &[u], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(row(&s, u).moves_left, 0);
    let before = s.hash();
    assert_eq!(
        moves(&mut s, 0, &[u], &[(6, 5), (7, 5)]).map(|_| ()),
        Err(Reject::NoMovePoints)
    );
    assert_eq!(s.hash(), before);
}

/// the final step into a fight costs its own points: a 4-point unit walking 2 into an
/// attack on a 2-cost tile ends the move with 0 points left, not 2.
#[test]
fn an_attack_deducts_the_final_step_cost() {
    let mut s = game();
    s.ruleset_mut().move_points = 4;
    let u = spawn(&mut s, 0, 5, 5);
    let _foe = spawn(&mut s, 1, 7, 5);
    moves(&mut s, 0, &[u], &[(5, 5), (6, 5), (7, 5)]).unwrap();
    assert_eq!(pos(&s, u), (6, 5), "the stack stops before the foe tile");
    assert_eq!(
        s.battles.len(),
        1,
        "the move into the foe tile is an attack"
    );
    assert_eq!(row(&s, u).moves_left, 0, "walk 2 + fight 2 out of 4 points");
}

/// a mixed-speed stack deducts the walked points from each unit's own row, so a faster
/// unit keeps its extra points instead of being clamped to the slowest unit.
#[test]
fn a_mixed_speed_stack_preserves_faster_units_points() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    let owner = wizard(&s, 0);
    let mut ids: Vec<u32> = Vec::new();
    transact(&mut s, |tx| {
        for moves_left in [6u16, 2] {
            let id = tx.create_unit(Unit {
                x: 5,
                y: 5,
                c: Components::new(),
                owner: Some(owner),
                moves_left,
            });
            ids.push(id.0);
        }
        Ok::<_, Reject>(())
    })
    .unwrap();
    let (fast, slow) = (ids[0], ids[1]);
    moves(&mut s, 0, &[fast, slow], &[(5, 5), (6, 5)]).unwrap();
    assert_eq!(pos(&s, fast), (6, 5));
    assert_eq!(
        row(&s, fast).moves_left,
        4,
        "the fast unit keeps its extra points"
    );
    assert_eq!(row(&s, slow).moves_left, 0);
}

/// moving toward an unreachable unexplored tile behaves identically whether or not a
/// guardian stands on the far side: the stack partial-moves along the reachable steps and the
/// fog reveals nothing about the hidden target.
#[test]
fn fog_does_not_reveal_a_hidden_guardian() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    for with_guardian in [false, true] {
        let mut s = game();
        if with_guardian {
            transact(&mut s, |tx| {
                tx.create_unit(Unit {
                    x: 8,
                    y: 5,
                    c: Components::new(),
                    owner: None,
                    moves_left: 2,
                });
                Ok::<_, Reject>(())
            })
            .unwrap();
        }
        // Ocean beyond the guardian: the path breaks at an unexplored tile.
        set_terrain(&mut s, 9, 5, OCEAN);
        let u = spawn(&mut s, 0, 5, 5);
        moves(&mut s, 0, &[u], &[(5, 5), (6, 5), (7, 5), (8, 5), (9, 5)]).unwrap();
        assert_eq!(
            pos(&s, u),
            (6, 5),
            "the stack partial-moves; guardian={with_guardian}"
        );
        assert_eq!(row(&s, u).moves_left, 0);
        assert!(s.battles.is_empty(), "guardian={with_guardian}");
        assert!(s.decisions.is_empty(), "guardian={with_guardian}");
    }
}

#[test]
fn uncleared_tower_can_be_entered_from_lunarius() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;
    use mysteries_map::{MapState, PlaneDef, TileRef};

    let mut s = GameState::new_debug(7, 60, 40);
    s.ruleset_mut().move_costs = ruleset().move_costs;
    s.ruleset_mut().max_stack = 9;
    s.ruleset_mut().vision_radius = 2;
    s.ruleset_mut().move_points = 2;
    let planes = vec![
        PlaneDef {
            id: 0,
            key: "solarius".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
        PlaneDef {
            id: 1,
            key: "lunarius".into(),
            width: 60,
            height: 40,
            wrap_x: true,
            wrap_y: false,
            temporary: false,
        },
    ];
    s.map = MapState::with_seats(planes, 2).unwrap();
    run(
        &mut s,
        0,
        Command::SetSeat {
            seat: SeatId(0),
            controller: mysteries_core::state::SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, 0, Command::CreateWizard { seat: SeatId(0) }).unwrap();

    let solarius_tower = TileRef {
        plane: 0,
        x: 10,
        y: 10,
    };
    let lunarius_tower = TileRef {
        plane: 1,
        x: 10,
        y: 10,
    };
    let start_tile = TileRef {
        plane: 1,
        x: 9,
        y: 10,
    };

    let wiz = wizard(&s, 0);
    let (mover, _) = transact(&mut s, |tx| {
        tx.create_portal(solarius_tower, lunarius_tower)?;
        // Guardians stand on the Solarius tile only.
        tx.create_unit(Unit {
            x: solarius_tower.x,
            y: solarius_tower.y,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        let mut c = Components::new();
        c.insert(units::PLANE.into(), mysteries_std::value::Value::Int(1));
        let u = tx.create_unit(Unit {
            x: start_tile.x,
            y: start_tile.y,
            c,
            owner: Some(wiz),
            moves_left: 4,
        });
        Ok::<_, Reject>(u)
    })
    .unwrap();

    let out = run(
        &mut s,
        0,
        Command::UnitMove {
            units: vec![mover.0],
            path: vec![start_tile, lunarius_tower],
        },
    )
    .expect("entering uncleared tower from Lunarius should succeed");
    assert_eq!(pos(&s, mover.0), (9, 10));
    assert!(
        s.decisions
            .iter()
            .any(|(_, d)| d.kind == mysteries_core::encounter::ENCOUNTER_KIND),
        "encounter.enter decision should be opened, events: {:?}",
        out.events
    );
}

#[test]
fn unit_order_emits_owner_confirmation_event() {
    let mut s = game();
    let u = spawn(&mut s, 0, 5, 5);
    let out = run(
        &mut s,
        0,
        Command::UnitOrder {
            units: vec![u],
            order: mysteries_core::units::Order::Sentry,
        },
    )
    .expect("unit order");
    assert_eq!(out.events.len(), 1);
    assert_eq!(
        out.events[0].kind,
        EventKind::UnitOrderSet {
            units: vec![u],
            order: mysteries_core::units::Order::Sentry,
        }
    );
    assert_eq!(
        out.events[0].vis,
        mysteries_core::Visibility::Owner(mysteries_std::ids::WizardId(1))
    );
}

#[test]
fn wandering_ownerless_unit_starts_field_battle_without_encounter_prompt() {
    use mysteries_core::state::{Components, Unit};
    use mysteries_core::tx::transact;

    let mut s = game();
    s.ruleset_mut().move_points = 10;
    let monster_tile = t(6, 5);
    transact(&mut s, |tx| {
        tx.create_unit(Unit {
            x: monster_tile.x,
            y: monster_tile.y,
            c: Components::new(),
            owner: None,
            moves_left: 2,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();
    let attacker = spawn(&mut s, 0, 5, 5);

    let out = moves(&mut s, 0, &[attacker], &[(5, 5), (6, 5)]).unwrap();
    assert!(
        s.decisions.is_empty(),
        "wandering ownerless unit without a site must not open encounter.enter"
    );
    assert!(
        out.events
            .iter()
            .any(|e| matches!(e.kind, EventKind::BattleStarted { .. })),
        "moving onto a wandering ownerless unit should start battle immediately, events: {:?}",
        out.events
    );
    assert_eq!(s.battles.iter().count(), 1);
}

#[test]
fn earth_gate_cities_act_as_bidirectional_portals_for_path_preview_and_move() {
    use mysteries_core::state::{City, Components, Enchantment, TargetRef, OWNER};
    use mysteries_core::tx::transact;
    use mysteries_std::ids::{CityId, WizardId};
    use mysteries_std::value::Value;

    let mut s = game();
    s.ruleset_mut().enchant_rules.insert(
        "test:spell/earth-gate".into(),
        vec![("city:earthGate".into(), 1)],
    );
    let wizard = WizardId(1);
    let a = t(2, 2);
    let b = t(14, 10);
    let c = t(16, 10);

    let make_city_comps = || {
        let mut comps = Components::new();
        comps.insert(OWNER.into(), Value::Int(i64::from(wizard.0)));
        comps
    };

    transact(&mut s, |tx| {
        let ca = tx.create_city(City {
            x: a.x,
            y: a.y,
            c: make_city_comps(),
        });
        let cb = tx.create_city(City {
            x: b.x,
            y: b.y,
            c: make_city_comps(),
        });
        tx.create_city(City {
            x: c.x,
            y: c.y,
            c: make_city_comps(),
        });
        tx.create_enchantment(Enchantment {
            record: "test:spell/earth-gate".into(),
            caster: wizard,
            target: TargetRef::City(CityId(ca)),
            upkeep: 0,
            cost: 0,
        });
        tx.create_enchantment(Enchantment {
            record: "test:spell/earth-gate".into(),
            caster: wizard,
            target: TargetRef::City(CityId(cb)),
            upkeep: 0,
            cost: 0,
        });
        Ok::<_, Reject>(())
    })
    .unwrap();

    let u = spawn(&mut s, 0, a.x, a.y);
    let (path, cost) =
        units::path_preview(&s, SeatId(0), UnitId(u), b).expect("earth gate portal path");
    assert_eq!(path, vec![a, b]);
    assert_eq!(cost, 2);

    moves_tiles(&mut s, 0, &[u], &path).unwrap();
    assert_eq!(pos(&s, u), (b.x, b.y));

    let (rev_path, rev_cost) =
        units::path_preview(&s, SeatId(0), UnitId(u), a).expect("reverse earth gate path");
    assert_eq!(rev_path, vec![b, a]);
    assert_eq!(rev_cost, 2);

    // A city without Earth Gate is not linked as a portal from `a`.
    let u2 = spawn(&mut s, 0, a.x, a.y);
    let (path_to_c, _) =
        units::path_preview(&s, SeatId(0), UnitId(u2), c).expect("path via Beta to Gamma");
    assert_eq!(path_to_c[0], a);
    assert_eq!(path_to_c[1], b);
    assert_ne!(path_to_c[1], c);
}
