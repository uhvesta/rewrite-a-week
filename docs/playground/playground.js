// Polyglot 9-Language FFI Chain Playground
// Built in the style of uhvesta/go-borrow for MkDocs Material + GitHub Pages.
// Every CodeMirror import pins exact dependency versions (`?deps=`) so esm.sh
// never loads duplicate @codemirror/state / @lezer/highlight instances.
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

const LANGUAGES = [
  { id: 0, key: "c",          name: "C",          short: "C",     editable: true,  badge: "Live · c2wasm / @llvm", color: "#555555", cmLang: cpp },
  { id: 1, key: "cpp",        name: "C++",        short: "C++",   editable: false, badge: "WASM · @llvm clang++",  color: "#f34b7d", cmLang: cpp },
  { id: 2, key: "rust",       name: "Rust",       short: "Rust",  editable: false, badge: "WASM · rustc 1.100",    color: "#dea584", cmLang: rust },
  { id: 3, key: "zig",        name: "Zig",        short: "Zig",   editable: false, badge: "WASM · zig 0.17",       color: "#ec915c", cmLang: cpp },
  { id: 4, key: "swift",      name: "Swift",      short: "Swift", editable: false, badge: "WASM · Swift 6.4 Emb.", color: "#f05138", cmLang: cpp },
  { id: 5, key: "go",         name: "Go",         short: "Go",    editable: true,  badge: "Live · Go 1.27 WASM",   color: "#00add8", cmLang: go },
  { id: 6, key: "python",     name: "Python",     short: "Py",    editable: true,  badge: "Live · CPython WASM",   color: "#3572a5", cmLang: python },
  { id: 7, key: "javascript", name: "JavaScript", short: "JS",    editable: true,  badge: "Live · Browser JS",     color: "#f1e05a", cmLang: javascript },
  { id: 8, key: "java",       name: "Java",       short: "Java",  editable: false, badge: "WASM · JDK21 minijvm",  color: "#b07219", cmLang: java },
];

const LANG_BY_ID = Object.fromEntries(LANGUAGES.map((l) => [l.id, l]));
const LANG_BY_KEY = Object.fromEntries(LANGUAGES.map((l) => [l.key, l]));

