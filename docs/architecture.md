# Architecture

## Native 9-Language In-Process FFI & Tagged Unions

All 9 languages share one 16-byte LLVM-native tagged union (`Int(i64) | Pair(i32, i32) | Ratio(i32, i32)`) dispatched by a **Rust core dispatcher** (`chain/dispatcher.rs`, minimizing C glue to only what CPython `<Python.h>`, JNI `<jni.h>`, and cgo require):

- **Rust** uses `#[repr(C, u32)] enum PolyglotVal` with zero conversion (byte-for-byte identical to the LLVM ABI layout).
- **Zig** uses `union(enum)`, **Swift** uses an `enum` with associated values, **C++** uses `std::variant` + `std::visit`, **Go** uses a sealed interface, **Python 3.14** uses `@dataclass` + structural `match`, **Java 21/27** uses a `sealed interface` + `record`s + pattern-matching `switch`, and **JavaScript** uses a discriminated union.

```mermaid
flowchart LR
    JS["JavaScript<br/>(Node v24 N-API)"] --> D["Rust Dispatcher<br/>(chain/dispatcher.rs)"]
    D --> C["C (LLVM)"]
    D --> CPP["C++ (std::variant)"]
    D --> RS["Rust (enum)"]
    D --> ZIG["Zig (union(enum))"]
    D --> SW["Swift (enum)"]
    D --> GO["Go (sealed interface)"]
    D --> PY["Python (match)"]
    D --> JV["Java (sealed record)"]
    D --> JS
```

## Real Full Toolchains in the Browser (Zero Toys)

In the browser (`docs/playground/`), every language runs on its real WebAssembly toolchain:

- **C & C++**: Instant Bazel-compiled `@llvm` modules (`c_hop.wasm`, `cpp_hop.wasm`), plus **real LLVM 22 `clang`, `clang++`, and `wasm-ld`** via `@yowasp/clang` whenever you edit C or C++ source.
- **Java**: **Real OpenJDK 27 (`javac` + HotSpot Zero VM)** from [`uhvesta/browser-jvm`](https://github.com/uhvesta/browser-jvm) running in `jvm_worker.js`. A COOP/COEP Service Worker (`sw.js`) enables `SharedArrayBuffer`, allowing `worker.js` to hand off synchronously into OpenJDK 27 via `Atomics.wait` while OpenJDK's own call stack stays suspended (supporting recursive `Java → ... → Java` re-entry!).
- **Go**: Instant Bazel-compiled `go_hop.wasm`, plus **real Go 1.27 `cmd/compile.wasm` + `cmd/link.wasm` + stdlib (`gopkg.bin.gz`)** compiled from our Bazel `@rules_go` SDK.
- **Python**: **Real CPython in WebAssembly** via Pyodide.
- **Rust, Zig, Swift**: Real freestanding `wasm32` modules compiled hermetically by Bazel (`rustc 1.100`, `zig 0.17`, Embedded Swift `6.4.2`), exchanging `(tag: i32, payload: i64)` directly in WASM registers.
