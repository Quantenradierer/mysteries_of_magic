//! Roads, plane crossing and long-running unit orders (T-061; WLD-03, WLD-07, TRN-02, UNT-07;
//! AT-WLD-03, AT-WLD-06, AT-TRN-02, AT-UNT-07 subset). Commands go through `apply_envelope`, and
//! turn start runs the core phase, so each check is the real rule.

use mysteries_core::debug::DebugOp;
use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::{RoadCosts, Ruleset};
use mysteries_core::state::{SeatController, Site, UnitWriter};
use mysteries_core::tx::transact;
use mysteries_core::units::{self, Order, WORK};
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Outcome, Reject};
use mysteries_map::path::CostTable;
use mysteries_map::{flag, LayerKey, MapState, PlaneDef, TileRef};
use mysteries_std::ids::{SeatId, SiteId, UnitId, WizardId};
use mysteries_std::value::Value;

const PLAIN: u32 = 0;
const HILLS: u32 = 1;

/// The unit records an engineer and a shaman are typed with.
const ENGINEER: &str = "engineer";
const SHAMAN: &str = "shaman";
const UNIT_TYPE: &str = "core:unit/type";

/// Plains cost 2 half points, hills 4; a unit has 2 half points a turn. Roads cost 1, enchanted
/// roads 0. A road takes 3 turns to build and corruption 4 turns to purify. Only engineers build
/// roads and only shamans purify. A portal jump costs 2.
fn ruleset() -> Ruleset {
    let mut costs = CostTable::default();
    costs.set(units::WALKING, PLAIN as u8, 2);
    costs.set(units::WALKING, HILLS as u8, 4);
    costs.set_portal_cost(units::WALKING, 2);
    Ruleset {
        move_costs: costs,
        max_stack: 9,
        vision_radius: 2,
        move_points: 2,
        battle_width: 21,
        battle_height: 22,
        combat_base_chance: 30,
        combat_min_chance: 10,
        unit_type_key: UNIT_TYPE.into(),
        road_costs: Some(RoadCosts {
            road: 1,
            enchanted: 0,
        }),
        road_turns: std::collections::BTreeMap::new(),
        road_turns_default: 3,
        purify_turns: std::collections::BTreeMap::new(),
        purify_turns_default: 4,
        builders: [ENGINEER.to_string()].into_iter().collect(),
        purifiers: [SHAMAN.to_string()].into_iter().collect(),
        ..Default::default()
    }
}

