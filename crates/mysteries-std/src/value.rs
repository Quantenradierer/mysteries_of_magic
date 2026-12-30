//! Dynamic value for component maps and content data. It has no float variant (architecture §4).

use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;

use serde::{Deserialize, Serialize};

use crate::fixed::Fx;

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum Value {
    Bool(bool),
    Int(i64),
    Fx(Fx),
    Text(String),
    List(Vec<Value>),
    /// Ordered by key, so serialisation is canonical.
    Map(BTreeMap<String, Value>),
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn map_serialises_in_key_order() {
        let mut a = BTreeMap::new();
        a.insert(String::from("b"), Value::Int(2));
        a.insert(String::from("a"), Value::Int(1));
        let mut b = BTreeMap::new();
        b.insert(String::from("a"), Value::Int(1));
        b.insert(String::from("b"), Value::Int(2));
        assert_eq!(
            postcard::to_allocvec(&Value::Map(a)).unwrap(),
            postcard::to_allocvec(&Value::Map(b)).unwrap()
        );
    }
}
