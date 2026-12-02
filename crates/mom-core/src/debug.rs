//! Debug commands (architecture §3, "Settings that change rules, and debug commands"; NFR-08).
//! Test and debug operations that normal games refuse. They run only in a game created with
//! `Meta.debug` (`GameState::new_debug`), and each one writes only through `Tx`, so its patch
//! undoes it exactly. Each accepted op also emits `debug.applied`.

use alloc::string::String;
use alloc::vec::Vec;

use mom_map::TileRef;
use mom_std::ids::{SeatId, WizardId};
use mom_std::rng::Rng;
use serde::{Deserialize, Serialize};

use crate::decision::{self, PROBE_KIND};
use crate::handler::CommandHandler;
use crate::state::{GameState, StreamKey, Unit, WizardWriter};
use crate::tx::Tx;
use crate::{Command, EventKind, Reject, Visibility};

/// The options and default of the test decision `OpenTestDecision` opens.
const PROBE_OPTIONS: [&str; 2] = ["a", "b"];
const PROBE_DEFAULT: &str = "b";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(
    feature = "ts",
    derive(ts_rs::TS),
    ts(export, export_to = "DebugOp.d.ts")
)]
#[serde(tag = "op")]
pub enum DebugOp {
    /// Sets a wizard's gold (one field write).
    SetWizardGold {
        wizard: u32,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        gold: i64,
    },
    /// Adds to a wizard's gold; refused if the sum overflows `i64`.
    GiveGold {
        wizard: u32,
        #[serde(with = "i64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        amount: i64,
    },
    /// Adds a unit on a tile of the test plane.
    AddUnit { x: u16, y: u16 },
    /// Replaces one RNG stream with a fresh one seeded from `seed`.
    SetRngStream {
        name: String,
        #[serde(with = "crate::u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        key: u64,
        #[serde(with = "crate::u64_as_string")]
        #[cfg_attr(feature = "ts", ts(type = "string"))]
        seed: u64,
    },
    /// Opens a probe decision for a seat, due on the next turn.
    OpenTestDecision { seat: u32 },
}

impl DebugOp {
    /// The name `debug.applied` carries.
    pub fn name(&self) -> &'static str {
        match self {
            DebugOp::SetWizardGold { .. } => "set_wizard_gold",
            DebugOp::GiveGold { .. } => "give_gold",
            DebugOp::AddUnit { .. } => "add_unit",
            DebugOp::SetRngStream { .. } => "set_rng_stream",
            DebugOp::OpenTestDecision { .. } => "open_test_decision",
        }
    }
}

/// Gold crosses the boundary as a decimal string, so a value past 2^53 survives JavaScript.
mod i64_as_string {
    use alloc::string::String;
    use serde::{Deserialize, Deserializer, Serializer};

    pub fn serialize<S: Serializer>(v: &i64, s: S) -> Result<S::Ok, S::Error> {
        s.collect_str(v)
    }

    pub fn deserialize<'de, D: Deserializer<'de>>(d: D) -> Result<i64, D::Error> {
        let text = String::deserialize(d)?;
        text.parse().map_err(serde::de::Error::custom)
    }
}

fn probe_options() -> Vec<String> {
    PROBE_OPTIONS.iter().map(|o| String::from(*o)).collect()
}

pub(crate) struct DebugCmd;

impl CommandHandler for DebugCmd {
    fn validate(&self, s: &GameState, _seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Debug { op } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        if !s.meta().debug {
            return Err(Reject::DebugDisabled);
        }
        match op {
            DebugOp::SetWizardGold { wizard, .. } => wizard_gold(s, *wizard).map(|_| ()),
            DebugOp::GiveGold { wizard, amount } => {
                let gold = wizard_gold(s, *wizard)?;
                gold.checked_add(*amount)
                    .map(|_| ())
                    .ok_or(Reject::Overflow)
            }
            DebugOp::AddUnit { x, y } => s
                .map
                .index(TileRef {
                    plane: 0,
                    x: *x,
                    y: *y,
                })
                .map(|_| ())
                .map_err(|_| Reject::OutOfBounds),
            DebugOp::SetRngStream { .. } => Ok(()),
            DebugOp::OpenTestDecision { seat } => decision::check_opening(
                s,
                SeatId(*seat),
                PROBE_KIND,
                &probe_options(),
                PROBE_DEFAULT,
            ),
        }
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Debug { op } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let mut events = Vec::new();
        match op {
            DebugOp::SetWizardGold { wizard, gold } => set_gold(tx, *wizard, *gold)?,
            DebugOp::GiveGold { wizard, amount } => {
                let gold = wizard_gold(tx.state(), *wizard)?;
                let total = gold.checked_add(*amount).ok_or(Reject::Overflow)?;
                set_gold(tx, *wizard, total)?;
            }
            DebugOp::AddUnit { x, y } => {
                tx.create_unit(Unit {
                    x: *x,
                    y: *y,
                    c: Default::default(),
                });
            }
            DebugOp::SetRngStream { name, key, seed } => {
                let stream = StreamKey {
                    name: name.clone(),
                    key: *key,
                };
                tx.insert(stream, Rng::from_seed(u128::from(*seed)));
            }
            DebugOp::OpenTestDecision { seat } => {
                let deadline = tx.state().meta().turn + 1;
                let (_, event) = decision::open(
                    tx,
                    SeatId(*seat),
                    PROBE_KIND,
                    probe_options(),
                    String::from(PROBE_DEFAULT),
                    deadline,
                );
                events.push(event);
            }
        }
        events.insert(
            0,
            (
                EventKind::DebugApplied {
                    op: String::from(op.name()),
                },
                Visibility::All,
            ),
        );
        Ok(events)
    }
}

fn wizard_gold(s: &GameState, wizard: u32) -> Result<i64, Reject> {
    s.wizards
        .get(&WizardId(wizard))
        .map(|w| w.gold)
        .ok_or(Reject::UnknownWizard(wizard))
}

fn set_gold(tx: &mut Tx, wizard: u32, gold: i64) -> Result<(), Reject> {
    if WizardWriter::new(tx, WizardId(wizard)).set_gold(gold) {
        Ok(())
    } else {
        Err(Reject::UnknownWizard(wizard))
    }
}
