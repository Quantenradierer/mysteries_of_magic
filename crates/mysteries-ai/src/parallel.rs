//! Parallel AI planning (T-118, design; architecture §8, "Time budgets"): under the simultaneous
//! scheduler every AI seat plans at once, one planning call per seat and round.
//!
//! A round has three steps. (1) Every seat takes the previous round's accepted batch into its view
//! and plans its next command, all seats on a pool of threads: each job reads the host's state and
//! writes only its own seat. (2) The host applies the commands one by one in seat order, the way a
//! simultaneous host applies the commands that reach it. (3) The accepted batches become the next
//! round's observation. A command the host refuses is planned again next round from the newer view,
//! except when it was the first accepted-or-refused command of its round (planned from the current
//! view): then the seat's window ends, as in the sequential runner.
//!
//! The result does not depend on the number of threads: a job is a pure function of its seat's
//! player and view, and the host sees the commands in seat order. `threads = 1` runs the same rounds
//! inline and gives the same log.

extern crate std;

use alloc::collections::BTreeMap;
use alloc::vec::Vec;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

use mysteries_core::patch::Patch;
use mysteries_core::state::{Decision, GameState};
use mysteries_core::{Command, Event};
use mysteries_session::filter::{apply, filter, filter_events};
use mysteries_session::view::ViewScope;
use mysteries_session::HostMsg;
use mysteries_std::ids::DecisionId;

use crate::runner::{AiGame, AiSeat, RunError, StallKind};
use crate::{AiError, AiPlayer, Budget};

/// What one round tells a seat's job: the batch to observe and, when the seat plans, how.
struct Slot {
    budget: Budget,
    /// The seat still plans in this window.
    active: bool,
    /// Accepted commands of the seat in this window (the `steps_per_window` bound).
    steps: u32,
    /// An open decision of the seat, answered instead of planning.
    decision: Option<(DecisionId, Decision)>,
    /// The job's answer: the command the seat sends this round.
    out: Option<Command>,
    err: Option<AiError>,
}

/// The accepted batch of a round, for every seat to observe.
struct Batch {
    patch: Patch,
    events: Vec<Event>,
}

fn batch_of(msgs: &[HostMsg]) -> Option<Batch> {
    if msgs.is_empty() {
        return None;
    }
    let ops = msgs
        .iter()
        .flat_map(|m| m.patch.ops.iter().cloned())
        .collect();
    let events = msgs.iter().flat_map(|m| m.events.iter().cloned()).collect();
    Some(Batch {
        patch: Patch { ops },
        events,
    })
}

/// One seat's job: observe the batch, then plan.
fn job<P: AiPlayer + ?Sized>(
    ai: &mut AiSeat<P>,
    slot: &mut Slot,
    state: &GameState,
    batch: Option<&Batch>,
) {
    slot.out = None;
    if let Some(b) = batch {
        let scope = ViewScope::Seat(ai.seat);
        let view_patch = filter(&ai.prev, state, scope, &b.patch);
        let seen = filter_events(state, scope, &b.events);
        apply(&mut ai.prev, &view_patch);
        if let Err(e) = ai.player.observe(&seen, &view_patch) {
            slot.err = Some(e);
            return;
        }
    }
    if !slot.active {
        return;
    }
    if let Some((id, decision)) = &slot.decision {
        let option = ai.player.decide(decision, &mut slot.budget);
        slot.out = Some(Command::Decide {
            decision: id.0,
            option,
        });
        return;
    }
    // One unit per planning call, so a player that never spends still runs out.
    if !slot.budget.spend(1) {
        slot.active = false;
        return;
    }
    slot.out = ai.player.next_command(&mut slot.budget);
    if slot.out.is_none() {
        slot.active = false;
    }
}

/// Runs `job` for every seat on up to `threads` threads. Seats are taken from a shared counter, so
/// a slow seat does not hold the others back; each seat is touched by one thread only.
fn run_jobs<P: AiPlayer + Send + ?Sized>(
    seats: &mut [AiSeat<P>],
    slots: &mut [Slot],
    state: &GameState,
    batch: Option<&Batch>,
    threads: usize,
) {
    let n = seats.len();
    if threads <= 1 || n <= 1 {
        for (ai, slot) in seats.iter_mut().zip(slots.iter_mut()) {
            job(ai, slot, state, batch);
        }
        return;
    }
    let items: Vec<Mutex<(&mut AiSeat<P>, &mut Slot)>> = seats
        .iter_mut()
        .zip(slots.iter_mut())
        .map(Mutex::new)
        .collect();
    let next = AtomicUsize::new(0);
    thread::scope(|scope| {
        for _ in 0..threads.min(n) {
            scope.spawn(|| loop {
                let i = next.fetch_add(1, Ordering::Relaxed);
                let Some(item) = items.get(i) else { break };
                let mut guard = item.lock().expect("a seat job panicked");
                let (ai, slot) = &mut *guard;
                job(ai, slot, state, batch);
            });
        }
    });
}

impl<P: AiPlayer + Send + ?Sized> AiGame<P> {
    /// As `run`, with the AI seats planning in parallel on up to `threads` threads (see the module
    /// documentation). `threads = 0` or `1` plans inline. Same bounds as `run`; the
    /// result is the same for every thread count.
    pub fn run_parallel(
        &mut self,
        turns: u32,
        clock: &mut dyn FnMut() -> u64,
        threads: usize,
    ) -> Result<(), RunError> {
        for _ in 0..turns {
            self.turn_start = self.host.log().len();
            loop {
                let msgs = self.host.run_end_of_turn()?;
                self.observe(&msgs)?;
                if !self.host.window_open() {
                    break;
                }
                let before = self.host.log().len();
                self.run_window_parallel(clock, threads)?;
                if self.host.pipeline_position() == 0 {
                    break;
                }
                if self.host.window_open() && self.host.log().len() == before {
                    return Err(self.stall(StallKind::NoProgress, None));
                }
                self.check_turn_inputs(None)?;
            }
        }
        Ok(())
    }

