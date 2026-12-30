//! The script host: loads script-tier mods and runs their functions under counted budgets.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::format;
use alloc::rc::Rc;
use alloc::string::{String, ToString};
use alloc::vec::Vec;
use core::cell::{Cell, RefCell};

use mysteries_core::mods::{HookArgs, ModEvents, ModHost};
use mysteries_core::script::{fault_of, sandbox_engine, ScriptFault, MAX_OPERATIONS};
use mysteries_core::state::{Enchantment, GameState, MetaWriter};
use mysteries_core::tx::Tx;
use mysteries_core::{EventKind, Reject, Visibility};
use mysteries_modhost::resolve::ModFiles;
use mysteries_modhost::{Manifest, Scripts, Tier};
use mysteries_std::ids::SeatId;
use mysteries_std::rng::Rng;
use rhai::{Array, Dynamic, Engine, INT};

use crate::api::{Recorder, Write};
use crate::bind::bind;

/// Operations all calls of one mod may use in one turn, unless its manifest asks for less (T-120b).
/// The per-call ceiling is `mysteries_core::script::MAX_OPERATIONS`.
pub const DEFAULT_PER_TURN: u32 = 100_000;

/// A native rule function that a script may wrap (T-120a): integers in, one integer out.
pub type RuleFn = fn(&[i64]) -> i64;

/// Why a mod could not be loaded. The game does not start with it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum LoadError {
    /// A listed script file is not in the mod.
    MissingFile { module: String, file: String },
    /// A script file is not UTF-8 text.
    NotText { module: String, file: String },
    /// The scripts do not compile under the integer-only grammar.
    Compile { module: String },
    /// The manifest binds a function that no script defines.
    NoFunction { module: String, function: String },
}

struct ScriptMod {
    id: String,
    source: String,
    scripts: Scripts,
}

/// The loaded script mods, in load order, and the native rule functions they may wrap.
#[derive(Default)]
pub struct ScriptHost {
    mods: Vec<ScriptMod>,
    rules: BTreeMap<String, RuleFn>,
}

/// How a call treats a script that fails without overrunning a budget.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Call {
    /// A hook or rule wrap: the mod is switched off.
    Lenient,
    /// A command: the command is refused and rolled back.
    Strict,
}

/// What a call knows of its moment: the hook's arguments, the sending seat and the failure policy.
#[derive(Clone, Copy)]
struct Moment<'a> {
    hook: &'a HookArgs,
    seat: i64,
    call: Call,
}

enum Arguments {
    None,
    List(Vec<i64>),
    Around(i64, Vec<i64>),
}

enum Outcome {
    /// The mod is switched off; nothing ran.
    Skipped,
    Done {
        value: Option<i64>,
        events: ModEvents,
    },
    /// The mod was switched off by this call.
    Disabled { events: ModEvents },
}

fn key_disabled(id: &str) -> String {
    format!("mod.{id}.disabled")
}
fn key_ops(id: &str) -> String {
    format!("mod.{id}.ops")
}
fn key_ops_turn(id: &str) -> String {
    format!("mod.{id}.opsTurn")
}
fn key_field(id: &str, field: &str) -> String {
    format!("mod.{id}.f.{field}")
}

fn is_disabled(acc: &BTreeMap<String, i64>, id: &str) -> bool {
    acc.get(&key_disabled(id)).copied().unwrap_or(0) != 0
}

impl ScriptMod {
    fn engine(&self, limit: u64) -> Engine {
        let mut engine = sandbox_engine();
        engine.set_max_operations(limit);
        engine
    }

    fn per_call(&self) -> u64 {
        self.scripts
            .budget
            .per_call
            .map_or(MAX_OPERATIONS, |n| u64::from(n).min(MAX_OPERATIONS))
    }

    fn per_turn(&self) -> u64 {
        u64::from(
            self.scripts
                .budget
                .per_turn
                .unwrap_or(DEFAULT_PER_TURN)
                .min(DEFAULT_PER_TURN),
        )
    }

    fn recorder(
        &self,
        acc: &BTreeMap<String, i64>,
        args: &HookArgs,
        rng: Rng,
        seat: i64,
        turn: i64,
    ) -> Recorder {
        let declared: BTreeSet<String> = self.scripts.fields.iter().cloned().collect();
        let fields = declared
            .iter()
            .filter_map(|f| acc.get(&key_field(&self.id, f)).map(|v| (f.clone(), *v)))
            .collect();
        Recorder::new(declared, fields, args, rng, seat, turn)
    }

