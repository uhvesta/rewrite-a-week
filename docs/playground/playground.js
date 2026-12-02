// Polyglot 9-Language FFI Chain Playground — 100% Real Toolchains in WebAssembly.
// Built in the style of uhvesta/go-borrow for MkDocs Material + GitHub Pages.
import { EditorView, basicSetup } from "https://esm.sh/codemirror@6.0.2?deps=@codemirror/autocomplete@6.20.4,@codemirror/commands@6.11.2,@codemirror/language@6.13.1,@codemirror/lint@6.9.8,@codemirror/search@6.7.3,@codemirror/state@6.7.6,@codemirror/view@6.44.2,@lezer/common@1.5.7,@lezer/highlight@1.2.5,@lezer/lr@1.4.13,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
import { EditorState, Compartment } from "https://esm.sh/@codemirror/state@6.7.6?deps=@marijn/find-cluster-break@1.0.4";
import { keymap } from "https://esm.sh/@codemirror/view@6.44.2?deps=@codemirror/state@6.7.6,style-mod@4.1.5,crelt@1.0.7,w3c-keyname@2.2.8,@marijn/find-cluster-break@1.0.4";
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

  async ensureJvmAttached(javaSource, id, onMessage) {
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

    // Compile PolyglotHop.java with real OpenJDK 27 javac and boot HotSpot Zero VM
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
      this.jvmWorker.postMessage({ type: "prepare", id, javaSource });
    });
  },

  start(payload, onMessage) {
    const id = this.nextId++;
    (async () => {
      try {
        await this.ensureWorkers();
        let jvmBuildMs = 0;
        if (payload.chain.includes(8)) {
          const prep = await this.ensureJvmAttached(payload.sources.java, id, onMessage);
          jvmBuildMs = prep.buildMs || 0;
        }
        this.handlers.set(id, (msg) => {
          if (msg.type === "done") {
            msg.buildMs = (msg.buildMs || 0) + jvmBuildMs;
            this.handlers.delete(id);
          } else if (msg.type === "error") {
            this.handlers.delete(id);
          }
          onMessage(msg);
        });
        this.worker.postMessage({ type: "run", id, ...payload });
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

function mount(root) {
  if (root.dataset.mounted) return;
  root.dataset.mounted = "1";

  ensureCrossOriginIsolation();

  let chain = [...PRESETS[0].chain];
  let activeTab = "javascript";
  const sources = { ...DEFAULT_SOURCES };
  let runningId = null;

  root.innerHTML = `
    <div class="pg-toolbar">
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
      <button type="button" class="md-button md-button--primary pg-runbtn" title="Shift+Ctrl/Cmd+Enter">Run Chain</button>
    </div>

    <div class="pg-chain-box">
      <div class="pg-chain-header">
        <span class="pg-chain-title">FFI Call Chain (<span class="pg-hop-count">9</span> hops · <span class="pg-unique-count">9</span>/9 languages)</span>
        <div class="pg-add-palette">
          <span class="pg-add-label">Append:</span>
          ${LANGUAGES.map((l) => `<button type="button" class="pg-add-btn" data-lang="${l.id}" style="--lang-color:${l.color}">+${l.short}</button>`).join("")}
          <button type="button" class="pg-clear-chain" title="Clear chain">Clear</button>
        </div>
      </div>
      <div class="pg-chips"></div>
    </div>

    <div class="pg-tabs" role="tablist">
      ${LANGUAGES.map((l) => `
        <button type="button" class="pg-tab" role="tab" data-key="${l.key}" style="--lang-color:${l.color}">
          <span class="pg-tab-dot"></span>${l.name}
          <span class="pg-tab-badge ${l.editable ? "pg-tab-badge--live" : ""}">${l.editable ? "edit" : "wasm"}</span>
        </button>`).join("")}
    </div>
    <div class="pg-editor-meta">
      <span class="pg-editor-badge"></span>
      <button type="button" class="pg-reset-src" hidden>Reset to default</button>
    </div>
    <div class="pg-editor"></div>

    <div class="pg-status-row">
      <div class="pg-status">Ready. Click <strong>Run Chain</strong> to execute all languages with real WebAssembly toolchains.</div>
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
      doc: sources[activeTab],
      extensions: [
        basicSetup,
        langSlot.of(LANG_BY_KEY[activeTab].cmLang()),
        readOnlySlot.of(EditorState.readOnly.of(!LANG_BY_KEY[activeTab].editable)),
        themeSlot.of(isDark() ? oneDark : []),
        EditorView.updateListener.of((upd) => {
          if (upd.docChanged && LANG_BY_KEY[activeTab].editable) {
            sources[activeTab] = upd.state.doc.toString();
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

  const themeObserver = new MutationObserver(() => {
    view.dispatch({ effects: themeSlot.reconfigure(isDark() ? oneDark : []) });
  });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["data-md-color-scheme"] });

  const isModified = (key) => sources[key] !== DEFAULT_SOURCES[key];

  function updateEditorMeta() {
    const meta = LANG_BY_KEY[activeTab];
    const mod = isModified(activeTab);
    let note = `${meta.badge}`;
    if (meta.editable) {
      note += mod ? " · Modified (will compile/run with real WASM toolchain)" : " · Editable — edit source and click Run Chain";
    } else {
      note += " · Compiled hermetically by Bazel to WebAssembly";
    }
    $(".pg-editor-badge").textContent = note;
    $(".pg-reset-src").hidden = !mod;

    for (const tab of $$(".pg-tab")) {
      const k = tab.dataset.key;
      tab.classList.toggle("is-active", k === activeTab);
      tab.classList.toggle("is-modified", isModified(k));
    }
  }

  function selectTab(key) {
    activeTab = key;
    const meta = LANG_BY_KEY[key];
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: sources[key] },
      effects: [
        langSlot.reconfigure(meta.cmLang()),
        readOnlySlot.reconfigure(EditorState.readOnly.of(!meta.editable)),
      ],
    });
    updateEditorMeta();
  }

  function renderChips() {
    const unique = new Set(chain).size;
    $(".pg-hop-count").textContent = String(chain.length);
    $(".pg-unique-count").textContent = String(unique);

    const container = $(".pg-chips");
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

    // Highlight the active chip in the top chain bar too!
    for (const chip of $$(".pg-chip")) {
      const idx = Number(chip.dataset.idx);
      chip.classList.toggle("is-current", idx === ev.step);
      chip.classList.toggle("is-on-stack", activeFrames.some((f) => f.step === idx));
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
        ? (f.returning ? `▲ RETURNING ${f.returnedVal}` : (f.calleeLang ? `▼ CALLING ${f.calleeLang}` : "★ DEEPEST FRAME (base case)"))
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
    if (ev.kind === "enter") {
      const nextLine = ev.calleeLang
        ? `Then pushes a new frame by calling <strong>${ev.calleeLang}</strong> while keeping <strong>${ev.lang}</strong> suspended on the stack.`
        : `This is the <strong>deepest frame (depth ${ev.depth})</strong> — no next hop, so the stack now unwinds back up to <strong>${ev.callerLang}</strong>.`;
      $(".pg-hop-detail").innerHTML = `
        <div class="pg-detail-banner pg-detail-banner--enter" style="--lang-color:${l.color}">
          <span class="pg-detail-pill">CALL · DEPTH ${ev.depth}</span>
          <span><strong>${ev.callerLang}</strong> ──▶ <strong>${ev.lang}</strong></span>
        </div>
        <div class="pg-detail-row"><span class="pg-dk">Runtime</span><span class="pg-dv">${ev.runtime}</span></div>
        <div class="pg-detail-row"><span class="pg-dk">FFI Bridge</span><span class="pg-dv"><code>${ev.bridge}</code></span></div>
        <div class="pg-adt-flow">
          <div class="pg-adt-card">
            <div class="pg-adt-label">Input ADT</div>
            <div class="pg-adt-val">${ev.before}</div>
            <div class="pg-adt-wire">tag=${ev.bTag} (${TAG_NAMES[ev.bTag]}) · ${ev.bHex}</div>
          </div>
          <div class="pg-adt-arrow">⇒</div>
          <div class="pg-adt-card pg-adt-card--after">
            <div class="pg-adt-label">Transformed by ${ev.lang}</div>
            <div class="pg-adt-val">${ev.after}</div>
            <div class="pg-adt-wire">tag=${ev.aTag} (${TAG_NAMES[ev.aTag]}) · ${ev.aHex}</div>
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
            <div class="pg-adt-label">Returned ADT Value</div>
            <div class="pg-adt-val">${ev.value}</div>
            <div class="pg-adt-wire">tag=${ev.fTag} (${TAG_NAMES[ev.fTag]}) · ${ev.fHex}</div>
          </div>
        </div>
        <p class="pg-detail-explain"><strong>${ev.lang}</strong> received <code>${ev.value}</code> from deeper frames, popped its stack frame, and returned back to <strong>${ev.returnToLang}</strong>.</p>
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
    const peakIdx = events.findIndex((e) => e.kind === "enter" && !e.calleeLang);
    stopPlayback();
    renderNestedAt(peakIdx >= 0 ? peakIdx : 0);
  }

  const setRunning = (id) => {
    runningId = id;
    $(".pg-runbtn").textContent = id ? "Stop" : "Run Chain";
  };

  function toggleRun() {
    if (runningId !== null) {
      runner.kill();
      setRunning(null);
      setStatus("Stopped.", "error");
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
        chain,
        initialValue: initStr,
        sources: {
          c: sources.c,
          cpp: sources.cpp,
          go: sources.go,
          python: sources.python,
          javascript: sources.javascript,
          java: sources.java,
        },
        modified: {
          c: isModified("c"),
          cpp: isModified("cpp"),
          go: isModified("go"),
          python: isModified("python"),
          javascript: isModified("javascript"),
          java: isModified("java"),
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

  $(".pg-chips").addEventListener("click", (e) => {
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

  for (const tab of $$(".pg-tab")) {
    tab.addEventListener("click", () => selectTab(tab.dataset.key));
  }

  $(".pg-reset-src").addEventListener("click", () => {
    sources[activeTab] = DEFAULT_SOURCES[activeTab];
    selectTab(activeTab);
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
      $(".pg-tabs").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  });

  $(".pg-runbtn").addEventListener("click", toggleRun);

  $(".pg-share").addEventListener("click", async () => {
    const payload = { chain, value: $(".pg-initval").value.trim() || "1", edits: {} };
    for (const k of ["c", "cpp", "go", "python", "javascript", "java"]) {
      if (isModified(k)) payload.edits[k] = sources[k];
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
    chain = shared.chain.filter((n) => Number.isInteger(n) && n >= 0 && n <= 8);
    if (shared.value) $(".pg-initval").value = String(shared.value);
    if (shared.edits) {
      for (const [k, v] of Object.entries(shared.edits)) {
        if (k in sources && LANG_BY_KEY[k].editable && typeof v === "string") {
          sources[k] = v;
        }
      }
    }
  }

  renderChips();
  selectTab(activeTab);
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
