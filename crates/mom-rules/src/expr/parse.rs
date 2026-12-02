//! Pratt parser that resolves names and checks types in the same pass.
//!
//! Precedence, lowest first: `or`; `and`; `not` (prefix); comparisons and `in`; `+ -`;
//! `* /`; unary `-`. Comparisons do not chain by design: `a < b < c` is a type error.

use alloc::boxed::Box;
use alloc::string::ToString;
use alloc::vec::Vec;

use super::lex::{lex, Spanned, Tok};
use super::{BinOp, Elem, ErrorKind, Expr, ExprError, Field, Func, Node, Span, Ty};

const MAX_DEPTH: u32 = 64;

pub(super) fn compile(src: &str, schema: &[Field<'_>]) -> Result<Expr, ExprError> {
    let toks = lex(src)?;
    let mut parser = Parser {
        toks,
        pos: 0,
        last_end: 0,
        schema,
        depth: 0,
    };
    let (node, ty) = parser.expr(0)?;
    if parser.peek() != &Tok::Eof {
        return Err(parser.error(ErrorKind::Unexpected));
    }
    Ok(Expr { node, ty })
}

struct Parser<'s, 'a> {
    toks: Vec<Spanned>,
    pos: usize,
    /// End offset of the last consumed token, for spans that cover several tokens.
    last_end: u32,
    schema: &'s [Field<'a>],
    depth: u32,
}

fn is_numeric(ty: Ty) -> bool {
    matches!(ty, Ty::Int | Ty::Rat)
}

fn elem_of(ty: Ty) -> Option<Elem> {
    match ty {
        Ty::Int => Some(Elem::Int),
        Ty::Rat => Some(Elem::Rat),
        Ty::Text => Some(Elem::Text),
        Ty::Bool | Ty::List(_) => None,
    }
}

fn infix_of(tok: &Tok) -> Option<(BinOp, u8, u8)> {
    Some(match tok {
        Tok::Or => (BinOp::Or, 1, 2),
        Tok::And => (BinOp::And, 3, 4),
        Tok::Eq => (BinOp::Eq, 5, 6),
        Tok::Ne => (BinOp::Ne, 5, 6),
        Tok::Lt => (BinOp::Lt, 5, 6),
        Tok::Le => (BinOp::Le, 5, 6),
        Tok::Gt => (BinOp::Gt, 5, 6),
        Tok::Ge => (BinOp::Ge, 5, 6),
        Tok::In => (BinOp::In, 5, 6),
        Tok::Plus => (BinOp::Add, 7, 8),
        Tok::Minus => (BinOp::Sub, 7, 8),
        Tok::Star => (BinOp::Mul, 9, 10),
        Tok::Slash => (BinOp::Div, 9, 10),
        _ => return None,
    })
}

impl Parser<'_, '_> {
    fn peek(&self) -> &Tok {
        &self.toks[self.pos].0
    }

    fn span(&self) -> Span {
        self.toks[self.pos].1
    }

    fn bump(&mut self) -> Spanned {
        let token = self.toks[self.pos].clone();
        self.last_end = token.1.end;
        if self.pos + 1 < self.toks.len() {
            self.pos += 1;
        }
        token
    }

    /// An error at the current token.
    fn error(&self, kind: ErrorKind) -> ExprError {
        ExprError {
            span: self.span(),
            kind,
        }
    }

    fn error_at(span: Span, kind: ErrorKind) -> ExprError {
        ExprError { span, kind }
    }

    fn expect(&mut self, want: &Tok) -> Result<(), ExprError> {
        if self.peek() == want {
            self.bump();
            Ok(())
        } else {
            Err(self.error(ErrorKind::Unexpected))
        }
    }

    fn expr(&mut self, min_bp: u8) -> Result<(Node, Ty), ExprError> {
        self.depth += 1;
        if self.depth > MAX_DEPTH {
            return Err(self.error(ErrorKind::TooDeep));
        }
        let result = self.expr_inner(min_bp);
        self.depth -= 1;
        result
    }

