//! Restrictions (architecture §4, "Restrict"; T-017a). A `Restrict` effect forbids a command with
//! a reason key while its condition holds. Test content only: names are neutral.

use mom_rules::expr::{Expr, Field, Ty, Value};
use mom_rules::{ContentId, Effect, EffectIndex, Holder, I18nKey, SourceRank};
use mom_std::ids::WizardId;

const WIZ: Holder = Holder::Wizard(WizardId(1));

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

fn cond(src: &str) -> Expr {
    Expr::compile_cond(src, &schema()).unwrap()
}

fn ctx(gold: i64) -> Vec<Value<'static>> {
    vec![Value::Int(gold), Value::Text("move")]
}

fn restrict(key: u32, command: &str, when: Option<Expr>, reason: &str) -> Effect {
    Effect::Restrict {
        key: ContentId(key),
        command: command.into(),
        when,
        reason: I18nKey(reason.into()),
    }
}

fn key(reason: &str) -> Option<I18nKey> {
    Some(I18nKey(reason.into()))
}

#[test]
fn restrict_returns_the_reason_for_a_matching_command() {
    let mut index = EffectIndex::new();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            restrict(10, "move", None, "test.reason.move"),
        )
        .unwrap();
    assert_eq!(
        index.restriction("move", &ctx(0)),
        Ok(key("test.reason.move"))
    );
}

#[test]
fn restrict_is_none_for_another_command() {
    let mut index = EffectIndex::new();
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            restrict(10, "move", None, "test.reason.move"),
        )
        .unwrap();
    assert_eq!(index.restriction("spawn", &ctx(0)), Ok(None));
}

#[test]
fn restrict_is_none_when_its_condition_is_false() {
    let mut index = EffectIndex::new();
    let when = Some(cond("wizard.gold > 10"));
    index
        .insert(
            WIZ,
            1,
            SourceRank(0),
            restrict(10, "move", when, "test.reason.poor"),
        )
        .unwrap();
    assert_eq!(index.restriction("move", &ctx(5)), Ok(None));
    assert_eq!(
        index.restriction("move", &ctx(20)),
        Ok(key("test.reason.poor"))
    );
}

#[test]
fn the_first_live_restriction_in_the_total_order_gives_the_reason() {
    let mut index = EffectIndex::new();
    // Inserted out of order: the lower source rank comes first, whatever the slot.
    index
        .insert(
            Holder::World,
            1,
            SourceRank(2),
            restrict(10, "move", None, "test.reason.late"),
        )
        .unwrap();
    index
        .insert(
            WIZ,
            9,
            SourceRank(1),
            restrict(11, "move", None, "test.reason.early"),
        )
        .unwrap();
    assert_eq!(
        index.restriction("move", &ctx(0)),
        Ok(key("test.reason.early"))
    );

    // Removing the first live one hands the command to the next.
    assert!(index.remove(WIZ, 9));
    assert_eq!(
        index.restriction("move", &ctx(0)),
        Ok(key("test.reason.late"))
    );
    assert!(index.remove(Holder::World, 1));
    assert_eq!(index.restriction("move", &ctx(0)), Ok(None));
}
