//! T-118 acceptance: AI turn budgets and the parallel runner.
//!
//! The thread-count and work-budget tests run with every build. AT-MP-08 (14 wizards on
//! 2 × 240 × 160, 10 turns) and the Core-size game (2 × 60 × 40, 5 wizards) measure wall clocks,
//! so they are `#[ignore]`d benchmark-job tests: run them in release mode on the reference machine
//!
//! ```sh
//! cargo test -p mysteries-ai --release --test budgets -- --ignored --nocapture
//! ```

// Wall-clock timing is the point of the benchmark tests (the core never reads a clock; this is a host).
#![allow(clippy::disallowed_methods)]

use std::time::{Duration, Instant};

mod support;
use mysteries_ai::runner::AiLimits;
use support::{ai_game, hashes};

#[test]
fn the_parallel_runner_gives_the_same_game_for_every_thread_count() {
    let play = |threads: usize| {
        let mut g = ai_game(11, 4, (60, 40), AiLimits::work(2_000));
        g.run_parallel(8, &mut || 0, threads).expect("game runs");
        hashes(&g)
    };
    let one = play(1);
    assert!(one.len() > 100, "the AIs sent commands: {}", one.len());
    assert_eq!(one, play(2));
    assert_eq!(one, play(4));
}

#[test]
fn the_wall_clock_hard_limit_ends_the_windows_with_the_commands_applied() {
    let sent = |ms: Option<u64>| {
        let mut limits = AiLimits::work(2_000);
        limits.ms_per_turn = ms;
        let mut g = ai_game(11, 4, (60, 40), limits);
        let mut now = 0u64;
        // Every clock read is 5 ms later, so a 1 ms limit is over at the first check.
        g.run_parallel(
            3,
            &mut || {
                now += 5;
                now
            },
            2,
        )
        .expect("game runs");
        g.host().log().len()
    };
    let free = sent(None);
    let limited = sent(Some(1));
    assert!(
        limited < free,
        "{limited} inputs with the limit, {free} without"
    );
}

#[test]
fn the_parallel_runner_gives_the_ais_a_turn_each() {
    let mut g = ai_game(5, 5, (60, 40), AiLimits::work(2_000));
    g.run_parallel(10, &mut || 0, 4).expect("game runs");
    let state = g.host().state();
    let owners: std::collections::BTreeSet<_> = state
        .cities
        .iter()
        .filter_map(|(id, _)| mysteries_core::cities::owner_of(state, id.0))
        .collect();
    assert_eq!(owners.len(), 5, "every AI still owns a city");
}

/// AT-MP-08 (LP-15, LP-21, NFR-04): 14 wizards on 2 × 240 × 160, 10 turns: distinct banners and
/// starting positions, every AI turn under 5 s. The parallel window of all 14 AIs is timed as a
/// whole, which bounds every single AI's turn.
#[test]
#[ignore = "benchmark job: wall clock, release mode"]
fn at_mp_08_fourteen_wizards_on_a_large_map_stay_under_five_seconds() {
    let mut g = ai_game(1, 14, (240, 160), AiLimits::work(100_000));
    let state = g.host().state();
    assert_eq!(state.map.planes.len(), 2);
    assert!(state
        .map
        .planes
        .iter()
        .all(|p| p.width == 240 && p.height == 160));
    let starts: std::collections::BTreeSet<(u16, u16)> =
        state.cities.iter().map(|(_, c)| (c.x, c.y)).collect();
    assert_eq!(starts.len(), 14, "distinct starting positions");
    let banners: std::collections::BTreeSet<_> =
        state.wizards.iter().map(|(_, w)| w.seat).collect();
    assert_eq!(banners.len(), 14, "distinct seats, so distinct banners");
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get());
    let mut worst = Duration::ZERO;
    for turn in 1..=10 {
        let t = Instant::now();
        g.run_parallel(1, &mut || 0, threads).expect("turn runs");
        let took = t.elapsed();
        eprintln!("turn {turn}: {took:?} on {threads} threads");
        worst = worst.max(took);
    }
    assert!(worst < Duration::from_secs(5), "worst AI turn {worst:?}");
}

/// A Core-size game (2 × 60 × 40, 5 wizards): the AI turn is under 1 s.
#[test]
#[ignore = "benchmark job: wall clock, release mode"]
fn a_core_size_game_takes_under_a_second_per_ai_turn() {
    let mut g = ai_game(3, 5, (60, 40), AiLimits::work(100_000));
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get());
    let mut worst = Duration::ZERO;
    for turn in 1..=10 {
        let t = Instant::now();
        g.run_parallel(1, &mut || 0, threads).expect("turn runs");
        let took = t.elapsed();
        eprintln!("turn {turn}: {took:?}");
        worst = worst.max(took);
    }
    assert!(worst < Duration::from_secs(1), "worst AI turn {worst:?}");
}
