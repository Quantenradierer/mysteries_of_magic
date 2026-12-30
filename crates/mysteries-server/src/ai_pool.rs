//! The AI thread pool of the server (T-118, design; architecture §8, "Time budgets"). Under the
//! simultaneous scheduler every AI seat of a game plans at once: `mysteries_ai`'s parallel runner puts each
//! seat's planning call on one of the pool's threads and applies the commands in seat order, so a game
//! plays out the same on any thread count. The pool is a size and a clock, not a set of idle threads:
//! the runner starts its scoped threads per round, so a game with no AI seat costs none.
//!
//! The server's game actors do not drive AI windows yet; this is the piece they call when they do, and
//! what `tests/ai_pool.rs` and the AT-MP-08 benchmark (`crates/mysteries-ai/tests/budgets.rs`) run.

use std::time::{Duration, Instant};

use mysteries_ai::runner::{AiGame, RunError};
use mysteries_ai::AiPlayer;
use mysteries_core::Command;

/// The environment variable that sets the pool size (`MYSTERIES_SERVER_AI_THREADS`).
pub const THREADS_ENV: &str = "MYSTERIES_SERVER_AI_THREADS";

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AiPool {
    threads: usize,
}

impl AiPool {
    /// A pool of `threads` threads, at least one.
    pub fn new(threads: usize) -> Self {
        Self {
            threads: threads.max(1),
        }
    }

    /// The pool the environment asks for: `MYSTERIES_SERVER_AI_THREADS`, else one thread per core, keeping
    /// one core for the game actors and the sockets when there are several.
    pub fn from_env() -> Self {
        let cores = std::thread::available_parallelism().map_or(1, usize::from);
        let default = if cores > 1 { cores - 1 } else { 1 };
        let threads = std::env::var(THREADS_ENV)
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(default);
        Self::new(threads)
    }

    pub fn threads(&self) -> usize {
        self.threads
    }

    /// Plays `turns` turns of `game`, its AI seats planning on the pool. The per-seat wall-clock
    /// bound is the game's `AiLimits::ms_per_turn`; the clock is this call's own, in milliseconds.
    pub fn play<P: AiPlayer + Send + ?Sized>(
        &self,
        game: &mut AiGame<P>,
        turns: u32,
    ) -> Result<(), RunError> {
        // The server is a host: it owns the clock the AI runner reads (the core never does).
        #[allow(clippy::disallowed_methods)]
        let start = Instant::now();
        let mut clock = move || u64::try_from(start.elapsed().as_millis()).unwrap_or(u64::MAX);
        game.run_parallel(turns, &mut clock, self.threads)
    }

    /// Plans one seat's next command on this pool's threads, within `budget_ms` wall-clock
    /// milliseconds (T-807, AT-MP-08). The plan runs on a pool thread so the game actor never
    /// blocks on a slow or stuck AI; the returned command is applied by the actor in seat order.
    ///
    /// The player is always handed back, even when the plan ran past the budget or the player
    /// refused to plan (`None`): the caller must not submit a command and must leave the seat to
    /// its turn timer, but the AI's memory, hostility and rng stream survive for the next turn
    /// (T-807 review: a dropped player would reset the AI's state).
    pub fn plan<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (Option<Command>, P) {
        self.run_with_budget(player, budget, budget_ms, |p, b| p.next_command(b))
    }

    /// Async counterpart of [`Self::plan`] that awaits the pool worker without blocking the
    /// Tokio runtime thread.
    pub async fn plan_async<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (Option<Command>, P) {
        self.run_with_budget_async(player, budget, budget_ms, |p, b| p.next_command(b))
            .await
    }

    /// Plans one AI seat's next battle command (`next_battle_action`) on the pool.
    pub fn plan_battle<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        view: mysteries_session::battle_view::BattleView,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (Option<Command>, P) {
        self.run_with_budget(player, budget, budget_ms, move |p, b| {
            p.next_battle_action(&view, b)
        })
    }

