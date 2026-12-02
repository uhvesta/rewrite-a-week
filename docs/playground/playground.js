// Polyglot 9-Language FFI Chain Playground — 100% Real Toolchains in WebAssembly.
// Built in the style of uhvesta/go-borrow for MkDocs Material + GitHub Pages.
import { EditorView, basicSetup } from "https://esm.sh/codemirror@6.0.2?deps=@codemirror/autocomplete@6.20.4,@codemirror/commands@6.11.2,@codemirror/language@6.13.1,@codemirror/lint@6.9.8,@codemirror/search@6.7.3,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { EditorState, Compartment, RangeSetBuilder } from "https://esm.sh/@codemirror/state@6.7.6?deps=@marijn/find-cluster-break@1.0.4";
import { keymap, Decoration, ViewPlugin, WidgetType } from "https://esm.sh/@codemirror/view@6.44.2?deps=@codemirror/state@6.7.6,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { indentWithTab } from "https://esm.sh/@codemirror/commands@6.11.2?deps=@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { javascript } from "https://esm.sh/@codemirror/lang-javascript@6.2.4?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { python } from "https://esm.sh/@codemirror/lang-python@6.2.1?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { go } from "https://esm.sh/@codemirror/lang-go@6.0.1?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { cpp } from "https://esm.sh/@codemirror/lang-cpp@6.0.3?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { rust } from "https://esm.sh/@codemirror/lang-rust@6.0.2?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { java } from "https://esm.sh/@codemirror/lang-java@6.0.2?deps=@codemirror/autocomplete@6.20.4,@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { oneDark } from "https://esm.sh/@codemirror/theme-one-dark@6.1.3?deps=@codemirror/language@6.13.1,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";

const asset = (name) => new URL(name, import.meta.url).href;

// Register COOP/COEP Service Worker on the playground so SharedArrayBuffer works
// for real OpenJDK 27 (uhvesta/browser-jvm) pthreads + Atomics.wait FFI handoff.
async function ensureCrossOriginIsolation() {
  if (self.crossOriginIsolated) return true;
  if (!("serviceWorker" in navigator)) return false;
  try {
    const reg = await navigator.serviceWorker.register(asset("sw.js"), { scope: new URL(".", import.meta.url).pathname });
    if (reg.installing || reg.waiting) {
      const sw = reg.installing || reg.waiting;
      await new Promise((resolve) => {
        sw.addEventListener("statechange", () => {
          if (sw.state === "activated") resolve();
        });
      });
    }
    if (!self.crossOriginIsolated && !sessionStorage.getItem("pg_sw_reloaded")) {
      sessionStorage.setItem("pg_sw_reloaded", "1");
      location.reload();
      return false;
    }
  } catch (err) {
    console.warn("Service worker registration skipped:", err);
  }
  return self.crossOriginIsolated;
}

const LANGUAGES = [
  { id: 0, key: "c",          name: "C",          short: "C",     editable: true,  badge: "Live · LLVM 22 clang + wasm-ld",  color: "#555555", cmLang: cpp },
  { id: 1, key: "cpp",        name: "C++",        short: "C++",   editable: true,  badge: "Live · LLVM 22 clang++ + wasm-ld", color: "#f34b7d", cmLang: cpp },
  { id: 2, key: "rust",       name: "Rust",       short: "Rust",  editable: false, badge: "WASM · rustc 1.100",              color: "#dea584", cmLang: rust },
  { id: 3, key: "zig",        name: "Zig",        short: "Zig",   editable: false, badge: "WASM · zig 0.17",                 color: "#ec915c", cmLang: cpp },
  { id: 4, key: "swift",      name: "Swift",      short: "Swift", editable: false, badge: "WASM · Embedded Swift 6.4",       color: "#f05138", cmLang: cpp },
  { id: 5, key: "go",         name: "Go",         short: "Go",    editable: true,  badge: "Live · Go 1.27 compile+link WASM", color: "#00add8", cmLang: go },
  { id: 6, key: "python",     name: "Python",     short: "Py",    editable: true,  badge: "Live · CPython WASM (Pyodide)",   color: "#3572a5", cmLang: python },
  { id: 7, key: "javascript", name: "JavaScript", short: "JS",    editable: true,  badge: "Live · Browser JS",               color: "#f1e05a", cmLang: javascript },
  { id: 8, key: "java",       name: "Java",       short: "Java",  editable: true,  badge: "Live · OpenJDK 27 (browser-jvm)", color: "#b07219", cmLang: java },
];

const LANG_BY_ID = Object.fromEntries(LANGUAGES.map((l) => [l.id, l]));
const LANG_BY_KEY = Object.fromEntries(LANGUAGES.map((l) => [l.key, l]));

// Ring order for 9-language direct mutual-recursive Fibonacci:
// C -> C++ -> JavaScript -> Rust -> Zig -> Swift -> Go -> Python -> Java -> C
const FIB_RING = [
  { fibId: 0, uiId: 0, key: "c",          fn: "c_fib",       calls: "cpp_fib" },
  { fibId: 1, uiId: 1, key: "cpp",        fn: "cpp_fib",     calls: "js_fib" },
  { fibId: 2, uiId: 7, key: "javascript", fn: "js_fib",      calls: "rust_fib" },
  { fibId: 3, uiId: 2, key: "rust",       fn: "rust_fib",    calls: "zig_fib" },
  { fibId: 4, uiId: 3, key: "zig",        fn: "zig_fib",     calls: "swift_fib" },
  { fibId: 5, uiId: 4, key: "swift",      fn: "swift_fib",   calls: "go_fib" },
  { fibId: 6, uiId: 5, key: "go",         fn: "go_fib",      calls: "py_fib" },
  { fibId: 7, uiId: 6, key: "python",     fn: "py_fib",      calls: "JavaFib.fib" },
  { fibId: 8, uiId: 8, key: "java",       fn: "JavaFib.fib", calls: "c_fib" },
];

