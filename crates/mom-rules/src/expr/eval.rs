//! Evaluation of a checked tree (architecture §5, ADR-0200). Integers are `i64`, rationals are
//! reduced `i128` fractions, and nothing rounds: `ceil` and `floor` name their rounding. Every
//! overflow and division by zero is an error, never a panic. Scalar results and membership tests
//! (`in`) do not allocate.

use core::cmp::Ordering;

use alloc::rc::Rc;
use alloc::vec::Vec;

use super::{BinOp, Expr, Func, Node};

/// An exact rational. Always reduced, with a positive denominator.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rat {
    num: i128,
    den: i128,
}

impl Rat {
    /// `num / den` in lowest terms. `None` for a zero denominator, or when the reduced value does
    /// not fit (only `i128::MIN` over one or two such extremes).
    pub fn new(num: i128, den: i128) -> Option<Rat> {
        if den == 0 {
            return None;
        }
        let g = gcd(num.unsigned_abs(), den.unsigned_abs());
        let negative = num != 0 && (num < 0) != (den < 0);
        let n_mag = num.unsigned_abs() / g;
        let d_mag = den.unsigned_abs() / g;
        let den = i128::try_from(d_mag).ok()?;
        let num = if negative {
            0i128.checked_sub_unsigned(n_mag)?
        } else {
            i128::try_from(n_mag).ok()?
        };
        Some(Rat { num, den })
    }

    fn from_ratio(r: mom_std::fixed::Ratio) -> Rat {
        // `Ratio` is reduced with a positive denominator already, so no normalising is needed.
        Rat {
            num: i128::from(r.numerator()),
            den: i128::from(r.denominator()),
        }
    }

    fn from_int(n: i64) -> Rat {
        Rat {
            num: i128::from(n),
            den: 1,
        }
    }

    fn add(self, o: Rat) -> Result<Rat, EvalErrorKind> {
        let l = ovf(self.num.checked_mul(o.den))?;
        let r = ovf(o.num.checked_mul(self.den))?;
        let n = ovf(l.checked_add(r))?;
        reduce(n, ovf(self.den.checked_mul(o.den))?)
    }

    fn neg(self) -> Result<Rat, EvalErrorKind> {
        Ok(Rat {
            num: ovf(self.num.checked_neg())?,
            den: self.den,
        })
    }

    fn sub(self, o: Rat) -> Result<Rat, EvalErrorKind> {
        self.add(o.neg()?)
    }

    fn mul(self, o: Rat) -> Result<Rat, EvalErrorKind> {
        let n = ovf(self.num.checked_mul(o.num))?;
        reduce(n, ovf(self.den.checked_mul(o.den))?)
    }

    fn div(self, o: Rat) -> Result<Rat, EvalErrorKind> {
        if o.num == 0 {
            return Err(EvalErrorKind::DivisionByZero);
        }
        let n = ovf(self.num.checked_mul(o.den))?;
        reduce(n, ovf(self.den.checked_mul(o.num))?)
    }

    fn cmp(self, o: Rat) -> Result<Ordering, EvalErrorKind> {
        let l = ovf(self.num.checked_mul(o.den))?;
        let r = ovf(o.num.checked_mul(self.den))?;
        Ok(l.cmp(&r))
    }

    /// Floor, as an integer that must fit `i64`.
    fn floor(self) -> Result<i64, EvalErrorKind> {
        // `den` is positive, so Euclidean division is floor division.
        let q = self.num.div_euclid(self.den);
        i64::try_from(q).map_err(|_| EvalErrorKind::Overflow)
    }

    fn ceil(self) -> Result<i64, EvalErrorKind> {
        let q = self.num.div_euclid(self.den);
        let q = if self.num.rem_euclid(self.den) == 0 {
            q
        } else {
            ovf(q.checked_add(1))?
        };
        i64::try_from(q).map_err(|_| EvalErrorKind::Overflow)
    }
}

fn gcd(mut a: u128, mut b: u128) -> u128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

fn ovf<T>(value: Option<T>) -> Result<T, EvalErrorKind> {
    value.ok_or(EvalErrorKind::Overflow)
}

/// Reduce `n / d` (both checked, `d` non-zero by construction) back into a `Rat`.
fn reduce(n: i128, d: i128) -> Result<Rat, EvalErrorKind> {
    ovf(Rat::new(n, d))
}

