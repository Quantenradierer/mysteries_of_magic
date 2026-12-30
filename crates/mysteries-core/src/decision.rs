//! Decisions: prompts that pause a rule until a seat answers (architecture §3, "Decisions inside
//! a command"). A rule opens a `Decision` row and emits `decision.required`. `Decide` removes the
//! row and runs the continuation registered for its kind, which resumes the rule with the answer.
//! The host answers with the default on a timeout or AI takeover through [`answer_default`].

use alloc::string::String;
use alloc::vec::Vec;

use mysteries_std::ids::{DecisionId, SeatId};

use crate::conquest;
use crate::encounter;
use crate::handler::CommandHandler;
use crate::state::{Components, Decision, GameState, MetaWriter};
use crate::targeting;
use crate::tx::Tx;
use crate::{Command, CommandEnvelope, EventKind, Outcome, Reject, Visibility};

/// Resumes a rule with the chosen option. The decision row is still stored while it runs, so the
/// continuation reads its components by `id`. Writes through `Tx`; an error rolls the
/// command back. Returns the events the resumed rule raises.
pub(crate) type Continuation =
    fn(&mut Tx, DecisionId, &str) -> Result<Vec<(EventKind, Visibility)>, Reject>;

/// The kind of the test rule. It is registered like any kind, so the tests can open and answer
/// it; no shipped rule uses it.
pub const PROBE_KIND: &str = "test:probe";

/// The continuation registry, keyed by decision kind. Later rules add their rows here.
const CONTINUATIONS: &[(&str, Continuation)] = &[
    (PROBE_KIND, probe_continuation),
    (encounter::ENCOUNTER_KIND, encounter::resume),
    (conquest::CONQUEST_KIND, conquest::resume),
    (targeting::SPELL_TARGET_KIND, targeting::resume),
    (crate::items::VAULT_KIND, crate::items::resume),
    (
        crate::diplomacy::TREATY_KIND,
        crate::diplomacy::resume_treaty,
    ),
];

/// The probe's effect: option `a` adds 1 to the meta counter, any other option adds 10.
fn probe_continuation(
    tx: &mut Tx,
    _decision: DecisionId,
    option: &str,
) -> Result<Vec<(EventKind, Visibility)>, Reject> {
    let counter = tx.state().meta().counter;
    let delta = if option == "a" { 1 } else { 10 };
    MetaWriter::new(tx, ()).set_counter(counter + delta);
    Ok(Vec::new())
}

/// The decision kinds the core resumes itself, in registry order (T-111): the UI has a dialog for
/// each of these and for every kind a rule crate registers on `PhaseRules`.
pub fn core_kinds() -> Vec<&'static str> {
    CONTINUATIONS.iter().map(|(k, _)| *k).collect()
}

fn continuation(kind: &str) -> Option<Continuation> {
    CONTINUATIONS
        .iter()
        .find(|(k, _)| *k == kind)
        .map(|(_, c)| *c)
}

/// Checks an opening before a rule writes it: the seat exists, the kind has a continuation, and
/// the default is one of the listed options.
pub fn check_opening(
    s: &GameState,
    seat: SeatId,
    kind: &str,
    options: &[String],
    default: &str,
) -> Result<(), Reject> {
    if !s.seats.contains(&seat) {
        return Err(Reject::UnknownSeat(seat.0));
    }
    if continuation(kind).is_none() && s.phase_rules().decision_rule(kind).is_none() {
        return Err(Reject::UnknownDecisionKind(kind.into()));
    }
    // Empty options: a free answer that the continuation checks (T-083a). Then the default is
    // not listed either.
    if !options.is_empty() && !options.iter().any(|o| o == default) {
        return Err(Reject::InvalidOption(default.into()));
    }
    Ok(())
}

