//! The event's type and victim (EVT-01, EVT-04; T-102b, design). Once a check has fired, the
//! type is a weighted lottery over the `event` records, on the `events` stream. A draw that picks
//! a type which does not apply (not yet its minimum turn, already running, or in an exclusivity
//! group with a running event; EVT-04, EVT-05) is retried, up to [`PICK_TRIES`] draws. A victim
//! event then draws a wizard by lottery on the Astrologer total: bad events weight the total, good
//! events 600 minus the total (EVT-04).
//!
//! Every draw is one `draw_die` on the events stream, so the roll is the same on native and WASM.
//! Nothing is stored here; the running events come in as an input, which stays empty until the
//! running conditions are stored (T-103).

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::Tx;
use mysteries_std::ids::WizardId;

use crate::event_effects::{EndChance, EventEffect};
use crate::events::EVENT_STREAM;

/// Draws a type may take before the check gives no event (EVT-04: up to 5 tries).
pub const PICK_TRIES: u32 = 5;
/// The good-event victim weight is this total minus the wizard's Astrologer total (EVT-04).
pub const GOOD_STRENGTH_BASE: i64 = 600;
/// Largest weight one wizard can carry, so the lottery's sides fit a `u32` for any realistic roster.
pub const MAX_WEIGHT: i64 = 1 << 20;

/// An `event` record as the pick reads it (EVT-01, EVT-04, EVT-05).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EventType {
    /// The record's ID.
    pub id: String,
    /// Relative weight in the type lottery.
    pub weight: u32,
    /// Good events lean toward trailing wizards, bad ones toward the leader.
    pub good: bool,
    /// Whether the event picks a wizard as its victim.
    pub picks_victim: bool,
    /// Events in the same group never run together.
    pub exclusivity_group: Option<String>,
    /// First turn the event may fire on.
    pub minimum_turn: u32,
    /// The effects on the victim, in order (EVT-05).
    pub effects: Vec<EventEffect>,
    /// How a condition ends (EVT-06). `None`: an instant event, which is never stored as running.
    pub end: Option<EndChance>,
}

/// An event that is running when a type is picked: its ID and exclusivity group.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Running {
    /// The running event's record ID.
    pub id: String,
    /// Its exclusivity group, if any.
    pub group: Option<String>,
}

/// Whether `event` may fire on `turn` while `running` events are active (EVT-04, EVT-05). An
/// event already running, or one whose exclusivity group a running event holds, does not apply.
pub fn applies(event: &EventType, turn: u32, running: &[Running]) -> bool {
    if turn < event.minimum_turn {
        return false;
    }
    running.iter().all(|r| {
        let same_event = r.id == event.id;
        let same_group = event
            .exclusivity_group
            .as_ref()
            .is_some_and(|g| r.group.as_ref() == Some(g));
        !same_event && !same_group
    })
}

/// The item of `items` whose cumulative weight covers `roll` (1 to the total weight).
fn choose<T>(items: &[T], weight: impl Fn(&T) -> u64, roll: u64) -> Option<&T> {
    let mut acc = 0u64;
    for item in items {
        let w = weight(item);
        acc = acc.saturating_add(w);
        if w > 0 && roll <= acc {
            return Some(item);
        }
    }
    None
}

/// Picks the event's type (EVT-04): a weighted draw over `types`, retried while the drawn type
/// does not apply, up to [`PICK_TRIES`] draws. `None` when no type applies within the tries, or
/// when no type has a weight. Draws nothing when `types` is empty or all weights are zero.
pub fn pick_type<'a>(
    tx: &mut Tx,
    types: &'a [EventType],
    turn: u32,
    running: &[Running],
) -> Option<&'a EventType> {
    let total: u64 = types.iter().map(|t| u64::from(t.weight)).sum();
    let sides = u32::try_from(total).ok().filter(|s| *s > 0)?;
    for _ in 0..PICK_TRIES {
        let roll = tx.draw_die(EVENT_STREAM, 0, sides);
        let Some(event) = choose(types, |t| u64::from(t.weight), u64::from(roll)) else {
            continue;
        };
        if applies(event, turn, running) {
            return Some(event);
        }
    }
    None
}

/// The victim weight of a wizard whose Astrologer total is `strength` (EVT-04): the total for a
/// bad event, `600 - total` for a good one, never below zero and capped at [`MAX_WEIGHT`].
pub fn victim_weight(good: bool, strength: i64) -> i64 {
    let raw = if good {
        GOOD_STRENGTH_BASE.saturating_sub(strength)
    } else {
        strength
    };
    raw.clamp(0, MAX_WEIGHT)
}

/// Draws a victim by lottery over `candidates` (wizard, Astrologer total), in the order given
/// (ascending wizard ID from the caller). `None` when every weight is zero, so nobody is picked.
pub fn pick_victim(tx: &mut Tx, candidates: &[(WizardId, i64)], good: bool) -> Option<WizardId> {
    let weighted: Vec<(WizardId, u64)> = candidates
        .iter()
        .map(|(w, s)| (*w, victim_weight(good, *s) as u64))
        .collect();
    let total: u64 = weighted.iter().map(|(_, w)| *w).sum();
    let sides = u32::try_from(total).ok().filter(|s| *s > 0)?;
    let roll = tx.draw_die(EVENT_STREAM, 0, sides);
    choose(&weighted, |(_, w)| *w, u64::from(roll)).map(|(w, _)| *w)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn good_events_weight_by_the_gap_to_600() {
        assert_eq!(victim_weight(false, 300), 300);
        assert_eq!(victim_weight(true, 300), 300);
        assert_eq!(victim_weight(true, 700), 0);
        assert_eq!(victim_weight(false, -5), 0);
    }

    #[test]
    fn a_running_event_or_its_group_does_not_apply() {
        let moon = EventType {
            id: String::from("moon-a"),
            weight: 1,
            good: false,
            picks_victim: false,
            exclusivity_group: Some(String::from("moon")),
            minimum_turn: 3,
            effects: Vec::new(),
            end: None,
        };
        assert!(!applies(&moon, 2, &[]), "before its minimum turn");
        assert!(applies(&moon, 3, &[]));
        let other = Running {
            id: String::from("moon-b"),
            group: Some(String::from("moon")),
        };
        assert!(!applies(&moon, 9, &[other]), "its group is held");
        let same = Running {
            id: String::from("moon-a"),
            group: None,
        };
        assert!(!applies(&moon, 9, &[same]), "it is already running");
    }

    #[test]
    fn choose_walks_the_cumulative_weights() {
        let items = [(1u8, 2u64), (2, 0), (3, 5)];
        assert_eq!(choose(&items, |i| i.1, 1).map(|i| i.0), Some(1));
        assert_eq!(choose(&items, |i| i.1, 2).map(|i| i.0), Some(1));
        assert_eq!(choose(&items, |i| i.1, 3).map(|i| i.0), Some(3));
        assert_eq!(choose(&items, |i| i.1, 7).map(|i| i.0), Some(3));
    }
}