const DEFAULT_SOURCES = {
  javascript: `// Live-editable! Runs natively inside the Web Worker on the same call stack.
function transform(x) {
  return x + 23n;
}
`,
  python: `# Live-editable! Runs in real CPython compiled to WebAssembly (Pyodide).
def transform(x: int) -> int:
    return x * 2 + 17
`,
  go: `// Live-editable! Editing this compiles with REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm!
package main

import (
\t"strconv"
\t"syscall/js"
)

func transform(x int64) int64 {
\treturn x + 13
}

func main() {
\thop := js.FuncOf(func(this js.Value, args []js.Value) any {
\t\tbefore, _ := strconv.ParseInt(args[0].String(), 10, 64)
\t\tafter := transform(before)
\t\tjs.Global().Call("wasmEnterStr", 5, strconv.FormatInt(before, 10), strconv.FormatInt(after, 10))
\t\tresStr := js.Global().Call("wasmNextStr", strconv.FormatInt(after, 10)).String()
\t\tjs.Global().Call("wasmExitStr", 5, resStr)
\t\treturn resStr
\t})
\tjs.Global().Set("polyglotGoHop", hop)
\tif ready := js.Global().Get("onGoHopReady"); ready.Type() == js.TypeFunction {
\t\tready.Invoke()
\t}
\tselect {}
}
`,
  c: `// Live-editable! Editing this compiles C -> raw WebAssembly bytecode via c2wasm.wasm!
#include <stdint.h>

int64_t transform(int64_t x) {
    return x * 2 + 1;
}
`,
  cpp: `// Compiled hermetically by Bazel (@llvm clang++ --target=wasm32 -> cpp_hop.wasm, 172 bytes).
#include <stdint.h>

namespace polyglot {
template <int64_t Delta>
struct Adder {
    constexpr int64_t operator()(int64_t v) const noexcept { return v + Delta; }
};
}

extern "C" int64_t cpp_hop(int64_t x) {
    constexpr polyglot::Adder<10> add10{};
    const int64_t after = add10(x);
    wasm_enter(1, x, after);
    const int64_t result = wasm_next(after);
    wasm_exit(1, result);
    return result;
}
`,
  rust: `// Compiled hermetically by Bazel (@rules_rust rustc 1.100 wasm32-unknown-unknown -> rust_hop.wasm).
#![no_std]

#[unsafe(no_mangle)]
pub extern "C" fn rust_hop(x: i64) -> i64 {
    let after = x.wrapping_mul(3).wrapping_sub(2);
    unsafe {
        wasm_enter(2, x, after);
        let result = wasm_next(after);
        wasm_exit(2, result);
        result
    }
}
`,
  zig: `// Compiled hermetically by Bazel (@rules_zig zig 0.17 wasm32-freestanding -> zig_hop.wasm, 191 bytes).
extern "env" fn wasm_enter(lang_id: i32, before: i64, after: i64) void;
extern "env" fn wasm_next(value: i64) i64;
extern "env" fn wasm_exit(lang_id: i32, final_val: i64) void;

export fn zig_hop(x: i64) i64 {
    const after = x +% 7;
    wasm_enter(3, x, after);
    const result = wasm_next(after);
    wasm_exit(3, result);
    return result;
}
`,
  swift: `// Compiled hermetically by Bazel (swiftc 6.4.2 Embedded WASM + @llvm wasm-ld -> swift_hop.wasm, 223 bytes).
@_extern(wasm, module: "env", name: "wasm_enter")
func wasm_enter(_ langId: Builtin.Int32, _ before: Builtin.Int64, _ after: Builtin.Int64)

@_extern(wasm, module: "env", name: "wasm_next")
func wasm_next(_ value: Builtin.Int64) -> Builtin.Int64

@_extern(wasm, module: "env", name: "wasm_exit")
func wasm_exit(_ langId: Builtin.Int32, _ finalVal: Builtin.Int64)

@_expose(wasm, "swift_hop")
public func swiftHop(_ x: Builtin.Int64) -> Builtin.Int64 {
    let one64 = Builtin.zext_Int1_Int64(Builtin.cmp_eq_Int64(x, x))
    let two64 = Builtin.add_Int64(one64, one64)
    let four64 = Builtin.add_Int64(two64, two64)
    let five64 = Builtin.add_Int64(four64, one64)
    let langSwift = Builtin.trunc_Int64_Int32(four64)

    let after = Builtin.add_Int64(Builtin.mul_Int64(x, two64), five64)
    wasm_enter(langSwift, x, after)
    let result = wasm_next(after)
    wasm_exit(langSwift, result)
    return result
}
`,
  java: `// Compiled hermetically by Bazel (OpenJDK 21 javac -> PolyglotHopWasm.class).
// Executed directly as JVM bytecode by minijvm.wasm!
public class PolyglotHopWasm {
    public static native void wasmEnter(int langId, long before, long after);
    public static native long wasmNext(long value);
    public static native void wasmExit(int langId, long finalVal);

    public static long javaHop(long x) {
        long after = x * 2L + 29L;
        wasmEnter(8, x, after);
        long result = wasmNext(after);
        wasmExit(8, result);
        return result;
    }
}
`,
};

const PRESETS = [
  {
    title: "All 9 Languages · Forward (9 hops)",
    chain: [7, 1, 2, 3, 4, 5, 0, 6, 8],
    value: "1",
  },
  {
    title: "All 9 Languages · Reverse (Java → JS, 9 hops)",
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
    title: "Instant Native WASM 6 (C → C++ → Rust → Zig → Swift → Java, <100 KB!)",
    chain: [0, 1, 2, 3, 4, 8],
    value: "1",
  },
  {
    title: "All 4 Browser-Editable Languages (JS → C → Go → Python)",
    chain: [7, 0, 5, 6],
    value: "5",
  },
];

