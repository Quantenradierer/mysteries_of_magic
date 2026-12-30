//! Magic node rules from content (T-062; WLD-12 to WLD-15; design to design). The numbers
//! come from the `core:ruleConstants/nodes` record; the kind and component keys are this
//! crate's own (`site_mapgen`). The melding unit records are the caller's (the unit records).

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::{String, ToString};

use mysteries_core::ruleset::NodeRules;

use crate::city::MissingConstant;
use crate::site_mapgen::{KIND_KEY, POWER_KEY};

/// The node kind's ID in the core content (the `site` record).
pub const NODE_KIND: &str = "core:site/node";

/// Builds the core's node rules. `constants` is the `ruleConstants/nodes` values; `melders` are
/// the unit records with the Meld grant and `guardians` the ones a rival must beat on the die.
pub fn node_rules(
    constants: &BTreeMap<String, i64>,
    melders: BTreeSet<String>,
    guardians: BTreeSet<String>,
) -> Result<NodeRules, MissingConstant> {
    let get = |key: &'static str| constants.get(key).copied().ok_or(MissingConstant(key));
    let sides = u32::try_from(get("guardianMeldSides")?)
        .map_err(|_| MissingConstant("guardianMeldSides"))?;
    Ok(NodeRules {
        kind_key: KIND_KEY.to_string(),
        kind: NODE_KIND.to_string(),
        power_key: POWER_KEY.to_string(),
        warp_drain: get("warpDrain")?,
        melders,
        guardians,
        guardian_sides: sides,
    })
}
