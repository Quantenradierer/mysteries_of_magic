//! T-027a acceptance: seeded loops fail outside their stated tolerance and pass inside it.

use mysteries_scenarios::{Rate, Scenario};
use mysteries_std::hash::stream_seed;
use mysteries_std::rng::Rng;

const AT: &str = "AT-TEST-0";

/// One round: a fresh stream per seed, a 30% chance. The seed is mixed first: xoshiro's first
/// output is 0 for any seed below 2^32, so raw seeds would all give the same answer.
fn thirty_percent(seed: u64) -> bool {
    Rng::from_seed(stream_seed(seed, "test:round", 0)).percent(30)
}

#[test]
fn a_seeded_loop_passes_inside_its_tolerance() {
    let s = Scenario::new(AT);
    s.seeded(0..10_000, Rate::percent(30, 2), thirty_percent);
}

#[test]
#[should_panic(expected = "AT-TEST-0: seeded rate")]
fn a_seeded_loop_fails_outside_its_tolerance() {
    let s = Scenario::new(AT);
    s.seeded(0..10_000, Rate::percent(50, 1), thirty_percent);
}

#[test]
#[should_panic(expected = "outside 49.00%..=51.00%")]
fn the_failure_message_states_the_band() {
    let s = Scenario::new(AT);
    s.seeded(0..10_000, Rate::percent(50, 1), thirty_percent);
}

#[test]
fn the_tolerance_edges_are_inclusive() {
    let s = Scenario::new(AT);
    // Exactly the measured rate (fully deterministic over these seeds) with zero tolerance.
    let hits = (0..1_000u64).filter(|&seed| thirty_percent(seed)).count();
    // Permyriad: hits out of 1,000 is hits * 10 out of 10,000.
    let exact = u32::try_from(hits * 10).expect("small");
    s.seeded(0..1_000, Rate::permyriad(exact, 0), thirty_percent);
}
