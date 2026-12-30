//! The AI's research, casting and initiative data (AI-02, DIP-04, DIP-06; T-101, T-101a): the
//! `magic` and `initiative` blocks of the `aiProfile` record joined with the spell records, read
//! by `mysteries_persist::setup::ai_magic_profile`. The planner runs in `mysteries-ai`; this crate holds the
//! data so the content loader can build it. A default profile researches by cost, casts nothing,
//! declines offers and proposes nothing.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;

/// What the AI reads to research, cast, hire and propose. Spell tables are keyed by spell record ID.
#[derive(Clone, Debug, Default, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct MagicProfile {
    /// Position of the spell's category in the research list (0 first); unlisted spells are absent.
    pub research_rank: BTreeMap<String, u32>,
    /// Mana to research, for tie-breaks (cheapest first).
    pub research_cost: BTreeMap<String, i64>,
    /// Position of the spell's category in the cast list; unlisted spells are absent.
    pub cast_rank: BTreeMap<String, u32>,
    /// Position of the spell's category in the curse list.
    pub curse_rank: BTreeMap<String, u32>,
    /// Overland mana cost; a spell with none is not cast.
    pub cast_cost: BTreeMap<String, i64>,
    /// The spell's target rule text (`TargetRule::text`), when it has one.
    pub targets: BTreeMap<String, String>,
    /// Spells whose category is cast at most once.
    pub once: BTreeSet<String>,
    /// The lowest hostility level at which a curse is cast.
    pub curse_hostility: u8,
    /// Maximum turns an overland cast may take against current mana + skill (0 defaults to 10).
    #[serde(default)]
    pub max_cast_turns: u32,
    /// A hero is hired when its fee is at most this percent of gold.
    pub hero_gold_pct: i64,
    pub mercenary_min_turn: u32,
    pub mercenary_gold_divisor: i64,
    /// A merchant item offer is bought when its price is at most this percent of gold (0 declines).
    #[serde(default)]
    pub merchant_gold_pct: i64,
    /// Turns between proposals to one human; 0 proposes nothing.
    pub proposal_cooldown: u32,
    pub proposal_margin: i64,
}

/// Whether a spell `category` belongs to the listed `name`: equal, or `name` followed by a
/// parenthesised note (`overland instant (terrain)` is an `overland instant`).
pub fn category_matches(category: &str, name: &str) -> bool {
    category == name
        || category
            .strip_prefix(name)
            .is_some_and(|rest| rest.starts_with(" ("))
}

/// The position of the first listed name that `category` belongs to.
pub fn category_rank(category: &str, list: &[String]) -> Option<u32> {
    list.iter()
        .position(|name| category_matches(category, name))
        .and_then(|i| u32::try_from(i).ok())
}
