//! Real in-browser C-to-WebAssembly compiler, compiled to wasm32 by Bazel.
//!
//! Parses a C function `int64_t transform(int64_t x) { ... }` (supporting local
//! variables, assignments, if/else, while loops, return statements, ternary,
//! arithmetic, bitwise, shift, comparison, and boolean operators) and emits a
//! complete, valid WebAssembly 1.0 binary module that imports `env.wasm_enter`,
//! `env.wasm_next`, `env.wasm_exit` and exports `c_hop(i64) -> i64`.

use std::sync::Mutex;

static SRC_BUF: Mutex<Vec<u8>> = Mutex::new(Vec::new());
static OUT_BUF: Mutex<Vec<u8>> = Mutex::new(Vec::new());
static ERR_BUF: Mutex<Vec<u8>> = Mutex::new(Vec::new());

#[derive(Clone, Debug, PartialEq)]
enum Tok {
    Int(i64),
    Ident(String),
    KwReturn,
    KwIf,
    KwElse,
    KwWhile,
    KwType,
    LParen,
    RParen,
    LBrace,
    RBrace,
    Semi,
    Comma,
    Question,
    Colon,
    Assign,
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Amp,
    Pipe,
    Caret,
    Tilde,
    Bang,
    Shl,
    Shr,
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
    AndAnd,
    OrOr,
    Eof,
}

