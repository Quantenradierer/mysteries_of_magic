//! Turn-pipeline phases (architecture §7, "Core turn pipeline"). The host runs each phase of the
//! pipeline as one `SysPhase`: the rule function registered under the command's `rule` name runs
//! once, in one transaction, and the phase raises `phase.<name>` for everyone. The pipeline's order
//! is host data (`mysteries-session`). The rule functions are registered by name: the core
//! registers only its own test rules; `mysteries-rules-core` registers the base ruleset.

use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::fmt;

use mysteries_std::ids::{DecisionId, WizardId};

use crate::handler::CommandHandler;
use crate::state::{GameState, MetaWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};

/// The events a phase raised, with their visibility (T-034).
pub type PhaseEvents = Vec<(EventKind, Visibility)>;

/// A phase rule: writes through `Tx`; an error rolls the phase back. A rule may be a closure over
/// content the caller loaded, so it is shared and thread-safe.
pub type PhaseRule = Arc<dyn Fn(&mut Tx) -> Result<PhaseEvents, Reject> + Send + Sync>;

/// A spell's effect, run when the cast completes (T-660): `None` for an untargeted spell at the
/// phase that completes it, `Some(option)` with the seat's answer when a targeted cast resumes.
/// It writes through `Tx`; an error rolls the cast back.
pub type SpellEffect =
    Arc<dyn Fn(&mut Tx, WizardId, Option<&str>) -> Result<(), Reject> + Send + Sync>;

/// Read-only target validity predicate for a targeted overland spell, registered alongside
/// [`SpellEffect`] so UI/AI queries can tell whether `option` is a legal target without mutating
/// state.
pub type SpellTargetCheck = Arc<dyn Fn(&GameState, WizardId, &str) -> bool + Send + Sync>;

/// A decision kind's continuation, registered by a rule crate (T-079): resumes the rule with the
/// chosen option. The decision row is still stored while it runs, so it reads its components by
/// ID. It writes through `Tx`; an error rolls the `Decide` back.
pub type DecisionRule =
    Arc<dyn Fn(&mut Tx, DecisionId, &str) -> Result<PhaseEvents, Reject> + Send + Sync>;

/// Rule functions by name. This is runtime wiring, not game state: it is not saved and not
/// hashed. A state loaded from a snapshot starts with the core defaults, so the
/// loader registers the rest again.
#[derive(Clone)]
pub struct PhaseRules {
    rules: Vec<(String, PhaseRule)>,
    spell_effects: Vec<(String, SpellEffect)>,
    spell_target_checks: Vec<(String, SpellTargetCheck)>,
    decision_rules: Vec<(String, DecisionRule)>,
    diplo_hooks: DiploHooks,
}

/// Hook type for threat gold payment ().
pub type PayAfterThreatFn = fn(&mut Tx, WizardId, WizardId, i64) -> Result<i64, Reject>;
/// Hook type checking whether a wizard may learn a spell (researchable, no exclusive realm).
pub type SpellReceivableFn = Arc<dyn Fn(&GameState, WizardId, &str) -> bool + Send + Sync>;

/// The rule hooks the diplomacy offers call (T-822b, design). Wiring, not state: the core
/// crate registers them. An offer whose hook is missing refuses with `NoDiploRules`.
#[derive(Clone, Default)]
pub struct DiploHooks {
    ///: whether the AI takes a listed exchange, from `(state, listed, roll_passes)`.
    pub exchange_accepted: Option<fn(&GameState, bool, bool) -> bool>,
    ///: `(tx, payer, receiver, gold)`; returns the gold the receiver got.
    pub pay_after_threat: Option<PayAfterThreatFn>,
    /// Whether `wizard` may learn the spell: researchable, and no book of an exclusive realm.
    pub spell_receivable: Option<SpellReceivableFn>,
}

impl Default for PhaseRules {
    /// The core's own test rules. The base ruleset is added with `mysteries_rules_core::install`.
    fn default() -> Self {
        let mut rules = Self {
            rules: Vec::new(),
            spell_effects: Vec::new(),
            spell_target_checks: Vec::new(),
            decision_rules: Vec::new(),
            diplo_hooks: DiploHooks::default(),
        };
        rules.register("test:noop", noop);
        rules.register("test:counter", counter);
        rules
    }
}

impl PhaseRules {
    /// Registers `rule` under `name`. Returns `false`, and keeps the first rule, if the name is
    /// taken.
    pub fn register<F>(&mut self, name: &str, rule: F) -> bool
    where
        F: Fn(&mut Tx) -> Result<(), Reject> + Send + Sync + 'static,
    {
        self.register_events(name, move |tx| rule(tx).map(|()| Vec::new()))
    }

    /// Registers a rule that raises events. The events are logged with the phase's own
    /// `PhaseRaised` (T-034).
    pub fn register_events<F>(&mut self, name: &str, rule: F) -> bool
    where
        F: Fn(&mut Tx) -> Result<PhaseEvents, Reject> + Send + Sync + 'static,
    {
        if self.get(name).is_some() {
            return false;
        }
        self.rules.push((name.into(), Arc::new(rule)));
        true
    }

