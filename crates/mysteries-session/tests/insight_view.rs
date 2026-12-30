//! T-296: the seat view shows rivals' enchantments under Detect Magic and every city under
//! Awareness, and nothing without the spell (MAG-16).

use mysteries_core::state::{Components, SeatController, TableKey};
use mysteries_core::tx::transact;
use mysteries_core::{Command, GameState, Reject};
use mysteries_rules_core::defense::cast_global;
use mysteries_session::filter::{apply, filter_with_insight};
use mysteries_session::view::{project, project_with_insight, ViewScope};
use mysteries_std::ids::{EnchId, SeatId, WizardId};

const DETECT: &str = "test:spell/detect-magic";
const AWARENESS: &str = "test:spell/awareness";
const FIREBALL: &str = "test:spell/rival-global";

/// Two seats with a wizard each (wizard 1 on seat 1, wizard 2 on seat 2) and one city of
/// wizard 2's on a tile seat 1 does not see.
fn game() -> GameState {
    let mut s = GameState::new(1, 60, 40);
    for seat in [1, 2] {
        s.apply(&Command::SetSeat {
            seat: SeatId(seat),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::CreateWizard { seat: SeatId(seat) })
            .unwrap();
    }
    transact(&mut s, |tx| {
        tx.create_city(mysteries_core::state::City {
            x: 50,
            y: 30,
            c: Components::new(),
        });
        Ok::<(), Reject>(())
    })
    .unwrap();
    s
}

fn cast(s: &mut GameState, caster: u32, record: &str) {
    transact(s, |tx| cast_global(tx, WizardId(caster), record, 0, 0)).unwrap();
}

fn seat1() -> ViewScope {
    ViewScope::Seat(SeatId(1))
}

fn has_enchantments(view: &mysteries_session::view::SeatView) -> usize {
    view.entities
        .keys()
        .filter(|(t, _)| *t == TableKey::Enchantments)
        .count()
}

fn has_cities(view: &mysteries_session::view::SeatView) -> usize {
    view.entities
        .keys()
        .filter(|(t, _)| *t == TableKey::Cities)
        .count()
}

#[test]
fn without_the_spells_the_view_is_unchanged() {
    let mut s = game();
    cast(&mut s, 2, FIREBALL);
    assert_eq!(
        project_with_insight(&s, seat1(), DETECT, AWARENESS),
        project(&s, seat1())
    );
    assert_eq!(
        has_enchantments(&project_with_insight(&s, seat1(), DETECT, AWARENESS)),
        0
    );
    assert_eq!(
        has_cities(&project_with_insight(&s, seat1(), DETECT, AWARENESS)),
        0
    );
}

#[test]
fn detect_magic_reveals_the_rival_enchantment_only() {
    let mut s = game();
    cast(&mut s, 2, FIREBALL);
    cast(&mut s, 1, DETECT);
    let view = project_with_insight(&s, seat1(), DETECT, AWARENESS);
    // Seat 1's own Detect Magic plus the rival's FIREBALL revealed by it.
    assert_eq!(has_enchantments(&view), 2);
    assert_eq!(has_cities(&view), 0);
}

#[test]
fn a_rival_detect_magic_reveals_nothing_to_seat_one() {
    let mut s = game();
    cast(&mut s, 2, FIREBALL);
    cast(&mut s, 2, DETECT);
    assert_eq!(
        has_enchantments(&project_with_insight(&s, seat1(), DETECT, AWARENESS)),
        0
    );
}

#[test]
fn awareness_reveals_every_city() {
    let mut s = game();
    assert_eq!(has_cities(&project(&s, seat1())), 0);
    cast(&mut s, 1, AWARENESS);
    let view = project_with_insight(&s, seat1(), DETECT, AWARENESS);
    assert_eq!(has_cities(&view), 1);
    // Seat 1's own Awareness enchantment is visible to seat 1.
    assert_eq!(has_enchantments(&view), 1);
}

#[test]
fn all_scope_is_the_plain_view() {
    let mut s = game();
    cast(&mut s, 1, AWARENESS);
    assert_eq!(
        project_with_insight(&s, ViewScope::All, DETECT, AWARENESS),
        project(&s, ViewScope::All)
    );
}

/// Runs one command's transaction on `s` and returns its core patch.
fn cast_patch(s: &mut GameState, caster: u32, record: &str) -> mysteries_core::Patch {
    let (_, patch) = transact(s, |tx| cast_global(tx, WizardId(caster), record, 0, 0)).unwrap();
    patch
}

fn remove_enchantment(s: &mut GameState, id: EnchId) -> mysteries_core::Patch {
    let (_, patch) = transact(s, |tx| {
        tx.remove::<mysteries_core::state::Enchantment>(&id);
        Ok::<(), Reject>(())
    })
    .unwrap();
    patch
}

/// The live patch path keeps the insight rows current: a rival's enchantment appears under
/// Detect Magic, disappears when it ends, and every city appears under Awareness.
#[test]
fn filtered_patches_track_the_insight_rows() {
    let insight = Some((DETECT, AWARENESS));
    let mut s = game();
    let mut view = project_with_insight(&s, seat1(), DETECT, AWARENESS);

    // Rival's enchantment first (hidden), then seat 1's Detect Magic reveals it (alongside seat 1's
    // own Detect Magic).
    cast(&mut s, 2, FIREBALL);
    let patch = cast_patch(&mut s, 1, DETECT);
    let filtered = filter_with_insight(&view, &s, seat1(), &patch, insight);
    assert!(!filtered.ops.is_empty());
    apply(&mut view, &filtered);
    assert_eq!(view, project_with_insight(&s, seat1(), DETECT, AWARENESS));
    assert_eq!(has_enchantments(&view), 2);

    // The rival's enchantment ends: its row leaves the view, while seat 1's Detect Magic stays.
    let rival = s
        .enchantments
        .iter()
        .find(|(_, e)| e.caster == WizardId(2))
        .map(|(id, _)| *id)
        .unwrap();
    let prev = view.clone();
    let patch = remove_enchantment(&mut s, rival);
    let filtered = filter_with_insight(&prev, &s, seat1(), &patch, insight);
    apply(&mut view, &filtered);
    assert_eq!(view, project_with_insight(&s, seat1(), DETECT, AWARENESS));
    assert_eq!(has_enchantments(&view), 1);

    // Awareness reveals the city as soon as the spell is cast.
    let patch = cast_patch(&mut s, 1, AWARENESS);
    let filtered = filter_with_insight(&view, &s, seat1(), &patch, insight);
    apply(&mut view, &filtered);
    assert_eq!(view, project_with_insight(&s, seat1(), DETECT, AWARENESS));
    assert_eq!(has_cities(&view), 1);
}

/// Without the records the live path is the plain filter.
#[test]
fn filter_with_insight_without_records_is_the_plain_filter() {
    let mut s = game();
    let view = project(&s, seat1());
    let patch = cast_patch(&mut s, 1, AWARENESS);
    assert_eq!(
        filter_with_insight(&view, &s, seat1(), &patch, None),
        mysteries_session::filter::filter(&view, &s, seat1(), &patch)
    );
    // With the records, the Awareness city is sent too (alongside seat 1's own Awareness row)
    // and its tile is revealed.
    let with = filter_with_insight(&view, &s, seat1(), &patch, Some((DETECT, AWARENESS)));
    assert!(
        with.ops.len() >= 3,
        "expected Awareness enchantment, city entity, and city tile ops, got {:?}",
        with.ops
    );
}

/// T-360: the records come from the ruleset, so the plain `project` and `filter` (the calls the
/// server, the hot-seat host and the AI runner make) show the reveals with no extra argument.
#[test]
fn the_rulesets_records_drive_the_plain_view_and_filter() {
    let mut s = game();
    s.ruleset_mut().detect_magic_record = DETECT.into();
    s.ruleset_mut().awareness_record = AWARENESS.into();
    // Scenario: a rival global hidden until the viewer casts Detect Magic; Awareness reveals a
    // city on a tile the seat does not see.
    cast(&mut s, 2, FIREBALL);
    let mut view = project(&s, seat1());
    assert_eq!(has_enchantments(&view), 0, "hidden before Detect Magic");
    assert_eq!(has_cities(&view), 0);

    let patch = cast_patch(&mut s, 1, DETECT);
    let filtered = mysteries_session::filter::filter(&view, &s, seat1(), &patch);
    apply(&mut view, &filtered);
    assert_eq!(view, project(&s, seat1()));
    assert_eq!(
        has_enchantments(&view),
        2,
        "own Detect Magic + rival's global"
    );

    let patch = cast_patch(&mut s, 1, AWARENESS);
    let filtered = mysteries_session::filter::filter(&view, &s, seat1(), &patch);
    apply(&mut view, &filtered);
    assert_eq!(view, project(&s, seat1()));
    assert_eq!(has_cities(&view), 1, "Awareness reveals the city");

    assert_eq!(
        has_cities(&project(&s, ViewScope::Seat(SeatId(2)))),
        0,
        "seat 2 cast neither"
    );
}

#[test]
fn awareness_reveals_city_in_is_visible_map_pieces_and_terrain() {
    let mut s = game();
    s.ruleset_mut().awareness_record = AWARENESS.into();
    let cid = *s.cities.iter().next().unwrap().0;
    let idx = s
        .map
        .index(mysteries_map::TileRef {
            plane: 0,
            x: 50,
            y: 30,
        })
        .unwrap();

    assert!(!mysteries_session::explain::is_visible(
        &s,
        SeatId(1),
        TableKey::Cities,
        &cid
    ));
    assert!(mysteries_session::view::map_pieces(&s, seat1())
        .cities
        .is_empty());
    assert!(!project(&s, seat1()).terrain.contains_key(&idx));

    let mut view = project(&s, seat1());
    let patch = cast_patch(&mut s, 1, AWARENESS);
    let filtered = mysteries_session::filter::filter(&view, &s, seat1(), &patch);
    apply(&mut view, &filtered);

    assert!(mysteries_session::explain::is_visible(
        &s,
        SeatId(1),
        TableKey::Cities,
        &cid
    ));
    assert_eq!(
        mysteries_session::view::map_pieces(&s, seat1())
            .cities
            .len(),
        1
    );
    assert!(project(&s, seat1()).terrain.contains_key(&idx));
    assert!(view.terrain.contains_key(&idx));
}
