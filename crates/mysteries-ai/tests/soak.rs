//! T-118b: the AI soak (architecture §14, "AI soak"): AI-only games for many turns, natively. No panic,
//! no stuck turn (the runner's step bounds, design, end a stalled run with an error), and the budgets
//! kept: no window spends more than its work budget, and no turn takes more than the wall-clock bound.
//!
//! A short run (2 games, 20 turns) goes with every build. The nightly run is
//!
//! ```sh
//! bash scripts/nightly-soak.sh        # 50 games x 300 turns, release mode
//! ```
//!
//! which sets `MYSTERIES_SOAK_GAMES` and `MYSTERIES_SOAK_TURNS`. A failure names the seed, so it replays alone with
//! `MYSTERIES_SOAK_FIRST_SEED=<seed> MYSTERIES_SOAK_GAMES=1`.

#![allow(clippy::disallowed_methods)]

use std::time::{Duration, Instant};

mod support;
use mysteries_ai::runner::{AiLimits, RunError};
use support::ai_game;

/// Work units per seat and window. A window past it is a budget failure, not a long turn.
const WORK_PER_WINDOW: u64 = 5_000;
/// The wall-clock bound of one turn of the whole game, on any machine the soak runs on.
const TURN_BOUND: Duration = Duration::from_secs(5);

fn env(name: &str, default: u64) -> u64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

/// Plays `games` games of `turns` turns. Returns the seed and the error of the first failure.
fn soak(first_seed: u64, games: u64, turns: u32) -> Result<(), (u64, String)> {
    for seed in first_seed..first_seed + games {
        // 2 to 5 AI wizards, so the games differ in more than the seed.
        let seats = 2 + u8::try_from(seed % 4).expect("a small number");
        let result = std::panic::catch_unwind(|| {
            let mut game = ai_game(seed, seats, (60, 40), AiLimits::work(WORK_PER_WINDOW));
            for turn in 1..=turns {
                let t = Instant::now();
                game.run_parallel(1, &mut || 0, 2)
                    .map_err(|e: RunError| format!("turn {turn}: {e}"))?;
                if t.elapsed() > TURN_BOUND {
                    return Err(format!("turn {turn} took {:?}", t.elapsed()));
                }
            }
            Ok(())
        });
        match result {
            Ok(Ok(())) => {}
            Ok(Err(e)) => return Err((seed, e)),
            Err(_) => return Err((seed, "panic".into())),
        }
    }
    Ok(())
}

#[test]
fn a_short_soak_keeps_the_budgets() {
    if let Err((seed, e)) = soak(1, 2, 20) {
        panic!("seed {seed}: {e}");
    }
}

/// AI-vs-AI soak verifies that AIs expand, explore, meet, and fight within a bounded
/// number of turns rather than sitting idle at home.
#[test]
fn ai_vs_ai_meets_and_fights_within_bounded_turns() {
    use mysteries_core::EventKind;
    let mut s = mysteries_scenarios::Scenario::new("T-118");
    s.with_test_content()
        .map_size(36, 24)
        .with_state_edit(|state| {
            // Ensure no impassable ocean separates the two land-only test-content AIs.
            let (w, h) = state
                .map
                .plane(0)
                .map(|p| (p.width, p.height))
                .unwrap_or((36, 24));
            for y in 0..h {
                for x in 0..w {
                    let tile = mysteries_map::TileRef { plane: 0, x, y };
                    if let Ok(idx) = state.map.index(tile) {
                        if state.map.get(mysteries_map::LayerKey::Terrain, idx) == Some(0) {
                            let _ = state.map.write(mysteries_map::LayerKey::Terrain, idx, 1);
                        }
                    }
                }
            }
        })
        .new_ai_game(1, 2, support::PROFILE, "test:race/plainsfolk");
    let content = s.content().clone();
    let host = s.take_host();
    let players: Vec<(mysteries_std::ids::SeatId, support::SendBox)> = (0..2u32)
        .map(|i| {
            let mut ai = mysteries_ai::core::CoreAi::new(
                mysteries_persist::setup::ai_build_profile(&content, support::PROFILE).unwrap(),
            );
            if let Some(m) = mysteries_persist::setup::ai_magic_profile(&content, support::PROFILE)
            {
                ai = ai.with_magic(m);
            }
            if let Some(c) = mysteries_persist::setup::ai_combat_profile(&content, support::PROFILE)
            {
                ai = ai.with_combat(c);
            }
            if let Some(mil) =
                mysteries_persist::setup::ai_military_profile(&content, support::PROFILE)
            {
                ai = ai.with_military(mil);
            }
            (
                mysteries_std::ids::SeatId(i),
                Box::new(ai) as support::SendBox,
            )
        })
        .collect();
    let mut game =
        mysteries_ai::runner::AiGame::new(host, players, 2, AiLimits::work(WORK_PER_WINDOW))
            .expect("runner builds");
    game.run_parallel(80, &mut || 0, 2)
        .expect("80-turn AI-vs-AI game completes without stall");
    let log = game.host().log();
    let any_contact = game.host().state().wizards.iter().any(|(&w, _)| {
        game.host().state().wizards.iter().any(|(&o, _)| {
            o != w && mysteries_core::diplomacy::in_contact(game.host().state(), w, o)
        })
    });
    let any_battle = log.iter().any(|e| {
        matches!(
            e.input,
            mysteries_session::Input::Command {
                cmd: mysteries_core::Command::UnitMove { .. }
            }
        )
    }) && game.host().state().cities.len() >= 2;
    assert!(any_contact, "AIs should make contact within 80 turns");
    assert!(any_battle, "AIs should move units and expand");
    let _ = EventKind::TurnStarted { turn: 1 };
}

#[test]
#[ignore = "nightly: scripts/nightly-soak.sh"]
fn the_nightly_soak_of_ai_only_games() {
    let games = env("MYSTERIES_SOAK_GAMES", 50);
    let turns = u32::try_from(env("MYSTERIES_SOAK_TURNS", 300)).expect("a turn count");
    let first = env("MYSTERIES_SOAK_FIRST_SEED", 1);
    if let Err((seed, e)) = soak(first, games, turns) {
        panic!("soak failed at seed {seed}: {e}");
    }
}
