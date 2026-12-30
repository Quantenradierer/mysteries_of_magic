//! T-102: the Random Events switch (EVT-02, EVT-08). Events are on in a new game, and the stored
//! "off" switch holds for the rest of the game. A new game's state is unchanged by the switch's
//! existence, so the golden hashes do not move.

use mysteries_core::options::{random_events_on, set_game_option, OptionValue, RANDOM_EVENTS_OFF};
use mysteries_core::GameState;

#[test]
fn events_are_on_in_a_new_game_and_the_switch_is_absent() {
    let s = GameState::new(7, 20, 20);
    assert!(random_events_on(&s));
    assert!(!s.meta().game_options.contains_key(RANDOM_EVENTS_OFF));
}

#[test]
fn turning_the_switch_off_disables_events_and_on_again_enables_them() {
    let mut s = GameState::new(7, 20, 20);
    set_game_option(&mut s, RANDOM_EVENTS_OFF, OptionValue::Bool(true));
    assert!(!random_events_on(&s));
    set_game_option(&mut s, RANDOM_EVENTS_OFF, OptionValue::Bool(false));
    assert!(random_events_on(&s));
}
