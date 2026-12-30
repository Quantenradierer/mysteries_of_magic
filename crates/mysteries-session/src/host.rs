//! The session host: seats in, one ordered log out (architecture §3, §7).

use alloc::boxed::Box;
use alloc::collections::{BTreeMap, BTreeSet};
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_core::units;
use mysteries_core::{
    Command, CommandEnvelope, Event, EventKind, GameState, Patch, Reject, Visibility,
};
use mysteries_map::TileRef;
use mysteries_std::ids::{BattleId, SeatId, WizardId};
use mysteries_std::rng::Rng;

use crate::battle_auto;
use crate::contact;
use crate::pipeline::{PhaseDef, TurnPipeline, AUTOSAVE};
use crate::scheduler::{
    BetweenTurnsScheduler, PauseInvolvedScheduler, SequentialScheduler, SimultaneousScheduler,
    TurnScheduler, UntilContactScheduler,
};
use crate::{Admit, ControllerKind, HostMsg, Input, LogEntry, SessionError};

/// A Continue save the host took (SYS-01, SYS-04, T-054). The host keeps the point and its seq; the
/// bytes are written by the caller (mysteries-persist `save_compact` at that point).
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ContinueSave {
    /// The turn the save is for: the turn an autosave opens, or the current turn for F10.
    pub turn: u32,
    /// The seq of the logged `Autosave` or `ContinueSave` entry that took it.
    pub seq: u64,
}

pub struct SessionHost {
    state: GameState,
    controllers: BTreeMap<SeatId, ControllerKind>,
    scheduler: Box<dyn TurnScheduler>,
    log: Vec<LogEntry>,
    /// The seq of the next accepted input. Refused inputs do not take one.
    next_seq: u64,
    /// The turn-pipeline phases, in order (T-023). Empty means the turn ends with no phases.
    pipeline: TurnPipeline,
    /// The index of the next phase of the running end of turn.
    cursor: usize,
    /// The seat whose `TurnReady` closed the turn. Its phases are logged under this seat.
    closing: Option<SeatId>,
    /// The acting seats of the turn, which the scheduler begins again when the pipeline ends.
    acting: Vec<SeatId>,
    /// The AI seats that have finished in the open window (T-023a). Empty unless the cursor is at a
    /// window phase, and cleared when the window closes.
    window_done: Vec<SeatId>,
    /// Whether the running end of turn is logged (its `TurnEnd` entry, design). Set by the first
    /// run of the end of turn, cleared when the turn finishes.
    turn_end_begun: bool,
    /// The turn the running end of turn began on (SYS-04): the autosave labels its save with the
    /// turn the end of turn opens, whether or not the turn start has run yet.
    turn_end_from: u32,
    /// The Continue saves taken so far, in log order (T-054). Rebuilt by replay.
    continue_saves: Vec<ContinueSave>,
    /// Seats taken over by the AI (T-052a), with the controller kind they had. Host state only:
    /// it is not logged, so a log that holds a takeover does not replay yet.
    taken_over: BTreeMap<SeatId, ControllerKind>,
    /// Cached `self.state.hash()`, cleared/updated whenever `apply_envelope_unhashed` produces a
    /// non-empty patch or a rollback restores `self.state`.
    cached_hash: Option<u64>,
}

/// A battle whose side to act is a human's (T-051b): the battle, its combat turn and the side that
/// acts. The server's combat-turn timer runs from the start of each such turn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct BattleTurn {
    pub battle: u32,
    pub turn: u16,
    pub side: u8,
}

/// A battle that waits for its defender's choice under `defender-choice` (T-093a): the defender's
/// seat, and whether a human answers for it. An AI defender never waits: the host takes quick combat
/// for it (`resolve_ai_defenders`).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct DefenderChoice {
    pub battle: u32,
    pub seat: SeatId,
    pub human: bool,
}

/// Why a log does not replay.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ReplayError {
    /// An input was refused on replay, so the log does not describe a legal game.
    Rejected { index: usize, error: SessionError },
    /// The replayed entry differs from the recorded one (seq, seat, input or hash).
    Diverged { index: usize },
}

/// Whether `cmd` is a player command that a seat's connection (WebSocket or peer) may submit.
/// Host-only setup and system commands (`SetSeat`, `CreateWizard`, `SetCityOwner`,
/// `SetStarting*`, `SetAiProfile`, `SysPhase`) are refused. Toy commands (`Spawn`, `Move`, `Roll`)
/// are allowed only when `allow_toy` is `true`.
pub fn is_player_command(cmd: &Command, allow_toy: bool) -> bool {
    match cmd {
        Command::UnitMove { .. }
        | Command::UnitOrder { .. }
        | Command::Resign
        | Command::UnitDisband { .. }
        | Command::Meld { .. }
        | Command::UnitFoundCity { .. }
        | Command::BattleAct { .. }
        | Command::BattleCast { .. }
        | Command::Decide { .. }
        | Command::CitySetBuild { .. }
        | Command::CitySetQueue { .. }
        | Command::CityCancelBuild { .. }
        | Command::CitySwapBuild { .. }
        | Command::CitySetFarmers { .. }
        | Command::CityBuy { .. }
        | Command::CitySell { .. }
        | Command::CityRename { .. }
        | Command::ItemCreate { .. }
        | Command::ItemEquip { .. }
        | Command::ItemUnequip { .. }
        | Command::ItemSwap { .. }
        | Command::ItemBreak { .. }
        | Command::SetOption { .. }
        | Command::Debug { .. }
        | Command::WizardSetTax { .. }
        | Command::MagicSetSplit { .. }
        | Command::MagicSetLock { .. }
        | Command::AlchemyConvert { .. }
        | Command::ResearchPick { .. }
        | Command::SpellCast { .. }
        | Command::SpellCancel { .. }
        | Command::EnchCancel { .. }
        | Command::Parley { .. }
        | Command::DiploPropose { .. }
        | Command::DiploProposeTerms { .. }
        | Command::WizardSetAutoProduction { .. }
        | Command::Mod { .. } => true,
        Command::Spawn { .. } | Command::Move { .. } | Command::Roll { .. } => allow_toy,
        Command::SysPhase { .. }
        | Command::SetSeat { .. }
        | Command::CreateWizard { .. }
        | Command::SetCityOwner { .. }
        | Command::SetStartingGold { .. }
        | Command::SetStartingWizard { .. }
        | Command::SetStartingSpells { .. }
        | Command::GrantStartingSpells { .. }
        | Command::SetStartingTraits { .. }
        | Command::SetStartingGrade { .. }
        | Command::SetAiProfile { .. }
        | Command::Dispel { .. }
        | Command::EndTurn => false,
    }
}

impl SessionHost {
    /// A host that runs `core.sequential` over the given controllers, starting turn 1 (the
    /// setup window: setup commands are admitted without taking turns).
    pub fn sequential(state: GameState, controllers: BTreeMap<SeatId, ControllerKind>) -> Self {
        Self::with_scheduler(state, controllers, Box::new(SequentialScheduler::default()))
    }

    /// A host that runs `mp.simultaneous` (LP-10) over the given controllers: every acting seat
    /// acts at once, and the turn ends when all are ready (`turn_ready`) or timed out.
    pub fn simultaneous(state: GameState, controllers: BTreeMap<SeatId, ControllerKind>) -> Self {
        Self::with_scheduler(
            state,
            controllers,
            Box::new(SimultaneousScheduler::default()),
        )
    }

