//! The unit table's thresholds (SYS-06; design): the count is
//! taken before the unit is created; a human's unit is refused above 980, an AI's or a neutral
//! unit above 950, and every creator is refused at 1,000. Exempt creators face only the limit.

use mysteries_core::state::RuleProfile;
use mysteries_rules_core::capacity::UnitCapacity;

fn caps() -> UnitCapacity {
    UnitCapacity {
        table_limit: 1000,
        refuse_human: 980,
        refuse_ai: 950,
    }
}

#[test]
fn a_human_unit_is_admitted_through_980_and_refused_above() {
    let c = caps();
    assert!(c.admits(980, Some(RuleProfile::Human)));
    assert!(!c.admits(981, Some(RuleProfile::Human)));
}

#[test]
fn an_ai_or_neutral_unit_is_admitted_through_950_and_refused_above() {
    let c = caps();
    assert!(c.admits(950, Some(RuleProfile::Ai)));
    assert!(!c.admits(951, Some(RuleProfile::Ai)));
    assert!(c.admits(950, None));
    assert!(!c.admits(951, None));
}

#[test]
fn the_table_limit_refuses_every_owner() {
    let c = caps();
    assert!(!c.admits(1000, Some(RuleProfile::Human)));
    assert!(!c.admits(1000, Some(RuleProfile::Ai)));
    assert!(!c.admits(1000, None));
}

#[test]
fn an_exempt_creator_is_refused_only_at_the_table_limit() {
    let c = caps();
    assert!(c.admits_exempt(981));
    assert!(c.admits_exempt(999));
    assert!(!c.admits_exempt(1000));
}

#[test]
fn a_unit_build_is_tried_only_while_one_more_stays_under_the_limit() {
    let c = caps();
    assert!(c.has_build_room(998));
    assert!(!c.has_build_room(999));
    assert!(!c.has_build_room(1000));
}
