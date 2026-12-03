//! Hooks, triggers and declarative actions (architecture §5, "Hooks"; NFR-02).
//! Test content only: hook and content names are neutral.

use mom_rules::expr::{Expr, Field, Ty, Value};
use mom_rules::{
    Action, Applied, ContentId, Effect, EffectIndex, Holder, RaiseError, Rules, Scope, SourceRank,
};
use mom_std::ids::{UnitId, WizardId};
use mom_std::rng::Rng;
use std::collections::BTreeMap;

const OWNER: WizardId = WizardId(1);
const UNIT: UnitId = UnitId(7);
const WIZ: Holder = Holder::Wizard(OWNER);

fn unit() -> Holder {
    Holder::Unit {
        id: UNIT,
        owner: OWNER,
    }
}

fn schema() -> Vec<Field<'static>> {
    vec![
        Field {
            path: "wizard.gold",
            ty: Ty::Int,
        },
        Field {
            path: "command.name",
            ty: Ty::Text,
        },
    ]
}

fn ctx(gold: i64) -> Vec<Value<'static>> {
    vec![Value::Int(gold), Value::Text("move")]
}

fn expr(src: &str) -> Expr {
    Expr::compile(src, &schema()).unwrap()
}

fn cond(src: &str) -> Expr {
    Expr::compile_cond(src, &schema()).unwrap()
}

/// Test-only sink: logs each applied action with its holder, and rolls a named `Rng` stream per
/// `chance` action. Other streams are never touched.
#[derive(Default)]
struct Sink {
    log: Vec<(Holder, String)>,
    streams: BTreeMap<String, Rng>,
}

impl Sink {
    fn new() -> Sink {
        let mut streams = BTreeMap::new();
        for name in ["combat", "events"] {
            streams.insert(name.to_string(), Rng::from_seed(42));
        }
        Sink {
            log: Vec::new(),
            streams,
        }
    }
}

impl mom_rules::ActionSink for Sink {
    type Error = ();

    fn apply(&mut self, holder: Holder, act: Applied<'_>) -> Result<(), ()> {
        self.log.push((holder, format!("{act:?}")));
        Ok(())
    }

    fn roll(&mut self, stream: &str, percent: i64) -> Result<bool, ()> {
        let rng = self.streams.get_mut(stream).ok_or(())?;
        Ok(rng.percent(percent.clamp(0, 100) as u32))
    }

    fn open_decision(
        &mut self,
        holder: Holder,
        kind: &str,
        _options: &[String],
        default: &str,
    ) -> Result<(), ()> {
        self.log.push((holder, format!("open:{kind}:{default}")));
        Ok(())
    }
}

fn trigger(
    key: u32,
    on: mom_rules::HookId,
    scope: Scope,
    priority: i16,
    when: Option<Expr>,
    actions: Vec<Action>,
) -> Effect {
    Effect::Trigger {
        key: ContentId(key),
        on,
        scope,
        priority,
        when,
        actions,
    }
}

fn hook(rules: &mut Rules, name: &str) -> mom_rules::HookId {
    rules.define_hook(name).expect("hook is new")
}

#[test]
fn triggers_on_one_hook_run_in_total_order() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "phase.events");
    let other = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();

    // Inserted out of order. The order is priority, source rank, content ID, entity, then slot.
    let emit = |s: &str| vec![Action::Emit(s.to_string())];
    index
        .insert(
            Holder::World,
            1,
            SourceRank(1),
            trigger(30, h, Scope::World, 0, None, emit("world-c30-s1")),
        )
        .unwrap();
    index
        .insert(
            unit(),
            1,
            SourceRank(0),
            trigger(10, h, Scope::Self_, 0, None, emit("unit-c10-s0")),
        )
        .unwrap();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(20, h, Scope::Owner, -1, None, emit("wiz-c20-p-1")),
        )
        .unwrap();
    index
        .insert(
            WIZ,
            2,
            SourceRank(0),
            trigger(5, other, Scope::Self_, -5, None, emit("other-hook")),
        )
        .unwrap();

    let mut sink = Sink::new();
    index.raise(h, unit(), &ctx(0), &mut sink).unwrap();
    let order: Vec<&str> = sink.log.iter().map(|(_, s)| s.as_str()).collect();
    assert_eq!(
        order,
        [
            "Emit(\"wiz-c20-p-1\")",
            "Emit(\"unit-c10-s0\")",
            "Emit(\"world-c30-s1\")",
        ]
    );
}

#[test]
fn scope_and_when_decide_which_triggers_run() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "phase.events");
    let mut index = EffectIndex::new();
    // Self on the wizard: does not reach a unit subject.
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(
                1,
                h,
                Scope::Self_,
                0,
                None,
                vec![Action::Emit("self".into())],
            ),
        )
        .unwrap();
    // Owner-scoped on the wizard: reaches the unit, but its condition is false.
    index
        .insert(
            WIZ,
            2,
            SourceRank(0),
            trigger(
                2,
                h,
                Scope::Owner,
                0,
                Some(cond("wizard.gold > 100")),
                vec![Action::Emit("rich".into())],
            ),
        )
        .unwrap();
    // World trigger on the wizard, true: runs for any subject.
    index
        .insert(
            WIZ,
            3,
            SourceRank(0),
            trigger(
                3,
                h,
                Scope::World,
                0,
                Some(cond("wizard.gold > 1")),
                vec![Action::Emit("world".into())],
            ),
        )
        .unwrap();

    let mut sink = Sink::new();
    index.raise(h, unit(), &ctx(5), &mut sink).unwrap();
    assert_eq!(sink.log.len(), 1);
    assert_eq!(sink.log[0].1, "Emit(\"world\")");
}

