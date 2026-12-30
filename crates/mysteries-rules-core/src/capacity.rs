//! Unit table capacity (T-073; SYS-06; design).
//!
//! The unit table holds at most `unitTableLimit` units. A new unit is refused once the table
//! already holds more units than the refusal threshold of its owner's rule profile: `unitRefuseHuman`
//! for a human wizard, `unitRefuseAi` for an AI wizard and for units with no owner (neutral). The
//! numbers come from `ruleConstants`; nothing is stored in state.

use alloc::collections::BTreeMap;
use alloc::string::String;

use mysteries_core::state::RuleProfile;

use crate::city::MissingConstant;

/// The unit table's limit and the two refusal thresholds, from `ruleConstants`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UnitCapacity {
    /// The most units the table holds (`unitTableLimit`).
    pub table_limit: usize,
    /// A human wizard's unit is refused while more units than this are held (`unitRefuseHuman`).
    pub refuse_human: usize,
    /// An AI wizard's or a neutral unit is refused while more units than this are held
    /// (`unitRefuseAi`).
    pub refuse_ai: usize,
}

impl UnitCapacity {
    /// Reads the three keys. A missing or negative key is an error, never a default.
    pub fn from_values(values: &BTreeMap<String, i64>) -> Result<UnitCapacity, MissingConstant> {
        let get = |key: &'static str| {
            values
                .get(key)
                .copied()
                .and_then(|v| usize::try_from(v).ok())
                .ok_or(MissingConstant(key))
        };
        Ok(UnitCapacity {
            table_limit: get("unitTableLimit")?,
            refuse_human: get("unitRefuseHuman")?,
            refuse_ai: get("unitRefuseAi")?,
        })
    }

    /// Whether a new unit may join a table that holds `units_held` units, for an owner with
    /// `profile` (`None` for a unit with no owner, which counts as neutral and so as AI).
    /// The count is taken before the unit is created (design, standard `core rule`).
    pub fn admits(&self, units_held: usize, profile: Option<RuleProfile>) -> bool {
        if units_held >= self.table_limit {
            return false;
        }
        let threshold = match profile {
            Some(RuleProfile::Human) => self.refuse_human,
            Some(RuleProfile::Ai) | None => self.refuse_ai,
        };
        units_held <= threshold
    }

    /// Whether an exempt creator (a lair guardian, a unit made in combat, a Demon Lord's demon)
    /// may add a unit to a table of `units_held` units. Only the table limit applies.
    pub fn admits_exempt(&self, units_held: usize) -> bool {
        units_held < self.table_limit
    }

    /// Whether a city's unit build may complete at all: standard tries the unit only while
    /// `count + 1 < table_limit`. At or above that, the build switches to Trade Goods.
    pub fn has_build_room(&self, units_held: usize) -> bool {
        units_held + 1 < self.table_limit
    }
}
