//! Helpers shared by the mysteries-rules integration tests (one binary, see `tests/main.rs`).
//! Each is defined once here; the bodies are the ones the former test files used, unchanged.
//! Test-specific helpers stay in their own file.

use mysteries_rules::expr::{Expr, Field, Ty, Value};
use mysteries_rules::{ContentId, GroupId, Modifier, Rules, SourceRank, StatCtx, StatId};
use mysteries_std::fixed::Fx;
use mysteries_std::ids::{UnitId, WizardId};

pub const S: StatId = StatId(1);
pub const SUM: GroupId = GroupId(1);
pub const MAX: GroupId = GroupId(2);
pub const OWNER: WizardId = WizardId(1);
pub const SOURCE: SourceRank = SourceRank(0);
pub const WORLD: ContentId = ContentId(30);
pub const UNIT: UnitId = UnitId(7);

pub fn base0(_: &StatCtx, _: &Rules) -> Fx {
    Fx::ZERO
}

pub fn base10(_: &StatCtx, _: &Rules) -> Fx {
    Fx::from_int(10)
}

pub fn schema() -> Vec<Field<'static>> {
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

pub fn ctx(gold: i64) -> Vec<Value<'static>> {
    vec![Value::Int(gold), Value::Text("move")]
}

pub fn cond(src: &str) -> Expr {
    Expr::compile_cond(src, &schema()).unwrap()
}

pub fn eval(rules: &Rules, modifiers: Vec<Modifier>) -> Fx {
    let ctx = StatCtx {
        modifiers,
        ..StatCtx::default()
    };
    rules.stat(S, &ctx)
}

pub fn whole(n: i64) -> Fx {
    Fx::from_int(n)
}

/// Next lexicographic permutation of `v`, or false when `v` is the last one.
pub fn next_permutation(v: &mut [usize]) -> bool {
    let Some(i) = (1..v.len()).rev().find(|&i| v[i - 1] < v[i]) else {
        return false;
    };
    let j = (i..v.len()).rev().find(|&j| v[j] > v[i - 1]).unwrap();
    v.swap(i - 1, j);
    v[i..].reverse();
    true
}
