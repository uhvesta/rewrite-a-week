use std::ffi::{CString, c_char};

#[repr(C)]
pub struct PolyglotCtx {
    pub chain: *const i32,
    pub chain_len: i32,
    pub step: i32,
    pub depth: i32,
    pub max_depth: i32,
    pub value: i64,
    pub trace: *mut c_char,
    pub trace_len: i32,
    pub trace_cap: i32,
    pub error: [c_char; 512],
}

unsafe extern "C" {
    fn polyglot_next(ctx: *mut PolyglotCtx) -> i32;
    fn polyglot_trace_append(ctx: *mut PolyglotCtx, line: *const c_char);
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
        let b = c.value;
        c.value = b.wrapping_mul(3).wrapping_sub(2);
        (c.depth, c.step, b, c.value)
    };

    append_trace(
        ctx,
        &format!(
            "[depth={depth} step={step}] ENTER Rust (rustc 1.100): {before} -> {after} (x*3-2)"
        ),
    );

    let rc = unsafe { polyglot_next(ctx) };
    if rc != 0 {
        return rc;
    }

    let final_val = unsafe { (*ctx).value };
    append_trace(
        ctx,
        &format!("[depth={depth} step={step}] EXIT  Rust (rustc 1.100): value={final_val}"),
    );
    0
}
