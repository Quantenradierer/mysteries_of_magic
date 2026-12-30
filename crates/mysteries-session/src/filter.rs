//! Filtered patches and events per seat view (architecture §7, "Network model"; design,
//! design).
//!
//! `filter` turns one command's core patch into the view ops that take a seat's previous view to
//! its new one. It looks only at the entities the patch names and the tiles it touches. A change
//! of the seat's own visible fog re-checks every positional entity, so units, cities and sites
//! that enter or leave sight are sent or removed. `apply` advances a `SeatView` in place. Event
//! filtering is T-024b.

use alloc::collections::BTreeSet;
use alloc::vec::Vec;

use mysteries_core::patch::PatchOp;
use mysteries_core::state::{City, TableKey, Unit, OWNER};
use mysteries_core::{Event, EventKind, GameState, Patch, Visibility};
use mysteries_map::{FogLayer, LayerKey};
use mysteries_std::ids::{BattleId, CityId, UnitId, WizardId};
use mysteries_std::value::Value;
use serde::{Deserialize, Serialize};

use crate::view::{
    any_invisible, insight_keys, insight_row, is_positional, owns, positional_keys, project_entity,
    seat_insight, sees_tile, terrain_of, unit_keys, EntityKey, SeatView, ViewScope,
};

/// One change to a seat view. Rows are the postcard bytes the view stores.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ViewOp.d.ts")
)]
pub enum ViewOp {
    /// Sets an entity row, new or changed.
    Put {
        table: TableKey,
        key: Vec<u8>,
        row: Vec<u8>,
    },
    /// Drops an entity row the scope may no longer see.
    Remove { table: TableKey, key: Vec<u8> },
    /// The terrain the seat knows of a tile. `None` forgets it.
    Tile { index: u32, value: Option<u32> },
    /// The public tile flags (`ROAD | ENCHANTED_ROAD | CORRUPTED | RIVER`) the seat knows of a
    /// tile. `None` clears them (unexplored or zero).
    TileFlags { index: u32, value: Option<u32> },
}

/// The ops of one command, as one seat receives them.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "ViewPatch.d.ts")
)]
pub struct ViewPatch {
    pub ops: Vec<ViewOp>,
}

/// The filtered patch that takes `prev` (the view before the command) to the view after it.
/// `s` is the state after the command was applied; `patch` is the command's core patch.
/// Only changed entries are sent.
pub fn filter(prev: &SeatView, s: &GameState, scope: ViewScope, patch: &Patch) -> ViewPatch {
    filter_with_insight(prev, s, scope, patch, crate::view::ruleset_insight(s))
}

