//! Turn schedulers (architecture §7): `core.sequential`, `mp.simultaneous`,
//! `mp.simultaneous-until-contact` and the `pause-involved` battle policy of `mp.simultaneous`.

use alloc::collections::BTreeMap;
use alloc::vec::Vec;

use mysteries_core::Command;
use mysteries_std::ids::SeatId;

use crate::{Admit, SessionError};

/// What the scheduler has reached when no seat is left to act.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Boundary {
    /// Every acting seat is ready; the end-of-turn phases come next (T-023).
    EndOfTurn,
}

/// `Send` so a host can move into a server task (T-039, architecture §7). Adds no behaviour.
pub trait TurnScheduler: Send {
    fn id(&self) -> &'static str;
    /// Starts a turn for the given acting seats.
    fn begin(&mut self, turn: u32, acting: &[SeatId]);
    /// The seat whose turn it is, if any. Only a sequential turn has one.
    fn active(&self) -> Option<SeatId>;
    /// The acting seats that have not ended their turn yet.
    fn awaiting(&self) -> Vec<SeatId>;
    /// Whether the seat is in this turn and has not ended it yet, whether or not it is active now.
    fn waiting(&self, seat: SeatId) -> bool;
    /// Whether the seat may send commands and end its turn now.
    fn may_act(&self, seat: SeatId) -> bool {
        self.awaiting().contains(&seat)
    }
    /// Whether no seat has ended its turn yet (a snapshot taken now resumes with `replay_from_seq`).
    fn at_turn_start(&self) -> bool;
    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit;
    /// Called after a command was applied. The sequential order needs nothing from it.
    fn applied(&mut self, _seat: SeatId, _cmd: &Command) {}
    /// Whether a stack's path stops short of tiles an enemy took first (T-050, design). Only
    /// the simultaneous order does: its commands race, so the first arrival holds the tile.
    fn first_arrival(&self) -> bool {
        false
    }
    /// Whether the host reports seat pairs whose movement reaches overlap (T-050a). Only the
    /// until-contact order needs them.
    fn wants_contacts(&self) -> bool {
        false
    }
    /// The pairs of acting seats in contact now, in any order. The host calls it after `begin` and
    /// after each applied command, when `wants_contacts` is set.
    fn contacts(&mut self, _pairs: &[(SeatId, SeatId)]) {}
    /// Whether a move into an enemy stack is an attack that starts a battle (T-051, design), so
    /// the path is not clipped before it. Only `pause-involved` does this.
    fn attacks_on_arrival(&self) -> bool {
        false
    }
    /// The seats now in a battle that has not ended, reported after each change of state (T-051).
    /// Only `pause-involved` acts on it.
    fn in_battle(&mut self, _seats: &[SeatId]) {}
    /// Whether the defender of a battle may choose quick combat (T-093a, LP-11 `defender-choice`):
    /// the host lists the battles that wait for the choice and resolves them strategically when
    /// the defender is an AI or does not answer. Only `defender-choice` does this.
    fn defender_choice(&self) -> bool {
        false
    }
    /// Whether the battles still open when every seat is ready are resolved before the end of turn
    /// (T-051a, design). Only `between-turns` does this.
    fn resolves_battles(&self) -> bool {
        false
    }
    fn ready(&mut self, seat: SeatId);
    /// The host gave up on the seat (its decisions are already answered). Default: the seat is ready.
    fn timeout(&mut self, seat: SeatId) {
        self.ready(seat);
    }
    fn next(&self) -> Option<Boundary>;
}