    /// A host that runs `mp.simultaneous-until-contact` (T-050a, design): simultaneous until two
    /// wizards' movement reaches overlap, then the pair alternates. Other pairs stay simultaneous.
    pub fn simultaneous_until_contact(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
    ) -> Self {
        Self::with_scheduler(
            state,
            controllers,
            Box::new(UntilContactScheduler::default()),
        )
    }

    /// A host that runs `mp.simultaneous` with the `pause-involved` battle policy (T-051, design,
    /// LP-11): a move into an enemy stack starts a battle, and the seats in it pause while others
    /// keep playing.
    pub fn simultaneous_pause_involved(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
    ) -> Self {
        Self::with_scheduler(
            state,
            controllers,
            Box::new(PauseInvolvedScheduler::default()),
        )
    }

    /// A host that runs `mp.simultaneous` with the `defender-choice` battle policy (T-093a, design,
    /// LP-11): as `pause-involved`, but the defender of a new battle may take quick combat (the
    /// strategic formula) instead of fighting it out. No answer within `DEFENDER_CHOICE_SECS`, or an
    /// AI defender, means quick combat. Playing the first act is the choice of the tactical fight.
    pub fn simultaneous_defender_choice(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
    ) -> Self {
        Self::with_scheduler(
            state,
            controllers,
            Box::new(PauseInvolvedScheduler::defender_choice()),
        )
    }

    /// A host that runs `mp.simultaneous` with the `between-turns` battle policy (T-051a, design,
    /// LP-11): a move into an enemy stack declares a battle and locks both stacks, and the battles
    /// resolve in seeded order once every seat is ready, before the end-of-turn phases.
    pub fn simultaneous_between_turns(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
    ) -> Self {
        Self::with_scheduler(
            state,
            controllers,
            Box::new(BetweenTurnsScheduler::default()),
        )
    }

    fn with_scheduler(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        mut scheduler: Box<dyn TurnScheduler>,
    ) -> Self {
        // Passive seats and defeated seats are left out: their turn is over from the start, so they
        // never block.
        let acting: Vec<SeatId> = controllers
            .iter()
            .filter(|(seat, k)| {
                matches!(k, ControllerKind::Local | ControllerKind::Remote)
                    && !state.wizards.iter().any(|(id, w)| {
                        w.seat == **seat && mysteries_core::outcome::is_defeated(&state, *id)
                    })
            })
            .map(|(seat, _)| *seat)
            .collect();
        let turn_acting: Vec<SeatId> = acting
            .iter()
            .copied()
            .filter(|seat| {
                !state.wizards.iter().any(|(id, w)| {
                    w.seat == *seat && mysteries_rules_core::turn_skip::skips(&state, *id)
                })
            })
            .collect();
        scheduler.begin(state.meta().turn, &turn_acting);
        let mut host = Self {
            state,
            controllers,
            scheduler,
            log: Vec::new(),
            next_seq: 0,
            pipeline: TurnPipeline::default(),
            cursor: 0,
            closing: None,
            acting,
            window_done: Vec::new(),
            turn_end_begun: false,
            turn_end_from: 0,
            continue_saves: Vec::new(),
            taken_over: BTreeMap::new(),
            cached_hash: None,
        };
        host.report_contacts();
        host.report_battles();
        host
    }

    /// Tells the scheduler which seats are in a battle that has not ended (T-051). Read-only, like
    /// `report_contacts`: it runs after every change of state.
    fn report_battles(&mut self) {
        let mut seats = BTreeSet::new();
        for (_, battle) in self.state.battles.iter() {
            for side in &battle.sides {
                let seat = side
                    .wizard
                    .and_then(|w| self.state.wizards.get(&w))
                    .map(|w| w.seat);
                seats.extend(seat);
            }
        }
        let seats: Vec<SeatId> = seats.into_iter().collect();
        self.scheduler.in_battle(&seats);
    }

    /// Tells the scheduler which acting seats' movement reaches overlap now (T-050a). Read-only:
    /// it runs after every change of state, so a replay reports the same pairs.
    fn report_contacts(&mut self) {
        if !self.scheduler.wants_contacts() {
            return;
        }
        let reaches: Vec<(SeatId, BTreeSet<TileRef>)> = self
            .acting
            .iter()
            .filter_map(|&seat| {
                let wizard = self.wizard_for(seat)?;
                Some((seat, contact::movement_reach(&self.state, wizard)))
            })
            .collect();
        let mut pairs = Vec::new();
        for (i, (a, reach_a)) in reaches.iter().enumerate() {
            for (b, reach_b) in &reaches[i + 1..] {
                if !reach_a.is_disjoint(reach_b) {
                    pairs.push((*a, *b));
                }
            }
        }
        self.scheduler.contacts(&pairs);
    }

    /// The end-of-turn pipeline this host runs.
    pub fn pipeline(&self) -> &TurnPipeline {
        &self.pipeline
    }

    /// Sets the turn pipeline. Call it before any input: the log's phases must match it.
    pub fn with_pipeline(mut self, pipeline: TurnPipeline) -> Self {
        self.pipeline = pipeline;
        self
    }

    /// Rebuilds a game from its initial state and log. Every entry must be admitted and must
    /// reproduce its recorded seq, seat, input and hash.
    pub fn replay(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_with(state, controllers, TurnPipeline::default(), log)
    }

    /// As `replay`, with the turn pipeline the log was recorded under.
    pub fn replay_with(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        pipeline: TurnPipeline,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_from_seq_with(state, controllers, pipeline, 0, log)
    }

    /// As `replay`, for a state that already holds every input before `next_seq` (a snapshot).
    /// The first entry must carry seq `next_seq`; the state must be a snapshot point.
    pub fn replay_from_seq(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        next_seq: u64,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_from_seq_with(state, controllers, TurnPipeline::default(), next_seq, log)
    }

    /// `replay_from_seq` with the turn pipeline the log was recorded under.
    pub fn replay_from_seq_with(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        pipeline: TurnPipeline,
        next_seq: u64,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_scheduled(
            state,
            controllers,
            Box::new(SequentialScheduler::default()),
            pipeline,
            next_seq,
            log,
        )
    }

    /// `replay_from_seq_with` for a log recorded under the given scheduler: `core.sequential`
    /// or `mp.simultaneous`, as the game was built (its save's turn mode).
    pub fn replay_scheduled(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        scheduler: Box<dyn TurnScheduler>,
        pipeline: TurnPipeline,
        next_seq: u64,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_scheduled_with(state, controllers, scheduler, pipeline, next_seq, log, true)
    }

    /// Replays a snapshot save's tail commands gracefully when migrating across content, worldgen,
    /// or rule updates: tail commands are executed against the new ruleset without failing if the
    /// resulting state hashes differ from the old ruleset's recorded hashes.
    pub fn replay_scheduled_migrated(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        scheduler: Box<dyn TurnScheduler>,
        pipeline: TurnPipeline,
        next_seq: u64,
        log: &[LogEntry],
    ) -> Result<Self, ReplayError> {
        Self::replay_scheduled_with(
            state,
            controllers,
            scheduler,
            pipeline,
            next_seq,
            log,
            false,
        )
    }

