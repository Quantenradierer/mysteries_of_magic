//! Rhai hooks (architecture §4 "Deterministic scripts", design).
//!
//! The engine is integer-only and float-free (features `only_i64` and `no_float`), built
//! on `Engine::new_raw()` so it sees only the packages registered here. Limits are counted
//! (operations, call depth, sizes), never timed, so a runaway script stops at the same
//! point on every machine.

use rhai::packages::{ArithmeticPackage, LogicPackage, Package};
use rhai::{Engine, EvalAltResult, Scope, AST};
use serde::{Deserialize, Serialize};

/// Operation budget per hook call. Counted by the interpreter, so it is the same everywhere.
pub const MAX_OPERATIONS: u64 = 10_000;
const MAX_CALL_LEVELS: usize = 16;
const MAX_STRING_SIZE: usize = 256;
const MAX_ARRAY_SIZE: usize = 64;
const MAX_MAP_SIZE: usize = 64;

/// Why a script hook failed. Deterministic: no messages or positions cross the boundary.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
pub enum ScriptFault {
    /// The source does not parse under the integer-only grammar (for example a float literal).
    Compile,
    /// A counted limit was exceeded (operations, call depth, sizes).
    Limit,
    /// Any other error while the script runs.
    Runtime,
    /// The hook returned something other than an integer.
    BadResult,
}

/// The sandboxed engine every script runs on: integer-only, no I/O, counted limits. Script mods
/// (`mysteries-script`, T-120) register their API on this and may only lower the operation limit.
pub fn sandbox_engine() -> Engine {
    engine()
}

/// Maps a Rhai error to the fault kind that crosses the boundary.
pub fn fault_of(e: &EvalAltResult) -> ScriptFault {
    fault(e)
}

fn engine() -> Engine {
    let mut engine = Engine::new_raw();
    ArithmeticPackage::new().register_into_engine(&mut engine);
    LogicPackage::new().register_into_engine(&mut engine);
    engine.set_max_operations(MAX_OPERATIONS);
    engine.set_max_call_levels(MAX_CALL_LEVELS);
    engine.set_max_string_size(MAX_STRING_SIZE);
    engine.set_max_array_size(MAX_ARRAY_SIZE);
    engine.set_max_map_size(MAX_MAP_SIZE);
    engine
}

fn compile(engine: &Engine, source: &str) -> Result<AST, ScriptFault> {
    engine.compile(source).map_err(|_| ScriptFault::Compile)
}

/// Run `fn on_end_turn(counter, turn)` from `source` and return the new counter.
pub fn run_end_turn(source: &str, counter: i64, turn: i64) -> Result<i64, ScriptFault> {
    let engine = engine();
    let ast = compile(&engine, source)?;
    let mut scope = Scope::new();
    engine
        .call_fn::<i64>(&mut scope, &ast, "on_end_turn", (counter, turn))
        .map_err(|e| fault(&e))
}

fn fault(e: &EvalAltResult) -> ScriptFault {
    match e {
        EvalAltResult::ErrorTooManyOperations(_)
        | EvalAltResult::ErrorStackOverflow(_)
        | EvalAltResult::ErrorDataTooLarge(..) => ScriptFault::Limit,
        EvalAltResult::ErrorMismatchOutputType(..) => ScriptFault::BadResult,
        _ => ScriptFault::Runtime,
    }
}
