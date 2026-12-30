//! Typed, side-effect-free expression language for modifier values and conditions (architecture
//! §5, "Content as data"). Grammar and rules: `crates/mysteries-rules/CLAUDE.md`.
//!
//! Strings are parsed and type-checked once, at load, against a context schema. Field and
//! function names are resolved there, so a bad name is a load error with the span of the text.

use alloc::boxed::Box;
use alloc::string::String;
use alloc::vec::Vec;

use mysteries_std::fixed::Ratio;

mod eval;
mod lex;
mod parse;

pub use eval::{EvalError, EvalErrorKind, Rat, Value};

/// A context field the expression may read. The schema is passed in explicitly; the field
/// catalogue for each `CtxShape` belongs to the stat that declares it (design, provisional).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Field<'a> {
    pub path: &'a str,
    pub ty: Ty,
}

/// Value types. Integers and rationals are exact; there is no float type.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ty {
    Int,
    Rat,
    Bool,
    Text,
    List(Elem),
}

/// Element types of a list literal or list field.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Elem {
    Int,
    Rat,
    Text,
}

/// Byte offsets into the source text.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Span {
    pub start: u32,
    pub end: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExprError {
    pub span: Span,
    pub kind: ErrorKind,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ErrorKind {
    UnexpectedChar(char),
    UnterminatedText,
    /// `1.5`: decimals are refused, content never carries floats. Write `3/2`.
    DecimalNotAllowed,
    IntegerOverflow,
    /// A token was found where another was expected (or input ended).
    Unexpected,
    UnknownField,
    UnknownFunction,
    Arity {
        expected: usize,
        got: usize,
    },
    TypeMismatch,
    /// A condition must be boolean.
    NotBoolean,
    EmptyList,
    ZeroDenominator,
    /// `x/3/4` reads as `x / (3/4)`. Write `x / 3 / 4`, or `x / (3/4)` to divide by a rational.
    DivisionByRationalLiteral,
    /// Nesting deeper than the parser allows.
    TooDeep,
}

/// A checked expression. Field references are indices into the schema it was compiled against.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Expr {
    node: Node,
    ty: Ty,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum BinOp {
    Add,
    Sub,
    Mul,
    Div,
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    In,
    And,
    Or,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Func {
    Min,
    Max,
    Abs,
    Clamp,
    Ceil,
    Floor,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum Node {
    Int(i64),
    Rat(Ratio),
    Bool(bool),
    Text(String),
    List(Vec<Node>),
    /// Schema index, and the path as written (for `sexpr`).
    Field(usize, String),
    Neg(Box<Node>),
    Not(Box<Node>),
    Bin(BinOp, Box<Node>, Box<Node>),
    Call(Func, Vec<Node>),
}

impl Expr {
    /// Parse and type-check `src` against `schema`.
    pub fn compile(src: &str, schema: &[Field<'_>]) -> Result<Expr, ExprError> {
        parse::compile(src, schema)
    }

    /// Like [`Expr::compile`], and the result must be boolean (a condition).
    pub fn compile_cond(src: &str, schema: &[Field<'_>]) -> Result<Expr, ExprError> {
        let expr = Expr::compile(src, schema)?;
        if expr.ty != Ty::Bool {
            return Err(ExprError {
                span: Span {
                    start: 0,
                    end: src.len() as u32,
                },
                kind: ErrorKind::NotBoolean,
            });
        }
        Ok(expr)
    }

    pub fn ty(&self) -> Ty {
        self.ty
    }

    /// The checked tree as an S-expression, for tests and explain output.
    pub fn sexpr(&self) -> String {
        let mut out = String::new();
        self.node.write(&mut out);
        out
    }
}

impl Node {
    fn write(&self, out: &mut String) {
        match self {
            Node::Int(n) => out.push_str(&alloc::format!("{n}")),
            Node::Rat(r) => {
                out.push_str(&alloc::format!("{}", r.numerator()));
                if r.denominator() != 1 {
                    out.push_str(&alloc::format!("/{}", r.denominator()));
                }
            }
            Node::Bool(b) => out.push_str(if *b { "true" } else { "false" }),
            Node::Text(t) => {
                out.push('\'');
                out.push_str(t);
                out.push('\'');
            }
            Node::List(items) => {
                out.push('[');
                for (i, item) in items.iter().enumerate() {
                    if i > 0 {
                        out.push(' ');
                    }
                    item.write(out);
                }
                out.push(']');
            }
            Node::Field(_, path) => out.push_str(path),
            Node::Neg(x) => write_call(out, "neg", &[x]),
            Node::Not(x) => write_call(out, "not", &[x]),
            Node::Bin(op, a, b) => write_call(out, op.name(), &[a, b]),
            Node::Call(f, args) => {
                out.push('(');
                out.push_str(f.name());
                for a in args {
                    out.push(' ');
                    a.write(out);
                }
                out.push(')');
            }
        }
    }
}

fn write_call(out: &mut String, name: &str, args: &[&Node]) {
    out.push('(');
    out.push_str(name);
    for a in args {
        out.push(' ');
        a.write(out);
    }
    out.push(')');
}

impl BinOp {
    fn name(self) -> &'static str {
        match self {
            BinOp::Add => "+",
            BinOp::Sub => "-",
            BinOp::Mul => "*",
            BinOp::Div => "/",
            BinOp::Eq => "==",
            BinOp::Ne => "!=",
            BinOp::Lt => "<",
            BinOp::Le => "<=",
            BinOp::Gt => ">",
            BinOp::Ge => ">=",
            BinOp::In => "in",
            BinOp::And => "and",
            BinOp::Or => "or",
        }
    }
}

impl Func {
    fn name(self) -> &'static str {
        match self {
            Func::Min => "min",
            Func::Max => "max",
            Func::Abs => "abs",
            Func::Clamp => "clamp",
            Func::Ceil => "ceil",
            Func::Floor => "floor",
        }
    }
}
