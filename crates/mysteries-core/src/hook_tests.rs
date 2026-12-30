//! Hooks that open decisions, and restrictions against commands (architecture §3 "Decisions
//! inside a command", §5 "Hooks"; T-017a). Test content only: names are neutral.

use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;

use mysteries_rules::{
    Action, ActionSink, ContentId, Effect, EffectIndex, Holder, HookId, I18nKey, Rules, Scope,
    SourceRank,
};
use mysteries_std::ids::{DecisionId, SeatId, WizardId};

use crate::decision::{self, PROBE_KIND};
use crate::state::{MetaWriter, SeatController};
use crate::{Command, CommandEnvelope, GameState, Tx};

/// A two-seat game with wizard 1 on seat 0.
fn table() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

const WIZARD: WizardId = WizardId(1);

fn decide(decision: u32, option: &str) -> CommandEnvelope {
    CommandEnvelope {
        seq: 2,
        seat: SeatId(0),
        turn: 1,
        client_ref: None,
        cmd: Command::Decide {
            decision,
            option: option.into(),
        },
    }
}

/// Test sink over a transaction. A decision opens for the seat of the holder's wizard.
struct Sink<'t, 'a> {
    tx: &'t mut Tx<'a>,
    log: Vec<String>,
    opened: Vec<DecisionId>,
}

impl ActionSink for Sink<'_, '_> {
    type Error = ();

    fn apply(&mut self, _holder: Holder, act: mysteries_rules::Applied<'_>) -> Result<(), ()> {
        self.log.push(alloc::format!("{act:?}"));
        Ok(())
    }

    fn roll(&mut self, _stream: &str, _percent: i64) -> Result<bool, ()> {
        Ok(false)
    }

    fn open_decision(
        &mut self,
        holder: Holder,
        kind: &str,
        options: &[String],
        default: &str,
    ) -> Result<(), ()> {
        let wizard = match holder {
            Holder::Wizard(w) | Holder::Unit { owner: w, .. } | Holder::City { owner: w, .. } => w,
            Holder::World | Holder::Site(_) => return Err(()),
        };
        let seat = self.tx.state().wizards.get(&wizard).ok_or(())?.seat;
        decision::check_opening(self.tx.state(), seat, kind, options, default).map_err(|_| ())?;
        let (id, _) = decision::open(
            self.tx,
            seat,
            kind,
            options.to_vec(),
            default.into(),
            0,
            crate::state::Components::new(),
        );
        self.opened.push(id);
        self.log.push(alloc::format!("opened:{kind}"));
        Ok(())
    }
}

fn emit(key: &str) -> Action {
    Action::Emit(key.into())
}

fn trigger(key: u32, on: HookId, priority: i16, actions: Vec<Action>) -> Effect {
    Effect::Trigger {
        key: ContentId(key),
        on,
        scope: Scope::World,
        priority,
        when: None,
        actions,
    }
}

#[test]
fn a_hook_that_opens_a_decision_pauses_its_rule_until_decide() {
    let mut s = table();
    let mut rules = Rules::new();
    let hook = rules.define_hook("turn.end").unwrap();
    let mut index = EffectIndex::new();
    let open = Action::OpenDecision {
        kind: PROBE_KIND.into(),
        options: vec!["a".into(), "b".into()],
        default: "b".into(),
    };
    let holder = Holder::Wizard(WIZARD);
    index
        .insert(
            holder,
            1,
            SourceRank(0),
            trigger(10, hook, 0, vec![open, emit("after")]),
        )
        .unwrap();
    index
        .insert(
            holder,
            2,
            SourceRank(0),
            trigger(11, hook, 1, vec![emit("other")]),
        )
        .unwrap();

    let mut tx = Tx::new(&mut s);
    let mut sink = Sink {
        tx: &mut tx,
        log: vec![],
        opened: vec![],
    };
    index.raise(hook, holder, &[], &mut sink).unwrap();
    let (log, opened) = (sink.log, sink.opened);
    tx.commit();

    // The paused rule's `after` never runs; the other trigger on the hook still does.
    assert_eq!(log, vec!["opened:test:probe", "Emit(\"other\")"]);
    let id = opened[0];
    assert_eq!(
        s.meta().counter,
        0,
        "the rule's effect waits for the answer"
    );

    s.apply_envelope(&decide(id.0, "a")).unwrap();
    assert_eq!(
        s.meta().counter,
        1,
        "Decide resumes the decision's continuation"
    );
    assert!(s.decisions.get(&id).is_none());
}

#[test]
fn a_restricted_command_leaves_the_hash_unchanged() {
    let mut s = table();
    let mut index = EffectIndex::new();
    index
        .insert(
            Holder::World,
            1,
            SourceRank(0),
            Effect::Restrict {
                key: ContentId(20),
                command: "move".into(),
                when: None,
                reason: I18nKey("test.reason.sealed".into()),
            },
        )
        .unwrap();
    let before = s.hash();

    // The handler writes, then finds the restriction and rolls the writes back.
    let mut tx = Tx::new(&mut s);
    MetaWriter::new(&mut tx, ()).set_counter(5);
    let reason = index.restriction("move", &[]).unwrap();
    assert_eq!(reason, Some(I18nKey("test.reason.sealed".into())));
    tx.rollback();

    assert_eq!(s.hash(), before);
    assert_eq!(s.meta().counter, 0);
}
