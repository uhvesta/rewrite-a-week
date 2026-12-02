# Architecture

## Native 9-Language In-Process FFI

All 9 languages share a single C ABI header (`chain/polyglot_abi.h`) and pass one `PolyglotCtx*` pointer down the entire call stack without spawning child processes or using IPC:

```mermaid
flowchart LR
    JS["JavaScript<br/>(Node v24 N-API)"] --> D["C Dispatcher<br/>(polyglot_abi.h)"]
    D --> C["C (LLVM)"]
    D --> CPP["C++ (libc++)"]
    D --> RS["Rust (1.100)"]
    D --> ZIG["Zig (0.17)"]
    D --> SW["Swift (6.4 @_cdecl)"]
    D --> GO["Go (1.27 c-shared)"]
    D --> PY["Python (3.14 libpython)"]
    D --> JV["Java (JDK21 libjvm)"]
    D --> JS
```

### Runtime Coexistence Notes

Running **V8 (Node.js)**, **HotSpot JVM (OpenJDK 21)**, **Go runtime (`c-shared`)**, **CPython 3.14**, and **Swift runtime** inside one OS process requires three subtle invariants:

1. **CPython GIL re-entry (`chain/python_bridge.c`)**: When Python calls back into C via `ctypes.CFUNCTYPE`, `ctypes` releases the GIL. Re-entering Python deeper in the same stack (e.g., `Python → Go → Python`) therefore wraps every `PyObject_CallFunction` in `PyGILState_Ensure()` / `PyGILState_Release()`.
2. **Go ↔ HotSpot signal handlers (`chain/go_bridge.c`, `chain/java_bridge.c`)**: `GODEBUG=asyncpreemptoff=1` disables Go's `SIGURG` async preemption, `java_bridge.c` preloads Go's `c-shared` runtime before calling `JNI_CreateJavaVM`, and the JVM starts with `-Xrs` so HotSpot does not clobber host signal handlers.
3. **Zero circular link dependencies**: C, C++, Rust, Zig, and Swift link statically into `libpolyglot_napi.node.dylib`; Go (`c-shared`), `libpython3.14`, and `libjvm` are loaded via `dlopen` from Bazel runfiles and receive `polyglot_next` / `polyglot_trace_append` function pointers at initialization time (with JNI `RegisterNatives` for Java and `ctypes.CFUNCTYPE` for Python).

## Browser WebAssembly Playground

In the browser (`docs/playground/worker.js`), the exact same unbroken synchronous call stack runs inside a dedicated Web Worker:

- **C, C++, Rust, Zig, Swift** are tiny freestanding `.wasm` modules importing `env.wasm_enter`, `env.wasm_next`, and `env.wasm_exit`.
- **Java** compiles `PolyglotHopWasm.java` with OpenJDK 21 `javac` into a real `.class` file (`0xCAFEBABE`), which `minijvm.wasm` (a Rust JVM bytecode interpreter compiled to `wasm32`) parses and interprets instruction-by-instruction, dispatching `invokestatic` directly to `env.wasm_next`.
- **Go** ships both a prebuilt `go_hop.wasm` and the real Go 1.27 `cmd/compile.wasm` + `cmd/link.wasm` + precompiled `gopkg.bin` stdlib (including `syscall/js`), so editing Go source recompiles a real `.wasm` binary right in the browser.
- **C** also ships `c2wasm.wasm`, a Rust-built C-to-WASM compiler that compiles edited C functions directly to WebAssembly 1.0 binary opcodes in milliseconds.
- **Python** executes edited Python source live inside Pyodide (CPython compiled to WebAssembly) and calls `js.wasmNextStr(...)` synchronously back into the worker dispatcher.