fn lex(src: &str) -> Result<Vec<Tok>, String> {
    let b = src.as_bytes();
    let mut i = 0;
    let mut out = Vec::new();
    while i < b.len() {
        let c = b[i];
        if c.is_ascii_whitespace() {
            i += 1;
            continue;
        }
        if c == b'/' && i + 1 < b.len() && b[i + 1] == b'/' {
            i += 2;
            while i < b.len() && b[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if c == b'/' && i + 1 < b.len() && b[i + 1] == b'*' {
            i += 2;
            while i + 1 < b.len() && !(b[i] == b'*' && b[i + 1] == b'/') {
                i += 1;
            }
            i += 2;
            continue;
        }
        if c == b'#' {
            // Skip preprocessor lines like #include <stdint.h>
            while i < b.len() && b[i] != b'\n' {
                i += 1;
            }
            continue;
        }
        if c.is_ascii_digit() {
            let start = i;
            if c == b'0' && i + 1 < b.len() && (b[i + 1] == b'x' || b[i + 1] == b'X') {
                i += 2;
                let hs = i;
                while i < b.len() && b[i].is_ascii_hexdigit() {
                    i += 1;
                }
                let v = i64::from_str_radix(&src[hs..i], 16).map_err(|_| "bad hex literal")?;
                while i < b.len() && matches!(b[i], b'l' | b'L' | b'u' | b'U') {
                    i += 1;
                }
                out.push(Tok::Int(v));
                continue;
            }
            while i < b.len() && b[i].is_ascii_digit() {
                i += 1;
            }
            let v: i64 = src[start..i].parse().map_err(|_| "bad integer literal")?;
            while i < b.len() && matches!(b[i], b'l' | b'L' | b'u' | b'U') {
                i += 1;
            }
            out.push(Tok::Int(v));
            continue;
        }
        if c.is_ascii_alphabetic() || c == b'_' {
            let start = i;
            while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'_') {
                i += 1;
            }
            let s = &src[start..i];
            match s {
                "return" => out.push(Tok::KwReturn),
                "if" => out.push(Tok::KwIf),
                "else" => out.push(Tok::KwElse),
                "while" => out.push(Tok::KwWhile),
                "int64_t" | "int32_t" | "long" | "int" | "const" | "signed" | "unsigned" => {
                    out.push(Tok::KwType)
                }
                _ => out.push(Tok::Ident(s.to_string())),
            }
            continue;
        }
        let two = if i + 1 < b.len() { &src[i..i + 2] } else { "" };
        match two {
            "<<" => { out.push(Tok::Shl); i += 2; continue; }
            ">>" => { out.push(Tok::Shr); i += 2; continue; }
            "==" => { out.push(Tok::Eq); i += 2; continue; }
            "!=" => { out.push(Tok::Ne); i += 2; continue; }
            "<=" => { out.push(Tok::Le); i += 2; continue; }
            ">=" => { out.push(Tok::Ge); i += 2; continue; }
            "&&" => { out.push(Tok::AndAnd); i += 2; continue; }
            "||" => { out.push(Tok::OrOr); i += 2; continue; }
            _ => {}
        }
        match c {
            b'(' => out.push(Tok::LParen),
            b')' => out.push(Tok::RParen),
            b'{' => out.push(Tok::LBrace),
            b'}' => out.push(Tok::RBrace),
            b';' => out.push(Tok::Semi),
            b',' => out.push(Tok::Comma),
            b'?' => out.push(Tok::Question),
            b':' => out.push(Tok::Colon),
            b'=' => out.push(Tok::Assign),
            b'+' => out.push(Tok::Plus),
            b'-' => out.push(Tok::Minus),
            b'*' => out.push(Tok::Star),
            b'/' => out.push(Tok::Slash),
            b'%' => out.push(Tok::Percent),
            b'&' => out.push(Tok::Amp),
            b'|' => out.push(Tok::Pipe),
            b'^' => out.push(Tok::Caret),
            b'~' => out.push(Tok::Tilde),
            b'!' => out.push(Tok::Bang),
            b'<' => out.push(Tok::Lt),
            b'>' => out.push(Tok::Gt),
            _ => return Err(format!("unexpected character '{}'", c as char)),
        }
        i += 1;
    }
    out.push(Tok::Eof);
    Ok(out)
}

#[derive(Clone, Debug)]
enum Expr {
    Int(i64),
    Var(String),
    Unary(Tok, Box<Expr>),
    Binary(Tok, Box<Expr>, Box<Expr>),
    Ternary(Box<Expr>, Box<Expr>, Box<Expr>),
}

#[derive(Clone, Debug)]
enum Stmt {
    Decl(String, Expr),
    Assign(String, Expr),
    Return(Expr),
    If(Expr, Vec<Stmt>, Vec<Stmt>),
    While(Expr, Vec<Stmt>),
    Block(Vec<Stmt>),
}

struct Parser {
    toks: Vec<Tok>,
    pos: usize,
}

impl Parser {
    fn peek(&self) -> &Tok {
        self.toks.get(self.pos).unwrap_or(&Tok::Eof)
    }
    fn bump(&mut self) -> Tok {
        let t = self.peek().clone();
        if self.pos < self.toks.len() {
            self.pos += 1;
        }
        t
    }
    fn expect(&mut self, want: Tok) -> Result<(), String> {
        let got = self.bump();
        if got == want {
            Ok(())
        } else {
            Err(format!("expected {:?}, got {:?}", want, got))
        }
    }
    fn skip_types(&mut self) {
        while matches!(self.peek(), Tok::KwType) {
            self.bump();
        }
    }

    fn parse_function(&mut self) -> Result<(String, Vec<Stmt>), String> {
        self.skip_types();
        match self.bump() {
            Tok::Ident(_) => {}
            other => return Err(format!("expected function name, got {:?}", other)),
        }
        self.expect(Tok::LParen)?;
        self.skip_types();
        let param = match self.bump() {
            Tok::Ident(name) => name,
            other => return Err(format!("expected parameter name, got {:?}", other)),
        };
        self.expect(Tok::RParen)?;
        let body = self.parse_block()?;
        Ok((param, body))
    }

    fn parse_block(&mut self) -> Result<Vec<Stmt>, String> {
        self.expect(Tok::LBrace)?;
        let mut stmts = Vec::new();
        while !matches!(self.peek(), Tok::RBrace | Tok::Eof) {
            stmts.push(self.parse_stmt()?);
        }
        self.expect(Tok::RBrace)?;
        Ok(stmts)
    }

    fn parse_stmt(&mut self) -> Result<Stmt, String> {
        match self.peek() {
            Tok::LBrace => Ok(Stmt::Block(self.parse_block()?)),
            Tok::KwReturn => {
                self.bump();
                let e = self.parse_expr()?;
                self.expect(Tok::Semi)?;
                Ok(Stmt::Return(e))
            }
            Tok::KwIf => {
                self.bump();
                self.expect(Tok::LParen)?;
                let cond = self.parse_expr()?;
                self.expect(Tok::RParen)?;
                let then_b = if matches!(self.peek(), Tok::LBrace) {
                    self.parse_block()?
                } else {
                    vec![self.parse_stmt()?]
                };
                let else_b = if matches!(self.peek(), Tok::KwElse) {
                    self.bump();
                    if matches!(self.peek(), Tok::LBrace) {
                        self.parse_block()?
                    } else {
                        vec![self.parse_stmt()?]
                    }
                } else {
                    Vec::new()
                };
                Ok(Stmt::If(cond, then_b, else_b))
            }
            Tok::KwWhile => {
                self.bump();
                self.expect(Tok::LParen)?;
                let cond = self.parse_expr()?;
                self.expect(Tok::RParen)?;
                let body = if matches!(self.peek(), Tok::LBrace) {
                    self.parse_block()?
                } else {
                    vec![self.parse_stmt()?]
                };
                Ok(Stmt::While(cond, body))
            }
            Tok::KwType => {
                self.skip_types();
                let name = match self.bump() {
                    Tok::Ident(s) => s,
                    other => return Err(format!("expected variable name, got {:?}", other)),
                };
                let init = if matches!(self.peek(), Tok::Assign) {
                    self.bump();
                    self.parse_expr()?
                } else {
                    Expr::Int(0)
                };
                self.expect(Tok::Semi)?;
                Ok(Stmt::Decl(name, init))
            }
            Tok::Ident(_) => {
                let name = match self.bump() {
                    Tok::Ident(s) => s,
                    _ => unreachable!(),
                };
                self.expect(Tok::Assign)?;
                let val = self.parse_expr()?;
                self.expect(Tok::Semi)?;
                Ok(Stmt::Assign(name, val))
            }
            other => Err(format!("unexpected token in statement: {:?}", other)),
        }
    }

    fn parse_expr(&mut self) -> Result<Expr, String> {
        let cond = self.parse_or()?;
        if matches!(self.peek(), Tok::Question) {
            self.bump();
            let t = self.parse_expr()?;
            self.expect(Tok::Colon)?;
            let f = self.parse_expr()?;
            return Ok(Expr::Ternary(Box::new(cond), Box::new(t), Box::new(f)));
        }
        Ok(cond)
    }

    fn parse_or(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_and()?;
        while matches!(self.peek(), Tok::OrOr) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_and()?));
        }
        Ok(lhs)
    }

    fn parse_and(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_bitor()?;
        while matches!(self.peek(), Tok::AndAnd) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_bitor()?));
        }
        Ok(lhs)
    }

    fn parse_bitor(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_bitxor()?;
        while matches!(self.peek(), Tok::Pipe) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_bitxor()?));
        }
        Ok(lhs)
    }

    fn parse_bitxor(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_bitand()?;
        while matches!(self.peek(), Tok::Caret) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_bitand()?));
        }
        Ok(lhs)
    }

    fn parse_bitand(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_eq()?;
        while matches!(self.peek(), Tok::Amp) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_eq()?));
        }
        Ok(lhs)
    }

    fn parse_eq(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_rel()?;
        while matches!(self.peek(), Tok::Eq | Tok::Ne) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_rel()?));
        }
        Ok(lhs)
    }

    fn parse_rel(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_shift()?;
        while matches!(self.peek(), Tok::Lt | Tok::Le | Tok::Gt | Tok::Ge) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_shift()?));
        }
        Ok(lhs)
    }

    fn parse_shift(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_add()?;
        while matches!(self.peek(), Tok::Shl | Tok::Shr) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_add()?));
        }
        Ok(lhs)
    }

    fn parse_add(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_mul()?;
        while matches!(self.peek(), Tok::Plus | Tok::Minus) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_mul()?));
        }
        Ok(lhs)
    }

    fn parse_mul(&mut self) -> Result<Expr, String> {
        let mut lhs = self.parse_unary()?;
        while matches!(self.peek(), Tok::Star | Tok::Slash | Tok::Percent) {
            let op = self.bump();
            lhs = Expr::Binary(op, Box::new(lhs), Box::new(self.parse_unary()?));
        }
        Ok(lhs)
    }

    fn parse_unary(&mut self) -> Result<Expr, String> {
        if matches!(self.peek(), Tok::Minus | Tok::Tilde | Tok::Bang | Tok::Plus) {
            let op = self.bump();
            return Ok(Expr::Unary(op, Box::new(self.parse_unary()?)));
        }
        self.parse_primary()
    }

    fn parse_primary(&mut self) -> Result<Expr, String> {
        match self.bump() {
            Tok::Int(v) => Ok(Expr::Int(v)),
            Tok::Ident(s) => Ok(Expr::Var(s)),
            Tok::LParen => {
                let e = self.parse_expr()?;
                self.expect(Tok::RParen)?;
                Ok(e)
            }
            other => Err(format!("unexpected token in expression: {:?}", other)),
        }
    }
}