    fn expr_inner(&mut self, min_bp: u8) -> Result<(Node, Ty), ExprError> {
        let (mut lhs, mut lty) = self.prefix()?;
        while let Some((op, lbp, rbp)) = infix_of(self.peek()) {
            if lbp < min_bp {
                break;
            }
            let op_span = self.span();
            self.bump();
            let rhs_start = self.pos;
            let (rhs, rty) = self.expr(rbp)?;
            if op == BinOp::Div && starts_with_rational(&self.toks, rhs_start) {
                return Err(Self::error_at(
                    self.toks[rhs_start].1,
                    ErrorKind::DivisionByRationalLiteral,
                ));
            }
            let (node, ty) = combine(op, op_span, lhs, lty, rhs, rty)?;
            lhs = node;
            lty = ty;
        }
        Ok((lhs, lty))
    }

    fn prefix(&mut self) -> Result<(Node, Ty), ExprError> {
        let (tok, span) = self.bump();
        match tok {
            Tok::Int(n) => Ok((Node::Int(n), Ty::Int)),
            Tok::Rat(r) => Ok((Node::Rat(r), Ty::Rat)),
            Tok::Text(t) => Ok((Node::Text(t), Ty::Text)),
            Tok::True => Ok((Node::Bool(true), Ty::Bool)),
            Tok::False => Ok((Node::Bool(false), Ty::Bool)),
            Tok::LParen => {
                let inner = self.expr(0)?;
                self.expect(&Tok::RParen)?;
                Ok(inner)
            }
            Tok::LBrack => self.list(span),
            Tok::Minus => {
                let (node, ty) = self.expr(10)?;
                if !is_numeric(ty) {
                    return Err(Self::error_at(span, ErrorKind::TypeMismatch));
                }
                Ok((Node::Neg(Box::new(node)), ty))
            }
            Tok::Not => {
                let (node, ty) = self.expr(4)?;
                if ty != Ty::Bool {
                    return Err(Self::error_at(span, ErrorKind::TypeMismatch));
                }
                Ok((Node::Not(Box::new(node)), Ty::Bool))
            }
            Tok::Ident(name) => {
                if self.peek() == &Tok::LParen {
                    self.call(&name, span)
                } else {
                    self.field(&name, span)
                }
            }
            _ => Err(Self::error_at(span, ErrorKind::Unexpected)),
        }
    }

    fn field(&mut self, name: &str, span: Span) -> Result<(Node, Ty), ExprError> {
        match self.schema.iter().position(|f| f.path == name) {
            Some(index) => Ok((Node::Field(index, name.to_string()), self.schema[index].ty)),
            None => Err(Self::error_at(span, ErrorKind::UnknownField)),
        }
    }

    fn list(&mut self, open: Span) -> Result<(Node, Ty), ExprError> {
        if self.peek() == &Tok::RBrack {
            self.bump();
            let span = Span {
                start: open.start,
                end: self.last_end,
            };
            return Err(Self::error_at(span, ErrorKind::EmptyList));
        }
        let mut items = Vec::new();
        let mut elem: Option<Elem> = None;
        loop {
            let item_start = self.span();
            let (node, ty) = self.expr(0)?;
            let item_span = Span {
                start: item_start.start,
                end: item_start.end.max(self.last_end),
            };
            let this = elem_of(ty).ok_or(Self::error_at(item_span, ErrorKind::TypeMismatch))?;
            match elem {
                None => elem = Some(this),
                Some(e) if e == this => {}
                Some(_) => return Err(Self::error_at(item_span, ErrorKind::TypeMismatch)),
            }
            items.push(node);
            match self.peek() {
                Tok::Comma => {
                    self.bump();
                }
                Tok::RBrack => {
                    self.bump();
                    break;
                }
                _ => return Err(self.error(ErrorKind::Unexpected)),
            }
        }
        let elem = elem.unwrap_or(Elem::Text);
        Ok((Node::List(items), Ty::List(elem)))
    }

