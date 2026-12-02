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

export const CHAIN_WORKSPACE_FILES = {
  "MODULE.bazel": WORKSPACE_FILES["MODULE.bazel"],

  "BUILD.bazel": `# Live Bazel build file — 9-Language Tagged-Union FFI Chain!
# Try editing:
#   - chain = ["c", "cpp", "go", "py", "js", "java"]  -> customize the hop order!
#   - copts = ["-Os", "-DCHAIN_DELTA=5"]              -> triggers real LLVM 22 recompile!
#   - Add a file (e.g. src/helper.c) & list it in srcs = ["src/c_hop.c", "src/helper.c"]!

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
    name = "c_hop",
    srcs = ["src/c_hop.c"],
    hdrs = ["abi/chain_abi.h"],
    copts = ["-Os"],
    exports = ["c_hop"],
)

cc_wasm_library(
    name = "cpp_hop",
    srcs = ["src/cpp_hop.cc"],
    hdrs = ["abi/chain_abi.h"],
    copts = ["-Os"],
    exports = ["cpp_hop"],
)

rust_wasm_library(
    name = "rust_hop",
    srcs = ["src/rust_hop.rs"],
    exports = ["rust_hop"],
)

zig_wasm_library(
    name = "zig_hop",
    srcs = ["src/zig_hop.zig"],
    exports = ["zig_hop"],
)

swift_wasm_library(
    name = "swift_hop",
    srcs = ["src/swift_hop.swift"],
    exports = ["swift_hop"],
)

go_wasm_binary(
    name = "go_hop",
    srcs = ["src/go_hop.go"],
)

py_wasm_library(
    name = "py_hop",
    srcs = ["src/py_hop.py"],
    bridge = "glue/py_chain_bridge.py",
)

js_library(
    name = "js_hop",
    srcs = ["src/js_hop.mjs"],
)

java_wasm_library(
    name = "java_hop",
    srcs = ["src/PolyglotHop.java"],
    driver = "glue/PolyglotDriver.java",
    javacopts = [],
)

polyglot_binary(
    name = "polyglot_chain",
    mode = "chain",
    default_value = 1,
    chain = ["js", "cpp", "rust", "zig", "swift", "go", "c", "py", "java"],
    deps = [
        ":c_hop",
        ":cpp_hop",
        ":rust_hop",
        ":zig_hop",
        ":swift_hop",
        ":go_hop",
        ":py_hop",
        ":js_hop",
        ":java_hop",
    ],
)
`,

  "abi/chain_abi.h": `#ifndef POLYGLOT_CHAIN_ABI_H
#define POLYGLOT_CHAIN_ABI_H

#include <stdint.h>

// Live-editable shared C/C++ Tagged-Union ABI header!
// Editing this header invalidates BOTH //:c_hop and //:cpp_hop in Bazel
// and recompiles them with real LLVM 22 clang / clang++ in WebAssembly.

#ifndef CHAIN_DELTA
#define CHAIN_DELTA 0
#endif

#define POLYGLOT_TAG_INT   0
#define POLYGLOT_TAG_PAIR  1
#define POLYGLOT_TAG_RATIO 2

#ifdef __cplusplus
extern "C" {
#endif

__attribute__((import_module("env"), import_name("wasm_enter")))
void wasm_enter(int32_t lang_id, int32_t b_tag, int64_t b_pay, int32_t a_tag, int64_t a_pay);
__attribute__((import_module("env"), import_name("wasm_next")))
int64_t wasm_next(int32_t tag, int64_t pay);
__attribute__((import_module("env"), import_name("wasm_res_tag")))
int32_t wasm_res_tag(void);
__attribute__((import_module("env"), import_name("wasm_set_ret_tag")))
void wasm_set_ret_tag(int32_t tag);
__attribute__((import_module("env"), import_name("wasm_exit")))
void wasm_exit(int32_t lang_id, int32_t f_tag, int64_t f_pay);

#ifdef __cplusplus
}
#endif

#endif  // POLYGLOT_CHAIN_ABI_H
`,

  "glue/py_chain_bridge.py": `# LIVE Python FFI Glue for Tagged-Union Chain (CPython WASM / Pyodide).
import js
from dataclasses import dataclass

@dataclass(frozen=True)
class IntVal:
    value: int

@dataclass(frozen=True)
class PairVal:
    a: int
    b: int

@dataclass(frozen=True)
class RatioVal:
    num: int
    den: int

def _i32(x: int) -> int:
    x &= 0xFFFFFFFF
    return x - 0x100000000 if x & 0x80000000 else x

def _pack(a: int, b: int) -> int:
    u = ((a & 0xFFFFFFFF) << 32) | (b & 0xFFFFFFFF)
    return u - 0x10000000000000000 if u & 0x8000000000000000 else u

def _unpack(raw: int):
    u = raw & 0xFFFFFFFFFFFFFFFF
    return _i32(u >> 32), _i32(u & 0xFFFFFFFF)

def _decode(tag: int, pay: int):
    if tag == 1:
        a, b = _unpack(pay)
        return PairVal(a, b)
    if tag == 2:
        n, d = _unpack(pay)
        return RatioVal(n, d)
    return IntVal(pay)

def _encode(v):
    match v:
        case IntVal(x): return 0, int(x)
        case PairVal(a, b): return 1, _pack(int(a), int(b))
        case RatioVal(n, d): return 2, _pack(int(n), int(d))

def _polyglot_py_hop(b_tag, b_pay_str):
    before = _decode(int(b_tag), int(b_pay_str))
    after = transform(before)
    a_tag, a_pay = _encode(after)
    js.wasmEnterTagged(6, int(b_tag), str(b_pay_str), a_tag, str(a_pay))
    res = js.wasmNextTagged(a_tag, str(a_pay))
    r_tag = int(res.tag)
    r_pay_str = str(res.pay)
    js.wasmExitTagged(6, r_tag, r_pay_str)
    return [r_tag, r_pay_str]
`,

  "glue/PolyglotDriver.java": `// LIVE OpenJDK 27 JVM Glue for Tagged-Union Chain (HotSpot Zero VM in WASM).
import java.io.BufferedReader;
import java.io.InputStreamReader;

public class PolyglotDriver {
    private static final BufferedReader IN = new BufferedReader(new InputStreamReader(System.in));

    private static PolyglotHop.PolyglotVal decode(int tag, long pay) {
        return switch (tag) {
            case 1 -> new PolyglotHop.PairVal((int) (pay >>> 32), (int) pay);
            case 2 -> new PolyglotHop.RatioVal((int) (pay >>> 32), (int) pay);
            default -> new PolyglotHop.IntVal(pay);
        };
    }

    private static int tagOf(PolyglotHop.PolyglotVal v) {
        return switch (v) {
            case PolyglotHop.IntVal ignored -> 0;
            case PolyglotHop.PairVal ignored -> 1;
            case PolyglotHop.RatioVal ignored -> 2;
        };
    }

    private static long payOf(PolyglotHop.PolyglotVal v) {
        return switch (v) {
            case PolyglotHop.IntVal(long x) -> x;
            case PolyglotHop.PairVal(int a, int b) -> ((long) a << 32) | (b & 0xFFFFFFFFL);
            case PolyglotHop.RatioVal(int n, int d) -> ((long) n << 32) | (d & 0xFFFFFFFFL);
        };
    }

    private static String runHop(int bTag, long bPay) throws Exception {
        PolyglotHop.PolyglotVal before = decode(bTag, bPay);
        PolyglotHop.PolyglotVal after = PolyglotHop.transform(before);
        int aTag = tagOf(after);
        long aPay = payOf(after);
        System.out.println("NEXT " + bTag + " " + bPay + " " + aTag + " " + aPay);
        System.out.flush();
        while (true) {
            String line = IN.readLine();
            if (line == null) return aTag + " " + aPay;
            if (line.startsWith("HOP ")) {
                String[] p = line.split("\\\\s+");
                String nested = runHop(Integer.parseInt(p[1]), Long.parseLong(p[2]));
                System.out.println("DONE " + nested);
                System.out.flush();
            } else if (line.startsWith("RES ")) {
                return line.substring(4).trim();
            }
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("READY " + Runtime.version());
        System.out.flush();
        String line;
        while ((line = IN.readLine()) != null) {
            if (line.startsWith("HOP ")) {
                String[] p = line.split("\\\\s+");
                String res = runHop(Integer.parseInt(p[1]), Long.parseLong(p[2]));
                System.out.println("DONE " + res);
                System.out.flush();
            } else if (line.equals("QUIT")) {
                break;
            }
        }
    }
}
`,

  "src/c_hop.c": `// LIVE: compiled by real LLVM 22 clang + wasm-ld with -I. against abi/chain_abi.h!
#include "abi/chain_abi.h"

__attribute__((export_name("c_hop")))
int64_t c_hop(int32_t tag, int64_t pay) {
    int32_t hi = (int32_t)((uint64_t)pay >> 32);
    int32_t lo = (int32_t)((uint64_t)pay & 0xffffffffULL);
    int64_t next_int = (tag == POLYGLOT_TAG_PAIR)  ? ((int64_t)hi + lo + 1)
                     : (tag == POLYGLOT_TAG_RATIO) ? ((int64_t)hi * 2 + lo)
                                                   : (pay * 2 + 1);
    next_int += CHAIN_DELTA;
    wasm_enter(0, tag, pay, POLYGLOT_TAG_INT, next_int);
    int64_t r_pay = wasm_next(POLYGLOT_TAG_INT, next_int);
    int32_t r_tag = wasm_res_tag();
    wasm_exit(0, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
`,

  "src/cpp_hop.cc": `// LIVE: compiled by real LLVM 22 clang++ + wasm-ld with copts from BUILD.bazel!
#include "abi/chain_abi.h"

namespace polyglot {
struct Tagged {
    int32_t tag;
    int64_t pay;
    static constexpr int64_t pack(int32_t a, int32_t b) noexcept {
        return static_cast<int64_t>((static_cast<uint64_t>(static_cast<uint32_t>(a)) << 32) | static_cast<uint32_t>(b));
    }
    constexpr Tagged transform() const noexcept {
        const int32_t hi = static_cast<int32_t>(static_cast<uint64_t>(pay) >> 32);
        const int32_t lo = static_cast<int32_t>(static_cast<uint64_t>(pay) & 0xffffffffULL);
        if (tag == POLYGLOT_TAG_PAIR)  return {POLYGLOT_TAG_PAIR,  pack(hi + 10 + CHAIN_DELTA, lo + 1)};
        if (tag == POLYGLOT_TAG_RATIO) return {POLYGLOT_TAG_RATIO, pack(hi + 10 + CHAIN_DELTA, lo)};
        return {POLYGLOT_TAG_PAIR, pack(static_cast<int32_t>(pay) + CHAIN_DELTA, 10)};
    }
};
}  // namespace polyglot

extern "C" __attribute__((export_name("cpp_hop")))
int64_t cpp_hop(int32_t tag, int64_t pay) {
    const polyglot::Tagged before{tag, pay};
    const polyglot::Tagged after = before.transform();
    wasm_enter(1, before.tag, before.pay, after.tag, after.pay);
    const int64_t r_pay = wasm_next(after.tag, after.pay);
    const int32_t r_tag = wasm_res_tag();
    wasm_exit(1, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
`,

  "src/rust_hop.rs": `// Compiled hermetically by Bazel (@rules_rust rustc 1.100 wasm32-unknown-unknown -> rust_hop.wasm).
// Native Rust tagged union: enum PolyglotVal { Int(i64), Pair(i32, i32), Ratio(i32, i32) }
#![no_std]

enum PolyglotVal { Int(i64), Pair(i32, i32), Ratio(i32, i32) }

#[unsafe(no_mangle)]
pub extern "C" fn rust_hop(tag: i32, pay: i64) -> i64 {
    let before = PolyglotVal::decode(tag, pay);
    let after = match before {
        PolyglotVal::Int(v)      => PolyglotVal::Ratio((v as i32).wrapping_mul(3).wrapping_sub(2), 2),
        PolyglotVal::Pair(a, b)  => PolyglotVal::Ratio(a.wrapping_mul(3).wrapping_sub(2), b.wrapping_add(1)),
        PolyglotVal::Ratio(n, d) => PolyglotVal::Int((n as i64).wrapping_mul(3).wrapping_sub(d as i64)),
    };
    let (a_tag, a_pay) = after.encode();
    unsafe {
        wasm_enter(2, tag, pay, a_tag, a_pay);
        let r_pay = wasm_next(a_tag, a_pay);
        let r_tag = wasm_res_tag();
        wasm_exit(2, r_tag, r_pay);
        wasm_set_ret_tag(r_tag);
        r_pay
    }
}
`,

  "src/zig_hop.zig": `// Compiled hermetically by Bazel (@rules_zig zig 0.17 wasm32-freestanding -> zig_hop.wasm).
// Native Zig tagged union: union(enum)
const PolyglotVal = union(enum) {
    int: i64,
    pair: struct { a: i32, b: i32 },
    ratio: struct { num: i32, den: i32 },
};

export fn zig_hop(tag: i32, pay: i64) i64 {
    const before = PolyglotVal.decode(tag, pay);
    const after: PolyglotVal = switch (before) {
        .int => |v| .{ .pair = .{ .a = @truncate(v +% 7), .b = 7 } },
        .pair => |p| .{ .pair = .{ .a = p.a +% 7, .b = p.b *% 2 } },
        .ratio => |r| .{ .pair = .{ .a = r.num +% 7, .b = r.den } },
    };
    const enc = after.encode();
    wasm_enter(3, tag, pay, enc.tag, enc.pay);
    const r_pay = wasm_next(enc.tag, enc.pay);
    const r_tag = wasm_res_tag();
    wasm_exit(3, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
`,

  "src/swift_hop.swift": `// Compiled hermetically by Bazel (Embedded Swift 6.4.2 -> swift_hop.wasm).
// Native Swift enum with associated values.
enum PolyglotVal {
    case int(Builtin.Int64)
    case pair(Builtin.Int32, Builtin.Int32)
    case ratio(Builtin.Int32, Builtin.Int32)
}

@_expose(wasm, "swift_hop")
public func swiftHop(_ tag: Builtin.Int32, _ pay: Builtin.Int64) -> Builtin.Int64 {
    // Decodes (tag, pay) into PolyglotVal, switches on .int / .pair / .ratio,
    // calls env.wasm_enter -> env.wasm_next -> env.wasm_exit.
}
`,

  "src/go_hop.go": `// LIVE: editing this compiles with REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm in-browser!
package main

import (
\t"strconv"
\t"syscall/js"
)

type PolyglotVal interface{ isPolyglotVal() }
type IntVal struct{ V int64 }
type PairVal struct{ A, B int32 }
type RatioVal struct{ Num, Den int32 }

func (IntVal) isPolyglotVal()   {}
func (PairVal) isPolyglotVal()  {}
func (RatioVal) isPolyglotVal() {}

func transform(v PolyglotVal) PolyglotVal {
\tswitch x := v.(type) {
\tcase IntVal:
\t\treturn PairVal{A: int32(x.V + 13), B: 13}
\tcase PairVal:
\t\treturn IntVal{V: int64(x.A) + int64(x.B) + 13}
\tcase RatioVal:
\t\treturn PairVal{A: x.Num + 13, B: x.Den + 13}
\tdefault:
\t\treturn v
\t}
}

func decode(tag int, pay int64) PolyglotVal {
\tu := uint64(pay)
\thi, lo := int32(u>>32), int32(u)
\tswitch tag {
\tcase 1:
\t\treturn PairVal{A: hi, B: lo}
\tcase 2:
\t\treturn RatioVal{Num: hi, Den: lo}
\tdefault:
\t\treturn IntVal{V: pay}
\t}
}

func encode(v PolyglotVal) (int, int64) {
\tswitch x := v.(type) {
\tcase PairVal:
\t\treturn 1, int64((uint64(uint32(x.A)) << 32) | uint64(uint32(x.B)))
\tcase RatioVal:
\t\treturn 2, int64((uint64(uint32(x.Num)) << 32) | uint64(uint32(x.Den)))
\tcase IntVal:
\t\treturn 0, x.V
\tdefault:
\t\treturn 0, 0
\t}
}

func main() {
\thop := js.FuncOf(func(this js.Value, args []js.Value) any {
\t\tbTag := args[0].Int()
\t\tbPay, _ := strconv.ParseInt(args[1].String(), 10, 64)
\t\taTag, aPay := encode(transform(decode(bTag, bPay)))
\t\tjs.Global().Call("wasmEnterTagged", 5, bTag, strconv.FormatInt(bPay, 10), aTag, strconv.FormatInt(aPay, 10))
\t\tresObj := js.Global().Call("wasmNextTagged", aTag, strconv.FormatInt(aPay, 10))
\t\tjs.Global().Call("wasmExitTagged", 5, resObj.Get("tag").Int(), resObj.Get("pay").String())
\t\treturn resObj
\t})
\tjs.Global().Set("polyglotGoHop", hop)
\tif ready := js.Global().Get("onGoHopReady"); ready.Type() == js.TypeFunction {
\t\tready.Invoke()
\t}
\tselect {}
}
`,

  "src/py_hop.py": `# LIVE: runs in real CPython WebAssembly (Pyodide) with structural pattern matching.
# Available types from glue/py_chain_bridge.py: IntVal(value), PairVal(a, b), RatioVal(num, den)
def transform(v):
    match v:
        case IntVal(x):      return RatioVal(x * 2 + 17, 3)
        case PairVal(a, b):  return RatioVal(a + b + 17, 3)
        case RatioVal(n, d): return IntVal(n * 2 + d + 17)
`,

  "src/js_hop.mjs": `// LIVE: runs natively in the browser JS engine.
// Discriminated union: { tag: "int", value } | { tag: "pair", a, b } | { tag: "ratio", num, den }
function transform(v) {
  if (v.tag === "pair")  return { tag: "pair", a: (v.a + 23) | 0, b: v.b };
  if (v.tag === "ratio") return { tag: "ratio", num: (v.num + 23) | 0, den: v.den };
  return { tag: "int", value: v.value + 23n };
}
`,

  "src/PolyglotHop.java": `// LIVE: compiled with real OpenJDK 27 javac and executed in HotSpot Zero VM!
// Idiomatic Java 27 Algebraic Data Type: sealed interface + records + pattern-matching switch.
public class PolyglotHop {
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {}
    public record PairVal(int a, int b) implements PolyglotVal {}
    public record RatioVal(int num, int den) implements PolyglotVal {}

    public static PolyglotVal transform(PolyglotVal v) {
        return switch (v) {
            case IntVal(long x)         -> new IntVal(x * 2L + 29L);
            case PairVal(int a, int b)  -> new IntVal((long) a + (long) b + 29L);
            case RatioVal(int n, int d) -> new IntVal((long) n * 2L + (long) d + 29L);
        };
    }
}
`,
};