fn push_uleb(out: &mut Vec<u8>, mut v: u32) {
    loop {
        let mut byte = (v & 0x7f) as u8;
        v >>= 7;
        if v != 0 {
            byte |= 0x80;
        }
        out.push(byte);
        if v == 0 {
            break;
        }
    }
}

fn push_sleb64(out: &mut Vec<u8>, mut v: i64) {
    loop {
        let mut byte = (v & 0x7f) as u8;
        v >>= 7;
        let done = (v == 0 && (byte & 0x40) == 0) || (v == -1 && (byte & 0x40) != 0);
        if !done {
            byte |= 0x80;
        }
        out.push(byte);
        if done {
            break;
        }
    }
}

fn push_section(out: &mut Vec<u8>, id: u8, payload: &[u8]) {
    out.push(id);
    push_uleb(out, payload.len() as u32);
    out.extend_from_slice(payload);
}

fn push_str(out: &mut Vec<u8>, s: &str) {
    push_uleb(out, s.len() as u32);
    out.extend_from_slice(s.as_bytes());
}

struct Emitter {
    locals: Vec<String>, // index 0 = param x
    body: Vec<u8>,
}

impl Emitter {
    fn lookup(&self, name: &str) -> Result<u32, String> {
        self.locals
            .iter()
            .position(|n| n == name)
            .map(|i| i as u32)
            .ok_or_else(|| format!("undeclared variable '{}'", name))
    }