/// `filter`, with the information effects (MAG-16, T-301). `insight` holds the Detect Magic and
/// Awareness spell records from content; with them, a seat's revealed enchantments and cities
/// stay current: when the patch touches an enchantment (a global appears or ends, or a rival's
/// enchantment changes), every enchantment and city row is re-checked against the viewer's insight.
pub fn filter_with_insight(
    prev: &SeatView,
    s: &GameState,
    scope: ViewScope,
    patch: &Patch,
    insight: Option<(&str, &str)>,
) -> ViewPatch {
    let mut keys: BTreeSet<EntityKey> = BTreeSet::new();
    let mut tiles: BTreeSet<u32> = BTreeSet::new();
    let mut positional_changed = false;
    let mut enchantments_changed = false;
    let mut items_changed = false;
    let mut hiding_changed = false;
    for op in &patch.ops {
        match op {
            PatchOp::Create { table, key, .. }
            | PatchOp::Delete { table, key, .. }
            | PatchOp::Set { table, key, .. } => {
                enchantments_changed |= *table == TableKey::Enchantments;
                items_changed |= *table == TableKey::Items;
                hiding_changed |= matches!(
                    table,
                    TableKey::Enchantments | TableKey::Items | TableKey::Units
                );
                keys.insert((*table, key.clone()));
            }
            PatchOp::Tile {
                layer: LayerKey::Terrain | LayerKey::Flags,
                index,
                ..
            } => {
                tiles.insert(*index);
            }
            PatchOp::Fog {
                layer, seat, index, ..
            } if fog_matters(scope, *seat) => {
                tiles.insert(*index);
                positional_changed |= matches!(*layer, FogLayer::Visible | FogLayer::Explored);
            }
            _ => {}
        }
    }
    if positional_changed {
        keys.extend(positional_keys(s));
        keys.extend(
            prev.entities
                .keys()
                .filter(|(t, _)| is_positional(*t))
                .cloned(),
        );
    }

    // A rival unit may turn invisible or be revealed through a unit, enchantment, or item change
    // even when tile vision did not change: re-check every unit row (`view::hidden_from`),
    // skipping the sweep when no unit is invisible and no enchantment/item changed.
    if hiding_changed
        && matches!(scope, ViewScope::Seat(_))
        && (enchantments_changed || items_changed || any_invisible(s))
    {
        keys.extend(unit_keys(s));
        keys.extend(
            prev.entities
                .keys()
                .filter(|(t, _)| *t == TableKey::Units)
                .cloned(),
        );
    }

    // the insight is resolved for every patch, not only when an enchantment changed, so
    // a revealed rival city stays current when the patch touches it directly (its row comes from
    // the insight fallback below, never a spurious `Remove`). The broad re-check of every
    // enchantment and city row still runs only when an enchantment changed.
    let revealed =
        insight.and_then(|(detect, awareness)| seat_insight(s, scope, detect, awareness));
    if enchantments_changed {
        if revealed.is_some() {
            keys.extend(insight_keys(s));
            keys.extend(
                prev.entities
                    .keys()
                    .filter(|(t, _)| matches!(t, TableKey::Enchantments | TableKey::Cities))
                    .cloned(),
            );
        }
        for (_, c) in s.cities.iter() {
            let plane = match c.c.get(mysteries_core::units::PLANE) {
                Some(mysteries_std::value::Value::Int(n)) => u8::try_from(*n).unwrap_or(0),
                _ => 0,
            };
            if let Ok(index) = s.map.index(mysteries_map::TileRef {
                plane,
                x: c.x,
                y: c.y,
            }) {
                tiles.insert(index);
            }
        }
    }
    let revealed_tiles = revealed
        .as_ref()
        .map(|i| crate::view::insight_city_tiles(s, i))
        .unwrap_or_default();

    let mut out = ViewPatch::default();
    for (table, key) in keys {
        let entry = (table, key.clone());
        let now = project_entity(s, scope, table, &key).or_else(|| {
            revealed
                .as_ref()
                .and_then(|i| insight_row(s, i, table, &key))
        });
        match (now, prev.entities.get(&entry)) {
            (Some(row), Some(old)) if *old == row => {}
            (Some(row), _) => out.ops.push(ViewOp::Put { table, key, row }),
            (None, Some(_)) => out.ops.push(ViewOp::Remove { table, key }),
            (None, None) => {}
        }
    }
    for index in tiles {
        let now = if revealed_tiles.contains(&index) {
            s.map.get(mysteries_map::LayerKey::Terrain, index)
        } else {
            terrain_of(s, scope, index)
        };
        if prev.terrain.get(&index).copied() != now {
            out.ops.push(ViewOp::Tile { index, value: now });
        }
        let now_flags = if now.is_some() {
            crate::view::flags_of_raw(s, index)
        } else {
            None
        };
        if prev.flags.get(&index).copied() != now_flags {
            out.ops.push(ViewOp::TileFlags {
                index,
                value: now_flags,
            });
        }
    }
    out
}

/// The events of one command that `scope` may see, in their order.
/// `s` is the state after the command, so an owner is resolved through its wizard's seat as it
/// stands then. An owner event whose wizard does not exist is seen by no seat, only the observer.
pub fn filter_events(s: &GameState, scope: ViewScope, events: &[Event]) -> Vec<Event> {
    events
        .iter()
        .filter(|e| event_seen(s, scope, e))
        .cloned()
        .collect()
}

/// The events of one batch that `scope` may see, as `filter_events` gives them, and also the battle
/// events of a battle the scope's view held before the command. A battle that ends is
/// removed by the command, so its `BattleEnded` is only seen through the view it held before.
pub fn filter_batch_events(
    prev: &SeatView,
    s: &GameState,
    scope: ViewScope,
    events: &[Event],
) -> Vec<Event> {
    events
        .iter()
        .filter(|e| {
            event_seen(s, scope, e)
                || battle_of(&e.kind).is_some_and(|battle| {
                    let row = postcard::to_allocvec(&BattleId(battle)).expect("IDs encode");
                    prev.entities.contains_key(&(TableKey::Battles, row))
                        || matches!(
                            e.vis,
                            Visibility::Tile { plane, x, y }
                                if lost_entity_near(prev, s, scope, plane, x, y)
                        )
                })
        })
        .cloned()
        .collect()
}

