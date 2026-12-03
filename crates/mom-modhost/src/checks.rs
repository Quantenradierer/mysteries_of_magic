//! Reference checks, building prerequisite cycles and expression compilation over the records
//! `build_content` returns, then the freeze into an immutable `Rules` value (architecture §6,
//! "Loading is one pipeline"; ADR-0360). No I/O: nothing here reads a file.
//!
//! Checks run in a fixed order (references, cycles, expressions), each in interned index order,
//! so the first error is the same for permuted mod inputs.

use alloc::collections::BTreeSet;
use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use mom_rules::expr::{Expr, Field, Ty};
use mom_rules::Rules;

use crate::content::Record;
use crate::error::ModError;
use crate::records::{Content, Entry};

/// Fields a building `condition` may read. Neutral test fields until ADR-0004 is accepted.
pub const BUILDING_CONTEXT: &[Field<'static>] = &[
    Field {
        path: "site.level",
        ty: Ty::Int,
    },
    Field {
        path: "site.ready",
        ty: Ty::Bool,
    },
];

/// The schema an expression field of a record kind compiles against (ADR-0201).
pub fn context_schema(kind: &str) -> &'static [Field<'static>] {
    match kind {
        "building" => BUILDING_CONTEXT,
        _ => &[],
    }
}

/// Content after the checks, with its expressions compiled and stored in `rules`.
#[derive(Debug, PartialEq)]
pub struct Frozen {
    content: Content,
    rules: Rules,
}

impl Frozen {
    pub fn content(&self) -> &Content {
        &self.content
    }

    pub fn rules(&self) -> &Rules {
        &self.rules
    }
}

/// Run every check on `content` without freezing it.
pub fn check(content: &Content) -> Result<(), ModError> {
    check_references(content)?;
    check_cycles(content)?;
    for entry in content.entries() {
        compile_condition(entry)?;
    }
    Ok(())
}

/// Check, compile the expressions into a `Rules` value and return both.
/// Expressions are keyed `<ID>#condition`.
pub fn freeze(content: Content) -> Result<Frozen, ModError> {
    check(&content)?;
    let mut rules = Rules::new();
    for entry in content.entries() {
        if let Some(expr) = compile_condition(entry)? {
            let key = format!("{}#condition", entry.record.id());
            rules.define_expr(&key, expr);
        }
    }
    Ok(Frozen { content, rules })
}

/// The IDs a record names: the field (relative to the record), the ID and the kind it must be.
pub(crate) fn references(record: &Record) -> Vec<(String, &str, &'static str)> {
    match record {
        Record::Unit(unit) => alloc::vec![("race".into(), unit.race.as_str(), "race")],
        Record::Building(building) => building
            .requires
            .iter()
            .enumerate()
            .map(|(i, id)| (format!("requires[{i}]"), id.as_str(), "building"))
            .collect(),
        _ => Vec::new(),
    }
}

fn check_references(content: &Content) -> Result<(), ModError> {
    for entry in content.entries() {
        for (field, target, want) in references(&entry.record) {
            let reason = match content.get(target) {
                None => format!("unknown ID {target:?}"),
                Some(found) if found.record.kind() != want => {
                    format!("{target:?} is not a {want} ID")
                }
                Some(_) => continue,
            };
            return Err(record_error(entry, &field, reason));
        }
    }
    Ok(())
}

/// Depth-first search over building prerequisites. A back edge reports the IDs from the repeated
/// one to the end of the search stack.
fn check_cycles(content: &Content) -> Result<(), ModError> {
    let mut done = BTreeSet::new();
    for entry in content.entries() {
        if matches!(entry.record, Record::Building(_)) {
            visit(content, entry.record.id(), &mut Vec::new(), &mut done)?;
        }
    }
    Ok(())
}

fn visit<'a>(
    content: &'a Content,
    id: &'a str,
    stack: &mut Vec<&'a str>,
    done: &mut BTreeSet<&'a str>,
) -> Result<(), ModError> {
    if done.contains(id) {
        return Ok(());
    }
    if let Some(at) = stack.iter().position(|seen| *seen == id) {
        let ids = stack[at..].iter().map(|s| String::from(*s)).collect();
        return Err(ModError::BuildingCycle { ids });
    }
    stack.push(id);
    if let Some(Entry {
        record: Record::Building(building),
        ..
    }) = content.get(id)
    {
        for next in &building.requires {
            visit(content, next, stack, done)?;
        }
    }
    stack.pop();
    done.insert(id);
    Ok(())
}

/// Compile a record's condition against its kind's schema. `None` when the record has none.
fn compile_condition(entry: &Entry) -> Result<Option<Expr>, ModError> {
    let source = match &entry.record {
        Record::Building(building) => building.condition.as_deref(),
        _ => None,
    };
    let Some(source) = source else {
        return Ok(None);
    };
    match Expr::compile_cond(source, context_schema(entry.record.kind())) {
        Ok(expr) => Ok(Some(expr)),
        Err(e) => Err(record_error(
            entry,
            "condition",
            format!(
                "bad expression at bytes {}..{}: {:?}",
                e.span.start, e.span.end, e.kind
            ),
        )),
    }
}

/// A `Record` error at `[i].field` in the entry's file.
fn record_error(entry: &Entry, field: &str, reason: String) -> ModError {
    ModError::Record {
        source: entry.source.clone(),
        mod_id: entry.mod_id.clone(),
        file: entry.file.clone(),
        path: format!("[{}].{field}", entry.index),
        reason,
    }
}
