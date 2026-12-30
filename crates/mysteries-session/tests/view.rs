//! T-024 acceptance: a seat's view holds only what it may see. Wizard gold and other seats'
//! prompts stay private, and units outside a seat's vision never reach its projection
//! (AT-MP-03 groundwork).

use crate::common::{wizard_of, SEAT0, SEAT1};
use std::collections::BTreeMap;

use mysteries_core::debug::DebugOp;
use mysteries_core::patch::PatchOp;
use mysteries_core::state::{SeatController, TableKey, Unit, Wizard};
use mysteries_core::{Command, GameState, Patch};
use mysteries_map::{FogLayer, LayerKey, MapState, TileRef};
use mysteries_session::view::{project, SeatView, ViewScope};
use mysteries_session::{ControllerKind, SessionHost};
use mysteries_std::ids::{SeatId, WizardId};

/// A 60 × 40 debug game with two seats, one wizard each, created through a host.
fn two_humans() -> GameState {
    let mut state = GameState::new_debug(7, 60, 40);
    state.map = MapState::with_seats(state.map.planes.clone(), 2).unwrap();
    let kinds: BTreeMap<SeatId, ControllerKind> = [
        (SeatId(0), ControllerKind::Local),
        (SeatId(1), ControllerKind::Remote),
    ]
    .into_iter()
    .collect();
    let mut host = SessionHost::sequential(state, kinds);
    for (s, controller) in [
        (0, SeatController::LocalHuman),
        (1, SeatController::RemoteHuman),
    ] {
        host.submit(
            SeatId(s),
            Command::SetSeat {
                seat: SeatId(s),
                controller,
            },
        )
        .unwrap();
        host.submit(SeatId(s), Command::CreateWizard { seat: SeatId(s) })
            .unwrap();
    }
    host.state().clone()
}

fn tile(s: &GameState, x: u16, y: u16) -> u32 {
    s.map
        .index(TileRef { plane: 0, x, y })
        .expect("tile on the map")
}

fn run(s: &mut GameState, cmd: Command) {
    s.apply(&cmd).expect("command accepted");
}

/// Writes one core patch op to the state, as undo and replay do.
fn write(s: &mut GameState, op: PatchOp) {
    Patch { ops: vec![op] }.apply(s);
}

fn set_fog(s: &mut GameState, layer: FogLayer, seat: u8, index: u32, value: u32) {
    let prev = s.map.fog(layer, seat, index).expect("seat and tile exist");
    write(
        s,
        PatchOp::Fog {
            layer,
            seat,
            index,
            value,
            prev,
        },
    );
}

/// Seat `seat` sees a tile now, as a stamp would leave it: explored, visible, and the terrain
/// remembered.
fn see(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let i = tile(s, x, y);
    let terrain = s.map.get(LayerKey::Terrain, i).unwrap_or(0);
    set_fog(s, FogLayer::Explored, seat, i, 1);
    set_fog(s, FogLayer::Remembered, seat, i, terrain);
    set_fog(s, FogLayer::Visible, seat, i, 1);
}

fn unsee(s: &mut GameState, seat: u8, x: u16, y: u16) {
    let i = tile(s, x, y);
    set_fog(s, FogLayer::Visible, seat, i, 0);
}

fn set_terrain(s: &mut GameState, x: u16, y: u16, value: u32) {
    let index = tile(s, x, y);
    let prev = s.map.get(LayerKey::Terrain, index).unwrap_or(0);
    write(
        s,
        PatchOp::Tile {
            layer: LayerKey::Terrain,
            index,
            value,
            prev,
        },
    );
}

fn terrain_at(view: &SeatView, s: &GameState, x: u16, y: u16) -> Option<u32> {
    view.terrain.get(&tile(s, x, y)).copied()
}

/// The postcard bytes of a unit row, as the view stores it.
fn unit_row(x: u16, y: u16, owner: Option<WizardId>) -> Vec<u8> {
    postcard::to_allocvec(&Unit {
        x,
        y,
        c: Default::default(),
        owner,
        moves_left: 0,
    })
    .unwrap()
}

