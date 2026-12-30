//! T-106a (AT-UI-06): the seat summary offers each unit the context action the core would accept:
//! Build for settlers, Meld for a spirit on a cleared node, nothing for a plain unit.

use std::collections::{BTreeMap, BTreeSet};

use mysteries_core::portal::CLEARED;
use mysteries_core::ruleset::{Build, CityKeys, FoundingRules, Ruleset};
use mysteries_core::state::{Components, SeatController, Site, Unit};
use mysteries_core::tx::transact;
use mysteries_core::{Command, CommandEnvelope, GameState};
use mysteries_map::path::CostTable;
use mysteries_map::{MapState, PlaneDef};
use mysteries_rules_core::nodes::{node_rules, NODE_KIND};
use mysteries_rules_core::site_mapgen::{KIND_KEY, POWER_KEY};
use mysteries_session::view::{seat_summary, seat_summary_with_actions, UnitAction};
use mysteries_std::ids::{SeatId, WizardId};
use mysteries_std::value::Value;

const UNIT_TYPE: &str = "core:unit/type";
const SETTLERS: &str = "test:unit/settlers";
const SPIRIT: &str = "test:unit/spirit";
const SPEARMEN: &str = "test:unit/spearmen";
const ENGINEERS: &str = "test:unit/engineers";
const RACE: &str = "test:race/plainsfolk";

fn set(items: &[&str]) -> BTreeSet<String> {
    items.iter().map(|s| s.to_string()).collect()
}

fn game() -> GameState {
    let mut s = GameState::new_debug(7, 60, 40);
    let plane = PlaneDef {
        id: 0,
        key: "test:plane/main".into(),
        width: 60,
        height: 40,
        wrap_x: true,
        wrap_y: false,
        temporary: false,
    };
    s.map = MapState::with_seats(vec![plane], 1).unwrap();
    let mut builds = BTreeMap::new();
    builds.insert(
        SETTLERS.to_string(),
        Build {
            cost: 30,
            unit: true,
            founds_city: true,
            population_cost: 1,
            races: set(&[RACE]),
            ..Default::default()
        },
    );
    let mut move_costs = CostTable::default();
    move_costs.set("walking", 0, 2);
    let constants: BTreeMap<String, i64> = [("warpDrain", 5), ("guardianMeldSides", 4)]
        .into_iter()
        .map(|(k, v)| (k.to_string(), v))
        .collect();
    *s.ruleset_mut() = Ruleset {
        unit_type_key: UNIT_TYPE.into(),
        move_points: 2,
        max_stack: 9,
        vision_radius: 2,
        builds,
        city_keys: CityKeys {
            houses: "test:city/houses".into(),
            race: "test:city/race".into(),
            ..Default::default()
        },
        builders: set(&[ENGINEERS]),
        city_spacing: 4,
        outpost_start: 3,
        move_costs,
        founding: FoundingRules {
            kind_key: KIND_KEY.into(),
            node: NODE_KIND.into(),
            ..Default::default()
        },
        nodes: node_rules(&constants, set(&[SPIRIT]), set(&[])).unwrap(),
        ..Default::default()
    };
    mysteries_rules_core::install(&mut s);
    for cmd in [
        Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        },
        Command::CreateWizard { seat: SeatId(0) },
    ] {
        let env = CommandEnvelope {
            seq: 0,
            seat: SeatId(0),
            turn: s.meta().turn,
            client_ref: None,
            cmd,
        };
        s.apply_envelope(&env).unwrap();
    }
    s
}

