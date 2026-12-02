// Minimal, self-contained 9-language Polyglot Bazel Workspace.
// Every file here (BUILD.bazel, abi/fib_abi.h, glue/*, and src/*) is live:
// edit source, headers, FFI glue, or BUILD.bazel rules and run `bazel run //:polyglot_fib` right in your browser!

export const WORKSPACE_FILES = {
  "MODULE.bazel": `module(
    name = "polyglot_wasm_interop",
    version = "0.1.0",
)

# 9 Hermetic Language Toolchains (compiled & executed in WebAssembly in this IDE)
bazel_dep(name = "rules_cc", version = "0.2.17")       # LLVM 22 clang / clang++ + wasm-ld (@yowasp/clang)
bazel_dep(name = "rules_rust", version = "0.74.0")     # rustc 1.100 wasm32-unknown-unknown
bazel_dep(name = "rules_zig", version = "0.17.0")      # zig 0.17 wasm32-freestanding
bazel_dep(name = "rules_swift", version = "4.2.2")     # Embedded Swift 6.4.2 wasm32
bazel_dep(name = "rules_go", version = "0.63.0")       # Go 1.27 cmd/compile.wasm + cmd/link.wasm
bazel_dep(name = "rules_python", version = "2.4.0")    # CPython WASM (Pyodide)
bazel_dep(name = "rules_nodejs", version = "6.7.7")    # Browser JS Engine
bazel_dep(name = "rules_java", version = "9.9.0")      # OpenJDK 27 javac + HotSpot Zero VM (browser-jvm)
`,

  "BUILD.bazel": `# Live Bazel build file — parsed & executed by the in-browser Bazel engine!
# Try editing:
#   - copts = ["-Os", "-DFIB_BOOST=1"]  -> triggers REAL LLVM 22 clang++ recompile!
#   - entry = "cpp_fib"                 -> starts the call stack directly in C++ -> JS!
#   - default_n = 9                     -> changes the default Fibonacci input!

load("@polyglot//wasm:defs.bzl",
    "cc_wasm_library",
    "rust_wasm_library",
    "zig_wasm_library",
    "swift_wasm_library",
    "go_wasm_binary",
    "py_wasm_library",
    "java_wasm_library",
    "js_library",
    "polyglot_binary",
)

cc_wasm_library(
    name = "c_fib",
    srcs = ["src/c_fib.c"],
    hdrs = ["abi/fib_abi.h"],
    copts = ["-Os"],
    exports = ["c_fib"],
)

cc_wasm_library(
    name = "cpp_fib",
    srcs = ["src/cpp_fib.cc"],
    hdrs = ["abi/fib_abi.h"],
    copts = ["-Os"],
    exports = ["cpp_fib"],
)

js_library(
    name = "js_fib",
    srcs = ["src/js_fib.mjs"],
)

rust_wasm_library(
    name = "rust_fib",
    srcs = ["src/rust_fib.rs"],
    exports = ["rust_fib"],
)

zig_wasm_library(
    name = "zig_fib",
    srcs = ["src/zig_fib.zig"],
    exports = ["zig_fib"],
)

swift_wasm_library(
    name = "swift_fib",
    srcs = ["src/swift_fib.swift"],
    exports = ["swift_fib"],
)

go_wasm_binary(
    name = "go_fib",
    srcs = ["src/go_fib.go"],
)

py_wasm_library(
    name = "py_fib",
    srcs = ["src/py_fib.py"],
    bridge = "glue/py_bridge.py",
)

java_wasm_library(
    name = "java_fib",
    srcs = ["src/JavaFib.java"],
    driver = "glue/PolyglotDriver.java",
    javacopts = [],
)

polyglot_binary(
    name = "polyglot_fib",
    entry = "c_fib",
    default_n = 10,
    glue = "glue/wasm_imports.js",
    deps = [
        ":c_fib",
        ":cpp_fib",
        ":js_fib",
        ":rust_fib",
        ":zig_fib",
        ":swift_fib",
        ":go_fib",
        ":py_fib",
        ":java_fib",
    ],
)
`,

  "abi/fib_abi.h": `#ifndef POLYGLOT_FIB_ABI_H
#define POLYGLOT_FIB_ABI_H

#include <stdint.h>

// Live-editable shared C/C++ ABI header!
// Editing this header invalidates BOTH //:c_fib and //:cpp_fib in Bazel
// and recompiles them with real LLVM 22 clang / clang++ in WebAssembly.

#ifndef FIB_BOOST
#define FIB_BOOST 0
#endif

typedef struct {
    int32_t value;  // Computed Fibonacci value (low 32 bits)
    int32_t calls;  // Total cross-language calls in subtree (high 32 bits)
} FibResult;

static inline uint64_t fib_pack(FibResult r) {
    return ((uint64_t)(uint32_t)r.calls << 32) | (uint64_t)(uint32_t)r.value;
}

static inline FibResult fib_unpack(uint64_t bits) {
    FibResult r = {
        (int32_t)(uint32_t)(bits & 0xFFFFFFFFu),
        (int32_t)(uint32_t)(bits >> 32),
    };
    return r;
}

#ifdef __cplusplus
extern "C" {
#endif

// Cross-language WASM imports resolved by glue/wasm_imports.js
uint64_t cpp_fib(int32_t n);
uint64_t js_fib(int32_t n);
void fib_enter(int32_t lang_id, int32_t n);
void fib_exit(int32_t lang_id, int32_t n, int32_t value);

#ifdef __cplusplus
}
#endif

#endif  // POLYGLOT_FIB_ABI_H
`,

  "glue/wasm_imports.js": `// LIVE FFI Glue! This function builds the exact WebAssembly import object passed to
// WebAssembly.instantiate(...) for c_fib.wasm, cpp_fib.wasm, rust_fib.wasm, zig_fib.wasm, swift_fib.wasm.
//
// Try editing this! For example:
//   - Add rt.log("C++ called JS with n=" + n) inside js_fib(n)
//   - Rewire js_fib: (n) => rt.callRust(n) to make C++ skip JS and call Rust directly!
//   - Rewire cpp_fib: (n) => rt.callGo(n) to short-circuit C straight to Go!

function createWasmImports(rt) {
  return {
    env: {
      // Debugger call-stack hooks
      fib_enter: (langId, n) => rt.enter(langId, n),
      fib_exit:  (langId, n, val) => rt.exit(langId, n, val),

      // Direct cross-language FFI bindings:
      cpp_fib:   (n) => rt.callCpp(n),    // C       -> C++ (wasm32)
      js_fib:    (n) => rt.callJs(n),     // C++     -> JavaScript (direct!)
      zig_fib:   (n) => rt.callZig(n),    // Rust    -> Zig (wasm32)
      swift_fib: (n) => rt.callSwift(n),  // Zig     -> Embedded Swift (wasm32)
      go_fib:    (n) => rt.callGo(n),     // Swift   -> Go 1.27 (js/wasm)
    },
  };
}
`,

  "glue/py_bridge.py": `# LIVE Python FFI Glue! Runs inside real CPython WebAssembly (Pyodide).
# Bridges Go (src/go_fib.go) -> Python (src/py_fib.py) -> Java (src/JavaFib.java).
import js
from dataclasses import dataclass

@dataclass(frozen=True)
class FibResult:
    value: int
    calls: int

def java_fib(n: int) -> FibResult:
    # Calls OpenJDK 27 synchronously over SharedArrayBuffer + Atomics.wait!
    r = js.wasmJavaFib(int(n))
    return FibResult(int(r.value), int(r.calls))

def _polyglot_py_fib(n):
    n = int(n)
    js.wasmFibEnter(7, n)
    res = py_fib(n)
    js.wasmFibExit(7, n, int(res.value))
    return [int(res.value), int(res.calls)]
`,

  "glue/PolyglotDriver.java": `// LIVE OpenJDK 27 JVM Glue! Compiled by real javac and executed in HotSpot Zero VM (WASM).
// Handles bidirectional synchronous calls between Java (src/JavaFib.java) and C (src/c_fib.c)
// over stdin/stdout <-> SharedArrayBuffer Atomics.wait!
import java.io.BufferedReader;
import java.io.InputStreamReader;

public class PolyglotDriver {
    private static final BufferedReader IN = new BufferedReader(new InputStreamReader(System.in));

    // Called directly by JavaFib.fib(n) to invoke C's c_fib(m) in WebAssembly!
    public static JavaFib.FibResult callCFib(int m) throws Exception {
        System.out.println("CALL_C " + m);
        System.out.flush();
        while (true) {
            String line = IN.readLine();
            if (line == null) return new JavaFib.FibResult(0, 1);
            if (line.startsWith("FIB ")) {
                int nestedN = Integer.parseInt(line.substring(4).trim());
                JavaFib.FibResult nested = JavaFib.fib(nestedN);
                System.out.println("FIB_DONE " + nested.value() + " " + nested.calls());
                System.out.flush();
            } else if (line.startsWith("FIB_RES ")) {
                String[] p = line.split("\\\\s+");
                return new JavaFib.FibResult(Integer.parseInt(p[1]), Integer.parseInt(p[2]));
            }
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("READY " + Runtime.version());
        System.out.flush();
        String line;
        while ((line = IN.readLine()) != null) {
            if (line.startsWith("FIB ")) {
                int n = Integer.parseInt(line.substring(4).trim());
                JavaFib.FibResult res = JavaFib.fib(n);
                System.out.println("FIB_DONE " + res.value() + " " + res.calls());
                System.out.flush();
            } else if (line.equals("QUIT")) {
                break;
            }
        }
    }
}
`,

  "src/c_fib.c": `// 1. C -> directly calls C++'s cpp_fib(n)
// LIVE: compiled by real LLVM 22 clang + wasm-ld with -I. against abi/fib_abi.h!
#include "abi/fib_abi.h"

uint64_t c_fib(int32_t n) {
    fib_enter(0, n);
    FibResult res;
    if (n <= 1) {
        res = (FibResult){ n, 1 };
    } else {
        FibResult a = fib_unpack(cpp_fib(n - 1));
        FibResult b = fib_unpack(cpp_fib(n - 2));
        res = (FibResult){ a.value + b.value, a.calls + b.calls + 1 };
    }
    fib_exit(0, n, res.value);
    return fib_pack(res);
}
`,

  "src/cpp_fib.cc": `// 2. C++ -> DIRECTLY calls JavaScript's js_fib(n)!
// LIVE: compiled by real LLVM 22 clang++ + wasm-ld with copts from BUILD.bazel!
#include "abi/fib_abi.h"

extern "C" uint64_t cpp_fib(int32_t n) {
    fib_enter(1, n);
    FibResult res;
    if (n <= 1) {
        res = FibResult{n + FIB_BOOST, 1};
    } else {
        FibResult a = fib_unpack(js_fib(n - 1));
        FibResult b = fib_unpack(js_fib(n - 2));
        res = FibResult{a.value + b.value + FIB_BOOST, a.calls + b.calls + 1};
    }
    fib_exit(1, n, res.value);
    return fib_pack(res);
}
`,

  "src/js_fib.mjs": `// 3. JavaScript -> called directly BY C++ (src/cpp_fib.cc), directly calls Rust (src/rust_fib.rs)!
// LIVE: runs natively in the browser JS engine.
function js_fib(n) {
  if (n <= 1) return { value: n, calls: 1 };
  const a = rust_fib(n - 1);
  const b = rust_fib(n - 2);
  return { value: a.value + b.value, calls: a.calls + b.calls + 1 };
}
`,

  "src/rust_fib.rs": `// 4. Rust -> directly calls Zig's zig_fib(n)
// Compiled hermetically by Bazel @rules_rust (rustc 1.100 wasm32-unknown-unknown).
#[derive(Copy, Clone)]
struct FibResult { value: i32, calls: i32 }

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
    FibResult { value: bits as u32 as i32, calls: (bits >> 32) as u32 as i32 }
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
        FibExpr::Sum(unpack(unsafe { zig_fib(n - 1) }), unpack(unsafe { zig_fib(n - 2) }))
    };
    let res = match expr {
        FibExpr::Base(v) => FibResult { value: v, calls: 1 },
        FibExpr::Sum(a, b) => FibResult { value: a.value + b.value, calls: a.calls + b.calls + 1 },
    };
    unsafe { fib_exit(3, n, res.value) };
    pack(res)
}
`,

  "src/zig_fib.zig": `// 5. Zig -> directly calls Swift's swift_fib(n)
// Compiled hermetically by Bazel @rules_zig (zig 0.17 wasm32-freestanding).
const FibResult = struct { value: i32, calls: i32 };

const FibNode = union(enum) {
    base: i32,
    sum: struct { a: FibResult, b: FibResult },
};

inline fn pack(r: FibResult) u64 {
    return (@as(u64, @as(u32, @bitCast(r.calls))) << 32) | @as(u32, @bitCast(r.value));
}

inline fn unpack(bits: u64) FibResult {
    return .{
        .value = @bitCast(@as(u32, @truncate(bits))),
        .calls = @bitCast(@as(u32, @truncate(bits >> 32))),
    };
}

extern "env" fn swift_fib(n: i32) callconv(.c) u64;
extern "env" fn fib_enter(lang_id: i32, n: i32) callconv(.c) void;
extern "env" fn fib_exit(lang_id: i32, n: i32, value: i32) callconv(.c) void;

export fn zig_fib(n: i32) callconv(.c) u64 {
    fib_enter(4, n);
    const node: FibNode = if (n <= 1)
        .{ .base = n }
    else
        .{ .sum = .{ .a = unpack(swift_fib(n - 1)), .b = unpack(swift_fib(n - 2)) } };

    const res: FibResult = switch (node) {
        .base => |v| .{ .value = v, .calls = 1 },
        .sum => |s| .{ .value = s.a.value + s.b.value, .calls = s.a.calls + s.b.calls + 1 },
    };
    fib_exit(4, n, res.value);
    return pack(res);
}
`,

  "src/swift_fib.swift": `// 6. Embedded Swift 6.4.2 -> directly calls Go's go_fib(n)
// Compiled hermetically by Bazel swiftc -target wasm32-unknown-none-wasm.
@_extern(wasm, module: "env", name: "go_fib")
func go_fib(_ n: Builtin.Int32) -> Builtin.Int64

@_extern(wasm, module: "env", name: "fib_enter")
func fib_enter(_ langId: Builtin.Int32, _ n: Builtin.Int32)

@_extern(wasm, module: "env", name: "fib_exit")
func fib_exit(_ langId: Builtin.Int32, _ n: Builtin.Int32, _ value: Builtin.Int32)

@_expose(wasm, "swift_fib")
public func swiftFib(_ n: Builtin.Int32) -> Builtin.Int64 {
    fib_enter(5, n)
    if n <= 1 {
        fib_exit(5, n, n)
        return pack(value: n, calls: 1)
    }
    let a = unpack(go_fib(n - 1))
    let b = unpack(go_fib(n - 2))
    let val = a.value + b.value
    fib_exit(5, n, val)
    return pack(value: val, calls: a.calls + b.calls + 1)
}
`,

  "src/go_fib.go": `// 7. Go -> directly calls Python's py_fib(n) via glue/py_bridge.py!
// LIVE: editing this compiles with REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm in-browser!
package main

import "syscall/js"

type FibResult struct {
\tValue int
\tCalls int
}

func goFib(n int) FibResult {
\tjs.Global().Call("wasmFibEnter", 6, n)
\tvar res FibResult
\tif n <= 1 {
\t\tres = FibResult{Value: n, Calls: 1}
\t} else {
\t\taObj := js.Global().Call("wasmPyFib", n-1)
\t\tbObj := js.Global().Call("wasmPyFib", n-2)
\t\tres = FibResult{
\t\t\tValue: aObj.Get("value").Int() + bObj.Get("value").Int(),
\t\t\tCalls: aObj.Get("calls").Int() + bObj.Get("calls").Int() + 1,
\t\t}
\t}
\tjs.Global().Call("wasmFibExit", 6, n, res.Value)
\treturn res
}

func main() {
\tfn := js.FuncOf(func(this js.Value, args []js.Value) any {
\t\tres := goFib(args[0].Int())
\t\treturn map[string]any{"value": res.Value, "calls": res.Calls}
\t})
\tjs.Global().Set("polyglotGoFib", fn)
\tif ready := js.Global().Get("onGoFibReady"); ready.Type() == js.TypeFunction {
\t\tready.Invoke()
\t}
\tselect {}
}
`,

  "src/py_fib.py": `# 8. Python -> directly calls Java's JavaFib.fib(n) via glue/py_bridge.py!
# LIVE: runs inside real CPython WebAssembly (Pyodide).
def py_fib(n: int) -> FibResult:
    if n <= 1:
        return FibResult(n, 1)
    a = java_fib(n - 1)
    b = java_fib(n - 2)
    return FibResult(a.value + b.value, a.calls + b.calls + 1)
`,

  "src/JavaFib.java": `// 9. Java (OpenJDK 27 HotSpot Zero VM) -> directly calls C's c_fib(n), closing the 9-language ring!
// LIVE: compiled with real OpenJDK 27 javac + glue/PolyglotDriver.java!
public final class JavaFib {
    public record FibResult(int value, int calls) {}

    public static FibResult fib(int n) throws Exception {
        if (n <= 1) {
            return new FibResult(n, 1);
        }
        FibResult a = PolyglotDriver.callCFib(n - 1);
        FibResult b = PolyglotDriver.callCFib(n - 2);
        return new FibResult(a.value() + b.value(), a.calls() + b.calls() + 1);
    }
}
`,
};

