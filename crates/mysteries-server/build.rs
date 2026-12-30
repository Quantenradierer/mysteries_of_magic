//! Captures git commit, dirty state, and UTC build timestamp at compile time so
//! `mysteries-server` can report its exact build in `/version`, `--version`, logs,
//! panics, and bug reports.

use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

fn main() {
    println!("cargo:rerun-if-env-changed=MYSTERIES_GIT_SHA");
    println!("cargo:rerun-if-env-changed=MYSTERIES_BUILD_TIME");

    let (git_sha, git_dirty) = resolve_git_info();
    let build_time = resolve_build_time();

    println!("cargo:rustc-env=MYSTERIES_GIT_SHA={git_sha}");
    println!("cargo:rustc-env=MYSTERIES_GIT_DIRTY={git_dirty}");
    println!("cargo:rustc-env=MYSTERIES_BUILD_TIME={build_time}");
}

fn resolve_git_info() -> (String, bool) {
    if let Ok(sha) = std::env::var("MYSTERIES_GIT_SHA") {
        let trimmed = sha.trim();
        if !trimmed.is_empty() {
            return (trimmed.to_owned(), false);
        }
    }

    if let Some(head_path) = git_output(&["rev-parse", "--git-path", "HEAD"]) {
        println!("cargo:rerun-if-changed={head_path}");
    }
    if let Some(ref_name) = git_output(&["symbolic-ref", "-q", "HEAD"]) {
        if let Some(ref_path) = git_output(&["rev-parse", "--git-path", &ref_name]) {
            println!("cargo:rerun-if-changed={ref_path}");
        }
    }

    let sha = git_output(&["rev-parse", "--short=12", "HEAD"]).unwrap_or_else(|| "unknown".into());
    let dirty = git_output(&["status", "--porcelain"]).is_some_and(|out| !out.is_empty());
    (sha, dirty)
}

fn git_output(args: &[&str]) -> Option<String> {
    let out = Command::new("git").args(args).output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8(out.stdout).ok()?;
    Some(text.trim().to_owned())
}

#[allow(clippy::disallowed_methods)]
fn resolve_build_time() -> String {
    if let Ok(ts) = std::env::var("MYSTERIES_BUILD_TIME") {
        let trimmed = ts.trim();
        if !trimmed.is_empty() {
            return trimmed.to_owned();
        }
    }
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    format_utc_iso8601(secs)
}

/// Converts Unix epoch seconds to `YYYY-MM-DDTHH:MM:SSZ` using Howard Hinnant's
/// civil-from-days integer algorithm.
fn format_utc_iso8601(epoch_secs: u64) -> String {
    let days = (epoch_secs / 86_400) as i64;
    let rem = epoch_secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + i64::from(month <= 2);

    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}
