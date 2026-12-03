//! Per-wizard game options (architecture §3, "Settings that change rules"; §6, "Fidelity layer").
//!
//! The registry has the `ruleConstants.options` shape: id, scope, default and kind. Only test
//! content lives here until ADR-0004 is accepted; the data loader arrives with the mod tickets.
//! Values are held in each wizard's state (`Wizard::options`), so they enter the state hash and,
//! later, the ruleset lock. A wizard starts with every registry default when it is created.

use alloc::collections::BTreeMap;
use alloc::string::String;
use serde::{Deserialize, Serialize};

/// The value of one option. Deliberately narrower than `Value`: options are switches and small
/// integers, and carry no floats (architecture §4).
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "OptionValue.d.ts")
)]
pub enum OptionValue {
    Bool(bool),
    Int(i64),
}

/// Which entity an option is held by. `Wizard` values live in `Wizard::options` and change
/// through `SetOption`; `Game` values live in `Meta::game_options` (architecture §9, WLD-08).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OptionScope {
    Wizard,
    Game,
}

/// `deviation` marks remake behaviour 1.31 never had (architecture §6); `option` is any other
/// per-game switch.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OptionKind {
    Option,
    Deviation,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct OptionDef {
    pub id: &'static str,
    pub scope: OptionScope,
    pub kind: OptionKind,
    pub default: OptionValue,
    /// The gate the option applies under (`enabledIf`). It is stored here; rules evaluate it once
    /// the expression language lands (T-014). Nothing evaluates it yet.
    pub enabled_if: Option<&'static str>,
}

/// Game-scoped quirk: terrain changes keep the stored movement-cost layers (WLD-08, ADR-0310).
/// Default off, so the layers stay derived from terrain. Its id is fixed by ADR-0260.
pub const TERRAIN_CHANGE_KEEPS_MOVE_COST: &str = "classic.terrain-change-keeps-move-cost";

/// Test content (ADR-0004) plus the one quirk row named by ADR-0260. The test ids are neutral;
/// no reference-tab name or value appears here.
pub const REGISTRY: &[OptionDef] = &[
    OptionDef {
        id: TERRAIN_CHANGE_KEEPS_MOVE_COST,
        scope: OptionScope::Game,
        kind: OptionKind::Option,
        default: OptionValue::Bool(false),
        enabled_if: None,
    },
    OptionDef {
        id: "test:option/gate",
        scope: OptionScope::Wizard,
        kind: OptionKind::Option,
        default: OptionValue::Bool(false),
        enabled_if: None,
    },
    OptionDef {
        id: "test:option/deviation",
        scope: OptionScope::Wizard,
        kind: OptionKind::Deviation,
        default: OptionValue::Bool(false),
        enabled_if: Some("test:option/gate == true"),
    },
    OptionDef {
        id: "test:option/level",
        scope: OptionScope::Wizard,
        kind: OptionKind::Option,
        default: OptionValue::Int(0),
        enabled_if: None,
    },
];

/// The registry row for `id`, if there is one.
pub fn find(id: &str) -> Option<&'static OptionDef> {
    REGISTRY.iter().find(|def| def.id == id)
}

/// The registry row for `id` if it is wizard-scoped: the only ids `SetOption` may change.
pub fn find_wizard(id: &str) -> Option<&'static OptionDef> {
    find(id).filter(|def| def.scope == OptionScope::Wizard)
}

/// Every option of `scope` at its default: what a new wizard or a new game starts with.
fn defaults_of(scope: OptionScope) -> BTreeMap<String, OptionValue> {
    REGISTRY
        .iter()
        .filter(|def| def.scope == scope)
        .map(|def| (String::from(def.id), def.default.clone()))
        .collect()
}

/// Every wizard-scoped option at its default: what a new wizard starts with.
pub fn wizard_defaults() -> BTreeMap<String, OptionValue> {
    defaults_of(OptionScope::Wizard)
}

/// Every game-scoped option at its default: what a new game's `Meta` starts with.
pub fn game_defaults() -> BTreeMap<String, OptionValue> {
    defaults_of(OptionScope::Game)
}

/// A value has the kind of its default when both are the same variant.
pub fn same_kind(a: &OptionValue, b: &OptionValue) -> bool {
    core::mem::discriminant(a) == core::mem::discriminant(b)
}
