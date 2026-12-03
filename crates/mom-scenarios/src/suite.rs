//! The scenario registry. The coverage check reads `SCENARIOS`: a scenario that is not listed
//! here does not count.

use mom_core::Command;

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
        // 2 pipeline phases (ADR-0510).
        assert_eq!(s.hashes().len(), 4 + 20 + 2 * (1 + 2));
        assert_eq!(s.hashes(), twin.hashes());
        s.expect_identical_replay();
    }
);

pub const SCENARIOS: &[ScenarioDef] = &[NFR_03_TWO_PLAYS_ONE_SEED];
