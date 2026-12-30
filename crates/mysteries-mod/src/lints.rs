//! Balance lints. Warnings only: they never change the exit code (architecture §6).
//! Each warning names the mod, file and record ID. Records carry no file position after interning,
//! so a JSON path is not available here; load errors (in `mysteries-modhost`) do carry one.

use mysteries_modhost::{Content, Record};

/// Lint every record in load order. Output order follows the interned index, so it is deterministic.
pub fn lint(content: &Content) -> Vec<String> {
    let mut out = Vec::new();
    for entry in content.entries() {
        let Record::Unit(unit) = &entry.record else {
            continue;
        };
        let at = format!("mod {}, {}, unit {}", entry.mod_id, entry.file, unit.id);
        if unit.cost == 0 && unit.upkeep_gold.unwrap_or(0) > 0 {
            out.push(format!(
                "{at}: balance: costs 0 to hire but pays gold upkeep"
            ));
        }
    }
    out
}