/// A runtime value. Text borrows from the expression or the context.
///
/// `List` is reference-counted, so cloning a context value never copies its elements. It must
/// stay `Rc<[Value<'a>]>`: `Cow<'a, [Value<'a>]>` would make `Value` invariant in `'a`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Value<'a> {
    Int(i64),
    Rat(Rat),
    Bool(bool),
    Text(&'a str),
    List(Rc<[Value<'a>]>),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EvalError {
    pub kind: EvalErrorKind,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EvalErrorKind {
    /// Integer or rational arithmetic left its range.
    Overflow,
    DivisionByZero,
    /// `clamp(x, lo, hi)` with `lo > hi`.
    EmptyClamp,
    /// The context has no value at this schema index.
    MissingField(usize),
    /// A value of the wrong runtime type reached an operator (only possible with a context
    /// value that disagrees with its schema).
    TypeMismatch,
}

impl Expr {
    /// Evaluate against a context whose values follow the schema the expression was compiled with.
    pub fn eval<'a>(&'a self, ctx: &'a [Value<'a>]) -> Result<Value<'a>, EvalError> {
        eval_node(&self.node, ctx).map_err(|kind| EvalError { kind })
    }

    /// Like [`Expr::eval`], and the result must be a boolean.
    pub fn eval_cond(&self, ctx: &[Value<'_>]) -> Result<bool, EvalError> {
        let value = self.eval(ctx)?;
        as_bool(value).map_err(|kind| EvalError { kind })
    }
}

fn as_bool(value: Value<'_>) -> Result<bool, EvalErrorKind> {
    match value {
        Value::Bool(b) => Ok(b),
        _ => Err(EvalErrorKind::TypeMismatch),
    }
}

/// The rational view of a numeric value.
fn num(value: &Value<'_>) -> Result<Rat, EvalErrorKind> {
    match value {
        Value::Int(n) => Ok(Rat::from_int(*n)),
        Value::Rat(r) => Ok(*r),
        _ => Err(EvalErrorKind::TypeMismatch),
    }
}

fn cmp_num(a: &Value<'_>, b: &Value<'_>) -> Result<Ordering, EvalErrorKind> {
    if let (Value::Int(x), Value::Int(y)) = (a, b) {
        return Ok(x.cmp(y));
    }
    num(a)?.cmp(num(b)?)
}

fn equal(a: &Value<'_>, b: &Value<'_>) -> Result<bool, EvalErrorKind> {
    Ok(match (a, b) {
        (Value::Text(x), Value::Text(y)) => x == y,
        (Value::Bool(x), Value::Bool(y)) => x == y,
        _ => cmp_num(a, b)? == Ordering::Equal,
    })
}

/// A numeric result keeps `Int` unless one of the operands was a rational (ADR-0200).
fn promote(value: Value<'_>, any_rat: bool) -> Result<Value<'_>, EvalErrorKind> {
    if any_rat {
        Ok(Value::Rat(num(&value)?))
    } else {
        Ok(value)
    }
}

fn is_rat(value: &Value<'_>) -> bool {
    matches!(value, Value::Rat(_))
}

fn eval_node<'a>(node: &'a Node, ctx: &'a [Value<'a>]) -> Result<Value<'a>, EvalErrorKind> {
    match node {
        Node::Int(n) => Ok(Value::Int(*n)),
        Node::Rat(r) => Ok(Value::Rat(Rat::from_ratio(*r))),
        Node::Bool(b) => Ok(Value::Bool(*b)),
        Node::Text(t) => Ok(Value::Text(t.as_str())),
        Node::List(items) => {
            let values = items
                .iter()
                .map(|item| eval_node(item, ctx))
                .collect::<Result<Vec<_>, _>>()?;
            Ok(Value::List(Rc::from(values)))
        }
        Node::Field(index, _) => ctx
            .get(*index)
            .cloned()
            .ok_or(EvalErrorKind::MissingField(*index)),
        Node::Neg(x) => match eval_node(x, ctx)? {
            Value::Int(n) => Ok(Value::Int(ovf(n.checked_neg())?)),
            Value::Rat(r) => Ok(Value::Rat(r.neg()?)),
            _ => Err(EvalErrorKind::TypeMismatch),
        },
        Node::Not(x) => Ok(Value::Bool(!as_bool(eval_node(x, ctx)?)?)),
        // `and` and `or` stop as soon as the left side decides.
        Node::Bin(BinOp::And, a, b) => {
            if !as_bool(eval_node(a, ctx)?)? {
                return Ok(Value::Bool(false));
            }
            Ok(Value::Bool(as_bool(eval_node(b, ctx)?)?))
        }
        Node::Bin(BinOp::Or, a, b) => {
            if as_bool(eval_node(a, ctx)?)? {
                return Ok(Value::Bool(true));
            }
            Ok(Value::Bool(as_bool(eval_node(b, ctx)?)?))
        }
        Node::Bin(BinOp::In, needle, list) => {
            let needle = eval_node(needle, ctx)?;
            Ok(Value::Bool(member(&needle, list, ctx)?))
        }
        Node::Bin(op, a, b) => {
            let x = eval_node(a, ctx)?;
            let y = eval_node(b, ctx)?;
            binary(*op, &x, &y)
        }
        Node::Call(func, args) => call(*func, args, ctx),
    }
}