const runner = {
  worker: null,
  nextId: 1,
  handlers: new Map(),

  start(payload, onMessage) {
    if (!this.worker) {
      this.worker = new Worker(asset("worker.js"));
      this.worker.onmessage = (e) => {
        const h = this.handlers.get(e.data.id);
        if (h) h(e.data);
      };
      this.worker.onerror = (e) => {
        for (const h of this.handlers.values()) h({ type: "error", message: e.message || "Worker failed to start" });
        this.kill();
      };
    }
    const id = this.nextId++;
    this.handlers.set(id, (msg) => {
      if (msg.type === "done" || msg.type === "error") this.handlers.delete(id);
      onMessage(msg);
    });
    this.worker.postMessage({ type: "run", id, ...payload });
    return id;
  },

  kill() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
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
      <div class="pg-status">Ready. Click <strong>Run Chain</strong> to execute all languages live in WebAssembly.</div>
    </div>
    <div class="pg-progress" hidden><div class="pg-progress-fill"></div></div>

    <div class="pg-results" hidden>
      <div class="pg-summary"></div>
      <div class="pg-view-tabs">
        <button type="button" class="pg-vtab is-active" data-view="stack">Call-Stack Ladder</button>
        <button type="button" class="pg-vtab" data-view="trace">Raw Trace</button>
      </div>
      <div class="pg-stack"></div>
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

  // CodeMirror 6 editor synced to active language tab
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
      note += mod ? " · Modified (will compile/execute live on Run)" : " · Editable — modify transform() and click Run";
    } else {
      note += " · Precompiled hermetically by Bazel to WebAssembly";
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

  function renderStack(events) {
    const stackEl = $(".pg-stack");
    stackEl.innerHTML = events.map((ev) => {
      const l = LANG_BY_ID[ev.langId];
      const indent = (ev.depth - 1) * 14;
      const isEnter = ev.kind === "enter";
      const valText = isEnter ? `${ev.before} → ${ev.after}` : `returned ${ev.value}`;
      return `
        <div class="pg-frame pg-frame--${ev.kind}" style="margin-left:${indent}px;--lang-color:${l.color}">
          <span class="pg-frame-dir">${isEnter ? "▼ ENTER" : "▲ EXIT "}</span>
          <span class="pg-frame-depth">d${ev.depth}</span>
          <span class="pg-frame-lang">${ev.lang}</span>
          <span class="pg-frame-rt">${ev.runtime}</span>
          <span class="pg-frame-val">${valText}</span>
        </div>`;
    }).join("");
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

    setStatus("Starting WebAssembly worker…", "", -1);
    const id = runner.start(
      {
        chain,
        initialValue: initStr,
        sources: {
          c: sources.c,
          go: sources.go,
          python: sources.python,
          javascript: sources.javascript,
        },
        modified: {
          c: isModified("c"),
          go: isModified("go"),
          python: isModified("python"),
          javascript: isModified("javascript"),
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
          const javaNote = msg.javaInsns
            ? ` · Java VM executed <code>${msg.javaInsns}</code> bytecode insns (classfile v${msg.javaClassMajor})`
            : "";
          $(".pg-summary").innerHTML =
            `<strong>Result:</strong> <code>${initStr}</code> → <code>${msg.finalValue}</code> ` +
            `· <strong>Peak live call-stack depth:</strong> <code>${msg.maxDepth}</code>` + javaNote;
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

  // Wire UI events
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
      $(".pg-stack").hidden = mode !== "stack";
      $(".pg-trace").hidden = mode !== "trace";
    });
  }

  $(".pg-runbtn").addEventListener("click", toggleRun);

  $(".pg-share").addEventListener("click", async () => {
    const payload = { chain, value: $(".pg-initval").value.trim() || "1", edits: {} };
    for (const k of ["c", "go", "python", "javascript"]) {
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

  // Restore shared state if present in URL hash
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
