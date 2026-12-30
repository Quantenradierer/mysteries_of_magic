//! Runtime entity IDs (architecture §2, "Entities and IDs").
//!
//! Each ID is a `u32` newtype from one counter in state. Ordering follows the number, so
//! "newest first" is descending ID order.

use serde::{Deserialize, Serialize};

macro_rules! id_newtype {
    ($($(#[$doc:meta])* $name:ident),* $(,)?) => {
        $(
            $(#[$doc])*
            #[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
            pub struct $name(pub u32);
        )*
    };
}

id_newtype!(
    UnitId, CityId, WizardId, EnchId, SiteId, ItemId, CondId, BattleId, DecisionId, SeatId,
);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_order_by_number() {
        assert!(UnitId(2) > UnitId(1));
        assert_eq!(
            [CityId(3), CityId(1), CityId(2)].iter().max(),
            Some(&CityId(3))
        );
        assert!(SeatId(0) < SeatId(u32::MAX));
    }
}
