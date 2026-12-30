//! Timing tool only: it reads the clock for the gate report, never feeds it into a simulation.
#![allow(clippy::disallowed_methods, clippy::float_arithmetic)]
//! Prints the native run of the vertical-slice gate (T-047): each gate AT's scenario with its
//! time in milliseconds, then the SYS-01 save size. Run with
//! `cargo run -p mysteries-scenarios --example gate --release`.
use std::time::Instant;

use mysteries_persist::GameSetup;
use mysteries_scenarios::suite::{execute_at, GATE_ATS};
use mysteries_scenarios::Scenario;

const SETUP: GameSetup = GameSetup {
    seed: 7,
    width: 60,
    height: 40,
    debug: true,
    new_game: None,
    online: false,
    turn: mysteries_persist::TurnMode::Sequential,
    map_demo: false,
    script_mods: Vec::new(),
};

fn main() {
    let mut failed = 0;
    for at in GATE_ATS {
        let start = Instant::now();
        let ok = std::panic::catch_unwind(|| execute_at(at)).is_ok();
        let ms = start.elapsed().as_secs_f64() * 1000.0;
        if !ok {
            failed += 1;
        }
        println!(
            "{at:<12} {:<5} {ms:>8.2} ms",
            if ok { "pass" } else { "FAIL" }
        );
    }
    // The snapshot of the SYS-01 game: a game with two seats after one full turn and a
    // mid-turn spawn, saved in the format of T-025 (header and deflated MessagePack body).
    let mut s = Scenario::new("AT-SYS-01");
    s.setup_game(&SETUP, 2);
    s.submit(0, mysteries_core::Command::Spawn { x: 3, y: 4 });
    s.ready(0);
    s.submit(1, mysteries_core::Command::Spawn { x: 10, y: 12 });
    s.ready(1);
    s.end_of_turn();
    s.submit(0, mysteries_core::Command::Spawn { x: 3, y: 4 });
    println!("SYS-01 save size: {} bytes", s.save_and_reload(&SETUP));
    println!("gate ATs failed: {failed} of {}", GATE_ATS.len());
    assert_eq!(failed, 0);
}
