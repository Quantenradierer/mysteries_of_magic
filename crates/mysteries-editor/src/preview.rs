//! Preview of a unit's final stats: the record after the patches, read through the same stat
//! contexts the battle uses, with the explain trace of each stat.

use mysteries_modhost::{build_content, freeze};
use mysteries_rules::{Explanation, Rules};
use mysteries_rules_core::combat::{
    defence_ctx, define_combat_stats, melee_attack_ctx, UNIT_DEFENCE, UNIT_MELEE,
};
use serde::Serialize;

use crate::validate::load_patched;
use crate::Source;

/// One stat of the preview: its whole points and the trace behind them.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct StatPreview {
    /// The stat's name: `melee` or `defence`.
    pub stat: String,
    /// The final value in whole points.
    pub points: i64,
    /// The trace: base, each modifier with its label key, rounding and clamp. Numbers are fixed
    /// point at `scale`.
    pub explanation: Explanation,
}

/// A unit's final stats as the battle reads them from the record with no weapon grade, level or
/// enchantment on it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct UnitPreview {
    pub unit: String,
    /// Whether the record has a `combat` block; a unit without one has no battle stats.
    pub combat: bool,
    pub figures: u8,
    pub hits: u8,
    pub stats: Vec<StatPreview>,
}

fn byte(row: &serde_json::Value, key: &str, default: u8) -> u8 {
    row.get(key)
        .and_then(serde_json::Value::as_u64)
        .and_then(|v| u8::try_from(v).ok())
        .unwrap_or(default)
}

/// The preview of unit `unit` in the merged records of the project. Fails with the loader's
/// message when the mods do not validate or the unit does not exist.
pub fn preview_unit(sources: &[Source], unit: &str) -> Result<UnitPreview, String> {
    let (mods, _) = load_patched(sources).map_err(|e| e.to_string())?;
    let content = build_content(&mods).map_err(|e| e.to_string())?;
    freeze(content).map_err(|e| e.to_string())?;
    let row = mods
        .iter()
        .flat_map(|m| m.content.iter())
        .filter_map(|f| f.value.as_array())
        .flatten()
        .find(|r| {
            r.get("kind").and_then(|k| k.as_str()) == Some("unit")
                && r.get("id").and_then(|i| i.as_str()) == Some(unit)
        })
        .ok_or_else(|| format!("no unit {unit}"))?;
    let combat = row.get("combat");
    let (figures, hits, melee, defence) = match combat {
        Some(c) => (
            byte(c, "figures", 1),
            byte(c, "hits", 1),
            byte(c, "melee", 0),
            byte(c, "defence", 0),
        ),
        None => (1, 1, 0, 0),
    };
    let mut rules = Rules::new();
    define_combat_stats(&mut rules, 0).map_err(|e| format!("{e:?}"))?;
    let stat = |name: &str, id, ctx| {
        let explanation = rules.explain(id, &ctx);
        StatPreview {
            stat: name.to_string(),
            points: explanation.value / 10i64.pow(u32::from(explanation.scale)),
            explanation,
        }
    };
    Ok(UnitPreview {
        unit: unit.to_string(),
        combat: combat.is_some(),
        figures,
        hits,
        stats: vec![
            stat("melee", UNIT_MELEE, melee_attack_ctx(melee, None, 0)),
            stat("defence", UNIT_DEFENCE, defence_ctx(defence, None, 0)),
        ],
    })
}
