//! Evaluation: exact integer and rational arithmetic, checked errors, no panics (architecture §5,
//! ADR-0200). Test content only: every field name here is neutral.

use mom_rules::expr::{EvalError, EvalErrorKind, Expr, Field, Rat, Ty, Value};
use proptest::prelude::*;

/// Schema order matters: field references are indices into it.
fn schema() -> Vec<Field<'static>> {
    vec![
        Field {
            path: "base",
            ty: Ty::Int,
        },
        Field {
            path: "other",
            ty: Ty::Int,
        },
        Field {
            path: "big",
            ty: Ty::Rat,
        },
        Field {
            path: "flag",
            ty: Ty::Bool,
        },
        Field {
            path: "realm",
            ty: Ty::Text,
        },
    ]
}

fn compile(src: &str) -> Expr {
    Expr::compile(src, &schema()).unwrap_or_else(|e| panic!("{src:?} should compile: {e:?}"))
}

fn ctx(base: i64, other: i64) -> Vec<Value<'static>> {
    vec![
        Value::Int(base),
        Value::Int(other),
        Value::Rat(Rat::new(i128::MAX, 1).unwrap()),
        Value::Bool(false),
        Value::Text("nature"),
    ]
}

fn run(src: &str, base: i64) -> Result<Value<'static>, EvalError> {
    let expr = compile(src);
    let values = ctx(base, 0);
    // The result may borrow from `expr` only for text literals; none of these return text.
    expr.eval(&values).map(|v| match v {
        Value::Int(n) => Value::Int(n),
        Value::Rat(r) => Value::Rat(r),
        Value::Bool(b) => Value::Bool(b),
        other => panic!("unexpected non-scalar result {other:?}"),
    })
}

fn kind(result: Result<Value<'_>, EvalError>) -> EvalErrorKind {
    result.expect_err("should be an evaluation error").kind
}

fn rat(num: i128, den: i128) -> Value<'static> {
    Value::Rat(Rat::new(num, den).unwrap())
}

// Exact integer and rational results.

#[test]
fn max_ceil_expression_is_exact_for_bases_one_to_ten() {
    let expected = [1, 2, 3, 3, 4, 5, 6, 6, 7, 8];
    let expr = compile("max(1, ceil(base * 3 / 4))");
    for (base, want) in (1..=10).zip(expected) {
        let values = ctx(base, 0);
        assert_eq!(expr.eval(&values), Ok(Value::Int(want)), "base {base}");
    }
}

#[test]
fn division_is_an_exact_rational_even_for_integers() {
    assert_eq!(run("8 / 2", 0), Ok(rat(4, 1)));
    assert_eq!(run("base / 3 / 4", 6), Ok(rat(1, 2)));
    assert_eq!(run("base / (3/4)", 6), Ok(rat(8, 1)));
    assert_eq!(run("-base / 4", 6), Ok(rat(-3, 2)));
}

#[test]
fn integer_arithmetic_stays_integer() {
    assert_eq!(run("base * 3 + 1 - 2", 5), Ok(Value::Int(14)));
    assert_eq!(run("abs(base) + min(base, 2)", -4), Ok(Value::Int(0)));
    assert_eq!(run("clamp(base, 1, 5)", 9), Ok(Value::Int(5)));
    assert_eq!(run("clamp(base, 1, 5)", -3), Ok(Value::Int(1)));
}

#[test]
fn mixing_a_rational_promotes_the_result() {
    assert_eq!(run("min(base, 3/2)", 1), Ok(rat(1, 1)));
    assert_eq!(run("max(base, 3/2)", 1), Ok(rat(3, 2)));
}

#[test]
fn ceil_and_floor_round_rationals_towards_the_named_direction() {
    assert_eq!(run("ceil(base / 2)", -7), Ok(Value::Int(-3)));
    assert_eq!(run("floor(base / 2)", -7), Ok(Value::Int(-4)));
    assert_eq!(run("ceil(base / 2)", 7), Ok(Value::Int(4)));
    assert_eq!(run("floor(base)", 7), Ok(Value::Int(7)));
}

#[test]
fn comparisons_are_exact() {
    assert_eq!(run("base / 3 == 2", 6), Ok(Value::Bool(true)));
    assert_eq!(run("base / 4 < 2", 7), Ok(Value::Bool(true)));
    assert_eq!(run("base / 4 >= 2", 7), Ok(Value::Bool(false)));
}

