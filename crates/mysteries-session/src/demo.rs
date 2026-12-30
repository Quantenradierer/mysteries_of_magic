//! The map demo game (T-043, design): a debug game with two fog slots, sight and walking costs,
//! so the map view has fog, vision and moves. The replay fixture's game keeps no fog;
//! this one is for the map view only, and its numbers are neutral test values.

use mysteries_core::ruleset::Ruleset;
use mysteries_core::state::GameState;
use mysteries_core::units::WALKING;
use mysteries_map::MapState;

/// Sight of a unit, in tile steps.
pub const DEMO_VISION_RADIUS: u8 = 2;
/// Half points a unit gets: one plain step.
pub const DEMO_MOVE_POINTS: u16 = 2;
/// Battlefield size in cells: the Core 21 x 22 field, so both sides' twelve
/// deployment slots fit on it.
pub const DEMO_BATTLE_WIDTH: u8 = 21;
/// Battlefield height in cells; see [`DEMO_BATTLE_WIDTH`].
pub const DEMO_BATTLE_HEIGHT: u8 = 22;
/// Base hit and block chance in percent (CMB-22), with a floor of a fifth of it.
pub const DEMO_CHANCE: u8 = 50;
/// Experience per enemy unit killed.
pub const DEMO_XP_PER_KILL: u32 = 10;
const PLAIN: u8 = 0;
const FOREST: u8 = 1;

/// A debug game with two seats' fog slots and the demo ruleset.
pub fn map_demo_state(seed: u64, width: u16, height: u16) -> GameState {
    let mut state = GameState::new_debug(seed, width, height);
    state.map = MapState::with_seats(state.map.planes.clone(), 2).expect("two seats fit");
    let mut ruleset = Ruleset {
        max_stack: 9,
        max_heroes: 6,
        vision_radius: DEMO_VISION_RADIUS,
        move_points: DEMO_MOVE_POINTS,
        battle_width: DEMO_BATTLE_WIDTH,
        battle_height: DEMO_BATTLE_HEIGHT,
        combat_base_chance: DEMO_CHANCE,
        combat_min_chance: DEMO_CHANCE / 5,
        xp_per_kill: DEMO_XP_PER_KILL,
        xp_normal_cap: None,
        xp_hero_cap: None,
        ..Default::default()
    };
    ruleset.move_costs.set(WALKING, PLAIN, 2);
    ruleset.move_costs.set(WALKING, FOREST, 4);
    *state.ruleset_mut() = ruleset;
    state
}
