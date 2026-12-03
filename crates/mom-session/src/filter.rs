//! Filtered patches and events per seat view (architecture §7, "Network model"; ADR-0320,
//! ADR-0370).
//!
//! `filter` turns one command's core patch into the view ops that take a seat's previous view to
//! its new one. It looks only at the entities the patch names and the tiles it touches. A change
//! of the seat's own visible fog re-checks every positional entity, so units, cities and sites
//! that enter or leave sight are sent or removed. `apply` advances a `SeatView` in place. Event
//! filtering is T-024b.

use alloc::collections::BTreeSet;
use alloc::vec::Vec;

use mom_core::patch::PatchOp;
use mom_core::state::TableKey;
use mom_core::{Event, GameState, Patch, Visibility};
use mom_map::{FogLayer, LayerKey};
use serde::{Deserialize, Serialize};

use crate::view::{
    entity_keys, is_positional, owns, project_entity, sees_tile, terrain_of, EntityKey, SeatView,
    ViewScope,
};

/// One change to a seat view. Rows are the postcard bytes the view stores (ADR-0030).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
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
}

/// The ops of one command, as one seat receives them.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct ViewPatch {
    pub ops: Vec<ViewOp>,
}

/// The filtered patch that takes `prev` (the view before the command) to the view after it.
/// `s` is the state after the command was applied; `patch` is the command's core patch.
/// Only changed entries are sent.
pub fn filter(prev: &SeatView, s: &GameState, scope: ViewScope, patch: &Patch) -> ViewPatch {
    let mut keys: BTreeSet<EntityKey> = BTreeSet::new();
    let mut tiles: BTreeSet<u32> = BTreeSet::new();
    let mut positional_changed = false;
    for op in &patch.ops {
        match op {
            PatchOp::Create { table, key, .. }
            | PatchOp::Delete { table, key, .. }
            | PatchOp::Set { table, key, .. } => {
                keys.insert((*table, key.clone()));
            }
            PatchOp::Tile {
                layer: LayerKey::Terrain,
                index,
                ..
            } => {
                tiles.insert(*index);
            }
            PatchOp::Fog {
                layer, seat, index, ..
            } if fog_matters(scope, *seat) => {
                tiles.insert(*index);
                positional_changed |= *layer == FogLayer::Visible;
            }
            _ => {}
        }
    }
    if positional_changed {
        keys.extend(
            entity_keys(s)
                .into_iter()
                .filter(|(t, _)| is_positional(*t)),
        );
        keys.extend(
            prev.entities
                .keys()
                .filter(|(t, _)| is_positional(*t))
                .cloned(),
        );
    }

    let mut out = ViewPatch::default();
    for (table, key) in keys {
        let entry = (table, key.clone());
        match (
            project_entity(s, scope, table, &key),
            prev.entities.get(&entry),
        ) {
            (Some(row), Some(old)) if *old == row => {}
            (Some(row), _) => out.ops.push(ViewOp::Put { table, key, row }),
            (None, Some(_)) => out.ops.push(ViewOp::Remove { table, key }),
            (None, None) => {}
        }
    }
    for index in tiles {
        let now = terrain_of(s, scope, index);
        if prev.terrain.get(&index).copied() != now {
            out.ops.push(ViewOp::Tile { index, value: now });
        }
    }
    out
}

/// The events of one command that `scope` may see, in their order (ADR-0320, ADR-0370).
/// `s` is the state after the command, so an owner is resolved through its wizard's seat as it
/// stands then. An owner event whose wizard does not exist is seen by no seat, only the observer.
pub fn filter_events(s: &GameState, scope: ViewScope, events: &[Event]) -> Vec<Event> {
    events
        .iter()
        .filter(|e| match (scope, &e.vis) {
            (ViewScope::All, _) | (_, Visibility::All) => true,
            (_, Visibility::Owner(wizard)) => {
                s.wizards.get(wizard).is_some_and(|w| owns(scope, w.seat))
            }
            (_, Visibility::Tile { plane, x, y }) => sees_tile(s, scope, *plane, *x, *y),
        })
        .cloned()
        .collect()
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