/// Opens a decision and returns its ID with the `decision.required` event. `components` carry
/// what the continuation needs to resume the rule. A rule calls `check_opening` first,
/// then stops its own work until `Decide` resumes it.
pub fn open(
    tx: &mut Tx,
    seat: SeatId,
    kind: &str,
    options: Vec<String>,
    default: String,
    deadline: u32,
    components: Components,
) -> (DecisionId, (EventKind, Visibility)) {
    let id = tx.create_decision(Decision {
        seat,
        kind: kind.into(),
        options,
        default,
        deadline,
        c: components,
    });
    let event = EventKind::DecisionRequired {
        decision: id.0,
        seat: seat.0,
        kind: kind.into(),
    };
    (id, (event, Visibility::All))
}

/// Answers a decision with its default, as a timeout or AI takeover does. The answer is applied
/// as a `Decide` from the decision's own seat, so it goes through the same checks.
pub fn answer_default(
    s: &mut GameState,
    decision: DecisionId,
    seq: u64,
) -> Result<Outcome, Reject> {
    let row = s
        .decisions
        .get(&decision)
        .ok_or(Reject::UnknownDecision(decision.0))?;
    let env = CommandEnvelope {
        seq,
        seat: row.seat,
        turn: s.meta().turn,
        client_ref: None,
        cmd: Command::Decide {
            decision: decision.0,
            option: row.default.clone(),
        },
    };
    s.apply_envelope(&env)
}

pub(crate) struct DecideCmd;

impl CommandHandler for DecideCmd {
    fn validate(&self, s: &GameState, seat: SeatId, cmd: &Command) -> Result<(), Reject> {
        let Command::Decide { decision, option } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let row = s
            .decisions
            .get(&DecisionId(*decision))
            .ok_or(Reject::UnknownDecision(*decision))?;
        if row.seat != seat {
            return Err(Reject::NotYourDecision(*decision));
        }
        if !row.options.is_empty() && !row.options.iter().any(|o| o == option) {
            return Err(Reject::InvalidOption(option.clone()));
        }
        Ok(())
    }

