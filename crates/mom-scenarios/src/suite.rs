//! The scenario registry. The coverage check reads `SCENARIOS`: a scenario that is not listed
//! here does not count.

use mom_core::Command;
use mom_modhost::Record;
use mom_rules_classic::calendar::{date, Date};

use crate::{scenario, Scenario, ScenarioDef};

const SEED: u64 = 7;

/// The same inputs, in the same order, from the same seed, give the same hashes (NFR-03).
fn play(s: &mut Scenario) {
    for _turn in 0..2 {
        for seat in 0..2u8 {
            s.submit(
                seat,
                Command::Spawn {
                    x: 3 + u16::from(seat),
                    y: 4,
                },
            );
            s.submit(seat, Command::Spawn { x: 10, y: 12 });
            s.submit(seat, Command::Roll { sides: 6 });
            s.submit(seat, Command::Roll { sides: 20 });
            s.ready(seat);
        }
        s.end_of_turn();
    }
}

scenario!(
    NFR_03_TWO_PLAYS_ONE_SEED,
    "AT-NFR-03",
    covers = ["NFR-03"],
    |s| {
        s.with_test_content().hotseat(SEED, 2);
        let mut twin = Scenario::new("AT-NFR-03");
        twin.with_test_content().hotseat(SEED, 2);
        play(s);
        play(&mut twin);
        // 4 setup commands, 20 inputs, and each of the 2 turns' end of turn: its TurnEnd and its
        // 3 pipeline phases, the last being turn start (ADR-0510, T-030).
        assert_eq!(s.hashes().len(), 4 + 20 + 2 * (1 + 3));
        assert_eq!(s.hashes(), twin.hashes());
        s.expect_identical_replay();
    }
);

// Turn 1 is January 1400; 13 ended turns later it is February 1401 (AT-TRN-01).
scenario!(TRN_01_CALENDAR, "AT-TRN-01", covers = ["TRN-01"], |s| {
    s.with_test_content().hotseat(SEED, 1);
    let start_year = match &s
        .content()
        .get("test:ruleConstants/core")
        .expect("present")
        .record
    {
        Record::RuleConstants(r) => r.values["calendarStartYear"],
        other => panic!("not ruleConstants: {other:?}"),
    };
    assert_eq!(start_year, 1400);
    let turn = |s: &crate::Scenario| s.state().meta().turn;
    assert_eq!(
        date(turn(s), start_year),
        Some(Date {
            year: 1400,
            month: 0
        })
    );
    for _ in 0..13 {
        s.ready(0);
        s.end_of_turn();
    }
    assert_eq!(turn(s), 14);
    assert_eq!(
        date(turn(s), start_year),
        Some(Date {
            year: 1401,
            month: 1
        })
    );
});

pub const SCENARIOS: &[ScenarioDef] = &[NFR_03_TWO_PLAYS_ONE_SEED, TRN_01_CALENDAR];