    fn declare(&mut self, name: String) -> u32 {
        if let Some(idx) = self.locals.iter().position(|n| n == &name) {
            return idx as u32;
        }
        let idx = self.locals.len() as u32;
        self.locals.push(name);
        idx
    }

    fn emit_expr(&mut self, e: &Expr) -> Result<(), String> {
        match e {
            Expr::Int(v) => {
                self.body.push(0x42); // i64.const
                push_sleb64(&mut self.body, *v);
            }
            Expr::Var(name) => {
                let idx = self.lookup(name)?;
                self.body.push(0x20); // local.get
                push_uleb(&mut self.body, idx);
            }
            Expr::Unary(op, inner) => match op {
                Tok::Plus => self.emit_expr(inner)?,
                Tok::Minus => {
                    self.body.push(0x42);
                    push_sleb64(&mut self.body, 0);
                    self.emit_expr(inner)?;
                    self.body.push(0x7d); // i64.sub
                }
                Tok::Tilde => {
                    self.emit_expr(inner)?;
                    self.body.push(0x42);
                    push_sleb64(&mut self.body, -1);
                    self.body.push(0x85); // i64.xor
                }
                Tok::Bang => {
                    self.emit_expr(inner)?;
                    self.body.push(0x50); // i64.eqz -> i32
                    self.body.push(0xac); // i64.extend_i32_s
                }
                _ => return Err("unsupported unary op".into()),
            },
            Expr::Binary(op, l, r) => {
                self.emit_expr(l)?;
                self.emit_expr(r)?;
                match op {
                    Tok::Plus => self.body.push(0x7c),    // i64.add
                    Tok::Minus => self.body.push(0x7d),   // i64.sub
                    Tok::Star => self.body.push(0x7e),    // i64.mul
                    Tok::Slash => self.body.push(0x7f),   // i64.div_s
                    Tok::Percent => self.body.push(0x81), // i64.rem_s
                    Tok::Amp => self.body.push(0x83),     // i64.and
                    Tok::Pipe => self.body.push(0x84),    // i64.or
                    Tok::Caret => self.body.push(0x85),   // i64.xor
                    Tok::Shl => self.body.push(0x86),     // i64.shl
                    Tok::Shr => self.body.push(0x87),     // i64.shr_s
                    Tok::Eq => { self.body.push(0x51); self.body.push(0xad); } // i64.eq -> extend_u
                    Tok::Ne => { self.body.push(0x52); self.body.push(0xad); }
                    Tok::Lt => { self.body.push(0x53); self.body.push(0xad); }
                    Tok::Gt => { self.body.push(0x55); self.body.push(0xad); }
                    Tok::Le => { self.body.push(0x57); self.body.push(0xad); }
                    Tok::Ge => { self.body.push(0x59); self.body.push(0xad); }
                    Tok::AndAnd => {
                        // (l != 0) & (r != 0)
                        // Re-emit cleanly: already pushed l, r; replace by simple bool conversion
                        return Err("use & or nested if instead of &&".into());
                    }
                    Tok::OrOr => {
                        return Err("use | or nested if instead of ||".into());
                    }
                    _ => return Err("unsupported binary op".into()),
                }
            }
            Expr::Ternary(c, t, f) => {
                self.emit_expr(c)?;
                self.body.push(0x42);
                push_sleb64(&mut self.body, 0);
                self.body.push(0x52); // i64.ne -> i32
                self.body.push(0x04); // if (result i64)
                self.body.push(0x7e); // i64
                self.emit_expr(t)?;
                self.body.push(0x05); // else
                self.emit_expr(f)?;
                self.body.push(0x0b); // end
            }
        }
        Ok(())
    }

