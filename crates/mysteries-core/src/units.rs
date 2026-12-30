//! Unit moves (T-031; architecture §9 "Pathfinding and vision"; UNT-07, WLD-02, WLD-06) and unit
//! orders (T-031a; UNT-07, TRN-02).
//!
//! A stack moves along a path the client sends. The core checks the path step by step against
//! the walking cost layer, spends half points and stops where the points run out.
//! Vision is stamped for the mover's seat after the move. Moves never search: the path
//! is the client's, and the core checks it. The one search is the path preview (`path_preview`,
//! design), which runs over the seat's explored tiles only.
//!
//! Orders live in two unit components: a turn order (`Done`, `Wait`, cleared at turn
//! start) and a standing order (`Sentry`, `GoTo`, kept until a move or the path's end). Turn
//! start follows a Go To under design.

use alloc::collections::{BTreeMap, BTreeSet, BinaryHeap, VecDeque};
use alloc::vec;
use alloc::vec::Vec;
use core::cmp::Reverse;

use mysteries_map::path::{find_path_with_portals, path_cost_with_portals, PortalLink, IMPASSABLE};
use mysteries_map::{flag, FogLayer, LayerKey, TileRef};
use mysteries_std::ids::{CityId, SeatId, UnitId, WizardId};
use mysteries_std::value::Value;
use serde::{Deserialize, Serialize};

use crate::battle;
use crate::conquest;
use crate::handler::{wizard_of, CommandHandler};
use crate::move_costs::{self, layer_for, with_roads};
use crate::portal;
use crate::state::{BattleKind, ComponentKey, GameState, TargetRef, Unit, UnitWriter, OWNER};
use crate::transport;
use crate::tx::Tx;
use crate::vision::{stamp_vision, VisionSource};
use crate::{Command, EventKind, Reject, Visibility};

/// The profile every unit walks with until unit profiles arrive with unit content.
pub const WALKING: &str = "walking";

/// The component that holds a unit's turn order, `Done` or `Wait`. Cleared at turn start.
pub const TURN_ORDER: &str = "core:unit/turn-order";

/// The component that holds a unit's standing order, `Sentry` or `GoTo`. Kept across turns
///.
pub const STANDING_ORDER: &str = "core:unit/standing-order";

/// The component that holds the plane of a unit on any plane but 0. Absent means plane 0, so
/// units that never leave plane 0 keep their stored bytes. The same key T-060 uses for cities
/// and units.
pub const PLANE: &str = "core:component/plane";

/// Turns of work a Build Road or Purify order has done on its tile. Removed with the
/// standing order.
pub const WORK: &str = "core:unit/work";

/// The die stream of the Explore order: one die a turn for each exploring group, keyed by
/// unit ID. It keeps the name it had when the order was called Patrol.
const EXPLORE_STREAM: &str = "patrol";

/// Drops the streams keyed by a unit ID once the unit is gone (T-162): its explore stream and its
/// meld contest stream. Call it after the unit's last draw and before its row is removed.
pub fn drop_unit_streams(tx: &mut Tx, id: UnitId) {
    tx.drop_stream(EXPLORE_STREAM, u64::from(id.0));
    tx.drop_stream(crate::node::MELD_STREAM, u64::from(id.0));
}

/// The eight grid steps a exploring unit may take, in die order.
const DIRECTIONS: [(i32, i32); 8] = [
    (-1, -1),
    (0, -1),
    (1, -1),
    (-1, 0),
    (1, 0),
    (-1, 1),
    (0, 1),
    (1, 1),
];

/// The tile a unit stands on: its position and its plane.
pub fn tile_of(unit: &Unit) -> TileRef {
    let plane = match unit.c.get(PLANE) {
        Some(Value::Int(p)) => u8::try_from(*p).unwrap_or(0),
        _ => 0,
    };
    TileRef {
        plane,
        x: unit.x,
        y: unit.y,
    }
}

/// Puts a unit on `tile`: its position, and its plane when that is not 0.
pub(crate) fn place(writer: &mut UnitWriter<'_, '_>, tile: TileRef) {
    writer.set_x(tile.x);
    writer.set_y(tile.y);
    if tile.plane == 0 {
        writer.remove_component(PLANE);
    } else {
        writer.set_component(PLANE.into(), Value::Int(i64::from(tile.plane)));
    }
}

/// Puts `unit` on `tile` and ends its standing order and work: a spell's relocation (Plane Shift,
/// Word of Recall). Nothing is checked here; the caller decides whether the tile is legal.
pub fn teleport(tx: &mut Tx, unit: UnitId, tile: TileRef) {
    let mut writer = UnitWriter::new(tx, unit);
    place(&mut writer, tile);
    drop_standing(&mut writer);
}

/// Ends a unit's standing order and the work done on it.
fn drop_standing(writer: &mut UnitWriter<'_, '_>) {
    writer.remove_component(STANDING_ORDER);
    writer.remove_component(WORK);
}

/// The flags of the tile at `tile`, or none off the map.
fn flags_at(s: &GameState, tile: TileRef) -> u16 {
    s.map
        .index(tile)
        .ok()
        .and_then(|index| s.map.get(LayerKey::Flags, index))
        .unwrap_or(0) as u16
}

/// A unit order (UNT-07). `Done` and `Wait` last until the next turn start; the others stand until
/// a move, or until their work or path ends.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "Order.d.ts")
)]
#[serde(tag = "t")]
pub enum Order {
    /// The unit is finished for this turn.
    Done,
    /// The unit waits for this turn.
    Wait,
    /// The unit stays put until something moves it or an enemy comes near (AT-UNT-07).
    Sentry,
    /// The unit walks `path` one step a turn. The path starts on the unit's tile and
    /// lists every tile after it.
    GoTo { path: Vec<TileRef> },
    /// The unit stays put and guards until it gets another order; unlike a sentry it does not wake
    /// when a foreign stack comes near (UNT-07, design).
    Patrol,
    /// The unit builds a road on its tile over `road_turns` turns (TRN-02, design). Needs the
    /// Construction grant (`Ruleset::builders`).
    BuildRoad,
    /// The unit removes the corruption from its tile over `purify_turns` turns (TRN-02,
    /// design). Needs the Purify grant (`Ruleset::purifiers`).
    Purify,
    /// Takes back every order the unit has, and the work done on it. Never stored: a unit with no
    /// order has no order component.
    Clear,
    /// The unit scouts by itself: one step a turn towards unexplored land (UNT-07, design,
    /// design). Last, so that the commands of older logs keep their bytes.
    Explore,
    /// The unit automatically builds roads between the owner's towns on its plane, moving to the
    /// next unconnected town once each link is finished (LP-17).
    AutoRoad,
}

/// The shortest path from `unit` to `to` on its plane, and its cost in half points (T-043,
/// design, T-957). Uses the unit's movement profile (`flying`, `swimming`, `sailing`,
/// `pathfinding`, `forester`, `mountaineer`, or `walking`). Explored tiles use real costs (with
/// roads); unexplored tiles use a uniform placeholder cost (2, or 1 for `pathfinding`) so hidden
/// terrain is never leaked while letting the player route into fog.
pub fn path_preview(
    s: &GameState,
    seat: SeatId,
    unit: UnitId,
    to: TileRef,
) -> Option<(Vec<TileRef>, u32)> {
    let u = s.units.get(&unit)?;
    let owner = wizard_of(s, seat)?;
    if u.owner != Some(owner) {
        return None;
    }
    let from = tile_of(u);
    let seat = u8::try_from(seat.0).ok()?;
    let profile = transport::stack_profile(s, &[unit.0]).unwrap_or(WALKING);
    let can_board = usize::from(!transport::is_ship(s, unit));
    let links = links_of(s, Some(owner), &[unit.0]);
    path_preview_with_profile(s, seat, profile, can_board, links, from, to)
}

/// Computes the seat's path preview for a stack of units using the stack's combined movement
/// profile (so `[land_unit, transport]` previews with `sailing` just like `[transport, land_unit]`).
pub fn stack_path_preview(
    s: &GameState,
    seat: SeatId,
    units: &[u32],
    to: TileRef,
) -> Option<(Vec<TileRef>, u32)> {
    let ids = transport::with_passengers(s, units);
    let first = s.units.get(&UnitId(*ids.first()?))?;
    let owner = wizard_of(s, seat)?;
    for &id in &ids {
        let u = s.units.get(&UnitId(id))?;
        if u.owner != Some(owner) {
            return None;
        }
    }
    let from = tile_of(first);
    if check_start(s, &ids, from).is_err() {
        return None;
    }
    let seat = u8::try_from(seat.0).ok()?;
    let profile = transport::stack_profile(s, &ids).ok()?;
    let can_board = if ids.iter().any(|&id| transport::is_ship(s, UnitId(id))) {
        0
    } else {
        ids.len()
    };
    let links = links_of(s, Some(owner), &ids);
    path_preview_with_profile(s, seat, profile, can_board, links, from, to)
}

