//! Running triggers and their declarative actions inside a transaction (architecture §5, "Hooks").
//!
//! The rules crate does not see state. The caller implements `ActionSink` over its transaction
//! (mom-core, through `Tx`), so this module stays free of I/O and of the core's types. Each
//! applied action is handed over once, in the order the total order gives.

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

/// Runs `actions` in order for `holder`. Stops at the first error.
pub(crate) fn run<S: ActionSink>(
    actions: &[Action],
    holder: Holder,
    values: &[Value<'_>],
    sink: &mut S,
) -> Result<(), RaiseError<S::Error>> {
    for action in actions {
        match action {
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
                run(branch, holder, values, sink)?;
            }
        }
    }
    Ok(())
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
