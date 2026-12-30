//! Reference checks, building prerequisite cycles and expression compilation over the records
//! `build_content` returns, then the freeze into an immutable `Rules` value (architecture §6,
//! "Loading is one pipeline"; design). No I/O: nothing here reads a file.
//!
//! Checks run in a fixed order (references, cycles, expressions), each in interned index order,
//! so the first error is the same for permuted mod inputs.

use alloc::collections::BTreeSet;
use alloc::format;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_rules::expr::{Expr, Field, Ty};
use mysteries_rules::Rules;

use crate::content::Record;
use crate::error::ModError;
use crate::records::{Content, Entry};

/// Fields a building `condition` may read. Neutral test fields until design is accepted.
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

/// The schema an expression field of a record kind compiles against.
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
        Record::Unit(unit) => {
            let mut refs = alloc::vec![("race".into(), unit.race.as_str(), "race")];
            refs.extend(list_refs("requires", &unit.requires, "building"));
            refs.extend(list_refs("randomTable", &unit.random_table, "ability"));
            refs.extend(
                unit.requires_books
                    .keys()
                    .map(|id| (format!("requiresBooks.{id}"), id.as_str(), "realm")),
            );
            if let Some(spell) = &unit.battle_spell {
                refs.push(("battleSpell".into(), spell.as_str(), "spell"));
            }
            refs
        }
        Record::Building(building) => {
            let mut refs = list_refs("requires", &building.requires, "building");
            refs.extend(list_refs("races", &building.races, "race"));
            refs.extend(list_refs("denyRaces", &building.deny_races, "race"));
            refs.extend(list_refs(
                "needsTerrain",
                &building.needs_terrain,
                "terrain",
            ));
            refs.extend(list_refs(
                "needsAdjacent",
                &building.needs_adjacent,
                "terrain",
            ));
            refs.extend(list_refs(
                "needsCatchment",
                &building.needs_catchment,
                "terrain",
            ));
            refs.extend(
                building
                    .terrain_food_tenths
                    .keys()
                    .enumerate()
                    .map(|(i, id)| (format!("terrainFoodTenths[{i}]"), id.as_str(), "terrain")),
            );
            refs.extend(list_refs("replaces", &building.replaces, "building"));
            refs
        }
        Record::Realm(realm) => realm
            .exclusive_with
            .iter()
            .enumerate()
            .map(|(i, id)| (format!("exclusiveWith[{i}]"), id.as_str(), "realm"))
            .collect(),
        Record::Spell(spell) => alloc::vec![("realm".into(), spell.realm.as_str(), "realm")],
        Record::WizardPreset(preset) => {
            let mut refs: Vec<(String, &str, &'static str)> = preset
                .books
                .keys()
                .map(|id| (format!("books.{id}"), id.as_str(), "realm"))
                .collect();
            refs.extend(list_refs("wizardTraits", &preset.wizard_traits, "wizardTrait"));
            refs
        }
        Record::Difficulty(d) => {
            let mut refs: Vec<(String, &str, &'static str)> = Vec::new();
            if let Some(start) = &d.ai_start {
                refs.extend(list_refs("aiStart.races", &start.races, "race"));
                refs.extend(list_refs("aiStart.fillRealms", &start.fill_realms, "realm"));
                refs.extend(
                    start
                        .extra_spells
                        .keys()
                        .map(|id| (format!("aiStart.extraSpells.{id}"), id.as_str(), "realm")),
                );
            }
            refs
        }
        Record::AiProfile(profile) => {
            let mut refs: Vec<(String, &str, &'static str)> = Vec::new();
            for (i, p) in profile.personalities.iter().enumerate() {
                refs.extend(p.realm_weights.keys().map(|id| {
                    (
                        format!("personalities[{i}].realmWeights.{id}"),
                        id.as_str(),
                        "realm",
                    )
                }));
                refs.extend(p.wizard_trait_weights.keys().map(|id| {
                    (
                        format!("personalities[{i}].wizard_traitWeights.{id}"),
                        id.as_str(),
                        "wizardTrait",
                    )
                }));
                refs.extend(list_refs(
                    &format!("personalities[{i}].barredRealms"),
                    &p.barred_realms,
                    "realm",
                ));
            }
            if let Some(build) = &profile.build {
                refs.extend(
                    build
                        .categories
                        .keys()
                        .map(|id| (format!("build.categories.{id}"), id.as_str(), "building")),
                );
                refs.extend(list_refs("build.forced", &build.forced, "building"));
                refs.extend(
                    build
                        .trade_goods
                        .iter()
                        .map(|id| ("build.tradeGoods".into(), id.as_str(), "building")),
                );
                refs.extend(
                    build
                        .housing
                        .iter()
                        .map(|id| ("build.housing".into(), id.as_str(), "building")),
                );
                refs.extend(
                    build
                        .city_walls
                        .iter()
                        .map(|id| ("build.cityWalls".into(), id.as_str(), "building")),
                );
            }
            for (i, o) in profile.objectives.iter().enumerate() {
                refs.extend(o.realm_weights.keys().map(|id| {
                    (
                        format!("objectives[{i}].realmWeights.{id}"),
                        id.as_str(),
                        "realm",
                    )
                }));
                refs.extend(o.wizard_trait_weights.keys().map(|id| {
                    (
                        format!("objectives[{i}].wizard_traitWeights.{id}"),
                        id.as_str(),
                        "wizardTrait",
                    )
                }));
            }
            refs
        }
        Record::ItemPower(p) => {
            // `p.realm` is intentionally unchecked here because `data/test-content` names
            // synthetic realm IDs without realm records.
            let mut refs = list_refs("allowedOn", &p.allowed_on, "itemType");
            if let Some(spell) = &p.spell {
                refs.push(("spell".into(), spell.as_str(), "spell"));
            }
            refs
        }
        Record::PrefabItem(p) => {
            let mut refs = alloc::vec![("itemType".into(), p.item_type.as_str(), "itemType")];
            refs.extend(list_refs("powers", &p.powers, "itemPower"));
            refs.extend(
                p.requires_books
                    .keys()
                    .map(|id| (format!("requiresBooks.{id}"), id.as_str(), "realm")),
            );
            if let Some(spell) = &p.spell {
                refs.push(("spell".into(), spell.as_str(), "spell"));
            }
            refs
        }
        _ => Vec::new(),
    }
}

/// The references of one list field of a record: `field[i]`, each ID and the kind it must be.
fn list_refs<'a>(
    field: &str,
    ids: &'a [String],
    want: &'static str,
) -> Vec<(String, &'a str, &'static str)> {
    ids.iter()
        .enumerate()
        .map(|(i, id)| (format!("{field}[{i}]"), id.as_str(), want))
        .collect()
}