fn path_preview_with_profile(
    s: &GameState,
    seat: u8,
    profile: &str,
    board_count: usize,
    links: Links,
    from: TileRef,
    to: TileRef,
) -> Option<(Vec<TileRef>, u32)> {
    let owner = links.wizard?;
    let mut layer = layer_for(s, &s.ruleset().move_costs, profile);
    if layer.portal_cost() == IMPASSABLE {
        layer.set_portal(2);
    }
    let unexplored_cost = if profile == transport::PATHFINDING {
        1
    } else {
        2
    };
    for index in 0..layer.tiles() as u32 {
        if s.map.fog(FogLayer::Explored, seat, index) != Some(1) {
            layer.set_cost(index, unexplored_cost);
        }
    }
    // Close tiles held by visible foreign stacks or visible enemy cities before searching so the
    // pathfinder routes around them instead of stopping short on the shortest route (#10).
    for (_, other) in s.units.iter() {
        let tile = tile_of(other);
        if (tile.plane != from.plane && tile.plane != to.plane) || tile == from || tile == to {
            continue;
        }
        if other.owner.is_some_and(|w| w == owner) {
            continue;
        }
        if let Ok(index) = s.map.index(tile) {
            if s.map.fog(FogLayer::Visible, seat, index) == Some(1) {
                layer.set_cost(index, mysteries_map::path::IMPASSABLE);
            }
        }
    }
    let planar_sealed = crate::enchant::world_sum(s, "global:planarSeal") != 0;
    if !planar_sealed && from.x == to.x && from.y == to.y && from.plane != to.plane {
        if let Ok(to_index) = s.map.index(to) {
            let blocked_by_flying_city = profile != transport::FLYING
                && conquest::enemy_city_at(s, owner, to).is_some_and(|city| {
                    crate::enchant::sum_on(s, TargetRef::City(city), "city:flying") > 0
                });
            let can_cross = links.planar
                || own_city_with(s, owner, from, "city:astralGate")
                || own_city_with(s, owner, to, "city:astralGate");
            if !blocked_by_flying_city
                && can_cross
                && layer.cost_at(to_index) != mysteries_map::path::IMPASSABLE
            {
                return Some((alloc::vec![from, to], 0));
            }
        }
    }
    let mut portals = Vec::new();
    for (_, site) in s.sites.iter() {
        let tile = TileRef {
            plane: site.plane,
            x: site.x,
            y: site.y,
        };
        if crate::portal::is_cleared(site) {
            if !planar_sealed {
                if let Some(dest) = site.portal_to {
                    portals.push(PortalLink {
                        from: tile,
                        to: dest,
                    });
                }
            }
            continue;
        }
        if (tile.plane != from.plane && tile.plane != to.plane) || tile == from || tile == to {
            continue;
        }
        if let Ok(index) = s.map.index(tile) {
            if s.map.fog(FogLayer::Explored, seat, index) == Some(1)
                && (site.portal_to.is_some()
                    || s.map.fog(FogLayer::Visible, seat, index) != Some(1)
                    || !battle::guardians_at(s, tile).is_empty())
            {
                layer.set_cost(index, mysteries_map::path::IMPASSABLE);
            }
        }
    }
    let mut earth_gate_cities = Vec::new();
    for (cid, _) in s.cities.iter() {
        if let Some(tile) = crate::cities::city_tile(s, cid.0) {
            if (tile.plane == from.plane || tile.plane == to.plane) && tile != from {
                if profile == transport::SAILING && crate::cities::owner_of(s, cid.0) == Some(owner)
                {
                    if let Ok(index) = s.map.index(tile) {
                        if layer.cost_at(index) == mysteries_map::path::IMPASSABLE {
                            layer.set_cost(index, 2);
                        }
                    }
                } else if let Some(city) = conquest::enemy_city_at(s, owner, tile) {
                    let flying_fortress = profile != transport::FLYING
                        && crate::enchant::sum_on(s, TargetRef::City(city), "city:flying") > 0;
                    if tile != to || flying_fortress {
                        if let Ok(index) = s.map.index(tile) {
                            if s.map.fog(FogLayer::Visible, seat, index) == Some(1) {
                                layer.set_cost(index, mysteries_map::path::IMPASSABLE);
                            }
                        }
                    }
                }
            }
            if (tile.plane == from.plane || tile.plane == to.plane)
                && crate::cities::owner_of(s, cid.0) == Some(owner)
                && crate::enchant::sum_on(s, TargetRef::City(*cid), "city:earthGate") > 0
            {
                earth_gate_cities.push(tile);
            }
            if !planar_sealed
                && from.plane != to.plane
                && s.map.planes.len() > 1
                && (tile.plane == from.plane || tile.plane == to.plane)
                && crate::cities::owner_of(s, cid.0) == Some(owner)
                && crate::enchant::sum_on(s, TargetRef::City(*cid), "city:astralGate") > 0
            {
                let other_plane = if tile.plane == from.plane {
                    to.plane
                } else {
                    from.plane
                };
                let other = TileRef {
                    plane: other_plane,
                    x: tile.x,
                    y: tile.y,
                };
                if let Ok(other_idx) = s.map.index(other) {
                    if layer.cost_at(other_idx) != mysteries_map::path::IMPASSABLE {
                        portals.push(PortalLink {
                            from: tile,
                            to: other,
                        });
                    }
                }
            }
        }
    }
    if !planar_sealed && links.planar && from.plane != to.plane {
        if let (Some(fp), Some(tp)) = (
            s.map.planes.get(usize::from(from.plane)),
            s.map.planes.get(usize::from(to.plane)),
        ) {
            let w = fp.width.min(tp.width);
            let h = fp.height.min(tp.height);
            for y in 0..h {
                for x in 0..w {
                    let ft = TileRef {
                        plane: from.plane,
                        x,
                        y,
                    };
                    let tt = TileRef {
                        plane: to.plane,
                        x,
                        y,
                    };
                    if let (Ok(fi), Ok(ti)) = (s.map.index(ft), s.map.index(tt)) {
                        if layer.cost_at(fi) != mysteries_map::path::IMPASSABLE
                            && layer.cost_at(ti) != mysteries_map::path::IMPASSABLE
                        {
                            portals.push(PortalLink { from: ft, to: tt });
                        }
                    }
                }
            }
        }
    }
    for (i, &a) in earth_gate_cities.iter().enumerate() {
        for &b in &earth_gate_cities[i + 1..] {
            if a.plane == b.plane && a != b {
                portals.push(PortalLink { from: a, to: b });
                portals.push(PortalLink { from: b, to: a });
            }
        }
    }
    // allow a walking unit to preview a path onto an own ship with room on `to` so
    // clicking an adjacent (or reachable) boat tile offers the boarding move.
    if board_count > 0 {
        if let Ok(to_index) = s.map.index(to) {
            if layer.cost_at(to_index) == IMPASSABLE {
                if let Ok(Some(ship)) = transport::boarding_ship(s, owner, to) {
                    if transport::check_room(s, ship, board_count).is_ok() {
                        layer.set_cost(to_index, 2);
                    }
                }
            }
        }
    }
    let path = find_path_with_portals(&s.map, &layer, &portals, from, to)?;
    // the preview never routes through a stack the seat can see that its wizard does
    // not own — an enemy or a neutral creature stops the preview on the square before it, as
    // the move itself would. The target tile is exempt: entering it is an attack or an
    // encounter. Hidden stacks are never revealed.
    let stop = (1..path.len())
        .find(|&i| path[i] != to && holds_visible_foreign_stack(s, seat, owner, path[i]));
    let path = match stop {
        // Every route is blocked by a visible stack: there is no legal path (the stack's own
        // tile stays reachable as an attack or an encounter).
        Some(1) => return None,
        Some(i) => path[..i].to_vec(),
        None => path,
    };
    let cost = path_cost_with_portals(&s.map, &layer, &portals, &path)?;
    Some((path, cost))
}

/// Whether the seat can see a stack on `tile` that its wizard does not own: an enemy stack or a
/// neutral creature with no owner (). A tile the seat does not see reveals nothing.
fn holds_visible_foreign_stack(s: &GameState, seat: u8, wizard: WizardId, tile: TileRef) -> bool {
    let Ok(index) = s.map.index(tile) else {
        return false;
    };
    if s.map.fog(FogLayer::Visible, seat, index) != Some(1) {
        return false;
    }
    battle::units_at(s, tile).iter().any(|id| {
        s.units
            .get(id)
            .and_then(|u| u.owner)
            .is_none_or(|w| w != wizard)
    })
}

fn seat_for_wizard(s: &GameState, wizard: WizardId) -> Option<u8> {
    s.wizards
        .iter()
        .find(|(&id, _)| id == wizard)
        .and_then(|(_, row)| u8::try_from(row.seat.0).ok())
}

fn is_explored(s: &GameState, seat: u8, tile: TileRef) -> bool {
    s.map
        .index(tile)
        .ok()
        .is_some_and(|i| s.map.fog(FogLayer::Explored, seat, i) == Some(1))
}

/// Whether the seat sees `tile` now. Who stands on a tile is known only then: explored ground out of sight
/// tells nothing about the stacks on it.
fn is_visible(s: &GameState, seat: u8, tile: TileRef) -> bool {
    s.map
        .index(tile)
        .ok()
        .is_some_and(|i| s.map.fog(FogLayer::Visible, seat, i) == Some(1))
}

/// Half points a unit pays to enter `tile` for `profile`; `None` if the tile is closed to it.
pub fn move_cost(s: &GameState, profile: &str, tile: TileRef) -> Option<u8> {
    let cost = entry_cost(s, profile, tile).ok()?;
    (cost != IMPASSABLE).then_some(cost)
}

/// The cost of entering `tile` for `profile`, read from the table through the tile's terrain.
fn entry_cost(s: &GameState, profile: &str, tile: TileRef) -> Result<u8, Reject> {
    let index = s.map.index(tile).map_err(|_| Reject::OutOfBounds)?;
    let terrain = s
        .map
        .get(mysteries_map::LayerKey::Terrain, index)
        .ok_or(Reject::OutOfBounds)?;
    Ok(with_roads(
        s,
        index,
        s.ruleset().move_costs.cost(profile, terrain as u8),
    ))
}

/// Whether `to` is one grid step from `from`, wrap included, without allocating.
fn is_neighbour(s: &GameState, from: TileRef, to: TileRef) -> bool {
    (-1..=1).any(|dy| (-1..=1).any(|dx| (dx, dy) != (0, 0) && s.map.step(from, dx, dy) == Some(to)))
}

/// The checked form of one path: the half points each step costs, and where the stack stops.
struct Plan {
    units: Vec<u32>,
    /// The tile the stack ends on.
    end: TileRef,
    /// Points each unit keeps after the move.
    remaining: u16,
    /// Half points the walk spends on each unit (before the final fight step): deducted from every
    /// unit's own `moves_left`, so a faster unit keeps its extra points ().
    spent: u32,
    /// Steps the stack actually walked, so the tiles it passed can wake sentries ().
    reached: u32,
    /// Set when the last step enters an enemy stack: the stack stops short and attacks.
    attack: Option<Attack>,
    /// Set when the last step enters a site held by guardians: the stack stops short and the seat
    /// is asked whether to fight them (T-063a, design). The site is the target tile.
    encounter: Option<TileRef>,
    /// Set when the stack boards this ship on the target tile (T-075, design).
    board: Option<UnitId>,
    /// Set when the last step enters an enemy city with no units in it: the city is taken without
    /// a battle (CMB-31, T-072).
    capture: Option<CityId>,
}

/// An attack: the enemy stack on `site`, the wizard who owns it (`None` for wandering
/// monsters, neutral raiders, or neutral city garrisons), and the battle's kind (a city when a
/// city stands on the site).
struct Attack {
    site: TileRef,
    wizard: Option<WizardId>,
    defenders: Vec<UnitId>,
    kind: BattleKind,
}

/// Whether `target` has an uncleared encounter site (`s.sites` entry with `!is_cleared`).
fn has_uncleared_site(s: &GameState, target: TileRef) -> bool {
    s.sites.iter().any(|(_, site)| {
        (site.plane, site.x, site.y) == (target.plane, target.x, target.y)
            && !crate::portal::is_cleared(site)
    })
}

/// Walks `costs` with `points`: the total half points spent and how many steps were paid.
///
/// A step is paid in full while the points cover it. A step that costs more than the points left
/// is still taken while any point is left, and uses up the rest (T-946, design; standard
/// `core rule`, core rules, stops the path at the step where the summed cost reaches or passes
/// the stack's `moves2`). So a 1-MP unit can always enter a forest or a mountain, one square a
/// turn, and a stack with no points left moves nowhere — not even over 0-cost steps ().
/// Whether an encounter site on `tile` still waits to be entered for the first time.
fn uncleared_site_at(s: &GameState, tile: TileRef) -> bool {
    s.sites.iter().any(|(_, site)| {
        (site.plane, site.x, site.y) == (tile.plane, tile.x, tile.y)
            && !crate::portal::is_cleared(site)
    })
}

fn walk(costs: &[u32], points: u16) -> (u32, u32) {
    if points == 0 {
        return (0, 0);
    }
    let points = u32::from(points);
    let mut spent = 0u32;
    let mut reached = 0u32;
    for &cost in costs {
        if spent + cost > points {
            if spent < points {
                spent = points;
                reached += 1;
            }
            break;
        }
        spent += cost;
        reached += 1;
    }
    (spent, reached)
}

/// What lets a stack step to a tile that is not a grid neighbour (T-812c, T-820): who moves it,
/// and whether any unit in it has Planar Travel. A plane step needs no seal on the world.
#[derive(Clone, Copy)]
struct Links {
    wizard: Option<WizardId>,
    planar: bool,
}

/// The links of a stack of `ids` moved by `wizard`.
fn links_of(s: &GameState, wizard: Option<WizardId>, ids: &[u32]) -> Links {
    // Planar Travel comes from the enchantment or from an innate ability ().
    let planar = ids.iter().any(|id| {
        crate::enchant::sum_on(s, TargetRef::Unit(UnitId(*id)), "unit:planarTravel") > 0
            || transport::has_ability(s, &[*id], s.ruleset().planar_travel_ability.as_str())
    });
    Links { wizard, planar }
}

/// Whether `wizard` owns a city on `tile`.
fn own_city_at(s: &GameState, wizard: WizardId, tile: TileRef) -> bool {
    conquest::city_at(s, tile).is_some_and(|c| crate::cities::owner_of(s, c.0) == Some(wizard))
}

/// The tile in a city of `wizard` with an enchantment rule `key`, if one stands on `tile`.
fn own_city_with(s: &GameState, wizard: WizardId, tile: TileRef, key: &str) -> bool {
    conquest::city_at(s, tile).is_some_and(|c| {
        crate::cities::owner_of(s, c.0) == Some(wizard)
            && crate::enchant::sum_on(s, TargetRef::City(c), key) > 0
    })
}

/// Whether a non-grid jump link exists between `from` and `to` (Planar Travel, Astral Gate, or
/// Earth Gate), before checking whether `to` is passable for the stack's movement profile.
fn has_gate_link(s: &GameState, links: Links, from: TileRef, to: TileRef) -> bool {
    let Some(wizard) = links.wizard else {
        return false;
    };
    let same_square = from.x == to.x && from.y == to.y && from.plane != to.plane;
    if same_square
        && crate::enchant::world_sum(s, "global:planarSeal") == 0
        && (links.planar
            || own_city_with(s, wizard, from, "city:astralGate")
            || own_city_with(s, wizard, to, "city:astralGate"))
    {
        return true;
    }
    from.plane == to.plane
        && from != to
        && own_city_with(s, wizard, from, "city:earthGate")
        && own_city_with(s, wizard, to, "city:earthGate")
}

