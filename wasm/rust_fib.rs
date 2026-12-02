#[derive(Copy, Clone)]
struct FibResult {
    value: i32,
    calls: i32,
}

enum FibExpr {
    Base(i32),
    Sum(FibResult, FibResult),
}

#[inline]
fn pack(r: FibResult) -> u64 {
    ((r.calls as u32 as u64) << 32) | (r.value as u32 as u64)
}

#[inline]
fn unpack(bits: u64) -> FibResult {
    FibResult {
        value: bits as u32 as i32,
        calls: (bits >> 32) as u32 as i32,
    }
}

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn zig_fib(n: i32) -> u64;
    fn fib_enter(lang_id: i32, n: i32);
    fn fib_exit(lang_id: i32, n: i32, value: i32);
}

#[unsafe(no_mangle)]
pub extern "C" fn rust_fib(n: i32) -> u64 {
    unsafe { fib_enter(3, n) };
    let expr = if n <= 1 {
        FibExpr::Base(n)
    } else {
        let a = unpack(unsafe { zig_fib(n - 1) });
        let b = unpack(unsafe { zig_fib(n - 2) });
        FibExpr::Sum(a, b)
    };
    let res = match expr {
        FibExpr::Base(v) => FibResult { value: v, calls: 1 },
        FibExpr::Sum(a, b) => FibResult {
            value: a.value + b.value,
            calls: a.calls + b.calls + 1,
        },
    };
    unsafe { fib_exit(3, n, res.value) };
    pack(res)
}
