//! Expression language: grammar, precedence, literals, load errors with spans (architecture §5).

use mysteries_rules::expr::{Elem, ErrorKind, Expr, Field, Ty};
use proptest::prelude::*;

fn schema() -> Vec<Field<'static>> {
    vec![
        Field {
            path: "base",
            ty: Ty::Int,
        },
        Field {
            path: "self.turnsActive",
            ty: Ty::Int,
        },
        Field {
            path: "spell.realm",
            ty: Ty::Text,
        },
        Field {
            path: "unit.flying",
            ty: Ty::Bool,
        },
        Field {
            path: "unit.tags",
            ty: Ty::List(Elem::Text),
        },
    ]
}

fn tree(src: &str) -> String {
    Expr::compile(src, &schema())
        .unwrap_or_else(|e| panic!("{src:?} should compile: {e:?}"))
        .sexpr()
}

fn err(src: &str) -> (usize, usize, ErrorKind) {
    let e = Expr::compile(src, &schema()).expect_err("should be refused");
    (e.span.start as usize, e.span.end as usize, e.kind)
}

// Precedence and associativity.

#[test]
fn multiplication_binds_tighter_than_addition() {
    assert_eq!(tree("1 + 2 * 3"), "(+ 1 (* 2 3))");
    assert_eq!(tree("2 * 3 + 1"), "(+ (* 2 3) 1)");
}

#[test]
fn subtraction_and_division_are_left_associative() {
    assert_eq!(tree("1 - 2 - 3"), "(- (- 1 2) 3)");
    assert_eq!(tree("8 / 2 / 2"), "(/ (/ 8 2) 2)");
}

#[test]
fn parentheses_override_precedence() {
    assert_eq!(tree("(1 + 2) * 3"), "(* (+ 1 2) 3)");
}

#[test]
fn unary_minus_binds_tighter_than_multiplication() {
    assert_eq!(tree("-2 * 3"), "(* (neg 2) 3)");
}

#[test]
fn comparison_binds_tighter_than_not_and_and_or() {
    assert_eq!(tree("not 1 == 2"), "(not (== 1 2))");
    assert_eq!(
        tree("self.turnsActive > 4 or unit.flying and base > 1"),
        "(or (> self.turnsActive 4) (and unit.flying (> base 1)))"
    );
}

// Literals and rationals.

#[test]
fn rational_literal_is_written_without_spaces() {
    assert_eq!(tree("3/2"), "3/2");
    assert_eq!(tree("-3/2"), "(neg 3/2)");
    assert_eq!(tree("4/6"), "2/3", "rationals are stored reduced");
}

#[test]
fn spaced_division_is_an_operation_with_an_exact_rational_type() {
    let e = Expr::compile("3 / 2", &schema()).unwrap();
    assert_eq!(e.ty(), Ty::Rat);
    assert_eq!(e.sexpr(), "(/ 3 2)");
    assert_eq!(Expr::compile("3 + 2", &schema()).unwrap().ty(), Ty::Int);
}

#[test]
fn decimals_are_refused_with_their_span() {
    assert_eq!(err("1.5"), (0, 3, ErrorKind::DecimalNotAllowed));
    assert_eq!(err("base * 0.75"), (7, 11, ErrorKind::DecimalNotAllowed));
}

#[test]
fn zero_denominator_is_refused() {
    assert_eq!(err("3/0"), (0, 3, ErrorKind::ZeroDenominator));
}

#[test]
fn division_by_an_adjacent_rational_literal_is_refused() {
    // `x/3/4` would read as `x / (3/4)`; the author must write `x / 3 / 4` or `x / (3/4)`.
    assert_eq!(
        err("base / 3/4"),
        (7, 10, ErrorKind::DivisionByRationalLiteral)
    );
    assert_eq!(tree("base / (3/4)"), "(/ base 3/4)");
}

#[test]
fn integer_overflow_is_refused() {
    assert_eq!(
        err("99999999999999999999"),
        (0, 20, ErrorKind::IntegerOverflow)
    );
}

#[test]
fn text_and_lists() {
    assert_eq!(tree("spell.realm == 'life'"), "(== spell.realm 'life')");
    assert_eq!(
        tree("spell.realm in ['life', 'nature']"),
        "(in spell.realm ['life' 'nature'])"
    );
    assert_eq!(err("'open"), (0, 5, ErrorKind::UnterminatedText));
    assert_eq!(err("[]"), (0, 2, ErrorKind::EmptyList));
}

// Load errors name the offending span.

#[test]
fn unknown_field_is_a_load_error_with_its_span() {
    assert_eq!(err("base + spell.power"), (7, 18, ErrorKind::UnknownField));
}

#[test]
fn unknown_function_is_a_load_error_with_its_span() {
    assert_eq!(err("sqrt(base)"), (0, 4, ErrorKind::UnknownFunction));
}

#[test]
fn wrong_argument_count_is_refused() {
    assert_eq!(
        err("min(1)"),
        (
            0,
            6,
            ErrorKind::Arity {
                expected: 2,
                got: 1
            }
        )
    );
}

#[test]
fn type_errors_name_the_operator() {
    assert_eq!(err("1 and 2"), (2, 5, ErrorKind::TypeMismatch));
    assert_eq!(err("spell.realm + 1"), (12, 13, ErrorKind::TypeMismatch));
    assert_eq!(err("unit.flying == 1"), (12, 14, ErrorKind::TypeMismatch));
}

#[test]
fn conditions_must_be_boolean() {
    let e = Expr::compile_cond("base + 1", &schema()).unwrap_err();
    assert_eq!(e.kind, ErrorKind::NotBoolean);
    assert!(Expr::compile_cond("base > 1", &schema()).is_ok());
}

#[test]
fn unexpected_characters_and_trailing_input_are_refused() {
    assert_eq!(err("base $ 1"), (5, 6, ErrorKind::UnexpectedChar('$')));
    assert_eq!(err("base 1"), (5, 6, ErrorKind::Unexpected));
    assert_eq!(err("(base"), (5, 5, ErrorKind::Unexpected));
}

#[test]
fn deep_nesting_is_refused_instead_of_overflowing_the_stack() {
    let src = format!("{}1{}", "(".repeat(500), ")".repeat(500));
    let e = Expr::compile(&src, &schema()).unwrap_err();
    assert_eq!(e.kind, ErrorKind::TooDeep);
}

// Fuzz: arbitrary text never panics.

proptest! {
    #![proptest_config(ProptestConfig::with_cases(2000))]

    #[test]
    fn parser_never_panics_on_arbitrary_text(src in ".{0,200}") {
        let _ = Expr::compile(&src, &schema());
        let _ = Expr::compile_cond(&src, &schema());
    }

    #[test]
    fn parser_never_panics_on_grammar_shaped_text(
        parts in prop::collection::vec(prop::sample::select(vec![
            "1", "23", "3/4", "base", "unit.flying", "min", "(", ")", "[", "]", ",",
            "+", "-", "*", "/", "==", "!=", "<=", ">", "and", "or", "not", "in",
            "'x'", " ", ".", "'", "%", "é",
        ]), 0..40)
    ) {
        let src: String = parts.concat();
        let _ = Expr::compile(&src, &schema());
    }
}