/// The cost of a jump that is not a grid step, when the stack may make it (T-812c, T-820): a plane
/// step on the same square through Planar Travel or an Astral Gate (Planar Seal stops both), or a
/// step between two own cities that both hold an Earth Gate on one plane. A plane step costs
/// nothing but needs a far tile the profile can enter (design, standard); an Earth Gate step costs
/// the profile's portal cost (one full point when it has none).
fn gate_cost(s: &GameState, profile: &str, links: Links, from: TileRef, to: TileRef) -> Option<u8> {
    if !has_gate_link(s, links, from, to) {
        return None;
    }
    let same_square = from.x == to.x && from.y == to.y && from.plane != to.plane;
    if same_square {
        // standard: the stack changes plane without spending movement, onto a
        // square its movement can enter.
        return entry_cost(s, profile, to)
            .ok()
            .filter(|c| *c != IMPASSABLE)
            .map(|_| 0);
    }
    let portal = s.ruleset().move_costs.portal_cost(profile);
    Some(if portal == IMPASSABLE { 2 } else { portal })
}

/// Each step's cost, or the reason the step is not allowed. `index` is the step's destination
/// position in the path.
fn step_cost(
    s: &GameState,
    profile: &str,
    links: Links,
    from: TileRef,
    to: TileRef,
    index: u32,
) -> Result<u32, Reject> {
    let adjacent = is_neighbour(s, from, to);
    // A cleared Planar Tower links (T-812c), unless the Planar Seal is over the world.
    let linked = crate::enchant::world_sum(s, "global:planarSeal") == 0
        && s.sites.iter().any(|(_, site)| {
            site.portal_to == Some(to)
                && site.plane == from.plane
                && site.x == from.x
                && site.y == from.y
                && portal::is_cleared(site)
        });
    let gate_linked = has_gate_link(s, links, from, to);
    let gate = gate_cost(s, profile, links, from, to);
    if !adjacent && !linked && !gate_linked {
        return Err(Reject::PathBroken(index));
    }
    if profile != transport::FLYING
        && links.wizard.is_some_and(|w| {
            conquest::enemy_city_at(s, w, to).is_some_and(|city| {
                crate::enchant::sum_on(s, TargetRef::City(city), "city:flying") > 0
            })
        })
    {
        return Err(Reject::PathBlocked(index));
    }
    let grid = adjacent
        .then(|| {
            entry_cost(s, profile, to)
                .ok()
                .filter(|&c| c != IMPASSABLE)
                .or_else(|| {
                    (profile == transport::SAILING
                        && links.wizard.is_some_and(|w| own_city_at(s, w, to)))
                    .then_some(2)
                })
        })
        .flatten();
    // The jump costs the portal cost (one full point when the table has none, as the Earth Gate),
    // and only onto a square the profile can enter ().
    let jump = linked
        .then(|| {
            let portal = s.ruleset().move_costs.portal_cost(profile);
            let cost = if portal == IMPASSABLE { 2 } else { portal };
            entry_cost(s, profile, to)
                .ok()
                .filter(|c| *c != IMPASSABLE)
                .map(|_| cost)
        })
        .flatten();
    [grid, jump, gate]
        .into_iter()
        .flatten()
        .filter(|&c| c != IMPASSABLE)
        .map(u32::from)
        .min()
        .ok_or(Reject::PathBlocked(index))
}

/// First-arrival stop (T-050, design): the index in `path` of the first tile after the start
/// that holds an enemy stack, an enemy city or an engaged unit, which the stack must not enter.
/// `None` when the path is clear, or the seat has no wizard. The caller truncates the path to
/// `path[..index]`.
pub fn first_arrival_stop(s: &GameState, seat: SeatId, path: &[TileRef]) -> Option<usize> {
    let wizard = wizard_of(s, seat)?;
    (1..path.len()).find(|&i| {
        let tile = path[i];
        !battle::enemies_at(s, wizard, tile).is_empty()
            || conquest::enemy_city_at(s, wizard, tile).is_some()
            || battle::units_at(s, tile)
                .iter()
                .any(|id| battle::engaged(s, *id))
    })
}

/// Attack-arrival stop (T-051, design): the stop for a seat whose scheduler starts battles on
/// arrival (`pause-involved`). A move into an enemy stack is an attack, so the last tile is never
/// a stop. A path through an engaged stack is not clipped at all: the core refuses it (`Engaged`),
/// as the command touches a battle. Otherwise an enemy on a tile before the last one stops the
/// stack short, as `first_arrival_stop` does. `None` when there is no stop or no wizard.
pub fn attack_arrival_stop(s: &GameState, seat: SeatId, path: &[TileRef]) -> Option<usize> {
    let wizard = wizard_of(s, seat)?;
    let last = path.len().checked_sub(1)?;
    let engaged_on = |tile: TileRef| {
        battle::units_at(s, tile)
            .iter()
            .any(|id| battle::engaged(s, *id))
    };
    if path.iter().skip(1).any(|tile| engaged_on(*tile)) {
        return None;
    }
    (1..last).find(|&i| {
        let tile = path[i];
        !battle::enemies_at(s, wizard, tile).is_empty()
            || conquest::enemy_city_at(s, wizard, tile).is_some()
    })
}

/// Each unit exists, is owned by `wizard`, is named once and is not in a battle. Returns the
/// fewest points any of them has left.
pub(crate) fn check_units(s: &GameState, wizard: WizardId, ids: &[u32]) -> Result<u16, Reject> {
    if ids.is_empty() {
        return Err(Reject::EmptyStack);
    }
    let mut points = u16::MAX;
    for (k, &id) in ids.iter().enumerate() {
        if ids[..k].contains(&id) {
            return Err(Reject::DuplicateUnit(id));
        }
        let unit = s.units.get(&UnitId(id)).ok_or(Reject::UnknownUnit(id))?;
        if unit.owner != Some(wizard) {
            return Err(Reject::NotYourUnit(id));
        }
        if battle::engaged(s, UnitId(id)) {
            return Err(Reject::Engaged(id));
        }
        // A carried passenger moves with its ship using the ship's movement points.
        let carried_by_stack =
            transport::transported_by(unit).is_some_and(|ship| ids.contains(&ship.0));
        if !carried_by_stack {
            points = points.min(unit.moves_left);
        }
    }
    Ok(points)
}

/// A tile a moving stack passes through (not its last tile) must hold no engaged unit, no enemy
/// and no neutral stack (design, ). `index` is the tile's position in the path.
fn check_pass(s: &GameState, wizard: WizardId, tile: TileRef, index: u32) -> Result<(), Reject> {
    if let Some(&id) = battle::units_at(s, tile)
        .iter()
        .find(|id| battle::engaged(s, **id))
    {
        return Err(Reject::Engaged(id.0));
    }
    // A stack with no owner is a neutral creature (a guardian): it is no one's friend, so a
    // passing stack may never enter it without meeting it ().
    if !battle::enemies_at(s, wizard, tile).is_empty()
        || conquest::enemy_city_at(s, wizard, tile).is_some()
        || !battle::guardians_at(s, tile).is_empty()
    {
        return Err(Reject::EnemyOnPath(index));
    }
    Ok(())
}

/// Every unit of the stack stands on the path's first tile.
fn check_start(s: &GameState, ids: &[u32], start: TileRef) -> Result<(), Reject> {
    for &id in ids {
        let unit = s.units.get(&UnitId(id)).ok_or(Reject::UnknownUnit(id))?;
        if tile_of(unit) != start {
            return Err(Reject::NotOnPathStart(id));
        }
    }
    Ok(())
}

/// Friendly non-cargo units of `wizard` already standing on `tile`, excluding `exclude`.
fn friendly_on_square(s: &GameState, wizard: WizardId, tile: TileRef, exclude: &[u32]) -> usize {
    s.units
        .iter()
        .filter(|(id, u)| {
            !exclude.contains(&id.0)
                && u.owner == Some(wizard)
                && tile_of(u) == tile
                && transport::transported_by(u).is_none()
        })
        .count()
}

/// Units in `ids` that will stand on the square on arrival (every unit not carried by a ship
/// also in `ids`; disembarking passengers lose `TRANSPORT` in `apply` and count on the square).
fn arriving_on_square(s: &GameState, ids: &[u32]) -> usize {
    ids.iter()
        .filter(|&&id| {
            s.units
                .get(&UnitId(id))
                .and_then(transport::transported_by)
                .is_none_or(|ship| !ids.contains(&ship.0))
        })
        .count()
}

/// Refuses with `StackTooLarge` if `wizard` would hold more than `max_stack` non-cargo units on
/// `end` after `ids` stop there. Moving onto the same tile (`end == start`) is a no-op here.
fn check_destination_stack(
    s: &GameState,
    wizard: WizardId,
    start: TileRef,
    end: TileRef,
    ids: &[u32],
    max_stack: u8,
) -> Result<(), Reject> {
    if end == start {
        return Ok(());
    }
    let existing = friendly_on_square(s, wizard, end, ids);
    let arriving = arriving_on_square(s, ids);
    if existing + arriving > usize::from(max_stack) {
        return Err(Reject::StackTooLarge(max_stack));
    }
    Ok(())
}

