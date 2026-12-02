//! Integer fixed-point maths (architecture §4, "Classic integer behaviour").
//!
//! Every fraction in rule maths goes through [`mul_div`] with an explicit [`Rounding`]. There is
//! deliberately no `Default` rounding: each call site must name its own.

use core::fmt;
use core::ops::{Add, Sub};

use serde::{Deserialize, Serialize};

/// How an inexact quotient is turned into an integer. Every call site names one.
///
/// Ties in `HalfUp` round away from zero, so `-x` rounds to `-round(x)` (provisional, ADR-0010).
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Rounding {
    /// Toward negative infinity.
    Floor,
    /// Toward zero (what integer `/` does).
    Trunc,
    /// To nearest; halves go away from zero.
    HalfUp,
    /// Toward positive infinity.
    Ceil,
}

/// `a * b / c` computed exactly in 128 bits, then rounded with `rounding`.
///
/// Panics if `c == 0` or if the result does not fit in `i64` (overflow is a bug, never a rule
/// outcome).
pub fn mul_div(a: i64, b: i64, c: i64, rounding: Rounding) -> i64 {
    assert!(c != 0, "mul_div: division by zero");
    let mut n = i128::from(a) * i128::from(b);
    let mut d = i128::from(c);
    if d < 0 {
        n = -n;
        d = -d;
    }
    let q = n / d;
    let r = n % d;
    let q = if r == 0 {
        q
    } else {
        match rounding {
            Rounding::Trunc => q,
            // d > 0 and r != 0: a negative n truncated up, so the floor is one lower.
            Rounding::Floor => {
                if n < 0 {
                    q - 1
                } else {
                    q
                }
            }
            Rounding::Ceil => {
                if n > 0 {
                    q + 1
                } else {
                    q
                }
            }
            Rounding::HalfUp => {
                if 2 * r.abs() >= d {
                    q + if n < 0 { -1 } else { 1 }
                } else {
                    q
                }
            }
        }
    };
    i64::try_from(q).expect("mul_div: result overflows i64")
}

/// Fixed-point number in milli-units: `Fx(1500)` is 1.5. Add and subtract are exact; multiplying
/// or dividing needs a named rounding.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Fx(pub i64);

impl Fx {
    /// Milli-units per whole unit.
    pub const SCALE: i64 = 1000;
    pub const ZERO: Fx = Fx(0);
    pub const ONE: Fx = Fx(Self::SCALE);

    /// The whole number `n`, panics if `n * 1000` overflows.
    pub fn from_int(n: i64) -> Fx {
        Fx(n.checked_mul(Self::SCALE).expect("Fx::from_int overflow"))
    }

    /// `self * rhs`, rounded with `rounding` (the product is in milli-units).
    pub fn mul_round(self, rhs: Fx, rounding: Rounding) -> Fx {
        Fx(mul_div(self.0, rhs.0, Self::SCALE, rounding))
    }

    /// `self / rhs`, rounded with `rounding`. Panics if `rhs` is zero.
    pub fn div_round(self, rhs: Fx, rounding: Rounding) -> Fx {
        Fx(mul_div(self.0, Self::SCALE, rhs.0, rounding))
    }

    /// The whole units, rounded with `rounding`.
    pub fn to_int(self, rounding: Rounding) -> i64 {
        mul_div(self.0, 1, Self::SCALE, rounding)
    }
}

impl Add for Fx {
    type Output = Fx;
    fn add(self, rhs: Fx) -> Fx {
        Fx(self.0 + rhs.0)
    }
}

impl Sub for Fx {
    type Output = Fx;
    fn sub(self, rhs: Fx) -> Fx {
        Fx(self.0 - rhs.0)
    }
}

/// A rational written as `"N"` or `"N/D"` in content, stored reduced with a positive denominator.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Ratio {
    num: i64,
    den: i64,
}

/// Why a rational string was refused.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RatioError {
    /// Not an integer, or a decimal, a sign on the denominator, or extra characters.
    Malformed,
    /// Denominator zero.
    ZeroDenominator,
}

impl fmt::Display for RatioError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RatioError::Malformed => f.write_str("malformed rational"),
            RatioError::ZeroDenominator => f.write_str("rational with zero denominator"),
        }
    }
}

