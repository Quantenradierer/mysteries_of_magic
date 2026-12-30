//! Patch ops: every write to the state as data, with the previous value, so it can be inverted
//! (architecture §2, "Writes, patches and diffs").
//!
//! Rows and keys are stored as postcard bytes: the op type does not depend on each
//! row type, and the bytes are the canonical encoding the hash already uses.

use alloc::string::String;
use alloc::vec::Vec;
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use mysteries_map::path::CostLayer;
use mysteries_map::{FogLayer, LayerKey};

use crate::state::{FieldKey, GameState, Meta, Row, TableKey};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum PatchOp {
    Create {
        table: TableKey,
        key: Vec<u8>,
        row: Vec<u8>,
    },
    Delete {
        table: TableKey,
        key: Vec<u8>,
        prev: Vec<u8>,
    },
    /// One field of a tracked row (`field: Some`), or a whole row (`field: None`, used by
    /// `Tx::update`). `value` and `prev` are the postcard bytes of that field or row.
    Set {
        table: TableKey,
        key: Vec<u8>,
        field: Option<FieldKey>,
        value: Vec<u8>,
        prev: Vec<u8>,
    },
    Tile {
        layer: LayerKey,
        index: u32,
        value: u32,
        prev: u32,
    },
    /// One seat's fog cell (`mysteries_map::FogLayer`): a bit for explored and visible, a byte for
    /// remembered terrain.
    Fog {
        layer: FogLayer,
        seat: u8,
        index: u32,
        value: u32,
        prev: u32,
    },
    /// One profile's stored cost layer (WLD-08), encoded as postcard. `None` is no layer.
    MoveCost {
        profile: String,
        prev: Option<Vec<u8>>,
        value: Option<Vec<u8>>,
    },
}

impl PatchOp {
    fn inverse(&self) -> PatchOp {
        match self {
            PatchOp::Create { table, key, row } => PatchOp::Delete {
                table: *table,
                key: key.clone(),
                prev: row.clone(),
            },
            PatchOp::Delete { table, key, prev } => PatchOp::Create {
                table: *table,
                key: key.clone(),
                row: prev.clone(),
            },
            PatchOp::Set {
                table,
                key,
                field,
                value,
                prev,
            } => PatchOp::Set {
                table: *table,
                key: key.clone(),
                field: *field,
                value: prev.clone(),
                prev: value.clone(),
            },
            PatchOp::Tile {
                layer,
                index,
                value,
                prev,
            } => PatchOp::Tile {
                layer: *layer,
                index: *index,
                value: *prev,
                prev: *value,
            },
            PatchOp::Fog {
                layer,
                seat,
                index,
                value,
                prev,
            } => PatchOp::Fog {
                layer: *layer,
                seat: *seat,
                index: *index,
                value: *prev,
                prev: *value,
            },
            PatchOp::MoveCost {
                profile,
                prev,
                value,
            } => PatchOp::MoveCost {
                profile: profile.clone(),
                prev: value.clone(),
                value: prev.clone(),
            },
        }
    }
}

/// The ops of one command, in the order they were made.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub struct Patch {
    pub ops: Vec<PatchOp>,
}

/// The memo bit for every map write (tiles, fog and move-cost layers). Table bits are
/// `1 << TableKey` and never reach this bit while `TableKey` has fewer than 31 variants.
pub const MAP_TOUCHED: u32 = 1 << 31;

/// The memo bit for one table: `1 << (table as u32)`.
fn table_touched(table: TableKey) -> u32 {
    1 << (table as u32)
}

impl Patch {
    /// The state this patch writes, as bits for the stat memo (`mysteries_rules::Deps`): one bit per
    /// table and `MAP_TOUCHED` for any map layer. Empty for an empty patch.
    pub fn touched(&self) -> u32 {
        self.ops.iter().fold(0, |bits, op| {
            bits | match op {
                PatchOp::Create { table, .. }
                | PatchOp::Delete { table, .. }
                | PatchOp::Set { table, .. } => table_touched(*table),
                PatchOp::Tile { .. } | PatchOp::Fog { .. } | PatchOp::MoveCost { .. } => {
                    MAP_TOUCHED
                }
            }
        })
    }

    /// Re-apply the recorded writes. The ops must come from a `Tx` on the same state.
    pub fn apply(&self, s: &mut GameState) {
        for op in &self.ops {
            match op {
                PatchOp::Create { table, key, row }
                | PatchOp::Set {
                    table,
                    key,
                    field: None,
                    value: row,
                    ..
                } => {
                    write(s, *table, key, Some(row));
                }
                PatchOp::Set {
                    table,
                    key,
                    field: Some(field),
                    value,
                    ..
                } => write_field(s, *table, key, *field, value),
                PatchOp::Delete { table, key, .. } => write(s, *table, key, None),
                PatchOp::Tile {
                    layer,
                    index,
                    value,
                    ..
                } => {
                    s.map
                        .write(*layer, *index, *value)
                        .expect("tile patch was recorded from this map");
                }
                PatchOp::Fog {
                    layer,
                    seat,
                    index,
                    value,
                    ..
                } => {
                    s.map
                        .write_fog(*layer, *seat, *index, *value)
                        .expect("fog patch was recorded from this map");
                }
                PatchOp::MoveCost { profile, value, .. } => {
                    let layer = value.as_deref().map(decode::<CostLayer>);
                    s.map
                        .write_move_cost(profile, layer)
                        .expect("cost patch was recorded from this map");
                }
            }
        }
    }