/// Checks the stack and the path, then how far the points carry the stack along it.
fn plan(s: &GameState, seat: SeatId, named: &[u32], path: &[TileRef]) -> Result<Plan, Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    if named.is_empty() {
        return Err(Reject::EmptyStack);
    }
    // The units aboard a ship in the stack move with it (UNT-09). Cargo does not count against
    // the stack limit: only the units standing on their own do.
    let ids = &transport::with_passengers(s, named);
    let max_stack = s.ruleset().max_stack;
    let standing_units = ids
        .iter()
        .filter(|&&id| {
            s.units
                .get(&UnitId(id))
                .is_some_and(|u| transport::transported_by(u).is_none())
        })
        .count();
    if standing_units > usize::from(max_stack) {
        return Err(Reject::StackTooLarge(max_stack));
    }
    if path.len() < 2 {
        return Err(Reject::PathTooShort);
    }
    let points = check_units(s, wizard, ids)?;
    check_start(s, ids, path[0])?;
    let profile = transport::stack_profile(s, ids)?;
    let last = path.len() - 1;
    let target = path[last];
    // Only a walking-family stack boards a ship; a flying or swimming stack moves over the tile
    // without boarding, and never meets `TransportFull` or `MixedStack` (T-969).
    let walks = matches!(
        profile,
        WALKING
            | transport::FORESTER
            | transport::MOUNTAINEER
            | transport::FORESTER_MOUNTAINEER
            | transport::PATHFINDING
    );
    let mut boarding = if walks {
        transport::boarding_ship(s, wizard, target)?
    } else {
        None
    };
    if let Some(ship) = boarding {
        transport::check_room(s, ship, ids.len())?;
    }
    let seat_u8 = u8::try_from(seat.0).ok();
    let links = links_of(s, Some(wizard), ids);
    for tile in path {
        s.map.index(*tile).map_err(|_| Reject::OutOfBounds)?;
    }
    let mut costs = Vec::with_capacity(path.len().saturating_sub(1));
    let mut effective_len = path.len();
    for (i, step) in path.windows(2).enumerate() {
        let index = i as u32 + 1;
        if boarding.is_some() && i + 2 == path.len() {
            if !is_neighbour(s, step[0], step[1]) {
                return Err(Reject::PathBroken(index));
            }
            costs.push(0);
            continue;
        }
        match step_cost(s, profile, links, step[0], step[1], index) {
            Ok(c) => costs.push(c),
            Err(Reject::PathBlocked(_))
                if boarding.is_none()
                    && i > 0
                    && seat_u8.is_some_and(|su| !is_explored(s, su, step[1])) =>
            {
                effective_len = i + 1;
                break;
            }
            Err(e) => return Err(e),
        }
    }
    let mut eff_last = effective_len - 1;
    for (index, tile) in path.iter().enumerate().take(eff_last).skip(1) {
        if let Err(e) = check_pass(s, wizard, *tile, index as u32) {
            // A stack out of sight is no reason to refuse the move: the walkers stop before it.
            if index >= 2 && seat_u8.is_some_and(|su| !is_visible(s, su, *tile)) {
                effective_len = index;
                costs.truncate(index - 1);
                eff_last = effective_len - 1;
                break;
            }
            return Err(e);
        }
    }
    // A fog truncation clears the boarding: the stack stops short and never teleports onto a
    // ship past an unexplored tile (T-969).
    if effective_len < path.len() {
        boarding = None;
    }
    let eff_path = &path[..effective_len];
    let last = eff_last;
    let target = eff_path[last];
    if let Some(&id) = battle::units_at(s, target)
        .iter()
        .find(|id| battle::engaged(s, **id))
    {
        return Err(Reject::Engaged(id.0));
    }
    if let Some(ship) = boarding {
        let (spent, reached) = walk(&costs, points);
        if (reached as usize) < costs.len() {
            return Err(Reject::NoMovePoints);
        }
        return Ok(Plan {
            units: ids.to_vec(),
            end: target,
            remaining: points - spent as u16,
            spent,
            reached: costs.len() as u32,
            attack: None,
            encounter: None,
            board: Some(ship),
            capture: None,
        });
    }
    // A fog truncation stops the stack short: the target tile lies past an unexplored step, so the
    // seat may not learn what stands on it (). The move behaves exactly as if the target
    // were empty and unreachable.
    let fog_cut = effective_len < path.len();
    let target_hidden = fog_cut && seat_u8.is_some_and(|su| !is_explored(s, su, target));
    let defenders = if target_hidden {
        Vec::new()
    } else {
        battle::enemies_at(s, wizard, target)
    };
    let guardians = if target_hidden {
        Vec::new()
    } else {
        battle::guardians_at(s, target)
    };
    if defenders.is_empty() && guardians.is_empty() {
        // A stack stops on an encounter site nobody has cleared: it does not walk past it.
        let steps = eff_path[1..]
            .iter()
            .position(|tile| uncleared_site_at(s, *tile))
            .map_or(costs.len(), |i| i + 1);
        let (spent, reached) = walk(&costs[..steps], points);
        if reached == 0 {
            return Err(Reject::NoMovePoints);
        }
        let end = eff_path[reached as usize];
        check_destination_stack(s, wizard, eff_path[0], end, ids, max_stack)?;
        // An enemy city with no units: the stack that reaches it takes it (CMB-31). A hidden target
        // is never captured: the stack cannot learn of it past the fog.
        let capture = (!target_hidden)
            .then(|| conquest::enemy_city_at(s, wizard, target))
            .flatten()
            .filter(|_| reached as usize == costs.len());
        if capture.is_some() && battle::wizard_engaged(s, wizard) {
            return Err(Reject::Engaged(ids[0]));
        }
        return Ok(Plan {
            units: ids.to_vec(),
            end,
            remaining: points - spent as u16,
            spent,
            reached,
            attack: None,
            encounter: None,
            board: None,
            capture,
        });
    }
    // An attack or an encounter: the stack walks to the square before the target, then the last
    // step is the fight. Guardians stand with no owner, so only they may share the square.
    let others = battle::others_at(s, wizard, target);
    if !defenders.is_empty() && !others.is_empty() {
        return Err(Reject::MixedStack);
    }
    if defenders.is_empty() && others.len() != guardians.len() {
        return Err(Reject::MixedStack);
    }
    let walking = &costs[..last - 1];
    let (spent, reached) = walk(walking, points);
    if (reached as usize) < walking.len() {
        return Err(Reject::NoMovePoints);
    }
    // The final step into the fight costs its own points and needs at least one left over
    // (): a stack with no points cannot attack or encounter for free.
    if points == 0 {
        return Err(Reject::NoMovePoints);
    }
    let fight = costs.get(last - 1).copied().unwrap_or(0);
    let after_walk = points - spent as u16;
    let remaining = after_walk.saturating_sub(u16::try_from(fight).unwrap_or(u16::MAX));
    let spent_total = spent + fight;
    let stop = eff_path[last - 1];
    check_destination_stack(s, wizard, eff_path[0], stop, ids, max_stack)?;
    if battle::wizard_engaged(s, wizard) {
        return Err(Reject::Engaged(ids[0]));
    }
    if defenders.is_empty() {
        if has_uncleared_site(s, target) {
            return Ok(Plan {
                units: ids.to_vec(),
                end: stop,
                remaining,
                spent: spent_total,
                reached: reached + 1,
                attack: None,
                encounter: Some(target),
                board: None,
                capture: None,
            });
        }
        return Ok(Plan {
            units: ids.to_vec(),
            end: stop,
            remaining,
            spent: spent_total,
            reached: reached + 1,
            attack: Some(Attack {
                site: target,
                wizard: None,
                defenders: guardians,
                kind: if conquest::city_at(s, target).is_some() {
                    BattleKind::City
                } else {
                    BattleKind::Field
                },
            }),
            encounter: None,
            board: None,
            capture: None,
        });
    }
    let owner = s
        .units
        .get(&defenders[0])
        .and_then(|u| u.owner)
        .ok_or(Reject::MixedStack)?;
    if defenders
        .iter()
        .any(|id| s.units.get(id).and_then(|u| u.owner) != Some(owner))
    {
        return Err(Reject::MixedStack);
    }
    Ok(Plan {
        units: ids.to_vec(),
        end: stop,
        remaining,
        spent: spent_total,
        reached: reached + 1,
        attack: Some(Attack {
            site: target,
            wizard: Some(owner),
            defenders,
            kind: if conquest::city_at(s, target).is_some() {
                BattleKind::City
            } else {
                BattleKind::Field
            },
        }),
        encounter: None,
        board: None,
        capture: None,
    })
}

/// The sight radius of a city (WLD-04): the unit radius, or the largest radius among its buildings
/// and the enchantments on it that the ruleset lists in `city_vision`.
fn city_radius(s: &GameState, id: CityId, city: &crate::state::City, base: u8) -> u8 {
    let floor = base.max(2);
    let table = &s.ruleset().city_vision;
    if table.is_empty() {
        return floor;
    }
    let buildings = match city.c.get(&s.ruleset().city_keys.buildings) {
        Some(Value::List(list)) => list.as_slice(),
        _ => &[],
    };
    let built = buildings.iter().filter_map(|b| match b {
        Value::Text(id) => table.get(id.as_str()),
        _ => None,
    });
    let enchanted = s
        .enchantments
        .iter()
        .filter(|(_, e)| e.target == TargetRef::City(id))
        .filter_map(|(_, e)| table.get(&e.record));
    built.chain(enchanted).copied().fold(floor, u8::max)
}

fn unit_sight_radius(s: &GameState, id: UnitId, base_radius: u8) -> u8 {
    if crate::transport::is_ship(s, id) {
        base_radius.saturating_add(1).max(2)
    } else {
        base_radius
    }
}

/// Stamps the vision of `wizard`'s seat from all of its units and the cities it owns (its capital,
/// WLD-04, T-046d). A wizard with no seat on the map sees nothing to stamp, and nothing is written.
pub fn stamp_wizard(tx: &mut Tx, wizard: WizardId) -> Result<(), Reject> {
    let (seat, sources) = {
        let s = tx.state();
        let Some(row) = s.wizards.get(&wizard) else {
            return Ok(());
        };
        if row.seat.0 >= u32::from(s.map.seats) {
            return Ok(());
        }
        let radius = s.ruleset().vision_radius;
        let owned = |owner: Option<&Value>| matches!(owner, Some(Value::Int(n)) if *n == i64::from(wizard.0));
        let mut sources: Vec<VisionSource> = s
            .units
            .iter()
            .filter(|(_, u)| u.owner == Some(wizard))
            .map(|(id, u)| VisionSource {
                tile: tile_of(u),
                radius: unit_sight_radius(s, *id, radius),
            })
            .collect();
        sources.extend(
            s.cities
                .iter()
                .filter(|(_, c)| owned(c.c.get(OWNER)))
                .map(|(id, c)| VisionSource {
                    tile: crate::cities::city_tile(s, id.0).unwrap_or(TileRef {
                        plane: 0,
                        x: c.x,
                        y: c.y,
                    }),
                    radius: city_radius(s, *id, c, radius),
                }),
        );
        // Nature's Sight shows the whole map of every plane (T-812c, `global:revealMap`).
        if crate::enchant::world_sum_by(s, wizard, "global:revealMap") > 0 {
            for (plane, def) in s.map.planes.iter().enumerate() {
                sources.push(VisionSource {
                    tile: TileRef {
                        plane: plane as u8,
                        x: def.width / 2,
                        y: def.height / 2,
                    },
                    radius: u8::try_from(def.width.max(def.height)).unwrap_or(u8::MAX),
                });
            }
        }
        (row.seat.0 as u8, sources)
    };
    stamp_vision(tx, seat, &sources)?;
    crate::diplomacy::refresh_contacts(tx, wizard)
}

pub(crate) struct UnitMoveCmd;

impl CommandHandler for UnitMoveCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::UnitMove { units, path } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        plan(s, seat, units, path).map(|_| ())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::UnitMove { units, path } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let plan = plan(tx.state(), seat, units, path)?;
        let wizard = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        let end = plan.end;
        let mut events = Vec::new();
        let moved_units: Vec<UnitId> = plan.units.iter().map(|&id| UnitId(id)).collect();
        if end != path[0] {
            events.extend(crate::encounter::close_for_units(tx, &moved_units));
        }
        // A stack that ends on water keeps its `TRANSPORT`: an amphibious attack or encounter
        // from a ship leaves the passengers aboard (T-969); a stack that ends on land unloads.
        if !transport::is_water(tx.state(), end) {
            transport::unload(tx, &plan.units);
        }
        for &id in &plan.units {
            // Each unit loses the walked points from its own row (), so a faster unit in a
            // mixed stack keeps its extra points. Carried units share the ship's pool instead.
            let row = tx.state().units.get(&UnitId(id));
            let carried = row.is_some_and(|u| transport::transported_by(u).is_some());
            let own = row.map(|u| u.moves_left).unwrap_or(0);
            let mut writer = UnitWriter::new(tx, UnitId(id));
            place(&mut writer, end);
            if carried {
                writer.set_moves_left(plan.remaining);
            } else {
                writer.set_moves_left(own.saturating_sub(plan.spent as u16));
            }
            // A moved unit wakes a sentry and drops its Go To or its work.
            drop_standing(&mut writer);
            events.push((
                EventKind::Moved {
                    unit: id,
                    x: end.x,
                    y: end.y,
                },
                Visibility::Tile {
                    plane: end.plane,
                    x: end.x,
                    y: end.y,
                },
            ));
        }
        if end != path[0] {
            events.extend(crate::enchant::drown_unsupported_on_water_at(
                tx, path[0], false,
            ));
        }
        // The tiles the stack walked, plus an attack or encounter target, wake nearby sentries
        // when they hold a foreign stack (). Called after the move loop so the moved
        // stack itself counts as a foreign body beside any enemy sentry.
        {
            let cut = (plan.reached as usize + 1).min(path.len());
            for &tile in &path[..cut] {
                crate::node::break_meld_at(tx, tile, Some(wizard));
            }
            let mut visited: Vec<TileRef> = path[..cut].to_vec();
            if let Some(attack) = &plan.attack {
                visited.push(attack.site);
            }
            if let Some(site) = plan.encounter {
                visited.push(site);
            }
            wake_sentries(tx, &visited);
        }
        if let Some(attack) = plan.attack {
            if let Some(defender_wizard) = attack.wizard {
                // Attacking any wizard's city is an automatic declaration of war (DIP-17, T-096c1),
                // which breaks any treaty first; any other attack on a treaty partner breaks the
                // treaty (DIP-15, T-096a).
                if attack.kind == BattleKind::City {
                    events.extend(crate::diplomacy::declare_war(tx, wizard, defender_wizard));
                } else {
                    crate::diplomacy::attacked(tx, wizard, defender_wizard);
                }
            }
            let mut attackers: Vec<UnitId> = plan.units.iter().map(|&id| UnitId(id)).collect();
            attackers.sort();
            events.extend(battle::start(
                tx,
                attack.site,
                attack.kind,
                (attack.wizard, attack.defenders),
                (Some(wizard), attackers),
            )?);
        }
        if let Some(ship) = plan.board {
            transport::board(tx, ship, &plan.units, plan.remaining)?;
        }
        if let Some(site) = plan.encounter {
            let units: Vec<UnitId> = plan.units.iter().map(|&id| UnitId(id)).collect();
            events.extend(crate::encounter::open(tx, seat, wizard, &units, site, end)?);
        }
        if let Some(city) = plan.capture {
            events.extend(conquest::begin(tx, city, wizard)?);
        }
        stamp_wizard(tx, wizard)?;
        Ok(events)
    }
}

