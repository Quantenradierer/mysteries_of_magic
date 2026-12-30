//! The language-neutral mod API (T-120). A second script language would implement an adapter over
//! this trait; nothing in the core or the data names Rhai.

use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::mods::HookArgs;
use mysteries_std::rng::Rng;

/// Why an API call failed. The script sees it as a runtime error; no text crosses the boundary.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ApiError {
    /// `stat` named a stat the moment does not provide.
    UnknownStat,
    /// `get` or `set` named a field the mod did not declare.
    UndeclaredField,
    /// The moment has no caster and target to attach an enchantment to.
    NoEnchantTarget,
    /// A die with no faces or more than `MAX_SIDES`.
    BadDie,
    /// An empty or over-long name.
    BadName,
    /// A plane other than 0 (Solarius) or 1 (Lunarius).
    BadPlane,
}

/// Total turns in one full day-night cycle.
pub const DAY_NIGHT_CYCLE_TURNS: i64 = 24;
/// Daytime turns per cycle on Solarius (18 day, 6 night).
pub const SOLARIUS_DAY_TURNS: i64 = 18;
/// Daytime turns per cycle on Lunarius (6 day, 18 night).
pub const LUNARIUS_DAY_TURNS: i64 = 6;

/// What a script may do (architecture §6). Reads see the state as it was when the call began;
/// writes are buffered and reach the state only if the call finishes.
pub trait ModApi {
    /// A stat the moment provides (`HookArgs::stats`).
    fn stat(&self, name: &str) -> Result<i64, ApiError>;
    /// A declared field; zero until first set.
    fn get(&self, field: &str) -> Result<i64, ApiError>;
    /// Sets a declared field. Saved with the game.
    fn set(&mut self, field: &str, value: i64) -> Result<(), ApiError>;
    fn has_tag(&self, tag: &str) -> bool;
    /// Adds an enchantment of spell record `record` from the moment's caster on its target.
    fn add_enchantment(&mut self, record: &str) -> Result<(), ApiError>;
    /// A die in `1..=sides` from the mod's own stream `mod:<id>`.
    fn rng(&mut self, sides: u32) -> Result<u32, ApiError>;
    /// Raises a public `mod.emitted` event.
    fn emit(&mut self, name: &str, value: i64) -> Result<(), ApiError>;
    /// The seat that sent the command, or -1 for a hook.
    fn seat(&self) -> i64;
    /// The current 1-based game turn.
    fn turn(&self) -> i64;
    /// The 0-based phase in the 24-turn day-night cycle (`0..24`).
    fn time_of_day(&self) -> i64;
    /// Whether it is daytime on `plane` (`0` = Solarius: 18-6, `1` = Lunarius: 6-18).
    fn is_day(&self, plane: i64) -> Result<bool, ApiError>;
    /// Whether it is nighttime on `plane` (`0` = Solarius, `1` = Lunarius).
    fn is_night(&self, plane: i64) -> Result<bool, ApiError> {
        self.is_day(plane).map(|d| !d)
    }
}

pub const MAX_SIDES: u32 = 1_000_000;
pub const MAX_NAME: usize = 64;

/// A buffered write.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Write {
    Enchant(String),
    Emit(String, i64),
}

/// `ModApi` over a copy of what the call may read. The host applies `fields`, `writes` and the
/// advanced `rng` to the transaction when the call returns.
pub(crate) struct Recorder {
    pub declared: BTreeSet<String>,
    pub fields: BTreeMap<String, i64>,
    pub stats: BTreeMap<String, i64>,
    pub tags: BTreeSet<String>,
    pub rng: Rng,
    pub rng_used: bool,
    pub can_enchant: bool,
    pub seat: i64,
    pub turn: i64,
    pub writes: Vec<Write>,
    pub fields_dirty: bool,
}

impl Recorder {
    pub fn new(
        declared: BTreeSet<String>,
        fields: BTreeMap<String, i64>,
        args: &HookArgs,
        rng: Rng,
        seat: i64,
        turn: i64,
    ) -> Self {
        Self {
            declared,
            fields,
            stats: args.stats.iter().cloned().collect(),
            tags: args.tags.iter().cloned().collect(),
            rng,
            rng_used: false,
            can_enchant: args.caster.is_some() && args.target.is_some(),
            seat,
            turn,
            writes: Vec::new(),
            fields_dirty: false,
        }
    }
}

fn name_ok(name: &str) -> Result<(), ApiError> {
    if name.is_empty() || name.len() > MAX_NAME {
        Err(ApiError::BadName)
    } else {
        Ok(())
    }
}

impl ModApi for Recorder {
    fn stat(&self, name: &str) -> Result<i64, ApiError> {
        self.stats.get(name).copied().ok_or(ApiError::UnknownStat)
    }

    fn get(&self, field: &str) -> Result<i64, ApiError> {
        if !self.declared.contains(field) {
            return Err(ApiError::UndeclaredField);
        }
        Ok(self.fields.get(field).copied().unwrap_or(0))
    }

    fn set(&mut self, field: &str, value: i64) -> Result<(), ApiError> {
        if !self.declared.contains(field) {
            return Err(ApiError::UndeclaredField);
        }
        self.fields.insert(field.into(), value);
        self.fields_dirty = true;
        Ok(())
    }

    fn has_tag(&self, tag: &str) -> bool {
        self.tags.contains(tag)
    }

    fn add_enchantment(&mut self, record: &str) -> Result<(), ApiError> {
        name_ok(record)?;
        if !self.can_enchant {
            return Err(ApiError::NoEnchantTarget);
        }
        self.writes.push(Write::Enchant(record.into()));
        Ok(())
    }

    fn rng(&mut self, sides: u32) -> Result<u32, ApiError> {
        if sides == 0 || sides > MAX_SIDES {
            return Err(ApiError::BadDie);
        }
        self.rng_used = true;
        Ok(self.rng.die(sides))
    }

    fn emit(&mut self, name: &str, value: i64) -> Result<(), ApiError> {
        name_ok(name)?;
        self.writes.push(Write::Emit(name.into(), value));
        Ok(())
    }

    fn seat(&self) -> i64 {
        self.seat
    }

    fn turn(&self) -> i64 {
        self.turn
    }

    fn time_of_day(&self) -> i64 {
        (self.turn - 1).rem_euclid(DAY_NIGHT_CYCLE_TURNS)
    }

    fn is_day(&self, plane: i64) -> Result<bool, ApiError> {
        let day_turns = match plane {
            0 => SOLARIUS_DAY_TURNS,
            1 => LUNARIUS_DAY_TURNS,
            _ => return Err(ApiError::BadPlane),
        };
        Ok(self.time_of_day() < day_turns)
    }
}