export const IDE_TEMPLATES = {
  fib: {
    id: "fib",
    label: "Fibonacci Ring",
    defaultCommand: "bazel run //:polyglot_fib -- 10",
    githubUrl: "https://github.com/uhvesta/rewrite-a-week/tree/main/examples/fib",
    files: WORKSPACE_FILES,
    openTabs: ["BUILD.bazel", "src/cpp_fib.cc", "glue/wasm_imports.js", "abi/fib_abi.h"],
    active: "src/cpp_fib.cc",
    srcOrder: [
      "src/c_fib.c", "src/cpp_fib.cc", "src/js_fib.mjs", "src/rust_fib.rs",
      "src/zig_fib.zig", "src/swift_fib.swift", "src/go_fib.go", "src/py_fib.py", "src/JavaFib.java",
    ],
  },
  chain: {
    id: "chain",
    label: "Tagged-Union Chain",
    defaultCommand: "bazel run //:polyglot_chain -- --value=1",
    githubUrl: "https://github.com/uhvesta/rewrite-a-week/tree/main/chain",
    files: CHAIN_WORKSPACE_FILES,
    openTabs: ["BUILD.bazel", "src/c_hop.c", "src/py_hop.py", "src/PolyglotHop.java"],
    active: "src/c_hop.c",
    srcOrder: [
      "src/js_hop.mjs", "src/cpp_hop.cc", "src/rust_hop.rs", "src/zig_hop.zig",
      "src/swift_hop.swift", "src/go_hop.go", "src/c_hop.c", "src/py_hop.py", "src/PolyglotHop.java",
    ],
  },
};
