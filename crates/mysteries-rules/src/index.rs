//! The effect index: every live effect, keyed by holder and slot, with per-stat and per-tag
//! lookups kept up to date by insert, remove and set (architecture §5, "Collecting and ordering
//! modifiers").
//!
//! Every provider uses this one path. A unit's definition, its components, its enchantments, its
//! owner's traits and world effects are all registered with `insert` on the holder they belong to.
//! Only the holder and scope decide who they reach.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use crate::effect::{Effect, Holder, Scope, TagId};
use crate::expr::{EvalError, Expr, Value};
use crate::hook::{self, ActionSink, RaiseError};
use crate::{ContentId, HookId, I18nKey, Modifier, SourceRank, StatId};

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ProviderError {
    /// The scope needs battle, city or map data that the rules crate does not hold yet.
    UnsupportedScope(Scope),
    /// `insert` on a holder and slot that already hold an effect. Use `set` to replace.
    DuplicateSlot(Holder, u32),
    /// A `when` condition failed to evaluate against the caller's context.
    Eval(EvalError),
}

/// One registered effect with the source rank of its provider.
#[derive(Clone, Debug, PartialEq, Eq)]
struct Live {
    source: SourceRank,
    effect: Effect,
}

/// Live effects. A slot is a number the caller assigns, unique per holder: a definition, a
/// component or an enchantment each take one.
#[derive(Debug, Default)]
pub struct EffectIndex {
    effects: BTreeMap<(Holder, u32), Live>,
    by_stat: BTreeMap<StatId, BTreeSet<(Holder, u32)>>,
    by_tag: BTreeMap<TagId, BTreeSet<(Holder, u32)>>,
    by_hook: BTreeMap<HookId, BTreeSet<(Holder, u32)>>,
    by_command: BTreeMap<String, BTreeSet<(Holder, u32)>>,
}

impl EffectIndex {
    pub fn new() -> EffectIndex {
        EffectIndex::default()
    }

    /// Register an effect on `holder` in `slot`. Refuses a slot that is already taken.
    pub fn insert(
        &mut self,
        holder: Holder,
        slot: u32,
        source: SourceRank,
        effect: Effect,
    ) -> Result<(), ProviderError> {
        let key = (holder, slot);
        if self.effects.contains_key(&key) {
            return Err(ProviderError::DuplicateSlot(holder, slot));
        }
        match &effect {
            Effect::Modifier { stat, .. } => {
                self.by_stat.entry(*stat).or_default().insert(key);
            }
            Effect::Grant { tag, .. } => {
                self.by_tag.entry(*tag).or_default().insert(key);
            }
            Effect::Trigger { on, .. } => {
                self.by_hook.entry(*on).or_default().insert(key);
            }
            Effect::Restrict { command, .. } => {
                self.by_command
                    .entry(command.clone())
                    .or_default()
                    .insert(key);
            }
        }
        self.effects.insert(key, Live { source, effect });
        Ok(())
    }

    /// Remove the effect in `slot`. Returns whether one was there.
    pub fn remove(&mut self, holder: Holder, slot: u32) -> bool {
        let key = (holder, slot);
        let Some(live) = self.effects.remove(&key) else {
            return false;
        };
        match &live.effect {
            Effect::Modifier { stat, .. } => unindex(&mut self.by_stat, stat, &key),
            Effect::Grant { tag, .. } => unindex(&mut self.by_tag, tag, &key),
            Effect::Trigger { on, .. } => unindex(&mut self.by_hook, on, &key),
            Effect::Restrict { command, .. } => unindex(&mut self.by_command, command, &key),
        }
        true
    }

    /// Replace the effect in `slot`, or add it if the slot is empty.
    pub fn set(
        &mut self,
        holder: Holder,
        slot: u32,
        source: SourceRank,
        effect: Effect,
    ) -> Result<(), ProviderError> {
        self.remove(holder, slot);
        self.insert(holder, slot, source, effect)
    }