const FIB_DEFAULT_SOURCES = {
  c: `// 1. C -> directly calls C++'s cpp_fib(n)
// Live-editable! Editing this compiles with REAL LLVM 22 clang + wasm-ld.
#include <stdint.h>

typedef struct { int32_t value; int32_t calls; } FibResult;

static inline uint64_t pack(FibResult r) {
    return ((uint64_t)(uint32_t)r.calls << 32) | (uint64_t)(uint32_t)r.value;
}
static inline FibResult unpack(uint64_t bits) {
    FibResult r = { (int32_t)(uint32_t)bits, (int32_t)(uint32_t)(bits >> 32) };
    return r;
}

extern uint64_t cpp_fib(int32_t n);
extern void fib_enter(int32_t lang_id, int32_t n);
extern void fib_exit(int32_t lang_id, int32_t n, int32_t value);

uint64_t c_fib(int32_t n) {
    fib_enter(0, n);
    FibResult res;
    if (n <= 1) {
        res = (FibResult){ n, 1 };
    } else {
        FibResult a = unpack(cpp_fib(n - 1));
        FibResult b = unpack(cpp_fib(n - 2));
        res = (FibResult){ a.value + b.value, a.calls + b.calls + 1 };
    }
    fib_exit(0, n, res.value);
    return pack(res);
}
`,
  cpp: `// 2. C++ -> DIRECTLY calls JavaScript's js_fib(n)!
// Live-editable! Editing this compiles with REAL LLVM 22 clang++ + wasm-ld.
#include <stdint.h>

struct FibResult { int32_t value; int32_t calls; };

static inline uint64_t pack(FibResult r) {
    return (static_cast<uint64_t>(static_cast<uint32_t>(r.calls)) << 32) |
           static_cast<uint64_t>(static_cast<uint32_t>(r.value));
}
static inline FibResult unpack(uint64_t bits) {
    return FibResult{
        static_cast<int32_t>(static_cast<uint32_t>(bits)),
        static_cast<int32_t>(static_cast<uint32_t>(bits >> 32)),
    };
}

extern "C" uint64_t js_fib(int32_t n); // Direct C++ -> JavaScript call!
extern "C" void fib_enter(int32_t lang_id, int32_t n);
extern "C" void fib_exit(int32_t lang_id, int32_t n, int32_t value);

extern "C" uint64_t cpp_fib(int32_t n) {
    fib_enter(1, n);
    FibResult res;
    if (n <= 1) {
        res = FibResult{n, 1};
    } else {
        FibResult a = unpack(js_fib(n - 1));
        FibResult b = unpack(js_fib(n - 2));
        res = FibResult{a.value + b.value, a.calls + b.calls + 1};
    }
    fib_exit(1, n, res.value);
    return pack(res);
}
`,
  javascript: `// 3. JavaScript -> called directly BY C++ (cpp_fib), directly calls Rust (rust_fib)!
// Live-editable! Runs natively in your browser JS engine.
function js_fib(n) {
  if (n <= 1) return { value: n, calls: 1 };
  const a = rust_fib(n - 1);
  const b = rust_fib(n - 2);
  return { value: a.value + b.value, calls: a.calls + b.calls + 1 };
}
`,
  rust: `// 4. Rust -> directly calls Zig's zig_fib(n) (compiled by Bazel @rules_rust wasm32)
#[derive(Copy, Clone)]
struct FibResult { value: i32, calls: i32 }

enum FibExpr {
    Base(i32),
    Sum(FibResult, FibResult),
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
  zig: `// 5. Zig -> directly calls Swift's swift_fib(n) (compiled by Bazel @rules_zig wasm32)
const FibResult = struct { value: i32, calls: i32 };

const FibNode = union(enum) {
    base: i32,
    sum: struct { a: FibResult, b: FibResult },
};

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
  swift: `// 6. Embedded Swift 6.4.2 -> directly calls Go's go_fib(n) (compiled by Bazel swiftc wasm32)
@_extern(wasm, module: "env", name: "go_fib")
func go_fib(_ n: Builtin.Int32) -> Builtin.Int64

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
  go: `// 7. Go -> directly calls Python's py_fib(n)!
// Live-editable! Editing this compiles with REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm.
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
  python: `# 8. Python -> directly calls Java's JavaFib.fib(n) in OpenJDK 27!
# Live-editable! Runs in real CPython WebAssembly (Pyodide).
# Available: @dataclass class FibResult(value: int, calls: int) and java_fib(n) -> FibResult
def py_fib(n: int) -> FibResult:
    if n <= 1:
        return FibResult(n, 1)
    a = java_fib(n - 1)
    b = java_fib(n - 2)
    return FibResult(a.value + b.value, a.calls + b.calls + 1)
`,
  java: `// 9. Java (OpenJDK 27 HotSpot Zero VM) -> directly calls C's c_fib(n), closing the 9-language ring!
// Live-editable! Compiled with real OpenJDK 27 javac in WebAssembly.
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

const DEFAULT_SOURCES = {
  javascript: `// Live-editable! Discriminated union: { tag: "int", value } | { tag: "pair", a, b } | { tag: "ratio", num, den }
function transform(v) {
  if (v.tag === "pair")  return { tag: "pair", a: (v.a + 23) | 0, b: v.b };
  if (v.tag === "ratio") return { tag: "ratio", num: (v.num + 23) | 0, den: v.den };
  return { tag: "int", value: v.value + 23n };
}
`,
  python: `# Live-editable! Runs in real CPython WebAssembly (Pyodide) with structural pattern matching.
# Available types: IntVal(value), PairVal(a, b), RatioVal(num, den)
def transform(v):
    match v:
        case IntVal(x):      return RatioVal(x * 2 + 17, 3)
        case PairVal(a, b):  return RatioVal(a + b + 17, 3)
        case RatioVal(n, d): return IntVal(n * 2 + d + 17)
`,
  go: `// Live-editable! Editing this compiles with REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm!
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
  c: `// Live-editable! Editing this compiles with REAL LLVM 22 clang + wasm-ld (@yowasp/clang)!
#include <stdint.h>

__attribute__((import_module("env"), import_name("wasm_enter")))
extern void wasm_enter(int32_t lang_id, int32_t b_tag, int64_t b_pay, int32_t a_tag, int64_t a_pay);
__attribute__((import_module("env"), import_name("wasm_next")))
extern int64_t wasm_next(int32_t tag, int64_t pay);
__attribute__((import_module("env"), import_name("wasm_res_tag")))
extern int32_t wasm_res_tag(void);
__attribute__((import_module("env"), import_name("wasm_set_ret_tag")))
extern void wasm_set_ret_tag(int32_t tag);
__attribute__((import_module("env"), import_name("wasm_exit")))
extern void wasm_exit(int32_t lang_id, int32_t f_tag, int64_t f_pay);

__attribute__((export_name("c_hop")))
int64_t c_hop(int32_t tag, int64_t pay) {
    int32_t hi = (int32_t)((uint64_t)pay >> 32);
    int32_t lo = (int32_t)((uint64_t)pay & 0xffffffffULL);
    int64_t next_int = (tag == 1) ? ((int64_t)hi + lo + 1)
                     : (tag == 2) ? ((int64_t)hi * 2 + lo)
                                  : (pay * 2 + 1);
    wasm_enter(0, tag, pay, 0, next_int);
    int64_t r_pay = wasm_next(0, next_int);
    int32_t r_tag = wasm_res_tag();
    wasm_exit(0, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
`,
  cpp: `// Live-editable! Editing this compiles with REAL LLVM 22 clang++ + wasm-ld (@yowasp/clang)!
#include <stdint.h>

extern "C" {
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
}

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
        if (tag == 1) return {1, pack(hi + 10, lo + 1)};
        if (tag == 2) return {2, pack(hi + 10, lo)};
        return {1, pack(static_cast<int32_t>(pay), 10)};
    }
};
}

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
  rust: `// Compiled hermetically by Bazel (@rules_rust rustc 1.100 wasm32-unknown-unknown -> rust_hop.wasm).
// Native Rust tagged union (enum PolyglotVal { Int(i64), Pair(i32, i32), Ratio(i32, i32) })!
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
  zig: `// Compiled hermetically by Bazel (@rules_zig zig 0.17 wasm32-freestanding -> zig_hop.wasm).
// Native Zig tagged union (union(enum))!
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
  swift: `// Compiled hermetically by Bazel (Embedded Swift 6.4.2 -> swift_hop.wasm).
// Native Swift enum with associated values!
enum PolyglotVal {
    case int(Builtin.Int64)
    case pair(Builtin.Int32, Builtin.Int32)
    case ratio(Builtin.Int32, Builtin.Int32)
}

@_expose(wasm, "swift_hop")
public func swiftHop(_ tag: Builtin.Int32, _ pay: Builtin.Int64) -> Builtin.Int64 {
    // Decodes (tag, pay) into PolyglotVal, switches on .int / .pair / .ratio,
    // calls env.wasm_enter -> env.wasm_next -> env.wasm_exit.
    ...
}
`,
  java: `// Live-editable! Compiled by REAL OpenJDK 27 javac and executed on HotSpot Zero VM (uhvesta/browser-jvm)!
// Idiomatic Java 27 Algebraic Data Type: sealed interface + records + pattern-matching switch.
public class PolyglotHop {
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {}
    public record PairVal(int a, int b) implements PolyglotVal {}
    public record RatioVal(int num, int den) implements PolyglotVal {}

    public static PolyglotVal transform(PolyglotVal v) {
        return switch (v) {
            case IntVal(long x)       -> new IntVal(x * 2L + 29L);
            case PairVal(int a, int b) -> new IntVal((long) a + (long) b + 29L);
            case RatioVal(int n, int d) -> new IntVal((long) n * 2L + (long) d + 29L);
        };
    }
}
`,
};

const PRESETS = [
  {
    title: "All 9 Languages · Forward (9 hops, incl. real OpenJDK 27 + CPython + Go)",
    chain: [7, 1, 2, 3, 4, 5, 0, 6, 8],
    value: "1",
  },
  {
    title: "All 9 Languages · Reverse (Java → ... → JS, 9 hops)",
    chain: [8, 6, 0, 5, 4, 3, 2, 1, 7],
    value: "3",
  },
  {
    title: "Double Cycle · All 9 Twice (18 simultaneous stack frames)",
    chain: [7, 0, 8, 2, 6, 3, 5, 4, 1, 8, 7, 6, 5, 2, 4, 3, 1, 0],
    value: "2",
  },
  {
    title: "Triple Cycle · All 9 × 3 (27 simultaneous stack frames!)",
    chain: [0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 7, 6, 5, 4, 3, 2, 1, 0, 2, 5, 8, 7, 6, 4, 3, 1, 0],
    value: "1",
  },
  {
    title: "Instant Freestanding WASM 6 (JS → C → C++ → Rust → Zig → Swift, <2 KB!)",
    chain: [7, 0, 1, 2, 3, 4],
    value: "1",
  },
  {
    title: "All 6 Live-Editable Toolchains (JS → C → C++ → Go → Python → Java)",
    chain: [7, 0, 1, 5, 6, 8],
    value: "5",
  },
];

// Coordinates worker.js (C/C++/Rust/Zig/Swift/Go/Python/JS) and jvm_worker.js (real OpenJDK 27).
const runner = {
  worker: null,
  jvmWorker: null,
  attached: false,
  nextId: 1,
  handlers: new Map(),

  async ensureWorkers() {
    if (!this.worker) {
      this.worker = new Worker(asset("worker.js"));
      this.worker.onmessage = (e) => {
        if (e.data.type === "jvm_attached") return;
        const h = this.handlers.get(e.data.id);
        if (h) h(e.data);
      };
      this.worker.onerror = (e) => {
        for (const h of this.handlers.values()) h({ type: "error", message: e.message || "Worker failed to start" });
        this.kill();
      };
    }
  },

  async ensureJvmAttached(javaSource, javaFibSource, id, onMessage) {
    if (!self.crossOriginIsolated) {
      throw new Error(
        "Real OpenJDK 27 (browser-jvm) requires SharedArrayBuffer (cross-origin isolation). " +
        "Please reload this page once so the playground service worker can activate."
      );
    }
    if (!this.jvmWorker) {
      this.jvmWorker = new Worker(asset("jvm_worker.js"));
      const sab = new SharedArrayBuffer(4096);
      const chan = new MessageChannel();

      const waitAttach = Promise.all([
        new Promise((res) => {
          const prev = this.jvmWorker.onmessage;
          this.jvmWorker.onmessage = (e) => {
            if (e.data.type === "attached") { this.jvmWorker.onmessage = prev; res(); }
          };
        }),
        new Promise((res) => {
          const onMsg = (e) => {
            if (e.data.type === "jvm_attached") { this.worker.removeEventListener("message", onMsg); res(); }
          };
          this.worker.addEventListener("message", onMsg);
        }),
      ]);

      this.jvmWorker.postMessage({ type: "attach", port: chan.port1, sab }, [chan.port1]);
      this.worker.postMessage({ type: "attach_jvm", port: chan.port2, sab }, [chan.port2]);
      await waitAttach;
    }

    // Compile PolyglotHop.java + JavaFib.java with real OpenJDK 27 javac and boot HotSpot Zero VM
    return new Promise((resolve, reject) => {
      const onMsg = (e) => {
        const m = e.data;
        if (m.id !== id) return;
        if (m.type === "status") {
          onMessage(m);
        } else if (m.type === "prepared") {
          this.jvmWorker.removeEventListener("message", onMsg);
          resolve(m);
        } else if (m.type === "prepare_error") {
          this.jvmWorker.removeEventListener("message", onMsg);
          reject(new Error(m.message));
        }
      };
      this.jvmWorker.addEventListener("message", onMsg);
      this.jvmWorker.postMessage({ type: "prepare", id, javaSource, javaFibSource });
    });
  },

  start(payload, onMessage) {
    const id = this.nextId++;
    (async () => {
      try {
        await this.ensureWorkers();
        let jvmBuildMs = 0;
        const needsJava = payload.mode === "fib" ? payload.n >= 9 : payload.chain.includes(8);
        if (needsJava) {
          const prep = await this.ensureJvmAttached(
            payload.javaHopSource,
            payload.javaFibSource,
            id,
            onMessage
          );
          jvmBuildMs = prep.buildMs || 0;
        }
        this.handlers.set(id, (msg) => {
          if (msg.type === "done" || msg.type === "done_fib") {
            msg.buildMs = (msg.buildMs || 0) + jvmBuildMs;
            this.handlers.delete(id);
          } else if (msg.type === "error") {
            this.handlers.delete(id);
          }
          onMessage(msg);
        });
        this.worker.postMessage({ type: payload.mode === "fib" ? "run_fib" : "run", id, ...payload });
      } catch (err) {
        onMessage({ type: "error", message: String((err && err.message) || err) });
      }
    })();
    return id;
  },

  kill() {
    if (this.worker) this.worker.terminate();
    if (this.jvmWorker) this.jvmWorker.terminate();
    this.worker = null;
    this.jvmWorker = null;
    this.handlers.clear();
  },
};

function isDark() {
  return document.body.getAttribute("data-md-color-scheme") === "slate";
}

function encodeState(obj) {
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(obj))));
}

function decodeState(s) {
  try {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))));
  } catch {
    return null;
  }
}

const FFI_CALL_RULES = [
  { re: /\bcpp_fib\s*\([^)\n]*\)/g,                     targetKey: "cpp",        label: "↗ C++" },
  { re: /\bjs_fib\s*\([^)\n]*\)/g,                      targetKey: "javascript", label: "↗ JS" },
  { re: /\brust_fib\s*\([^)\n]*\)/g,                    targetKey: "rust",       label: "↗ Rust" },
  { re: /\bzig_fib\s*\([^)\n]*\)/g,                     targetKey: "zig",        label: "↗ Zig" },
  { re: /\bswift_fib\s*\([^)\n]*\)/g,                   targetKey: "swift",      label: "↗ Swift" },
  { re: /\bgo_fib\s*\([^)\n]*\)/g,                      targetKey: "go",         label: "↗ Go" },
  { re: /js\.Global\(\)\.Call\("wasmPyFib"[^)\n]*\)/g,  targetKey: "python",     label: "↗ Python" },
  { re: /\bjava_fib\s*\([^)\n]*\)/g,                    targetKey: "java",       label: "↗ Java" },
  { re: /PolyglotDriver\.callCFib\s*\([^)\n]*\)/g,      targetKey: "c",          label: "↗ C" },
  { re: /\bwasm_next\s*\([^)\n]*\)/g,                   targetKey: null,         label: "↗ Next Lang" },
  { re: /js\.Global\(\)\.Call\("wasmNextTagged"[^)\n]*\)/g, targetKey: null,     label: "↗ Next Lang" },
];

class CallsitePillWidget extends WidgetType {
  constructor(label, color, targetKey) {
    super();
    this.label = label;
    this.color = color;
    this.targetKey = targetKey;
  }
  eq(other) {
    return other.label === this.label && other.color === this.color && other.targetKey === this.targetKey;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "pg-callsite-pill";
    el.textContent = this.label;
    el.style.setProperty("--call-color", this.color);
    if (this.targetKey) {
      el.dataset.jumpTarget = this.targetKey;
      el.title = `Cross-language FFI call into ${LANG_BY_KEY[this.targetKey].name} — click to jump to its code`;
    } else {
      el.title = "Cross-language FFI call into the next language in the chain";
    }
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

function buildCallsiteDecorations(view, getActiveTab) {
  const curTab = getActiveTab();
  const hits = [];
  for (const { from, to } of view.visibleRanges) {
    const startLine = view.state.doc.lineAt(from).number;
    const endLine = view.state.doc.lineAt(to).number;
    for (let ln = startLine; ln <= endLine; ln++) {
      const line = view.state.doc.line(ln);
      const text = line.text;
      const trimmed = text.trimStart();
      // Skip comments and extern/function declarations — underline ONLY real call sites!
      if (
        trimmed.startsWith("//") ||
        trimmed.startsWith("#") ||
        trimmed.startsWith("/*") ||
        trimmed.startsWith("*") ||
        trimmed.startsWith("extern ") ||
        trimmed.startsWith("func ") ||
        trimmed.startsWith("fn ") ||
        trimmed.startsWith("pub ") ||
        trimmed.startsWith("export ") ||
        trimmed.startsWith("function ") ||
        trimmed.startsWith("def ") ||
        trimmed.startsWith("@_")
      ) {
        continue;
      }
      for (const rule of FFI_CALL_RULES) {
        if (rule.targetKey && rule.targetKey === curTab) continue;
        rule.re.lastIndex = 0;
        let m;
        while ((m = rule.re.exec(text)) !== null) {
          const before = text.slice(0, m.index);
          // Skip C/C++ function definitions like "uint64_t c_fib(int32_t n) {"
          if (/\b(?:uint64_t|int64_t|int32_t|void|FibResult)\s+$/.test(before)) continue;
          // Skip comments after // on the same line
          const commentIdx = text.indexOf("//");
          if (commentIdx !== -1 && m.index >= commentIdx) continue;
          hits.push({
            from: line.from + m.index,
            to: line.from + m.index + m[0].length,
            rule,
          });
        }
      }
    }
  }
  hits.sort((a, b) => a.from - b.from || a.to - b.to);

  const builder = new RangeSetBuilder();
  let lastEnd = -1;
  for (const h of hits) {
    if (h.from < lastEnd) continue;
    lastEnd = h.to;
    const color = h.rule.targetKey ? LANG_BY_KEY[h.rule.targetKey].color : "#7c4dff";
    const attrs = {
      class: "pg-callsite",
      style: `--call-color:${color}`,
      title: h.rule.targetKey
        ? `Cross-language FFI call into ${LANG_BY_KEY[h.rule.targetKey].name} — click to jump to callee`
        : "Cross-language FFI call into next language in the chain",
    };
    if (h.rule.targetKey) attrs["data-jump-target"] = h.rule.targetKey;
    builder.add(h.from, h.to, Decoration.mark({ attributes: attrs }));
    builder.add(h.to, h.to, Decoration.widget({
      widget: new CallsitePillWidget(h.rule.label, color, h.rule.targetKey),
      side: 1,
    }));
  }
  return builder.finish();
}

function makeCallsitePlugin(getActiveTab) {
  return ViewPlugin.fromClass(
    class {
      constructor(view) {
        this.decorations = buildCallsiteDecorations(view, getActiveTab);
      }
      update(update) {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildCallsiteDecorations(update.view, getActiveTab);
        }
      }
    },
    { decorations: (v) => v.decorations }
  );
}

const GITHUB_REPO = "https://github.com/uhvesta/rewrite-a-week";

const WORKSPACE_TEMPLATES = {
  fib: {
    id: "fib",
    title: "Fibonacci Ring",
    subtitle: "9-Lang Direct Recursion · C → C++ → JS → … → Java ↺ C",
    folder: "examples/fib",
    wasmFolder: "wasm",
    langFiles: [
      { key: "c",          name: "c_fib.c",         repoPath: "examples/fib/c_fib.c",        edge: "→ C++" },
      { key: "cpp",        name: "cpp_fib.cc",      repoPath: "examples/fib/cpp_fib.cc",     edge: "→ JS" },
      { key: "javascript", name: "js_fib.mjs",      repoPath: "examples/fib/run_fib.mjs",    edge: "→ Rust" },
      { key: "rust",       name: "rust_fib.rs",     repoPath: "examples/fib/rust_fib.rs",    edge: "→ Zig" },
      { key: "zig",        name: "zig_fib.zig",     repoPath: "examples/fib/zig_fib.zig",    edge: "→ Swift" },
      { key: "swift",      name: "swift_fib.swift", repoPath: "examples/fib/swift_fib.swift",edge: "→ Go" },
      { key: "go",         name: "go/go_fib.go",    repoPath: "examples/fib/go/go_fib.go",   edge: "→ Py" },
      { key: "python",     name: "py_fib.py",       repoPath: "examples/fib/py_fib.py",      edge: "→ Java" },
      { key: "java",       name: "JavaFib.java",    repoPath: "examples/fib/JavaFib.java",   edge: "↺ C" },
    ],
    glueFiles: [
      { name: "fib_abi.h",      repoPath: "examples/fib/fib_abi.h",      desc: "Shared FibResult ABI",   cmLang: cpp,  color: "#607d8b" },
      { name: "js_napi.cc",     repoPath: "examples/fib/js_napi.cc",     desc: "C++ → JS N-API bridge",  cmLang: cpp,  color: "#f1e05a" },
      { name: "go_bridge.c",    repoPath: "examples/fib/go_bridge.c",    desc: "Swift → Go c-shared",    cmLang: cpp,  color: "#00add8" },
      { name: "py_bridge.c",    repoPath: "examples/fib/py_bridge.c",    desc: "Go → CPython GIL",       cmLang: cpp,  color: "#3572a5" },
      { name: "java_bridge.c",  repoPath: "examples/fib/java_bridge.c",  desc: "Py → OpenJDK JNI",       cmLang: cpp,  color: "#b07219" },
      { name: "fib_trace.rs",   repoPath: "examples/fib/fib_trace.rs",   desc: "Rust call-tree tracer",  cmLang: rust, color: "#dea584" },
      { name: "BUILD.bazel",    repoPath: "examples/fib/BUILD.bazel",    desc: "9-toolchain Bazel",      cmLang: python, color: "#43a047" },
      { name: "go/BUILD.bazel", repoPath: "examples/fib/go/BUILD.bazel", desc: "Go c-shared target",     cmLang: python, color: "#43a047" },
    ],
  },
  chain: {
    id: "chain",
    title: "Tagged-Union Chain",
    subtitle: "Any Order · Int | Pair | Ratio ADT · 9x9 Matrix",
    folder: "chain",
    wasmFolder: "wasm",
    langFiles: [
      { key: "javascript", name: "run_chain.mjs",   repoPath: "chain/run_chain.mjs",   edge: "ADT" },
      { key: "c",          name: "c_part.c",        repoPath: "chain/c_part.c",        edge: "ADT" },
      { key: "cpp",        name: "cpp_part.cc",     repoPath: "chain/cpp_part.cc",     edge: "variant" },
      { key: "rust",       name: "rust_part.rs",    repoPath: "chain/rust_part.rs",    edge: "enum" },
      { key: "zig",        name: "zig_part.zig",    repoPath: "chain/zig_part.zig",    edge: "union" },
      { key: "swift",      name: "swift_part.swift",repoPath: "chain/swift_part.swift",edge: "enum" },
      { key: "go",         name: "go/go_part.go",   repoPath: "chain/go/go_part.go",   edge: "sealed" },
      { key: "python",     name: "polyglot_py.py",  repoPath: "chain/polyglot_py.py",  edge: "match" },
      { key: "java",       name: "PolyglotHop.java",repoPath: "chain/PolyglotHop.java",edge: "record" },
    ],
    glueFiles: [
      { name: "polyglot_abi.h", repoPath: "chain/polyglot_abi.h",  desc: "16-byte tagged union",  cmLang: cpp,  color: "#607d8b" },
      { name: "dispatcher.rs",  repoPath: "chain/dispatcher.rs",   desc: "Rust FFI dispatcher",   cmLang: rust, color: "#dea584" },
      { name: "js_napi.cc",     repoPath: "chain/js_napi.cc",      desc: "Node.js N-API addon",   cmLang: cpp,  color: "#f1e05a" },
      { name: "go_bridge.c",    repoPath: "chain/go_bridge.c",     desc: "Go c-shared loader",    cmLang: cpp,  color: "#00add8" },
      { name: "python_bridge.c",repoPath: "chain/python_bridge.c", desc: "CPython GIL bridge",    cmLang: cpp,  color: "#3572a5" },
      { name: "java_bridge.c",  repoPath: "chain/java_bridge.c",   desc: "OpenJDK JNI bridge",    cmLang: cpp,  color: "#b07219" },
      { name: "BUILD.bazel",    repoPath: "chain/BUILD.bazel",     desc: "9-toolchain Bazel",     cmLang: python, color: "#43a047" },
      { name: "go/BUILD.bazel", repoPath: "chain/go/BUILD.bazel",  desc: "Go c-shared target",    cmLang: python, color: "#43a047" },
    ],
  },
};

let repoFilesCache = null;
async function loadRepoFiles() {
  if (repoFilesCache) return repoFilesCache;
  try {
    const resp = await fetch(asset("repo_files.json"));
    repoFilesCache = resp.ok ? await resp.json() : {};
  } catch {
    repoFilesCache = {};
  }
  return repoFilesCache;
}

function mount(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = "1";

  ensureCrossOriginIsolation();

  let appMode = "fib"; // "fib" (default) | "chain"
  let chain = [...PRESETS[0].chain];
  let activeFile = { kind: "lang", key: "cpp" }; // Start on cpp_fib.cc so C++ -> js_fib() is front and center!
  const chainSources = { ...DEFAULT_SOURCES };
  const fibSources = { ...FIB_DEFAULT_SOURCES };
  let repoFiles = {};
  let runningId = null;

  const activeTemplate = () => WORKSPACE_TEMPLATES[appMode];
  const activeSources = () => (appMode === "fib" ? fibSources : chainSources);
  const activeDefaults = () => (appMode === "fib" ? FIB_DEFAULT_SOURCES : DEFAULT_SOURCES);

  root.innerHTML = `
    <div class="pg-workspace-top">
      <div class="pg-template-strip" role="tablist" aria-label="Workspace template">
        <span class="pg-strip-label">Templates</span>
        <button type="button" class="pg-mode-btn is-active" data-mode="fib">
          <span class="pg-mode-title">Fibonacci Ring</span>
          <span class="pg-mode-sub">9-Lang Direct Recursion · C++ calls JS</span>
        </button>
        <button type="button" class="pg-mode-btn" data-mode="chain">
          <span class="pg-mode-title">Tagged-Union Chain</span>
          <span class="pg-mode-sub">Any Order · Int | Pair | Ratio ADT</span>
        </button>
      </div>
      <div class="pg-gh-links">
        <a class="pg-gh-pill pg-gh-folder" href="${GITHUB_REPO}/tree/main/examples/fib" target="_blank" rel="noopener">
          GitHub: <code>examples/fib/</code> ↗
        </a>
        <a class="pg-gh-pill" href="${GITHUB_REPO}/tree/main/wasm" target="_blank" rel="noopener">
          <code>wasm/</code> ↗
        </a>
      </div>
    </div>

    <div class="pg-toolbar pg-toolbar--fib">
      <label class="pg-field">Compute <code>c_fib(n)</code>
        <input type="number" class="pg-fib-n" value="10" min="0" max="50" aria-label="Fibonacci n">
      </label>
      <div class="pg-fib-presets">
        <button type="button" class="pg-fib-quick" data-n="5">n=5 (5)</button>
        <button type="button" class="pg-fib-quick" data-n="8">n=8 (21 · fast)</button>
        <button type="button" class="pg-fib-quick" data-n="9">n=9 (34 · 9 langs)</button>
        <button type="button" class="pg-fib-quick is-active" data-n="10">n=10 (55 · Java→C!)</button>
      </div>
      <span class="pg-spacer"></span>
      <button type="button" class="md-button md-button--primary pg-runbtn" title="Shift+Ctrl/Cmd+Enter">Run c_fib(10)</button>
    </div>

    <div class="pg-toolbar pg-toolbar--chain" hidden>
      <label class="pg-field">Preset
        <select class="pg-preset">${PRESETS.map((p, i) => `<option value="${i}">${p.title}</option>`).join("")}</select>
      </label>
      <label class="pg-field">Start value
        <input type="text" class="pg-initval" value="1" size="6" aria-label="Initial integer value">
      </label>
      <span class="pg-spacer"></span>
      <button type="button" class="md-button pg-reverse" title="Reverse chain order">Reverse</button>
      <button type="button" class="md-button pg-shuffle" title="Randomize a 9-language permutation">Shuffle 9</button>
      <button type="button" class="md-button pg-share" title="Copy a shareable link">Share</button>
      <button type="button" class="md-button md-button--primary pg-runbtn-chain" title="Shift+Ctrl/Cmd+Enter">Run Chain</button>
    </div>

    <div class="pg-chain-box pg-fib-ring-box">
      <div class="pg-chain-header">
        <span class="pg-chain-title">Direct Mutual-Recursion Ring — click any node or underlined call site in the IDE to jump across languages</span>
      </div>
      <div class="pg-chips pg-fib-chips">
        ${FIB_RING.map((item, idx) => {
          const l = LANG_BY_ID[item.uiId];
          return `
            <span class="pg-chip pg-fib-chip" style="--lang-color:${l.color}" data-idx="${item.fibId}" data-key="${item.key}" title="Click to open ${l.name} (${item.fn} → ${item.calls})">
              <span class="pg-chip-step">${idx + 1}</span>
              <span class="pg-chip-name">${l.short}</span>
              <code class="pg-chip-fn">${item.fn}()</code>
            </span>${idx < FIB_RING.length - 1 ? `<span class="pg-arrow">→</span>` : `<span class="pg-arrow pg-arrow--wrap" title="Java wraps back around to C!">↺ c_fib()</span>`}`;
        }).join("")}
      </div>
    </div>

    <div class="pg-chain-box pg-custom-chain-box" hidden>
      <div class="pg-chain-header">
        <span class="pg-chain-title">FFI Call Chain (<span class="pg-hop-count">9</span> hops · <span class="pg-unique-count">9</span>/9 languages)</span>
        <div class="pg-add-palette">
          <span class="pg-add-label">Append:</span>
          ${LANGUAGES.map((l) => `<button type="button" class="pg-add-btn" data-lang="${l.id}" style="--lang-color:${l.color}">+${l.short}</button>`).join("")}
          <button type="button" class="pg-clear-chain" title="Clear chain">Clear</button>
        </div>
      </div>
      <div class="pg-chips pg-custom-chips"></div>
    </div>

    <div class="pg-ide">
      <aside class="pg-sidebar" aria-label="Polyglot workspace file tree">
        <div class="pg-sidebar-head">
          <span class="pg-ws-name">rewrite-a-week/<strong class="pg-ws-folder">examples/fib</strong></span>
          <a class="pg-ws-gh" href="${GITHUB_REPO}/tree/main/examples/fib" target="_blank" rel="noopener" title="Browse full folder on GitHub">GitHub ↗</a>
        </div>
        <div class="pg-tree"></div>
      </aside>
      <section class="pg-ide-main">
        <div class="pg-ide-header">
          <div class="pg-breadcrumb">
            <span class="pg-bc-dot"></span>
            <code class="pg-bc-path">examples/fib/cpp_fib.cc</code>
            <span class="pg-bc-badge"></span>
          </div>
          <div class="pg-ide-actions">
            <button type="button" class="pg-reset-src" hidden>Reset</button>
            <a class="pg-file-gh" href="${GITHUB_REPO}/blob/main/examples/fib/cpp_fib.cc" target="_blank" rel="noopener">View on GitHub ↗</a>
          </div>
        </div>
        <div class="pg-editor"></div>
        <div class="pg-ide-footer">
          <span class="pg-editor-badge"></span>
        </div>
      </section>
    </div>

    <div class="pg-status-row">
      <div class="pg-status">Ready. Click <strong>Run c_fib(10)</strong> to run mutual-recursive Fibonacci across all 9 real WebAssembly toolchains (notice C++ directly calling <code>js_fib</code>!).</div>
    </div>
    <div class="pg-progress" hidden><div class="pg-progress-fill"></div></div>

    <div class="pg-results" hidden>
      <div class="pg-summary"></div>
      <div class="pg-view-tabs">
        <button type="button" class="pg-vtab is-active" data-view="stepper">Interactive Call Stack</button>
        <button type="button" class="pg-vtab" data-view="stack">Full Ladder</button>
        <button type="button" class="pg-vtab" data-view="trace">Raw Trace</button>
      </div>
      <div class="pg-stepper">
        <div class="pg-playbar">
          <button type="button" class="pg-step-btn pg-step-first" title="First step">⏮</button>
          <button type="button" class="pg-step-btn pg-step-prev" title="Previous step">◀ Prev</button>
          <button type="button" class="pg-step-btn pg-step-play" title="Play / Pause animation">▶ Play</button>
          <button type="button" class="pg-step-btn pg-step-next" title="Next step">Next ▶</button>
          <button type="button" class="pg-step-btn pg-step-last" title="Last step">⏭</button>
          <input type="range" class="pg-scrub" min="0" max="0" value="0" aria-label="Step timeline">
          <span class="pg-step-label">Step 0 / 0</span>
        </div>
        <div class="pg-visual-grid">
          <div class="pg-nested-panel">
            <div class="pg-panel-title">Live Nested Call Stack (active frames right now)</div>
            <div class="pg-nested-stack"></div>
          </div>
          <div class="pg-detail-panel">
            <div class="pg-panel-title">Current FFI Transition</div>
            <div class="pg-hop-detail"></div>
          </div>
        </div>
      </div>
      <div class="pg-stack" hidden></div>
      <pre class="pg-trace" hidden></pre>
    </div>
  `;

  const $ = (sel) => root.querySelector(sel);
  const $$ = (sel) => [...root.querySelectorAll(sel)];

  const setProgress = (progress) => {
    const bar = $(".pg-progress");
    const known = typeof progress === "number";
    bar.hidden = !known;
    bar.classList.toggle("pg-progress--busy", progress === -1);
    if (known && progress >= 0) bar.firstElementChild.style.width = `${(progress * 100).toFixed(1)}%`;
  };

  const setStatus = (msg, kind = "", progress) => {
    $(".pg-status").textContent = msg;
    $(".pg-status").dataset.kind = kind;
    setProgress(progress);
  };

  const themeSlot = new Compartment();
  const langSlot = new Compartment();
  const readOnlySlot = new Compartment();

  const view = new EditorView({
    parent: $(".pg-editor"),
    state: EditorState.create({
      doc: activeSources()[activeFile.key],
      extensions: [
        basicSetup,
        langSlot.of(LANG_BY_KEY[activeFile.key].cmLang()),
        readOnlySlot.of(EditorState.readOnly.of(!LANG_BY_KEY[activeFile.key].editable)),
        themeSlot.of(isDark() ? oneDark : []),
        makeCallsitePlugin(() => (activeFile.kind === "lang" ? activeFile.key : null)),
        EditorView.updateListener.of((upd) => {
          if (upd.docChanged && activeFile.kind === "lang" && LANG_BY_KEY[activeFile.key].editable) {
            activeSources()[activeFile.key] = upd.state.doc.toString();
            updateEditorMeta();
          }
        }),
        keymap.of([
          { key: "Shift-Mod-Enter", run: () => { toggleRun(); return true; } },
          { key: "Mod-Enter", run: () => { toggleRun(); return true; } },
          indentWithTab,
        ]),
      ],
    }),
  });

  $(".pg-editor").addEventListener("click", (e) => {
    const targetEl = e.target.closest("[data-jump-target]");
    if (!targetEl) return;
    const key = targetEl.dataset.jumpTarget;
    if (key && key in LANG_BY_KEY) {
      e.preventDefault();
      selectTab(key);
    }
  });

  const themeObserver = new MutationObserver(() => {
    view.dispatch({ effects: themeSlot.reconfigure(isDark() ? oneDark : []) });
  });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  const isModified = (key) => activeSources()[key] !== activeDefaults()[key];

  function renderFileTree() {
    const tpl = activeTemplate();
    $(".pg-ws-folder").textContent = tpl.folder;
    $(".pg-ws-gh").href = `${GITHUB_REPO}/tree/main/${tpl.folder}`;
    const ghFolderLink = $(".pg-gh-folder");
    ghFolderLink.href = `${GITHUB_REPO}/tree/main/${tpl.folder}`;
    ghFolderLink.innerHTML = `GitHub: <code>${tpl.folder}/</code> ↗`;

    const langItems = tpl.langFiles.map((f) => {
      const l = LANG_BY_KEY[f.key];
      const active = activeFile.kind === "lang" && activeFile.key === f.key;
      const mod = isModified(f.key);
      return `
        <button type="button" class="pg-tree-item ${active ? "is-active" : ""} ${mod ? "is-modified" : ""}"
                data-tree-kind="lang" data-tree-key="${f.key}" style="--lang-color:${l.color}"
                title="${l.name} · ${l.badge}">
          <span class="pg-tree-dot"></span>
          <span class="pg-tree-name">${f.name}</span>
          <span class="pg-tree-edge">${f.edge}</span>
          <span class="pg-tree-tag ${l.editable ? "is-live" : ""}">${l.editable ? "edit" : "wasm"}</span>
        </button>`;
    }).join("");

    const glueItems = tpl.glueFiles.map((g) => {
      const active = activeFile.kind === "glue" && activeFile.repoPath === g.repoPath;
      return `
        <button type="button" class="pg-tree-item pg-tree-item--glue ${active ? "is-active" : ""}"
                data-tree-kind="glue" data-tree-path="${g.repoPath}" style="--lang-color:${g.color}"
                title="${g.desc} (native Bazel/FFI glue from GitHub)">
          <span class="pg-tree-dot"></span>
          <span class="pg-tree-name">${g.name}</span>
          <span class="pg-tree-desc">${g.desc}</span>
        </button>`;
    }).join("");

    $(".pg-tree").innerHTML = `
      <div class="pg-tree-group">
        <div class="pg-tree-dir">▾ languages/ <span class="pg-tree-count">9</span></div>
        ${langItems}
      </div>
      <div class="pg-tree-group">
        <div class="pg-tree-dir">▾ native-glue &amp; bazel/ <span class="pg-tree-count">${tpl.glueFiles.length}</span></div>
        ${glueItems}
      </div>
    `;
  }

  function updateEditorMeta() {
    const tpl = activeTemplate();
    if (activeFile.kind === "lang") {
      const key = activeFile.key;
      const meta = LANG_BY_KEY[key];
      const fileEntry = tpl.langFiles.find((f) => f.key === key) || tpl.langFiles[0];
      const mod = isModified(key);
      $(".pg-bc-dot").style.background = meta.color;
      $(".pg-bc-path").textContent = fileEntry.repoPath;
      $(".pg-bc-badge").textContent = meta.editable ? (mod ? "modified · live WASM" : "editable · live WASM") : "Bazel wasm32";
      $(".pg-bc-badge").className = `pg-bc-badge ${meta.editable ? "is-live" : ""}`;
      $(".pg-file-gh").href = `${GITHUB_REPO}/blob/main/${fileEntry.repoPath}`;
      $(".pg-reset-src").hidden = !mod;
      $(".pg-editor-badge").textContent =
        `${meta.badge} · Underlined calls = cross-language FFI call sites (click any underlined call to jump to its file)`;
    } else {
      const g = tpl.glueFiles.find((x) => x.repoPath === activeFile.repoPath) || tpl.glueFiles[0];
      $(".pg-bc-dot").style.background = g.color;
      $(".pg-bc-path").textContent = g.repoPath;
      $(".pg-bc-badge").textContent = "native repo glue (read-only)";
      $(".pg-bc-badge").className = "pg-bc-badge";
      $(".pg-file-gh").href = `${GITHUB_REPO}/blob/main/${g.repoPath}`;
      $(".pg-reset-src").hidden = true;
      $(".pg-editor-badge").textContent = `${g.desc} — real source file from github.com/uhvesta/rewrite-a-week`;
    }

    for (const item of $$(".pg-tree-item")) {
      if (item.dataset.treeKind === "lang") {
        const k = item.dataset.treeKey;
        item.classList.toggle("is-active", activeFile.kind === "lang" && activeFile.key === k);
        item.classList.toggle("is-modified", isModified(k));
      } else {
        item.classList.toggle("is-active", activeFile.kind === "glue" && activeFile.repoPath === item.dataset.treePath);
      }
    }
  }

  function selectTab(key) {
    activeFile = { kind: "lang", key };
    const meta = LANG_BY_KEY[key];
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: activeSources()[key] },
      effects: [
        langSlot.reconfigure(meta.cmLang()),
        readOnlySlot.reconfigure(EditorState.readOnly.of(!meta.editable)),
      ],
    });
    updateEditorMeta();
  }

  async function selectGlueFile(repoPath) {
    activeFile = { kind: "glue", repoPath };
    const tpl = activeTemplate();
    const g = tpl.glueFiles.find((x) => x.repoPath === repoPath) || tpl.glueFiles[0];
    if (!Object.keys(repoFiles).length) repoFiles = await loadRepoFiles();
    const content = repoFiles[repoPath] ||
      `// Loading ${repoPath}...\n// View directly on GitHub: ${GITHUB_REPO}/blob/main/${repoPath}\n`;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: content },
      effects: [
        langSlot.reconfigure(g.cmLang()),
        readOnlySlot.reconfigure(EditorState.readOnly.of(true)),
      ],
    });
    updateEditorMeta();
  }

  function setMode(nextMode) {
    appMode = nextMode;
    for (const b of $$(".pg-mode-btn")) b.classList.toggle("is-active", b.dataset.mode === appMode);
    $(".pg-toolbar--fib").hidden = appMode !== "fib";
    $(".pg-toolbar--chain").hidden = appMode !== "chain";
    $(".pg-fib-ring-box").hidden = appMode !== "fib";
    $(".pg-custom-chain-box").hidden = appMode !== "chain";
    renderFileTree();
    if (activeFile.kind === "glue") {
      selectTab(appMode === "fib" ? "cpp" : "javascript");
    } else {
      selectTab(activeFile.key);
    }
  }

  // Preload bundled native glue files in background so clicking glue/ is instant.
  loadRepoFiles().then((files) => {
    repoFiles = files;
    if (activeFile.kind === "glue") selectGlueFile(activeFile.repoPath);
  });

  function renderChips() {
    const unique = new Set(chain).size;
    $(".pg-hop-count").textContent = String(chain.length);
    $(".pg-unique-count").textContent = String(unique);

    const container = $(".pg-custom-chips");
    if (chain.length === 0) {
      container.innerHTML = `<span class="pg-empty">Empty chain — click any +Language button above to add hops.</span>`;
      return;
    }
    container.innerHTML = chain.map((langId, idx) => {
      const l = LANG_BY_ID[langId];
      const arrow = idx < chain.length - 1 ? `<span class="pg-arrow">→</span>` : "";
      return `
        <span class="pg-chip" style="--lang-color:${l.color}" data-idx="${idx}" title="Click to view ${l.name} source">
          <span class="pg-chip-step">${idx + 1}</span>
          <span class="pg-chip-name">${l.short}</span>
          <button type="button" class="pg-chip-rm" data-rm="${idx}" aria-label="Remove ${l.name}">×</button>
        </span>${arrow}`;
    }).join("");
  }

  let lastEvents = [];
  let cursor = 0;
  let playTimer = null;

  const TAG_NAMES = { 0: "Int(i64)", 1: "Pair(i32,i32)", 2: "Ratio(i32,i32)" };

  function stopPlayback() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
    const btn = $(".pg-step-play");
    if (btn) btn.textContent = "▶ Play";
  }

  function renderNestedAt(index) {
    if (!lastEvents.length) return;
    cursor = Math.max(0, Math.min(index, lastEvents.length - 1));
    const ev = lastEvents[cursor];

    $(".pg-scrub").max = String(lastEvents.length - 1);
    $(".pg-scrub").value = String(cursor);
    $(".pg-step-label").textContent = `Event ${cursor + 1} / ${lastEvents.length} · ${ev.kind === "enter" ? "CALL ↓" : "RETURN ↑"}`;

    // Reconstruct the exact live stack frames active at `cursor`
    const activeFrames = [];
    for (let i = 0; i <= cursor; i++) {
      const e = lastEvents[i];
      if (e.kind === "enter") {
        activeFrames.push({ ...e, returning: false, returnedVal: null });
      } else {
        if (i === cursor && activeFrames.length) {
          activeFrames[activeFrames.length - 1].returning = true;
          activeFrames[activeFrames.length - 1].returnedVal = e.value;
        } else {
          activeFrames.pop();
        }
      }
    }

    // Highlight the active chip in the top chain/ring bar AND live executing files in the IDE sidebar!
    const chipSel = appMode === "fib" ? ".pg-fib-chip" : ".pg-custom-chips .pg-chip";
    for (const chip of $$(chipSel)) {
      const idx = Number(chip.dataset.idx);
      chip.classList.toggle("is-current", idx === ev.step);
      chip.classList.toggle("is-on-stack", activeFrames.some((f) => f.step === idx));
    }
    const stackKeys = new Set(activeFrames.map((f) => f.key));
    for (const item of $$(".pg-tree-item[data-tree-kind='lang']")) {
      const k = item.dataset.treeKey;
      item.classList.toggle("is-exec-now", k === ev.key);
      item.classList.toggle("is-exec-stack", stackKeys.has(k));
    }

    // Render truly nested call-stack boxes (outermost frame -> innermost active frame)
    let html = "";
    const renderLevel = (i) => {
      if (i >= activeFrames.length) return "";
      const f = activeFrames[i];
      const l = LANG_BY_ID[f.langId];
      const isTop = i === activeFrames.length - 1;
      const cls = isTop
        ? (f.returning ? "pg-box is-top is-returning" : "pg-box is-top is-calling")
        : "pg-box is-waiting";
      const statusBadge = isTop
        ? (f.returning ? `▲ RETURNING ${f.returnedVal}` : (f.calleeLang ? `▼ CALLING ${f.calleeLang}` : "★ BASE CASE (deepest frame)"))
        : `⏸ paused on stack, awaiting ${activeFrames[i + 1].lang}`;
      return `
        <div class="${cls}" style="--lang-color:${l.color}" data-jump-key="${f.key}">
          <div class="pg-box-head">
            <span class="pg-box-depth">#${f.depth}</span>
            <span class="pg-box-lang">${f.lang}</span>
            <span class="pg-box-val">${f.before} → <strong>${f.after}</strong></span>
            <span class="pg-box-state">${statusBadge}</span>
          </div>
          ${i + 1 < activeFrames.length ? `<div class="pg-box-arrow">↳ FFI call into <strong>${activeFrames[i + 1].lang}</strong> (${activeFrames[i + 1].bridge})</div>` : ""}
          ${renderLevel(i + 1)}
        </div>`;
    };
    html = renderLevel(0);
    $(".pg-nested-stack").innerHTML = html;

    // Render Right-Side Hop Inspector Card
    const l = LANG_BY_ID[ev.langId];
    const isFib = ev.mode === "fib";
    if (ev.kind === "enter") {
      const nextLine = ev.calleeLang
        ? `Then pushes a new frame by calling <strong>${ev.calleeLang}</strong> while keeping <strong>${ev.lang}</strong> suspended on the stack.`
        : `Reached a <strong>base case (depth ${ev.depth})</strong> — returning directly back up to <strong>${ev.callerLang}</strong>.`;
      $(".pg-hop-detail").innerHTML = `
        <div class="pg-detail-banner pg-detail-banner--enter" style="--lang-color:${l.color}">
          <span class="pg-detail-pill">CALL · DEPTH ${ev.depth}</span>
          <span><strong>${ev.callerLang}</strong> ──▶ <strong>${ev.lang}</strong></span>
        </div>
        <div class="pg-detail-row"><span class="pg-dk">Runtime</span><span class="pg-dv">${ev.runtime}</span></div>
        <div class="pg-detail-row"><span class="pg-dk">FFI Bridge</span><span class="pg-dv"><code>${ev.bridge}</code></span></div>
        <div class="pg-adt-flow">
          <div class="pg-adt-card">
            <div class="pg-adt-label">${isFib ? "Incoming Call" : "Input ADT"}</div>
            <div class="pg-adt-val">${ev.before}</div>
            <div class="pg-adt-wire">${isFib ? ev.bHex : `tag=${ev.bTag} (${TAG_NAMES[ev.bTag]}) · ${ev.bHex}`}</div>
          </div>
          <div class="pg-adt-arrow">⇒</div>
          <div class="pg-adt-card pg-adt-card--after">
            <div class="pg-adt-label">${isFib ? `Executed by ${ev.lang}` : `Transformed by ${ev.lang}`}</div>
            <div class="pg-adt-val">${ev.after}</div>
            <div class="pg-adt-wire">${isFib ? ev.aHex : `tag=${ev.aTag} (${TAG_NAMES[ev.aTag]}) · ${ev.aHex}`}</div>
          </div>
        </div>
        <p class="pg-detail-explain">${nextLine}</p>
        <button type="button" class="md-button pg-inspect-code" data-lang-key="${ev.key}">View ${ev.lang} code in editor</button>
      `;
    } else {
      $(".pg-hop-detail").innerHTML = `
        <div class="pg-detail-banner pg-detail-banner--exit" style="--lang-color:${l.color}">
          <span class="pg-detail-pill">RETURN · UNWINDING DEPTH ${ev.depth}</span>
          <span><strong>${ev.lang}</strong> ──▶ <strong>${ev.returnToLang}</strong></span>
        </div>
        <div class="pg-detail-row"><span class="pg-dk">Runtime</span><span class="pg-dv">${ev.runtime}</span></div>
        <div class="pg-detail-row"><span class="pg-dk">Returning via</span><span class="pg-dv"><code>${ev.bridge}</code></span></div>
        <div class="pg-adt-flow">
          <div class="pg-adt-card pg-adt-card--after">
            <div class="pg-adt-label">${isFib ? "Returned FibResult" : "Returned ADT Value"}</div>
            <div class="pg-adt-val">${ev.value}</div>
            <div class="pg-adt-wire">${isFib ? ev.fHex : `tag=${ev.fTag} (${TAG_NAMES[ev.fTag]}) · ${ev.fHex}`}</div>
          </div>
        </div>
        <p class="pg-detail-explain"><strong>${ev.lang}</strong> popped its stack frame and returned <code>${ev.value}</code> back to <strong>${ev.returnToLang}</strong>.</p>
        <button type="button" class="md-button pg-inspect-code" data-lang-key="${ev.key}">View ${ev.lang} code in editor</button>
      `;
    }
  }

  function renderStack(events) {
    lastEvents = events;
    const stackEl = $(".pg-stack");
    stackEl.innerHTML = events.map((ev, i) => {
      const l = LANG_BY_ID[ev.langId];
      const indent = (ev.depth - 1) * 14;
      const isEnter = ev.kind === "enter";
      const valText = isEnter ? `${ev.before} → ${ev.after}` : `returned ${ev.value}`;
      return `
        <div class="pg-frame pg-frame--${ev.kind}" data-ev-idx="${i}" style="margin-left:${indent}px;--lang-color:${l.color}" title="Click to inspect this exact stack state">
          <span class="pg-frame-dir">${isEnter ? "▼ ENTER" : "▲ EXIT "}</span>
          <span class="pg-frame-depth">d${ev.depth}</span>
          <span class="pg-frame-lang">${ev.lang}</span>
          <span class="pg-frame-rt">${ev.runtime}</span>
          <span class="pg-frame-val">${valText}</span>
        </div>`;
    }).join("");

    // Start the interactive stepper at the deepest peak frame so you immediately see ALL languages stacked!
    let maxD = 0;
    let peakIdx = 0;
    events.forEach((e, i) => {
      if (e.kind === "enter" && e.depth > maxD) {
        maxD = e.depth;
        peakIdx = i;
      }
    });
    stopPlayback();
    renderNestedAt(peakIdx);
  }

  const updateRunBtnLabels = () => {
    const nVal = Math.max(0, Math.min(50, Number($(".pg-fib-n").value) || 0));
    $(".pg-runbtn").textContent = runningId ? "Stop" : `Run c_fib(${nVal})`;
    $(".pg-runbtn-chain").textContent = runningId ? "Stop" : "Run Chain";
  };

  const setRunning = (id) => {
    runningId = id;
    updateRunBtnLabels();
  };

  function toggleRun() {
    if (runningId !== null) {
      runner.kill();
      setRunning(null);
      setStatus("Stopped.", "error");
      return;
    }

    if (appMode === "fib") {
      const n = Number($(".pg-fib-n").value);
      if (!Number.isInteger(n) || n < 0 || n > 50) {
        setStatus("Choose an integer n between 0 and 50 (note: naive recursion is O(1.618^n); click Stop anytime).", "error");
        return;
      }
      setStatus(`Starting WebAssembly toolchains for c_fib(${n})…`, "", -1);
      const id = runner.start(
        {
          mode: "fib",
          n,
          javaHopSource: chainSources.java,
          javaFibSource: fibSources.java,
          sources: {
            c: fibSources.c,
            cpp: fibSources.cpp,
            go: fibSources.go,
            python: fibSources.python,
            javascript: fibSources.javascript,
            java: fibSources.java,
          },
          modified: {
            c: fibSources.c !== FIB_DEFAULT_SOURCES.c,
            cpp: fibSources.cpp !== FIB_DEFAULT_SOURCES.cpp,
            go: fibSources.go !== FIB_DEFAULT_SOURCES.go,
            python: fibSources.python !== FIB_DEFAULT_SOURCES.python,
            javascript: fibSources.javascript !== FIB_DEFAULT_SOURCES.javascript,
            java: fibSources.java !== FIB_DEFAULT_SOURCES.java,
          },
        },
        (msg) => {
          if (runningId !== id) return;
          if (msg.type === "status") {
            setStatus(msg.text, "", msg.progress);
          } else if (msg.type === "done_fib") {
            setRunning(null);
            const activeCount = msg.counts.filter((c) => c > 0).length;
            const buildNote = msg.buildMs ? ` · compiled in ${msg.buildMs} ms` : "";
            setStatus(
              `c_fib(${msg.n}) = ${msg.value} · ${msg.totalCalls} direct cross-language calls across ${activeCount}/9 languages · peak depth ${msg.maxDepth}${buildNote} · ran in ${msg.runMs} ms`,
              "ok"
            );
            $(".pg-results").hidden = false;
            const breakdown = FIB_RING.map((item, i) => {
              const l = LANG_BY_ID[item.uiId];
              const cnt = msg.counts[i] || 0;
              return `<span class="pg-cnt-pill ${cnt > 0 ? "" : "is-zero"}" style="--lang-color:${l.color}">${l.short}: <strong>${cnt}</strong></span>`;
            }).join("");
            $(".pg-summary").innerHTML =
              `<div><strong>Result:</strong> <code>c_fib(${msg.n}) = ${msg.value}</code> · ` +
              `<strong>Total calls:</strong> <code>${msg.totalCalls}</code> · ` +
              `<strong>Peak live call-stack depth:</strong> <code>${msg.maxDepth}</code>` +
              `${msg.maxDepth >= 10 ? ` <span class="pg-wrap-badge">Java → C wrap-around!</span>` : ""}</div>` +
              `<div class="pg-cnt-row">${breakdown}</div>`;
            renderStack(msg.events);
            $(".pg-trace").textContent = msg.trace;
          } else if (msg.type === "error") {
            setRunning(null);
            setStatus("Execution failed.", "error");
            $(".pg-results").hidden = false;
            $(".pg-summary").innerHTML = `<span class="pg-err-text">Error</span>`;
            $(".pg-stack").innerHTML = "";
            $(".pg-trace").hidden = false;
            $(".pg-trace").textContent = msg.message;
          }
        }
      );
      setRunning(id);
      return;
    }

    if (chain.length === 0) {
      setStatus("Add at least one language to the chain first.", "error");
      return;
    }
    const initStr = $(".pg-initval").value.trim() || "1";
    try {
      BigInt(initStr);
    } catch {
      setStatus("Start value must be an integer.", "error");
      return;
    }

    setStatus("Starting WebAssembly toolchains…", "", -1);
    const id = runner.start(
      {
        mode: "chain",
        chain,
        initialValue: initStr,
        javaHopSource: chainSources.java,
        javaFibSource: fibSources.java,
        sources: {
          c: chainSources.c,
          cpp: chainSources.cpp,
          go: chainSources.go,
          python: chainSources.python,
          javascript: chainSources.javascript,
          java: chainSources.java,
        },
        modified: {
          c: chainSources.c !== DEFAULT_SOURCES.c,
          cpp: chainSources.cpp !== DEFAULT_SOURCES.cpp,
          go: chainSources.go !== DEFAULT_SOURCES.go,
          python: chainSources.python !== DEFAULT_SOURCES.python,
          javascript: chainSources.javascript !== DEFAULT_SOURCES.javascript,
          java: chainSources.java !== DEFAULT_SOURCES.java,
        },
      },
      (msg) => {
        if (runningId !== id) return;
        if (msg.type === "status") {
          setStatus(msg.text, "", msg.progress);
        } else if (msg.type === "done") {
          setRunning(null);
          const unique = new Set(chain).size;
          const buildNote = msg.buildMs ? ` · compiled in ${msg.buildMs} ms` : "";
          setStatus(
            `Completed ${chain.length} hops across ${unique}/9 languages · peak stack depth ${msg.maxDepth}${buildNote} · ran in ${msg.runMs} ms`,
            "ok"
          );
          $(".pg-results").hidden = false;
          $(".pg-summary").innerHTML =
            `<strong>Result:</strong> <code>${initStr}</code> → <code>${msg.finalValue}</code> ` +
            `· <strong>Peak live call-stack depth:</strong> <code>${msg.maxDepth}</code>`;
          renderStack(msg.events);
          $(".pg-trace").textContent = msg.trace;
        } else if (msg.type === "error") {
          setRunning(null);
          setStatus("Execution failed.", "error");
          $(".pg-results").hidden = false;
          $(".pg-summary").innerHTML = `<span class="pg-err-text">Error</span>`;
          $(".pg-stack").innerHTML = "";
          $(".pg-trace").hidden = false;
          $(".pg-trace").textContent = msg.message;
        }
      }
    );
    setRunning(id);
  }

  for (const btn of $$(".pg-mode-btn")) {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
  }

  $(".pg-fib-n").addEventListener("input", () => {
    const val = $(".pg-fib-n").value;
    for (const q of $$(".pg-fib-quick")) q.classList.toggle("is-active", q.dataset.n === val);
    updateRunBtnLabels();
  });

  for (const q of $$(".pg-fib-quick")) {
    q.addEventListener("click", () => {
      $(".pg-fib-n").value = q.dataset.n;
      for (const b of $$(".pg-fib-quick")) b.classList.toggle("is-active", b === q);
      updateRunBtnLabels();
    });
  }

  $(".pg-fib-chips").addEventListener("click", (e) => {
    const chip = e.target.closest(".pg-fib-chip");
    if (chip && chip.dataset.key) selectTab(chip.dataset.key);
  });

  $(".pg-preset").addEventListener("change", (e) => {
    const p = PRESETS[Number(e.target.value)];
    chain = [...p.chain];
    $(".pg-initval").value = p.value;
    renderChips();
  });

  $(".pg-reverse").addEventListener("click", () => {
    chain.reverse();
    renderChips();
  });

  $(".pg-shuffle").addEventListener("click", () => {
    const arr = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    chain = arr;
    renderChips();
  });

  $(".pg-clear-chain").addEventListener("click", () => {
    chain = [];
    renderChips();
  });

  for (const btn of $$(".pg-add-btn")) {
    btn.addEventListener("click", () => {
      chain.push(Number(btn.dataset.lang));
      renderChips();
    });
  }

  $(".pg-custom-chips").addEventListener("click", (e) => {
    const rm = e.target.closest("[data-rm]");
    if (rm) {
      chain.splice(Number(rm.dataset.rm), 1);
      renderChips();
      return;
    }
    const chip = e.target.closest(".pg-chip");
    if (chip) {
      const langId = chain[Number(chip.dataset.idx)];
      if (langId !== undefined) selectTab(LANG_BY_ID[langId].key);
    }
  });

  $(".pg-tree").addEventListener("click", (e) => {
    const item = e.target.closest(".pg-tree-item");
    if (!item) return;
    if (item.dataset.treeKind === "lang") {
      selectTab(item.dataset.treeKey);
    } else if (item.dataset.treeKind === "glue") {
      selectGlueFile(item.dataset.treePath);
    }
  });

  $(".pg-reset-src").addEventListener("click", () => {
    if (activeFile.kind !== "lang") return;
    activeSources()[activeFile.key] = activeDefaults()[activeFile.key];
    selectTab(activeFile.key);
  });

  for (const vtab of $$(".pg-vtab")) {
    vtab.addEventListener("click", () => {
      const mode = vtab.dataset.view;
      for (const b of $$(".pg-vtab")) b.classList.toggle("is-active", b === vtab);
      $(".pg-stepper").hidden = mode !== "stepper";
      $(".pg-stack").hidden = mode !== "stack";
      $(".pg-trace").hidden = mode !== "trace";
    });
  }

  $(".pg-step-first").addEventListener("click", () => { stopPlayback(); renderNestedAt(0); });
  $(".pg-step-prev").addEventListener("click", () => { stopPlayback(); renderNestedAt(cursor - 1); });
  $(".pg-step-next").addEventListener("click", () => { stopPlayback(); renderNestedAt(cursor + 1); });
  $(".pg-step-last").addEventListener("click", () => { stopPlayback(); renderNestedAt(lastEvents.length - 1); });
  $(".pg-scrub").addEventListener("input", (e) => { stopPlayback(); renderNestedAt(Number(e.target.value)); });
  $(".pg-step-play").addEventListener("click", () => {
    if (playTimer !== null) return stopPlayback();
    if (!lastEvents.length) return;
    if (cursor >= lastEvents.length - 1) renderNestedAt(0);
    $(".pg-step-play").textContent = "⏸ Pause";
    playTimer = setInterval(() => {
      if (cursor >= lastEvents.length - 1) return stopPlayback();
      renderNestedAt(cursor + 1);
    }, 650);
  });

  $(".pg-stack").addEventListener("click", (e) => {
    const row = e.target.closest("[data-ev-idx]");
    if (!row) return;
    stopPlayback();
    renderNestedAt(Number(row.dataset.evIdx));
    for (const b of $$(".pg-vtab")) b.classList.toggle("is-active", b.dataset.view === "stepper");
    $(".pg-stepper").hidden = false;
    $(".pg-stack").hidden = true;
    $(".pg-trace").hidden = true;
  });

  $(".pg-results").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-lang-key], [data-jump-key]");
    if (!btn) return;
    const key = btn.dataset.langKey || btn.dataset.jumpKey;
    if (key && key in LANG_BY_KEY) {
      selectTab(key);
      $(".pg-ide").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });

  $(".pg-runbtn").addEventListener("click", toggleRun);
  $(".pg-runbtn-chain").addEventListener("click", toggleRun);

  $(".pg-share").addEventListener("click", async () => {
    const payload = { mode: "chain", chain, value: $(".pg-initval").value.trim() || "1", edits: {} };
    for (const k of ["c", "cpp", "go", "python", "javascript", "java"]) {
      if (chainSources[k] !== DEFAULT_SOURCES[k]) payload.edits[k] = chainSources[k];
    }
    const url = `${location.origin}${location.pathname}#state=${encodeState(payload)}`;
    history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      $(".pg-share").textContent = "Link copied";
    } catch {
      $(".pg-share").textContent = "Link in address bar";
    }
    setTimeout(() => { $(".pg-share").textContent = "Share"; }, 2000);
  });

  const params = new URLSearchParams(location.hash.slice(1));
  const shared = params.get("state") && decodeState(params.get("state"));
  if (shared && Array.isArray(shared.chain)) {
    appMode = "chain";
    chain = shared.chain.filter((n) => Number.isInteger(n) && n >= 0 && n <= 8);
    if (shared.value) $(".pg-initval").value = String(shared.value);
    if (shared.edits) {
      for (const [k, v] of Object.entries(shared.edits)) {
        if (k in chainSources && LANG_BY_KEY[k].editable && typeof v === "string") {
          chainSources[k] = v;
        }
      }
    }
  }

  renderChips();
  setMode(appMode);
}

function init() {
  const root = document.getElementById("pg-playground");
  if (root) mount(root);
}

if (globalThis.document$) {
  globalThis.document$.subscribe(init);
} else {
  init();
}