/// Whether `scope` owned a unit or city in `prev` near `(plane, x, y)` that is no longer in `s`
/// (or no longer owned by `scope`), e.g. an attacker or defender/city wiped out in the same command
/// that opened and closed the battle, clearing its fog sight before `filter_batch_events` runs.
fn lost_entity_near(
    prev: &SeatView,
    s: &GameState,
    scope: ViewScope,
    plane: u8,
    x: u16,
    y: u16,
) -> bool {
    let ViewScope::Seat(seat) = scope else {
        return false;
    };
    let own_wizards: Vec<WizardId> = s
        .wizards
        .iter()
        .filter(|(_, w)| w.seat == seat)
        .map(|(id, _)| *id)
        .collect();
    if own_wizards.is_empty() {
        return false;
    }
    let plane_key = mysteries_core::units::PLANE;
    let width = s.map.planes.get(usize::from(plane)).map_or(0, |p| p.width);
    let within_sight = |ex: u16, ey: u16| -> bool {
        let dx = ex.abs_diff(x);
        let dx = if width > 0 { dx.min(width - dx) } else { dx };
        let dy = ey.abs_diff(y);
        dx.max(dy) <= 6
    };
    prev.entities.iter().any(|((table, key), bytes)| match table {
        TableKey::Units => {
            let Ok(id) = postcard::from_bytes::<UnitId>(key) else {
                return false;
            };
            if s.units.contains(&id) {
                return false;
            }
            let Ok(unit) = postcard::from_bytes::<Unit>(bytes) else {
                return false;
            };
            if !unit.owner.is_some_and(|w| own_wizards.contains(&w)) {
                return false;
            }
            let unit_plane = match unit.c.get(plane_key) {
                Some(Value::Int(p)) => u8::try_from(*p).ok().unwrap_or(0),
                _ => 0,
            };
            unit_plane == plane && within_sight(unit.x, unit.y)
        }
        TableKey::Cities => {
            let Ok(id) = postcard::from_bytes::<CityId>(key) else {
                return false;
            };
            let Ok(city) = postcard::from_bytes::<City>(bytes) else {
                return false;
            };
            let was_mine = matches!(
                city.c.get(OWNER),
                Some(Value::Int(w)) if u32::try_from(*w).ok().is_some_and(|id| own_wizards.contains(&WizardId(id)))
            );
            if !was_mine {
                return false;
            }
            let still_mine = s.cities.get(&id).is_some_and(|cur| {
                matches!(
                    cur.c.get(OWNER),
                    Some(Value::Int(w)) if u32::try_from(*w).ok().is_some_and(|id| own_wizards.contains(&WizardId(id)))
                )
            });
            if still_mine {
                return false;
            }
            let city_plane = match city.c.get(plane_key) {
                Some(Value::Int(p)) => u8::try_from(*p).ok().unwrap_or(0),
                _ => 0,
            };
            city_plane == plane && within_sight(city.x, city.y)
        }
        _ => false,
    })
}

fn event_seen(s: &GameState, scope: ViewScope, event: &Event) -> bool {
    match (scope, &event.vis) {
        (ViewScope::All, _) | (_, Visibility::All) => true,
        (_, Visibility::Owner(wizard)) => {
            s.wizards.get(wizard).is_some_and(|w| owns(scope, w.seat))
        }
        (_, Visibility::Tile { plane, x, y }) => sees_tile(s, scope, *plane, *x, *y),
    }
}

/// The battle an event is about, for the battle events.
fn battle_of(kind: &EventKind) -> Option<u32> {
    match kind {
        EventKind::BattleStarted { battle, .. }
        | EventKind::BattleActed { battle, .. }
        | EventKind::BattleEnded { battle, .. } => Some(*battle),
        _ => None,
    }
}

/// Advances `view` by a filtered patch.
pub fn apply(view: &mut SeatView, patch: &ViewPatch) {
    for op in &patch.ops {
        match op {
            ViewOp::Put { table, key, row } => {
                view.entities.insert((*table, key.clone()), row.clone());
            }
            ViewOp::Remove { table, key } => {
                view.entities.remove(&(*table, key.clone()));
            }
            ViewOp::Tile {
                index,
                value: Some(v),
            } => {
                view.terrain.insert(*index, *v);
            }
            ViewOp::Tile { index, value: None } => {
                view.terrain.remove(index);
            }
            ViewOp::TileFlags {
                index,
                value: Some(v),
            } => {
                view.flags.insert(*index, *v);
            }
            ViewOp::TileFlags { index, value: None } => {
                view.flags.remove(index);
            }
        }
    }
}

/// Fog of one seat only matters to that seat's own view.
fn fog_matters(scope: ViewScope, seat: u8) -> bool {
    match scope {
        ViewScope::All => false,
        ViewScope::Seat(own) => own.0 == u32::from(seat),
    }
}
