---
hide:
  - toc
---

# Playground

Build any sequence of all **9 languages** — C, C++, Rust, Zig, Swift, Go, Python, JavaScript, and Java — passing a **native algebraic data type (tagged union `Int | Pair | Ratio`)** down **one unbroken call stack right in your browser**. Nothing is sent to a server, and every runtime is a real toolchain in WebAssembly (zero toy compilers or interpreters):

- **JavaScript** — live-editable native browser JS (discriminated union)
- **Python** — live-editable real CPython compiled to WebAssembly via **Pyodide** (`@dataclass` + `match`)
- **Go** — live-editable real **Go 1.27** `cmd/compile.wasm` + `cmd/link.wasm` (sealed interface)
- **C** & **C++** — live-editable real **LLVM 22 `clang` / `clang++` + `wasm-ld`** via `@yowasp/clang`
- **Java** — live-editable real **OpenJDK 27 `javac` + HotSpot Zero VM** via [`uhvesta/browser-jvm`](https://github.com/uhvesta/browser-jvm) (`sealed interface` + `record`s + pattern `switch`)
- **Rust** (`enum PolyglotVal`), **Zig** (`union(enum)`), **Swift** (Embedded Swift 6.4 `enum`) — compiled hermetically by Bazel to `wasm32`

<div id="pg-playground"><noscript>The playground needs JavaScript.</noscript></div>

!!! note
    Toolchains download lazily only when needed and are cached by the browser: freestanding C/C++/Rust/Zig/Swift WASM modules total < 2 KB; Go (`go_hop.wasm`, ~1.9 MB), Pyodide (CPython), OpenJDK 27 (`browser-jvm`, ~22 MB), `@yowasp/clang` (on C/C++ edits), and Go `compile.wasm` + `link.wasm` (~18 MB, on Go edits) load on demand.
