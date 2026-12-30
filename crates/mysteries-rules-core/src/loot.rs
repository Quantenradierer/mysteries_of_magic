//! The Core conquest loot constants (T-087a, DIP-10). The numbers come from
//! `data/core-content`; the core applies them on a fortress capture (`mysteries_core::conquest`).

use alloc::collections::BTreeMap;
use alloc::string::String;

use mysteries_core::ruleset::LootRules;

/// A `ruleConstants` key the loot rules need and the table lacks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MissingLootConstant(pub &'static str);

/// Reads the loot numbers (`loot.*`) from the caller's `ruleConstants` table. The ruleset's `loot`
/// is set from the result by the caller.
pub fn loot_rules_from_values(
    values: &BTreeMap<String, i64>,
) -> Result<LootRules, MissingLootConstant> {
    let get = |key: &'static str| values.get(key).copied().ok_or(MissingLootConstant(key));
    Ok(LootRules {
        mana_share_pct: get("loot.manaSharePct")?,
        gold_share_pct: get("loot.goldSharePct")?,
        spells_max: get("loot.spellsMax")?,
        fame: get("loot.fame")?,
    })
}
