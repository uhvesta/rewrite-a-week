---
hide:
  - toc
---

# Playground

Run all **9 languages** — C, C++, JavaScript, Rust, Zig, Swift, Go, Python, and Java — in **one unbroken live call stack right in your browser** using **100% real toolchains in WebAssembly** (nothing sent to a server, zero toy compilers or interpreters):

- **Fibonacci Mode (default)** — every language defines its own `FibResult` type and **directly calls the next language's function by name** with no central hub: `c_fib` → `cpp_fib` → **`js_fib`** (C++ directly calling JS!) → `rust_fib` → `zig_fib` → `swift_fib` → `go_fib` → `py_fib` → `JavaFib.fib` ↺ `c_fib`. Computing `c_fib(10) = 55` executes 177 direct cross-language calls reaching depth 10 (wrapping Java back into C!).
- **Custom Chain Lab** — assemble any custom ordering (up to 27+ hops) passing a tagged union (`Int | Pair | Ratio`) across all 9 languages.

Real browser toolchains:
- **JavaScript** — live-editable native browser JS
- **Python** — live-editable real CPython compiled to WebAssembly via **Pyodide** (`@dataclass` + `match`)
- **Go** — live-editable real **Go 1.27** `cmd/compile.wasm` + `cmd/link.wasm`
- **C** & **C++** — live-editable real **LLVM 22 `clang` / `clang++` + `wasm-ld`** via `@yowasp/clang`
- **Java** — live-editable real **OpenJDK 27 `javac` + HotSpot Zero VM** via [`uhvesta/browser-jvm`](https://github.com/uhvesta/browser-jvm)
- **Rust**, **Zig**, **Embedded Swift 6.4** — compiled hermetically by Bazel to `wasm32`

<div id="pg-playground"><noscript>The playground needs JavaScript.</noscript></div>

!!! note
    Toolchains download lazily only when needed and are cached by the browser: freestanding C/C++/Rust/Zig/Swift WASM modules total < 2 KB; Go (`go_hop.wasm`, ~1.9 MB), Pyodide (CPython), OpenJDK 27 (`browser-jvm`, ~22 MB), `@yowasp/clang` (on C/C++ edits), and Go `compile.wasm` + `link.wasm` (~18 MB, on Go edits) load on demand.
