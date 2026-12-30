//! T-009b acceptance: per-wizard options are registry-checked, changed only by a logged
//! `SetOption`, held in wizard state (so they enter the hash), and feed a `mysteries-rules` stat.

use mysteries_core::options::{self, OptionValue};
use mysteries_core::state::SeatController;
use mysteries_core::{Command, CommandEnvelope, EventKind, GameState, Reject, Visibility};
use mysteries_rules::{
    ContentId, CtxShape, Modifier, Op, Phase, Rules, SourceRank, StatCtx, StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};
use mysteries_std::ids::{SeatId, WizardId};

const GATE: &str = "test:option/gate";
const LEVEL: &str = "test:option/level";
const POWER: StatId = StatId(1);

fn env(seat: u32, cmd: Command) -> CommandEnvelope {
    CommandEnvelope {
        seq: 1,
        seat: SeatId(seat),
        turn: 1,
        client_ref: None,
        cmd,
    }
}

fn set_option(wizard: u32, option: &str, value: OptionValue) -> Command {
    Command::SetOption {
        wizard,
        option: option.into(),
        value,
    }
}

/// Seat 0 is a local human with wizard 1.
fn one_wizard() -> GameState {
    let mut s = GameState::new(7, 60, 40);
    s.apply(&Command::SetSeat {
        seat: SeatId(0),
        controller: SeatController::LocalHuman,
    })
    .unwrap();
    s.apply(&Command::CreateWizard { seat: SeatId(0) }).unwrap();
    s
}

fn option_of(s: &GameState, wizard: u32, option: &str) -> Option<OptionValue> {
    s.wizards
        .get(&WizardId(wizard))
        .and_then(|w| w.options.get(option).cloned())
}

/// A test stat: base 0, plus 5 while the gate option is on. The rule layer turns options into
/// modifiers; the stat itself never reads state.
fn power(s: &GameState, wizard: u32) -> Fx {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: POWER,
            ctx: CtxShape::Wizard,
            base: |_, _| Fx::from_int(0),
            round: Rounding::HalfUp,
            clamp: None,
        })
        .unwrap();
    let mut ctx = StatCtx::default();
    if option_of(s, wizard, GATE) == Some(OptionValue::Bool(true)) {
        ctx.modifiers.push(Modifier {
            phase: Phase::Flat,
            priority: 0,
            source: SourceRank(0),
            content: ContentId(1),
            entity: Some(wizard),
            stat: POWER,
            op: Op::Add,
            operand: Fx::from_int(5),
            round: None,
            group: None,
        });
    }
    rules.stat(POWER, &ctx)
}

#[test]
fn registry_has_the_ruleconstants_shape_with_test_content_only() {
    for def in options::REGISTRY {
        assert!(
            def.id.starts_with("test:option/") || def.id == options::RAZE_CITY,
            "{} is not neutral test content or the design setting",
            def.id
        );
    }
    let gate = options::find(GATE).expect("gate option is registered");
    assert_eq!(gate.default, OptionValue::Bool(false));
    assert_eq!(gate.enabled_if, None);
    let gated = options::REGISTRY
        .iter()
        .find(|d| d.enabled_if.is_some())
        .expect("one option carries an enabledIf gate");
    assert!(options::find(gated.id).is_some());
}

#[test]
fn create_wizard_starts_every_option_at_its_registry_default() {
    let s = one_wizard();
    assert_eq!(option_of(&s, 1, GATE), Some(OptionValue::Bool(false)));
    assert_eq!(option_of(&s, 1, LEVEL), Some(OptionValue::Int(0)));
}

#[test]
fn set_option_is_logged_and_changes_a_test_stat() {
    let mut s = one_wizard();
    assert_eq!(power(&s, 1), Fx::from_int(0));
    let out = s
        .apply_envelope(&env(0, set_option(1, GATE, OptionValue::Bool(true))))
        .unwrap();
    assert_eq!(
        out.events[0].kind,
        EventKind::OptionSet {
            wizard: 1,
            option: GATE.into(),
            value: OptionValue::Bool(true),
        }
    );
    assert_eq!(out.events[0].vis, Visibility::All);
    assert_eq!(option_of(&s, 1, GATE), Some(OptionValue::Bool(true)));
    assert_eq!(power(&s, 1), Fx::from_int(5));
}

#[test]
fn changing_an_option_changes_the_state_hash() {
    let mut s = one_wizard();
    let before = s.hash();
    s.apply(&set_option(1, LEVEL, OptionValue::Int(3))).unwrap();
    assert_ne!(s.hash(), before);
    // Setting the same value again writes the same bytes: the hash is then unchanged.
    let same = s.hash();
    s.apply(&set_option(1, LEVEL, OptionValue::Int(3))).unwrap();
    assert_eq!(s.hash(), same);
}

#[test]
fn set_option_round_trips_through_the_patch_inverse() {
    let mut s = one_wizard();
    let before = s.hash();
    let out = s
        .apply(&set_option(1, GATE, OptionValue::Bool(true)))
        .unwrap();
    out.patch.inverse().apply(&mut s);
    assert_eq!(s.hash(), before);
    assert_eq!(option_of(&s, 1, GATE), Some(OptionValue::Bool(false)));
}

#[test]
fn unknown_option_is_rejected_and_changes_nothing() {
    let mut s = one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply(&set_option(
            1,
            "test:option/missing",
            OptionValue::Bool(true)
        ))
        .map(|_| ()),
        Err(Reject::UnknownOption("test:option/missing".into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn wrong_value_kind_is_rejected_and_changes_nothing() {
    let mut s = one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply(&set_option(1, GATE, OptionValue::Int(1)))
            .map(|_| ()),
        Err(Reject::WrongOptionKind(GATE.into()))
    );
    assert_eq!(
        s.apply(&set_option(1, LEVEL, OptionValue::Bool(true)))
            .map(|_| ()),
        Err(Reject::WrongOptionKind(LEVEL.into()))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn unknown_wizard_is_rejected_and_changes_nothing() {
    let mut s = one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply(&set_option(9, GATE, OptionValue::Bool(true)))
            .map(|_| ()),
        Err(Reject::UnknownWizard(9))
    );
    assert_eq!(s.hash(), before);
}

#[test]
fn only_the_wizards_seat_may_set_its_options() {
    let mut s = one_wizard();
    let before = s.hash();
    assert_eq!(
        s.apply_envelope(&env(2, set_option(1, GATE, OptionValue::Bool(true))))
            .map(|_| ()),
        Err(Reject::NotYourWizard(1))
    );
    assert_eq!(s.hash(), before);
}