fn contains(haystack: &[u8], needle: &[u8]) -> bool {
    haystack.windows(needle.len()).any(|w| w == needle)
}

/// The postcard bytes of everything a view holds, in order.
fn bytes_of(view: &SeatView) -> Vec<u8> {
    let mut out = Vec::new();
    for ((table, key), row) in &view.entities {
        out.extend(postcard::to_allocvec(table).unwrap());
        out.extend(key);
        out.extend(row);
    }
    out
}

#[test]
fn a_seat_sees_its_own_gold_and_not_the_gold_of_other_seats() {
    let mut s = two_humans();
    let own = wizard_of(&s, 0);
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::SetWizardGold {
                wizard: own,
                gold: 42,
            },
        },
    );
    let key = (
        TableKey::Wizards,
        postcard::to_allocvec(&WizardId(own)).unwrap(),
    );
    let gold_in = |view: &SeatView| -> i64 {
        let w: Wizard = postcard::from_bytes(&view.entities[&key]).unwrap();
        w.gold
    };
    assert_eq!(gold_in(&project(&s, SEAT0)), 42);
    assert_eq!(
        gold_in(&project(&s, SEAT1)),
        0,
        "rival reserves are stripped"
    );
    assert_eq!(gold_in(&project(&s, ViewScope::All)), 42);
}

#[test]
fn decisions_are_projected_only_to_the_seat_that_answers_them() {
    let mut s = two_humans();
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::OpenTestDecision { seat: 0 },
        },
    );
    let has_decision = |view: &SeatView| {
        view.entities
            .keys()
            .any(|(table, _)| *table == TableKey::Decisions)
    };
    assert!(has_decision(&project(&s, SEAT0)));
    assert!(!has_decision(&project(&s, SEAT1)));
    assert!(has_decision(&project(&s, ViewScope::All)));
}

#[test]
fn a_seat_never_receives_entities_outside_its_vision() {
    let mut s = two_humans();
    let (near, far) = ((10, 10), (50, 30));
    let gold = 987_654_321_i64;
    let own_gold = wizard_of(&s, 0);
    run(
        &mut s,
        Command::Debug {
            op: DebugOp::SetWizardGold {
                wizard: own_gold,
                gold,
            },
        },
    );
    run(
        &mut s,
        Command::Spawn {
            x: near.0,
            y: near.1,
        },
    );
    run(&mut s, Command::Spawn { x: far.0, y: far.1 });
    see(&mut s, 0, near.0, near.1);

    let seat1 = bytes_of(&project(&s, SEAT1));
    let seat0 = bytes_of(&project(&s, SEAT0));
    assert!(
        !contains(
            &seat1,
            &unit_row(far.0, far.1, Some(WizardId(wizard_of(&s, 0))))
        ),
        "seat 1 holds no unit outside its vision"
    );
    assert!(
        !contains(&seat1, &postcard::to_allocvec(&gold).unwrap()),
        "seat 1 holds no gold of seat 0"
    );
    assert!(
        contains(
            &seat0,
            &unit_row(near.0, near.1, Some(WizardId(wizard_of(&s, 0))))
        ),
        "seat 0 holds the unit it can see (so the check above is not vacuous)"
    );

    see(&mut s, 1, far.0, far.1);
    assert!(
        contains(
            &bytes_of(&project(&s, SEAT1)),
            &unit_row(far.0, far.1, Some(WizardId(wizard_of(&s, 0))))
        ),
        "a unit enters the view when its tile is seen"
    );
}

#[test]
fn terrain_is_current_on_visible_tiles_and_last_seen_once_out_of_sight() {
    let mut s = two_humans();
    set_terrain(&mut s, 10, 10, 3);
    see(&mut s, 0, 10, 10);
    assert_eq!(terrain_at(&project(&s, SEAT0), &s, 10, 10), Some(3));
    assert_eq!(
        terrain_at(&project(&s, SEAT1), &s, 10, 10),
        None,
        "unexplored"
    );

    unsee(&mut s, 0, 10, 10);
    set_terrain(&mut s, 10, 10, 5);
    assert_eq!(
        terrain_at(&project(&s, SEAT0), &s, 10, 10),
        Some(3),
        "remembered terrain, not the current one"
    );
    assert_eq!(
        terrain_at(&project(&s, ViewScope::All), &s, 10, 10),
        Some(5)
    );
}