// Boolean operators.

#[test]
fn and_or_short_circuit_so_the_right_side_is_not_evaluated() {
    // `base / 0` would be a division by zero, but the left side decides first.
    let expr = compile("flag and base / 0 > 1");
    assert_eq!(expr.eval(&ctx(5, 0)), Ok(Value::Bool(false)));
    let expr = compile("not flag or base / 0 > 1");
    assert_eq!(expr.eval(&ctx(5, 0)), Ok(Value::Bool(true)));
}

#[test]
fn eval_cond_returns_a_bool_and_refuses_other_types() {
    let expr = compile("base > 2");
    assert_eq!(expr.eval_cond(&ctx(3, 0)), Ok(true));
    assert_eq!(expr.eval_cond(&ctx(1, 0)), Ok(false));
    let not_a_cond = compile("base + 1");
    assert_eq!(
        kind(not_a_cond.eval_cond(&ctx(1, 0)).map(|_| Value::Bool(true))),
        EvalErrorKind::TypeMismatch
    );
}

// Errors, never panics.

#[test]
fn division_by_zero_is_an_error() {
    assert_eq!(kind(run("base / 0", 5)), EvalErrorKind::DivisionByZero);
    assert_eq!(
        kind(run("base / (base - 5)", 5)),
        EvalErrorKind::DivisionByZero
    );
    assert_eq!(
        kind(run("base / (1/2 - 1/2)", 5)),
        EvalErrorKind::DivisionByZero
    );
}

#[test]
fn integer_overflow_is_an_error() {
    assert_eq!(kind(run("base * base", i64::MAX)), EvalErrorKind::Overflow);
    assert_eq!(kind(run("base + 1", i64::MAX)), EvalErrorKind::Overflow);
    assert_eq!(kind(run("base - 2", i64::MIN + 1)), EvalErrorKind::Overflow);
    assert_eq!(kind(run("-base", i64::MIN)), EvalErrorKind::Overflow);
    assert_eq!(kind(run("abs(base)", i64::MIN)), EvalErrorKind::Overflow);
    assert_eq!(
        run("ceil(base / 2)", i64::MAX),
        Ok(Value::Int(4_611_686_018_427_387_904))
    );
    let expr = compile("ceil(big / 2)");
    assert_eq!(
        expr.eval(&ctx(0, 0)).map_err(|e| e.kind),
        Err(EvalErrorKind::Overflow)
    );
}

#[test]
fn rational_overflow_is_an_error() {
    let expr = compile("big * 2");
    assert_eq!(
        kind(expr.eval(&ctx(0, 0))),
        EvalErrorKind::Overflow,
        "i128::MAX * 2 must not wrap"
    );
    let expr = compile("big / 2");
    assert_eq!(expr.eval(&ctx(0, 0)), Ok(rat(i128::MAX, 2)));
}

#[test]
fn empty_clamp_range_is_an_error() {
    assert_eq!(kind(run("clamp(base, 5, 1)", 3)), EvalErrorKind::EmptyClamp);
}

#[test]
fn a_short_context_is_an_error_not_a_panic() {
    let expr = compile("other + 1");
    let short = vec![Value::Int(1)];
    assert_eq!(kind(expr.eval(&short)), EvalErrorKind::MissingField(1));
}

#[test]
fn a_context_value_of_the_wrong_type_is_an_error() {
    let expr = compile("base + 1");
    let wrong = vec![Value::Bool(true)];
    assert_eq!(kind(expr.eval(&wrong)), EvalErrorKind::TypeMismatch);
}

proptest! {
    #![proptest_config(ProptestConfig::with_cases(2000))]

    /// Every operation returns a value or an error for any operands, including the extremes.
    #[test]
    fn evaluation_never_panics(a in any::<i64>(), b in any::<i64>()) {
        let sources = [
            "base * other + base",
            "base / other",
            "ceil(base / other) - floor(other / base)",
            "min(base, other) - max(base, other)",
            "clamp(base, other, base) * 2",
            "abs(base) + abs(other)",
            "-base - -other",
            "base / other / other",
        ];
        for src in sources {
            let expr = compile(src);
            let values = ctx(a, b);
            let _ = expr.eval(&values);
        }
    }
}
