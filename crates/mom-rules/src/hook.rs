//! Running triggers and their declarative actions inside a transaction (architecture §5, "Hooks").
//!
//! The rules crate does not see state. The caller implements `ActionSink` over its transaction
//! (mom-core, through `Tx`), so this module stays free of I/O and of the core's types. Each
//! applied action is handed over once, in the order the total order gives.

use alloc::string::String;

use crate::effect::{Action, Holder};
use crate::expr::{EvalError, Expr, Value};
use crate::index::ProviderError;
use crate::ContentId;

/// One resolved action, with its amounts evaluated to integers.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Applied<'a> {
    Adjust { resource: ContentId, amount: i64 },
    Damage(i64),
    Heal(i64),
    AddEnchantment(ContentId),
    RemoveEnchantment(ContentId),
    SpawnUnit(ContentId),
    ChangeTerrain(ContentId),
    EndCondition(ContentId),
    Emit(&'a str),
}

/// The caller's side of a hook. `apply` performs one action on `holder`. `roll` draws from the
/// named stream and must be the only source of randomness for `chance`; it is called once per
/// `chance` action, with the evaluated percentage.
pub trait ActionSink {
    type Error;

    fn apply(&mut self, holder: Holder, act: Applied<'_>) -> Result<(), Self::Error>;

    fn roll(&mut self, stream: &str, percent: i64) -> Result<bool, Self::Error>;

    /// Opens a decision for the seat of `holder`'s wizard. The sink checks the opening (seat,
    /// kind, default) itself and may refuse it. The rule pauses after this action.
    fn open_decision(
        &mut self,
        holder: Holder,
        kind: &str,
        options: &[String],
        default: &str,
    ) -> Result<(), Self::Error>;
}

/// Whether a run reached the end of its actions or paused on a decision.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Flow {
    Done,
    Paused,
}

#[derive(Debug, PartialEq, Eq)]
pub enum RaiseError<E> {
    /// A condition or amount failed to evaluate against the caller's context.
    Eval(EvalError),
    /// An amount or percentage evaluated to a rational. Write it so it is integral.
    NotInteger,
    /// The sink refused an action. The caller rolls the command back.
    Sink(E),
    /// A trigger's scope or condition could not be read (for example an unsupported scope).
    Provider(ProviderError),
}

/// Runs `actions` in order for `holder`. Stops at the first error, and at the first decision the
/// rule opens: its remaining actions wait for `Decide` (ADR-0351).
pub(crate) fn run<S: ActionSink>(
    actions: &[Action],
    holder: Holder,
    values: &[Value<'_>],
    sink: &mut S,
) -> Result<Flow, RaiseError<S::Error>> {
    for action in actions {
        match action {
            Action::OpenDecision {
                kind,
                options,
                default,
            } => {
                sink.open_decision(holder, kind, options, default)
                    .map_err(RaiseError::Sink)?;
                return Ok(Flow::Paused);
            }
            Action::Adjust { resource, amount } => {
                let amount = int(amount, values)?;
                let act = Applied::Adjust {
                    resource: *resource,
                    amount,
                };
                sink.apply(holder, act).map_err(RaiseError::Sink)?;
            }
            Action::Damage { amount } => {
                let amount = int(amount, values)?;
                sink.apply(holder, Applied::Damage(amount))
                    .map_err(RaiseError::Sink)?;
            }
            Action::Heal { amount } => {
                let amount = int(amount, values)?;
                sink.apply(holder, Applied::Heal(amount))
                    .map_err(RaiseError::Sink)?;
            }
            Action::AddEnchantment(id) => apply(sink, holder, Applied::AddEnchantment(*id))?,
            Action::RemoveEnchantment(id) => apply(sink, holder, Applied::RemoveEnchantment(*id))?,
            Action::SpawnUnit(id) => apply(sink, holder, Applied::SpawnUnit(*id))?,
            Action::ChangeTerrain(id) => apply(sink, holder, Applied::ChangeTerrain(*id))?,
            Action::EndCondition(id) => apply(sink, holder, Applied::EndCondition(*id))?,
            Action::Emit(key) => apply(sink, holder, Applied::Emit(key))?,
            Action::Chance {
                stream,
                percent,
                then,
                otherwise,
            } => {
                let percent = int(percent, values)?;
                let hit = sink.roll(stream, percent).map_err(RaiseError::Sink)?;
                let branch: &[Action] = if hit { then } else { otherwise };
                if run(branch, holder, values, sink)? == Flow::Paused {
                    return Ok(Flow::Paused);
                }
            }
        }
    }
    Ok(Flow::Done)
}

fn apply<S: ActionSink>(
    sink: &mut S,
    holder: Holder,
    act: Applied<'_>,
) -> Result<(), RaiseError<S::Error>> {
    sink.apply(holder, act).map_err(RaiseError::Sink)
}

/// Evaluates an amount. Only an integer result is accepted.
fn int<E>(expr: &Expr, values: &[Value<'_>]) -> Result<i64, RaiseError<E>> {
    match expr.eval(values).map_err(RaiseError::Eval)? {
        Value::Int(n) => Ok(n),
        _ => Err(RaiseError::NotInteger),
    }
}
