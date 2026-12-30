//! Tokens. Whitespace separates tokens; `3/2` with no spaces is one rational literal.

use alloc::string::{String, ToString};
use alloc::vec::Vec;

use mysteries_std::fixed::Ratio;

use super::{ErrorKind, ExprError, Span};

#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) enum Tok {
    Int(i64),
    Rat(Ratio),
    Text(String),
    Ident(String),
    And,
    Or,
    Not,
    In,
    True,
    False,
    LParen,
    RParen,
    LBrack,
    RBrack,
    Comma,
    Plus,
    Minus,
    Star,
    Slash,
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    Eof,
}

pub(super) type Spanned = (Tok, Span);

fn err(start: usize, end: usize, kind: ErrorKind) -> ExprError {
    ExprError {
        span: Span {
            start: start as u32,
            end: end as u32,
        },
        kind,
    }
}

pub(super) fn lex(src: &str) -> Result<Vec<Spanned>, ExprError> {
    let bytes = src.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        let b = bytes[i];
        if b.is_ascii_whitespace() {
            i += 1;
            continue;
        }
        let start = i;
        if b.is_ascii_digit() {
            i = digits(bytes, i);
            if bytes.get(i) == Some(&b'.') && bytes.get(i + 1).is_some_and(u8::is_ascii_digit) {
                let end = digits(bytes, i + 1);
                return Err(err(start, end, ErrorKind::DecimalNotAllowed));
            }
            if bytes.get(i) == Some(&b'/') && bytes.get(i + 1).is_some_and(u8::is_ascii_digit) {
                let end = digits(bytes, i + 1);
                let ratio = Ratio::parse(&src[start..end]).map_err(|e| {
                    let kind = match e {
                        mysteries_std::fixed::RatioError::ZeroDenominator => {
                            ErrorKind::ZeroDenominator
                        }
                        mysteries_std::fixed::RatioError::Malformed => ErrorKind::IntegerOverflow,
                    };
                    err(start, end, kind)
                })?;
                out.push((
                    Tok::Rat(ratio),
                    Span {
                        start: start as u32,
                        end: end as u32,
                    },
                ));
                i = end;
                continue;
            }
            let n = src[start..i]
                .parse::<i64>()
                .map_err(|_| err(start, i, ErrorKind::IntegerOverflow))?;
            out.push((
                Tok::Int(n),
                Span {
                    start: start as u32,
                    end: i as u32,
                },
            ));
            continue;
        }
        if b.is_ascii_alphabetic() || b == b'_' {
            i = ident_end(bytes, i);
            let text = &src[start..i];
            let tok = match text {
                "and" => Tok::And,
                "or" => Tok::Or,
                "not" => Tok::Not,
                "in" => Tok::In,
                "true" => Tok::True,
                "false" => Tok::False,
                _ => Tok::Ident(text.to_string()),
            };
            out.push((
                tok,
                Span {
                    start: start as u32,
                    end: i as u32,
                },
            ));
            continue;
        }
        if b == b'\'' {
            let close = src[i + 1..].find('\'').map(|p| i + 1 + p);
            match close {
                Some(end) => {
                    let text = src[i + 1..end].to_string();
                    out.push((
                        Tok::Text(text),
                        Span {
                            start: start as u32,
                            end: (end + 1) as u32,
                        },
                    ));
                    i = end + 1;
                    continue;
                }
                None => return Err(err(start, src.len(), ErrorKind::UnterminatedText)),
            }
        }
        let two = bytes.get(i + 1).copied();
        let (tok, len) = match (b, two) {
            (b'(', _) => (Tok::LParen, 1),
            (b')', _) => (Tok::RParen, 1),
            (b'[', _) => (Tok::LBrack, 1),
            (b']', _) => (Tok::RBrack, 1),
            (b',', _) => (Tok::Comma, 1),
            (b'+', _) => (Tok::Plus, 1),
            (b'-', _) => (Tok::Minus, 1),
            (b'*', _) => (Tok::Star, 1),
            (b'/', _) => (Tok::Slash, 1),
            (b'=', Some(b'=')) => (Tok::Eq, 2),
            (b'!', Some(b'=')) => (Tok::Ne, 2),
            (b'<', Some(b'=')) => (Tok::Le, 2),
            (b'<', _) => (Tok::Lt, 1),
            (b'>', Some(b'=')) => (Tok::Ge, 2),
            (b'>', _) => (Tok::Gt, 1),
            _ => {
                let c = src[i..].chars().next().unwrap_or('?');
                return Err(err(i, i + c.len_utf8(), ErrorKind::UnexpectedChar(c)));
            }
        };
        out.push((
            tok,
            Span {
                start: start as u32,
                end: (i + len) as u32,
            },
        ));
        i += len;
    }
    out.push((
        Tok::Eof,
        Span {
            start: src.len() as u32,
            end: src.len() as u32,
        },
    ));
    Ok(out)
}

fn digits(bytes: &[u8], mut i: usize) -> usize {
    while i < bytes.len() && bytes[i].is_ascii_digit() {
        i += 1;
    }
    i
}

/// Identifiers are dotted paths such as `spell.realm`; segments cannot be empty.
fn ident_end(bytes: &[u8], mut i: usize) -> usize {
    loop {
        while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
            i += 1;
        }
        let dotted = bytes.get(i) == Some(&b'.')
            && bytes
                .get(i + 1)
                .is_some_and(|c| c.is_ascii_alphabetic() || *c == b'_');
        if !dotted {
            return i;
        }
        i += 1;
    }
}