/// Commands that bypass turn order: setup, decisions and battle acts (each checked by the core).
fn bypasses_turn(cmd: &Command) -> bool {
    matches!(
        cmd,
        Command::SetSeat { .. }
            | Command::CreateWizard { .. }
            | Command::SetCityOwner { .. }
            | Command::SetStartingGold { .. }
            | Command::SetStartingWizard { .. }
            | Command::SetStartingSpells { .. }
            | Command::GrantStartingSpells { .. }
            | Command::SetStartingTraits { .. }
            | Command::SetStartingGrade { .. }
            | Command::SetAiProfile { .. }
            | Command::SetOption { .. }
            | Command::Decide { .. }
            // A seat may resign at any time (T-848); the core checks the seat has a live wizard.
            | Command::Resign
            // A battle act is checked by the core: the seat's wizard must lead the side whose
            // turn it is in the battle. Battles run inside the overland turn, so the
            // side that acts need not be the seat the overland order names. A combat
            // spell () is checked the same way: the seat's wizard must lead the side whose
            // turn it is in the battle.
            | Command::BattleAct { .. }
            | Command::BattleCast { .. }
    )
}

/// `core.sequential`: acting seats take their turns one after another, in seat order.
#[derive(Debug, Default)]
pub struct SequentialScheduler {
    order: Vec<SeatId>,
    ready: Vec<SeatId>,
}

impl TurnScheduler for SequentialScheduler {
    fn id(&self) -> &'static str {
        crate::SEQUENTIAL_ID
    }

    fn begin(&mut self, _turn: u32, acting: &[SeatId]) {
        self.order = acting.to_vec();
        self.order.sort();
        self.ready.clear();
    }

    fn active(&self) -> Option<SeatId> {
        self.order
            .iter()
            .copied()
            .find(|seat| !self.ready.contains(seat))
    }

    fn awaiting(&self) -> Vec<SeatId> {
        self.active().into_iter().collect()
    }
    fn waiting(&self, seat: SeatId) -> bool {
        self.order.contains(&seat) && !self.ready.contains(&seat)
    }

    fn at_turn_start(&self) -> bool {
        self.ready.is_empty()
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        if bypasses_turn(cmd) || self.active() == Some(seat) {
            Admit::Apply
        } else {
            Admit::Reject(SessionError::NotYourTurn)
        }
    }

    fn ready(&mut self, seat: SeatId) {
        if !self.ready.contains(&seat) {
            self.ready.push(seat);
        }
    }

    fn next(&self) -> Option<Boundary> {
        self.active().is_none().then_some(Boundary::EndOfTurn)
    }
}

/// `mp.simultaneous` (LP-10): every acting seat acts at once. Commands are applied in arrival
/// order; the turn ends when every acting seat is ready, or when the host times the rest out.
#[derive(Debug, Default)]
pub struct SimultaneousScheduler {
    acting: Vec<SeatId>,
    ready: Vec<SeatId>,
}

impl TurnScheduler for SimultaneousScheduler {
    fn id(&self) -> &'static str {
        crate::SIMULTANEOUS_ID
    }

    fn first_arrival(&self) -> bool {
        true
    }

    fn begin(&mut self, _turn: u32, acting: &[SeatId]) {
        self.acting = acting.to_vec();
        self.acting.sort();
        self.ready.clear();
    }

    fn active(&self) -> Option<SeatId> {
        None
    }

    fn awaiting(&self) -> Vec<SeatId> {
        self.acting
            .iter()
            .copied()
            .filter(|seat| !self.ready.contains(seat))
            .collect()
    }
    fn waiting(&self, seat: SeatId) -> bool {
        self.acting.contains(&seat) && !self.ready.contains(&seat)
    }

    fn at_turn_start(&self) -> bool {
        self.ready.is_empty()
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        // A seat that has ended its turn sends nothing more until the next one begins.
        if bypasses_turn(cmd) || self.may_act(seat) {
            Admit::Apply
        } else {
            Admit::Reject(SessionError::NotYourTurn)
        }
    }

    fn ready(&mut self, seat: SeatId) {
        if self.acting.contains(&seat) && !self.ready.contains(&seat) {
            self.ready.push(seat);
        }
    }

    fn next(&self) -> Option<Boundary> {
        self.awaiting().is_empty().then_some(Boundary::EndOfTurn)
    }
}