    fn replay_scheduled_with(
        state: GameState,
        controllers: BTreeMap<SeatId, ControllerKind>,
        scheduler: Box<dyn TurnScheduler>,
        pipeline: TurnPipeline,
        next_seq: u64,
        log: &[LogEntry],
        strict_hashes: bool,
    ) -> Result<Self, ReplayError> {
        let mut host = Self::with_scheduler(state, controllers, scheduler).with_pipeline(pipeline);
        host.next_seq = next_seq;
        for (index, entry) in log.iter().enumerate() {
            let prev_len = host.log.len();
            let step = match &entry.input {
                Input::Command {
                    cmd: cmd @ Command::SysPhase { .. },
                } => host.run_phase(entry.seat, cmd.clone()).map(drop),
                Input::Command { cmd } => host.submit(entry.seat, cmd.clone()).map(drop),
                Input::TurnReady => host.turn_ready(entry.seat).map(drop),
                Input::WindowDone => host.window_done(entry.seat).map(drop),
                Input::TurnEnd => host.replay_turn_end(entry.seat).map(drop),
                // The checkpoint can be the pipeline's last phase (option `core.autosave-keeps-moves`
                // off), so the pipeline is settled after it, as after any phase.
                Input::Autosave => host.autosave_phase(entry.seat).map(|_| host.settle()),
                Input::ContinueSave => host.continue_save(entry.seat).map(drop),
                // The decisions' `Decide` entries were replayed above; this entry only readies.
                Input::Timeout => host.close_timeout(entry.seat).map(drop),
                Input::BattleTimeout => host.close_battle_timeout(entry.seat).map(drop),
            };
            if strict_hashes {
                step.map_err(|error| ReplayError::Rejected { index, error })?;
                // A replayed step appends exactly the entry it was recorded as.
                if host.log.len() != index + 1 || host.log[index] != *entry {
                    return Err(ReplayError::Diverged { index });
                }
            } else {
                match step {
                    Ok(()) => {
                        if host.log.len() != prev_len + 1 {
                            return Err(ReplayError::Diverged { index });
                        }
                    }
                    Err(_) => {
                        host.next_seq = host.next_seq.max(entry.seq.saturating_add(1));
                    }
                }
            }
        }
        Ok(host)
    }

    /// Submits a command from a player seat (a WebSocket client or WebRTC peer). Unlike
    /// [`Self::submit`], which is also used by host-internal setup and log replay, this enforces
    /// [`is_player_command`] so a seat cannot inject setup or system commands, or toy commands
    /// outside a toy ruleset.
    pub fn submit_player(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        let allow_toy = !self.state.ruleset().forbid_toy_commands;
        if !is_player_command(&cmd, allow_toy) {
            return Err(SessionError::SystemOnly);
        }
        self.submit(seat, cmd)
    }

    /// A command from an authenticated seat. The seat comes from the transport, never the payload.
    pub fn submit(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if matches!(cmd, Command::SysPhase { .. }) {
            return Err(SessionError::SystemOnly);
        }
        if let Admit::Reject(error) = self.admit(seat, &cmd) {
            return Err(error);
        }
        let is_setup = matches!(
            cmd,
            Command::SetSeat { .. }
                | Command::CreateWizard { .. }
                | Command::SetCityOwner { .. }
                | Command::SetStartingGold { .. }
        );
        if !is_setup && self.wizard_for(seat).is_none() {
            return Err(SessionError::NoWizard(seat.0));
        }
        // First arrival (T-050, design): the stack walks only up to the tile before one an
        // enemy holds. Under `pause-involved` a move into an enemy is an attack instead (T-051,
        // design). The logged command is the clipped one, so replay reproduces it.
        let mut held = None;
        let cmd = match cmd {
            Command::UnitMove { units, path } if self.scheduler.first_arrival() => {
                let stop = if self.scheduler.attacks_on_arrival() {
                    units::attack_arrival_stop(&self.state, seat, &path)
                } else {
                    units::first_arrival_stop(&self.state, seat, &path)
                };
                match stop {
                    None => Command::UnitMove { units, path },
                    Some(stop) if stop < 2 => {
                        return Err(SessionError::Core(Reject::EnemyOnPath(stop as u32)))
                    }
                    Some(stop) => {
                        held = Some(path[stop]);
                        Command::UnitMove {
                            units,
                            path: path[..stop].to_vec(),
                        }
                    }
                }
            }
            other => other,
        };
        let seq = self.next_seq;
        let env = CommandEnvelope {
            seq,
            seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        let out = self.apply_with_hash_cache(&env)?;
        self.scheduler.applied(seat, &cmd);
        // Any seat whose wizard was defeated (by Resign, city capture, or battle loss) leaves the
        // acting seats and is marked ready so the remaining players' turn progression never stalls.
        self.retire_defeated_seats();
        self.report_contacts();
        self.report_battles();
        self.record(seq, seat, Input::Command { cmd }, out.hash);
        let mut events = out.events;
        if let Some(tile) = held {
            events.push(Event {
                kind: EventKind::MoveInterrupted {
                    x: tile.x,
                    y: tile.y,
                },
                turn: self.state.meta().turn,
                seq,
                vis: Visibility::Tile {
                    plane: tile.plane,
                    x: tile.x,
                    y: tile.y,
                },
            });
        }
        Ok(HostMsg {
            seq,
            events,
            patch: out.patch,
            hash: out.hash,
        })
    }

    /// The seat has finished its actions for this turn. Any open decision for `seat` whose
    /// deadline has been reached (`deadline <= current_turn`) is resolved to its default first
    /// (), logged as `Decide` before `TurnReady`.
    pub fn turn_ready(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if mysteries_core::outcome::is_ended(&self.state)
            || self
                .state
                .wizards
                .iter()
                .find(|(_, w)| w.seat == seat)
                .is_some_and(|(id, _)| mysteries_core::outcome::is_defeated(&self.state, *id))
        {
            return Err(SessionError::Core(Reject::GameOver));
        }
        if !self.scheduler.may_act(seat) {
            return Err(SessionError::NotYourTurn);
        }
        let current_turn = self.state.meta().turn;
        let expired: Vec<(u32, alloc::string::String)> = self
            .state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == seat && d.deadline <= current_turn)
            .map(|(id, d)| (id.0, d.default.clone()))
            .collect();
        let mut answered = Vec::new();
        if !expired.is_empty() {
            let saved_state = self.state.clone();
            let saved_hash = self.cached_hash;
            let saved_len = self.log.len();
            let saved_seq = self.next_seq;
            for (decision, option) in expired {
                match self.submit(seat, Command::Decide { decision, option }) {
                    Ok(msg) => answered.push(msg),
                    Err(error) => {
                        self.state = saved_state;
                        self.cached_hash = saved_hash;
                        self.log.truncate(saved_len);
                        self.next_seq = saved_seq;
                        return Err(error);
                    }
                }
            }
        }
        let seq = self.next_seq;
        self.scheduler.ready(seat);
        self.closing = Some(seat);
        let mut msg = self.record_ready(seq, seat, Input::TurnReady);
        for answer in answered {
            msg.patch.ops.extend(answer.patch.ops);
            msg.events.extend(answer.events);
        }
        Ok(msg)
    }