    /// Runs `function` on a recorder. Returns the operations used, the recorder and the result.
    fn execute(
        &self,
        function: &str,
        arguments: &Arguments,
        limit: u64,
        recorder: Recorder,
    ) -> (u64, Recorder, Result<Dynamic, ScriptFault>) {
        let api = Rc::new(RefCell::new(recorder));
        let ops = Rc::new(Cell::new(0_u64));
        let mut engine = self.engine(limit);
        let counter = ops.clone();
        engine.on_progress(move |n| {
            counter.set(n);
            None
        });
        bind(&mut engine, &api);
        let result = match engine.compile(&self.source) {
            Err(_) => Err(ScriptFault::Compile),
            Ok(ast) => {
                let to_array =
                    |v: &[i64]| -> Array { v.iter().map(|n| Dynamic::from(*n)).collect() };
                let mut scope = rhai::Scope::new();
                let called = match arguments {
                    Arguments::None => engine.call_fn::<Dynamic>(&mut scope, &ast, function, ()),
                    Arguments::List(v) => {
                        engine.call_fn::<Dynamic>(&mut scope, &ast, function, (to_array(v),))
                    }
                    Arguments::Around(base, v) => engine.call_fn::<Dynamic>(
                        &mut scope,
                        &ast,
                        function,
                        (*base as INT, to_array(v)),
                    ),
                };
                called.map_err(|e| fault_of(&e))
            }
        };
        drop(engine);
        let used = ops.get();
        let recorder = Rc::try_unwrap(api)
            .unwrap_or_else(|_| unreachable!("the engine is dropped"))
            .into_inner();
        (used, recorder, result)
    }
}

impl ScriptHost {
    /// Loads the script-tier mods of `mods`, which the caller passes in load order
    /// (`mysteries_modhost::resolve_order`). Data-tier mods are skipped. Every named function must be
    /// defined and every script must compile, so a bad mod stops the game from starting.
    pub fn load(mods: &[(&Manifest, &ModFiles)]) -> Result<Self, LoadError> {
        let mut host = Self::default();
        for (manifest, files) in mods {
            let (Tier::Script, Some(scripts)) = (manifest.tier, &manifest.scripts) else {
                continue;
            };
            let module = manifest.id.clone();
            let mut source = String::new();
            for file in &scripts.files {
                let bytes = files.get(file).ok_or_else(|| LoadError::MissingFile {
                    module: module.clone(),
                    file: file.clone(),
                })?;
                let text = core::str::from_utf8(bytes).map_err(|_| LoadError::NotText {
                    module: module.clone(),
                    file: file.clone(),
                })?;
                source.push_str(text);
                source.push('\n');
            }
            let loaded = ScriptMod {
                id: module.clone(),
                source,
                scripts: scripts.clone(),
            };
            let engine = loaded.engine(MAX_OPERATIONS);
            let ast = engine
                .compile(&loaded.source)
                .map_err(|_| LoadError::Compile {
                    module: module.clone(),
                })?;
            let defined: BTreeSet<String> =
                ast.iter_functions().map(|f| f.name.to_string()).collect();
            let s = &loaded.scripts;
            for function in s
                .hooks
                .values()
                .chain(s.around.values())
                .chain(s.replace.values())
                .chain(s.commands.values())
                .chain(s.ai.values())
            {
                if !defined.contains(function) {
                    return Err(LoadError::NoFunction {
                        module,
                        function: function.clone(),
                    });
                }
            }
            host.mods.push(loaded);
        }
        Ok(host)
    }

    /// Registers the native rule function `name` (for example `core:combat.rangePenalty`) that
    /// `call_rule` runs and the mods' `around` and `replace` wrap. Returns `false` if taken.
    pub fn register_rule(&mut self, name: &str, rule: RuleFn) -> bool {
        self.rules.insert(name.into(), rule).is_none()
    }