fn add_unit(s: &mut GameState, x: u16, y: u16, record: &str) -> u32 {
    let owner: WizardId = *s.wizards.iter().next().map(|(id, _)| id).unwrap();
    let mut c = Components::new();
    c.insert(UNIT_TYPE.into(), Value::Text(record.into()));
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

fn add_node(s: &mut GameState, x: u16, y: u16, cleared: bool) {
    let mut c = Components::new();
    c.insert(KIND_KEY.into(), Value::Text(NODE_KIND.into()));
    c.insert(POWER_KEY.into(), Value::Int(5));
    if cleared {
        c.insert(CLEARED.into(), Value::Bool(true));
    }
    transact(s, |tx| {
        tx.create_site(Site {
            x,
            y,
            plane: 0,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
}

fn actions(s: &GameState, unit: u32) -> Vec<UnitAction> {
    seat_summary_with_actions(s, SeatId(0), 1)
        .units
        .into_iter()
        .find(|u| u.id == unit)
        .map(|u| u.actions)
        .expect("the unit is the seat's")
}

#[test]
fn settlers_offer_build_and_a_plain_unit_offers_nothing() {
    let mut s = game();
    let settler = add_unit(&mut s, 10, 10, SETTLERS);
    let spearmen = add_unit(&mut s, 20, 10, SPEARMEN);
    assert_eq!(actions(&s, settler), vec![UnitAction::Build]);
    assert!(actions(&s, spearmen).is_empty());
}

/// UX-06: the panel shows the order with the core's reason instead of leaving the order out.
#[test]
fn a_settler_on_a_square_that_takes_no_city_says_why() {
    let mut s = game();
    add_node(&mut s, 5, 5, false);
    let blocked = add_unit(&mut s, 5, 5, SETTLERS);
    let free = add_unit(&mut s, 10, 10, SETTLERS);
    let spearmen = add_unit(&mut s, 5, 5, SPEARMEN);
    let blocker = |unit: u32| {
        seat_summary_with_actions(&s, SeatId(0), 1)
            .units
            .into_iter()
            .find(|u| u.id == unit)
            .expect("the unit is the seat's")
            .build_blocker
    };
    assert_eq!(
        blocker(blocked),
        Some(mysteries_core::Reject::FoundingBlocked(blocked))
    );
    assert_eq!(blocker(free), None);
    assert_eq!(blocker(spearmen), None, "spearmen found no city anywhere");
}

#[test]
fn a_zero_mp_settler_still_reports_founds_city() {
    let mut s = game();
    let settler = add_unit(&mut s, 10, 10, SETTLERS);
    let spearmen = add_unit(&mut s, 10, 10, SPEARMEN);
    transact(&mut s, |tx| {
        tx.update::<Unit, _>(&mysteries_std::ids::UnitId(settler), |u| u.moves_left = 0);
        Ok(())
    })
    .unwrap();
    let summary = seat_summary_with_actions(&s, SeatId(0), 1);
    let row = |id: u32| summary.units.iter().find(|u| u.id == id).unwrap();
    assert!(row(settler).actions.is_empty());
    assert_eq!(row(settler).build_blocker, None);
    assert_eq!(row(settler).founds_city, Some(true));
    assert_eq!(row(spearmen).founds_city, None);
}

#[test]
fn at_ui_06_settlers_offer_build_and_a_spirit_on_a_cleared_node_offers_meld() {
    let mut s = game();
    add_node(&mut s, 5, 5, false);
    add_node(&mut s, 30, 5, true);
    let guarded = add_unit(&mut s, 5, 5, SPIRIT);
    let cleared = add_unit(&mut s, 30, 5, SPIRIT);
    let elsewhere = add_unit(&mut s, 40, 20, SPIRIT);
    assert!(actions(&s, guarded).is_empty());
    assert_eq!(actions(&s, cleared), vec![UnitAction::Meld]);
    assert!(actions(&s, elsewhere).is_empty());
}

#[test]
fn the_summary_carries_the_wizards_mana() {
    let mut s = game();
    let wizard = *s.wizards.iter().next().map(|(id, _)| id).unwrap();
    transact(&mut s, |tx| {
        tx.update::<mysteries_core::state::Wizard, _>(&wizard, |w| w.mana = 42);
        Ok(())
    })
    .unwrap();
    assert_eq!(seat_summary(&s, SeatId(0), 1).mana, 42);
}

#[test]
fn pieces_carry_their_plane_and_the_summary_counts_planes() {
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    let low = add_unit(&mut s, 3, 3, SPEARMEN);
    let high = add_unit(&mut s, 4, 4, SPEARMEN);
    transact(&mut s, |tx| {
        mysteries_core::state::UnitWriter::new(tx, mysteries_std::ids::UnitId(high))
            .set_component(mysteries_core::units::PLANE.into(), Value::Int(1));
        Ok(())
    })
    .unwrap();
    let pieces = map_pieces(&s, ViewScope::All);
    let plane = |id: u32| pieces.units.iter().find(|p| p.id == id).unwrap().plane;
    assert_eq!((plane(low), plane(high)), (0, 1));
    assert_eq!(seat_summary(&s, SeatId(0), 1).planes, 1);
}

#[test]
fn a_view_cores_summary_lists_no_actions() {
    let mut s = game();
    let settler = add_unit(&mut s, 10, 10, SETTLERS);
    let plain = seat_summary(&s, SeatId(0), 1);
    assert!(plain.units.iter().all(|u| u.actions.is_empty()));
    assert_eq!(actions(&s, settler), vec![UnitAction::Build]);
}

#[test]
fn engineers_on_a_roadless_square_offer_build_road_and_spearmen_do_not() {
    let mut s = game();
    let engineers = add_unit(&mut s, 12, 12, ENGINEERS);
    let spearmen = add_unit(&mut s, 14, 12, SPEARMEN);
    assert_eq!(
        actions(&s, engineers),
        vec![UnitAction::BuildRoad, UnitAction::AutoRoad]
    );
    assert!(actions(&s, spearmen).is_empty());
}

/// A node of `realm` at (x, y), optionally held by the game's wizard.
fn add_realm_node(s: &mut GameState, x: u16, y: u16, realm: &str, held: bool) {
    let owner: WizardId = *s.wizards.iter().next().map(|(id, _)| id).unwrap();
    let mut c = Components::new();
    c.insert(KIND_KEY.into(), Value::Text(NODE_KIND.into()));
    c.insert(POWER_KEY.into(), Value::Int(5));
    c.insert(
        mysteries_rules_core::site_mapgen::NODE_TYPE_KEY.into(),
        Value::Text(realm.into()),
    );
    if held {
        c.insert(
            mysteries_core::state::OWNER.into(),
            Value::Int(i64::from(owner.0)),
        );
    }
    transact(s, |tx| {
        tx.create_site(Site {
            x,
            y,
            plane: 0,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
}

#[test]
fn t_863_map_pieces_list_only_the_sites_the_seat_sees_with_kind_and_owner() {
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    add_realm_node(&mut s, 5, 5, "core:realm/sorcery", true);
    add_realm_node(&mut s, 30, 5, "core:realm/chaos", false);
    let all = map_pieces(&s, ViewScope::All).sites;
    assert_eq!(all.len(), 2);
    let near = all.iter().find(|p| p.x == 5).unwrap();
    assert_eq!(near.kind, "node-sorcery");
    assert_eq!(near.owner, Some(0));
    assert!(!near.mine);
    let far = all.iter().find(|p| p.x == 30).unwrap();
    assert_eq!((far.kind.as_str(), far.owner), ("node-chaos", None));
    // The seat sees nothing yet: fog hides both sites.
    assert!(map_pieces(&s, ViewScope::Seat(SeatId(0))).sites.is_empty());
    // Sight over the first node lets the seat see it, and only it.
    transact(&mut s, |tx| {
        tx.set_fog(
            mysteries_map::TileRef {
                plane: 0,
                x: 5,
                y: 5,
            },
            0,
            mysteries_map::FogLayer::Visible,
            1,
        )?;
        Ok(())
    })
    .unwrap();
    let seen = map_pieces(&s, ViewScope::Seat(SeatId(0))).sites;
    assert_eq!(seen.len(), 1, "{seen:?}");
    assert_eq!(
        (seen[0].x, seen[0].kind.as_str(), seen[0].mine),
        (5, "node-sorcery", true)
    );
}

#[test]
fn map_pieces_mark_roads_rivers_and_specials_on_explored_tiles_only() {
    use mysteries_map::{flag, FogLayer, LayerKey, TileRef};
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    let at = |x: u16| TileRef { plane: 0, x, y: 5 };
    let known = s.map.index(at(5)).unwrap();
    let unknown = s.map.index(at(30)).unwrap();
    let owned = u32::from(flag::RIVER | flag::ROAD) | (3 << flag::OWNER_SHIFT);
    transact(&mut s, |tx| {
        for x in [5, 30] {
            tx.set_tile(at(x), LayerKey::Flags, owned)?;
            tx.set_tile(at(x), LayerKey::Special, 4)?;
        }
        tx.set_fog(at(5), 0, FogLayer::Visible, 1)?;
        tx.set_fog(at(5), 0, FogLayer::Explored, 1)?;
        Ok(())
    })
    .unwrap();
    // The square's owner is not part of the flags a seat gets.
    let flags = u32::from(flag::RIVER | flag::ROAD);
    let seen = map_pieces(&s, ViewScope::Seat(SeatId(0))).marks;
    assert!(seen.contains(&(known, flags, 4)), "{seen:?}");
    assert!(seen.iter().all(|m| m.0 != unknown), "{seen:?}");
    let all = map_pieces(&s, ViewScope::All).marks;
    assert!(all.contains(&(unknown, flags, 4)), "{all:?}");
}

#[test]
fn map_pieces_preserves_cleared_lairs_with_cleared_true() {
    use mysteries_core::state::{Components, Site};
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    s.ruleset_mut()
        .founding
        .lairs
        .insert("core:site/lair-weak".into());
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(
            tx.state().ruleset().nodes.kind_key.clone(),
            Value::Text("core:site/lair-weak".into()),
        );
        c.insert(CLEARED.into(), Value::Bool(true));
        tx.create_site(Site {
            x: 12,
            y: 8,
            plane: 0,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
    let sites = map_pieces(&s, ViewScope::All).sites;
    let lair = sites
        .iter()
        .find(|p| p.x == 12 && p.y == 8)
        .expect("cleared lair remains in MapPieces.sites");
    assert_eq!(lair.kind, "lair");
    assert_eq!(lair.record.as_deref(), Some("core:site/lair-weak"));
    assert!(lair.cleared);
}

#[test]
fn a_settler_too_close_to_city_omits_build_from_actions() {
    use mysteries_core::state::City;
    let mut s = game();
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert("test:city/houses".into(), Value::Int(3));
        c.insert("test:city/race".into(), Value::Text(RACE.into()));
        tx.create_city(City { x: 10, y: 10, c });
        Ok(())
    })
    .unwrap();
    let too_close = add_unit(&mut s, 11, 10, SETTLERS);
    let far = add_unit(&mut s, 20, 10, SETTLERS);
    let summary = seat_summary_with_actions(&s, SeatId(0), 1);
    let unit = |id: u32| summary.units.iter().find(|u| u.id == id).unwrap().clone();
    assert!(
        unit(too_close).actions.is_empty(),
        "TooCloseToCity settler must not offer Build"
    );
    assert_eq!(
        unit(too_close).build_blocker,
        Some(mysteries_core::Reject::TooCloseToCity(too_close))
    );
    assert_eq!(unit(far).actions, vec![UnitAction::Build]);
    assert_eq!(unit(far).build_blocker, None);
}

#[test]
fn map_pieces_exposes_lair_record_and_lair_type() {
    use mysteries_core::state::{Components, Site};
    use mysteries_rules_core::encounter_sites::LAIR_TYPE_KEY;
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    s.ruleset_mut()
        .founding
        .lairs
        .insert("core:site/lair-strong".into());
    transact(&mut s, |tx| {
        let mut c = Components::new();
        c.insert(
            tx.state().ruleset().nodes.kind_key.clone(),
            Value::Text("core:site/lair-strong".into()),
        );
        c.insert(
            LAIR_TYPE_KEY.into(),
            Value::Text("core:lair/ancient-temple".into()),
        );
        tx.create_site(Site {
            x: 10,
            y: 6,
            plane: 0,
            portal_to: None,
            c,
        })?;
        Ok(())
    })
    .unwrap();
    let sites = map_pieces(&s, ViewScope::All).sites;
    let lair = sites
        .iter()
        .find(|p| p.x == 10 && p.y == 6)
        .expect("strong lair is in MapPieces.sites");
    assert_eq!(lair.kind, "lair");
    assert_eq!(lair.record.as_deref(), Some("core:site/lair-strong"));
    assert_eq!(
        lair.lair_type.as_deref(),
        Some("core:lair/ancient-temple")
    );
    assert!(!lair.cleared);
}

#[test]
fn map_pieces_marks_warped_node() {
    use mysteries_session::view::{map_pieces, ViewScope};
    let mut s = game();
    add_node(&mut s, 30, 5, true);
    let (site_id, _) = s.sites.iter().next().expect("node created");
    let site_id = *site_id;
    transact(&mut s, |tx| {
        let mut c = tx.state().sites.get(&site_id).unwrap().c.clone();
        c.insert(
            mysteries_rules_core::site_mapgen::NODE_TYPE_KEY.into(),
            Value::Text("core:node/chaos".into()),
        );
        mysteries_core::state::SiteWriter::new(tx, site_id).set_c(c);
        Ok(())
    })
    .unwrap();

    let before = map_pieces(&s, ViewScope::All)
        .sites
        .into_iter()
        .find(|p| p.id == site_id.0)
        .expect("node in MapPieces.sites");
    assert!(!before.warped);

    transact(&mut s, |tx| {
        let mut c = tx.state().sites.get(&site_id).unwrap().c.clone();
        c.insert(mysteries_core::node::WARP.into(), Value::Bool(true));
        mysteries_core::state::SiteWriter::new(tx, site_id).set_c(c);
        Ok(())
    })
    .unwrap();

    let after = map_pieces(&s, ViewScope::All)
        .sites
        .into_iter()
        .find(|p| p.id == site_id.0)
        .expect("warped node in MapPieces.sites");
    assert!(after.warped);
}

#[test]
fn map_pieces_marks_include_river_only_when_explored() {
    use mysteries_map::{flag, FogLayer, LayerKey, TileRef};
    use mysteries_session::view::{map_pieces, ViewScope};

    let mut s = game();
    let tile = TileRef {
        plane: 0,
        x: 5,
        y: 5,
    };
    let idx = s.map.index(tile).expect("tile index");
    let river_bit = u32::from(flag::RIVER);
    transact(&mut s, |tx| tx.set_tile(tile, LayerKey::Flags, river_bit)).unwrap();

    let hidden = map_pieces(&s, ViewScope::Seat(SeatId(0)));
    assert!(
        !hidden.marks.iter().any(|&(i, _, _)| i == idx),
        "unexplored river tile must stay hidden from seat's MapPieces.marks"
    );

    transact(&mut s, |tx| tx.set_fog(tile, 0, FogLayer::Explored, 1)).unwrap();

    let explored = map_pieces(&s, ViewScope::Seat(SeatId(0)));
    assert!(
        explored
            .marks
            .iter()
            .any(|&(i, flags, _)| i == idx && (flags & river_bit) != 0),
        "explored river tile must expose flag::RIVER in MapPieces.marks"
    );
}