#[test]
fn the_observer_scope_sees_every_unit_and_every_tile() {
    let mut s = two_humans();
    run(&mut s, Command::Spawn { x: 50, y: 30 });
    let all = project(&s, ViewScope::All);
    assert!(contains(
        &bytes_of(&all),
        &unit_row(50, 30, Some(WizardId(wizard_of(&s, 0))))
    ));
    assert_eq!(all.terrain.len() as u32, s.map.total_tiles());
}

mod rival_art {
    use super::{see, two_humans};
    use crate::common::{wizard_of, SEAT0, SEAT1};
    use mysteries_core::ruleset::{UnitMovement, UnitProfile};
    use mysteries_core::state::{Components, Enchantment, Item, TableKey, TargetRef, Unit};
    use mysteries_core::transport::SAILING;
    use mysteries_core::tx::transact;
    use mysteries_core::GameState;
    use mysteries_session::view::{map_pieces, project, Piece, ViewScope};
    use mysteries_std::ids::{UnitId, WizardId};
    use mysteries_std::value::Value;

    const TYPE: &str = "core:unit/type";
    const INVIS: &str = "core:ability/invisibility";

    fn setup() -> GameState {
        let mut s = two_humans();
        let rs = s.ruleset_mut();
        rs.unit_type_key = TYPE.into();
        let profile = |melee, ranged| UnitProfile {
            melee,
            ranged,
            ..Default::default()
        };
        for (name, m, r) in [
            ("t:weak", 0, 0),
            ("t:melee", 3, 0),
            ("t:mixed", 2, 3),
            ("t:other", 3, 2),
        ] {
            rs.unit_profiles.insert(name.into(), profile(m, r));
        }
        rs.unit_profiles.insert("t:ship".into(), profile(0, 0));
        rs.unit_movement.insert(
            "t:ship".into(),
            UnitMovement {
                profile: SAILING.into(),
                capacity: 2,
                moves: None,
            },
        );
        rs.unit_abilities
            .insert("t:ghost".into(), vec![INVIS.to_string()]);
        rs.unit_profiles.insert("t:ghost".into(), profile(9, 9));
        s
    }

    fn add(s: &mut GameState, seat: u32, x: u16, y: u16, record: &str) -> u32 {
        let owner = WizardId(wizard_of(s, seat));
        let mut c = Components::new();
        c.insert(TYPE.into(), Value::Text(record.into()));
        let mut id = None;
        transact(s, |tx| {
            id = Some(tx.create_unit(Unit {
                x,
                y,
                c,
                owner: Some(owner),
                moves_left: 2,
            }));
            Ok(())
        })
        .unwrap();
        id.unwrap().0
    }

    fn rec(pieces: &[Piece], id: u32) -> Option<String> {
        pieces
            .iter()
            .find(|p| p.id == id)
            .and_then(|p| p.record.clone())
    }

    fn rival_record_at_tile(units: &[(&str, u32)]) -> Vec<Option<String>> {
        let mut s = setup();
        see(&mut s, 0, 5, 5);
        let ids: Vec<u32> = units
            .iter()
            .map(|(r, o)| add(&mut s, *o, 5, 5, r))
            .collect();
        let pieces = map_pieces(&s, SEAT0).units;
        ids.iter().map(|id| rec(&pieces, *id)).collect()
    }

    #[test]
    fn priority_is_melee_plus_ranged_and_the_top_unit_is_typed() {
        let r = rival_record_at_tile(&[("t:melee", 1), ("t:mixed", 1), ("t:weak", 1)]);
        assert_eq!(r, vec![None, Some("t:mixed".into()), None]);
    }

    #[test]
    fn a_unit_with_no_attack_still_has_priority_one() {
        let r = rival_record_at_tile(&[("t:weak", 1)]);
        assert_eq!(r, vec![Some("t:weak".into())]);
    }