    /// Marks `seat` ready as [`Self::turn_ready`], returning every produced message in sequence
    /// order: any auto-answered expired `Decide` messages first, followed by `TurnReady`.
    /// Streaming transports (server, hotseat) must broadcast every message so clients never see a
    /// skipped sequence number (playtest #1).
    pub fn turn_ready_msgs(&mut self, seat: SeatId) -> Result<Vec<HostMsg>, SessionError> {
        self.check_seat(seat)?;
        if mysteries_core::outcome::is_ended(&self.state)
            || self
                .state
                .wizards
                .iter()
                .find(|(_, w)| w.seat == seat)
                .is_some_and(|(id, _)| mysteries_core::outcome::is_defeated(&self.state, *id))
        {
            return Err(SessionError::Core(Reject::GameOver));
        }
        if !self.scheduler.may_act(seat) {
            return Err(SessionError::NotYourTurn);
        }
        let current_turn = self.state.meta().turn;
        let expired: Vec<(u32, alloc::string::String)> = self
            .state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == seat && d.deadline <= current_turn)
            .map(|(id, d)| (id.0, d.default.clone()))
            .collect();
        let mut out = Vec::new();
        if !expired.is_empty() {
            let saved_state = self.state.clone();
            let saved_hash = self.cached_hash;
            let saved_len = self.log.len();
            let saved_seq = self.next_seq;
            for (decision, option) in expired {
                match self.submit(seat, Command::Decide { decision, option }) {
                    Ok(msg) => out.push(msg),
                    Err(error) => {
                        self.state = saved_state;
                        self.cached_hash = saved_hash;
                        self.log.truncate(saved_len);
                        self.next_seq = saved_seq;
                        return Err(error);
                    }
                }
            }
        }
        let seq = self.next_seq;
        self.scheduler.ready(seat);
        self.closing = Some(seat);
        out.push(self.record_ready(seq, seat, Input::TurnReady));
        Ok(out)
    }

    /// Runs the end-of-turn pipeline once every acting seat is ready. The end of turn is logged
    /// first (`TurnEnd`, design), then each phase is one logged `SysPhase`, in pipeline order,
    /// with its own hash checkpoint. A phase the core refuses stops the run; the phases before it
    /// stay logged, and the turn stays open at that phase.
    pub fn run_end_of_turn(&mut self) -> Result<Vec<HostMsg>, SessionError> {
        let mut out = Vec::new();
        self.end_of_turn_run(false, &mut out)?;
        Ok(out.into_iter().map(|(msg, _)| msg).collect())
    }

    /// `run_end_of_turn`, with each message paired with the state as it stood right after it
    /// (): the hotseat filters each batch against the state its own step produced, so an
    /// event of a battle fought and finished inside the end of turn survives its own batch. The
    /// battle-resolution acts share the snapshot taken after the whole resolution; every other
    /// message has its own.
    pub fn run_end_of_turn_detailed(&mut self) -> Result<Vec<(HostMsg, GameState)>, SessionError> {
        let mut out = Vec::new();
        self.end_of_turn_run(true, &mut out)?;
        Ok(out
            .into_iter()
            .map(|(msg, state)| (msg, state.expect("a detailed run snapshots every state")))
            .collect())
    }

    /// The body of both runs: with `snapshot`, each message is paired with a clone of the state
    /// right after it (the battle-resolution acts share the snapshot taken after the resolution).
    fn end_of_turn_run(
        &mut self,
        snapshot: bool,
        out: &mut Vec<(HostMsg, Option<GameState>)>,
    ) -> Result<(), SessionError> {
        if !self.end_of_turn_due() {
            return Err(SessionError::TurnOpen);
        }
        let seat = self.phase_seat()?;
        if !self.turn_end_begun {
            // Declared battles resolve first (T-051a), as logged battle acts, so the phases see
            // their results and a replay reproduces them from the log.
            if self.scheduler.resolves_battles() {
                let msgs = self.resolve_battles()?;
                let state = snapshot.then(|| self.state.clone());
                for msg in msgs {
                    out.push((msg, state.clone()));
                }
            }
            let msg = self.begin_turn_end(seat)?;
            out.push((msg, snapshot.then(|| self.state.clone())));
        }
        // Stops at an open window (its seats act and finish first) or at the end of the pipeline.
        // Nothing here resets the cursor, so the loop cannot start the next turn's pipeline.
        loop {
            self.skip_empty_windows();
            let Some(def) = self.pipeline.phases().get(self.cursor) else {
                break;
            };
            if def.window {
                break;
            }
            if is_autosave(def) {
                let msg = self.autosave_phase(seat)?;
                out.push((msg, snapshot.then(|| self.state.clone())));
                continue;
            }
            let cmd = Command::SysPhase {
                phase: def.id.clone(),
                rule: def.rule.clone(),
            };
            let msg = self.apply_phase(seat, cmd)?;
            out.push((msg, snapshot.then(|| self.state.clone())));
        }
        self.settle();
        Ok(())
    }

    /// Runs the end of turn through its windows for a host with no AI runner (T-802): each AI seat
    /// the open window waits for finishes at once with no commands, then the window's neutral step
    /// runs, and the phases after it follow. The browser Worker and the server use it until their
    /// AI runners drive the windows (T-807, T-808). The extra steps are logged inputs, so a replay
    /// takes the same path.
    pub fn run_end_of_turn_through_windows(&mut self) -> Result<Vec<HostMsg>, SessionError> {
        Ok(self
            .run_end_of_turn_through_windows_detailed()?
            .into_iter()
            .map(|(msg, _)| msg)
            .collect())
    }

    /// `run_end_of_turn_through_windows`, with each message paired with the state right after it
    /// (), as [`Self::run_end_of_turn_detailed`] does for the phases.
    pub fn run_end_of_turn_through_windows_detailed(
        &mut self,
    ) -> Result<Vec<(HostMsg, GameState)>, SessionError> {
        let mut out = self.run_end_of_turn_detailed()?;
        while self.window_open() {
            for seat in self.awaiting_window() {
                let msg = self.window_done(seat)?;
                let state = self.state.clone();
                out.push((msg, state));
            }
            if self.awaiting_neutral() {
                let msg = self.neutral_turn()?;
                let state = self.state.clone();
                out.push((msg, state));
            }
            if !self.end_of_turn_due() {
                break;
            }
            out.extend(self.run_end_of_turn_detailed()?);
        }
        Ok(out)
    }

    /// Whether an open battle keeps the round from closing. Under `between-turns` it does not:
    /// declared battles stay open until the end of turn, which resolves them first.
    pub fn battles_block_round(&self) -> bool {
        !self.scheduler.resolves_battles() && !self.state.battles.is_empty()
    }

    /// Resolves every open battle in seeded order (T-051a, design): each battle is fought to its
    /// end by the seeded auto-player (`battle_auto`), one logged `BattleAct` at a time. The seed is
    /// the state hash, so the same state resolves the same way. A step cap bounds a battle that
    /// would not end.
    fn resolve_battles(&mut self) -> Result<Vec<HostMsg>, SessionError> {
        const STEP_CAP: u32 = 4000;
        let ids: Vec<BattleId> = self.state.battles.iter().map(|(id, _)| *id).collect();
        let mut rng = Rng::from_seed(u128::from(self.state_hash()));
        let mut msgs = Vec::new();
        for id in battle_auto::order(ids, &mut rng) {
            for _ in 0..STEP_CAP {
                let Some((seat, act)) = battle_auto::next_act(&self.state, id, &mut rng) else {
                    break;
                };
                msgs.push(self.submit(seat, Command::BattleAct { battle: id.0, act })?);
            }
        }
        Ok(msgs)
    }

    /// The Continue saves taken so far (SYS-04 autosave and F10), in log order.
    pub fn continue_saves(&self) -> &[ContinueSave] {
        &self.continue_saves
    }

    /// F10 (SYS-01): takes the Continue save on the current turn. Logged as `ContinueSave`; it
    /// changes no state, so it is allowed at any time a seat is not empty.
    pub fn continue_save(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        let seq = self.next_seq;
        let turn = self.state.meta().turn;
        let msg = self.record_ready(seq, seat, Input::ContinueSave);
        self.continue_saves.push(ContinueSave { turn, seq });
        Ok(msg)
    }

    /// The autosave checkpoint phase (SYS-04, T-054): logged as `Autosave`, and it takes the
    /// Continue save when the turn it opens (the current turn + 1) is a multiple of the interval
    /// the ruleset holds. The phase must be the next one of a running end of turn.
    fn autosave_phase(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if self.scheduler.next().is_none() {
            return Err(SessionError::TurnOpen);
        }
        if !self.at_autosave() {
            return Err(SessionError::NotNextPhase);
        }
        let seq = self.next_seq;
        // The turn start, when it ran before this phase, has already advanced the turn.
        let opens = self.turn_end_from + 1;
        let every = self.state.ruleset().autosave_every;
        let msg = self.record_ready(seq, seat, Input::Autosave);
        if every > 0 && opens.is_multiple_of(every) {
            self.continue_saves.push(ContinueSave { turn: opens, seq });
        }
        self.cursor += 1;
        Ok(msg)
    }

    fn at_autosave(&self) -> bool {
        self.pipeline
            .phases()
            .get(self.cursor)
            .is_some_and(is_autosave)
    }

    /// Whether a window phase is open: the end of turn is due, the cursor is at a window, and some
    /// AI seat has not finished in it. Its seats' commands are admitted and `window_done` closes it.
    pub fn window_open(&self) -> bool {
        self.end_of_turn_due()
            && self.at_window()
            && (!self.window_waiting().is_empty() || self.neutral_pending())
    }

    /// The AI seat has finished its actions in the open window (T-023a). The window closes when
    /// its last seat finishes; the phases after it then wait for the next `run_end_of_turn`.
    pub fn window_done(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if !self.window_open() || !self.window_waiting().contains(&seat) {
            return Err(SessionError::NotInWindow);
        }
        let seq = self.next_seq;
        self.window_done.push(seat);
        let msg = self.record_ready(seq, seat, Input::WindowDone);
        // A window with a neutral rule stays open for its neutral step after the AI seats.
        if self.window_waiting().is_empty() && self.window_neutral().is_none() {
            self.close_window();
        }
        Ok(msg)
    }

    /// Whether the open window's neutral step is still to run: every AI seat has finished, and the
    /// window names a neutral rule.
    pub fn neutral_pending(&self) -> bool {
        self.end_of_turn_due()
            && self.at_window()
            && self.window_waiting().is_empty()
            && self.window_neutral().is_some()
    }

    /// Whether the open window waits for its neutral step. The runner calls
    /// `neutral_turn` for it after its AI seats.
    pub fn awaiting_neutral(&self) -> bool {
        self.neutral_pending()
    }

    /// Runs the window's neutral rule as one logged phase, once the AI seats have
    /// finished. The neutral player has no controller of its own: the entry is recorded under the
    /// seat that closed the turn, as the phases are. The window closes after it.
    pub fn neutral_turn(&mut self) -> Result<HostMsg, SessionError> {
        let Some((phase, rule)) = self.window_neutral() else {
            return Err(SessionError::NotInWindow);
        };
        if !self.neutral_pending() {
            return Err(SessionError::NotInWindow);
        }
        let seat = self.phase_seat()?;
        self.apply_neutral(seat, Command::SysPhase { phase, rule })
    }

    /// Applies the window's neutral step: it must be the one the open window names. The
    /// caller settles the pipeline.
    fn apply_neutral(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        let expected = matches!(
            (&cmd, self.window_neutral()),
            (Command::SysPhase { phase, rule }, Some((want_phase, want_rule)))
                if *phase == want_phase && *rule == want_rule
        );
        if !expected || !self.neutral_pending() {
            return Err(SessionError::NotNextPhase);
        }
        let seq = self.next_seq;
        let env = CommandEnvelope {
            seq,
            seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        let out = self.apply_with_hash_cache(&env)?;
        self.retire_defeated_seats();
        self.record(seq, seat, Input::Command { cmd }, out.hash);
        self.close_window();
        Ok(HostMsg {
            seq,
            events: out.events,
            patch: out.patch,
            hash: out.hash,
        })
    }

    /// The neutral step the open window names: its phase ID and rule.
    fn window_neutral(&self) -> Option<(String, String)> {
        let def = self.pipeline.phases().get(self.cursor)?;
        if !def.window {
            return None;
        }
        let rule = self.pipeline.neutral_rule(&def.id)?;
        Some((neutral_phase_id(&def.id), rule.into()))
    }

    /// Closes the window at the cursor: the phases after it wait for the next `run_end_of_turn`.
    fn close_window(&mut self) {
        self.window_done.clear();
        self.cursor += 1;
        self.settle();
    }

    /// Where the end-of-turn pipeline stands: the index of the next phase, `0` when no turn's
    /// pipeline is under way (T-098a: the AI runner ends a turn when this returns to `0`).
    pub fn pipeline_position(&self) -> usize {
        self.cursor
    }

    /// The AI seats the host runs, in seat order (`ControllerKind::Ai`).
    pub fn ai_seats(&self) -> Vec<SeatId> {
        self.controllers
            .iter()
            .filter(|(_, kind)| **kind == ControllerKind::Ai)
            .map(|(seat, _)| *seat)
            .collect()
    }

    /// The AI seats the open window still waits for, in seat order; empty when no window is open
    /// (T-098a). The AI runner acts for these seats, then calls `window_done` for each.
    pub fn awaiting_window(&self) -> Vec<SeatId> {
        if self.window_open() {
            self.window_waiting()
        } else {
            Vec::new()
        }
    }

    /// The seed of an AI seat's own stream for the current window. It is a function of
    /// the state hash, the log position (`next_seq`) and the seat: the same command log gives the
    /// same seed on every machine, no core stream is advanced to make it, and two windows in a row
    /// never share one (the position always moves).
    pub fn ai_turn_seed(&self, seat: SeatId) -> u128 {
        let hash = u128::from(self.cached_hash.unwrap_or_else(|| self.state.hash()));
        let position = u128::from(self.next_seq);
        (hash << 64) | (position << 32) | u128::from(seat.0)
    }

    /// The AI takes a human's seat (T-052a, LP-12). The seat becomes passive: it leaves the acting
    /// seats of later turns, and a seat that is still to act this turn is timed out (its decisions
    /// take their defaults, then a `Timeout` entry readies it), so the turn never waits for it.
    /// Refused as a whole when the seat is not a human's or a timeout is refused. Returns the
    /// messages the takeover sent.
    pub fn take_over(&mut self, seat: SeatId) -> Result<Vec<HostMsg>, SessionError> {
        let kind = match self.controllers.get(&seat) {
            Some(kind @ (ControllerKind::Local | ControllerKind::Remote)) => *kind,
            _ => return Err(SessionError::NotHuman(seat.0)),
        };
        let mut msgs = Vec::new();
        if self.scheduler.waiting(seat) {
            msgs.push(self.timeout(seat)?);
        }
        self.controllers.insert(seat, ControllerKind::Passive);
        self.taken_over.insert(seat, kind);
        self.acting.retain(|s| *s != seat);
        Ok(msgs)
    }

    /// The human gets a taken-over seat back (T-052a). The seat acts again from the next turn: a
    /// seat readied by its takeover stays ready for the turn it was taken in, unless no acting
    /// seat was scheduled for the current turn (e.g. a single-player game after takeover), in which
    /// case the current turn's scheduler window is reopened for it. Refused unless the seat was
    /// taken over.
    pub fn reclaim(&mut self, seat: SeatId) -> Result<(), SessionError> {
        let Some(kind) = self.taken_over.remove(&seat) else {
            return Err(SessionError::NotTakenOver(seat.0));
        };
        self.controllers.insert(seat, kind);
        if !self.is_seat_defeated(seat) {
            self.acting.push(seat);
            self.acting.sort();
            if self.scheduler.at_turn_start()
                && self.end_of_turn_due()
                && !self.window_open()
                && !self.turn_end_begun
            {
                let turn_acting = self.turn_acting();
                self.scheduler.begin(self.state.meta().turn, &turn_acting);
                self.report_contacts();
            }
        }
        Ok(())
    }

    /// Whether the AI has taken the seat over (T-052a).
    pub fn is_taken_over(&self, seat: SeatId) -> bool {
        self.taken_over.contains_key(&seat)
    }

    /// The host gives up on a seat: each of its open decisions is answered with its default (a
    /// logged `Decide`, in decision-ID order), then a `Timeout` entry readies the seat. Refused
    /// as a whole: if any answer is refused, the state, the log and the seq are left as they were.
    pub fn timeout(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        let open: Vec<(u32, alloc::string::String)> = self
            .state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == seat)
            .map(|(id, d)| (id.0, d.default.clone()))
            .collect();
        let saved_state = self.state.clone();
        let saved_hash = self.cached_hash;
        let saved_len = self.log.len();
        let saved_seq = self.next_seq;
        // the answers' patches and events are kept, not dropped, so every seat's stream
        // carries them and the hotseat views stay in sync (the filter projects rows from the final
        // state, so merging the ops of several commands into one patch is sound).
        let mut answered = Vec::new();
        for (decision, option) in open {
            match self.submit(seat, Command::Decide { decision, option }) {
                Ok(msg) => answered.push(msg),
                Err(error) => {
                    self.state = saved_state;
                    self.cached_hash = saved_hash;
                    self.log.truncate(saved_len);
                    self.next_seq = saved_seq;
                    return Err(error);
                }
            }
        }
        let mut msg = self.close_timeout(seat)?;
        for answer in answered {
            msg.patch.ops.extend(answer.patch.ops);
            msg.events.extend(answer.events);
        }
        Ok(msg)
    }

    /// Marks `seat` timed out as [`Self::timeout`], returning every produced message in sequence
    /// order: any auto-answered open `Decide` messages first, followed by `Timeout`.
    /// Streaming transports (server, hotseat) must broadcast every message so clients never see a
    /// skipped sequence number.
    pub fn timeout_msgs(&mut self, seat: SeatId) -> Result<Vec<HostMsg>, SessionError> {
        self.check_seat(seat)?;
        let open: Vec<(u32, alloc::string::String)> = self
            .state
            .decisions
            .iter()
            .filter(|(_, d)| d.seat == seat)
            .map(|(id, d)| (id.0, d.default.clone()))
            .collect();
        let saved_state = self.state.clone();
        let saved_hash = self.cached_hash;
        let saved_len = self.log.len();
        let saved_seq = self.next_seq;
        let mut out = Vec::new();
        for (decision, option) in open {
            match self.submit(seat, Command::Decide { decision, option }) {
                Ok(msg) => out.push(msg),
                Err(error) => {
                    self.state = saved_state;
                    self.cached_hash = saved_hash;
                    self.log.truncate(saved_len);
                    self.next_seq = saved_seq;
                    return Err(error);
                }
            }
        }
        out.push(self.close_timeout(seat)?);
        Ok(out)
    }

    /// True when no seat has ended its turn, so the scheduler holds only the turn's seat order and
    /// a state taken now can be resumed with `replay_from_seq` (snapshot point).
    pub fn is_snapshot_point(&self) -> bool {
        self.scheduler.at_turn_start()
    }

    pub fn state(&self) -> &GameState {
        &self.state
    }

    pub fn log(&self) -> &[LogEntry] {
        &self.log
    }

    /// The seq the next accepted input takes. A resumed compact game's log holds only its tail, so
    /// this is the one place the game's position in its log is kept (T-053b).
    pub fn next_seq(&self) -> u64 {
        self.next_seq
    }

    /// What drives each seat (the host's controller kinds, saved with the game).
    pub fn controllers(&self) -> &BTreeMap<SeatId, ControllerKind> {
        &self.controllers
    }

    pub fn active_seat(&self) -> Option<SeatId> {
        self.scheduler.active()
    }

    /// The acting seats that have not ended their turn (the seats a turn timer times out).
    pub fn awaiting_seats(&self) -> Vec<SeatId> {
        self.scheduler.awaiting()
    }

    /// Whether the seat may send commands and end its turn now.
    pub fn may_act(&self, seat: SeatId) -> bool {
        self.scheduler.may_act(seat)
    }

    /// Whether `seat`'s wizard has been defeated (`mysteries_core::outcome::is_defeated`).
    /// Whether `seat`'s turn is skipped by an active turn-skip global (e.g. Time Stop).
    pub fn is_seat_skipped(&self, seat: SeatId) -> bool {
        self.wizard_for(seat)
            .is_some_and(|w| mysteries_rules_core::turn_skip::skips(&self.state, w))
    }

    fn turn_acting(&self) -> Vec<SeatId> {
        self.acting
            .iter()
            .copied()
            .filter(|seat| !self.is_seat_skipped(*seat))
            .collect()
    }

    pub fn is_seat_defeated(&self, seat: SeatId) -> bool {
        self.state
            .wizards
            .iter()
            .any(|(id, w)| w.seat == seat && mysteries_core::outcome::is_defeated(&self.state, *id))
    }

    /// Removes any defeated seats from `self.acting` and marks them ready in `self.scheduler`
    /// so no turn waits for an eliminated seat.
    fn retire_defeated_seats(&mut self) {
        let defeated: Vec<SeatId> = self
            .state
            .wizards
            .iter()
            .filter(|(id, _)| mysteries_core::outcome::is_defeated(&self.state, **id))
            .map(|(_, w)| w.seat)
            .collect();
        for s in defeated {
            if self.scheduler.waiting(s) {
                self.scheduler.timeout(s);
            }
            self.acting.retain(|acting| *acting != s);
        }
    }

    pub fn scheduler_id(&self) -> &'static str {
        self.scheduler.id()
    }

    /// Whether every acting seat is ready (the end-of-turn boundary has been reached).
    pub fn end_of_turn_due(&self) -> bool {
        self.scheduler.next().is_some()
    }

    /// The wizard created for a seat, if any: the seat-to-wizard mapping the host authenticates by.
    pub fn wizard_for(&self, seat: SeatId) -> Option<WizardId> {
        self.state
            .wizards
            .iter()
            .find(|(_, w)| w.seat == seat)
            .map(|(id, _)| *id)
    }

    /// Logs the start of an end of turn: one `TurnEnd` entry, before its first phase,
    /// under the seat that records the phases. It changes no state. The caller settles the pipeline.
    fn begin_turn_end(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if !self.end_of_turn_due() {
            return Err(SessionError::TurnOpen);
        }
        if self.turn_end_begun {
            return Err(SessionError::NotNextPhase);
        }
        let seq = self.next_seq;
        self.turn_end_begun = true;
        self.turn_end_from = self.state.meta().turn;
        Ok(self.record_ready(seq, seat, Input::TurnEnd))
    }

    /// Replays a logged `TurnEnd`: the end of turn begins, and the pipeline is settled as it is
    /// after any phase (a pipeline with no phases finishes the turn here).
    fn replay_turn_end(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        let msg = self.begin_turn_end(seat)?;
        self.settle();
        Ok(msg)
    }

    /// Runs the next phase of the pipeline, as replay does: the phase must be the next one, and the
    /// pipeline is settled afterwards (empty windows skipped, the turn finished at its end).
    fn run_phase(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        let is_neutral = self
            .window_neutral()
            .is_some_and(|(phase, rule)| matches!(&cmd, Command::SysPhase { phase: p, rule: r } if *p == phase && *r == rule));
        let msg = if is_neutral {
            self.apply_neutral(seat, cmd)?
        } else {
            self.apply_phase(seat, cmd)?
        };
        self.settle();
        Ok(msg)
    }

    /// Applies the next phase of the pipeline and moves the cursor past it. Used by
    /// `run_end_of_turn` and `run_phase`; the phase must be the next one and must not be a window.
    fn apply_phase(&mut self, seat: SeatId, cmd: Command) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if self.scheduler.next().is_none() {
            return Err(SessionError::TurnOpen);
        }
        let expected = matches!(
            (&cmd, self.pipeline.phases().get(self.cursor)),
            (Command::SysPhase { phase, rule }, Some(def))
                if *phase == def.id && *rule == def.rule && !def.window
        );
        if !expected {
            return Err(SessionError::NotNextPhase);
        }
        let seq = self.next_seq;
        let env = CommandEnvelope {
            seq,
            seat,
            turn: self.state.meta().turn,
            client_ref: None,
            cmd: cmd.clone(),
        };
        let out = self.apply_with_hash_cache(&env)?;
        self.retire_defeated_seats();
        self.record(seq, seat, Input::Command { cmd }, out.hash);
        self.cursor += 1;
        Ok(HostMsg {
            seq,
            events: out.events,
            patch: out.patch,
            hash: out.hash,
        })
    }

    /// Admission during an open window: its AI seats that have not finished may act, whatever the
    /// turn order. Setup and decisions keep their own rules, as in the scheduler. Battle acts and
    /// combat casts () also bypass: a defending human answers its battle while the window
    /// is open, and the core checks the seat leads the side whose turn it is.
    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        let bypasses_window = matches!(
            cmd,
            Command::SetSeat { .. }
                | Command::CreateWizard { .. }
                | Command::SetCityOwner { .. }
                | Command::SetStartingGold { .. }
                | Command::Decide { .. }
                | Command::BattleAct { .. }
                | Command::BattleCast { .. }
        );
        if self.window_open() && !bypasses_window {
            return if self.window_waiting().contains(&seat) {
                Admit::Apply
            } else {
                Admit::Reject(SessionError::NotYourTurn)
            };
        }
        self.scheduler.admit(seat, cmd)
    }

    /// The AI seats the open window waits for: every AI seat that has not finished in it.
    fn window_waiting(&self) -> Vec<SeatId> {
        self.controllers
            .iter()
            .filter(|(seat, kind)| {
                **kind == ControllerKind::Ai
                    && !self.window_done.contains(seat)
                    && !self.is_seat_defeated(**seat)
            })
            .map(|(seat, _)| *seat)
            .collect()
    }

    fn at_window(&self) -> bool {
        self.pipeline
            .phases()
            .get(self.cursor)
            .is_some_and(|def| def.window)
    }

    /// A window with no AI seat has nothing to wait for: the cursor moves past it, unlogged.
    fn skip_empty_windows(&mut self) {
        while self.at_window()
            && self.window_waiting().is_empty()
            && self.window_neutral().is_none()
        {
            self.cursor += 1;
        }
    }

    /// After the cursor moved: skip empty windows, and finish the turn if the pipeline is over.
    fn settle(&mut self) {
        self.skip_empty_windows();
        if self.cursor == self.pipeline.phases().len() {
            self.finish_turn();
        }
    }

    /// The seat that records the phases: the one that closed the turn, or else the first seat
    /// with a controller (a turn with no acting seat has no closing seat).
    fn phase_seat(&self) -> Result<SeatId, SessionError> {
        if let Some(seat) = self.closing {
            return Ok(seat);
        }
        self.controllers
            .iter()
            .find(|(_, kind)| **kind != ControllerKind::Empty)
            .map(|(seat, _)| *seat)
            .ok_or(SessionError::NoSeats)
    }

    /// The pipeline is over: the next turn's scheduler begins with the same acting seats. The turn
    /// number moves on in the turn-start phase (T-030), not here.
    fn finish_turn(&mut self) {
        self.cursor = 0;
        self.closing = None;
        self.turn_end_begun = false;
        let turn_acting = self.turn_acting();
        self.scheduler.begin(self.state.meta().turn, &turn_acting);
        self.report_contacts();
    }

    /// How many seats people play, counting a seat the AI holds while its player is away
    /// (T-052a). Reads only; the server runs combat-turn timers only when another person waits.
    pub fn human_seat_count(&self) -> usize {
        self.controllers
            .iter()
            .filter(|(seat, kind)| {
                let kind = self.taken_over.get(seat).unwrap_or(kind);
                matches!(kind, ControllerKind::Local | ControllerKind::Remote)
            })
            .count()
    }

    /// The battles whose side to act is a human's now, with the combat turn and side (T-051b). Reads
    /// only; the server keys its combat-turn timers on these.
    pub fn battle_turns(&self) -> Vec<BattleTurn> {
        self.state
            .battles
            .iter()
            .filter_map(|(id, battle)| {
                let side = usize::from(battle.active);
                let wizard = battle.sides[side].wizard?;
                let seat = self.state.wizards.get(&wizard)?.seat;
                let human = matches!(
                    self.controllers.get(&seat),
                    Some(ControllerKind::Local | ControllerKind::Remote)
                );
                human.then_some(BattleTurn {
                    battle: id.0,
                    turn: battle.turn,
                    side: battle.active,
                })
            })
            .collect()
    }

    /// The human seats that fight in a battle, both sides, ascending (T-051b1, LP-11): the seats
    /// whose overland turn timer gets credit for the time the battle takes. Empty for an unknown
    /// battle. Reads only.
    pub fn battle_seats(&self, battle: u32) -> Vec<SeatId> {
        let Some((_, row)) = self.state.battles.iter().find(|(id, _)| id.0 == battle) else {
            return Vec::new();
        };
        let mut seats: Vec<SeatId> = row
            .sides
            .iter()
            .filter_map(|side| self.state.wizards.get(&side.wizard?).map(|w| w.seat))
            .filter(|seat| {
                matches!(
                    self.controllers.get(seat),
                    Some(ControllerKind::Local | ControllerKind::Remote)
                )
            })
            .collect();
        seats.sort();
        seats.dedup();
        seats
    }

    /// The battles that wait for their defender's choice (T-093a): under `defender-choice`, each
    /// battle no unit has acted in whose defender is a wizard with a seat. Empty under any other
    /// policy. Reads only; the server arms a `DEFENDER_CHOICE_SECS` timer for each human entry.
    pub fn defender_choices(&self) -> Vec<DefenderChoice> {
        if !self.scheduler.defender_choice() {
            return Vec::new();
        }
        self.state
            .battles
            .iter()
            .filter(|(id, _)| mysteries_core::battle::quick_open(&self.state, **id))
            .filter_map(|(id, battle)| {
                let seat = self.state.wizards.get(&battle.sides[0].wizard?)?.seat;
                let human = matches!(
                    self.controllers.get(&seat),
                    Some(ControllerKind::Local | ControllerKind::Remote)
                );
                Some(DefenderChoice {
                    battle: id.0,
                    seat,
                    human,
                })
            })
            .collect()
    }

    /// The defender of `battle` takes quick combat, or its 20 s ran out (T-093a): the seat's
    /// `Act::Quick` is sent as a logged `BattleAct`, so a replay reproduces it. Refused if the
    /// battle is not waiting for the choice.
    pub fn defender_quick(&mut self, battle: u32) -> Result<HostMsg, SessionError> {
        let choice = self
            .defender_choices()
            .into_iter()
            .find(|c| c.battle == battle)
            .ok_or(SessionError::Core(Reject::BattleUnderway(battle)))?;
        self.submit(
            choice.seat,
            Command::BattleAct {
                battle,
                act: mysteries_combat::Act::Quick { side: 0 },
            },
        )
    }

    /// Takes quick combat for every waiting battle whose defender is not a human (T-093a). Returns
    /// the messages, in log order. The caller runs it after each input.
    pub fn resolve_ai_defenders(&mut self) -> Result<Vec<HostMsg>, SessionError> {
        let mut msgs = Vec::new();
        for choice in self.defender_choices() {
            if !choice.human {
                msgs.push(self.defender_quick(choice.battle)?);
            }
        }
        Ok(msgs)
    }

    /// A human side's combat-turn timer ran out (T-051b, LP-11): the side passes. Each of its live
    /// units that has not acted is sent `Done` as the side's seat (a logged `Command`), then a
    /// `BattleTimeout` entry closes the pass. Returns every message, in seq order. Refused as a
    /// whole, like `timeout`: the state, the log and the seq are left as they were.
    pub fn battle_timeout(&mut self, battle: u32) -> Result<Vec<HostMsg>, SessionError> {
        let found = self.state.battles.iter().find(|(id, _)| id.0 == battle);
        let Some((_, row)) = found else {
            return Err(SessionError::Core(Reject::UnknownBattle(battle)));
        };
        let active = usize::from(row.active);
        let side = &row.sides[active];
        let Some(wizard) = side.wizard else {
            return Err(SessionError::Core(Reject::UnknownBattle(battle)));
        };
        let Some(seat) = self.state.wizards.get(&wizard).map(|w| w.seat) else {
            return Err(SessionError::Core(Reject::UnknownBattle(battle)));
        };
        if !matches!(
            self.controllers.get(&seat),
            Some(ControllerKind::Local | ControllerKind::Remote)
        ) {
            return Err(SessionError::NotHuman(seat.0));
        }
        let units: Vec<u32> = side
            .units
            .iter()
            .filter(|u| row.combatants.get(u).is_some_and(|c| !c.done))
            .map(|u| u.0)
            .collect();
        let saved_state = self.state.clone();
        let saved_hash = self.cached_hash;
        let saved_len = self.log.len();
        let saved_seq = self.next_seq;
        let mut msgs = Vec::new();
        for unit in units {
            let act = mysteries_combat::Act::Done { unit };
            match self.submit(seat, Command::BattleAct { battle, act }) {
                Ok(msg) => msgs.push(msg),
                Err(error) => {
                    self.state = saved_state;
                    self.cached_hash = saved_hash;
                    self.log.truncate(saved_len);
                    self.next_seq = saved_seq;
                    return Err(error);
                }
            }
        }
        msgs.push(self.close_battle_timeout(seat)?);
        Ok(msgs)
    }

    /// Records the `BattleTimeout` entry of a side's pass, once its acts are logged (T-051b).
    fn close_battle_timeout(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        let seq = self.next_seq;
        Ok(self.record_ready(seq, seat, Input::BattleTimeout))
    }

    /// Readies a seat for a `Timeout` entry, once none of its decisions is still open.
    fn close_timeout(&mut self, seat: SeatId) -> Result<HostMsg, SessionError> {
        self.check_seat(seat)?;
        if let Some(open) = self.state.decisions.iter().find(|(_, d)| d.seat == seat) {
            return Err(SessionError::OpenDecisions(open.0 .0));
        }
        let seq = self.next_seq;
        self.scheduler.timeout(seat);
        Ok(self.record_ready(seq, seat, Input::Timeout))
    }

    fn check_seat(&self, seat: SeatId) -> Result<(), SessionError> {
        match self.controllers.get(&seat) {
            None => Err(SessionError::UnknownSeat(seat.0)),
            Some(ControllerKind::Empty) => Err(SessionError::SeatEmpty(seat.0)),
            Some(_) => Ok(()),
        }
    }

    fn state_hash(&mut self) -> u64 {
        if let Some(h) = self.cached_hash {
            return h;
        }
        let h = self.state.hash();
        self.cached_hash = Some(h);
        h
    }

    fn apply_with_hash_cache(
        &mut self,
        env: &CommandEnvelope,
    ) -> Result<mysteries_core::Outcome, SessionError> {
        let mut out = self
            .state
            .apply_envelope_unhashed(env)
            .map_err(SessionError::Core)?;
        out.hash = if out.patch.ops.is_empty() {
            self.state_hash()
        } else {
            let hash = self.state.hash();
            self.cached_hash = Some(hash);
            hash
        };
        Ok(out)
    }

    fn record(&mut self, seq: u64, seat: SeatId, input: Input, hash: u64) {
        self.log.push(LogEntry {
            seq,
            seat,
            input,
            hash,
        });
        self.next_seq = seq + 1;
    }

    /// An input that changes no state (a scheduler input, or a window seat's done): its batch has no
    /// events and an empty patch.
    fn record_ready(&mut self, seq: u64, seat: SeatId, input: Input) -> HostMsg {
        let hash = self.state_hash();
        self.record(seq, seat, input, hash);
        HostMsg {
            seq,
            events: Vec::new(),
            patch: Patch::default(),
            hash,
        }
    }
}

/// A host checkpoint phase: the autosave, which names no rule.
fn is_autosave(def: &PhaseDef) -> bool {
    def.id == AUTOSAVE && def.rule.is_empty() && !def.window
}

/// The phase ID of a window's neutral step: the window's ID with `:neutral`.
fn neutral_phase_id(window: &str) -> String {
    alloc::format!("{window}:neutral")
}
