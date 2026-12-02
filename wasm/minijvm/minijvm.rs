//! Minimal real JVM bytecode interpreter compiled to WebAssembly.
//!
//! Parses a standard `javac`-emitted `.class` binary (`0xCAFEBABE`, constant pool,
//! method table, `Code` attribute) and interprets its JVM bytecode instructions,
//! routing `invokestatic` calls to `wasmEnter`, `wasmNext`, and `wasmExit`
//! directly across the WebAssembly FFI boundary.

use std::sync::Mutex;

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn wasm_enter(lang_id: i32, before: i64, after: i64);
    fn wasm_next(value: i64) -> i64;
    fn wasm_exit(lang_id: i32, final_val: i64);
}

#[derive(Clone, Debug)]
#[allow(dead_code)]
enum CpEntry {
    Empty,
    Utf8(String),
    Integer(i32),
    Long(i64),
    Class(u16),
    NameAndType(u16, u16),
    Methodref(u16, u16),
    Other,
}

#[derive(Clone)]
struct LoadedClass {
    cp: Vec<CpEntry>,
    code: Vec<u8>,
    max_locals: usize,
    major_version: u16,
}

static CLASS_BUF: Mutex<Vec<u8>> = Mutex::new(Vec::new());
static LOADED: Mutex<Option<LoadedClass>> = Mutex::new(None);
static LAST_INSNS: Mutex<u32> = Mutex::new(0);

struct Reader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> Reader<'a> {
    fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }
    fn u1(&mut self) -> Result<u8, i32> {
        if self.pos >= self.data.len() {
            return Err(-1);
        }
        let v = self.data[self.pos];
        self.pos += 1;
        Ok(v)
    }
    fn u2(&mut self) -> Result<u16, i32> {
        let a = self.u1()? as u16;
        let b = self.u1()? as u16;
        Ok((a << 8) | b)
    }
    fn u4(&mut self) -> Result<u32, i32> {
        let a = self.u2()? as u32;
        let b = self.u2()? as u32;
        Ok((a << 16) | b)
    }
    fn bytes(&mut self, n: usize) -> Result<&'a [u8], i32> {
        if self.pos + n > self.data.len() {
            return Err(-2);
        }
        let slice = &self.data[self.pos..self.pos + n];
        self.pos += n;
        Ok(slice)
    }
}

fn cp_utf8(cp: &[CpEntry], idx: u16) -> &str {
    match cp.get(idx as usize) {
        Some(CpEntry::Utf8(s)) => s.as_str(),
        _ => "",
    }
}

fn parse_class(data: &[u8]) -> Result<LoadedClass, i32> {
    let mut r = Reader::new(data);
    let magic = r.u4()?;
    if magic != 0xCAFE_BABE {
        return Err(-10);
    }
    let _minor = r.u2()?;
    let major = r.u2()?;
    let cp_count = r.u2()? as usize;
    let mut cp = vec![CpEntry::Empty; cp_count];
    let mut i = 1;
    while i < cp_count {
        let tag = r.u1()?;
        match tag {
            1 => {
                let len = r.u2()? as usize;
                let b = r.bytes(len)?;
                cp[i] = CpEntry::Utf8(String::from_utf8_lossy(b).into_owned());
            }
            3 => {
                let v = r.u4()? as i32;
                cp[i] = CpEntry::Integer(v);
            }
            4 => {
                let _ = r.u4()?;
                cp[i] = CpEntry::Other;
            }
            5 => {
                let hi = r.u4()? as u64;
                let lo = r.u4()? as u64;
                cp[i] = CpEntry::Long(((hi << 32) | lo) as i64);
                i += 1; // Long occupies two constant pool slots
            }
            6 => {
                let _ = r.u4()?;
                let _ = r.u4()?;
                cp[i] = CpEntry::Other;
                i += 1;
            }
            7 => {
                let name_idx = r.u2()?;
                cp[i] = CpEntry::Class(name_idx);
            }
            8 | 16 | 19 | 20 => {
                let _ = r.u2()?;
                cp[i] = CpEntry::Other;
            }
            9 | 11 | 17 | 18 => {
                let _ = r.u2()?;
                let _ = r.u2()?;
                cp[i] = CpEntry::Other;
            }
            10 => {
                let cls = r.u2()?;
                let nat = r.u2()?;
                cp[i] = CpEntry::Methodref(cls, nat);
            }
            12 => {
                let name = r.u2()?;
                let desc = r.u2()?;
                cp[i] = CpEntry::NameAndType(name, desc);
            }
            15 => {
                let _ = r.u1()?;
                let _ = r.u2()?;
                cp[i] = CpEntry::Other;
            }
            _ => return Err(-11),
        }
        i += 1;
    }

    let _access_flags = r.u2()?;
    let _this_class = r.u2()?;
    let _super_class = r.u2()?;
    let iface_count = r.u2()? as usize;
    for _ in 0..iface_count {
        let _ = r.u2()?;
    }

    let field_count = r.u2()? as usize;
    for _ in 0..field_count {
        let _ = r.u2()?;
        let _ = r.u2()?;
        let _ = r.u2()?;
        let attr_count = r.u2()? as usize;
        for _ in 0..attr_count {
            let _ = r.u2()?;
            let len = r.u4()? as usize;
            let _ = r.bytes(len)?;
        }
    }

    let method_count = r.u2()? as usize;
    for _ in 0..method_count {
        let _flags = r.u2()?;
        let name_idx = r.u2()?;
        let desc_idx = r.u2()?;
        let attr_count = r.u2()? as usize;
        let is_target = cp_utf8(&cp, name_idx) == "javaHop" && cp_utf8(&cp, desc_idx) == "(J)J";
        for _ in 0..attr_count {
            let attr_name_idx = r.u2()?;
            let attr_len = r.u4()? as usize;
            let attr_bytes = r.bytes(attr_len)?;
            if is_target && cp_utf8(&cp, attr_name_idx) == "Code" {
                let mut cr = Reader::new(attr_bytes);
                let _max_stack = cr.u2()?;
                let max_locals = cr.u2()? as usize;
                let code_len = cr.u4()? as usize;
                let code = cr.bytes(code_len)?.to_vec();
                return Ok(LoadedClass {
                    cp,
                    code,
                    max_locals: max_locals.max(8),
                    major_version: major,
                });
            }
        }
    }
    Err(-12)
}