#[test]
fn chance_draws_only_from_its_named_stream() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "combat.start");
    let mut index = EffectIndex::new();
    let chance = Action::Chance {
        stream: "combat".into(),
        percent: expr("wizard.gold * 10"),
        then: vec![Action::Emit("hit".into())],
        otherwise: vec![Action::Emit("miss".into())],
    };
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(1, h, Scope::Self_, 0, None, vec![chance]),
        )
        .unwrap();

    let mut sink = Sink::new();
    let events_before = sink.streams["events"].clone();
    index.raise(h, WIZ, &ctx(5), &mut sink).unwrap();

    // The branch was chosen by the named stream, and only that stream advanced.
    let mut expected = Rng::from_seed(42);
    let hit = expected.percent(50);
    let want = if hit {
        "Emit(\"hit\")"
    } else {
        "Emit(\"miss\")"
    };
    assert_eq!(sink.log[0].1, want);
    assert_eq!(sink.streams["combat"], expected);
    assert_eq!(sink.streams["events"], events_before);
}

#[test]
fn declarative_actions_apply_in_order_with_evaluated_amounts() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();
    let actions = vec![
        Action::Adjust {
            resource: ContentId(1),
            amount: expr("wizard.gold * 2"),
        },
        Action::Damage { amount: expr("3") },
        Action::Heal { amount: expr("1") },
        Action::AddEnchantment(ContentId(4)),
        Action::RemoveEnchantment(ContentId(4)),
        Action::SpawnUnit(ContentId(5)),
        Action::ChangeTerrain(ContentId(6)),
        Action::EndCondition(ContentId(7)),
        Action::Emit("done".into()),
    ];
    index
        .insert(
            unit(),
            1,
            SourceRank(0),
            trigger(1, h, Scope::Self_, 0, None, actions),
        )
        .unwrap();

    let mut sink = Sink::new();
    index.raise(h, unit(), &ctx(4), &mut sink).unwrap();
    let got: Vec<&str> = sink.log.iter().map(|(_, s)| s.as_str()).collect();
    assert_eq!(
        got,
        [
            "Adjust { resource: ContentId(1), amount: 8 }",
            "Damage(3)",
            "Heal(1)",
            "AddEnchantment(ContentId(4))",
            "RemoveEnchantment(ContentId(4))",
            "SpawnUnit(ContentId(5))",
            "ChangeTerrain(ContentId(6))",
            "EndCondition(ContentId(7))",
            "Emit(\"done\")",
        ]
    );
    // Actions act on the trigger's holder.
    assert!(sink.log.iter().all(|(holder, _)| *holder == unit()));
}

#[test]
fn a_false_condition_or_another_hook_runs_nothing() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "turn.start");
    let g = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(
                1,
                h,
                Scope::Self_,
                0,
                Some(cond("wizard.gold > 9")),
                vec![Action::Emit("x".into())],
            ),
        )
        .unwrap();
    index
        .insert(
            WIZ,
            2,
            SourceRank(0),
            trigger(2, g, Scope::Self_, 0, None, vec![]),
        )
        .unwrap();

    let mut sink = Sink::new();
    index.raise(h, WIZ, &ctx(1), &mut sink).unwrap();
    assert!(sink.log.is_empty());
}

#[test]
fn a_non_integer_amount_is_refused_not_rounded() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(
                1,
                h,
                Scope::Self_,
                0,
                None,
                vec![Action::Damage {
                    amount: expr("3 / 2"),
                }],
            ),
        )
        .unwrap();

    let mut sink = Sink::new();
    let err = index.raise(h, WIZ, &ctx(1), &mut sink).unwrap_err();
    assert!(matches!(err, RaiseError::NotInteger));
    assert!(sink.log.is_empty());
}

#[test]
fn removed_triggers_no_longer_run() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(1, h, Scope::Self_, 0, None, vec![Action::Emit("x".into())]),
        )
        .unwrap();

    index.remove_holder(WIZ);
    let mut sink = Sink::new();
    index.raise(h, WIZ, &ctx(0), &mut sink).unwrap();
    assert!(sink.log.is_empty());
}

#[test]
fn hook_names_are_registered_once() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "phase.events");
    assert_eq!(rules.hook("phase.events"), Some(h));
    assert_eq!(rules.hook("phase.missing"), None);
    assert_eq!(rules.define_hook("phase.events"), None);
}

#[test]
fn an_opened_decision_pauses_only_its_own_rule() {
    let mut rules = Rules::new();
    let h = hook(&mut rules, "turn.end");
    let mut index = EffectIndex::new();
    let open = Action::OpenDecision {
        kind: "test:decide".into(),
        options: vec!["a".into(), "b".into()],
        default: "b".into(),
    };
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            trigger(
                10,
                h,
                Scope::Self_,
                0,
                None,
                vec![open, Action::Emit("after".into())],
            ),
        )
        .unwrap();
    index
        .insert(
            WIZ,
            2,
            SourceRank(0),
            trigger(
                11,
                h,
                Scope::Self_,
                1,
                None,
                vec![Action::Emit("other".into())],
            ),
        )
        .unwrap();
    let mut sink = Sink::new();
    index.raise(h, WIZ, &[], &mut sink).unwrap();
    let log: Vec<&str> = sink.log.iter().map(|(_, s)| s.as_str()).collect();
    assert_eq!(log, ["open:test:decide:b", "Emit(\"other\")"]);
}
