//! T-098 acceptance: the AI is a client of its seat view. It cannot read entities outside the
//! view, a what-if fork leaves the view unchanged, the view advances only by filtered patches,
//! budgets stop work, and the per-turn seed gives the AI its own stream.

use mysteries_ai::{AiPlayer, AiSetup, AiView, Budget, Passive};
use mysteries_core::state::Decision;
use mysteries_core::{Command, GameState};
use mysteries_map::{FogLayer, TileRef};
use mysteries_session::filter::filter;
use mysteries_session::view::{project, ViewScope};
use mysteries_std::ids::SeatId;

const SEAT0: SeatId = SeatId(0);

/// A 60 × 40 debug game with the map fog sized for two seats.
fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    s.map = mysteries_map::MapState::with_seats(s.map.planes.clone(), 2).unwrap();
    s
}

fn index(s: &GameState, x: u16, y: u16) -> u32 {
    s.map
        .index(TileRef { plane: 0, x, y })
        .expect("tile on the map")
}

/// Seat `seat` explores and sees a tile, as a stamp would leave it.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let i = index(s, x, y);
    s.map.write_fog(FogLayer::Explored, seat, i, 1).unwrap();
    s.map.write_fog(FogLayer::Visible, seat, i, 1).unwrap();
}

/// The unit ID of the unit spawned at a tile.
fn unit_at(s: &GameState, x: u16, y: u16) -> u32 {
    s.units
        .iter()
        .find(|(_, u)| u.x == x && u.y == y)
        .map(|(id, _)| id.0)
        .expect("a unit at the tile")
}

fn setup(s: &GameState, seat: SeatId) -> AiSetup {
    AiSetup {
        seat,
        planes: s.map.planes.clone(),
        fog_slots: 2,
        seed: 0xA1,
        snapshot: project(s, ViewScope::Seat(seat)),
        ruleset: s.ruleset().clone(),
        city: s.battle_rules().city().cloned(),
        city_rules: s.city_rules().clone(),
    }
}

#[test]
fn the_ai_cannot_read_an_entity_outside_its_view() {
    let mut s = game();
    s.apply(&Command::Spawn { x: 10, y: 10 }).unwrap();
    s.apply(&Command::Spawn { x: 50, y: 30 }).unwrap();
    see(&mut s, 0, 10, 10);
    let near = unit_at(&s, 10, 10);
    let hidden = unit_at(&s, 50, 30);

    let view = AiView::from_setup(&setup(&s, SEAT0)).expect("view builds");

    assert!(view
        .state()
        .units
        .contains(&mysteries_std::ids::UnitId(near)));
    assert!(
        !view
            .state()
            .units
            .contains(&mysteries_std::ids::UnitId(hidden)),
        "a unit outside the seat's vision (ID {hidden}) is not in the AI view"
    );
    let mut ai = Passive::default();
    ai.init(&setup(&s, SEAT0)).unwrap();
    assert!(!ai
        .view()
        .unwrap()
        .state()
        .units
        .contains(&mysteries_std::ids::UnitId(hidden)));
}

#[test]
fn a_what_if_fork_evaluates_a_command_without_changing_the_view() {
    let mut s = game();
    see(&mut s, 0, 10, 10);
    let view = AiView::from_setup(&setup(&s, SEAT0)).unwrap();
    let before = view.state().clone();

    let outcome = view
        .what_if(&Command::Spawn { x: 10, y: 10 })
        .expect("the fork accepts the command");
    assert!(!outcome.events.is_empty(), "the fork ran the rules engine");

    let mut fork = view.fork();
    fork.apply(&Command::Spawn { x: 10, y: 11 }).unwrap();
    assert_eq!(fork.state().units.len(), before.units.len() + 1);
    assert_eq!(
        view.state(),
        &before,
        "the AI view is unchanged by any fork"
    );
    assert!(view.what_if(&Command::EndTurn).is_ok());
    assert_eq!(view.state(), &before);
}