    fn apply(
        &self,
        tx: &mut Tx,
        _seat: SeatId,
        cmd: &Command,
    ) -> Result<Vec<(EventKind, Visibility)>, Reject> {
        let Command::Decide { decision, option } = cmd else {
            unreachable!("dispatched by `handler`")
        };
        let id = DecisionId(*decision);
        let row = tx
            .state()
            .decisions
            .get(&id)
            .cloned()
            .ok_or(Reject::UnknownDecision(*decision))?;
        let mut events = match continuation(&row.kind) {
            Some(resume) => resume(tx, id, option)?,
            None => {
                let rule = tx
                    .state()
                    .phase_rules()
                    .decision_rule(&row.kind)
                    .ok_or_else(|| Reject::UnknownDecisionKind(row.kind.clone()))?;
                (*rule)(tx, id, option)?
            }
        };
        tx.remove::<Decision>(&id);
        events.push((
            EventKind::DecisionResolved {
                decision: *decision,
                option: option.clone(),
            },
            Visibility::All,
        ));
        Ok(events)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{Components, SeatController};

    fn env(seat: u32, cmd: Command) -> CommandEnvelope {
        CommandEnvelope {
            seq: 1,
            seat: SeatId(seat),
            turn: 1,
            client_ref: None,
            cmd,
        }
    }

    fn decide(decision: u32, option: &str) -> Command {
        Command::Decide {
            decision,
            option: option.into(),
        }
    }

    /// Seat 0 is a local human, seat 1 a remote one.
    fn table() -> GameState {
        let mut s = GameState::new(7, 60, 40);
        s.apply(&Command::SetSeat {
            seat: SeatId(0),
            controller: SeatController::LocalHuman,
        })
        .unwrap();
        s.apply(&Command::SetSeat {
            seat: SeatId(1),
            controller: SeatController::RemoteHuman,
        })
        .unwrap();
        s
    }

    fn probe_options() -> Vec<String> {
        alloc::vec![String::from("a"), String::from("b")]
    }

    /// The test rule: a rule that pauses on a probe decision for `seat`. It opens the decision
    /// in one transaction, the way a rule handler does, and returns the decision's ID.
    fn open_probe(s: &mut GameState, seat: u32) -> u32 {
        let mut tx = Tx::new(s);
        let (id, (event, _)) = open(
            &mut tx,
            SeatId(seat),
            PROBE_KIND,
            probe_options(),
            String::from("b"),
            5,
            Components::new(),
        );
        assert_eq!(
            event,
            EventKind::DecisionRequired {
                decision: id.0,
                seat,
                kind: PROBE_KIND.into(),
            }
        );
        tx.commit();
        id.0
    }

    fn counter(s: &GameState) -> i64 {
        s.meta().counter
    }

    #[test]
    fn opening_a_decision_pauses_the_rule_until_decide() {
        let mut s = table();
        let id = open_probe(&mut s, 0);
        assert_eq!(counter(&s), 0, "the rule's effect waits for the answer");
        assert!(s.decisions.get(&DecisionId(id)).is_some());

        let out = s.apply_envelope(&env(0, decide(id, "a"))).unwrap();
        assert_eq!(counter(&s), 1, "option a resumes with its effect");
        assert!(s.decisions.get(&DecisionId(id)).is_none());
        assert!(out.events.iter().any(|e| matches!(
            &e.kind,
            EventKind::DecisionResolved { decision, option } if *decision == id && option == "a"
        )));
    }

    #[test]
    fn answer_default_resumes_with_the_default_option() {
        let mut s = table();
        let id = open_probe(&mut s, 0);
        answer_default(&mut s, DecisionId(id), 2).unwrap();
        assert_eq!(counter(&s), 10, "the probe's default is b");
        assert!(s.decisions.get(&DecisionId(id)).is_none());
    }

    #[test]
    fn only_the_decisions_seat_may_answer() {
        let mut s = table();
        let id = open_probe(&mut s, 0);
        let before = s.hash();
        assert_eq!(
            s.apply_envelope(&env(1, decide(id, "a"))).map(|_| ()),
            Err(Reject::NotYourDecision(id))
        );
        assert_eq!(before, s.hash());
    }

    #[test]
    fn unknown_decisions_and_unlisted_options_are_rejected() {
        let mut s = table();
        let id = open_probe(&mut s, 0);
        let before = s.hash();
        assert_eq!(
            s.apply_envelope(&env(0, decide(99, "a"))).map(|_| ()),
            Err(Reject::UnknownDecision(99))
        );
        assert_eq!(
            s.apply_envelope(&env(0, decide(id, "z"))).map(|_| ()),
            Err(Reject::InvalidOption("z".into()))
        );
        assert_eq!(before, s.hash());
        assert!(s.decisions.get(&DecisionId(id)).is_some());
    }

    #[test]
    fn a_decision_can_be_answered_only_once() {
        let mut s = table();
        let id = open_probe(&mut s, 0);
        s.apply_envelope(&env(0, decide(id, "a"))).unwrap();
        assert_eq!(
            s.apply_envelope(&env(0, decide(id, "a"))).map(|_| ()),
            Err(Reject::UnknownDecision(id))
        );
        assert_eq!(counter(&s), 1);
    }

    #[test]
    fn opening_checks_the_seat_the_kind_and_the_default() {
        let s = table();
        assert_eq!(
            check_opening(&s, SeatId(9), PROBE_KIND, &probe_options(), "b"),
            Err(Reject::UnknownSeat(9))
        );
        assert_eq!(
            check_opening(&s, SeatId(0), "nope", &probe_options(), "b"),
            Err(Reject::UnknownDecisionKind("nope".into()))
        );
        assert_eq!(
            check_opening(&s, SeatId(0), PROBE_KIND, &probe_options(), "z"),
            Err(Reject::InvalidOption("z".into()))
        );
        assert_eq!(
            check_opening(&s, SeatId(0), PROBE_KIND, &probe_options(), "b"),
            Ok(())
        );
    }

    #[test]
    fn opening_is_undone_exactly_by_its_patch() {
        let mut s = table();
        let before = s.hash();
        let mut tx = Tx::new(&mut s);
        open(
            &mut tx,
            SeatId(0),
            PROBE_KIND,
            probe_options(),
            String::from("b"),
            5,
            Components::new(),
        );
        let patch = tx.commit();
        patch.inverse().apply(&mut s);
        assert_eq!(s.hash(), before);
    }
}