/// Wakes sentries (): a unit standing Sentry drops its standing order when a foreign
/// stack — one owned by another wizard, or a neutral creature — enters or starts on a tile the
/// sentry is on or beside. `visited` lists the tiles a move or spawn touched.
pub(crate) fn wake_sentries(tx: &mut Tx, visited: &[TileRef]) {
    if visited.is_empty() {
        return;
    }
    let wake: Vec<UnitId> = {
        let s = tx.state();
        let sentries: Vec<(UnitId, Option<WizardId>, TileRef)> = s
            .units
            .iter()
            .filter(|(id, _u)| {
                !battle::engaged(s, **id) && standing_order(s, **id) == Some(Order::Sentry)
            })
            .map(|(id, u)| (*id, u.owner, tile_of(u)))
            .collect();
        sentries
            .into_iter()
            .filter(|(_, owner, tile)| {
                let near = visited
                    .iter()
                    .any(|&v| v == *tile || is_neighbour(s, *tile, v));
                near && visited.iter().any(|&v| {
                    battle::units_at(s, v)
                        .iter()
                        .any(|u| s.units.get(u).and_then(|row| row.owner) != *owner)
                })
            })
            .map(|(id, _, _)| id)
            .collect()
    };
    for id in wake {
        drop_standing(&mut UnitWriter::new(tx, id));
    }
}

/// The unit's turn order (`Done` or `Wait`), if it has one this turn.
pub fn turn_order(s: &GameState, unit: UnitId) -> Option<Order> {
    order_at(s, unit, TURN_ORDER)
}

/// The unit's standing order (`Sentry` or `GoTo`), if it has one.
pub fn standing_order(s: &GameState, unit: UnitId) -> Option<Order> {
    order_at(s, unit, STANDING_ORDER)
}

fn order_at(s: &GameState, unit: UnitId, key: &str) -> Option<Order> {
    let row = s.units.get(&unit)?;
    decode(key, row.c.get(key)?)
}

/// The component key and value that store `order`. Done and Wait go to the turn slot; Sentry and
/// Go To go to the standing slot. `Clear` has none: it removes both.
fn encode(order: &Order) -> Option<(ComponentKey, Value)> {
    Some(match order {
        Order::Clear => return None,
        Order::Done => (TURN_ORDER.into(), Value::Text("done".into())),
        Order::Wait => (TURN_ORDER.into(), Value::Text("wait".into())),
        Order::Sentry => (STANDING_ORDER.into(), Value::Text("sentry".into())),
        Order::GoTo { path } => (STANDING_ORDER.into(), encode_path(path)),
        Order::Patrol => (STANDING_ORDER.into(), Value::Text("patrol".into())),
        Order::Explore => (STANDING_ORDER.into(), Value::Text("explore".into())),
        Order::BuildRoad => (STANDING_ORDER.into(), Value::Text("road".into())),
        Order::AutoRoad => (STANDING_ORDER.into(), Value::Text("auto_road".into())),
        Order::Purify => (STANDING_ORDER.into(), Value::Text("purify".into())),
    })
}

fn encode_path(path: &[TileRef]) -> Value {
    Value::List(
        path.iter()
            .map(|t| {
                Value::List(alloc::vec![
                    Value::Int(i64::from(t.plane)),
                    Value::Int(i64::from(t.x)),
                    Value::Int(i64::from(t.y)),
                ])
            })
            .collect(),
    )
}

fn decode(key: &str, value: &Value) -> Option<Order> {
    match (key, value) {
        (TURN_ORDER, Value::Text(text)) if text.as_str() == "done" => Some(Order::Done),
        (TURN_ORDER, Value::Text(text)) if text.as_str() == "wait" => Some(Order::Wait),
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "sentry" => Some(Order::Sentry),
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "patrol" => Some(Order::Patrol),
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "explore" => Some(Order::Explore),
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "road" => Some(Order::BuildRoad),
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "auto_road" => {
            Some(Order::AutoRoad)
        }
        (STANDING_ORDER, Value::Text(text)) if text.as_str() == "purify" => Some(Order::Purify),
        (STANDING_ORDER, Value::List(_)) => decode_path(value).map(|path| Order::GoTo { path }),
        _ => None,
    }
}

fn decode_path(value: &Value) -> Option<Vec<TileRef>> {
    let Value::List(steps) = value else {
        return None;
    };
    steps
        .iter()
        .map(|step| {
            let Value::List(p) = step else {
                return None;
            };
            match p.as_slice() {
                [Value::Int(plane), Value::Int(x), Value::Int(y)] => Some(TileRef {
                    plane: u8::try_from(*plane).ok()?,
                    x: u16::try_from(*x).ok()?,
                    y: u16::try_from(*y).ok()?,
                }),
                _ => None,
            }
        })
        .collect()
}

/// Checks an order for a stack: the seat's wizard owns every unit, and a Go To starts on each
/// unit's tile and is a legal path. Points are not checked: a Go To may be longer than
/// one turn's points, and turn start walks it in parts.
fn check_order(s: &GameState, seat: SeatId, ids: &[u32], order: &Order) -> Result<(), Reject> {
    let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
    check_units(s, wizard, ids)?;
    check_work(s, ids, order)?;
    if let Order::GoTo { path } = order {
        if path.len() < 2 {
            return Err(Reject::PathTooShort);
        }
        check_start(s, ids, path[0])?;
        let profile = transport::stack_profile(s, ids)?;
        let links = links_of(s, Some(wizard), ids);
        let seat_u8 = u8::try_from(seat.0).ok();
        for tile in path {
            s.map.index(*tile).map_err(|_| Reject::OutOfBounds)?;
        }
        for (i, step) in path.windows(2).enumerate() {
            let index = i as u32 + 1;
            match step_cost(s, profile, links, step[0], step[1], index) {
                Ok(_) => {}
                Err(Reject::PathBlocked(_))
                    if seat_u8.is_some_and(|su| !is_explored(s, su, step[1])) => {}
                Err(e) => return Err(e),
            }
        }
        for (index, tile) in path.iter().enumerate().skip(1) {
            if seat_u8.is_none_or(|su| is_visible(s, su, *tile)) {
                check_pass(s, wizard, *tile, index as u32)?;
            }
        }
    }
    Ok(())
}

/// A Build Road or Purify order needs the grant in the ruleset for each unit's record, and its
/// tile must need the work: no road yet, or corruption to remove.
fn check_work(s: &GameState, ids: &[u32], order: &Order) -> Result<(), Reject> {
    let ruleset = s.ruleset();
    let (grants, check_road_tile) = match order {
        Order::BuildRoad => (&ruleset.builders, true),
        Order::AutoRoad => (&ruleset.builders, false),
        Order::Purify => (&ruleset.purifiers, false),
        _ => return Ok(()),
    };
    for &id in ids {
        let unit = s.units.get(&UnitId(id)).ok_or(Reject::UnknownUnit(id))?;
        let granted = match unit.c.get(ruleset.unit_type_key.as_str()) {
            Some(Value::Text(record)) => grants.contains(record.as_str()),
            _ => false,
        };
        if !granted {
            return Err(Reject::Incapable(id));
        }
        // A unit aboard a ship, or one standing on water, cannot build or purify (T-969).
        if transport::transported_by(unit).is_some() || transport::is_water(s, tile_of(unit)) {
            return Err(Reject::Incapable(id));
        }
        let flags = flags_at(s, tile_of(unit));
        if check_road_tile && flags & (flag::ROAD | flag::ENCHANTED_ROAD) != 0 {
            return Err(Reject::AlreadyRoad(id));
        }
        if matches!(order, Order::Purify) && flags & flag::CORRUPTED == 0 {
            return Err(Reject::NotCorrupted(id));
        }
    }
    Ok(())
}

pub(crate) struct UnitOrderCmd;

impl CommandHandler for UnitOrderCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::UnitOrder { units, order } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        check_order(s, seat, units, order)
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::UnitOrder { units, order } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        check_order(tx.state(), seat, units, order)?;
        let wizard = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        let stored = encode(order);
        for &id in units {
            let mut writer = UnitWriter::new(tx, UnitId(id));
            let Some((key, value)) = &stored else {
                writer.remove_component(TURN_ORDER);
                drop_standing(&mut writer);
                continue;
            };
            writer.set_component(key.clone(), value.clone());
            // Work starts at zero; a new standing order ends the old one's work. Turn orders keep it.
            match order {
                Order::Done | Order::Wait => {}
                Order::BuildRoad | Order::Purify | Order::AutoRoad => {
                    writer.set_component(WORK.into(), Value::Int(0));
                }
                _ => {
                    writer.remove_component(WORK);
                }
            }
        }
        Ok(alloc::vec![(
            EventKind::UnitOrderSet {
                units: units.clone(),
                order: order.clone(),
            },
            Visibility::Owner(wizard),
        )])
    }
}

pub(crate) struct UnitDisbandCmd;

impl CommandHandler for UnitDisbandCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::UnitDisband { units } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let wizard = wizard_of(s, seat).ok_or(Reject::NoWizard(seat.0))?;
        check_units(s, wizard, units)?;
        for &id in units {
            if !transport::passengers(s, UnitId(id)).is_empty() {
                return Err(Reject::InvalidOption("transport-loaded".into()));
            }
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::UnitDisband { units } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let wizard = wizard_of(tx.state(), seat).ok_or(Reject::NoWizard(seat.0))?;
        check_units(tx.state(), wizard, units)?;
        let disbanded: Vec<UnitId> = units.iter().map(|&id| UnitId(id)).collect();
        let mut tiles = Vec::new();
        for &unit in &disbanded {
            if let Some(tile) = tx.state().units.get(&unit).map(tile_of) {
                if !tiles.contains(&tile) {
                    tiles.push(tile);
                }
            }
        }
        let mut events = crate::encounter::close_for_units(tx, &disbanded);
        for &id in units {
            if let Some((_, item_events)) = transport::lose_with_events(tx, UnitId(id)) {
                events.push((
                    EventKind::UnitDisbanded {
                        unit: id,
                        wizard: wizard.0,
                        shortfall: false,
                    },
                    Visibility::Owner(wizard),
                ));
                events.extend(item_events);
            }
        }
        for tile in tiles {
            events.extend(crate::enchant::drown_unsupported_on_water_at(
                tx, tile, false,
            ));
        }
        stamp_wizard(tx, wizard)?;
        Ok(events)
    }
}

/// Turn start for units (TRN-02; design). Every unit gets its points back and loses its turn
/// order. A Go To walks as far as the points carry it; a closed or broken step cancels it.
pub fn turn_start(tx: &mut Tx) -> Result<(), Reject> {
    turn_start_skipping(tx, None)
}

/// Turn start for units with the rivals of `skipper` left out (T-084c, Time Stop). When `skipper`
/// is set, a unit owned by another wizard keeps its points, its turn order and its Go To: the
/// wizard's turn was skipped, so nothing of it refills. Units with no owner and the skipper's own
/// units are processed as usual.
pub fn turn_start_skipping(tx: &mut Tx, skipper: Option<WizardId>) -> Result<(), Reject> {
    let base_points = tx.state().ruleset().move_points;
    let ids: Vec<UnitId> = tx
        .state()
        .units
        .iter()
        .filter(|(_, u)| match (skipper, u.owner) {
            (Some(caster), Some(owner)) => owner == caster,
            _ => true,
        })
        .map(|(id, _)| *id)
        .collect();
    for &id in &ids {
        let points = unit_points(tx.state(), id, base_points);
        let carried = tx
            .state()
            .units
            .get(&id)
            .is_some_and(|u| transport::transported_by(u).is_some());
        let mut writer = UnitWriter::new(tx, id);
        // A carried unit takes its ship's points below, so the pool is shared (UNT-09).
        if !carried {
            writer.set_moves_left(points);
        }
        writer.remove_component(TURN_ORDER);
    }
    let mut done: BTreeSet<UnitId> = BTreeSet::new();
    for &id in &ids {
        if done.contains(&id) {
            continue;
        }
        let Some(unit) = tx.state().units.get(&id).cloned() else {
            continue;
        };
        let here = tile_of(&unit);
        match standing_order(tx.state(), id) {
            Some(Order::GoTo { path }) => {
                if battle::engaged(tx.state(), id) {
                    continue;
                }
                let group: Vec<UnitId> = ids
                    .iter()
                    .copied()
                    .filter(|&other_id| {
                        !done.contains(&other_id)
                            && !battle::engaged(tx.state(), other_id)
                            && tx
                                .state()
                                .units
                                .get(&other_id)
                                .is_some_and(|u| u.owner == unit.owner && tile_of(u) == here)
                            && standing_order(tx.state(), other_id).as_ref()
                                == Some(&Order::GoTo { path: path.clone() })
                    })
                    .collect();
                for &uid in &group {
                    done.insert(uid);
                }
                follow_group(tx, &group, &path, base_points)?;
            }
            Some(order @ (Order::BuildRoad | Order::Purify)) => work(tx, id, order)?,
            Some(Order::AutoRoad) => auto_road(tx, id, base_points)?,
            Some(Order::Explore) => {
                if battle::engaged(tx.state(), id) {
                    continue;
                }
                let group: Vec<UnitId> = ids
                    .iter()
                    .copied()
                    .filter(|&other_id| {
                        !done.contains(&other_id)
                            && !battle::engaged(tx.state(), other_id)
                            && tx
                                .state()
                                .units
                                .get(&other_id)
                                .is_some_and(|u| u.owner == unit.owner && tile_of(u) == here)
                            && standing_order(tx.state(), other_id) == Some(Order::Explore)
                    })
                    .collect();
                for &uid in &group {
                    done.insert(uid);
                }
                explore_group(tx, &group, base_points)?;
            }
            _ => {}
        }
    }
    // Carried units share their ship's points after every ship has moved (UNT-09).
    let carried: Vec<(UnitId, UnitId)> = tx
        .state()
        .units
        .iter()
        .filter_map(|(id, u)| transport::transported_by(u).map(|ship| (*id, ship)))
        .filter(|(id, _)| ids.contains(id))
        .collect();
    for (id, ship) in carried {
        if let Some(left) = tx.state().units.get(&ship).map(|u| u.moves_left) {
            UnitWriter::new(tx, id).set_moves_left(left);
        }
    }
    Ok(())
}

