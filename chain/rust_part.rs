use std::ffi::{CString, c_char};

// Zero-copy LLVM-native Rust tagged union matching chain/polyglot_abi.h byte-for-byte.
#[repr(C, u32)]
#[derive(Copy, Clone, Debug)]
pub enum PolyglotVal {
    Int(i64) = 0,
    Pair(i32, i32) = 1,
    Ratio(i32, i32) = 2,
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

unsafe extern "C" {
    fn polyglot_next(ctx: *mut PolyglotCtx) -> i32;
    fn polyglot_trace_append(ctx: *mut PolyglotCtx, line: *const c_char);
}

fn fmt_val(v: PolyglotVal) -> String {
    match v {
        PolyglotVal::Int(x) => format!("Int({x})"),
        PolyglotVal::Pair(a, b) => format!("Pair({a},{b})"),
        PolyglotVal::Ratio(n, d) => format!("Ratio({n}/{d})"),
    }
}

fn append_trace(ctx: *mut PolyglotCtx, msg: &str) {
    if let Ok(cstr) = CString::new(msg) {
        unsafe { polyglot_trace_append(ctx, cstr.as_ptr()) };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn rust_hop(ctx: *mut PolyglotCtx) -> i32 {
    let (depth, step, before, after) = unsafe {
        let c = &mut *ctx;
        let b = c.val;
        let a = match b {
            PolyglotVal::Int(v) => PolyglotVal::Ratio((v as i32).wrapping_mul(3).wrapping_sub(2), 2),
            PolyglotVal::Pair(x, y) => PolyglotVal::Ratio(x.wrapping_mul(3).wrapping_sub(2), y.wrapping_add(1)),
            PolyglotVal::Ratio(n, d) => PolyglotVal::Int((n as i64).wrapping_mul(3).wrapping_sub(d as i64)),
        };
        c.val = a;
        (c.depth, c.step, b, a)
    };

    append_trace(
        ctx,
        &format!(
            "[depth={depth} step={step}] ENTER Rust (enum PolyglotVal): {} -> {}",
            fmt_val(before),
            fmt_val(after),
        ),
    );

    let rc = unsafe { polyglot_next(ctx) };
    if rc != 0 {
        return rc;
    }

    let final_val = unsafe { (*ctx).val };
    append_trace(
        ctx,
        &format!("[depth={depth} step={step}] EXIT  Rust (enum PolyglotVal): {}", fmt_val(final_val)),
    );
    0
}
