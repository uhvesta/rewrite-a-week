#[repr(C)]
#[derive(Copy, Clone)]
pub struct FibResult {
    pub value: i32,
    pub calls: i32,
}

enum FibExpr {
    Base(i32),
    Sum(FibResult, FibResult),
}

unsafe extern "C" {
    fn zig_fib(n: i32) -> FibResult;
    fn fib_trace_enter(lang_id: i32, n: i32);
    fn fib_trace_exit(lang_id: i32, n: i32, value: i32);
}

// 4. Rust -> directly calls Zig (zig_fib)
#[unsafe(no_mangle)]
pub extern "C" fn rust_fib(n: i32) -> FibResult {
    unsafe { fib_trace_enter(3, n) };
    let expr = if n <= 1 {
        FibExpr::Base(n)
    } else {
        let a = unsafe { zig_fib(n - 1) };
        let b = unsafe { zig_fib(n - 2) };
        FibExpr::Sum(a, b)
    };
    let res = match expr {
        FibExpr::Base(v) => FibResult { value: v, calls: 1 },
        FibExpr::Sum(a, b) => FibResult {
            value: a.value + b.value,
            calls: a.calls + b.calls + 1,
        },
    };
    unsafe { fib_trace_exit(3, n, res.value) };
    res
}