/// Base overland movement allowance in half points for a unit with components `c` (T-932):
/// uses `unit_movement[record].moves` when set, else `ruleset.move_points`.
pub fn record_move_points(s: &GameState, c: &crate::state::Components) -> u16 {
    let ruleset = s.ruleset();
    if !ruleset.unit_type_key.is_empty() {
        if let Some(mysteries_std::value::Value::Text(record)) = c.get(&ruleset.unit_type_key) {
            if let Some(moves) = ruleset.unit_movement.get(record).and_then(|m| m.moves) {
                return moves;
            }
        }
    }
    ruleset.move_points
}

/// The movement points `id` gets at its next turn start, in half points: what a unit card shows as
/// its full movement.
pub fn full_move_points(s: &GameState, id: UnitId) -> u16 {
    unit_points(s, id, s.ruleset().move_points)
}

/// The movement points `id` gets at turn start in half points (T-812c, T-820, T-932): record
/// movement (`unit_movement.moves`) when present else `base`, plus `unit:movePoints` of its
/// enchantments (Endurance), and Wind Mastery on ships.
fn unit_points(s: &GameState, id: UnitId, base: u16) -> u16 {
    let Some(unit) = s.units.get(&id) else {
        return base;
    };
    let effective_base = if !s.ruleset().unit_type_key.is_empty() {
        match unit.c.get(&s.ruleset().unit_type_key) {
            Some(mysteries_std::value::Value::Text(record)) => s
                .ruleset()
                .unit_movement
                .get(record)
                .and_then(|m| m.moves)
                .unwrap_or(base),
            _ => base,
        }
    } else {
        base
    };
    let effective_base = if crate::enchant::sum_on(s, TargetRef::Unit(id), "unit:flying") > 0 {
        effective_base.max(6)
    } else {
        effective_base
    };
    let item_moves = crate::items::item_bonus_sum(s, id, "unitMoves").saturating_mul(2);
    let endurance_moves = if crate::items::unit_holds_power(s, id, "core:itemPower/endurance") {
        2
    } else {
        0
    };
    let mut points = i64::from(effective_base)
        .saturating_add(crate::enchant::sum_on(
            s,
            TargetRef::Unit(id),
            "unit:movePoints",
        ))
        .saturating_add(item_moves)
        .saturating_add(endurance_moves);
    let has_haste = crate::items::unit_holds_power(s, id, "core:itemPower/haste")
        || s.enchantments
            .iter()
            .any(|(_, e)| e.target == TargetRef::Unit(id) && e.record == "core:spell/haste");
    if has_haste {
        points = points.saturating_mul(2);
    }
    if transport::profile_of(s, unit) == transport::SAILING {
        if let Some(owner) = unit.owner {
            // standard: each Wind Mastery counts +1 for its caster's ships and -1 for
            // the others'; a positive net gives the bonus, a negative one the penalty, once.
            let mut net = 0i64;
            let mut pct = 0i64;
            for (wizard, _) in s.wizards.iter() {
                let held = crate::enchant::world_sum_by(s, *wizard, "global:windMastery");
                if held > 0 {
                    pct = pct.max(held);
                    net += if *wizard == owner { 1 } else { -1 };
                }
            }
            let factor = match net.signum() {
                1 => 100 + pct,
                -1 => (100 - pct).max(0),
                _ => 100,
            };
            points = points.saturating_mul(factor) / 100;
        }
    }
    u16::try_from(points.max(0)).unwrap_or(u16::MAX)
}

/// Whether entering `tile` along a Go To meets a battle or a stack the walker does not own
/// (design, ). A stack with no owner is a neutral creature: it blocks like an enemy.
fn tile_blocked_for_goto(s: &GameState, owner: Option<WizardId>, tile: TileRef) -> bool {
    let blocked = battle::units_at(s, tile).iter().any(|id| {
        battle::engaged(s, *id)
            || s.units
                .get(id)
                .and_then(|u| u.owner)
                .is_none_or(|w| Some(w) != owner)
    });
    blocked || owner.is_some_and(|w| conquest::enemy_city_at(s, w, tile).is_some())
}

/// The way a Go To takes from here, worked out again at every turn start from what the seat knows now:
/// the stored path while it is open and no dearer than the best one, else the best path to the same
/// target. `None` when no way is known, or when the target itself is seen to be held by others.
fn route_now(
    s: &GameState,
    owner: Option<WizardId>,
    profile: &str,
    links: Links,
    path: &[TileRef],
) -> Option<Vec<TileRef>> {
    let (from, to) = (*path.first()?, *path.last()?);
    let seat = owner.and_then(|w| seat_for_wizard(s, w));
    let held = |tile: TileRef| {
        seat.is_none_or(|su| is_visible(s, su, tile)) && tile_blocked_for_goto(s, owner, tile)
    };
    if held(to) {
        return None;
    }
    let unknown_cost = if profile == transport::PATHFINDING {
        1
    } else {
        2
    };
    let mut stored_cost = Some(0u32);
    for (i, step) in path.windows(2).enumerate() {
        let cost = if held(step[1]) {
            None
        } else if seat.is_none_or(|su| is_explored(s, su, step[1])) {
            step_cost(s, profile, links, step[0], step[1], i as u32 + 1).ok()
        } else {
            Some(unknown_cost)
        };
        stored_cost = stored_cost
            .zip(cost)
            .map(|(sum, cost)| sum.saturating_add(cost));
    }
    let best = seat
        .and_then(|su| path_preview_with_profile(s, su, profile, 0, links, from, to))
        .filter(|(tiles, _)| tiles.len() >= 2 && tiles.last() == Some(&to));
    match (stored_cost, best) {
        (Some(stored), Some((tiles, cost))) if cost < stored => Some(tiles),
        (Some(_), _) => Some(path.to_vec()),
        (None, best) => best.map(|(tiles, _)| tiles),
    }
}

/// Walks a co-located group of units sharing the same Go To target at the slowest unit's speed.
/// The stored path always starts on the units' tile, so it is cut down as the stack walks.
/// The way is worked out again first (`route_now`); the order ends when none is left. What the seat
/// cannot know is met on the way: the group stops before it and looks for another way next turn.
fn follow_group(
    tx: &mut Tx,
    group: &[UnitId],
    path: &[TileRef],
    base_points: u16,
) -> Result<(), Reject> {
    if group.is_empty() {
        return Ok(());
    }
    let points = group
        .iter()
        .map(|&uid| unit_points(tx.state(), uid, base_points))
        .min()
        .unwrap_or(0);
    let (owner, route, step_costs, hit_hazard) = {
        let s = tx.state();
        let Some(unit) = s.units.get(&group[0]) else {
            return Ok(());
        };
        let on_start = path.first().is_some_and(|p| *p == tile_of(unit));
        // The Go To was given to a stack: evaluate it as a whole (), so shared abilities
        // are not lost when each unit walks on its own.
        let here = tile_of(unit);
        let stack: Vec<u32> = s
            .units
            .iter()
            .filter(|(_, u)| u.owner == unit.owner && tile_of(u) == here)
            .map(|(id, _)| id.0)
            .collect();
        let stack = transport::with_passengers(s, &stack);
        let profile = (on_start && path.len() >= 2)
            .then(|| transport::stack_profile(s, &stack).ok())
            .flatten();
        let Some(profile) = profile else {
            for &uid in group {
                drop_standing(&mut UnitWriter::new(tx, uid));
            }
            return Ok(());
        };
        let links = links_of(s, unit.owner, &stack);
        if let Some(route) = route_now(s, unit.owner, profile, links, path) {
            let mut costs = Vec::new();
            let mut spent = 0u32;
            let points_u32 = u32::from(points);
            let mut hit_hazard = false;
            for (i, step) in route.windows(2).enumerate() {
                if spent >= points_u32 {
                    break;
                }
                let Ok(cost) = step_cost(s, profile, links, step[0], step[1], i as u32 + 1) else {
                    hit_hazard = true;
                    break;
                };
                if tile_blocked_for_goto(s, unit.owner, step[1]) {
                    hit_hazard = true;
                    break;
                }
                costs.push(cost);
                spent = spent.saturating_add(cost);
            }
            (unit.owner, Some(route), costs, hit_hazard)
        } else {
            (unit.owner, None, Vec::new(), false)
        }
    };
    let Some(path) = route else {
        // No way is known any more, or an enemy or a battle waits on the target: cancel without
        // walking.
        for &uid in group {
            drop_standing(&mut UnitWriter::new(tx, uid));
        }
        return Ok(());
    };
    let (mut spent, reached) = walk(&step_costs, points);
    let mut reached = reached as usize;
    if let Some(wizard) = owner {
        let max_stack = usize::from(tx.state().ruleset().max_stack);
        let excl: Vec<u32> = group.iter().map(|u| u.0).collect();
        while reached > 0 {
            let candidate = path[reached];
            if friendly_on_square(tx.state(), wizard, candidate, &excl) + group.len() <= max_stack {
                break;
            }
            reached -= 1;
        }
        spent = step_costs[..reached]
            .iter()
            .copied()
            .sum::<u32>()
            .min(u32::from(points));
    }
    if reached == 0 {
        if hit_hazard {
            for &uid in group {
                drop_standing(&mut UnitWriter::new(tx, uid));
            }
        }
        // No points to start the next step (T-946), or every reachable square on the path is
        // full (`max_stack`, design); the order waits for the next turn.
        return Ok(());
    }
    let end = path[reached];
    let rest = &path[reached..];
    for &uid in group {
        let own_points = unit_points(tx.state(), uid, base_points);
        let remaining = own_points.saturating_sub(spent as u16);
        {
            let mut writer = UnitWriter::new(tx, uid);
            place(&mut writer, end);
            writer.set_moves_left(remaining);
            if rest.len() >= 2 {
                writer.set_component(STANDING_ORDER.into(), encode_path(rest));
            } else {
                writer.remove_component(STANDING_ORDER);
            }
        }
        // A carried unit that steps onto ground its ship cannot cross leaves the ship behind
        // (T-969): its `TRANSPORT` ends with the landing, however it got there.
        let stepped_off = tx
            .state()
            .units
            .get(&uid)
            .is_some_and(|unit| transport::transported_by(unit).is_some())
            && move_cost(tx.state(), transport::SAILING, end).is_none();
        if stepped_off {
            UnitWriter::new(tx, uid).remove_component(transport::TRANSPORT);
        }
        transport::carry(tx, uid, end, remaining);
    }
    wake_sentries(tx, &path[1..=reached]);
    if let Some(wizard) = owner {
        stamp_wizard(tx, wizard)?;
    }
    Ok(())
}

