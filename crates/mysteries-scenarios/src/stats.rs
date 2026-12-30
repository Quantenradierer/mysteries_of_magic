//! Stat assertions (T-027a): `Scenario::expect_stat` checks a `mysteries-rules` stat's value and the
//! fragments of its explanation trace.
//!
//! Core stats are registered by name in T-029b, which is not built yet, so the stat here is a
//! test stat: its base is zero and its value is the modifiers its query supplies. The query takes
//! its one modifier from `data/test-content`, so the check runs on test content.

use mysteries_modhost::Record;
use mysteries_rules::{
    ContentId, CtxShape, Explanation, I18nKey, Modifier, Op, Phase, Rules, SourceRank, StatCtx,
    StatDef, StatId,
};
use mysteries_std::fixed::{Fx, Rounding};

use crate::Scenario;

/// The test stat (`TEST_STAT` is registered by `test_rules`).
pub const TEST_STAT: StatId = StatId(1);
/// The content ID the test content's starting-capital modifier carries.
const STARTING_CAPITAL: ContentId = ContentId(1);
/// Explain label of that modifier.
const STARTING_CAPITAL_LABEL: &str = "test:mod/starting-capital";

/// The rules a scenario starts with: the test stat and its explain label, nothing else.
pub fn test_rules() -> Rules {
    let mut rules = Rules::new();
    rules
        .define_stat(StatDef {
            id: TEST_STAT,
            ctx: CtxShape::Global,
            base: |_, _| Fx::ZERO,
            round: Rounding::Trunc,
            clamp: None,
        })
        .expect("test stat defines once");
    rules
        .define_label(STARTING_CAPITAL, I18nKey(STARTING_CAPITAL_LABEL.into()))
        .expect("test label defines once");
    rules
}

/// A stat and the context it is evaluated in.
#[derive(Clone, Debug)]
pub struct StatQuery {
    pub stat: StatId,
    pub ctx: StatCtx,
}

impl StatQuery {
    pub fn new(stat: StatId) -> Self {
        Self {
            stat,
            ctx: StatCtx::default(),
        }
    }

    pub fn modifier(mut self, modifier: Modifier) -> Self {
        self.ctx.modifiers.push(modifier);
        self
    }
}

/// The checks `Scenario::expect_stat` returns. Each one panics with the AT ID on failure.
pub struct StatExpect {
    at: &'static str,
    explanation: Explanation,
}

impl StatExpect {
    /// The stat's value is `expected`, a whole number of units.
    pub fn eq(self, expected: i64) -> Self {
        let want = Fx::from_int(expected).0;
        assert!(
            self.explanation.value == want,
            "{}: stat check failed: value {}, expected {expected}",
            self.at,
            show(self.explanation.value),
        );
        self
    }

    /// Some step of the explanation carries a label that contains `fragment`.
    pub fn explain_includes(self, fragment: &str) -> Self {
        let found = self
            .explanation
            .steps
            .iter()
            .any(|step| step.label.0.contains(fragment));
        assert!(
            found,
            "{}: explanation has no step labelled '{fragment}'",
            self.at
        );
        self
    }
}

/// Raw fixed-point units (`Fx::SCALE` = 1000) as text: whole numbers without decimals.
fn show(raw: i64) -> String {
    let sign = if raw < 0 { "-" } else { "" };
    let whole = raw.unsigned_abs() / 1000;
    let frac = raw.unsigned_abs() % 1000;
    if frac == 0 {
        format!("{sign}{whole}")
    } else {
        format!("{sign}{whole}.{frac:03}")
    }
}

impl Scenario {
    /// The test stat's query for test content's starting capital (`ruleConstants`).
    pub fn starting_capital_query(&self) -> StatQuery {
        let record = &self
            .content()
            .get("test:ruleConstants/core")
            .expect("test:ruleConstants/core is in test content")
            .record;
        let Record::RuleConstants(constants) = record else {
            panic!(
                "{}: test:ruleConstants/core is not a ruleConstants record",
                self.at()
            );
        };
        let capital = constants.values["startingCapital"];
        StatQuery::new(TEST_STAT).modifier(Modifier {
            phase: Phase::Flat,
            priority: 0,
            source: SourceRank(1),
            content: STARTING_CAPITAL,
            entity: None,
            stat: TEST_STAT,
            op: Op::Add,
            operand: Fx::from_int(capital),
            round: None,
            group: None,
        })
    }

    /// Evaluates `query` with its explanation; the checks on the result are the caller's.
    pub fn expect_stat(&self, query: &StatQuery) -> StatExpect {
        StatExpect {
            at: self.at(),
            explanation: self.rules().explain(query.stat, &query.ctx),
        }
    }
}