export const WORKSPACE_TEMPLATES = {
  ring: {
    id: "ring",
    label: "9-Lang Fib Ring",
    desc: "Clean minimal Bazel workspace (C → C++ → JS → Rust → Zig → Swift → Go → Py → Java ↺ C)",
    openTabs: ["BUILD.bazel", "src/cpp_fib.cc", "glue/wasm_imports.js", "abi/fib_abi.h", "src/JavaFib.java"],
    active: "src/cpp_fib.cc",
    overrides: {},
  },
  bazel_copts: {
    id: "bazel_copts",
    label: "Bazel copts + C++ Entry",
    desc: "Edits BUILD.bazel: entry='cpp_fib' & copts=['-Os', '-DFIB_BOOST=1'] (live LLVM 22 clang++ compile!)",
    openTabs: ["BUILD.bazel", "src/cpp_fib.cc", "abi/fib_abi.h", "src/js_fib.mjs"],
    active: "BUILD.bazel",
    overrides: {
      "BUILD.bazel": WORKSPACE_FILES["BUILD.bazel"]
        .replace('copts = ["-Os"],\n    exports = ["cpp_fib"]', 'copts = ["-Os", "-DFIB_BOOST=1"],\n    exports = ["cpp_fib"]')
        .replace('entry = "c_fib",\n    default_n = 10,', 'entry = "cpp_fib",\n    default_n = 7,'),
    },
  },
  rewired_glue: {
    id: "rewired_glue",
    label: "Rewired FFI Glue",
    desc: "Edits glue/wasm_imports.js to trace & intercept every C++ -> JavaScript FFI call live!",
    openTabs: ["glue/wasm_imports.js", "src/cpp_fib.cc", "src/js_fib.mjs", "BUILD.bazel"],
    active: "glue/wasm_imports.js",
    overrides: {
      "glue/wasm_imports.js": `// LIVE FFI Glue — Intercepting & logging every C++ -> JavaScript call!
function createWasmImports(rt) {
  return {
    env: {
      fib_enter: (langId, n) => rt.enter(langId, n),
      fib_exit:  (langId, n, val) => rt.exit(langId, n, val),

      cpp_fib:   (n) => rt.callCpp(n),
      js_fib:    (n) => {
        rt.log("Intercepted C++ -> JS call: js_fib(" + n + ")");
        return rt.callJs(n);
      },
      zig_fib:   (n) => rt.callZig(n),
      swift_fib: (n) => rt.callSwift(n),
      go_fib:    (n) => rt.callGo(n),
    },
  };
}
`,
    },
  },
};