/// One turn of a Build Road or Purify order on the unit's tile. The order ends when the
/// tile no longer needs the work, and when the work is done; a finished road also rewrites the
/// stored move costs (WLD-08).
fn work(tx: &mut Tx, id: UnitId, order: Order) -> Result<(), Reject> {
    // A carried unit does no work; a standing work order set before embark ends at once (T-969).
    let carried = tx
        .state()
        .units
        .get(&id)
        .is_some_and(|unit| transport::transported_by(unit).is_some());
    if carried {
        drop_standing(&mut UnitWriter::new(tx, id));
        return Ok(());
    }
    let (tile, progress, needed, changed, pending) = {
        let s = tx.state();
        let Some(unit) = s.units.get(&id) else {
            return Ok(());
        };
        if battle::engaged(s, id) {
            return Ok(());
        }
        let tile = tile_of(unit);
        let flags = flags_at(s, tile);
        let terrain = u8::try_from(
            s.map
                .index(tile)
                .ok()
                .and_then(|index| s.map.get(mysteries_map::LayerKey::Terrain, index))
                .unwrap_or(0),
        )
        .unwrap_or(0);
        let done = match unit.c.get(WORK) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        } + 1;
        match order {
            Order::BuildRoad => (
                tile,
                done,
                s.ruleset()
                    .road_turns
                    .get(&terrain)
                    .copied()
                    .unwrap_or(s.ruleset().road_turns_default),
                flags | flag::ROAD,
                flags & (flag::ROAD | flag::ENCHANTED_ROAD) == 0,
            ),
            _ => (
                tile,
                done,
                s.ruleset()
                    .purify_turns
                    .get(&terrain)
                    .copied()
                    .unwrap_or(s.ruleset().purify_turns_default),
                flags & !flag::CORRUPTED,
                flags & flag::CORRUPTED != 0,
            ),
        }
    };
    if !pending {
        drop_standing(&mut UnitWriter::new(tx, id));
        return Ok(());
    }
    if progress < i64::from(needed) {
        UnitWriter::new(tx, id).set_component(WORK.into(), Value::Int(progress));
        return Ok(());
    }
    tx.set_tile(tile, LayerKey::Flags, u32::from(changed))?;
    if order == Order::BuildRoad {
        let table = tx.state().ruleset().move_costs.clone();
        // Only the finished tile's cost changes; stored overrides elsewhere stay ().
        move_costs::update_tile(tx, &table, tile)?;
    }
    drop_standing(&mut UnitWriter::new(tx, id));
    Ok(())
}

fn is_road_tile(s: &GameState, tile: TileRef) -> bool {
    flags_at(s, tile) & (flag::ROAD | flag::ENCHANTED_ROAD) != 0
}

fn road_turns_at(s: &GameState, tile: TileRef) -> u32 {
    let terrain = u8::try_from(
        s.map
            .index(tile)
            .ok()
            .and_then(|index| s.map.get(LayerKey::Terrain, index))
            .unwrap_or(0),
    )
    .unwrap_or(0);
    u32::from(
        s.ruleset()
            .road_turns
            .get(&terrain)
            .copied()
            .unwrap_or(s.ruleset().road_turns_default),
    )
}

fn auto_road_passable(s: &GameState, owner: WizardId, profile: &str, tile: TileRef) -> bool {
    if transport::is_water(s, tile) || move_cost(s, profile, tile).is_none() {
        return false;
    }
    if !battle::guardians_at(s, tile).is_empty()
        || conquest::enemy_city_at(s, owner, tile).is_some()
        || !battle::enemies_at(s, owner, tile).is_empty()
    {
        return false;
    }
    !battle::units_at(s, tile)
        .iter()
        .any(|uid| battle::engaged(s, *uid))
}

/// Groups `wizard`'s cities on `plane` by existing 8-connected road links, returning each city's
/// component index and the set of city + road tiles belonging to each component.
fn city_road_components(
    s: &GameState,
    wizard: WizardId,
    plane: u8,
) -> (BTreeMap<TileRef, usize>, Vec<BTreeSet<TileRef>>) {
    let own_cities: Vec<TileRef> = s
        .cities
        .iter()
        .filter_map(|(cid, _)| {
            (crate::cities::owner_of(s, cid.0) == Some(wizard))
                .then(|| crate::cities::city_tile(s, cid.0))
                .flatten()
                .filter(|t| t.plane == plane)
        })
        .collect();
    let mut city_comp = BTreeMap::new();
    let mut comp_tiles = Vec::new();
    for &start in &own_cities {
        if city_comp.contains_key(&start) {
            continue;
        }
        let cid = comp_tiles.len();
        let mut group = BTreeSet::new();
        let mut queue = VecDeque::new();
        group.insert(start);
        queue.push_back(start);
        while let Some(u) = queue.pop_front() {
            if own_city_at(s, wizard, u) {
                city_comp.insert(u, cid);
            }
            for &(dx, dy) in &DIRECTIONS {
                let Some(v) = s.map.step(u, dx, dy) else {
                    continue;
                };
                if own_city_at(s, wizard, v) {
                    city_comp.insert(v, cid);
                }
                if (is_road_tile(s, v) || own_city_at(s, wizard, v)) && group.insert(v) {
                    queue.push_back(v);
                }
            }
        }
        comp_tiles.push(group);
    }
    (city_comp, comp_tiles)
}

/// Finds the road component of the nearest reachable own city from `from`.
fn nearest_city_component(
    s: &GameState,
    wizard: WizardId,
    profile: &str,
    from: TileRef,
    city_comp: &BTreeMap<TileRef, usize>,
) -> Option<usize> {
    if let Some(&cid) = city_comp.get(&from) {
        return Some(cid);
    }
    let plane = s.map.plane(from.plane)?;
    let total = usize::from(plane.width) * usize::from(plane.height);
    let mut dist = vec![u32::MAX; total];
    dist[local_index(plane, from)] = 0;
    let mut heap: BinaryHeap<Reverse<(u32, TileRef)>> = BinaryHeap::new();
    heap.push(Reverse((0, from)));
    while let Some(Reverse((d, u))) = heap.pop() {
        if d > dist[local_index(plane, u)] {
            continue;
        }
        if let Some(&cid) = city_comp.get(&u) {
            return Some(cid);
        }
        for &(dx, dy) in &DIRECTIONS {
            let Some(v) = s.map.step(u, dx, dy) else {
                continue;
            };
            if !auto_road_passable(s, wizard, profile, v) {
                continue;
            }
            let Some(cost) = move_cost(s, profile, v) else {
                continue;
            };
            let next_d = d.saturating_add(u32::from(cost));
            let v_idx = local_index(plane, v);
            if next_d < dist[v_idx] {
                dist[v_idx] = next_d;
                heap.push(Reverse((next_d, v)));
            }
        }
    }
    None
}

/// Finds a passable land path from `start_tiles` to any city in `target_cities`, minimizing
/// road-building turns (and steps as a tie-breaker).
fn next_road_link_path(
    s: &GameState,
    wizard: WizardId,
    profile: &str,
    plane_id: u8,
    start_tiles: &BTreeSet<TileRef>,
    target_cities: &BTreeSet<TileRef>,
) -> Option<Vec<TileRef>> {
    let plane = s.map.plane(plane_id)?;
    let total = usize::from(plane.width) * usize::from(plane.height);
    let mut dist = vec![(u32::MAX, u32::MAX); total];
    let mut prev: Vec<Option<TileRef>> = vec![None; total];
    let mut heap: BinaryHeap<Reverse<((u32, u32), TileRef)>> = BinaryHeap::new();

    for &t in start_tiles {
        let idx = local_index(plane, t);
        dist[idx] = (0, 0);
        heap.push(Reverse(((0, 0), t)));
    }

    while let Some(Reverse((d, u))) = heap.pop() {
        if d > dist[local_index(plane, u)] {
            continue;
        }
        if target_cities.contains(&u) {
            let mut path = Vec::new();
            let mut cur = Some(u);
            while let Some(tile) = cur {
                path.push(tile);
                cur = prev[local_index(plane, tile)];
            }
            path.reverse();
            return Some(path);
        }
        for &(dx, dy) in &DIRECTIONS {
            let Some(v) = s.map.step(u, dx, dy) else {
                continue;
            };
            if !auto_road_passable(s, wizard, profile, v) {
                continue;
            }
            let work_cost = if is_road_tile(s, v) || own_city_at(s, wizard, v) {
                0
            } else {
                road_turns_at(s, v)
            };
            let next_d = (d.0.saturating_add(work_cost), d.1.saturating_add(1));
            let v_idx = local_index(plane, v);
            if next_d < dist[v_idx] {
                dist[v_idx] = next_d;
                prev[v_idx] = Some(u);
                heap.push(Reverse((next_d, v)));
            }
        }
    }
    None
}

/// Shortest passable path from `from` to `target` for an auto-roading unit.
fn auto_road_move_path(
    s: &GameState,
    wizard: WizardId,
    profile: &str,
    from: TileRef,
    target: TileRef,
) -> Option<(Vec<TileRef>, Vec<u32>)> {
    let plane = s.map.plane(from.plane)?;
    let total = usize::from(plane.width) * usize::from(plane.height);
    let mut dist = vec![u32::MAX; total];
    let mut prev: Vec<Option<(TileRef, u32)>> = vec![None; total];
    let mut heap: BinaryHeap<Reverse<(u32, TileRef)>> = BinaryHeap::new();
    dist[local_index(plane, from)] = 0;
    heap.push(Reverse((0, from)));

    while let Some(Reverse((d, u))) = heap.pop() {
        if d > dist[local_index(plane, u)] {
            continue;
        }
        if u == target {
            let mut path = Vec::new();
            let mut costs = Vec::new();
            let mut cur = u;
            while let Some((p, c)) = prev[local_index(plane, cur)] {
                path.push(cur);
                costs.push(c);
                cur = p;
            }
            path.push(from);
            path.reverse();
            costs.reverse();
            return Some((path, costs));
        }
        for &(dx, dy) in &DIRECTIONS {
            let Some(v) = s.map.step(u, dx, dy) else {
                continue;
            };
            if !auto_road_passable(s, wizard, profile, v) {
                continue;
            }
            let Some(cost) = move_cost(s, profile, v) else {
                continue;
            };
            let step_cost = u32::from(cost);
            let next_d = d.saturating_add(step_cost);
            let v_idx = local_index(plane, v);
            if next_d < dist[v_idx] {
                dist[v_idx] = next_d;
                prev[v_idx] = Some((u, step_cost));
                heap.push(Reverse((next_d, v)));
            }
        }
    }
    None
}

