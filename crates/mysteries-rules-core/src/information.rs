//! Information effects: Detect Magic and Awareness (MAG-16, T-240b).
//!
//! Both are global enchantments (`TargetRef::World`) that the caster benefits from. While the
//! viewer has a Detect Magic in effect, the rivals' enchantments are revealed; while the viewer has
//! Awareness in effect, every city is revealed. The spell records are passed in by the caller, so
//! no spell ID is in Rust. Nothing is stored and no state changes: these are read-only queries
//! that the seat view and the Magic screen call.

use alloc::vec::Vec;

use mysteries_core::state::GameState;
use mysteries_core::state::TargetRef;
use mysteries_std::ids::{CityId, EnchId, WizardId};

/// The Detect Magic spell's record ID (T-360).
pub const DETECT_MAGIC: &str = "core:spell/detect-magic";

/// The Awareness spell's record ID (T-360).
pub const AWARENESS: &str = "core:spell/all-seeing";

/// What a viewer learns from the information globals in effect for them.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct Insight {
    /// Rivals' enchantments (any target, cast by another wizard), in ascending ID order. Empty
    /// without Detect Magic.
    pub enchantments: Vec<EnchId>,
    /// Every city, in ascending ID order. Empty without Awareness.
    pub cities: Vec<CityId>,
}

/// Whether `viewer` has the global `record` in effect as its own caster (a Detect Magic or
/// Awareness they cast). A rival's copy of the same global does not count.
pub fn global_cast_by(s: &GameState, viewer: WizardId, record: &str) -> bool {
    s.enchantments
        .iter()
        .any(|(_, e)| e.target == TargetRef::World && e.caster == viewer && e.record == record)
}

/// The rivals' enchantments and cities `viewer` can see (MAG-16). An unknown viewer sees nothing.
/// `detect` and `awareness` are the Detect Magic and Awareness spell records from content.
pub fn insight(s: &GameState, viewer: WizardId, detect: &str, awareness: &str) -> Insight {
    if s.wizards.get(&viewer).is_none() {
        return Insight::default();
    }
    let enchantments = if global_cast_by(s, viewer, detect) {
        s.enchantments
            .iter()
            .filter(|(_, e)| e.caster != viewer)
            .map(|(id, _)| *id)
            .collect()
    } else {
        Vec::new()
    };
    let cities = if global_cast_by(s, viewer, awareness) {
        s.cities.iter().map(|(id, _)| *id).collect()
    } else {
        Vec::new()
    };
    Insight {
        enchantments,
        cities,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use mysteries_core::state::{Components, SeatController};
    use mysteries_core::tx::transact;
    use mysteries_core::{Command, Reject};
    use mysteries_std::ids::SeatId;

    use crate::defense::cast_global;

    const DETECT: &str = "test:spell/detect-magic";
    const AWARENESS: &str = "test:spell/awareness";
    const FIREBALL: &str = "test:spell/rival-global";

    /// Two wizards (1 and 2), with no cities and no enchantments.
    fn two_wizards() -> GameState {
        let mut s = GameState::new(1, 60, 40);
        for seat in [1, 2] {
            s.apply(&Command::SetSeat {
                seat: SeatId(seat),
                controller: SeatController::LocalHuman,
            })
            .unwrap();
            s.apply(&Command::CreateWizard { seat: SeatId(seat) })
                .unwrap();
        }
        s
    }

    fn add_city(s: &mut GameState, x: u16) {
        transact(s, |tx| {
            tx.create_city(mysteries_core::state::City {
                x,
                y: 1,
                c: Components::new(),
            });
            Ok::<(), Reject>(())
        })
        .unwrap();
    }

    fn cast(s: &mut GameState, caster: u32, record: &str) {
        transact(s, |tx| cast_global(tx, WizardId(caster), record, 0, 0)).unwrap();
    }

    #[test]
    fn nothing_is_revealed_without_the_spells() {
        let mut s = two_wizards();
        add_city(&mut s, 3);
        cast(&mut s, 2, FIREBALL);
        assert_eq!(
            insight(&s, WizardId(1), DETECT, AWARENESS),
            Insight::default()
        );
    }

    #[test]
    fn detect_magic_reveals_rival_enchantments_only() {
        let mut s = two_wizards();
        cast(&mut s, 2, FIREBALL);
        cast(&mut s, 1, DETECT);
        cast(&mut s, 1, "test:spell/own");
        let got = insight(&s, WizardId(1), DETECT, AWARENESS);
        assert_eq!(got.enchantments.len(), 1);
        assert!(got.cities.is_empty());
        let rival = s
            .enchantments
            .iter()
            .find(|(_, e)| e.caster == WizardId(2))
            .map(|(id, _)| *id)
            .unwrap();
        assert_eq!(got.enchantments, alloc::vec![rival]);
    }

    #[test]
    fn a_rival_detect_magic_does_not_reveal_to_the_viewer() {
        let mut s = two_wizards();
        cast(&mut s, 2, DETECT);
        cast(&mut s, 2, FIREBALL);
        let got = insight(&s, WizardId(1), DETECT, AWARENESS);
        assert!(got.enchantments.is_empty());
    }

    #[test]
    fn awareness_reveals_every_city_in_id_order() {
        let mut s = two_wizards();
        add_city(&mut s, 3);
        add_city(&mut s, 9);
        assert!(insight(&s, WizardId(1), DETECT, AWARENESS)
            .cities
            .is_empty());
        cast(&mut s, 1, AWARENESS);
        let got = insight(&s, WizardId(1), DETECT, AWARENESS);
        let all: Vec<CityId> = s.cities.iter().map(|(id, _)| *id).collect();
        assert_eq!(got.cities, all);
        assert_eq!(got.cities.len(), 2);
        assert!(got.enchantments.is_empty());
    }

    #[test]
    fn an_unknown_viewer_sees_nothing_and_queries_write_nothing() {
        let mut s = two_wizards();
        cast(&mut s, 2, FIREBALL);
        let hash = s.hash();
        assert_eq!(
            insight(&s, WizardId(9), DETECT, AWARENESS),
            Insight::default()
        );
        assert_eq!(s.hash(), hash);
    }
}