    #[test]
    fn a_transport_beats_any_fighter() {
        let r = rival_record_at_tile(&[("t:mixed", 1), ("t:ship", 1)]);
        assert_eq!(r, vec![None, Some("t:ship".into())]);
    }

    #[test]
    fn a_tie_goes_to_the_lowest_unit_id() {
        let r = rival_record_at_tile(&[("t:mixed", 1), ("t:other", 1)]);
        assert_eq!(r, vec![Some("t:mixed".into()), None]);
    }

    #[test]
    fn an_own_unit_keeps_its_record_whatever_the_rivals() {
        let mut s = setup();
        see(&mut s, 0, 5, 5);
        let mine = add(&mut s, 0, 5, 5, "t:weak");
        let rival = add(&mut s, 1, 5, 5, "t:melee");
        let pieces = map_pieces(&s, SEAT0).units;
        assert_eq!(rec(&pieces, mine), Some("t:weak".into()));
        assert_eq!(rec(&pieces, rival), Some("t:melee".into()));
    }

    #[test]
    fn an_invisible_rival_is_not_sent_but_its_owner_and_observers_see_it() {
        let mut s = setup();
        see(&mut s, 0, 5, 5);
        see(&mut s, 1, 5, 5);
        let ghost = add(&mut s, 1, 5, 5, "t:ghost");
        let plain = add(&mut s, 1, 5, 5, "t:melee");
        let ids =
            |scope| -> Vec<u32> { map_pieces(&s, scope).units.iter().map(|p| p.id).collect() };
        assert_eq!(ids(SEAT0), vec![plain]);
        assert_eq!(
            rec(&map_pieces(&s, SEAT0).units, plain),
            Some("t:melee".into())
        );
        assert_eq!(ids(SEAT1), vec![ghost, plain]);
        assert_eq!(ids(ViewScope::All), vec![ghost, plain]);
        let has = |scope, id: u32| {
            project(&s, scope)
                .entities
                .contains_key(&(TableKey::Units, postcard::to_allocvec(&UnitId(id)).unwrap()))
        };
        assert!(!has(SEAT0, ghost) && has(SEAT0, plain));
        assert!(has(SEAT1, ghost));
    }

    #[test]
    fn an_invisibility_enchantment_or_item_hides_a_rival_unit() {
        let mut s = setup();
        see(&mut s, 0, 5, 5);
        see(&mut s, 1, 5, 5);
        let a = add(&mut s, 1, 5, 5, "t:melee");
        let b = add(&mut s, 1, 5, 5, "t:melee");
        let caster = WizardId(wizard_of(&s, 1));
        transact(&mut s, |tx| {
            tx.create_enchantment(Enchantment {
                target: TargetRef::Unit(UnitId(a)),
                caster,
                record: "core:spell/invisibility".into(),
                upkeep: 0,
                cost: 0,
            });
            tx.create_item(Item {
                powers: vec!["core:itemPower/invisibility".into()],
                holder: Some(UnitId(b)),
                ..Default::default()
            });
            Ok(())
        })
        .unwrap();
        assert!(map_pieces(&s, SEAT0).units.is_empty());
        assert_eq!(map_pieces(&s, SEAT1).units.len(), 2);
    }

    fn has_unit_row(s: &GameState, scope: ViewScope, id: u32) -> bool {
        project(s, scope)
            .entities
            .contains_key(&(TableKey::Units, postcard::to_allocvec(&UnitId(id)).unwrap()))
    }

    fn setup_reveal_world(vision_radius: u8) -> GameState {
        let mut s = setup();
        let rs = s.ruleset_mut();
        rs.vision_radius = vision_radius;
        for (name, ability) in [
            ("t:true-sight", "core:ability/true-sight"),
            ("t:illusion-immune", "core:ability/illusion-immunity"),
            (
                "t:combined-immune",
                "core:ability/fire-cold-poison-stoning-death-illusion-immunity",
            ),
        ] {
            rs.unit_abilities
                .insert(name.into(), vec![ability.to_string()]);
            rs.unit_profiles.insert(name.into(), UnitProfile::default());
        }
        s
    }