    fn run_window_parallel(
        &mut self,
        clock: &mut dyn FnMut() -> u64,
        threads: usize,
    ) -> Result<(), RunError> {
        let waiting = self.host.awaiting_window();
        self.sync_all_attitudes();
        let mut slots: Vec<Slot> = Vec::new();
        for i in 0..self.seats.len() {
            let seat = self.seats[i].seat;
            let is_waiting = waiting.contains(&seat);
            let deadline = self.limits.ms_per_turn.map(|ms| clock() + ms);
            if is_waiting {
                let turn_seed = self.host.ai_turn_seed(seat);
                self.seats[i].player.begin_turn(turn_seed);
            }
            slots.push(Slot {
                budget: Budget {
                    deadline_ms: deadline,
                    work_left: self.limits.work_per_turn,
                },
                active: is_waiting,
                steps: 0,
                decision: None,
                out: None,
                err: None,
            });
        }
        let mut pending: Option<Batch> = None;
        loop {
            // Hard limit: a seat past its deadline sends nothing more (architecture §8).
            let now = if slots.iter().any(|s| s.budget.deadline_ms.is_some()) {
                Some(clock())
            } else {
                None
            };
            for slot in &mut slots {
                if slot.budget.exhausted()
                    || matches!((now, slot.budget.deadline_ms), (Some(n), Some(d)) if n >= d)
                {
                    slot.active = false;
                }
            }
            // An open tactical battle of an AI seat is driven one command per round, on its own.
            if let Some((actor, view)) = self.open_battle_actor() {
                let idx = self.seats.iter().position(|a| a.seat == actor);
                if let Some(idx) = idx {
                    self.flush(&mut pending, &mut slots, threads)?;
                    if slots[idx].steps >= self.limits.steps_per_window {
                        return Err(self.stall(StallKind::WindowSteps, Some(actor)));
                    }
                    let cmd = {
                        let slot = &mut slots[idx];
                        self.seats[idx]
                            .player
                            .next_battle_action(&view, &mut slot.budget)
                    };
                    if let Some(cmd) = cmd {
                        slots[idx].steps += 1;
                        match self.submit(actor, cmd) {
                            Some(msg) => pending = batch_of(&[msg]),
                            None => slots[idx].active = false,
                        }
                        self.check_turn_inputs(Some(actor))?;
                        continue;
                    }
                }
            }
            if !slots.iter().any(|s| s.active) {
                break;
            }
            // Open decisions are read here, on the host's state, before the jobs run.
            let mut any_decision = false;
            for i in 0..self.seats.len() {
                let seat = self.seats[i].seat;
                slots[i].decision = if slots[i].active {
                    self.open_decision(seat)
                } else {
                    None
                };
                any_decision |= slots[i].decision.is_some();
            }
            if any_decision {
                self.sync_all_attitudes();
            }
            run_jobs(
                &mut self.seats,
                &mut slots,
                self.host.state(),
                pending.as_ref(),
                threads,
            );
            if let Some(e) = slots.iter_mut().find_map(|s| s.err.take()) {
                return Err(e.into());
            }
            // The host applies the round's commands in seat order. Only the first command of the
            // round was planned from the current view; a later refusal may be a stale plan.
            let mut msgs: Vec<HostMsg> = Vec::new();
            let mut fresh = true;
            let mut outs: BTreeMap<usize, Command> = BTreeMap::new();
            for (i, slot) in slots.iter_mut().enumerate() {
                if let Some(cmd) = slot.out.take() {
                    outs.insert(i, cmd);
                }
            }
            for (i, cmd) in outs {
                let seat = self.seats[i].seat;
                if slots[i].steps >= self.limits.steps_per_window {
                    return Err(self.stall(StallKind::WindowSteps, Some(seat)));
                }
                slots[i].steps += 1;
                match self.submit(seat, cmd) {
                    Some(msg) => {
                        msgs.push(msg);
                        fresh = false;
                    }
                    None => {
                        if fresh {
                            // Planned from the current view and refused: the host ends the window.
                            slots[i].active = false;
                        }
                        // A refusal after another seat's accepted command may be a stale plan.
                    }
                }
                self.check_turn_inputs(Some(seat))?;
            }
            pending = batch_of(&msgs);
        }
        self.flush(&mut pending, &mut slots, threads)?;
        for seat in waiting {
            let msg = self.host.window_done(seat)?;
            self.observe(&[msg])?;
        }
        if self.host.awaiting_neutral() {
            let msg = self.host.neutral_turn()?;
            self.observe(&[msg])?;
        }
        Ok(())
    }

    /// Gives the pending batch to every seat (no planning).
    fn flush(
        &mut self,
        pending: &mut Option<Batch>,
        slots: &mut [Slot],
        threads: usize,
    ) -> Result<(), RunError> {
        let Some(batch) = pending.take() else {
            return Ok(());
        };
        let saved: Vec<bool> = slots.iter().map(|s| s.active).collect();
        for slot in slots.iter_mut() {
            slot.active = false;
        }
        run_jobs(
            &mut self.seats,
            slots,
            self.host.state(),
            Some(&batch),
            threads,
        );
        for (slot, was) in slots.iter_mut().zip(saved) {
            slot.active = was;
        }
        if let Some(e) = slots.iter_mut().find_map(|s| s.err.take()) {
            return Err(e.into());
        }
        Ok(())
    }
}