/// The category names of an AI profile's `build` block: the eight building categories, then
/// `combatUnit` and `builder` (bump tables only). Mirrors `mysteries_rules_core::ai_build::CATEGORIES`.
const AI_CATEGORIES: [&str; 10] = [
    "projects",
    "gold",
    "religion",
    "research",
    "military",
    "production",
    "food",
    "navy",
    "combatUnit",
    "builder",
];

/// A category name that is not one of the profile's categories, as a record error.
fn check_ai_build(content: &Content) -> Result<(), ModError> {
    for entry in content.entries() {
        let Record::AiProfile(profile) = &entry.record else {
            continue;
        };
        let bad = |field: String, name: &str, buildings_only: bool| {
            let known = AI_CATEGORIES
                .iter()
                .take(if buildings_only { 8 } else { 10 })
                .any(|c| *c == name);
            (!known).then(|| record_error(entry, &field, format!("unknown category {name:?}")))
        };
        if let Some(build) = &profile.build {
            for name in build.base.keys() {
                if let Some(e) = bad(format!("build.base.{name}"), name, true) {
                    return Err(e);
                }
            }
            for (id, name) in &build.categories {
                if let Some(e) = bad(format!("build.categories.{id}"), name, true) {
                    return Err(e);
                }
            }
        }
        for (i, o) in profile.objectives.iter().enumerate() {
            for name in o.build_bumps.keys() {
                if let Some(e) = bad(format!("objectives[{i}].buildBumps.{name}"), name, false) {
                    return Err(e);
                }
            }
            if let Some(split) = &o.split {
                if split.mana + split.research + split.skill != 1000 {
                    return Err(record_error(
                        entry,
                        &format!("objectives[{i}].split"),
                        "the shares must add up to 1000".into(),
                    ));
                }
            }
        }
    }
    Ok(())
}

fn check_references(content: &Content) -> Result<(), ModError> {
    check_ai_build(content)?;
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
