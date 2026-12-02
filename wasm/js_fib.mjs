// 3. JavaScript (Browser JS) -> called directly BY C++ (wasm/cpp_fib.cc), directly calls Rust (wasm/rust_fib.rs)!
// Live-editable in the Remote IDE — runs natively in your browser's JS engine.
function js_fib(n) {
  if (n <= 1) return { value: n, calls: 1 };
  const a = rust_fib(n - 1);
  const b = rust_fib(n - 2);
  return { value: a.value + b.value, calls: a.calls + b.calls + 1 };
}
