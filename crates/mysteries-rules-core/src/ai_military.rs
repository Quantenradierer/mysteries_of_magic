//! The AI's military thresholds and raze scoring (AI-02, AI-08, DIP-06; T-100, T-100b,
//! T-822a): loaded from the `military` block of an `aiProfile` record via
//! `mysteries_persist::setup::ai_military_profile`. The planner runs in `mysteries-ai`; this crate holds the
//! data so content loads can build it.

use crate::raze::RazeTable;

/// Data thresholds for the AI military planner (T-100, T-100a, T-100b; AI-08, DIP-06).
/// Strength ratios are in percent of defender strength (100 = even odds, 200 = 2x).
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct MilitaryProfile {
    /// Minimum combat units kept in each non-fortress city when not on Jihad.
    pub garrison_min: u32,
    /// Minimum combat units kept in the fortress/capital city when not on Jihad.
    pub capital_garrison_min: u32,
    /// Annoyed: minimum attacker-to-defender strength % to attack an enemy field stack.
    pub annoyed_unit_pct: i64,
    /// Annoyed: minimum attacker-to-defender strength % to attack an enemy city.
    pub annoyed_city_pct: i64,
    /// Warlike: minimum attacker-to-defender strength % to attack enemy units or cities.
    pub warlike_pct: i64,
    /// Jihad: minimum attacker-to-defender strength % to attack enemy units or cities.
    pub jihad_pct: i64,
    /// Maximum Chebyshev distance from an own city to consider an encounter site (T-100a).
    pub site_radius: i64,
    /// Minimum attacker-to-guardian strength % to clear a guarded encounter site (T-100a).
    pub site_clear_pct: i64,
    /// Maximum units assembled into one stack (capped by `ruleset.max_stack`).
    pub max_stack: u8,
    /// Combat retreat threshold % (T-100b): consider retreating when remaining strength is
    /// strictly below this % of the enemy side's remaining strength.
    pub retreat_pct: i64,
    /// Percent chance (0..=100) to retreat when below `retreat_pct` (T-100b).
    pub retreat_chance_pct: i64,
    /// Raze-or-keep scoring table (T-100b, design).
    pub raze: RazeTable,
}