fn exec_bytecode(cls: &LoadedClass, arg_x: i64) -> (i64, u32) {
    let mut locals = vec![0i64; cls.max_locals + 4];
    locals[0] = arg_x; // J takes slot 0 (and 1 in JVM spec)
    let mut stack: Vec<i64> = Vec::with_capacity(32);
    let code = &cls.code;
    let mut pc: usize = 0;
    let mut insns: u32 = 0;

    while pc < code.len() {
        let op = code[pc];
        pc += 1;
        insns += 1;
        match op {
            0x00 => {} // nop
            0x02 => stack.push(-1),
            0x03 => stack.push(0),
            0x04 => stack.push(1),
            0x05 => stack.push(2),
            0x06 => stack.push(3),
            0x07 => stack.push(4),
            0x08 => stack.push(5),
            0x09 => stack.push(0), // lconst_0
            0x0a => stack.push(1), // lconst_1
            0x10 => {
                // bipush
                let v = code[pc] as i8 as i64;
                pc += 1;
                stack.push(v);
            }
            0x11 => {
                // sipush
                let v = i16::from_be_bytes([code[pc], code[pc + 1]]) as i64;
                pc += 2;
                stack.push(v);
            }
            0x12 => {
                // ldc
                let idx = code[pc] as u16;
                pc += 1;
                if let Some(CpEntry::Integer(v)) = cls.cp.get(idx as usize) {
                    stack.push(*v as i64);
                }
            }
            0x13 => {
                // ldc_w
                let idx = u16::from_be_bytes([code[pc], code[pc + 1]]);
                pc += 2;
                if let Some(CpEntry::Integer(v)) = cls.cp.get(idx as usize) {
                    stack.push(*v as i64);
                }
            }
            0x14 => {
                // ldc2_w
                let idx = u16::from_be_bytes([code[pc], code[pc + 1]]);
                pc += 2;
                if let Some(CpEntry::Long(v)) = cls.cp.get(idx as usize) {
                    stack.push(*v);
                }
            }
            0x15 | 0x16 => {
                // iload / lload
                let idx = code[pc] as usize;
                pc += 1;
                stack.push(locals[idx]);
            }
            0x1a..=0x1d => stack.push(locals[(op - 0x1a) as usize]), // iload_0..3
            0x1e..=0x21 => stack.push(locals[(op - 0x1e) as usize]), // lload_0..3
            0x36 | 0x37 => {
                // istore / lstore
                let idx = code[pc] as usize;
                pc += 1;
                locals[idx] = stack.pop().unwrap_or(0);
            }
            0x3b..=0x3e => locals[(op - 0x3b) as usize] = stack.pop().unwrap_or(0),
            0x3f..=0x42 => locals[(op - 0x3f) as usize] = stack.pop().unwrap_or(0),
            0x57 | 0x58 => {
                let _ = stack.pop();
            }
            0x59 | 0x5c => {
                // dup / dup2 (each slot is i64 in our uniform stack)
                if let Some(&top) = stack.last() {
                    stack.push(top);
                }
            }
            0x60 => {
                // iadd
                let b = stack.pop().unwrap_or(0) as i32;
                let a = stack.pop().unwrap_or(0) as i32;
                stack.push(a.wrapping_add(b) as i64);
            }
            0x61 => {
                // ladd
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_add(b));
            }
            0x64 => {
                // isub
                let b = stack.pop().unwrap_or(0) as i32;
                let a = stack.pop().unwrap_or(0) as i32;
                stack.push(a.wrapping_sub(b) as i64);
            }
            0x65 => {
                // lsub
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_sub(b));
            }
            0x68 => {
                // imul
                let b = stack.pop().unwrap_or(0) as i32;
                let a = stack.pop().unwrap_or(0) as i32;
                stack.push(a.wrapping_mul(b) as i64);
            }
            0x69 => {
                // lmul
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_mul(b));
            }
            0x6d => {
                // ldiv
                let b = stack.pop().unwrap_or(1);
                let a = stack.pop().unwrap_or(0);
                stack.push(if b != 0 { a.wrapping_div(b) } else { 0 });
            }
            0x71 => {
                // lrem
                let b = stack.pop().unwrap_or(1);
                let a = stack.pop().unwrap_or(0);
                stack.push(if b != 0 { a.wrapping_rem(b) } else { 0 });
            }
            0x75 => {
                // lneg
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_neg());
            }
            0x79 => {
                // lshl
                let b = (stack.pop().unwrap_or(0) as u32) & 63;
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_shl(b));
            }
            0x7b => {
                // lshr
                let b = (stack.pop().unwrap_or(0) as u32) & 63;
                let a = stack.pop().unwrap_or(0);
                stack.push(a.wrapping_shr(b));
            }
            0x7f => {
                // land
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a & b);
            }
            0x81 => {
                // lor
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a | b);
            }
            0x83 => {
                // lxor
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(a ^ b);
            }
            0x85 => {
                // i2l
                let v = stack.pop().unwrap_or(0) as i32 as i64;
                stack.push(v);
            }
            0x88 => {
                // l2i
                let v = stack.pop().unwrap_or(0) as i32 as i64;
                stack.push(v);
            }
            0x94 => {
                // lcmp
                let b = stack.pop().unwrap_or(0);
                let a = stack.pop().unwrap_or(0);
                stack.push(if a < b { -1 } else if a > b { 1 } else { 0 });
            }
            0x99..=0x9e => {
                // ifeq, ifne, iflt, ifge, ifgt, ifle
                let off = i16::from_be_bytes([code[pc], code[pc + 1]]) as isize;
                let branch_pc = (pc as isize - 1 + off) as usize;
                pc += 2;
                let v = stack.pop().unwrap_or(0);
                let take = match op {
                    0x99 => v == 0,
                    0x9a => v != 0,
                    0x9b => v < 0,
                    0x9c => v >= 0,
                    0x9d => v > 0,
                    0x9e => v <= 0,
                    _ => false,
                };
                if take {
                    pc = branch_pc;
                }
            }
            0xa7 => {
                // goto
                let off = i16::from_be_bytes([code[pc], code[pc + 1]]) as isize;
                pc = (pc as isize - 1 + off) as usize;
            }
            0xb8 => {
                // invokestatic
                let idx = u16::from_be_bytes([code[pc], code[pc + 1]]);
                pc += 2;
                if let Some(CpEntry::Methodref(_, nat_idx)) = cls.cp.get(idx as usize) {
                    if let Some(CpEntry::NameAndType(name_idx, _)) = cls.cp.get(*nat_idx as usize) {
                        match cp_utf8(&cls.cp, *name_idx) {
                            "wasmEnter" => {
                                let after = stack.pop().unwrap_or(0);
                                let before = stack.pop().unwrap_or(0);
                                let lang_id = stack.pop().unwrap_or(8) as i32;
                                unsafe { wasm_enter(lang_id, before, after) };
                            }
                            "wasmNext" => {
                                let val = stack.pop().unwrap_or(0);
                                let res = unsafe { wasm_next(val) };
                                stack.push(res);
                            }
                            "wasmExit" => {
                                let final_val = stack.pop().unwrap_or(0);
                                let lang_id = stack.pop().unwrap_or(8) as i32;
                                unsafe { wasm_exit(lang_id, final_val) };
                            }
                            _ => {}
                        }
                    }
                }
            }
            0xad | 0xac => {
                // lreturn / ireturn
                return (stack.pop().unwrap_or(0), insns);
            }
            0xb1 => return (0, insns), // return
            _ => return (-999999, insns),
        }
    }
    (0, insns)
}