    /// Async counterpart of [`Self::plan_battle`] that awaits the pool worker without blocking
    /// the Tokio runtime thread.
    pub async fn plan_battle_async<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        view: mysteries_session::battle_view::BattleView,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (Option<Command>, P) {
        self.run_with_budget_async(player, budget, budget_ms, move |p, b| {
            p.next_battle_action(&view, b)
        })
        .await
    }

    /// Answers an open decision for an AI seat (`decide`) on the pool.
    pub fn decide<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        decision: mysteries_core::state::Decision,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (String, P) {
        self.run_with_budget(player, budget, budget_ms, move |p, b| {
            p.decide(&decision, b)
        })
    }

    /// Async counterpart of [`Self::decide`] that awaits the pool worker without blocking the
    /// Tokio runtime thread.
    pub async fn decide_async<P: AiPlayer + Send + 'static>(
        &self,
        player: P,
        decision: mysteries_core::state::Decision,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
    ) -> (String, P) {
        self.run_with_budget_async(player, budget, budget_ms, move |p, b| {
            p.decide(&decision, b)
        })
        .await
    }

    async fn run_with_budget_async<P, R, F>(
        &self,
        mut player: P,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
        f: F,
    ) -> (R, P)
    where
        P: AiPlayer + Send + 'static,
        R: Send + 'static,
        F: FnOnce(&mut P, &mut mysteries_ai::Budget) -> R + Send + 'static,
    {
        let (tx, mut rx) = tokio::sync::oneshot::channel();
        tokio::task::spawn_blocking(move || {
            let mut budget = budget;
            budget.deadline_ms = Some(budget_ms);
            let out = f(&mut player, &mut budget);
            let _ = tx.send((out, player, budget));
        });
        let timeout = Duration::from_millis(budget_ms.saturating_add(100));
        let (out, player, _budget) = match tokio::time::timeout(timeout, &mut rx).await {
            Ok(Ok(res)) => res,
            Ok(Err(_)) => panic!("AI worker thread panicked before returning player"),
            Err(_) => {
                eprintln!(
                    "mysteries-server: AI plan exceeded budget ({budget_ms} ms + 100 ms grace); waiting for worker"
                );
                rx.await
                    .expect("AI worker thread panicked before returning player")
            }
        };
        (out, player)
    }

    fn run_with_budget<P, R, F>(
        &self,
        mut player: P,
        budget: mysteries_ai::Budget,
        budget_ms: u64,
        f: F,
    ) -> (R, P)
    where
        P: AiPlayer + Send + 'static,
        R: Send + 'static,
        F: FnOnce(&mut P, &mut mysteries_ai::Budget) -> R + Send + 'static,
    {
        let (tx, rx) = std::sync::mpsc::channel();
        std::thread::spawn(move || {
            let mut budget = budget;
            budget.deadline_ms = Some(budget_ms);
            let out = f(&mut player, &mut budget);
            let _ = tx.send((out, player, budget));
        });
        let (out, player, _budget) = match rx
            .recv_timeout(Duration::from_millis(budget_ms.saturating_add(100)))
        {
            Ok(res) => res,
            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => {
                eprintln!(
                        "mysteries-server: AI plan exceeded budget ({budget_ms} ms + 100 ms grace); waiting for worker"
                    );
                rx.recv()
                    .expect("AI worker thread panicked before returning player")
            }
            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => {
                panic!("AI worker thread panicked before returning player");
            }
        };
        (out, player)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn run_with_budget_does_not_panic_when_exceeding_grace_period() {
        let pool = AiPool::new(1);
        let budget = mysteries_ai::Budget {
            deadline_ms: None,
            work_left: 100,
        };
        let (out, _player) =
            pool.run_with_budget(mysteries_ai::Passive::default(), budget, 10, |_, b| {
                assert_eq!(b.deadline_ms, Some(10));
                std::thread::sleep(Duration::from_millis(160));
                42
            });
        assert_eq!(out, 42);
    }
}