#[test]
fn the_view_advances_only_by_filtered_patches() {
    let mut s = game();
    see(&mut s, 0, 10, 10);
    let mut view = AiView::from_setup(&setup(&s, SEAT0)).unwrap();
    let prev = project(&s, ViewScope::Seat(SEAT0));

    let out = s.apply(&Command::Spawn { x: 10, y: 10 }).unwrap();
    let patch = filter(&prev, &s, ViewScope::Seat(SEAT0), &out.patch);
    view.observe(&[], &patch)
        .expect("the filtered patch applies");

    let id = mysteries_std::ids::UnitId(unit_at(&s, 10, 10));
    assert!(view.state().units.contains(&id), "the new unit is seen");
    let seen = project(&s, ViewScope::Seat(SEAT0))
        .entities
        .keys()
        .filter(|(t, _)| *t == mysteries_core::state::TableKey::Units)
        .count();
    assert_eq!(view.state().units.len(), seen);
}

#[test]
fn a_patch_that_names_an_unknown_table_changes_nothing() {
    let mut s = game();
    see(&mut s, 0, 10, 10);
    let mut view = AiView::from_setup(&setup(&s, SEAT0)).unwrap();
    let before = view.state().clone();
    let bad = mysteries_session::filter::ViewPatch {
        ops: vec![mysteries_session::filter::ViewOp::Put {
            table: mysteries_core::state::TableKey::Seats,
            key: postcard::to_allocvec(&0u32).unwrap(),
            row: vec![1, 2, 3],
        }],
    };
    assert!(view.observe(&[], &bad).is_err());
    assert_eq!(
        view.state(),
        &before,
        "a refused patch leaves the view as it was"
    );
}

#[test]
fn a_budget_spends_work_units_and_refuses_what_it_cannot_pay() {
    let mut b = Budget {
        deadline_ms: Some(2000),
        work_left: 3,
    };
    assert!(b.spend(1));
    assert!(b.spend(2));
    assert!(b.exhausted());
    assert!(!b.spend(1), "an empty budget refuses work");
    assert_eq!(b.work_left, 0);

    let mut c = Budget {
        deadline_ms: None,
        work_left: 2,
    };
    assert!(!c.spend(3), "more work than is left is refused whole");
    assert_eq!(c.work_left, 2, "a refused spend takes nothing");
}

#[test]
fn the_per_turn_seed_gives_the_ai_its_own_stream() {
    let s = game();
    let mut a = Passive::default();
    let mut b = Passive::default();
    a.init(&setup(&s, SEAT0)).unwrap();
    b.init(&setup(&s, SEAT0)).unwrap();
    a.begin_turn(42);
    b.begin_turn(42);
    let draws = |ai: &mut Passive| {
        (0..4)
            .map(|_| ai.view_mut().unwrap().rng().next_u32())
            .collect::<Vec<_>>()
    };
    assert_eq!(draws(&mut a), draws(&mut b), "same turn seed, same draws");
    b.begin_turn(43);
    assert_ne!(
        draws(&mut a),
        draws(&mut b),
        "a new turn seed gives new draws"
    );
}

#[test]
fn a_passive_ai_ends_its_turn_and_answers_with_an_offered_option() {
    let s = game();
    let mut ai = Passive::default();
    ai.init(&setup(&s, SEAT0)).unwrap();
    let mut budget = Budget {
        deadline_ms: None,
        work_left: 10,
    };
    assert!(
        ai.next_command(&mut budget).is_none(),
        "the turn is finished"
    );
    assert_eq!(budget.work_left, 10, "nothing to plan costs no work");

    let d = Decision {
        seat: SEAT0,
        kind: "core.raze".into(),
        options: vec!["raze".into(), "occupy".into()],
        default: "occupy".into(),
        deadline: 0,
        c: Default::default(),
    };
    let answer = ai.decide(&d, &mut budget);
    assert!(
        d.options.contains(&answer),
        "the answer is one of the options"
    );
}
