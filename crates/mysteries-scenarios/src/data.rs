//! Data scenarios (T-119a, architecture §13): JSON files a mod author writes to test a data mod
//! without a Rust toolchain. `mysteries-mod test` runs them through `run`.
//!
//! File format, version 1:
//!
//! ```json
//! {
//!   "schemaVersion": 1,
//!   "id": "startup",
//!   "setup": { "seed": 1, "seats": 2 },
//!   "steps": [
//!     { "seat": 0, "command": { "t": "Debug", "op": { "op": "GiveGold", "wizard": 1, "amount": "100" } } },
//!     { "seat": 0, "command": { "t": "Debug", "op": { "op": "GiveGold", "wizard": 99, "amount": "1" } }, "expect": "refused" }
//!   ]
//! }
//! ```
//!
//! `setup` builds a debug game on the mod's content (`Scenario::hotseat`). Each step submits its
//! `command` (a `mysteries_core::Command` in its serde JSON form) as `seat`; `expect` is `accepted`
//! (the default) or `refused`, and a refused step must change nothing. The run ends with a replay
//! check: the logged game replays from its start to the same hashes.
//!
//! Stat expectations are not in version 1: core stats are not registered yet (T-029b).
//! Failures come back as text that names the JSON path of the step (`steps[1]`) or of the field
//! that did not parse (`steps[0].command.op`).

use std::cell::Cell;
use std::panic::{catch_unwind, AssertUnwindSafe};

use mysteries_core::Command;
use mysteries_modhost::Content;
use serde::Deserialize;

use crate::Scenario;

/// The only scenario file version this build reads.
pub const SCHEMA_VERSION: u32 = 1;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct DataScenario {
    pub schema_version: u32,
    pub id: String,
    pub setup: Setup,
    #[serde(default)]
    pub steps: Vec<Step>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Setup {
    pub seed: u64,
    pub seats: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Step {
    pub seat: u8,
    pub command: Command,
    #[serde(default)]
    pub expect: Expect,
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Expect {
    #[default]
    Accepted,
    Refused,
}

/// What a passing run did.
#[derive(Debug, PartialEq, Eq)]
pub struct Summary {
    pub id: String,
    pub steps: usize,
}

/// Parse one scenario file. The error names the JSON path of the bad field.
pub fn parse(text: &str) -> Result<DataScenario, String> {
    let mut de = serde_json::Deserializer::from_str(text);
    let scenario: DataScenario = serde_path_to_error::deserialize(&mut de).map_err(|e| {
        let path = e.path().to_string();
        let inner = e.into_inner();
        if path == "." {
            inner.to_string()
        } else {
            format!("{path}: {inner}")
        }
    })?;
    if scenario.schema_version != SCHEMA_VERSION {
        return Err(format!(
            "schemaVersion: unsupported {} (this build reads {SCHEMA_VERSION})",
            scenario.schema_version
        ));
    }
    Ok(scenario)
}

/// Parse and run one scenario on `content`. A failed check, or a refused or accepted command
/// that differs from `expect`, comes back as an error naming the step's JSON path.
pub fn run(text: &str, content: Content) -> Result<Summary, String> {
    let scenario = parse(text)?;
    let steps = scenario.steps.len();
    let id = scenario.id.clone();
    let setup = &scenario.setup;

    // The scenario helpers panic on a failed check. Catch the panic and report it as this
    // scenario's error; the default hook would print the same text a second time.
    let step_now = Cell::new(None::<usize>);
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(|_| {}));
    let outcome = catch_unwind(AssertUnwindSafe(|| {
        let mut s = Scenario::new("data");
        s.with_content(content);
        s.hotseat(setup.seed, setup.seats);
        for (i, step) in scenario.steps.iter().enumerate() {
            step_now.set(Some(i));
            match step.expect {
                Expect::Accepted => {
                    s.submit(step.seat, step.command.clone());
                }
                Expect::Refused => s.expect_refused(step.seat, step.command.clone()),
            }
        }
        step_now.set(None);
        s.expect_identical_replay();
    }));
    std::panic::set_hook(previous);

    match outcome {
        Ok(()) => Ok(Summary { id, steps }),
        Err(payload) => {
            let text = panic_text(&*payload);
            Err(match step_now.get() {
                Some(i) => format!("steps[{i}]: {text}"),
                None => format!("replay: {text}"),
            })
        }
    }
}

fn panic_text(payload: &(dyn std::any::Any + Send)) -> String {
    if let Some(text) = payload.downcast_ref::<String>() {
        text.clone()
    } else if let Some(text) = payload.downcast_ref::<&str>() {
        (*text).to_string()
    } else {
        "scenario failed".to_string()
    }
}