    /// Calls the rule function `name` through the mods' wraps, in load order (T-120a): a `replace`
    /// swaps the result for the script's, an `around` receives the result so far first and the
    /// arguments as an array, and returns the new result. A mod whose wrap overruns or fails is
    /// switched off and the result so far stands.
    pub fn call_rule(
        &self,
        tx: &mut Tx,
        name: &str,
        args: &[i64],
    ) -> Result<(i64, ModEvents), Reject> {
        let base = self.rules.get(name).ok_or(Reject::Unsupported)?;
        let mut value = base(args);
        let mut events = Vec::new();
        for m in &self.mods {
            let (function, around) = match (m.scripts.replace.get(name), m.scripts.around.get(name))
            {
                (Some(f), _) => (f, false),
                (None, Some(f)) => (f, true),
                (None, None) => continue,
            };
            let arguments = if around {
                Arguments::Around(value, args.to_vec())
            } else {
                Arguments::List(args.to_vec())
            };
            let hook = HookArgs::default();
            match self.invoke(
                tx,
                m,
                function,
                &arguments,
                &Moment {
                    hook: &hook,
                    seat: -1,
                    call: Call::Lenient,
                },
            )? {
                Outcome::Skipped => {}
                Outcome::Disabled { events: e } => events.extend(e),
                Outcome::Done {
                    value: v,
                    events: e,
                } => {
                    events.extend(e);
                    if let Some(v) = v {
                        value = v;
                    }
                }
            }
        }
        Ok((value, events))
    }

    /// The summed score of the mods' AI hooks bound to `hook` (T-120a1). The AI plans on a copy of
    /// its view and never writes: reads see the state, writes are dropped, and a script that
    /// fails or overruns the per-call budget counts as zero. Mods switched off are skipped.
    pub fn ai_score(&self, state: &GameState, hook: &str, args: &[i64]) -> i64 {
        let acc = &state.meta().accumulators;
        let mut total = 0_i64;
        for m in &self.mods {
            let Some(function) = m.scripts.ai.get(hook) else {
                continue;
            };
            if is_disabled(acc, &m.id) {
                continue;
            }
            let rng = Rng::from_seed(mysteries_std::hash::stream_seed(
                state.meta().seed,
                "mod-ai",
                0,
            ));
            let recorder = m.recorder(acc, &HookArgs::default(), rng, -1, i64::from(state.meta().turn));
            let (_, _, result) = m.execute(
                function,
                &Arguments::List(args.to_vec()),
                m.per_call(),
                recorder,
            );
            if let Some(score) = result.ok().and_then(|v| v.as_int().ok()) {
                total = total.saturating_add(score);
            }
        }
        total
    }

    fn invoke(
        &self,
        tx: &mut Tx,
        m: &ScriptMod,
        function: &str,
        arguments: &Arguments,
        moment: &Moment,
    ) -> Result<Outcome, Reject> {
        let Moment { hook, seat, call } = *moment;
        let acc = tx.state().meta().accumulators.clone();
        if is_disabled(&acc, &m.id) {
            return Ok(Outcome::Skipped);
        }
        let turn = i64::from(tx.state().meta().turn);
        let used_before = if acc.get(&key_ops_turn(&m.id)).copied() == Some(turn) {
            acc.get(&key_ops(&m.id)).copied().unwrap_or(0)
        } else {
            0
        };
        let remaining = i64::try_from(m.per_turn()).unwrap_or(i64::MAX) - used_before;
        let mut events = Vec::new();
        let mut disable = |tx: &mut Tx, fault: ScriptFault, used: i64| -> Outcome {
            let mut acc = acc.clone();
            acc.insert(key_disabled(&m.id), 1);
            acc.insert(key_ops(&m.id), used);
            acc.insert(key_ops_turn(&m.id), turn);
            MetaWriter::new(tx, ()).set_accumulators(acc);
            events.push((
                EventKind::ModDisabled {
                    module: m.id.clone(),
                    fault,
                },
                Visibility::All,
            ));
            Outcome::Disabled {
                events: core::mem::take(&mut events),
            }
        };
        if remaining <= 0 {
            return Ok(disable(tx, ScriptFault::Limit, used_before));
        }
        let limit = m.per_call().min(u64::try_from(remaining).unwrap_or(0));
        let stream = format!("mod:{}", m.id);
        let rng = tx.stream(&stream, 0);
        let recorder = m.recorder(&acc, hook, rng, seat, turn);
        let (ops, recorder, result) = m.execute(function, arguments, limit, recorder);
        let used = used_before.saturating_add(i64::try_from(ops).unwrap_or(i64::MAX));
        let value = match result {
            Ok(v) => v,
            Err(ScriptFault::Limit) => return Ok(disable(tx, ScriptFault::Limit, used)),
            Err(fault) if call == Call::Lenient => return Ok(disable(tx, fault, used)),
            Err(fault) => return Err(Reject::Script(fault)),
        };
        let value = match (arguments, value.as_int()) {
            (Arguments::None, _) => None,
            (Arguments::List(_), Ok(n)) if call == Call::Lenient => Some(n),
            (Arguments::Around(..), Ok(n)) => Some(n),
            (Arguments::List(_), _) if call == Call::Strict => None,
            // A wrap must return an integer.
            _ => return Ok(disable(tx, ScriptFault::BadResult, used)),
        };

        let mut acc = acc;
        acc.insert(key_ops(&m.id), used);
        acc.insert(key_ops_turn(&m.id), turn);
        if recorder.fields_dirty {
            for (field, v) in &recorder.fields {
                acc.insert(key_field(&m.id, field), *v);
            }
        }
        MetaWriter::new(tx, ()).set_accumulators(acc);
        if recorder.rng_used {
            tx.put_stream(&stream, 0, recorder.rng);
        }
        for write in recorder.writes {
            match write {
                Write::Emit(name, value) => events.push((
                    EventKind::ModEmitted {
                        module: m.id.clone(),
                        name,
                        value,
                    },
                    Visibility::All,
                )),
                Write::Enchant(record) => {
                    let (Some(caster), Some(target)) = (hook.caster, hook.target) else {
                        unreachable!("the recorder checked for a caster and a target");
                    };
                    tx.create_enchantment(Enchantment {
                        target,
                        caster,
                        record,
                        upkeep: 0,
                        cost: 0,
                    });
                }
            }
        }
        Ok(Outcome::Done { value, events })
    }
}