/// `mp.simultaneous-until-contact` (T-050a, design): simultaneous until two wizards' movement
/// reaches overlap. From then on that pair alternates: the seat whose move is next may send one
/// command, then the other seat has the move, until one of them is ready (a ready seat no longer
/// holds the other). Contact is sticky for the turn; other pairs stay simultaneous.
#[derive(Debug, Default)]
pub struct UntilContactScheduler {
    inner: SimultaneousScheduler,
    /// Contacting pairs (lower seat first) and the seat whose move is next in each.
    pairs: BTreeMap<(SeatId, SeatId), SeatId>,
    /// The seat whose command was applied last this turn, which hands a new pair its first move.
    last: Option<SeatId>,
}

impl UntilContactScheduler {
    /// Whether `seat` is in a contacting pair whose other seat still acts and whose move is not
    /// `seat`'s.
    fn held(&self, seat: SeatId) -> bool {
        self.pairs.iter().any(|(&(a, b), &next)| {
            let other = if a == seat {
                b
            } else if b == seat {
                a
            } else {
                return false;
            };
            next != seat && self.inner.may_act(other)
        })
    }
}

impl TurnScheduler for UntilContactScheduler {
    fn id(&self) -> &'static str {
        crate::UNTIL_CONTACT_ID
    }

    fn first_arrival(&self) -> bool {
        true
    }

    fn wants_contacts(&self) -> bool {
        true
    }

    fn waiting(&self, seat: SeatId) -> bool {
        self.inner.waiting(seat)
    }

    fn contacts(&mut self, pairs: &[(SeatId, SeatId)]) {
        for &(a, b) in pairs {
            let key = if a <= b { (a, b) } else { (b, a) };
            if self.pairs.contains_key(&key) {
                continue;
            }
            // The pair's first move goes to the seat that did not just move; with no move yet, to
            // the lower seat.
            let next = match self.last {
                Some(last) if last == key.0 => key.1,
                Some(last) if last == key.1 => key.0,
                _ => key.0,
            };
            self.pairs.insert(key, next);
        }
    }

    fn begin(&mut self, turn: u32, acting: &[SeatId]) {
        self.inner.begin(turn, acting);
        self.pairs.clear();
        self.last = None;
    }

    fn active(&self) -> Option<SeatId> {
        None
    }

    fn awaiting(&self) -> Vec<SeatId> {
        self.inner.awaiting()
    }

    fn at_turn_start(&self) -> bool {
        self.inner.at_turn_start()
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        if bypasses_turn(cmd) {
            return Admit::Apply;
        }
        if !self.inner.may_act(seat) || self.held(seat) {
            return Admit::Reject(SessionError::NotYourTurn);
        }
        Admit::Apply
    }

    fn applied(&mut self, seat: SeatId, cmd: &Command) {
        if bypasses_turn(cmd) {
            return;
        }
        self.last = Some(seat);
        for (&(a, b), next) in self.pairs.iter_mut() {
            let other = if a == seat {
                b
            } else if b == seat {
                a
            } else {
                continue;
            };
            if self.inner.may_act(other) {
                *next = other;
            }
        }
    }

    fn ready(&mut self, seat: SeatId) {
        self.inner.ready(seat);
    }

    fn next(&self) -> Option<Boundary> {
        self.inner.next()
    }
}

/// `mp.simultaneous` with the `pause-involved` battle policy (T-051, design, LP-11). A move into
/// an enemy stack starts a battle. While a battle stands, the seats in it are paused: their
/// overland commands wait (battle acts still go through), and they cannot end the turn. Everyone
/// else keeps playing, and the turn ends only when every acting seat is ready.
#[derive(Debug, Default)]
pub struct PauseInvolvedScheduler {
    inner: SimultaneousScheduler,
    /// The seats in a battle now, as the host last reported them.
    paused: Vec<SeatId>,
    /// The `defender-choice` policy (T-093a): the same pause, plus the defender's choice of quick
    /// combat, which the host asks for and resolves.
    defender_choice: bool,
}

