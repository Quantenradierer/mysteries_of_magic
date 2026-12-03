//! Prints the AT coverage report and exits non-zero when the check fails.
//! Run: `cargo run -p mom-scenarios --example coverage`

use mom_scenarios::coverage::{check, parse_exclusions, parse_spec_ids};
use mom_scenarios::suite::SCENARIOS;

fn main() {
    let spec = include_str!("../../../docs/spec/09-acceptance-tests.md");
    let ex = parse_exclusions(include_str!("../excluded.toml")).expect("excluded.toml parses");
    let report = check(&parse_spec_ids(spec), SCENARIOS, &ex);
    print!("{}", report.render());
    if !report.ok() {
        eprintln!(
            "coverage check failed: missing {:?}, unknown {:?}, blank reasons {:?}",
            report.missing, report.unknown, report.blank_reasons
        );
        std::process::exit(1);
    }
}
