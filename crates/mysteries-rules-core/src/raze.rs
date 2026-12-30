//! The AI's raze decision (standard; T-072a, design).
//!
//! The score adds the personality's term, a term for few survivors, and floors a Chaotic score at
//! 10. The AI razes when `Random(100) <= score`. A neutral-owned city is never razed by the AI. The
//! numbers come from the caller's table, which the AI profile content supplies (T-126b); none is
//! hard-coded here.

use mysteries_core::tx::Tx;
use mysteries_std::ids::{CityId, WizardId};

/// The AI personalities that have a raze term (standard's core set).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Personality {
    Maniacal,
    Ruthless,
    Aggressive,
    Chaotic,
    Lawful,
    Peaceful,
}

impl Personality {
    /// Parses a wizard's stored personality key (`"maniacal"`, `"lawful"`, ...).
    pub fn from_key(key: &str) -> Option<Self> {
        match key {
            "maniacal" => Some(Self::Maniacal),
            "ruthless" => Some(Self::Ruthless),
            "aggressive" => Some(Self::Aggressive),
            "chaotic" => Some(Self::Chaotic),
            "lawful" => Some(Self::Lawful),
            "peaceful" => Some(Self::Peaceful),
            _ => None,
        }
    }
}

/// The modifiers of the raze score. Set from content.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct RazeTable {
    pub maniacal: i64,
    pub ruthless: i64,
    pub aggressive: i64,
    pub chaotic: i64,
    pub peaceful: i64,
    /// Lawful, when the hidden relation with the owner is not zero.
    pub lawful_related: i64,
    /// Lawful, when the hidden relation with the owner is zero.
    pub lawful_unrelated: i64,
    /// Added when the attacker has fewer than `few_survivors` units standing.
    pub few: i64,
    pub few_survivors: u32,
    /// A Chaotic score is raised to at least this.
    pub chaotic_floor: i64,
}

/// What the decision reads about the attack.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RazeCase {
    pub personality: Personality,
    pub hidden_relation: i64,
    pub survivors: u32,
}

/// The raze score of a case (standard).
pub fn raze_score(table: &RazeTable, case: &RazeCase) -> i64 {
    let mut score = match case.personality {
        Personality::Maniacal => table.maniacal,
        Personality::Ruthless => table.ruthless,
        Personality::Aggressive => table.aggressive,
        Personality::Chaotic => table.chaotic,
        Personality::Peaceful => table.peaceful,
        Personality::Lawful if case.hidden_relation != 0 => table.lawful_related,
        Personality::Lawful => table.lawful_unrelated,
    };
    if case.survivors < table.few_survivors {
        score += table.few;
    }
    if case.personality == Personality::Chaotic {
        score = score.max(table.chaotic_floor);
    }
    score
}

/// Pure form of [`ai_razes`] using the caller's die (the AI's own stream; architecture §8, T-100b).
/// Neutral cities (`owner.is_none()`) are never razed; otherwise razes when
/// `draw(100) <= raze_score(table, case)`.
pub fn ai_razes_with(
    owner: Option<WizardId>,
    table: &RazeTable,
    case: &RazeCase,
    draw: &mut dyn FnMut(u32) -> u32,
) -> bool {
    if owner.is_none() {
        return false;
    }
    let roll = draw(100);
    i64::from(roll) <= raze_score(table, case)
}

/// Whether the AI razes the city: never for a neutral owner, else `Random(100) <= score`, drawn on
/// the `raze` stream keyed by the city.
pub fn ai_razes(
    tx: &mut Tx,
    city: CityId,
    owner: Option<WizardId>,
    table: &RazeTable,
    case: &RazeCase,
) -> bool {
    ai_razes_with(owner, table, case, &mut |sides| {
        tx.draw_die("raze", u64::from(city.0), sides)
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    // The core numbers, as standard has them (test data only).
    const CORE: RazeTable = RazeTable {
        maniacal: 25,
        ruthless: 10,
        aggressive: 0,
        chaotic: 0,
        peaceful: -200,
        lawful_related: 25,
        lawful_unrelated: -200,
        few: 10,
        few_survivors: 3,
        chaotic_floor: 10,
    };

    fn case(personality: Personality, hidden: i64, survivors: u32) -> RazeCase {
        RazeCase {
            personality,
            hidden_relation: hidden,
            survivors,
        }
    }

    #[test]
    fn personality_terms_and_the_few_survivors_term() {
        assert_eq!(raze_score(&CORE, &case(Personality::Maniacal, 0, 5)), 25);
        assert_eq!(raze_score(&CORE, &case(Personality::Ruthless, 0, 5)), 10);
        assert_eq!(
            raze_score(&CORE, &case(Personality::Peaceful, 0, 5)),
            -200
        );
        assert_eq!(raze_score(&CORE, &case(Personality::Maniacal, 0, 2)), 35);
    }

    #[test]
    fn lawful_depends_on_the_hidden_relation() {
        assert_eq!(raze_score(&CORE, &case(Personality::Lawful, 3, 5)), 25);
        assert_eq!(raze_score(&CORE, &case(Personality::Lawful, 0, 5)), -200);
    }

    #[test]
    fn chaotic_is_floored_at_ten() {
        assert_eq!(raze_score(&CORE, &case(Personality::Chaotic, 0, 5)), 10);
    }
}
