//! Per-wizard game options (architecture §3, "Settings that change rules").
//!
//! The registry has the `ruleConstants.options` shape: id, scope, default and kind. Only test
//! content lives here until design is accepted; the data loader arrives with the mod tickets.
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

/// `deviation` marks optional rule variations (architecture §6); `option` is any other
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

/// The wizard's tax rate in half gold (ECO-02), set by `WizardSetTax`. Not in the registry: only
/// that command may change it, and only to a step the ruleset lists.
pub const TAX_RATE: &str = "core:option/tax-rate";

/// The wizard's chosen banner palette index (SET-14, T-930), written at setup by `SetStartingTraits`.
pub const WIZARD_BANNER: &str = "core:wizard/banner";

/// The objective an AI wizard rolled at setup (AI-01, AI-06, T-097, design): the position in its
/// AI profile's objective list, a wizard option written only by `SetAiProfile`. Absent means none.
/// Not a registry row, so `wizard_defaults` writes nothing and human wizards keep their bytes.
pub const AI_OBJECTIVE: &str = "core:ai/objective";

/// The wizard's Grand Vizier switch (CTY-14, T-099a): on, the grandVizier phase picks production for
/// each of the wizard's cities that has none. A wizard option written only by
/// `WizardSetAutoProduction`, absent means off. Not a registry row, so `wizard_defaults` writes
/// nothing and every saved wizard keeps its bytes.
pub const AUTO_PRODUCTION: &str = "core:ai/auto-production";

/// The wizard's Raze City setting (SYS-02, CTY-18, design): on, a captured city asks whether to
/// raze it; off, the attacker occupies it.
pub const RAZE_CITY: &str = "core:option/raze-city";

/// The wizard's Strategic Combat Only setting (CMB-02, SYS-02): on, every battle of the wizard
/// resolves by the strategic formula (CMB-30). A wizard option changed by `SetOption`; absent means
/// off. Not a registry row, so `wizard_defaults` writes nothing and every saved wizard keeps its
/// bytes (`find_wizard` knows it through `HIDDEN_WIZARD`).
pub const STRATEGIC_ONLY: &str = "core:option/strategic-combat-only";

/// Wizard options `SetOption` accepts that are not registry rows (see `STRATEGIC_ONLY`).
const HIDDEN_WIZARD: &[OptionDef] = &[OptionDef {
    id: STRATEGIC_ONLY,
    scope: OptionScope::Wizard,
    kind: OptionKind::Option,
    default: OptionValue::Bool(false),
    enabled_if: None,
}];

/// Game-scoped Random Events switch, stored as "off" (EVT-08, SYS-02). Absent means on, so a new
/// game's `Meta` is unchanged and its hashes stay put; `true` turns events off for the rest of the
/// game. Not a registry row, for the same reason as `DISPEL_CORE` (`game_defaults` would write it).
pub const RANDOM_EVENTS_OFF: &str = "core.random-events-off";

/// Whether random events may fire in this game (EVT-08): true unless `RANDOM_EVENTS_OFF` is set.
pub fn random_events_on(s: &crate::GameState) -> bool {
    !matches!(
        s.meta().game_options.get(RANDOM_EVENTS_OFF),
        Some(OptionValue::Bool(true))
    )
}

/// Game-scoped Fog of War switch, stored as "off". Absent means on, so existing saves and
/// golden hashes stay unchanged; `true` reveals the entire map for all seats.
pub const FOG_OF_WAR_OFF: &str = "core.fog-of-war-off";

/// Whether fog of war hides unexplored tiles: true unless `FOG_OF_WAR_OFF` is set.
pub fn fog_of_war_on(s: &crate::GameState) -> bool {
    !matches!(
        s.meta().game_options.get(FOG_OF_WAR_OFF),
        Some(OptionValue::Bool(true))
    )
}

/// Setup only (T-131b): sets game-scoped option `id` on `s` before play starts. Rules read it
/// through the registry. It is not a command: it runs before the game's log starts.
pub fn set_game_option(s: &mut crate::GameState, id: &str, value: OptionValue) {
    let mut tx = crate::tx::Tx::new(s);
    let mut map = tx.state().meta().game_options.clone();
    map.insert(id.into(), value);
    crate::state::MetaWriter::new(&mut tx, ()).set_game_options(map);
    tx.commit();
}

/// Test content plus the one option row named by design. The test ids are neutral;
/// no reference-tab name or value appears here.
pub const REGISTRY: &[OptionDef] = &[
    OptionDef {
        id: RAZE_CITY,
        scope: OptionScope::Wizard,
        kind: OptionKind::Option,
        default: OptionValue::Bool(true),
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

/// The game-scoped switch `id`: the stored value, else the registry default (false if unknown).
pub fn game_bool(s: &crate::GameState, id: &str) -> bool {
    let value = s
        .meta()
        .game_options
        .get(id)
        .or_else(|| find(id).map(|def| &def.default));
    matches!(value, Some(OptionValue::Bool(true)))
}

/// The registry row for `id`, if there is one.
pub fn find(id: &str) -> Option<&'static OptionDef> {
    REGISTRY.iter().find(|def| def.id == id)
}

/// The registry row for `id` if it is wizard-scoped: the only ids `SetOption` may change.
pub fn find_wizard(id: &str) -> Option<&'static OptionDef> {
    find(id)
        .or_else(|| HIDDEN_WIZARD.iter().find(|def| def.id == id))
        .filter(|def| def.scope == OptionScope::Wizard)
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
