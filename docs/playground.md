---
hide:
  - toc
---

# Polyglot IDE Playground

[Launch Full-Screen Remote IDE (Real Repo File Tree + Multi-Tab Editor + Debugger) ↗](https://uhvesta.github.io/rewrite-a-week/ide/){ .md-button .md-button--primary }

Explore and edit a **9-language Bazel workspace** — C, C++, JavaScript, Rust, Zig, Swift, Go, Python, and Java — and run all 9 languages in **one unbroken live call stack right in your browser** using **100% real toolchains in WebAssembly** (nothing sent to a server, zero toy compilers or interpreters).

Browse the full native source & FFI glue directly on GitHub:
- **Fibonacci Ring (all 9 languages + N-API / JNI / cgo / CPython / Bazel glue):** [`github.com/uhvesta/rewrite-a-week/tree/main/examples/fib`](https://github.com/uhvesta/rewrite-a-week/tree/main/examples/fib)
- **Tagged-Union Chain (16-byte ADT + Rust dispatcher + 9×9 matrix):** [`github.com/uhvesta/rewrite-a-week/tree/main/chain`](https://github.com/uhvesta/rewrite-a-week/tree/main/chain)
- **Freestanding WASM modules:** [`github.com/uhvesta/rewrite-a-week/tree/main/wasm`](https://github.com/uhvesta/rewrite-a-week/tree/main/wasm)

Pick a **Template** below, click files in the sidebar (`languages/` to edit live or `native-glue & bazel/` to inspect the real JNI/N-API/cgo/Bazel bridges), or click any **underlined cross-language call site** (`js_fib(...)`, `rust_fib(...)`, etc.) to jump straight to the callee:

<div id="pg-playground"><noscript>The playground needs JavaScript.</noscript></div>

!!! note
    Toolchains download lazily only when needed and are cached by the browser: freestanding C/C++/Rust/Zig/Swift WASM modules total < 2 KB; Go (`go_hop.wasm`, ~1.9 MB), Pyodide (CPython), OpenJDK 27 (`browser-jvm`, ~22 MB), `@yowasp/clang` (on C/C++ edits), and Go `compile.wasm` + `link.wasm` (~18 MB, on Go edits) load on demand.