    /// Remove every effect on `holder`, for example when a unit dies or a wizard is banished.
    pub fn remove_holder(&mut self, holder: Holder) {
        let slots: Vec<u32> = self
            .effects
            .range((holder, u32::MIN)..)
            .take_while(|((h, _), _)| *h == holder)
            .map(|((_, slot), _)| *slot)
            .collect();
        for slot in slots {
            self.remove(holder, slot);
        }
    }

    /// The modifiers for `stat` that are live for `subject`, in no particular order. `Rules::stat`
    /// sorts them by the total order, so the result does not depend on this order. `values` is
    /// the caller's context, laid out as the schema the `when` conditions were compiled against.
    pub fn modifiers(
        &self,
        stat: StatId,
        subject: Holder,
        values: &[Value<'_>],
    ) -> Result<Vec<Modifier>, ProviderError> {
        let mut out = Vec::new();
        let Some(keys) = self.by_stat.get(&stat) else {
            return Ok(out);
        };
        for key in keys {
            let live = &self.effects[key];
            let Effect::Modifier {
                key: content,
                scope,
                when,
                phase,
                priority,
                op,
                operand,
                group,
                round,
                ..
            } = &live.effect
            else {
                continue;
            };
            if !reaches(*scope, key.0, subject)? || !condition(when, values)? {
                continue;
            }
            out.push(Modifier {
                phase: *phase,
                priority: *priority,
                source: live.source,
                content: *content,
                entity: entity_number(key.0),
                stat,
                op: *op,
                operand: *operand,
                round: *round,
                group: *group,
            });
        }
        Ok(out)
    }

    /// Whether any live grant of `tag` reaches `subject`.
    pub fn has_tag(
        &self,
        tag: TagId,
        subject: Holder,
        values: &[Value<'_>],
    ) -> Result<bool, ProviderError> {
        let Some(keys) = self.by_tag.get(&tag) else {
            return Ok(false);
        };
        for key in keys {
            let Effect::Grant { scope, when, .. } = &self.effects[key].effect else {
                continue;
            };
            if reaches(*scope, key.0, subject)? && condition(when, values)? {
                return Ok(true);
            }
        }
        Ok(false)
    }

    /// Runs the triggers on `hook` that reach `subject` and whose `when` holds, in the total
    /// order: priority, source rank, content ID, entity, then holder and slot (architecture §5).
    /// Actions run through `sink` as they come up, so a later trigger sees an earlier one's writes.
    pub fn raise<S: ActionSink>(
        &self,
        hook: HookId,
        subject: Holder,
        values: &[Value<'_>],
        sink: &mut S,
    ) -> Result<(), RaiseError<S::Error>> {
        let Some(keys) = self.by_hook.get(&hook) else {
            return Ok(());
        };
        let mut due = Vec::new();
        for key in keys {
            let live = &self.effects[key];
            let Effect::Trigger {
                key: content,
                scope,
                priority,
                when,
                actions,
                ..
            } = &live.effect
            else {
                continue;
            };
            let reached = reaches(*scope, key.0, subject)
                .and_then(|r| Ok(r && condition(when, values)?))
                .map_err(RaiseError::Provider)?;
            if !reached {
                continue;
            }
            let order = (
                *priority,
                live.source,
                *content,
                entity_number(key.0),
                key.0,
                key.1,
            );
            due.push((order, key.0, actions));
        }
        due.sort_by_key(|d| d.0);
        for (_, holder, actions) in due {
            hook::run(actions, holder, values, sink)?;
        }
        Ok(())
    }

    /// The reason key of the first live restriction on `command` whose `when` holds, or `None`.
    /// "First" is the trigger order without priority: source rank, content ID, entity, holder,
    /// slot. Only reads: the caller rejects the command before any write.
    pub fn restriction(
        &self,
        command: &str,
        values: &[Value<'_>],
    ) -> Result<Option<I18nKey>, ProviderError> {
        let Some(keys) = self.by_command.get(command) else {
            return Ok(None);
        };
        let mut first: Option<(_, I18nKey)> = None;
        for key in keys {
            let live = &self.effects[key];
            let Effect::Restrict {
                key: content,
                when,
                reason,
                ..
            } = &live.effect
            else {
                continue;
            };
            if !condition(when, values)? {
                continue;
            }
            let order = (live.source, *content, entity_number(key.0), key.0, key.1);
            if first.as_ref().is_none_or(|(o, _)| order < *o) {
                first = Some((order, reason.clone()));
            }
        }
        Ok(first.map(|(_, reason)| reason))
    }

    /// The content IDs and slots of every effect registered on `holder`, ignoring scope. Used by
    /// tests and content tooling to list what an entity provides.
    pub fn content_on(&self, holder: Holder) -> Vec<(ContentId, u32)> {
        self.effects
            .range((holder, u32::MIN)..)
            .take_while(|((h, _), _)| *h == holder)
            .map(|((_, slot), live)| match &live.effect {
                Effect::Modifier { key, .. }
                | Effect::Grant { key, .. }
                | Effect::Trigger { key, .. }
                | Effect::Restrict { key, .. } => (*key, *slot),
            })
            .collect()
    }
}

fn unindex<K: Ord>(map: &mut BTreeMap<K, BTreeSet<(Holder, u32)>>, k: &K, key: &(Holder, u32)) {
    if let Some(set) = map.get_mut(k) {
        set.remove(key);
        if set.is_empty() {
            map.remove(k);
        }
    }
}

fn condition(when: &Option<Expr>, values: &[Value<'_>]) -> Result<bool, ProviderError> {
    match when {
        None => Ok(true),
        Some(expr) => expr.eval_cond(values).map_err(ProviderError::Eval),
    }
}

/// The numeric ID a modifier records in its `entity` field. World effects have none.
fn entity_number(holder: Holder) -> Option<u32> {
    match holder {
        Holder::World => None,
        Holder::Wizard(id) => Some(id.0),
        Holder::Unit { id, .. } => Some(id.0),
        Holder::City { id, .. } => Some(id.0),
        Holder::Site(id) => Some(id.0),
    }
}

/// Whether an effect on `holder` with `scope` reaches `subject` (architecture §5, "Scope").
///
/// A subject's owner is its wizard: a unit's or a city's. A holder's owner is the same, so
/// `OwnerCities` reaches the cities of whichever wizard owns the holder.
fn reaches(scope: Scope, holder: Holder, subject: Holder) -> Result<bool, ProviderError> {
    let subject_owner = match subject {
        Holder::Unit { owner, .. } | Holder::City { owner, .. } => Some(owner),
        _ => None,
    };
    let holder_owner = match holder {
        Holder::Wizard(w) => Some(w),
        Holder::Unit { owner, .. } | Holder::City { owner, .. } => Some(owner),
        _ => None,
    };
    Ok(match scope {
        Scope::World => true,
        Scope::Self_ => holder == subject,
        Scope::Owner => matches!(
            (subject_owner, holder),
            (Some(o), Holder::Wizard(w)) if o == w
        ),
        Scope::OwnerUnits => {
            matches!(subject, Holder::Unit { .. })
                && matches!(
                    (subject_owner, holder),
                    (Some(o), Holder::Unit { owner: h, .. }) if o == h
                )
        }
        Scope::OwnerCities => matches!(
            (subject, holder_owner),
            (Holder::City { owner: s, .. }, Some(h)) if s == h
        ),
        Scope::AllUnits => matches!(subject, Holder::Unit { .. }),
        Scope::AllWizards => matches!(subject, Holder::Wizard(_)),
        Scope::OtherWizards => matches!(
            (subject, holder),
            (Holder::Wizard(s), Holder::Wizard(h)) if s != h
        ),
        Scope::Target | Scope::Side | Scope::EnemySide | Scope::Aura => {
            return Err(ProviderError::UnsupportedScope(scope))
        }
    })
}