/// `needle in list`, without allocating. A literal list evaluates its items in order and stops at
/// the first match, so an item after the match is never evaluated. A context list is searched
/// where it sits in the context.
fn member<'a>(
    needle: &Value<'a>,
    list: &'a Node,
    ctx: &'a [Value<'a>],
) -> Result<bool, EvalErrorKind> {
    match list {
        Node::List(items) => {
            for item in items {
                let value = eval_node(item, ctx)?;
                if equal(needle, &value)? {
                    return Ok(true);
                }
            }
            Ok(false)
        }
        Node::Field(index, _) => match ctx.get(*index) {
            Some(Value::List(items)) => {
                for value in items.iter() {
                    if equal(needle, value)? {
                        return Ok(true);
                    }
                }
                Ok(false)
            }
            Some(_) => Err(EvalErrorKind::TypeMismatch),
            None => Err(EvalErrorKind::MissingField(*index)),
        },
        _ => Err(EvalErrorKind::TypeMismatch),
    }
}

fn binary<'a>(op: BinOp, x: &Value<'a>, y: &Value<'a>) -> Result<Value<'a>, EvalErrorKind> {
    Ok(match (op, x, y) {
        (BinOp::Add | BinOp::Sub | BinOp::Mul, Value::Int(a), Value::Int(b)) => {
            let r = match op {
                BinOp::Add => a.checked_add(*b),
                BinOp::Sub => a.checked_sub(*b),
                _ => a.checked_mul(*b),
            };
            Value::Int(ovf(r)?)
        }
        (BinOp::Add | BinOp::Sub | BinOp::Mul | BinOp::Div, _, _) => {
            let (a, b) = (num(x)?, num(y)?);
            Value::Rat(match op {
                BinOp::Add => a.add(b)?,
                BinOp::Sub => a.sub(b)?,
                BinOp::Mul => a.mul(b)?,
                _ => a.div(b)?,
            })
        }
        (BinOp::Eq, _, _) => Value::Bool(equal(x, y)?),
        (BinOp::Ne, _, _) => Value::Bool(!equal(x, y)?),
        (BinOp::Lt | BinOp::Le | BinOp::Gt | BinOp::Ge, _, _) => {
            let o = cmp_num(x, y)?;
            Value::Bool(match op {
                BinOp::Lt => o.is_lt(),
                BinOp::Le => o.is_le(),
                BinOp::Gt => o.is_gt(),
                _ => o.is_ge(),
            })
        }
        (BinOp::And, Value::Bool(a), Value::Bool(b)) => Value::Bool(*a && *b),
        (BinOp::Or, Value::Bool(a), Value::Bool(b)) => Value::Bool(*a || *b),
        // `and` and `or` are short-circuited in `eval_node`, so they only reach here with both
        // operands already evaluated.
        _ => return Err(EvalErrorKind::TypeMismatch),
    })
}

fn call<'a>(
    func: Func,
    args: &'a [Node],
    ctx: &'a [Value<'a>],
) -> Result<Value<'a>, EvalErrorKind> {
    // The parser checks arity, so the fallback arm is unreachable for checked trees.
    match (func, args) {
        (Func::Min | Func::Max, [a, b]) => {
            let x = eval_node(a, ctx)?;
            let y = eval_node(b, ctx)?;
            let any_rat = is_rat(&x) || is_rat(&y);
            let take_y = match func {
                Func::Min => cmp_num(&y, &x)? == Ordering::Less,
                _ => cmp_num(&y, &x)? == Ordering::Greater,
            };
            promote(if take_y { y } else { x }, any_rat)
        }
        (Func::Abs, [a]) => match eval_node(a, ctx)? {
            Value::Int(n) => Ok(Value::Int(ovf(n.checked_abs())?)),
            Value::Rat(r) => Ok(Value::Rat(ovf(Rat::new(ovf(r.num.checked_abs())?, r.den))?)),
            _ => Err(EvalErrorKind::TypeMismatch),
        },
        (Func::Clamp, [x, lo, hi]) => {
            let x = eval_node(x, ctx)?;
            let lo = eval_node(lo, ctx)?;
            let hi = eval_node(hi, ctx)?;
            if cmp_num(&lo, &hi)? == Ordering::Greater {
                return Err(EvalErrorKind::EmptyClamp);
            }
            let any_rat = is_rat(&x) || is_rat(&lo) || is_rat(&hi);
            let picked = if cmp_num(&x, &lo)? == Ordering::Less {
                lo
            } else if cmp_num(&x, &hi)? == Ordering::Greater {
                hi
            } else {
                x
            };
            promote(picked, any_rat)
        }
        (Func::Ceil | Func::Floor, [a]) => match eval_node(a, ctx)? {
            Value::Int(n) => Ok(Value::Int(n)),
            Value::Rat(r) => {
                let n = if func == Func::Ceil {
                    r.ceil()?
                } else {
                    r.floor()?
                };
                Ok(Value::Int(n))
            }
            _ => Err(EvalErrorKind::TypeMismatch),
        },
        _ => Err(EvalErrorKind::TypeMismatch),
    }
}
