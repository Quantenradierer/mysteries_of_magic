//! Ordered entity table: `BTreeMap` keyed by an ID, so iteration is ascending and deterministic.

use alloc::collections::BTreeMap;

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(transparent)]
pub struct Table<I: Ord, T>(BTreeMap<I, T>);

impl<I: Ord, T> Default for Table<I, T> {
    fn default() -> Self {
        Table(BTreeMap::new())
    }
}

impl<I: Ord, T> Table<I, T> {
    pub fn new() -> Self {
        Self::default()
    }

    /// Insert, returning the previous value for that ID if there was one.
    pub fn insert(&mut self, id: I, value: T) -> Option<T> {
        self.0.insert(id, value)
    }

    pub fn get(&self, id: &I) -> Option<&T> {
        self.0.get(id)
    }

    pub fn get_mut(&mut self, id: &I) -> Option<&mut T> {
        self.0.get_mut(id)
    }

    pub fn remove(&mut self, id: &I) -> Option<T> {
        self.0.remove(id)
    }

    pub fn contains(&self, id: &I) -> bool {
        self.0.contains_key(id)
    }

    pub fn len(&self) -> usize {
        self.0.len()
    }

    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    /// Entries in ascending ID order.
    pub fn iter(&self) -> impl DoubleEndedIterator<Item = (&I, &T)> {
        self.0.iter()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ids::UnitId;
    use alloc::vec::Vec;

    #[test]
    fn iterates_in_ascending_id_order_whatever_the_insert_order() {
        let mut t = Table::new();
        for id in [5u32, 1, 4, 2, 3] {
            t.insert(UnitId(id), id * 10);
        }
        let keys: Vec<u32> = t.iter().map(|(k, _)| k.0).collect();
        assert_eq!(keys, [1, 2, 3, 4, 5]);
    }

    #[test]
    fn insert_get_remove() {
        let mut t: Table<UnitId, &str> = Table::new();
        assert!(t.is_empty());
        assert_eq!(t.insert(UnitId(7), "a"), None);
        assert_eq!(t.insert(UnitId(7), "b"), Some("a"));
        assert_eq!(t.get(&UnitId(7)), Some(&"b"));
        assert!(t.contains(&UnitId(7)));
        assert_eq!(t.len(), 1);
        assert_eq!(t.remove(&UnitId(7)), Some("b"));
        assert!(t.get(&UnitId(7)).is_none());
    }
}