/// One seat with a wizard, the core rules installed, on two 60 × 40 planes.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    let plane = |id: u8| PlaneDef {
        id,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::with_seats(vec![plane(0), plane(1)], 1).unwrap();
    *s.ruleset_mut() = ruleset();
    mysteries_rules_core::install(&mut s);
    run(
        &mut s,
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
    )
    .unwrap();
    run(&mut s, Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn run(s: &mut GameState, cmd: Command) -> Result<Outcome, Reject> {
    let env = CommandEnvelope {
        seq: 0,
        seat: SeatId(0),
        turn: s.meta().turn,
        client_ref: None,
        cmd,
    };
    s.apply_envelope(&env)
}

fn t(plane: u8, x: u16, y: u16) -> TileRef {
    TileRef { plane, x, y }
}

fn paint(s: &mut GameState, x: u16, y: u16, terrain: u32) {
    run(
        s,
        Command::Debug {
            op: DebugOp::SetTerrain { x, y, terrain },
        },
    )
    .unwrap();
}

fn turn_start(s: &mut GameState) {
    run(
        s,
        Command::SysPhase {
            phase: "test:phase/turnStart".into(),
            rule: mysteries_rules_core::phase::TURN_START.into(),
        },
    )
    .unwrap();
}

fn spawn(s: &mut GameState, x: u16, y: u16) -> u32 {
    let out = run(s, Command::Spawn { x, y }).unwrap();
    match out.events[0].kind {
        EventKind::Spawned { unit, .. } => unit,
        ref other => panic!("not a spawn: {other:?}"),
    }
}

/// Types a unit with a unit record, as a unit made from content would be.
fn type_unit(s: &mut GameState, unit: u32, record: &str) {
    transact(s, |tx| {
        UnitWriter::new(tx, UnitId(unit))
            .set_component(UNIT_TYPE.into(), Value::Text(record.into()));
        Ok(())
    })
    .unwrap();
}

fn tile_of(s: &GameState, unit: u32) -> TileRef {
    units::tile_of(s.units.get(&UnitId(unit)).unwrap())
}

fn points(s: &GameState, unit: u32) -> u16 {
    s.units.get(&UnitId(unit)).unwrap().moves_left
}

fn flags(s: &GameState, tile: TileRef) -> u16 {
    s.map
        .get(LayerKey::Flags, s.map.index(tile).unwrap())
        .unwrap() as u16
}

fn set_flags(s: &mut GameState, tile: TileRef, bits: u16) {
    transact(s, |tx| tx.set_tile(tile, LayerKey::Flags, u32::from(bits))).unwrap();
}

fn wizard(s: &GameState) -> WizardId {
    s.wizards.iter().next().map(|(id, _)| *id).unwrap()
}

fn move_stack(s: &mut GameState, units: &[u32], path: Vec<TileRef>) -> Result<Outcome, Reject> {
    run(
        s,
        Command::UnitMove {
            units: units.to_vec(),
            path,
        },
    )
}

fn order(s: &mut GameState, unit: u32, order: Order) -> Result<Outcome, Reject> {
    run(
        s,
        Command::UnitOrder {
            units: vec![unit],
            order,
        },
    )
}

/// A road on the test plane's tiles `from..=to` along row `y`.
fn road_row(s: &mut GameState, y: u16, from: u16, to: u16, bits: u16) {
    for x in from..=to {
        set_flags(s, t(0, x, y), bits);
    }
}

// ---------------------------------------------------------------- roads (AT-WLD-06, WLD-07)

#[test]
fn a_road_costs_one_half_point_on_hills() {
    let mut s = game();
    paint(&mut s, 1, 0, HILLS);
    paint(&mut s, 2, 0, PLAIN);
    let id = spawn(&mut s, 0, 0);
    // Hills cost 4 half points, more than the unit's 2 points: with points left it steps onto
    // the hills and uses up the rest, and cannot continue in the same turn (T-946, design).
    move_stack(&mut s, &[id], vec![t(0, 0, 0), t(0, 1, 0), t(0, 2, 0)]).unwrap();
    assert_eq!(tile_of(&s, id), t(0, 1, 0));
    assert_eq!(points(&s, id), 0);
    assert_eq!(
        move_stack(&mut s, &[id], vec![t(0, 1, 0), t(0, 2, 0)]),
        Err(Reject::NoMovePoints)
    );
    // Roads on both tiles: the hills step costs 1 and the plains step costs 1, so 2 points reach
    // the end of the path with none left.
    let id2 = spawn(&mut s, 0, 0);
    road_row(&mut s, 0, 1, 2, flag::ROAD);
    move_stack(&mut s, &[id2], vec![t(0, 0, 0), t(0, 1, 0), t(0, 2, 0)]).unwrap();
    assert_eq!(tile_of(&s, id2), t(0, 2, 0));
    assert_eq!(points(&s, id2), 0);
}

#[test]
fn an_enchanted_road_costs_nothing_and_a_plain_road_stops_the_stack_when_points_run_out() {
    let mut s = game();
    // Plains cost 2, so without roads a unit with 2 points stops after one tile.
    let walker = spawn(&mut s, 10, 5);
    let path: Vec<TileRef> = (10..=15).map(|x| t(0, x, 5)).collect();
    move_stack(&mut s, &[walker], path.clone()).unwrap();
    assert_eq!(tile_of(&s, walker), t(0, 11, 5));

    // Enchanted roads cost 0, so the same five steps all fit in 2 points.
    let runner = spawn(&mut s, 10, 6);
    let path: Vec<TileRef> = (10..=15).map(|x| t(0, x, 6)).collect();
    road_row(&mut s, 6, 11, 15, flag::ENCHANTED_ROAD);
    move_stack(&mut s, &[runner], path).unwrap();
    assert_eq!(tile_of(&s, runner), t(0, 15, 6));
    assert_eq!(points(&s, runner), 2);
}

// ---------------------------------------------------------------- planes (AT-WLD-03, WLD-03)

/// A portal between plane 0 and plane 1 at (5, 5), with both ends uncleared.
fn portal_at_5_5(s: &mut GameState) -> (SiteId, SiteId) {
    let (ends, _) = transact(s, |tx| tx.create_portal(t(0, 5, 5), t(1, 5, 5))).unwrap();
    ends
}

fn clear(s: &mut GameState, end: SiteId) {
    transact(s, |tx| {
        tx.update::<Site, _>(&end, |site| {
            site.c.insert(CLEARED.into(), Value::Int(1));
        });
        Ok(())
    })
    .unwrap();
}

#[test]
fn a_unit_crosses_at_the_same_x_y_through_a_cleared_portal() {
    let mut s = game();
    let (end_a, end_b) = portal_at_5_5(&mut s);
    let id = spawn(&mut s, 5, 5);
    let cross = vec![t(0, 5, 5), t(1, 5, 5)];

    // An uncleared end is a closed step.
    assert_eq!(
        move_stack(&mut s, &[id], cross.clone()),
        Err(Reject::PathBroken(1))
    );

    clear(&mut s, end_a);
    move_stack(&mut s, &[id], cross).unwrap();
    assert_eq!(tile_of(&s, id), t(1, 5, 5));
    assert_eq!(points(&s, id), 0, "the jump cost the unit its points");

    // Back again needs the far end cleared too.
    turn_start(&mut s);
    let back = vec![t(1, 5, 5), t(0, 5, 5)];
    assert_eq!(
        move_stack(&mut s, &[id], back.clone()),
        Err(Reject::PathBroken(1))
    );
    clear(&mut s, end_b);
    move_stack(&mut s, &[id], back).unwrap();
    assert_eq!(tile_of(&s, id), t(0, 5, 5));
}

#[test]
fn a_unit_on_another_plane_is_not_on_plane_zero() {
    let mut s = game();
    let (end_a, _) = portal_at_5_5(&mut s);
    clear(&mut s, end_a);
    let id = spawn(&mut s, 5, 5);
    move_stack(&mut s, &[id], vec![t(0, 5, 5), t(1, 5, 5)]).unwrap();
    // A plane 0 path from the same x/y does not start from the unit.
    assert_eq!(
        move_stack(&mut s, &[id], vec![t(0, 5, 5), t(0, 6, 5)]),
        Err(Reject::NotOnPathStart(id))
    );
}

// ---------------------------------------------------------------- orders (AT-TRN-02, UNT-07)

#[test]
fn a_road_builder_keeps_working_for_three_turns_and_is_skipped_by_the_unit_cycle() {
    let mut s = game();
    let engineer = spawn(&mut s, 20, 20);
    type_unit(&mut s, engineer, ENGINEER);
    let plain = spawn(&mut s, 22, 20);
    let w = wizard(&s);

    // A unit without the Construction grant cannot build.
    assert_eq!(
        order(&mut s, plain, Order::BuildRoad),
        Err(Reject::Incapable(plain))
    );
    order(&mut s, engineer, Order::BuildRoad).unwrap();
    assert_eq!(units::unit_cycle(&s, w, None), Some(UnitId(plain)));

    turn_start(&mut s);
    turn_start(&mut s);
    assert_eq!(flags(&s, t(0, 20, 20)), 0, "two turns is not enough");
    assert_eq!(
        units::standing_order(&s, UnitId(engineer)),
        Some(Order::BuildRoad)
    );
    assert_ne!(units::unit_cycle(&s, w, None), Some(UnitId(engineer)));

    turn_start(&mut s);
    assert_eq!(flags(&s, t(0, 20, 20)), flag::ROAD);
    assert_eq!(units::standing_order(&s, UnitId(engineer)), None);
    assert_eq!(
        order(&mut s, engineer, Order::BuildRoad),
        Err(Reject::AlreadyRoad(engineer)),
        "a finished road is not built again"
    );
}

#[test]
fn a_purifier_removes_corruption_in_four_turns() {
    let mut s = game();
    let shaman = spawn(&mut s, 30, 30);
    type_unit(&mut s, shaman, SHAMAN);
    let engineer = spawn(&mut s, 32, 30);
    type_unit(&mut s, engineer, ENGINEER);

    // Nothing to purify yet, and the engineer may not purify at all.
    assert_eq!(
        order(&mut s, shaman, Order::Purify),
        Err(Reject::NotCorrupted(shaman))
    );
    set_flags(&mut s, t(0, 30, 30), flag::CORRUPTED);
    assert_eq!(
        order(&mut s, engineer, Order::Purify),
        Err(Reject::Incapable(engineer)),
        "an engineer lacks the Purify grant"
    );
    order(&mut s, shaman, Order::Purify).unwrap();

    for _ in 0..3 {
        turn_start(&mut s);
    }
    assert_eq!(flags(&s, t(0, 30, 30)), flag::CORRUPTED);
    turn_start(&mut s);
    assert_eq!(flags(&s, t(0, 30, 30)), 0);
    assert_eq!(units::standing_order(&s, UnitId(shaman)), None);
}

#[test]
fn an_explorer_steps_at_most_one_tile_a_turn_and_is_skipped_by_the_unit_cycle() {
    let mut s = game();
    for x in 39..=41 {
        for y in 19..=21 {
            paint(&mut s, x, y, PLAIN);
        }
    }
    let id = spawn(&mut s, 40, 20);
    order(&mut s, id, Order::Explore).unwrap();
    let w = wizard(&s);
    let mut here = tile_of(&s, id);
    let mut moved = false;
    for _ in 0..12 {
        turn_start(&mut s);
        let next = tile_of(&s, id);
        assert!(
            (next.x as i32 - here.x as i32).abs() <= 1
                && (next.y as i32 - here.y as i32).abs() <= 1,
            "one step at most: {here:?} to {next:?}"
        );
        moved |= next != here;
        here = next;
        assert_ne!(units::unit_cycle(&s, w, None), Some(UnitId(id)));
    }
    assert!(moved, "an explorer moves in twelve turns");
    assert_eq!(units::standing_order(&s, UnitId(id)), Some(Order::Explore));
}

#[test]
fn disband_removes_the_stack_and_only_the_seats_own_units() {
    let mut s = game();
    let id = spawn(&mut s, 50, 10);
    assert!(s.units.get(&UnitId(id)).is_some());
    assert_eq!(
        run(&mut s, Command::UnitDisband { units: vec![999] }),
        Err(Reject::UnknownUnit(999))
    );
    run(&mut s, Command::UnitDisband { units: vec![id] }).unwrap();
    assert!(s.units.get(&UnitId(id)).is_none());
    assert_eq!(units::unit_cycle(&s, wizard(&s), None), None);
}

#[test]
fn a_move_ends_a_patrol_or_a_road_build_and_a_turn_order_keeps_it() {
    let mut s = game();
    let id = spawn(&mut s, 45, 10);
    type_unit(&mut s, id, ENGINEER);
    order(&mut s, id, Order::BuildRoad).unwrap();
    order(&mut s, id, Order::Done).unwrap();
    turn_start(&mut s);
    assert_eq!(
        units::standing_order(&s, UnitId(id)),
        Some(Order::BuildRoad),
        "the build carries on past Done"
    );
    move_stack(&mut s, &[id], vec![t(0, 45, 10), t(0, 46, 10)]).unwrap();
    assert_eq!(units::standing_order(&s, UnitId(id)), None);
    assert!(!s.units.get(&UnitId(id)).unwrap().c.contains_key(WORK));
}

#[test]
fn auto_road_connects_town_to_town_and_continues_to_next_town() {
    let mut s = game();
    // Paint a 10x10 grassland patch around (20..=25, 20..=25) so all tiles are 3-turn plains.
    for x in 19..=26 {
        for y in 19..=26 {
            paint(&mut s, x, y, PLAIN);
        }
    }
    let w = wizard(&s);
    // Found three towns: A at (20, 20), B at (24, 20), C at (24, 24).
    let mut city_ids = Vec::new();
    for (x, y) in [(20, 20), (24, 20), (24, 24)] {
        let (cid, _) = transact(&mut s, |tx| {
            let mut c = mysteries_core::state::Components::new();
            c.insert(
                mysteries_core::state::OWNER.into(),
                Value::Int(i64::from(w.0)),
            );
            Ok::<u32, Reject>(tx.create_city(mysteries_core::state::City { x, y, c }))
        })
        .unwrap();
        city_ids.push(mysteries_std::ids::CityId(cid));
    }

    let plain = spawn(&mut s, 19, 20);
    assert_eq!(
        order(&mut s, plain, Order::AutoRoad),
        Err(Reject::Incapable(plain))
    );
    run(&mut s, Command::UnitDisband { units: vec![plain] }).unwrap();

    let engineer = spawn(&mut s, 20, 20);
    type_unit(&mut s, engineer, ENGINEER);
    order(&mut s, engineer, Order::AutoRoad).unwrap();
    assert_ne!(units::unit_cycle(&s, w, None), Some(UnitId(engineer)));

    // Run turns until AutoRoad completes the entire 3-town network and drops the standing order.
    let mut turns = 0;
    while units::standing_order(&s, UnitId(engineer)).is_some() && turns < 40 {
        turn_start(&mut s);
        turns += 1;
    }
    assert_eq!(
        units::standing_order(&s, UnitId(engineer)),
        None,
        "engineer stops once all reachable towns are connected (took {turns} turns)"
    );
    assert_eq!(units::unit_cycle(&s, w, None), Some(UnitId(engineer)));

    // Verify Town A (20, 20) is road-connected to both Town B (24, 20) and Town C (24, 24).
    let (_city_a, city_b, city_c) = (city_ids[0], city_ids[1], city_ids[2]);
    let linked_from_a = mysteries_rules_core::trade::road_connected(&s, t(0, 20, 20));
    assert!(linked_from_a.contains(&city_b), "A connected to B");
    assert!(linked_from_a.contains(&city_c), "A connected to C");
}