#[unsafe(no_mangle)]
pub extern "C" fn alloc_class_buf(len: usize) -> *mut u8 {
    let mut buf = CLASS_BUF.lock().unwrap();
    buf.resize(len, 0);
    buf.as_mut_ptr()
}

#[unsafe(no_mangle)]
pub extern "C" fn load_class(len: usize) -> i32 {
    let buf = CLASS_BUF.lock().unwrap();
    if len > buf.len() {
        return -3;
    }
    match parse_class(&buf[..len]) {
        Ok(cls) => {
            let ver = cls.major_version as i32;
            *LOADED.lock().unwrap() = Some(cls);
            ver
        }
        Err(e) => e,
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn java_hop(x: i64) -> i64 {
    // Clone metadata out of the mutex BEFORE executing so re-entrant calls
    // (e.g. Java -> ... -> Java) never deadlock!
    let cls = {
        let guard = LOADED.lock().unwrap();
        match guard.as_ref() {
            Some(c) => c.clone(),
            None => return -888888,
        }
    };
    let (res, insns) = exec_bytecode(&cls, x);
    *LAST_INSNS.lock().unwrap() = insns;
    res
}

#[unsafe(no_mangle)]
pub extern "C" fn last_insn_count() -> u32 {
    *LAST_INSNS.lock().unwrap()
}