impl PauseInvolvedScheduler {
    /// `mp.simultaneous` with the `defender-choice` battle policy (T-093a, LP-11, design).
    pub fn defender_choice() -> Self {
        Self {
            defender_choice: true,
            ..Self::default()
        }
    }
}

impl TurnScheduler for PauseInvolvedScheduler {
    fn id(&self) -> &'static str {
        if self.defender_choice {
            crate::DEFENDER_CHOICE_ID
        } else {
            crate::PAUSE_INVOLVED_ID
        }
    }

    fn defender_choice(&self) -> bool {
        self.defender_choice
    }

    fn first_arrival(&self) -> bool {
        true
    }

    fn attacks_on_arrival(&self) -> bool {
        true
    }

    fn in_battle(&mut self, seats: &[SeatId]) {
        self.paused = seats.to_vec();
    }

    fn begin(&mut self, turn: u32, acting: &[SeatId]) {
        self.inner.begin(turn, acting);
        self.paused.clear();
    }

    fn active(&self) -> Option<SeatId> {
        None
    }

    fn awaiting(&self) -> Vec<SeatId> {
        self.inner.awaiting()
    }

    fn waiting(&self, seat: SeatId) -> bool {
        self.inner.waiting(seat)
    }

    fn may_act(&self, seat: SeatId) -> bool {
        self.inner.may_act(seat) && !self.paused.contains(&seat)
    }

    fn at_turn_start(&self) -> bool {
        self.inner.at_turn_start()
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        if bypasses_turn(cmd) || self.may_act(seat) {
            Admit::Apply
        } else {
            Admit::Reject(SessionError::NotYourTurn)
        }
    }

    fn ready(&mut self, seat: SeatId) {
        self.inner.ready(seat);
    }

    fn next(&self) -> Option<Boundary> {
        self.inner.next()
    }
}

/// `mp.simultaneous` with the `between-turns` battle policy (T-051a, design, LP-11). A move into
/// an enemy stack declares an attack: the battle starts and both stacks are locked (the core
/// refuses any path through an engaged stack). No seat is paused. The battles resolve when every
/// acting seat is ready, before the end-of-turn phases, in seeded order (`SessionHost`).
#[derive(Debug, Default)]
pub struct BetweenTurnsScheduler {
    inner: SimultaneousScheduler,
}

impl TurnScheduler for BetweenTurnsScheduler {
    fn id(&self) -> &'static str {
        crate::BETWEEN_TURNS_ID
    }

    fn resolves_battles(&self) -> bool {
        true
    }

    fn first_arrival(&self) -> bool {
        true
    }

    fn attacks_on_arrival(&self) -> bool {
        true
    }

    fn begin(&mut self, turn: u32, acting: &[SeatId]) {
        self.inner.begin(turn, acting);
    }

    fn active(&self) -> Option<SeatId> {
        None
    }

    fn awaiting(&self) -> Vec<SeatId> {
        self.inner.awaiting()
    }

    fn waiting(&self, seat: SeatId) -> bool {
        self.inner.waiting(seat)
    }

    fn at_turn_start(&self) -> bool {
        self.inner.at_turn_start()
    }

    fn admit(&self, seat: SeatId, cmd: &Command) -> Admit {
        // Seats do not fight `between-turns` battles tactically; `BattleAct` is only
        // admitted once all seats are ready and `SessionHost::resolve_battles` runs at turn end.
        if matches!(cmd, Command::BattleAct { .. }) && self.inner.next().is_none() {
            return Admit::Reject(SessionError::NotYourTurn);
        }
        if bypasses_turn(cmd) || self.inner.may_act(seat) {
            Admit::Apply
        } else {
            Admit::Reject(SessionError::NotYourTurn)
        }
    }

    fn ready(&mut self, seat: SeatId) {
        self.inner.ready(seat);
    }

    fn next(&self) -> Option<Boundary> {
        self.inner.next()
    }
}