impl ModHost for ScriptHost {
    fn has_command(&self, module: &str, name: &str) -> bool {
        self.mods
            .iter()
            .any(|m| m.id == module && m.scripts.commands.contains_key(name))
    }

    fn run_command(
        &self,
        tx: &mut Tx,
        seat: SeatId,
        module: &str,
        name: &str,
        args: &[i64],
    ) -> Result<ModEvents, Reject> {
        let unknown = || Reject::UnknownModCommand {
            module: module.into(),
            name: name.into(),
        };
        let m = self
            .mods
            .iter()
            .find(|m| m.id == module)
            .ok_or_else(unknown)?;
        let function = m.scripts.commands.get(name).ok_or_else(unknown)?;
        let arguments = Arguments::List(args.to_vec());
        match self.invoke(
            tx,
            m,
            function,
            &arguments,
            &Moment {
                hook: &HookArgs::default(),
                seat: i64::from(seat.0),
                call: Call::Strict,
            },
        )? {
            Outcome::Skipped => Err(unknown()),
            Outcome::Done { events, .. } | Outcome::Disabled { events } => Ok(events),
        }
    }

    fn raise(&self, tx: &mut Tx, hook: &str, args: &HookArgs) -> Result<ModEvents, Reject> {
        let mut events = Vec::new();
        for m in &self.mods {
            let Some(function) = m.scripts.hooks.get(hook) else {
                continue;
            };
            match self.invoke(
                tx,
                m,
                function,
                &Arguments::None,
                &Moment {
                    hook: args,
                    seat: -1,
                    call: Call::Lenient,
                },
            )? {
                Outcome::Skipped => {}
                Outcome::Done { events: e, .. } | Outcome::Disabled { events: e } => {
                    events.extend(e);
                }
            }
        }
        Ok(events)
    }

    fn modules(&self) -> Vec<String> {
        self.mods.iter().map(|m| m.id.clone()).collect()
    }

    fn eval_rule(&self, state: &GameState, name: &str, base: i64, args: &[i64]) -> i64 {
        let acc = &state.meta().accumulators;
        let turn = i64::from(state.meta().turn);
        let mut value = base;
        for m in &self.mods {
            if is_disabled(acc, &m.id) {
                continue;
            }
            let (function, around) = match (m.scripts.replace.get(name), m.scripts.around.get(name))
            {
                (Some(f), _) => (f, false),
                (None, Some(f)) => (f, true),
                (None, None) => continue,
            };
            let arguments = if around {
                Arguments::Around(value, args.to_vec())
            } else {
                Arguments::List(args.to_vec())
            };
            let rng = Rng::from_seed(mysteries_std::hash::stream_seed(
                state.meta().seed,
                "mod-rule",
                0,
            ));
            let recorder = m.recorder(acc, &HookArgs::default(), rng, -1, turn);
            let (_, _, result) = m.execute(function, &arguments, m.per_call(), recorder);
            if let Some(v) = result.ok().and_then(|v| v.as_int().ok()) {
                value = v;
            }
        }
        value
    }
}
