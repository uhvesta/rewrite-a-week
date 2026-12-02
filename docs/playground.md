---
hide:
  - toc
---

# Playground

Build any sequence of all **9 languages** — C, C++, Rust, Zig, Swift, Go, Python, JavaScript, and Java — and run them on **one unbroken call stack right in your browser**. Nothing is sent to a server: every language executes in WebAssembly or your browser's JS engine.

- Edit **JavaScript**, **Python** (real CPython WASM via Pyodide), **C** (compiled live to `.wasm` by `c2wasm.wasm`), or **Go** (compiled live with the real Go 1.27 `cmd/compile.wasm` + `cmd/link.wasm`!).
- **C++**, **Rust**, **Zig**, **Swift** (Embedded Swift 6.4), and **Java** (`javac`-compiled OpenJDK 21 `.class` bytecode running on `minijvm.wasm`) are compiled hermetically by Bazel into WebAssembly modules.

<div id="pg-playground"><noscript>The playground needs JavaScript.</noscript></div>

!!! note
    **Instant first run:** C, C++, Rust, Zig, Swift, Java (`minijvm.wasm` + `PolyglotHopWasm.class`), and `c2wasm.wasm` total ~110 KB combined. `go_hop.wasm` (~1.9 MB) loads on first Go run; Pyodide loads on first Python run; the full Go `cmd/compile.wasm` + `cmd/link.wasm` toolchain (~18 MB, cached) downloads only when you edit Go source code.