impl Ratio {
    /// Parse `"3/2"`, `"-3/2"` or `"4"`. Decimals such as `"1.5"` are refused, as content must
    /// never carry floats.
    pub fn parse(text: &str) -> Result<Ratio, RatioError> {
        let (num_text, den_text) = match text.split_once('/') {
            Some((n, d)) => (n, Some(d)),
            None => (text, None),
        };
        let num = parse_int(num_text).ok_or(RatioError::Malformed)?;
        let den = match den_text {
            None => 1,
            Some(d) => {
                if d.starts_with('-') {
                    return Err(RatioError::Malformed);
                }
                parse_int(d).ok_or(RatioError::Malformed)?
            }
        };
        if den == 0 {
            return Err(RatioError::ZeroDenominator);
        }
        Ok(Ratio::reduced(num, den))
    }

    pub fn numerator(self) -> i64 {
        self.num
    }

    pub fn denominator(self) -> i64 {
        self.den
    }

    /// `x * num / den`, rounded with `rounding`.
    pub fn apply(self, x: i64, rounding: Rounding) -> i64 {
        mul_div(x, self.num, self.den, rounding)
    }

    fn reduced(num: i64, den: i64) -> Ratio {
        let (mut n, mut d) = (num.unsigned_abs(), den.unsigned_abs());
        let (mut a, mut b) = (n, d);
        while b != 0 {
            (a, b) = (b, a % b);
        }
        if a > 1 {
            n /= a;
            d /= a;
        }
        let sign = if (num < 0) != (den < 0) && num != 0 {
            -1
        } else {
            1
        };
        Ratio {
            num: sign * i64::try_from(n).expect("reduced numerator fits i64"),
            den: i64::try_from(d).expect("reduced denominator fits i64"),
        }
    }
}

/// Optional leading `-`, then one or more ASCII digits. Nothing else.
fn parse_int(text: &str) -> Option<i64> {
    let digits = text.strip_prefix('-').unwrap_or(text);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    text.parse().ok()
}

/// Keep the low 16 bits, two's complement. Use only behind a named quirk flag (architecture §4).
pub const fn wrap_i16(x: i64) -> i16 {
    x as i16
}

/// Keep the low 8 bits. Use only behind a named quirk flag (architecture §4).
pub const fn wrap_u8(x: i64) -> u8 {
    x as u8
}

/// Division truncated toward zero, named so quirk code says so. Panics on division by zero.
pub fn trunc_div(a: i64, b: i64) -> i64 {
    mul_div(a, 1, b, Rounding::Trunc)
}

#[cfg(test)]
mod tests {
    use super::*;
    use Rounding::*;

    #[test]
    fn mul_div_rounding_table() {
        // (a, b, c, rounding, expected). 7/2 = 3.5, -7/2 = -3.5, 5/3 = 1.67, -5/3 = -1.67.
        let cases: &[(i64, i64, i64, Rounding, i64)] = &[
            (7, 1, 2, Floor, 3),
            (7, 1, 2, Trunc, 3),
            (7, 1, 2, HalfUp, 4),
            (7, 1, 2, Ceil, 4),
            (-7, 1, 2, Floor, -4),
            (-7, 1, 2, Trunc, -3),
            (-7, 1, 2, HalfUp, -4),
            (-7, 1, 2, Ceil, -3),
            (5, 1, 3, Floor, 1),
            (5, 1, 3, Trunc, 1),
            (5, 1, 3, HalfUp, 2),
            (5, 1, 3, Ceil, 2),
            (-5, 1, 3, Floor, -2),
            (-5, 1, 3, Trunc, -1),
            (-5, 1, 3, HalfUp, -2),
            (-5, 1, 3, Ceil, -1),
            // Exact results are never moved by any rounding.
            (6, 1, 3, Floor, 2),
            (-6, 1, 3, Ceil, -2),
            (0, 9, 4, HalfUp, 0),
            // Denominator sign is folded into the numerator.
            (7, 1, -2, Floor, -4),
            (7, 1, -2, Ceil, -3),
            (-7, 1, -2, HalfUp, 4),
            // Ties at 1 and 2 step away from zero for HalfUp, in both directions.
            (1, 1, 2, HalfUp, 1),
            (-1, 1, 2, HalfUp, -1),
            (3, 2, 4, HalfUp, 2),
            // 2/3 and 1/3 below a half round down to nearest.
            (1, 2, 3, HalfUp, 1),
            (1, 1, 3, HalfUp, 0),
            (-1, 1, 3, HalfUp, 0),
        ];
        for &(a, b, c, r, want) in cases {
            assert_eq!(mul_div(a, b, c, r), want, "mul_div({a}, {b}, {c}, {r:?})");
        }
    }

    #[test]
    fn mul_div_uses_wide_intermediate() {
        // The product is far above i64::MAX but the quotient fits.
        assert_eq!(mul_div(i64::MAX, 4, 8, Trunc), i64::MAX / 2);
        assert_eq!(mul_div(i64::MIN, 2, 4, Trunc), i64::MIN / 2);
    }

