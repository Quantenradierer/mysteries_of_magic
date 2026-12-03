//! Seat views: what one seat may know of the game (architecture §7, "Network model"; WLD-04;
//! AT-MP-03 groundwork).
//!
//! `project` builds a seat's view from state: visible entity rows (a row is the postcard bytes
//! of its view form, keyed by table and postcard ID as in patch ops) and the terrain the seat
//! knows of each explored tile. The filtered patch that keeps a view current is `filter::filter`.
//!
//! Only the tables listed in `project_entity` are projected. Everything else (meta, RNG streams,
//! seats, items, enchantments, conditions, battles) is left out until its visibility is decided.

use alloc::collections::BTreeMap;
use alloc::vec::Vec;

use mom_core::state::{Decision, GameState, TableKey, Wizard};
use mom_map::{FogLayer, LayerKey, TileRef};
use mom_std::ids::{CityId, DecisionId, SeatId, SiteId, UnitId, WizardId};
use serde::de::DeserializeOwned;
use serde::Serialize;

/// Whose view: one seat, or everything (observers, tests and later spectators; ADR-0320).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ViewScope {
    Seat(SeatId),
    All,
}

/// A table and the postcard bytes of an ID, as patch ops name them.
pub type EntityKey = (TableKey, Vec<u8>);

/// One seat's copy of the world: visible entity rows and the terrain it knows of each tile.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SeatView {
    pub entities: BTreeMap<EntityKey, Vec<u8>>,
    /// Tile index to the terrain value the seat knows: current if visible, last seen if
    /// remembered. Unexplored tiles have no entry.
    pub terrain: BTreeMap<u32, u32>,
}

/// The whole view of `scope` over `s`.
pub fn project(s: &GameState, scope: ViewScope) -> SeatView {
    let entities = entity_keys(s)
        .into_iter()
        .filter_map(|(table, key)| {
            let row = project_entity(s, scope, table, &key)?;
            Some(((table, key), row))
        })
        .collect();
    let terrain = (0..s.map.total_tiles())
        .filter_map(|index| Some((index, terrain_of(s, scope, index)?)))
        .collect();
    SeatView { entities, terrain }
}

/// The view form of one entity, or `None` if the scope may not see it. Wizards are public
/// except their gold, which is zeroed for other seats (ADR-0320).
pub(crate) fn project_entity(
    s: &GameState,
    scope: ViewScope,
    table: TableKey,
    key: &[u8],
) -> Option<Vec<u8>> {
    match table {
        TableKey::Wizards => {
            let mut w: Wizard = s.wizards.get(&decode::<WizardId>(key)?)?.clone();
            if !owns(scope, w.seat) {
                w.gold = 0;
            }
            Some(encode(&w))
        }
        TableKey::Decisions => {
            let d: &Decision = s.decisions.get(&decode::<DecisionId>(key)?)?;
            owns(scope, d.seat).then(|| encode(d))
        }
        TableKey::Cities => {
            let c = s.cities.get(&decode::<CityId>(key)?)?;
            sees_tile(s, scope, 0, c.x, c.y).then(|| encode(c))
        }
        TableKey::Units => {
            let u = s.units.get(&decode::<UnitId>(key)?)?;
            sees_tile(s, scope, 0, u.x, u.y).then(|| encode(u))
        }
        TableKey::Sites => {
            let site = s.sites.get(&decode::<SiteId>(key)?)?;
            sees_tile(s, scope, site.plane, site.x, site.y).then(|| encode(site))
        }
        _ => None,
    }
}

pub(crate) fn entity_keys(s: &GameState) -> Vec<EntityKey> {
    let mut keys = Vec::new();
    keys.extend(
        s.wizards
            .iter()
            .map(|(id, _)| (TableKey::Wizards, encode(id))),
    );
    keys.extend(
        s.decisions
            .iter()
            .map(|(id, _)| (TableKey::Decisions, encode(id))),
    );
    keys.extend(
        s.cities
            .iter()
            .map(|(id, _)| (TableKey::Cities, encode(id))),
    );
    keys.extend(s.units.iter().map(|(id, _)| (TableKey::Units, encode(id))));
    keys.extend(s.sites.iter().map(|(id, _)| (TableKey::Sites, encode(id))));
    keys
}

pub(crate) fn owns(scope: ViewScope, seat: SeatId) -> bool {
    match scope {
        ViewScope::All => true,
        ViewScope::Seat(own) => own == seat,
    }
}

/// Whether the scope can see a tile right now. Units and cities carry no plane yet, so they are
/// placed on plane 0 by the caller.
pub(crate) fn sees_tile(s: &GameState, scope: ViewScope, plane: u8, x: u16, y: u16) -> bool {
    match scope {
        ViewScope::All => true,
        ViewScope::Seat(seat) => {
            let Ok(seat) = u8::try_from(seat.0) else {
                return false;
            };
            s.map
                .index(TileRef { plane, x, y })
                .ok()
                .is_some_and(|i| s.map.fog(FogLayer::Visible, seat, i) == Some(1))
        }
    }
}

pub(crate) fn terrain_of(s: &GameState, scope: ViewScope, index: u32) -> Option<u32> {
    match scope {
        ViewScope::All => s.map.get(LayerKey::Terrain, index),
        ViewScope::Seat(seat) => {
            let seat = u8::try_from(seat.0).ok()?;
            s.map.seen_terrain(seat, index).map(u32::from)
        }
    }
}

fn encode<T: Serialize>(value: &T) -> Vec<u8> {
    postcard::to_allocvec(value).expect("view rows and IDs encode")
}

fn decode<T: DeserializeOwned>(key: &[u8]) -> Option<T> {
    postcard::from_bytes(key).ok()
}

/// Whether a table holds positional rows (units, cities, sites): the rows that enter and leave
/// sight with the seat's fog.
pub(crate) fn is_positional(table: TableKey) -> bool {
    matches!(table, TableKey::Cities | TableKey::Units | TableKey::Sites)
}