    /// The patch that undoes this one: ops reversed, each one inverted.
    pub fn inverse(&self) -> Patch {
        Patch {
            ops: self.ops.iter().rev().map(PatchOp::inverse).collect(),
        }
    }
}

fn write(s: &mut GameState, table: TableKey, key: &[u8], row: Option<&[u8]>) {
    match table {
        TableKey::Meta => put::<Meta>(s, key, row),
        TableKey::Rng => put::<mysteries_std::rng::Rng>(s, key, row),
        TableKey::Wizards => put::<crate::state::Wizard>(s, key, row),
        TableKey::Cities => put::<crate::state::City>(s, key, row),
        TableKey::Units => put::<crate::state::Unit>(s, key, row),
        TableKey::Items => put::<crate::state::Item>(s, key, row),
        TableKey::Enchantments => put::<crate::state::Enchantment>(s, key, row),
        TableKey::Sites => put::<crate::state::Site>(s, key, row),
        TableKey::Conditions => put::<crate::state::Condition>(s, key, row),
        TableKey::Battles => put::<crate::state::Battle>(s, key, row),
        TableKey::Decisions => put::<crate::state::Decision>(s, key, row),
        TableKey::Seats => put::<crate::state::Seat>(s, key, row),
    }
}

fn write_field(s: &mut GameState, table: TableKey, key: &[u8], field: FieldKey, bytes: &[u8]) {
    match table {
        TableKey::Meta => put_field::<Meta>(s, key, field, bytes),
        TableKey::Rng => put_field::<mysteries_std::rng::Rng>(s, key, field, bytes),
        TableKey::Wizards => put_field::<crate::state::Wizard>(s, key, field, bytes),
        TableKey::Cities => put_field::<crate::state::City>(s, key, field, bytes),
        TableKey::Units => put_field::<crate::state::Unit>(s, key, field, bytes),
        TableKey::Items => put_field::<crate::state::Item>(s, key, field, bytes),
        TableKey::Enchantments => put_field::<crate::state::Enchantment>(s, key, field, bytes),
        TableKey::Sites => put_field::<crate::state::Site>(s, key, field, bytes),
        TableKey::Conditions => put_field::<crate::state::Condition>(s, key, field, bytes),
        TableKey::Battles => put_field::<crate::state::Battle>(s, key, field, bytes),
        TableKey::Decisions => put_field::<crate::state::Decision>(s, key, field, bytes),
        TableKey::Seats => put_field::<crate::state::Seat>(s, key, field, bytes),
    }
}

fn put_field<R: Row>(s: &mut GameState, key: &[u8], field: FieldKey, bytes: &[u8]) {
    let key: R::Key = decode(key);
    if let Some(row) = R::table_mut(s).get_mut(&key) {
        // The op was recorded from a `Tx` on this state, so the field exists.
        let known = row.set_field_bytes(field, bytes);
        assert!(known, "field op names a field of this row");
    }
}

fn put<R: Row>(s: &mut GameState, key: &[u8], row: Option<&[u8]>) {
    let key: R::Key = decode(key);
    match row {
        Some(bytes) => {
            let row: R = decode(bytes);
            R::table_mut(s).insert(key, row);
        }
        None => {
            R::table_mut(s).remove(&key);
        }
    }
}

pub(crate) fn encode<T: Serialize>(value: &T) -> Vec<u8> {
    postcard::to_allocvec(value).expect("postcard encodes rows and keys")
}

/// Decodes one field's bytes for `#[derive(Tracked)]`. Written by `encode`, so a failure is a bug.
#[doc(hidden)]
pub fn decode_field<T: DeserializeOwned>(bytes: &[u8]) -> T {
    decode(bytes)
}

fn decode<T: DeserializeOwned>(bytes: &[u8]) -> T {
    // Patch bytes are written by `encode` in this crate, so a failure is a bug.
    postcard::from_bytes(bytes).expect("patch bytes were written by this crate")
}

#[cfg(test)]
mod touched_tests {
    use super::*;

    fn set(table: TableKey) -> PatchOp {
        PatchOp::Set {
            table,
            key: Vec::new(),
            field: None,
            value: Vec::new(),
            prev: Vec::new(),
        }
    }

    #[test]
    fn an_empty_patch_touches_nothing() {
        assert_eq!(Patch::default().touched(), 0);
    }

    #[test]
    fn each_table_has_its_own_bit_and_ops_accumulate() {
        let patch = Patch {
            ops: vec![set(TableKey::Units), set(TableKey::Units)],
        };
        assert_eq!(patch.touched(), table_touched(TableKey::Units));
        let both = Patch {
            ops: vec![set(TableKey::Units), set(TableKey::Cities)],
        };
        assert_eq!(
            both.touched(),
            table_touched(TableKey::Units) | table_touched(TableKey::Cities)
        );
        assert_eq!(table_touched(TableKey::Meta) & MAP_TOUCHED, 0);
    }

    #[test]
    fn map_writes_touch_the_map_bit_only() {
        let patch = Patch {
            ops: vec![PatchOp::Tile {
                layer: LayerKey::Terrain,
                index: 0,
                value: 1,
                prev: 0,
            }],
        };
        assert_eq!(patch.touched(), MAP_TOUCHED);
    }
}