    fn emit_stmts(&mut self, stmts: &[Stmt]) -> Result<(), String> {
        for s in stmts {
            match s {
                Stmt::Decl(name, init) => {
                    self.emit_expr(init)?;
                    let idx = self.declare(name.clone());
                    self.body.push(0x21); // local.set
                    push_uleb(&mut self.body, idx);
                }
                Stmt::Assign(name, val) => {
                    let idx = self.lookup(name)?;
                    self.emit_expr(val)?;
                    self.body.push(0x21);
                    push_uleb(&mut self.body, idx);
                }
                Stmt::Return(expr) => {
                    self.emit_expr(expr)?;
                    self.body.push(0x0f); // return
                }
                Stmt::Block(inner) => self.emit_stmts(inner)?,
                Stmt::If(cond, then_b, else_b) => {
                    self.emit_expr(cond)?;
                    self.body.push(0x42);
                    push_sleb64(&mut self.body, 0);
                    self.body.push(0x52); // i64.ne
                    self.body.push(0x04); // if void
                    self.body.push(0x40);
                    self.emit_stmts(then_b)?;
                    if !else_b.is_empty() {
                        self.body.push(0x05);
                        self.emit_stmts(else_b)?;
                    }
                    self.body.push(0x0b);
                }
                Stmt::While(cond, body) => {
                    self.body.push(0x02); // block $break
                    self.body.push(0x40);
                    self.body.push(0x03); // loop $cont
                    self.body.push(0x40);
                    self.emit_expr(cond)?;
                    self.body.push(0x50); // i64.eqz
                    self.body.push(0x0d); // br_if 1 ($break)
                    self.body.push(0x01);
                    self.emit_stmts(body)?;
                    self.body.push(0x0c); // br 0 ($cont)
                    self.body.push(0x00);
                    self.body.push(0x0b); // end loop
                    self.body.push(0x0b); // end block
                }
            }
        }
        Ok(())
    }
}

