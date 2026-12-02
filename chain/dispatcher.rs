//! Core 9-language FFI dispatcher implemented in Rust (minimizing C glue).
//!
//! `PolyglotVal` is a true `#[repr(C, u32)]` Rust tagged union whose LLVM
//! memory layout matches `struct PolyglotVal` byte-for-byte with zero copies.

use std::ffi::{CStr, c_char};
use std::sync::Mutex;

#[repr(C, u32)]
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum PolyglotVal {
    Int(i64) = 0,
    Pair(i32, i32) = 1,
    Ratio(i32, i32) = 2,
}

impl PolyglotVal {
    pub fn from_raw(tag: u32, raw_payload: i64) -> Self {
        let bits = raw_payload as u64;
        let hi = (bits >> 32) as i32;
        let lo = (bits & 0xffff_ffff) as i32;
        match tag {
            1 => PolyglotVal::Pair(hi, lo),
            2 => PolyglotVal::Ratio(hi, lo),
            _ => PolyglotVal::Int(raw_payload),
        }
    }

    pub fn to_raw(self) -> (u32, i64) {
        match self {
            PolyglotVal::Int(v) => (0, v),
            PolyglotVal::Pair(a, b) => (1, (((a as u32 as u64) << 32) | (b as u32 as u64)) as i64),
            PolyglotVal::Ratio(n, d) => (2, (((n as u32 as u64) << 32) | (d as u32 as u64)) as i64),
        }
    }
}

#[repr(C)]
pub struct PolyglotCtx {
    pub chain: *const i32,
    pub chain_len: i32,
    pub step: i32,
    pub depth: i32,
    pub max_depth: i32,
    pub val: PolyglotVal,
    pub trace: *mut c_char,
    pub trace_len: i32,
    pub trace_cap: i32,
    pub error: [c_char; 512],
}

pub type HopFn = extern "C" fn(*mut PolyglotCtx) -> i32;

const LANG_COUNT: usize = 9;
static CUSTOM_HANDLERS: Mutex<[Option<HopFn>; LANG_COUNT]> = Mutex::new([None; LANG_COUNT]);

