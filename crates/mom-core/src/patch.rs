//! Patch ops: every write to the state as data, with the previous value, so it can be inverted
//! (architecture §2, "Writes, patches and diffs").
//!
//! Rows and keys are stored as postcard bytes (ADR-0030): the op type does not depend on each
//! row type, and the bytes are the canonical encoding the hash already uses.

use alloc::vec::Vec;
use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::state::{GameState, Meta, Row, TableKey};

#[derive(Clone, Debug, PartialEq, Eq)]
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
    Set {
        table: TableKey,
        key: Vec<u8>,
        value: Vec<u8>,
        prev: Vec<u8>,
    },
    Tile {
        layer: u16,
        index: u32,
        value: u16,
        prev: u16,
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
                value,
                prev,
            } => PatchOp::Set {
                table: *table,
                key: key.clone(),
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
        }
    }
}

/// The ops of one command, in the order they were made.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Patch {
    pub ops: Vec<PatchOp>,
}

impl Patch {
    /// Re-apply the recorded writes. The ops must come from a `Tx` on the same state.
    pub fn apply(&self, s: &mut GameState) {
        for op in &self.ops {
            match op {
                PatchOp::Create { table, key, row }
                | PatchOp::Set {
                    table,
                    key,
                    value: row,
                    ..
                } => {
                    write(s, *table, key, Some(row));
                }
                PatchOp::Delete { table, key, .. } => write(s, *table, key, None),
                PatchOp::Tile {
                    layer,
                    index,
                    value,
                    ..
                } => s.map.layers[usize::from(*layer)][*index as usize] = *value,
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
        TableKey::Rng => put::<mom_std::rng::Rng>(s, key, row),
        TableKey::Wizards => put::<crate::state::Wizard>(s, key, row),
        TableKey::Cities => put::<crate::state::City>(s, key, row),
        TableKey::Units => put::<crate::state::Unit>(s, key, row),
        TableKey::Items => put::<crate::state::Item>(s, key, row),
        TableKey::Enchantments => put::<crate::state::Enchantment>(s, key, row),
        TableKey::Sites => put::<crate::state::Site>(s, key, row),
        TableKey::Conditions => put::<crate::state::Condition>(s, key, row),
        TableKey::Battles => put::<crate::state::Battle>(s, key, row),
        TableKey::Decisions => put::<crate::state::Decision>(s, key, row),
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

fn decode<T: DeserializeOwned>(bytes: &[u8]) -> T {
    // Patch bytes are written by `encode` in this crate, so a failure is a bug.
    postcard::from_bytes(bytes).expect("patch bytes were written by this crate")
}
