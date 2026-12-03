//! Coverage check: every AT ID in `docs/spec/09-acceptance-tests.md` has a scenario in
//! `suite::SCENARIOS` or an entry in `excluded.toml` (`[excluded]` with a reason, or `[pending]`
//! naming the ticket that will land it).

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write;

use serde::Deserialize;

use crate::ScenarioDef;

/// The contents of `excluded.toml`.
#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub struct Exclusions {
    /// AT ID -> why it has no scenario and will not get one until its blocker is resolved.
    pub excluded: BTreeMap<String, String>,
    /// Ticket ID -> the AT IDs that ticket turns into scenarios.
    pub pending: BTreeMap<String, Vec<String>>,
}

pub fn parse_exclusions(text: &str) -> Result<Exclusions, toml::de::Error> {
    toml::from_str(text)
}

/// The AT IDs in the spec's tables: the first cell of each `| AT-… |` row, in document order.
pub fn parse_spec_ids(spec: &str) -> Vec<String> {
    spec.lines()
        .filter_map(|line| line.strip_prefix("| ")?.split(" |").next())
        .filter(|cell| is_at_id(cell))
        .map(str::to_string)
        .collect()
}

fn is_at_id(cell: &str) -> bool {
    cell.starts_with("AT-")
        && cell.len() > 3
        && cell
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '-')
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum How {
    /// Covered by a scenario, which also covers these requirement IDs.
    Scenario(&'static [&'static str]),
    Excluded(String),
    /// Will be covered when this ticket lands.
    Pending(String),
    Missing,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Report {
    /// One row per spec AT, in spec order.
    pub rows: Vec<(String, How)>,
    /// Spec ATs with neither a scenario nor an exclusion.
    pub missing: Vec<String>,
    /// IDs in the exclusions or scenarios that the spec does not list.
    pub unknown: Vec<String>,
    /// Exclusions whose reason is empty or blank.
    pub blank_reasons: Vec<String>,
}

impl Report {
    pub fn ok(&self) -> bool {
        self.missing.is_empty() && self.unknown.is_empty() && self.blank_reasons.is_empty()
    }

    /// A text table: one line per AT, then the totals.
    pub fn render(&self) -> String {
        let mut out = String::new();
        for (at, how) in &self.rows {
            let line = match how {
                How::Scenario(covers) => format!("scenario (covers {})", covers.join(", ")),
                How::Excluded(reason) => format!("excluded: {reason}"),
                How::Pending(ticket) => format!("pending: {ticket}"),
                How::Missing => "MISSING".to_string(),
            };
            let _ = writeln!(out, "{at:<12} {line}");
        }
        let count = |f: fn(&How) -> bool| self.rows.iter().filter(|(_, h)| f(h)).count();
        let _ = writeln!(
            out,
            "{} ATs: {} scenario, {} excluded, {} pending, {} missing",
            self.rows.len(),
            count(|h| matches!(h, How::Scenario(_))),
            count(|h| matches!(h, How::Excluded(_))),
            count(|h| matches!(h, How::Pending(_))),
            self.missing.len(),
        );
        out
    }
}

pub fn check(spec_ids: &[String], registry: &[ScenarioDef], ex: &Exclusions) -> Report {
    let scenarios: BTreeMap<&str, &ScenarioDef> = registry.iter().map(|d| (d.at, d)).collect();
    let pending: BTreeMap<&str, &str> = ex
        .pending
        .iter()
        .flat_map(|(ticket, ids)| ids.iter().map(move |id| (id.as_str(), ticket.as_str())))
        .collect();
    let spec: BTreeSet<&str> = spec_ids.iter().map(String::as_str).collect();

    let mut rows = Vec::new();
    let mut missing = Vec::new();
    for id in spec_ids {
        let how = if let Some(def) = scenarios.get(id.as_str()) {
            How::Scenario(def.covers)
        } else if let Some(reason) = ex.excluded.get(id) {
            How::Excluded(reason.clone())
        } else if let Some(ticket) = pending.get(id.as_str()) {
            How::Pending(ticket.to_string())
        } else {
            missing.push(id.clone());
            How::Missing
        };
        rows.push((id.clone(), how));
    }

    let named = scenarios
        .keys()
        .copied()
        .chain(ex.excluded.keys().map(String::as_str))
        .chain(pending.keys().copied());
    let unknown: BTreeSet<String> = named
        .filter(|id| !spec.contains(id))
        .map(str::to_string)
        .collect();
    let blank_reasons = ex
        .excluded
        .iter()
        .filter(|(_, reason)| reason.trim().is_empty())
        .map(|(id, _)| id.clone())
        .collect();

    Report {
        rows,
        missing,
        unknown: unknown.into_iter().collect(),
        blank_reasons,
    }
}