/// One turn of `Order::AutoRoad` (LP-17): connects the owner's towns on the unit's plane by
/// walking to the next roadless tile on the shortest link to an unconnected town and building a
/// road there, then continuing to the next unconnected town until all reachable towns are linked.
fn auto_road(tx: &mut Tx, id: UnitId, base_points: u16) -> Result<(), Reject> {
    let (here, owner, profile, progress, needed, flags) = {
        let s = tx.state();
        let Some(unit) = s.units.get(&id) else {
            return Ok(());
        };
        if battle::engaged(s, id) {
            return Ok(());
        }
        let here = tile_of(unit);
        let Some(owner) = unit.owner else {
            drop_standing(&mut UnitWriter::new(tx, id));
            return Ok(());
        };
        if transport::transported_by(unit).is_some() || transport::is_water(s, here) {
            drop_standing(&mut UnitWriter::new(tx, id));
            return Ok(());
        }
        let profile = transport::profile_of(s, unit);
        let done = match unit.c.get(WORK) {
            Some(Value::Int(n)) => *n,
            _ => 0,
        } + 1;
        (
            here,
            owner,
            profile,
            done,
            i64::from(road_turns_at(s, here)),
            flags_at(s, here),
        )
    };

    let (plan, target_tile) = {
        let s = tx.state();
        let (city_comp, comp_tiles) = city_road_components(s, owner, here.plane);
        if comp_tiles.len() < 2 {
            (None, None)
        } else if let Some(start_comp) = nearest_city_component(s, owner, profile, here, &city_comp)
        {
            let target_cities: BTreeSet<TileRef> = city_comp
                .iter()
                .filter_map(|(&t, &c)| (c != start_comp).then_some(t))
                .collect();
            let path = next_road_link_path(
                s,
                owner,
                profile,
                here.plane,
                &comp_tiles[start_comp],
                &target_cities,
            );
            let roadless: Vec<TileRef> = path
                .as_ref()
                .map(|p| {
                    p.iter()
                        .copied()
                        .filter(|&t| !is_road_tile(s, t) && !own_city_at(s, owner, t))
                        .collect()
                })
                .unwrap_or_default();
            if roadless.is_empty() {
                (None, None)
            } else if roadless.contains(&here) {
                (Some(true), Some(here))
            } else {
                let nearest = roadless.into_iter().min_by_key(|&t| {
                    auto_road_move_path(s, owner, profile, here, t)
                        .map_or(u32::MAX, |(_, c)| c.iter().copied().sum())
                });
                (Some(false), nearest)
            }
        } else {
            (None, None)
        }
    };

    let Some(work_here) = plan else {
        drop_standing(&mut UnitWriter::new(tx, id));
        return Ok(());
    };

    if work_here {
        if progress < needed {
            UnitWriter::new(tx, id).set_component(WORK.into(), Value::Int(progress));
            return Ok(());
        }
        tx.set_tile(here, LayerKey::Flags, u32::from(flags | flag::ROAD))?;
        let table = tx.state().ruleset().move_costs.clone();
        move_costs::update_tile(tx, &table, here)?;
        UnitWriter::new(tx, id).remove_component(WORK);
        return Ok(());
    }

    UnitWriter::new(tx, id).remove_component(WORK);
    let Some(target) = target_tile else {
        return Ok(());
    };
    let points = unit_points(tx.state(), id, base_points);
    if points == 0 {
        return Ok(());
    }
    let Some((path, step_costs)) = auto_road_move_path(tx.state(), owner, profile, here, target)
    else {
        drop_standing(&mut UnitWriter::new(tx, id));
        return Ok(());
    };
    let (_, reached) = walk(&step_costs, points);
    let mut reached = reached as usize;
    let max_stack = usize::from(tx.state().ruleset().max_stack);
    while reached > 0 {
        let candidate = path[reached];
        if friendly_on_square(tx.state(), owner, candidate, &[id.0]) < max_stack {
            break;
        }
        reached -= 1;
    }
    if reached == 0 {
        return Ok(());
    }
    let spent = step_costs[..reached]
        .iter()
        .copied()
        .sum::<u32>()
        .min(u32::from(points));
    let end = path[reached];
    let remaining = points.saturating_sub(spent as u16);
    {
        let mut writer = UnitWriter::new(tx, id);
        place(&mut writer, end);
        writer.set_moves_left(remaining);
    }
    wake_sentries(tx, &path[1..=reached]);
    stamp_wizard(tx, owner)?;
    Ok(())
}

/// The step a exploring unit takes in `(dx, dy)` at turn start, and its cost: `None` when the
/// A single candidate explore step from `from` along `(dx, dy)`. Returns `None` if the step is
/// closed or meets a unit in battle, an enemy, a guardian, an enemy city, or a full square
/// (design, ). Higher-cost passable tiles (woods, hills, mountains) are allowed whenever
/// the exploring group has movement points left, matching `walk` (design, ).
fn explore_step(
    s: &GameState,
    owner: Option<WizardId>,
    profile: &str,
    from: TileRef,
    max_stack: u8,
    group_len: usize,
    (dx, dy): (i32, i32),
) -> Option<(TileRef, u8)> {
    let to = s.map.step(from, dx, dy)?;
    let cost = move_cost(s, profile, to)?;
    if battle::units_at(s, to)
        .iter()
        .any(|id| battle::engaged(s, *id))
    {
        return None;
    }
    if owner.is_some_and(|w| !battle::enemies_at(s, w, to).is_empty()) {
        return None;
    }
    // Guardians, enemy cities and full squares block the explorer ().
    if !battle::guardians_at(s, to).is_empty() {
        return None;
    }
    if owner.is_some_and(|w| conquest::enemy_city_at(s, w, to).is_some()) {
        return None;
    }
    if let Some(w) = owner {
        if friendly_on_square(s, w, to, &[]) + group_len > usize::from(max_stack) {
            return None;
        }
    }
    Some((to, cost))
}

fn local_index(plane: &mysteries_map::PlaneDef, tile: TileRef) -> usize {
    usize::from(tile.y) * usize::from(plane.width) + usize::from(tile.x)
}

fn tile_blocked_for_explore_search(
    s: &GameState,
    seat: u8,
    owner: WizardId,
    tile: TileRef,
    index: u32,
) -> bool {
    if !battle::guardians_at(s, tile).is_empty()
        || conquest::enemy_city_at(s, owner, tile).is_some()
    {
        return true;
    }
    if battle::units_at(s, tile)
        .iter()
        .any(|id| battle::engaged(s, *id))
    {
        return true;
    }
    s.map.fog(FogLayer::Visible, seat, index) == Some(1)
        && !battle::enemies_at(s, owner, tile).is_empty()
}

/// Shortest-cost passable first step on `from.plane` toward the nearest reachable unexplored tile
/// for `seat` (). Uses the group's movement layer so explorers route around impassable
/// barriers and cross higher-cost terrain (woods, hills) instead of oscillating.
fn explore_path_step(
    s: &GameState,
    seat: u8,
    owner: WizardId,
    profile: &str,
    from: TileRef,
    candidates: &[(TileRef, u8)],
) -> Option<(TileRef, u8)> {
    let plane = s.map.plane(from.plane)?;
    let total = usize::from(plane.width) * usize::from(plane.height);
    let layer = layer_for(s, &s.ruleset().move_costs, profile);
    let unexplored_cost: u32 = if profile == transport::PATHFINDING {
        1
    } else {
        2
    };
    type ExploreHeapEntry = ((u32, u32), usize, TileRef);
    let mut dist = vec![(u32::MAX, u32::MAX); total];
    dist[local_index(plane, from)] = (0, 0);
    let mut heap: BinaryHeap<Reverse<ExploreHeapEntry>> = BinaryHeap::new();

    for (cand_idx, &(tile, cost)) in candidates.iter().enumerate() {
        let dx = if tile.x == from.x { 0 } else { 1 };
        let dy = if tile.y == from.y { 0 } else { 1 };
        let key = (u32::from(cost), dx + dy);
        let idx = local_index(plane, tile);
        if key < dist[idx] {
            dist[idx] = key;
            heap.push(Reverse((key, cand_idx, tile)));
        }
    }

    while let Some(Reverse((d, cand_idx, u))) = heap.pop() {
        if d > dist[local_index(plane, u)] {
            continue;
        }
        if !is_explored(s, seat, u) {
            return Some(candidates[cand_idx]);
        }
        for &(dx, dy) in &DIRECTIONS {
            let Some(v) = s.map.step(u, dx, dy) else {
                continue;
            };
            let v_local = local_index(plane, v);
            let step_cost = if !is_explored(s, seat, v) {
                unexplored_cost
            } else {
                let Ok(v_idx) = s.map.index(v) else {
                    continue;
                };
                let c = layer.cost_at(v_idx);
                if c == IMPASSABLE || tile_blocked_for_explore_search(s, seat, owner, v, v_idx) {
                    continue;
                }
                u32::from(c)
            };
            let next_d = (
                d.0.saturating_add(step_cost),
                d.1.saturating_add(dx.unsigned_abs() + dy.unsigned_abs()),
            );
            if next_d < dist[v_local] {
                dist[v_local] = next_d;
                heap.push(Reverse((next_d, cand_idx, v)));
            }
        }
    }
    None
}

fn choose_explore_step(
    s: &GameState,
    owner: Option<WizardId>,
    profile: &str,
    group: &[UnitId],
    from: TileRef,
    candidates: &[(TileRef, u8)],
) -> Option<(TileRef, u8)> {
    let first = *candidates.first()?;
    let (Some(wizard), Some(seat)) = (owner, owner.and_then(|w| seat_for_wizard(s, w))) else {
        return Some(first);
    };
    let base_radius = s.ruleset().vision_radius;
    let radius = group
        .iter()
        .map(|&uid| unit_sight_radius(s, uid, base_radius))
        .max()
        .unwrap_or(base_radius);

    let mut best_reveal: Option<((TileRef, u8), usize)> = None;
    for &cand in candidates {
        let count = s
            .map
            .square(cand.0, radius)
            .into_iter()
            .filter(|&t| !is_explored(s, seat, t))
            .count();
        if count > 0
            && best_reveal.is_none_or(|(best_cand, best_count)| {
                (count, Reverse(cand.1)) > (best_count, Reverse(best_cand.1))
            })
        {
            best_reveal = Some((cand, count));
        }
    }
    if let Some((cand, _)) = best_reveal {
        return Some(cand);
    }

    if let Some(cand) = explore_path_step(s, seat, wizard, profile, from, candidates) {
        return Some(cand);
    }

    Some(first)
}

/// Turn start for a co-located group of exploring units (UNT-07, design, , ):
/// prefers passable steps that reveal the most unexplored tiles for the owning wizard, otherwise
/// pathfinds toward the nearest reachable unexplored frontier, falling back to a die-picked
/// passable direction when no unexplored tile is reachable. The group steps together at the
/// slowest unit's speed.
fn explore_group(tx: &mut Tx, group: &[UnitId], base_points: u16) -> Result<(), Reject> {
    if group.is_empty() {
        return Ok(());
    }
    let lead = group[0];
    let points = group
        .iter()
        .map(|&uid| unit_points(tx.state(), uid, base_points))
        .min()
        .unwrap_or(0);
    if points == 0 {
        return Ok(());
    }
    let Some(unit) = tx.state().units.get(&lead) else {
        return Ok(());
    };
    let (from, owner) = (tile_of(unit), unit.owner);
    let group_ids: Vec<u32> = group.iter().map(|u| u.0).collect();
    let profile = transport::stack_profile(tx.state(), &group_ids)
        .unwrap_or_else(|_| transport::profile_of(tx.state(), unit));
    let die = tx.draw_die(EXPLORE_STREAM, u64::from(lead.0), 8) as usize;
    let start = (die - 1) % DIRECTIONS.len();
    let candidates: Vec<(TileRef, u8)> = (0..DIRECTIONS.len())
        .filter_map(|offset| {
            let dir = DIRECTIONS[(start + offset) % DIRECTIONS.len()];
            explore_step(
                tx.state(),
                owner,
                profile,
                from,
                tx.state().ruleset().max_stack,
                group.len(),
                dir,
            )
        })
        .collect();
    let Some((to, cost)) =
        choose_explore_step(tx.state(), owner, profile, group, from, &candidates)
    else {
        return Ok(());
    };
    for &uid in group {
        let own_points = unit_points(tx.state(), uid, base_points);
        let remaining = own_points.saturating_sub(u16::from(cost));
        {
            let mut writer = UnitWriter::new(tx, uid);
            place(&mut writer, to);
            writer.set_moves_left(remaining);
        }
        // A carried unit that explores onto ground its ship cannot cross leaves the ship behind
        // (T-969).
        let stepped_off = tx
            .state()
            .units
            .get(&uid)
            .is_some_and(|unit| transport::transported_by(unit).is_some())
            && move_cost(tx.state(), transport::SAILING, to).is_none();
        if stepped_off {
            UnitWriter::new(tx, uid).remove_component(transport::TRANSPORT);
        }
        transport::carry(tx, uid, to, remaining);
    }
    wake_sentries(tx, &[to]);
    if let Some(wizard) = owner {
        stamp_wizard(tx, wizard)?;
    }
    Ok(())
}

/// The next ready unit of `wizard` after `after` (or the first, with `None`), in ID order. A unit
/// is ready when it has no turn order and no standing order, so Done, Wait, Sentry and Go To
/// units are skipped (TRN-02; design). The query does not wrap around.
pub fn unit_cycle(s: &GameState, wizard: WizardId, after: Option<UnitId>) -> Option<UnitId> {
    s.units
        .iter()
        .filter(|(id, _)| after.is_none_or(|a| **id > a))
        .find(|(_, u)| {
            u.owner == Some(wizard)
                && !u.c.contains_key(TURN_ORDER)
                && !u.c.contains_key(STANDING_ORDER)
        })
        .map(|(id, _)| *id)
}

/// The units `seat` may move now: its own units with points left that no battle
/// engages, in ID order. Empty for a seat with no wizard.
pub fn movable(s: &GameState, seat: SeatId) -> Vec<UnitId> {
    let Some(wizard) = wizard_of(s, seat) else {
        return Vec::new();
    };
    s.units
        .iter()
        .filter(|(id, u)| u.owner == Some(wizard) && u.moves_left > 0 && !battle::engaged(s, **id))
        .map(|(id, _)| *id)
        .collect()
}