unsafe extern "C" {
    fn c_hop(ctx: *mut PolyglotCtx) -> i32;
    fn cpp_hop(ctx: *mut PolyglotCtx) -> i32;
    fn rust_hop(ctx: *mut PolyglotCtx) -> i32;
    fn zig_hop(ctx: *mut PolyglotCtx) -> i32;
    fn swift_hop(ctx: *mut PolyglotCtx) -> i32;
    fn go_hop_bridge(ctx: *mut PolyglotCtx) -> i32;
    fn python_hop_bridge(ctx: *mut PolyglotCtx) -> i32;
    fn java_hop_bridge(ctx: *mut PolyglotCtx) -> i32;
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_register_handler(lang_id: i32, func: Option<HopFn>) {
    if lang_id >= 0 && (lang_id as usize) < LANG_COUNT {
        CUSTOM_HANDLERS.lock().unwrap()[lang_id as usize] = func;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_set_error(ctx: *mut PolyglotCtx, msg: *const c_char) {
    if ctx.is_null() || msg.is_null() {
        return;
    }
    unsafe {
        let bytes = CStr::from_ptr(msg).to_bytes();
        let n = bytes.len().min(511);
        for i in 0..n {
            (*ctx).error[i] = bytes[i] as c_char;
        }
        (*ctx).error[n] = 0;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_trace_append(ctx: *mut PolyglotCtx, line: *const c_char) {
    if ctx.is_null() || line.is_null() {
        return;
    }
    unsafe {
        let c = &mut *ctx;
        if c.trace.is_null() || c.trace_cap <= 1 {
            return;
        }
        let bytes = CStr::from_ptr(line).to_bytes();
        let rem = (c.trace_cap - c.trace_len - 1).max(0) as usize;
        if rem == 0 {
            return;
        }
        let copy_len = bytes.len().min(rem.saturating_sub(1));
        std::ptr::copy_nonoverlapping(
            bytes.as_ptr() as *const c_char,
            c.trace.add(c.trace_len as usize),
            copy_len,
        );
        c.trace_len += copy_len as i32;
        if (c.trace_len + 1) < c.trace_cap {
            *c.trace.add(c.trace_len as usize) = b'\n' as c_char;
            c.trace_len += 1;
        }
        *c.trace.add(c.trace_len as usize) = 0;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_ctx_step(ctx: *const PolyglotCtx) -> i32 {
    if ctx.is_null() { -1 } else { unsafe { (*ctx).step } }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_ctx_depth(ctx: *const PolyglotCtx) -> i32 {
    if ctx.is_null() { -1 } else { unsafe { (*ctx).depth } }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_ctx_get_tag(ctx: *const PolyglotCtx) -> u32 {
    if ctx.is_null() { 0 } else { unsafe { (*ctx).val.to_raw().0 } }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_ctx_get_raw_payload(ctx: *const PolyglotCtx) -> i64 {
    if ctx.is_null() { 0 } else { unsafe { (*ctx).val.to_raw().1 } }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_ctx_set_tagged(ctx: *mut PolyglotCtx, tag: u32, raw_payload: i64) {
    if !ctx.is_null() {
        unsafe { (*ctx).val = PolyglotVal::from_raw(tag, raw_payload) };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_dispatch(ctx: *mut PolyglotCtx) -> i32 {
    if ctx.is_null() {
        return -1;
    }
    let (lang, custom) = unsafe {
        let c = &mut *ctx;
        if c.step < 0 || c.step >= c.chain_len {
            return 0;
        }
        let lang = *c.chain.add(c.step as usize);
        if lang < 0 || (lang as usize) >= LANG_COUNT {
            return -2;
        }
        c.depth += 1;
        if c.depth > c.max_depth {
            c.max_depth = c.depth;
        }
        let custom = CUSTOM_HANDLERS.lock().unwrap()[lang as usize];
        (lang, custom)
    };

    let rc = if let Some(handler) = custom {
        handler(ctx)
    } else {
        unsafe {
            match lang {
                0 => c_hop(ctx),
                1 => cpp_hop(ctx),
                2 => rust_hop(ctx),
                3 => zig_hop(ctx),
                4 => swift_hop(ctx),
                5 => go_hop_bridge(ctx),
                6 => python_hop_bridge(ctx),
                8 => java_hop_bridge(ctx),
                7 => {
                    polyglot_set_error(
                        ctx,
                        c"No JavaScript handler registered (run via Node.js N-API host)".as_ptr(),
                    );
                    -40
                }
                _ => -3,
            }
        }
    };

    unsafe { (*ctx).depth -= 1 };
    rc
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_next(ctx: *mut PolyglotCtx) -> i32 {
    if ctx.is_null() {
        return -1;
    }
    unsafe {
        if (*ctx).step + 1 >= (*ctx).chain_len {
            return 0;
        }
        (*ctx).step += 1;
        let rc = polyglot_dispatch(ctx);
        (*ctx).step -= 1;
        rc
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn polyglot_run_chain(
    chain: *const i32,
    chain_len: i32,
    initial_tag: u32,
    initial_payload: i64,
    out_tag: *mut u32,
    out_payload: *mut i64,
    out_max_depth: *mut i32,
    out_trace: *mut c_char,
    out_trace_cap: i32,
    out_error: *mut c_char,
    out_error_cap: i32,
) -> i32 {
    let mut ctx = PolyglotCtx {
        chain,
        chain_len,
        step: 0,
        depth: 0,
        max_depth: 0,
        val: PolyglotVal::from_raw(initial_tag, initial_payload),
        trace: out_trace,
        trace_len: 0,
        trace_cap: out_trace_cap,
        error: [0; 512],
    };
    unsafe {
        if !out_trace.is_null() && out_trace_cap > 0 {
            *out_trace = 0;
        }
    }
    let rc = if chain_len > 0 {
        polyglot_dispatch(&mut ctx)
    } else {
        0
    };
    let (tag, payload) = ctx.val.to_raw();
    unsafe {
        if !out_tag.is_null() { *out_tag = tag; }
        if !out_payload.is_null() { *out_payload = payload; }
        if !out_max_depth.is_null() { *out_max_depth = ctx.max_depth; }
        if !out_error.is_null() && out_error_cap > 0 {
            let err_cstr = CStr::from_ptr(ctx.error.as_ptr());
            let bytes = err_cstr.to_bytes();
            let n = bytes.len().min((out_error_cap - 1) as usize);
            std::ptr::copy_nonoverlapping(bytes.as_ptr() as *const c_char, out_error, n);
            *out_error.add(n) = 0;
        }
    }
    rc
}