    pub fn get(&self, name: &str) -> Option<PhaseRule> {
        self.rules
            .iter()
            .find(|(n, _)| n == name)
            .map(|(_, rule)| Arc::clone(rule))
    }

    /// The registered names, in registration order.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.rules.iter().map(|(n, _)| n.as_str())
    }

    /// Registers the effect of the spell `spell` (T-660). Returns `false`, and keeps the first,
    /// if the spell already has one.
    pub fn register_spell_effect<F>(&mut self, spell: &str, effect: F) -> bool
    where
        F: Fn(&mut Tx, WizardId, Option<&str>) -> Result<(), Reject> + Send + Sync + 'static,
    {
        if self.spell_effect(spell).is_some() {
            return false;
        }
        self.spell_effects.push((spell.into(), Arc::new(effect)));
        true
    }

    /// The effect registered for `spell`, if any.
    pub fn spell_effect(&self, spell: &str) -> Option<SpellEffect> {
        self.spell_effects
            .iter()
            .find(|(n, _)| n == spell)
            .map(|(_, effect)| Arc::clone(effect))
    }

    /// Registers a read-only target validity predicate for `spell`. Returns `false`, and keeps
    /// the first, if the spell already has one.
    pub fn register_spell_target_check<F>(&mut self, spell: &str, check: F) -> bool
    where
        F: Fn(&GameState, WizardId, &str) -> bool + Send + Sync + 'static,
    {
        if self.spell_target_check(spell).is_some() {
            return false;
        }
        self.spell_target_checks
            .push((spell.into(), Arc::new(check)));
        true
    }

    /// The target validity predicate registered for `spell`, if any.
    pub fn spell_target_check(&self, spell: &str) -> Option<SpellTargetCheck> {
        self.spell_target_checks
            .iter()
            .find(|(n, _)| n == spell)
            .map(|(_, check)| Arc::clone(check))
    }

    /// Registers the continuation of the decision kind `kind` (T-079). Returns `false`, and keeps
    /// the first, if the kind already has one. A kind the core knows itself cannot be replaced.
    pub fn register_decision<F>(&mut self, kind: &str, rule: F) -> bool
    where
        F: Fn(&mut Tx, DecisionId, &str) -> Result<PhaseEvents, Reject> + Send + Sync + 'static,
    {
        if self.decision_rule(kind).is_some() {
            return false;
        }
        self.decision_rules.push((kind.into(), Arc::new(rule)));
        true
    }

    /// The decision kinds registered on these rules, in registration order (T-111).
    pub fn decision_kinds(&self) -> Vec<String> {
        self.decision_rules.iter().map(|(n, _)| n.clone()).collect()
    }

    /// The continuation registered for the decision kind `kind`, if any.
    pub fn decision_rule(&self, kind: &str) -> Option<DecisionRule> {
        self.decision_rules
            .iter()
            .find(|(n, _)| n == kind)
            .map(|(_, rule)| Arc::clone(rule))
    }
}

impl PhaseRules {
    /// The diplomacy offer hooks.
    pub fn diplo_hooks(&self) -> &DiploHooks {
        &self.diplo_hooks
    }

    /// Sets the diplomacy offer hooks.
    pub fn set_diplo_hooks(&mut self, hooks: DiploHooks) {
        self.diplo_hooks = hooks;
    }
}

impl PartialEq for PhaseRules {
    /// Two registries are equal when they hold the same names. Function pointers are not compared.
    fn eq(&self, other: &Self) -> bool {
        self.names().eq(other.names())
    }
}

impl Eq for PhaseRules {}

impl fmt::Debug for PhaseRules {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_list().entries(self.names()).finish()
    }
}

fn noop(_tx: &mut Tx) -> Result<(), Reject> {
    Ok(())
}

/// Folds each wizard into the counter, in ascending wizard ID: `counter * 10 + wizard ID`.
/// The result shows the visiting order, so a test can pin it. The counter saturates at the ends of
/// `i64` instead of overflowing, so a long test game keeps running (T-145).
fn counter(tx: &mut Tx) -> Result<(), Reject> {
    let wizards: Vec<WizardId> = tx.state().wizards.iter().map(|(id, _)| *id).collect();
    for wizard in wizards {
        let current = tx.state().meta().counter;
        let next = current
            .saturating_mul(10)
            .saturating_add(i64::from(wizard.0));
        MetaWriter::new(tx, ()).set_counter(next);
    }
    Ok(())
}

pub(crate) struct SysPhaseCmd;

impl CommandHandler for SysPhaseCmd {
    fn validate(
        &self,
        s: &GameState,
        _seat: mysteries_std::ids::SeatId,
        cmd: &Command,
    ) -> Result<(), Reject> {
        let Command::SysPhase { rule: name, .. } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        s.phase_rules()
            .get(name)
            .map(|_| ())
            .ok_or_else(|| Reject::UnknownPhaseRule(name.clone()))
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: mysteries_std::ids::SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::SysPhase { phase, rule: name } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let run = tx
            .state()
            .phase_rules()
            .get(name)
            .ok_or_else(|| Reject::UnknownPhaseRule(name.clone()))?;
        let mut events = (*run)(tx)?;
        events.push((
            EventKind::PhaseRaised {
                phase: String::clone(phase),
            },
            Visibility::All,
        ));
        Ok(events)
    }
}
