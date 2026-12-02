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

/// Which entity an option is held by. Only wizards exist so far.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum OptionScope {
    Wizard,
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

/// Test content (ADR-0004). The ids are neutral; no reference-tab name or value appears here.
pub const REGISTRY: &[OptionDef] = &[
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

/// Every wizard-scoped option at its default: what a new wizard starts with.
pub fn wizard_defaults() -> BTreeMap<String, OptionValue> {
    REGISTRY
        .iter()
        .filter(|def| def.scope == OptionScope::Wizard)
        .map(|def| (String::from(def.id), def.default.clone()))
        .collect()
}

/// A value has the kind of its default when both are the same variant.
pub fn same_kind(a: &OptionValue, b: &OptionValue) -> bool {
    core::mem::discriminant(a) == core::mem::discriminant(b)
}