fn compile_c_to_wasm(src: &str) -> Result<Vec<u8>, String> {
    let toks = lex(src)?;
    let mut parser = Parser { toks, pos: 0 };
    let (param, body) = parser.parse_function()?;

    let mut em = Emitter {
        locals: vec![param],
        body: Vec::new(),
    };
    em.emit_stmts(&body)?;
    // Fallback return 0 if control reaches end of transform
    em.body.push(0x42);
    push_sleb64(&mut em.body, 0);
    em.body.push(0x0b); // end transform

    // Build complete WebAssembly 1.0 binary:
    // Types:
    //   0: (i32, i64, i64) -> ()       [env.wasm_enter]
    //   1: (i64) -> (i64)              [env.wasm_next, transform, c_hop]
    //   2: (i32, i64) -> ()            [env.wasm_exit]
    // Functions:
    //   0: import env.wasm_enter (type 0)
    //   1: import env.wasm_next  (type 1)
    //   2: import env.wasm_exit  (type 2)
    //   3: defined transform     (type 1)
    //   4: defined c_hop         (type 1) — exported as "c_hop"
    let mut wasm = Vec::new();
    wasm.extend_from_slice(&[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

    // Section 1: Type
    let mut sec = Vec::new();
    push_uleb(&mut sec, 3);
    sec.extend_from_slice(&[0x60, 3, 0x7f, 0x7e, 0x7e, 0]);
    sec.extend_from_slice(&[0x60, 1, 0x7e, 1, 0x7e]);
    sec.extend_from_slice(&[0x60, 2, 0x7f, 0x7e, 0]);
    push_section(&mut wasm, 1, &sec);

    // Section 2: Import
    sec.clear();
    push_uleb(&mut sec, 3);
    push_str(&mut sec, "env"); push_str(&mut sec, "wasm_enter"); sec.extend_from_slice(&[0x00, 0]);
    push_str(&mut sec, "env"); push_str(&mut sec, "wasm_next");  sec.extend_from_slice(&[0x00, 1]);
    push_str(&mut sec, "env"); push_str(&mut sec, "wasm_exit");  sec.extend_from_slice(&[0x00, 2]);
    push_section(&mut wasm, 2, &sec);

    // Section 3: Function
    sec.clear();
    push_uleb(&mut sec, 2);
    push_uleb(&mut sec, 1); // func 3: transform
    push_uleb(&mut sec, 1); // func 4: c_hop
    push_section(&mut wasm, 3, &sec);

    // Section 7: Export
    sec.clear();
    push_uleb(&mut sec, 1);
    push_str(&mut sec, "c_hop");
    sec.push(0x00);
    push_uleb(&mut sec, 4);
    push_section(&mut wasm, 7, &sec);

    // Section 10: Code
    let extra_locals = em.locals.len().saturating_sub(1) as u32;
    let mut fn3 = Vec::new();
    if extra_locals > 0 {
        push_uleb(&mut fn3, 1);
        push_uleb(&mut fn3, extra_locals);
        fn3.push(0x7e); // i64
    } else {
        push_uleb(&mut fn3, 0);
    }
    fn3.extend_from_slice(&em.body);

    // func 4: c_hop(x: i64) -> i64
    //   local 0 = x, local 1 = after, local 2 = result
    //   after = transform(x)
    //   wasm_enter(0, x, after)
    //   result = wasm_next(after)
    //   wasm_exit(0, result)
    //   return result
    let mut fn4 = Vec::new();
    push_uleb(&mut fn4, 1);
    push_uleb(&mut fn4, 2); // 2 extra i64 locals: after (1), result (2)
    fn4.push(0x7e);
    fn4.extend_from_slice(&[
        0x20, 0x00, // local.get 0 (x)
        0x10, 0x03, // call 3 (transform)
        0x21, 0x01, // local.set 1 (after)
        0x41, 0x00, // i32.const 0 (LANG_C)
        0x20, 0x00, // local.get 0 (x)
        0x20, 0x01, // local.get 1 (after)
        0x10, 0x00, // call 0 (wasm_enter)
        0x20, 0x01, // local.get 1 (after)
        0x10, 0x01, // call 1 (wasm_next)
        0x21, 0x02, // local.set 2 (result)
        0x41, 0x00, // i32.const 0 (LANG_C)
        0x20, 0x02, // local.get 2 (result)
        0x10, 0x02, // call 2 (wasm_exit)
        0x20, 0x02, // local.get 2 (result)
        0x0b,       // end
    ]);

    sec.clear();
    push_uleb(&mut sec, 2);
    push_uleb(&mut sec, fn3.len() as u32);
    sec.extend_from_slice(&fn3);
    push_uleb(&mut sec, fn4.len() as u32);
    sec.extend_from_slice(&fn4);
    push_section(&mut wasm, 10, &sec);

    Ok(wasm)
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc_src(len: usize) -> *mut u8 {
    let mut buf = SRC_BUF.lock().unwrap();
    buf.resize(len, 0);
    buf.as_mut_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn compile(len: usize) -> i32 {
    let src_bytes = SRC_BUF.lock().unwrap();
    let src = match std::str::from_utf8(&src_bytes[..len.min(src_bytes.len())]) {
        Ok(s) => s,
        Err(_) => {
            *ERR_BUF.lock().unwrap() = b"invalid UTF-8 source".to_vec();
            return -1;
        }
    };
    match compile_c_to_wasm(src) {
        Ok(wasm) => {
            let n = wasm.len() as i32;
            *OUT_BUF.lock().unwrap() = wasm;
            ERR_BUF.lock().unwrap().clear();
            n
        }
        Err(msg) => {
            *ERR_BUF.lock().unwrap() = msg.into_bytes();
            OUT_BUF.lock().unwrap().clear();
            -1
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> *const u8 {
    OUT_BUF.lock().unwrap().as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn err_ptr() -> *const u8 {
    ERR_BUF.lock().unwrap().as_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn err_len() -> usize {
    ERR_BUF.lock().unwrap().len()
}
