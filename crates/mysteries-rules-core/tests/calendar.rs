//! Calendar (TRN-01): the date is a pure function of the turn and the start year from content.

use mysteries_rules_core::calendar::{date, Date};

#[test]
fn turn_one_is_the_first_month_of_the_start_year() {
    assert_eq!(
        date(1, 1400),
        Some(Date {
            year: 1400,
            month: 0
        })
    );
}

#[test]
fn december_is_followed_by_january_of_the_next_year() {
    assert_eq!(
        date(12, 1400),
        Some(Date {
            year: 1400,
            month: 11
        })
    );
    assert_eq!(
        date(13, 1400),
        Some(Date {
            year: 1401,
            month: 0
        })
    );
}

#[test]
fn thirteen_ended_turns_read_the_next_year_one_month_on() {
    // Turn 14 follows 13 ended turns: February 1401.
    assert_eq!(
        date(14, 1400),
        Some(Date {
            year: 1401,
            month: 1
        })
    );
}

#[test]
fn year_overflow_is_none() {
    assert_eq!(date(u32::MAX, i64::MAX), None);
}