    #[test]
    #[should_panic(expected = "division by zero")]
    fn mul_div_by_zero_panics() {
        mul_div(1, 1, 0, Floor);
    }

    #[test]
    #[should_panic(expected = "overflows i64")]
    fn mul_div_result_overflow_panics() {
        mul_div(i64::MAX, 2, 1, Trunc);
    }

    #[test]
    #[should_panic]
    fn add_overflow_panics() {
        let _ = Fx(i64::MAX) + Fx(1);
    }

    #[test]
    fn fx_arithmetic_and_named_rounding() {
        assert_eq!(Fx::from_int(3), Fx(3000));
        assert_eq!(Fx(1500) + Fx(250), Fx(1750));
        assert_eq!(Fx(1500) - Fx(2000), Fx(-500));
        // 1.5 * 1.5 = 2.25 exactly.
        assert_eq!(Fx(1500).mul_round(Fx(1500), Floor), Fx(2250));
        // 1.001 * 1.001 = 1.002001: floor/trunc give 1.002, ceil gives 1.003.
        assert_eq!(Fx(1001).mul_round(Fx(1001), Floor), Fx(1002));
        assert_eq!(Fx(1001).mul_round(Fx(1001), Ceil), Fx(1003));
        // 1 / 3 = 0.333.., and -1 / 3 = -0.333.. rounded to the milli-unit.
        assert_eq!(Fx::ONE.div_round(Fx::from_int(3), HalfUp), Fx(333));
        assert_eq!(Fx(-1000).div_round(Fx::from_int(3), Floor), Fx(-334));
        assert_eq!(Fx(-1000).div_round(Fx::from_int(3), Trunc), Fx(-333));
        assert_eq!(Fx(2500).to_int(HalfUp), 3);
        assert_eq!(Fx(-2500).to_int(HalfUp), -3);
        assert_eq!(Fx(-2500).to_int(Floor), -3);
        assert_eq!(Fx(2500).to_int(Floor), 2);
    }

    #[test]
    #[should_panic(expected = "division by zero")]
    fn fx_div_by_zero_panics() {
        let _ = Fx::ONE.div_round(Fx::ZERO, Floor);
    }

    #[test]
    fn ratio_parses_and_reduces() {
        let cases: &[(&str, i64, i64)] = &[
            ("3/2", 3, 2),
            ("-3/2", -3, 2),
            ("4", 4, 1),
            ("-4", -4, 1),
            ("6/4", 3, 2),
            ("0/5", 0, 1),
        ];
        for &(text, num, den) in cases {
            let r = Ratio::parse(text).unwrap();
            assert_eq!((r.numerator(), r.denominator()), (num, den), "{text}");
        }
        // A sign on the denominator is refused, so there is one spelling per value.
        assert_eq!(Ratio::parse("3/-2"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse("3/-6"), Err(RatioError::Malformed));
    }

    #[test]
    fn ratio_refuses_bad_input() {
        assert_eq!(Ratio::parse("1.5"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse(""), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse("+3"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse(" 3/2"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse("3/2/1"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse("3/"), Err(RatioError::Malformed));
        assert_eq!(Ratio::parse("3/0"), Err(RatioError::ZeroDenominator));
    }

    #[test]
    fn ratio_applies_with_named_rounding() {
        let r = Ratio::parse("3/2").unwrap();
        assert_eq!(r.apply(5, Floor), 7);
        assert_eq!(r.apply(5, Trunc), 7);
        assert_eq!(r.apply(-5, Trunc), -7);
        assert_eq!(r.apply(-5, Floor), -8);
        assert_eq!(r.apply(-5, HalfUp), -8);
        assert_eq!(r.apply(5, Ceil), 8);
        let third = Ratio::parse("1/3").unwrap();
        assert_eq!(third.apply(10, HalfUp), 3);
        assert_eq!(third.apply(11, Ceil), 4);
    }

    #[test]
    fn wrap_helpers_keep_low_bits() {
        assert_eq!(wrap_i16(32_768), -32_768);
        assert_eq!(wrap_i16(-32_769), 32_767);
        assert_eq!(wrap_i16(7), 7);
        assert_eq!(wrap_u8(256), 0);
        assert_eq!(wrap_u8(-1), 255);
    }

    #[test]
    fn trunc_div_rounds_toward_zero() {
        assert_eq!(trunc_div(7, 2), 3);
        assert_eq!(trunc_div(-7, 2), -3);
        assert_eq!(trunc_div(7, -2), -3);
    }
}
