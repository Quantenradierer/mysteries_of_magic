//! T-027 acceptance: the coverage check fails on an AT with neither a scenario nor an exclusion.

use mom_scenarios::coverage::{check, parse_exclusions, parse_spec_ids};
use mom_scenarios::suite::SCENARIOS;

const SPEC: &str = include_str!("../../../docs/spec/09-acceptance-tests.md");
const EXCLUDED: &str = include_str!("../excluded.toml");

#[test]
fn spec_lists_every_acceptance_test() {
    let ids = parse_spec_ids(SPEC);
    assert_eq!(ids.len(), 196);
    assert!(ids.iter().any(|id| id == "AT-NFR-03"));
}

#[test]
fn committed_scenarios_and_exclusions_cover_every_at() {
    let ex = parse_exclusions(EXCLUDED).expect("excluded.toml parses");
    let report = check(&parse_spec_ids(SPEC), SCENARIOS, &ex);
    assert!(report.missing.is_empty(), "uncovered: {:?}", report.missing);
    assert!(
        report.unknown.is_empty(),
        "not in spec: {:?}",
        report.unknown
    );
    assert!(report.blank_reasons.is_empty());
    assert!(report.ok());
}

#[test]
fn removing_a_scenario_without_an_exclusion_fails_the_check() {
    let ex = parse_exclusions(EXCLUDED).expect("excluded.toml parses");
    let report = check(&parse_spec_ids(SPEC), &[], &ex);
    assert!(report.missing.iter().any(|id| id == "AT-NFR-03"));
    assert!(!report.ok());
}

#[test]
fn an_exclusion_without_a_reason_fails_the_check() {
    let ex = parse_exclusions("[excluded]\n\"AT-NFR-03\" = \"  \"\n").expect("parses");
    let report = check(&parse_spec_ids(SPEC), SCENARIOS, &ex);
    assert_eq!(report.blank_reasons, vec!["AT-NFR-03".to_string()]);
    assert!(!report.ok());
}

#[test]
fn an_exclusion_for_an_unknown_id_fails_the_check() {
    let ex = parse_exclusions("[excluded]\n\"AT-ZZZ-9\" = \"typo\"\n").expect("parses");
    let report = check(&parse_spec_ids(SPEC), SCENARIOS, &ex);
    assert_eq!(report.unknown, vec!["AT-ZZZ-9".to_string()]);
    assert!(!report.ok());
}

#[test]
fn the_report_names_each_at_with_its_scenario_or_exclusion() {
    let ex = parse_exclusions(EXCLUDED).expect("parses");
    let text = check(&parse_spec_ids(SPEC), SCENARIOS, &ex).render();
    assert!(text.contains("AT-NFR-03"));
    assert!(text.contains("AT-SET-08"));
    assert!(text.contains("T-031"));
}