    #[test]
    fn true_sight_and_illusion_immunity_abilities_reveal_invisible_rivals_in_vision() {
        for revealer_record in ["t:true-sight", "t:illusion-immune", "t:combined-immune"] {
            let mut s = setup_reveal_world(2);
            see(&mut s, 0, 5, 5);
            let ghost = add(&mut s, 1, 5, 5, "t:ghost");
            let plain_ench = add(&mut s, 1, 5, 5, "t:melee");
            let plain_item = add(&mut s, 1, 5, 5, "t:melee");
            let _watcher = add(&mut s, 0, 3, 7, revealer_record);
            let caster = WizardId(wizard_of(&s, 1));
            transact(&mut s, |tx| {
                tx.create_enchantment(Enchantment {
                    target: TargetRef::Unit(UnitId(plain_ench)),
                    caster,
                    record: "core:spell/invisibility".into(),
                    upkeep: 0,
                    cost: 0,
                });
                tx.create_item(Item {
                    powers: vec!["core:itemPower/invisibility".into()],
                    holder: Some(UnitId(plain_item)),
                    ..Default::default()
                });
                Ok(())
            })
            .unwrap();

            let piece_ids: Vec<u32> = map_pieces(&s, SEAT0).units.iter().map(|p| p.id).collect();
            for hidden in [ghost, plain_ench, plain_item] {
                assert!(
                    piece_ids.contains(&hidden),
                    "{revealer_record} should reveal unit {hidden}"
                );
                assert!(
                    has_unit_row(&s, SEAT0, hidden),
                    "{revealer_record} should include row for {hidden}"
                );
            }
        }
    }

    #[test]
    fn granted_ability_true_sight_spell_and_item_reveal_invisible_rivals() {
        // Granted ABILITIES component.
        let mut s = setup_reveal_world(2);
        see(&mut s, 0, 5, 5);
        let ghost = add(&mut s, 1, 5, 5, "t:ghost");
        let scout = add(&mut s, 0, 4, 5, "t:weak");
        transact(&mut s, |tx| {
            tx.update::<Unit, _>(&UnitId(scout), |u| {
                u.c.insert(
                    mysteries_rules_core::experience::ABILITIES.into(),
                    Value::List(vec![Value::Text("core:ability/true-sight".into())]),
                );
            });
            Ok(())
        })
        .unwrap();
        assert!(has_unit_row(&s, SEAT0, ghost));
        assert!(map_pieces(&s, SEAT0).units.iter().any(|p| p.id == ghost));

        // Unit enchantment core:spell/true-sight.
        let mut s = setup_reveal_world(2);
        see(&mut s, 0, 5, 5);
        let ghost = add(&mut s, 1, 5, 5, "t:ghost");
        let scout = add(&mut s, 0, 6, 4, "t:weak");
        let caster0 = WizardId(wizard_of(&s, 0));
        transact(&mut s, |tx| {
            tx.create_enchantment(Enchantment {
                target: TargetRef::Unit(UnitId(scout)),
                caster: caster0,
                record: "core:spell/true-sight".into(),
                upkeep: 0,
                cost: 0,
            });
            Ok(())
        })
        .unwrap();
        assert!(has_unit_row(&s, SEAT0, ghost));
        assert!(map_pieces(&s, SEAT0).units.iter().any(|p| p.id == ghost));

        // Held item with core:itemPower/true-sight.
        let mut s = setup_reveal_world(2);
        see(&mut s, 0, 5, 5);
        let ghost = add(&mut s, 1, 5, 5, "t:ghost");
        let hero = add(&mut s, 0, 7, 7, "t:weak");
        transact(&mut s, |tx| {
            tx.create_item(Item {
                powers: vec!["core:itemPower/true-sight".into()],
                holder: Some(UnitId(hero)),
                ..Default::default()
            });
            Ok(())
        })
        .unwrap();
        assert!(has_unit_row(&s, SEAT0, ghost));
        assert!(map_pieces(&s, SEAT0).units.iter().any(|p| p.id == ghost));
    }

