//! The seam between the core and script mods (architecture §3 `Command::Mod`, §6, T-120).
//!
//! The core knows only this trait. `mysteries-script` implements it with Rhai and installs it through
//! `GameState::mod_rules_mut`. Like the phase rules it is wiring, not state: not saved, not hashed.
//! What a mod writes lands in the state through `Tx` (declared fields are `Meta::accumulators`
//! keys), so a saved game keeps it and a load needs only the host installed again.

use alloc::string::String;
use alloc::sync::Arc;
use alloc::vec::Vec;
use core::fmt;

use mysteries_std::ids::{SeatId, WizardId};

use crate::state::{GameState, TargetRef};
use crate::tx::Tx;
use crate::{EventKind, Reject, Visibility};

/// What a hook raise tells the script: stats it may read, tags the subject has, and who and what
/// an enchantment it adds would belong to.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct HookArgs {
    /// Named integers the script reads with `stat(name)`. Ordered by the caller; names are unique.
    pub stats: Vec<(String, i64)>,
    /// Tags the subject has, read with `has_tag(tag)`.
    pub tags: Vec<String>,
    /// The caster of an enchantment the script adds, if the moment has one.
    pub caster: Option<WizardId>,
    /// The target of an enchantment the script adds, if the moment has one.
    pub target: Option<TargetRef>,
}

/// The events a mod call raised, with their visibility.
pub type ModEvents = Vec<(EventKind, Visibility)>;

/// A loaded set of script mods. Every method writes only through `tx`; an `Err` rolls the whole
/// command back. A mod that overruns its budget is switched off for the game and logged with
/// `EventKind::ModDisabled` instead of failing the command (T-120b).
pub trait ModHost: Send + Sync {
    /// Whether `module` has a command `name`.
    fn has_command(&self, module: &str, name: &str) -> bool;
    /// Runs a mod command for `seat`.
    fn run_command(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        module: &str,
        name: &str,
        args: &[i64],
    ) -> Result<ModEvents, Reject>;
    /// Runs every mod function bound to `hook`, in load order.
    fn raise(&self, tx: &mut Tx, hook: &str, args: &HookArgs) -> Result<ModEvents, Reject>;
    /// The loaded mod IDs in load order (identity of the host, for `Eq` and `Debug`).
    fn modules(&self) -> Vec<String>;
    /// Calls a read-only mod rule wrap `name` with `base` and `args`, returning the modified value.
    fn eval_rule(&self, _state: &GameState, _name: &str, base: i64, _args: &[i64]) -> i64 {
        base
    }
}

/// The installed host, if any. Cloning shares it.
#[derive(Clone, Default)]
pub struct ModRules(Option<Arc<dyn ModHost>>);

impl ModRules {
    pub fn install(&mut self, host: Arc<dyn ModHost>) {
        self.0 = Some(host);
    }

    pub fn clear(&mut self) {
        self.0 = None;
    }

    pub fn host(&self) -> Option<Arc<dyn ModHost>> {
        self.0.clone()
    }
}

impl PartialEq for ModRules {
    fn eq(&self, other: &Self) -> bool {
        self.0.as_ref().map(|h| h.modules()) == other.0.as_ref().map(|h| h.modules())
    }
}

impl Eq for ModRules {}

impl fmt::Debug for ModRules {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_list()
            .entries(self.0.iter().flat_map(|h| h.modules()))
            .finish()
    }
}

/// Raises `hook` on the installed host, if there is one. Used by core moments such as `turn.end`.
pub(crate) fn raise(tx: &mut Tx, hook: &str, args: &HookArgs) -> Result<ModEvents, Reject> {
    match tx.state().mod_rules().host() {
        Some(host) => host.raise(tx, hook, args),
        None => Ok(Vec::new()),
    }
}