    fn call(&mut self, name: &str, name_span: Span) -> Result<(Node, Ty), ExprError> {
        let (func, arity) = match name {
            "min" => (Func::Min, 2),
            "max" => (Func::Max, 2),
            "abs" => (Func::Abs, 1),
            "clamp" => (Func::Clamp, 3),
            "ceil" => (Func::Ceil, 1),
            "floor" => (Func::Floor, 1),
            _ => return Err(Self::error_at(name_span, ErrorKind::UnknownFunction)),
        };
        self.expect(&Tok::LParen)?;
        let mut args = Vec::new();
        let mut arg_types = Vec::new();
        if self.peek() != &Tok::RParen {
            loop {
                let (node, ty) = self.expr(0)?;
                args.push(node);
                arg_types.push(ty);
                if self.peek() == &Tok::Comma {
                    self.bump();
                } else {
                    break;
                }
            }
        }
        let call_span = Span {
            start: name_span.start,
            end: self.span().end,
        };
        self.expect(&Tok::RParen)?;
        if args.len() != arity {
            return Err(Self::error_at(
                call_span,
                ErrorKind::Arity {
                    expected: arity,
                    got: args.len(),
                },
            ));
        }
        if !arg_types.iter().all(|t| is_numeric(*t)) {
            return Err(Self::error_at(call_span, ErrorKind::TypeMismatch));
        }
        let ty = match func {
            Func::Ceil | Func::Floor => Ty::Int,
            _ if arg_types.iter().all(|t| *t == Ty::Int) => Ty::Int,
            _ => Ty::Rat,
        };
        Ok((Node::Call(func, args), ty))
    }
}

/// True when the operand starting at `start` is a rational literal, or a negated one.
fn starts_with_rational(toks: &[Spanned], start: usize) -> bool {
    match &toks[start].0 {
        Tok::Rat(_) => true,
        Tok::Minus => matches!(toks.get(start + 1), Some((Tok::Rat(_), _))),
        _ => false,
    }
}

fn combine(
    op: BinOp,
    op_span: Span,
    lhs: Node,
    lty: Ty,
    rhs: Node,
    rty: Ty,
) -> Result<(Node, Ty), ExprError> {
    let ty = match op {
        BinOp::Add | BinOp::Sub | BinOp::Mul => {
            if !(is_numeric(lty) && is_numeric(rty)) {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            if lty == Ty::Int && rty == Ty::Int {
                Ty::Int
            } else {
                Ty::Rat
            }
        }
        BinOp::Div => {
            if !(is_numeric(lty) && is_numeric(rty)) {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            Ty::Rat
        }
        BinOp::Eq | BinOp::Ne => {
            let same = (is_numeric(lty) && is_numeric(rty))
                || (lty == Ty::Text && rty == Ty::Text)
                || (lty == Ty::Bool && rty == Ty::Bool);
            if !same {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            Ty::Bool
        }
        BinOp::Lt | BinOp::Le | BinOp::Gt | BinOp::Ge => {
            if !(is_numeric(lty) && is_numeric(rty)) {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            Ty::Bool
        }
        BinOp::In => {
            let fits = match (rty, lty) {
                (Ty::List(Elem::Int | Elem::Rat), t) => is_numeric(t),
                (Ty::List(Elem::Text), Ty::Text) => true,
                _ => false,
            };
            if !fits {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            Ty::Bool
        }
        BinOp::And | BinOp::Or => {
            if !(lty == Ty::Bool && rty == Ty::Bool) {
                return Err(Parser::error_at(op_span, ErrorKind::TypeMismatch));
            }
            Ty::Bool
        }
    };
    Ok((Node::Bin(op, Box::new(lhs), Box::new(rhs)), ty))
}