    #[test]
    fn revealer_requires_vision_range_same_plane_and_viewer_ownership() {
        let mut s = setup_reveal_world(2);
        // Add a second plane so cross-plane revealing can be checked too.
        let mut planes = s.map.planes.clone();
        let mut p1 = planes[0].clone();
        p1.id = 1;
        p1.key = "test:plane/lunarius".into();
        planes.push(p1);
        s.map = mysteries_map::MapState::with_seats(planes, 2).unwrap();
        see(&mut s, 0, 5, 5);

        let ghost = add(&mut s, 1, 5, 5, "t:ghost");
        // Far own True Sight unit (distance 3 > vision_radius 2).
        let _far = add(&mut s, 0, 2, 5, "t:true-sight");
        // Own True Sight unit at (5, 5) on plane 1.
        let other_plane = add(&mut s, 0, 5, 5, "t:true-sight");
        // Rival's own True Sight unit next to the ghost does not reveal it to seat 0.
        let _rival_watcher = add(&mut s, 1, 5, 5, "t:true-sight");
        transact(&mut s, |tx| {
            tx.update::<Unit, _>(&UnitId(other_plane), |u| {
                u.c.insert(mysteries_core::units::PLANE.into(), Value::Int(1));
            });
            Ok(())
        })
        .unwrap();

        assert!(!has_unit_row(&s, SEAT0, ghost));
        assert!(!map_pieces(&s, SEAT0).units.iter().any(|p| p.id == ghost));
    }

    #[test]
    fn revealer_wraps_across_east_west_seam() {
        let mut s = setup_reveal_world(2);
        see(&mut s, 0, 59, 5);
        let ghost = add(&mut s, 1, 59, 5, "t:ghost");
        let _watcher = add(&mut s, 0, 0, 6, "t:true-sight");

        assert!(has_unit_row(&s, SEAT0, ghost));
        assert!(map_pieces(&s, SEAT0).units.iter().any(|p| p.id == ghost));
    }

    #[test]
    fn revealed_invisible_unit_competes_for_tile_draw_priority() {
        let mut s = setup_reveal_world(2);
        see(&mut s, 0, 5, 5);
        let plain = add(&mut s, 1, 5, 5, "t:melee");
        let ghost = add(&mut s, 1, 5, 5, "t:ghost");

        // Unrevealed: only the weaker plain unit is visible and typed.
        let before = map_pieces(&s, SEAT0).units;
        assert_eq!(before.iter().map(|p| p.id).collect::<Vec<_>>(), vec![plain]);
        assert_eq!(rec(&before, plain), Some("t:melee".into()));

        // Revealed by a True Sight unit in range: ghost (attack 18) beats plain (attack 3).
        let _watcher = add(&mut s, 0, 4, 5, "t:true-sight");
        let after = map_pieces(&s, SEAT0).units;
        assert_eq!(rec(&after, ghost), Some("t:ghost".into()));
        assert_eq!(rec(&after, plain), None);
    }

    #[test]
    fn enemy_city_stays_in_view_after_leaving_sight() {
        let mut s = setup_reveal_world(2);
        let owner = WizardId(wizard_of(&s, 1));
        let mut c = Components::new();
        c.insert("core:city/owner".into(), Value::Int(i64::from(owner.0)));
        let city = transact(&mut s, |tx| {
            let id = tx.create_city(mysteries_core::state::City { x: 5, y: 5, c });
            Ok::<_, mysteries_core::Reject>(id)
        })
        .unwrap();

        // Explore and see (5, 5), then lose active sight while keeping it explored.
        see(&mut s, 0, 5, 5);
        assert!(map_pieces(&s, SEAT0).cities.iter().any(|c| c.id == city.0));

        transact(&mut s, |tx| {
            let tile = mysteries_map::TileRef {
                plane: 0,
                x: 5,
                y: 5,
            };
            tx.set_fog(tile, 0, mysteries_map::FogLayer::Visible, 0)
        })
        .unwrap();

        assert!(
            map_pieces(&s, SEAT0).cities.iter().any(|c| c.id == city.0),
            "explored enemy city must remain in map_pieces after leaving sight"
        );
        let projected = project(&s, SEAT0);
        assert!(
            projected
                .entities
                .keys()
                .any(|(t, _)| *t == TableKey::Cities),
            "explored enemy city must remain in projected SeatView after leaving sight"
        );
    }
}
