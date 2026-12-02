// Remote Polyglot IDE — Full real repository workspace + live 9-language WebAssembly execution.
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

const GITHUB_REPO = "https://github.com/uhvesta/rewrite-a-week";
const PLAYGROUND_URL = (name) => new URL(`../playground/${name}`, import.meta.url).href;

// Register root-scoped COOP/COEP Service Worker so SharedArrayBuffer works across
// /ide/, ../playground/worker.js, and ../playground/jvm_worker.js (OpenJDK 27).
async function ensureCrossOriginIsolation() {
  const sbCoi = document.getElementById("sb-coi");
  const updateBadge = () => {
    if (!sbCoi) return;
    sbCoi.textContent = self.crossOriginIsolated ? "SAB: isolated ✓" : "SAB: activating…";
  };
  updateBadge();
  if (self.crossOriginIsolated) return true;
  if (!("serviceWorker" in navigator)) return false;
  try {
    const swUrl = new URL("../sw.js", import.meta.url).href;
    const scope = new URL("../", import.meta.url).pathname;
    const reg = await navigator.serviceWorker.register(swUrl, { scope });
    if (reg.installing || reg.waiting) {
      const sw = reg.installing || reg.waiting;
      await new Promise((resolve) => {
        sw.addEventListener("statechange", () => {
          if (sw.state === "activated") resolve();
        });
      });
    }
    if (!self.crossOriginIsolated && !sessionStorage.getItem("ide_sw_reloaded")) {
      sessionStorage.setItem("ide_sw_reloaded", "1");
      location.reload();
      return false;
    }
  } catch (err) {
    console.warn("Root service worker registration skipped:", err);
  }
  updateBadge();
  return self.crossOriginIsolated;
}

// Language metadata for syntax highlighting, dot colors, and badges.
const EXT_META = {
  c:     { name: "C",          color: "#8b949e", cm: cpp },
  h:     { name: "C Header",   color: "#607d8b", cm: cpp },
  cc:    { name: "C++",        color: "#f34b7d", cm: cpp },
  cpp:   { name: "C++",        color: "#f34b7d", cm: cpp },
  rs:    { name: "Rust",       color: "#dea584", cm: rust },
  zig:   { name: "Zig",        color: "#ec915c", cm: cpp },
  swift: { name: "Swift",      color: "#f05138", cm: cpp },
  go:    { name: "Go",         color: "#00add8", cm: go },
  py:    { name: "Python",     color: "#3572a5", cm: python },
  js:    { name: "JavaScript", color: "#f1e05a", cm: javascript },
  mjs:   { name: "JavaScript", color: "#f1e05a", cm: javascript },
  java:  { name: "Java",       color: "#b07219", cm: java },
  bazel: { name: "Bazel",      color: "#43a047", cm: python },
  bzl:   { name: "Starlark",   color: "#43a047", cm: python },
  sh:    { name: "Shell",      color: "#89e051", cm: python },
  json:  { name: "JSON",       color: "#a8b3cf", cm: javascript },
  patch: { name: "Patch",      color: "#9e9e9e", cm: cpp },
};

function fileMeta(path) {
  if (path.endsWith("BUILD.bazel") || path.endsWith("MODULE.bazel")) return EXT_META.bazel;
  if (path.endsWith(".bazelrc")) return EXT_META.sh;
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "";
  return EXT_META[ext] || { name: "Text", color: "#8b949e", cm: cpp };
}

// Files in the real repo that compile & run LIVE in the browser when you click ▶ Run!
const LIVE_WASM_FILES = {
  "wasm/c_fib.c":       { lang: "c",          label: "LIVE · LLVM 22 clang + wasm-ld" },
  "wasm/cpp_fib.cc":    { lang: "cpp",        label: "LIVE · LLVM 22 clang++ + wasm-ld" },
  "wasm/js_fib.mjs":    { lang: "javascript", label: "LIVE · Browser JS" },
  "wasm/go/go_fib.go":  { lang: "go",         label: "LIVE · Go 1.27 compile+link WASM" },
  "wasm/py_fib.py":     { lang: "python",     label: "LIVE · CPython WASM (Pyodide)" },
  "wasm/JavaFib.java":  { lang: "java",       label: "LIVE · OpenJDK 27 javac + HotSpot Zero" },
};

const FIB_RING_META = [
  { fibId: 0, key: "c",          name: "C",          fn: "c_fib",       calls: "cpp_fib",     color: "#8b949e", native: "examples/fib/c_fib.c",        wasm: "wasm/c_fib.c",       glue: "examples/fib/fib_abi.h" },
  { fibId: 1, key: "cpp",        name: "C++",        fn: "cpp_fib",     calls: "js_fib",      color: "#f34b7d", native: "examples/fib/cpp_fib.cc",     wasm: "wasm/cpp_fib.cc",    glue: "examples/fib/js_napi.cc" },
  { fibId: 2, key: "javascript", name: "JavaScript", fn: "js_fib",      calls: "rust_fib",    color: "#f1e05a", native: "examples/fib/run_fib.mjs",    wasm: "wasm/js_fib.mjs",    glue: "examples/fib/js_napi.cc" },
  { fibId: 3, key: "rust",       name: "Rust",       fn: "rust_fib",    calls: "zig_fib",     color: "#dea584", native: "examples/fib/rust_fib.rs",    wasm: "wasm/rust_fib.rs",   glue: "examples/fib/fib_trace.rs" },
  { fibId: 4, key: "zig",        name: "Zig",        fn: "zig_fib",     calls: "swift_fib",   color: "#ec915c", native: "examples/fib/zig_fib.zig",    wasm: "wasm/zig_fib.zig",   glue: "examples/fib/BUILD.bazel" },
  { fibId: 5, key: "swift",      name: "Swift",      fn: "swift_fib",   calls: "go_fib",      color: "#f05138", native: "examples/fib/swift_fib.swift",wasm: "wasm/swift_fib.swift",glue: "examples/fib/go_bridge.c" },
  { fibId: 6, key: "go",         name: "Go",         fn: "go_fib",      calls: "py_fib",      color: "#00add8", native: "examples/fib/go/go_fib.go",   wasm: "wasm/go/go_fib.go",  glue: "examples/fib/go_bridge.c" },
  { fibId: 7, key: "python",     name: "Python",     fn: "py_fib",      calls: "java_fib",    color: "#3572a5", native: "examples/fib/py_fib.py",      wasm: "wasm/py_fib.py",     glue: "examples/fib/py_bridge.c" },
  { fibId: 8, key: "java",       name: "Java",       fn: "JavaFib.fib", calls: "c_fib (wrap)",color: "#b07219", native: "examples/fib/JavaFib.java",   wasm: "wasm/JavaFib.java",  glue: "examples/fib/java_bridge.c" },
];

const RING_BY_KEY = Object.fromEntries(FIB_RING_META.map((r) => [r.key, r]));

// Cross-language Go-To-Definition call site matcher (resolves to REAL repo file paths!)
function resolveCallsiteRules(currentPath) {
  const isWasm = currentPath.startsWith("wasm/");
  const isChain = currentPath.startsWith("chain/");
  if (isChain) {
    return [
      { re: /\bpolyglot_next\s*\([^)\n]*\)/g,  target: "chain/dispatcher.rs",   label: "↗ dispatcher.rs", color: "#dea584" },
      { re: /\baddon\.ctxNext\s*\([^)\n]*\)/g, target: "chain/js_napi.cc",      label: "↗ js_napi.cc",    color: "#f1e05a" },
      { re: /\bnativeNext\s*\([^)\n]*\)/g,     target: "chain/java_bridge.c",   label: "↗ java_bridge.c", color: "#b07219" },
      { re: /\bnapi_call_function\s*\(/g,      target: "chain/run_chain.mjs",   label: "↗ run_chain.mjs", color: "#f1e05a" },
      { re: /\bgo_hop_bridge\b/g,              target: "chain/go_bridge.c",     label: "↗ go_bridge.c",   color: "#00add8" },
      { re: /\bpython_hop_bridge\b/g,          target: "chain/python_bridge.c", label: "↗ python_bridge.c", color: "#3572a5" },
      { re: /\bjava_hop_bridge\b/g,            target: "chain/java_bridge.c",   label: "↗ java_bridge.c", color: "#b07219" },
    ];
  }
  const dir = isWasm ? "wasm" : "examples/fib";
  return [
    { re: /\bcpp_fib\s*\([^)\n]*\)/g,                         target: `${dir}/cpp_fib.cc`,                       label: `↗ cpp_fib.cc`,  color: "#f34b7d" },
    { re: /\bjs_fib\s*\([^)\n]*\)/g,                          target: isWasm ? "wasm/js_fib.mjs" : "examples/fib/js_napi.cc", label: isWasm ? "↗ js_fib.mjs" : "↗ js_napi.cc (→ JS)", color: "#f1e05a" },
    { re: /\b(?:addon\.rustFib|rust_fib)\s*\([^)\n]*\)/g,     target: `${dir}/rust_fib.rs`,                      label: `↗ rust_fib.rs`, color: "#dea584" },
    { re: /\bzig_fib\s*\([^)\n]*\)/g,                         target: `${dir}/zig_fib.zig`,                      label: `↗ zig_fib.zig`, color: "#ec915c" },
    { re: /\bswift_fib\s*\([^)\n]*\)/g,                       target: `${dir}/swift_fib.swift`,                  label: `↗ swift_fib.swift`, color: "#f05138" },
    { re: /\bgo_fib\s*\([^)\n]*\)/g,                          target: isWasm ? "wasm/go/go_fib.go" : "examples/fib/go/go_fib.go", label: "↗ go_fib.go", color: "#00add8" },
    { re: /js\.Global\(\)\.Call\("wasmPyFib"[^)\n]*\)/g,      target: "wasm/py_fib.py",                          label: "↗ py_fib.py",   color: "#3572a5" },
    { re: /\b(?:C\.call_py_fib|py_fib)\s*\([^)\n]*\)/g,       target: `${dir}/py_fib.py`,                        label: "↗ py_fib.py",   color: "#3572a5" },
    { re: /\bjava_fib\s*\([^)\n]*\)/g,                        target: `${dir}/JavaFib.java`,                     label: "↗ JavaFib.java",color: "#b07219" },
    { re: /\b(?:PolyglotDriver\.callCFib|nativeCFib|cFib|c_fib)\s*\([^)\n]*\)/g, target: `${dir}/c_fib.c`,       label: "↗ c_fib.c",     color: "#8b949e" },
    { re: /\bnapi_call_function\s*\(/g,                       target: "examples/fib/run_fib.mjs",                label: "↗ run_fib.mjs", color: "#f1e05a" },
  ];
}

class CallsitePillWidget extends WidgetType {
  constructor(label, color, targetPath) {
    super();
    this.label = label;
    this.color = color;
    this.targetPath = targetPath;
  }
  eq(other) {
    return other.label === this.label && other.color === this.color && other.targetPath === this.targetPath;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "ide-callsite-pill";
    el.textContent = this.label;
    el.style.setProperty("--call-color", this.color);
    el.dataset.jumpPath = this.targetPath;
    el.title = `Cross-language FFI call → open ${this.targetPath}`;
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

function buildCallsiteDecorations(view, getCurrentPath) {
  const curPath = getCurrentPath();
  if (!curPath) return Decoration.none;
  const rules = resolveCallsiteRules(curPath);
  const hits = [];
  for (const { from, to } of view.visibleRanges) {
    const startLine = view.state.doc.lineAt(from).number;
    const endLine = view.state.doc.lineAt(to).number;
    for (let ln = startLine; ln <= endLine; ln++) {
      const line = view.state.doc.line(ln);
      const text = line.text;
      const trimmed = text.trimStart();
      if (
        trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("/*") ||
        trimmed.startsWith("*") || trimmed.startsWith("extern ") || trimmed.startsWith("func ") ||
        trimmed.startsWith("fn ") || trimmed.startsWith("pub ") || trimmed.startsWith("export ") ||
        trimmed.startsWith("function ") || trimmed.startsWith("def ") || trimmed.startsWith("@_")
      ) continue;

      for (const rule of rules) {
        if (rule.target === curPath) continue;
        rule.re.lastIndex = 0;
        let m;
        while ((m = rule.re.exec(text)) !== null) {
          const before = text.slice(0, m.index);
          if (/\b(?:uint64_t|int64_t|int32_t|void|FibResult|public\s+static)\s+$/.test(before)) continue;
          const commentIdx = text.indexOf("//");
          if (commentIdx !== -1 && m.index >= commentIdx) continue;
          hits.push({ from: line.from + m.index, to: line.from + m.index + m[0].length, rule });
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
    builder.add(h.from, h.to, Decoration.mark({
      attributes: {
        class: "ide-callsite",
        style: `--call-color:${h.rule.color}`,
        "data-jump-path": h.rule.target,
        title: `Cross-language FFI call → click to open ${h.rule.target}`,
      },
    }));
    builder.add(h.to, h.to, Decoration.widget({
      widget: new CallsitePillWidget(h.rule.label, h.rule.color, h.rule.target),
      side: 1,
    }));
  }
  return builder.finish();
}

function makeCallsitePlugin(getCurrentPath) {
  return ViewPlugin.fromClass(
    class {
      constructor(view) { this.decorations = buildCallsiteDecorations(view, getCurrentPath); }
      update(upd) {
        if (upd.docChanged || upd.viewportChanged) {
          this.decorations = buildCallsiteDecorations(upd.view, getCurrentPath);
        }
      }
    },
    { decorations: (v) => v.decorations }
  );
}

// --- Real Browser WASM Runner (reuses ../playground/worker.js + ../playground/jvm_worker.js)
const DEFAULT_JAVA_HOP = `public final class PolyglotHop {
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {}
    public record PairVal(int a, int b) implements PolyglotVal {}
    public record RatioVal(int num, int den) implements PolyglotVal {}
    public static PolyglotVal transform(PolyglotVal v) { return v; }
}`;

const IdeRunner = {
  worker: null,
  jvmWorker: null,
  nextId: 1,
  handlers: new Map(),

  async ensureWorkers() {
    if (!this.worker) {
      this.worker = new Worker(PLAYGROUND_URL("worker.js"));
      this.worker.onmessage = (e) => {
        const fn = this.handlers.get(e.data.id);
        if (fn) fn(e.data);
      };
      this.worker.onerror = (e) => {
        for (const fn of this.handlers.values()) fn({ type: "error", message: e.message || "Worker error" });
        this.handlers.clear();
      };
    }
  },

  async ensureJvmAttached(javaFibSource, id, onMessage) {
    if (!self.crossOriginIsolated) {
      throw new Error(
        "OpenJDK 27 WebAssembly needs SharedArrayBuffer (Cross-Origin Isolation). Reload once to activate the service worker."
      );
    }
    if (!this.jvmWorker) {
      this.jvmWorker = new Worker(PLAYGROUND_URL("jvm_worker.js"));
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
    return new Promise((resolve, reject) => {
      const onMsg = (e) => {
        const m = e.data;
        if (m.id !== id) return;
        if (m.type === "status") onMessage(m);
        else if (m.type === "prepared") { this.jvmWorker.removeEventListener("message", onMsg); resolve(m); }
        else if (m.type === "prepare_error") { this.jvmWorker.removeEventListener("message", onMsg); reject(new Error(m.message)); }
      };
      this.jvmWorker.addEventListener("message", onMsg);
      this.jvmWorker.postMessage({ type: "prepare", id, javaSource: DEFAULT_JAVA_HOP, javaFibSource });
    });
  },

  startFib(payload, onMessage) {
    const id = this.nextId++;
    (async () => {
      try {
        await this.ensureWorkers();
        let jvmBuildMs = 0;
        if (payload.n >= 9) {
          const prep = await this.ensureJvmAttached(payload.sources.java, id, onMessage);
          jvmBuildMs = prep.buildMs || 0;
        }
        this.handlers.set(id, (msg) => {
          if (msg.type === "done_fib") {
            msg.buildMs = (msg.buildMs || 0) + jvmBuildMs;
            this.handlers.delete(id);
          } else if (msg.type === "error") {
            this.handlers.delete(id);
          }
          onMessage(msg);
        });
        this.worker.postMessage({ type: "run_fib", id, ...payload });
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

// --- Nested Directory Tree Builder
function buildDirTree(paths) {
  const root = { name: "", path: "", dirs: new Map(), files: [] };
  for (const p of paths) {
    const parts = p.split("/");
    let cur = root;
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      if (!cur.dirs.has(parts[i])) {
        cur.dirs.set(parts[i], { name: parts[i], path: acc, dirs: new Map(), files: [] });
      }
      cur = cur.dirs.get(parts[i]);
    }
    cur.files.push({ name: parts[parts.length - 1], path: p });
  }
  return root;
}

function countTreeFiles(node) {
  let n = node.files.length;
  for (const d of node.dirs.values()) n += countTreeFiles(d);
  return n;
}

// --- Boot Remote IDE
async function boot() {
  ensureCrossOriginIsolation();

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  // Fetch the ENTIRE real repo workspace bundled at build time.
  const resp = await fetch(new URL("workspace.json", import.meta.url));
  if (!resp.ok) throw new Error(`Failed to load workspace.json (${resp.status})`);
  const originalFiles = await resp.json();
  const files = { ...originalFiles };
  const allPaths = Object.keys(files).sort();

  $("sb-files").textContent = `${allPaths.length} real files`;

  const expandedDirs = new Set(["examples", "examples/fib", "examples/fib/go", "wasm", "wasm/go"]);
  let openTabs = [
    "examples/fib/cpp_fib.cc",
    "examples/fib/js_napi.cc",
    "examples/fib/run_fib.mjs",
    "examples/fib/JavaFib.java",
    "wasm/cpp_fib.cc",
  ].filter((p) => p in files);
  let activePath = openTabs[0] || allPaths[0];
  let treeFilter = "";
  let runningId = null;
  let lastEvents = [];
  let cursor = 0;
  let playTimer = null;
  let lastCounts = new Array(9).fill(0);

  const isDirty = (p) => files[p] !== originalFiles[p];

  // CodeMirror 6 Setup
  const themeSlot = new Compartment();
  const langSlot = new Compartment();
  const isDark = () => document.documentElement.getAttribute("data-theme") !== "light";

  const editorView = new EditorView({
    parent: $("ide-editor"),
    state: EditorState.create({
      doc: files[activePath] || "",
      extensions: [
        basicSetup,
        langSlot.of(fileMeta(activePath).cm()),
        themeSlot.of(isDark() ? oneDark : []),
        makeCallsitePlugin(() => activePath),
        EditorView.updateListener.of((upd) => {
          if (upd.docChanged && activePath) {
            files[activePath] = upd.state.doc.toString();
            updateBreadcrumb();
            renderTabs();
            updateDirtyTreeMarks();
          }
          if (upd.selectionSet || upd.docChanged) {
            const pos = upd.state.selection.main.head;
            const line = upd.state.doc.lineAt(pos);
            $("sb-cursor").textContent = `Ln ${line.number}, Col ${pos - line.from + 1}`;
          }
        }),
        keymap.of([
          { key: "Mod-Enter", run: () => { triggerRun(); return true; } },
          { key: "Shift-Mod-Enter", run: () => { triggerRun(); return true; } },
          indentWithTab,
        ]),
      ],
    }),
  });

  // Cross-language Go-To-Definition click handler inside CodeMirror!
  $("ide-editor").addEventListener("click", (e) => {
    const el = e.target.closest("[data-jump-path]");
    if (!el) return;
    const target = el.dataset.jumpPath;
    if (target && target in files) {
      e.preventDefault();
      openFile(target);
    }
  });

  function expandAncestors(p) {
    const parts = p.split("/");
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      expandedDirs.add(acc);
    }
  }

  function openFile(path) {
    if (!(path in files)) return;
    activePath = path;
    if (!openTabs.includes(path)) openTabs.push(path);
    expandAncestors(path);
    const meta = fileMeta(path);
    editorView.dispatch({
      changes: { from: 0, to: editorView.state.doc.length, insert: files[path] },
      effects: [langSlot.reconfigure(meta.cm())],
    });
    updateBreadcrumb();
    renderTabs();
    renderTree();
  }

  function closeTab(path) {
    const idx = openTabs.indexOf(path);
    if (idx === -1) return;
    openTabs.splice(idx, 1);
    if (activePath === path) {
      activePath = openTabs[Math.max(0, idx - 1)] || openTabs[0] || allPaths[0];
      if (!openTabs.includes(activePath)) openTabs.push(activePath);
      openFile(activePath);
    } else {
      renderTabs();
    }
  }

  function updateBreadcrumb() {
    const meta = fileMeta(activePath);
    const live = LIVE_WASM_FILES[activePath];
    const dirty = isDirty(activePath);
    $("bc-dot").style.background = meta.color;
    $("bc-path").textContent = activePath.split("/").join(" › ");
    const badge = $("bc-badge");
    if (live) {
      badge.textContent = dirty ? `${live.label} · modified` : live.label;
      badge.className = "ide-bc-badge is-live";
    } else {
      badge.textContent = dirty ? `${meta.name} · scratch edit` : `${meta.name} · real Bazel repo source`;
      badge.className = "ide-bc-badge";
    }
    $("btn-revert").hidden = !dirty;
    $("btn-file-gh").href = `${GITHUB_REPO}/blob/main/${activePath}`;
    $("sb-lang").textContent = meta.name;
  }

  function renderTabs() {
    $("ide-tabbar").innerHTML = openTabs.map((p) => {
      const meta = fileMeta(p);
      const name = p.split("/").pop();
      const active = p === activePath;
      const dirty = isDirty(p);
      const live = LIVE_WASM_FILES[p];
      return `
        <div class="ide-tab ${active ? "is-active" : ""}" data-tab-path="${p}" style="--lang-color:${meta.color}" title="${p}">
          <span class="ide-file-dot" style="background:${meta.color}"></span>
          <span>${name}${dirty ? " ●" : ""}</span>
          ${live ? `<span class="ide-pill-live">LIVE</span>` : ""}
          <button type="button" class="ide-tab-close" data-close-path="${p}" aria-label="Close ${name}">×</button>
        </div>`;
    }).join("");
  }

  function updateDirtyTreeMarks() {
    for (const row of $$(".ide-file-row")) {
      row.classList.toggle("is-dirty", isDirty(row.dataset.filePath));
    }
  }

  function renderTree() {
    const q = treeFilter.trim().toLowerCase();
    const filtered = q ? allPaths.filter((p) => p.toLowerCase().includes(q)) : allPaths;
    const rootNode = buildDirTree(filtered);

    const out = [];
    const walk = (node, depth) => {
      const dirs = [...node.dirs.values()].sort((a, b) => {
        // Put examples, wasm, chain, bazel in the clearest learning order at top level
        if (depth === 0) {
          const order = { examples: 0, wasm: 1, chain: 2, bazel: 3 };
          return (order[a.name] ?? 9) - (order[b.name] ?? 9) || a.name.localeCompare(b.name);
        }
        return a.name.localeCompare(b.name);
      });
      for (const d of dirs) {
        const isOpen = q.length > 0 || expandedDirs.has(d.path);
        const pad = 10 + depth * 14;
        out.push(`
          <button type="button" class="ide-dir-row" data-dir-path="${d.path}" style="padding-left:${pad}px">
            <span class="ide-dir-chev">${isOpen ? "▾" : "▸"}</span>
            <span>${d.name}/</span>
            <span class="ide-dir-count">${countTreeFiles(d)}</span>
          </button>`);
        if (isOpen) walk(d, depth + 1);
      }
      for (const f of node.files) {
        const meta = fileMeta(f.path);
        const live = LIVE_WASM_FILES[f.path];
        const active = f.path === activePath;
        const dirty = isDirty(f.path);
        const pad = 22 + depth * 14;
        out.push(`
          <button type="button" class="ide-file-row ${active ? "is-active" : ""} ${dirty ? "is-dirty" : ""}"
                  data-file-path="${f.path}" style="padding-left:${pad}px;--lang-color:${meta.color}" title="${f.path}">
            <span class="ide-file-dot"></span>
            <span class="ide-file-name">${f.name}</span>
            <span class="ide-file-meta">
              ${live ? `<span class="ide-pill-live">LIVE</span>` : ""}
            </span>
          </button>`);
      }
    };
    walk(rootNode, 0);
    $("ide-tree").innerHTML = out.join("");
  }

  function renderRingPanel() {
    $("ring-wrap").innerHTML = FIB_RING_META.map((r, i) => {
      const cnt = lastCounts[i] || 0;
      return `
        <div class="ide-ring-card" style="--lang-color:${r.color}" data-open-path="${r.native}">
          <div class="ide-ring-head">
            <span>${i + 1}. ${r.name}</span>
            <span class="ide-ring-fn">${cnt ? `${cnt} calls` : `→ ${r.calls}`}</span>
          </div>
          <div class="ide-ring-fn">${r.fn}(n) → ${r.calls}(n-1) + (n-2)</div>
          <div class="ide-ring-files">
            <button type="button" class="ide-ring-link" data-open-path="${r.native}">native</button>
            <button type="button" class="ide-ring-link" data-open-path="${r.wasm}">wasm ${LIVE_WASM_FILES[r.wasm] ? "(LIVE)" : ""}</button>
            <button type="button" class="ide-ring-link" data-open-path="${r.glue}">glue</button>
          </div>
        </div>`;
    }).join("");
  }

  // --- Bottom Debugger & Playback
  function setBottomStatus(text, kind = "", progress) {
    const el = $("bottom-status");
    el.textContent = text;
    el.dataset.kind = kind;
    const bar = $("ide-progress");
    const known = typeof progress === "number";
    bar.hidden = !known;
    bar.classList.toggle("is-busy", progress === -1);
    if (known && progress >= 0) bar.firstElementChild.style.width = `${(progress * 100).toFixed(1)}%`;
  }

  function appendTerm(line) {
    const el = $("term-out");
    el.textContent += `\n${line}`;
    el.parentElement.scrollTop = el.parentElement.scrollHeight;
  }

  function stopPlayback() {
    if (playTimer !== null) { clearInterval(playTimer); playTimer = null; }
    $("step-play").textContent = "▶ Play";
  }

  function renderDebuggerAt(index) {
    if (!lastEvents.length) return;
    cursor = Math.max(0, Math.min(index, lastEvents.length - 1));
    const ev = lastEvents[cursor];
    $("step-scrub").max = String(lastEvents.length - 1);
    $("step-scrub").value = String(cursor);
    $("step-label").textContent = `Event ${cursor + 1} / ${lastEvents.length} · ${ev.kind === "enter" ? "CALL ↓" : "RETURN ↑"}`;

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

    // Highlight live executing & paused files right inside the Explorer Tree!
    const stackPaths = new Set();
    for (const f of activeFrames) {
      const r = RING_BY_KEY[f.key];
      if (r) { stackPaths.add(r.native); stackPaths.add(r.wasm); }
    }
    const curRing = RING_BY_KEY[ev.key];
    const nowPaths = new Set(curRing ? [curRing.native, curRing.wasm] : []);
    for (const row of $$(".ide-file-row")) {
      const p = row.dataset.filePath;
      row.classList.toggle("is-exec-now", nowPaths.has(p));
      row.classList.toggle("is-exec-stack", stackPaths.has(p));
    }

    const renderLevel = (i) => {
      if (i >= activeFrames.length) return "";
      const f = activeFrames[i];
      const r = RING_BY_KEY[f.key] || FIB_RING_META[0];
      const isTop = i === activeFrames.length - 1;
      const statusBadge = isTop
        ? (f.returning ? `▲ RETURNING ${f.returnedVal}` : (f.calleeLang ? `▼ CALLING ${f.calleeLang}` : "★ BASE CASE"))
        : `⏸ paused awaiting ${activeFrames[i + 1].lang}`;
      return `
        <div class="ide-box ${isTop ? "is-top" : ""}" style="--lang-color:${r.color}" data-open-path="${r.wasm}">
          <div class="ide-box-head">
            <span class="ide-box-depth">#${f.depth}</span>
            <span class="ide-box-lang">${f.lang}</span>
            <span class="ide-box-val">${f.before} → <strong>${f.after}</strong></span>
            <span class="ide-box-state">${statusBadge}</span>
          </div>
          ${i + 1 < activeFrames.length ? `<div class="ide-box-arrow">↳ ${activeFrames[i + 1].bridge}</div>` : ""}
          ${renderLevel(i + 1)}
        </div>`;
    };
    $("nested-stack").innerHTML = renderLevel(0);

    const r = RING_BY_KEY[ev.key] || FIB_RING_META[0];
    if (ev.kind === "enter") {
      $("hop-detail").innerHTML = `
        <div class="ide-detail-banner" style="--lang-color:${r.color}">
          <strong>DEPTH ${ev.depth} CALL</strong> · ${ev.callerLang} ──▶ <strong>${ev.lang}</strong>
        </div>
        <div class="ide-detail-row"><span class="ide-dk">Runtime</span><span>${ev.runtime}</span></div>
        <div class="ide-detail-row"><span class="ide-dk">FFI Bridge</span><code>${ev.bridge}</code></div>
        <div class="ide-detail-cards">
          <div class="ide-card"><div class="ide-card-lbl">Call</div><div class="ide-card-val">${ev.before}</div></div>
          <div>⇒</div>
          <div class="ide-card"><div class="ide-card-lbl">Next Step</div><div class="ide-card-val">${ev.after}</div></div>
        </div>
        <div class="ide-ring-files">
          <button type="button" class="ide-ring-link" data-open-path="${r.wasm}">Open ${r.wasm}</button>
          <button type="button" class="ide-ring-link" data-open-path="${r.native}">Open ${r.native}</button>
          <button type="button" class="ide-ring-link" data-open-path="${r.glue}">Open ${r.glue}</button>
        </div>
      `;
    } else {
      $("hop-detail").innerHTML = `
        <div class="ide-detail-banner" style="--lang-color:${r.color}">
          <strong>DEPTH ${ev.depth} RETURN</strong> · <strong>${ev.lang}</strong> ──▶ ${ev.returnToLang}
        </div>
        <div class="ide-detail-row"><span class="ide-dk">Runtime</span><span>${ev.runtime}</span></div>
        <div class="ide-detail-row"><span class="ide-dk">Returned</span><code>${ev.value}</code></div>
        <div class="ide-ring-files">
          <button type="button" class="ide-ring-link" data-open-path="${r.wasm}">Open ${r.wasm}</button>
          <button type="button" class="ide-ring-link" data-open-path="${r.native}">Open ${r.native}</button>
        </div>
      `;
    }
  }

  function triggerRun() {
    const btn = $("btn-run");
    if (runningId !== null) {
      IdeRunner.kill();
      runningId = null;
      btn.textContent = "▶ Run";
      btn.classList.remove("is-running");
      setBottomStatus("Stopped.", "error");
      appendTerm("^C Stopped by user.");
      return;
    }

    const n = Number($("fib-n").value);
    if (!Number.isInteger(n) || n < 0 || n > 50) {
      setBottomStatus("Choose n between 0 and 50.", "error");
      return;
    }

    btn.textContent = "■ Stop";
    btn.classList.add("is-running");
    setBottomStatus(`Starting real WebAssembly toolchains for c_fib(${n})…`, "", -1);
    appendTerm(`\n$ polyglot-ide run c_fib(${n})  # real WASM toolchains`);

    const id = IdeRunner.startFib(
      {
        n,
        sources: {
          c: files["wasm/c_fib.c"],
          cpp: files["wasm/cpp_fib.cc"],
          go: files["wasm/go/go_fib.go"],
          python: files["wasm/py_fib.py"],
          javascript: files["wasm/js_fib.mjs"],
          java: files["wasm/JavaFib.java"],
        },
        modified: {
          c: isDirty("wasm/c_fib.c"),
          cpp: isDirty("wasm/cpp_fib.cc"),
          go: isDirty("wasm/go/go_fib.go"),
          python: isDirty("wasm/py_fib.py"),
          javascript: isDirty("wasm/js_fib.mjs"),
          java: isDirty("wasm/JavaFib.java"),
        },
      },
      (msg) => {
        if (runningId !== id) return;
        if (msg.type === "status") {
          setBottomStatus(msg.text, "", msg.progress);
        } else if (msg.type === "done_fib") {
          runningId = null;
          btn.textContent = "▶ Run";
          btn.classList.remove("is-running");
          lastCounts = msg.counts;
          lastEvents = msg.events;
          const activeLangs = msg.counts.filter((c) => c > 0).length;
          const buildNote = msg.buildMs ? ` · compiled in ${msg.buildMs} ms` : "";
          const summary = `c_fib(${msg.n}) = ${msg.value} · ${msg.totalCalls} calls · ${activeLangs}/9 langs · peak depth ${msg.maxDepth}${buildNote} · ${msg.runMs} ms`;
          setBottomStatus(summary, "ok");
          $("summary-inline").textContent = `c_fib(${msg.n}) = ${msg.value} (depth ${msg.maxDepth})`;
          $("debugger-empty").hidden = true;
          $("debugger-body").hidden = false;

          let maxD = 0, peakIdx = 0;
          msg.events.forEach((e, i) => {
            if (e.kind === "enter" && e.depth > maxD) { maxD = e.depth; peakIdx = i; }
          });
          stopPlayback();
          renderDebuggerAt(peakIdx);
          renderRingPanel();

          appendTerm(`✓ ${summary}`);
          appendTerm("  Calls per language: " + FIB_RING_META.map((r, i) => `${r.name}=${msg.counts[i]}`).join(", "));
          appendTerm(msg.trace.split("\n").slice(0, 60).join("\n") + (msg.trace.split("\n").length > 60 ? "\n  … (see Call Stack Debugger to step through events)" : ""));
        } else if (msg.type === "error") {
          runningId = null;
          btn.textContent = "▶ Run";
          btn.classList.remove("is-running");
          setBottomStatus("Execution failed — see Terminal tab.", "error");
          appendTerm(`ERROR: ${msg.message}`);
          switchBottomTab("terminal");
        }
      }
    );
    runningId = id;
  }

  function switchBottomTab(name) {
    for (const b of $$(".ide-btab")) b.classList.toggle("is-active", b.dataset.btab === name);
    $("bpanel-debugger").hidden = name !== "debugger";
    $("bpanel-ring").hidden = name !== "ring";
    $("bpanel-terminal").hidden = name !== "terminal";
  }

  // --- Template Focus Switcher
  function applyTemplate(tpl) {
    for (const b of $$(".ide-tpl-btn")) b.classList.toggle("is-active", b.dataset.tpl === tpl);
    expandedDirs.clear();
    if (tpl === "fib") {
      ["examples", "examples/fib", "examples/fib/go"].forEach((d) => expandedDirs.add(d));
      openTabs = ["examples/fib/cpp_fib.cc", "examples/fib/js_napi.cc", "examples/fib/run_fib.mjs", "examples/fib/JavaFib.java", "examples/fib/BUILD.bazel"].filter((p) => p in files);
      openFile(openTabs[0]);
      $("btn-repo-gh").href = `${GITHUB_REPO}/tree/main/examples/fib`;
    } else if (tpl === "wasm") {
      ["wasm", "wasm/go"].forEach((d) => expandedDirs.add(d));
      openTabs = ["wasm/cpp_fib.cc", "wasm/js_fib.mjs", "wasm/go/go_fib.go", "wasm/py_fib.py", "wasm/JavaFib.java"].filter((p) => p in files);
      openFile(openTabs[0]);
      $("btn-repo-gh").href = `${GITHUB_REPO}/tree/main/wasm`;
    } else if (tpl === "chain") {
      ["chain", "chain/go"].forEach((d) => expandedDirs.add(d));
      openTabs = ["chain/dispatcher.rs", "chain/polyglot_abi.h", "chain/cpp_part.cc", "chain/js_napi.cc", "chain/PolyglotHop.java"].filter((p) => p in files);
      openFile(openTabs[0]);
      $("btn-repo-gh").href = `${GITHUB_REPO}/tree/main/chain`;
    } else {
      for (const p of allPaths) expandAncestors(p);
      renderTree();
      $("btn-repo-gh").href = GITHUB_REPO;
    }
  }

  // --- Quick Open Modal (Cmd/Ctrl+P)
  let qoMatches = [];
  let qoIdx = 0;

  function openQuickOpen() {
    $("quickopen-modal").hidden = false;
    $("quickopen-input").value = "";
    renderQuickOpen("");
    $("quickopen-input").focus();
  }

  function closeQuickOpen() {
    $("quickopen-modal").hidden = true;
  }

  function renderQuickOpen(q) {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    qoMatches = allPaths.filter((p) => terms.every((t) => p.toLowerCase().includes(t))).slice(0, 30);
    qoIdx = 0;
    $("quickopen-list").innerHTML = qoMatches.map((p, i) => {
      const m = fileMeta(p);
      return `
        <button type="button" class="ide-qo-item ${i === 0 ? "is-sel" : ""}" data-qo-path="${p}">
          <span class="ide-file-dot" style="background:${m.color}"></span>
          <span>${p}</span>
          ${LIVE_WASM_FILES[p] ? `<span class="ide-pill-live" style="margin-left:auto">LIVE</span>` : ""}
        </button>`;
    }).join("");
  }

  // --- Wire UI Events
  $("ide-tree").addEventListener("click", (e) => {
    const dir = e.target.closest("[data-dir-path]");
    if (dir) {
      const p = dir.dataset.dirPath;
      if (expandedDirs.has(p)) expandedDirs.delete(p);
      else expandedDirs.add(p);
      renderTree();
      return;
    }
    const file = e.target.closest("[data-file-path]");
    if (file) openFile(file.dataset.filePath);
  });

  $("ide-tabbar").addEventListener("click", (e) => {
    const closeBtn = e.target.closest("[data-close-path]");
    if (closeBtn) { e.stopPropagation(); closeTab(closeBtn.dataset.closePath); return; }
    const tab = e.target.closest("[data-tab-path]");
    if (tab) openFile(tab.dataset.tabPath);
  });

  $("tree-filter").addEventListener("input", (e) => {
    treeFilter = e.target.value;
    renderTree();
  });

  $("btn-collapse-all").addEventListener("click", () => { expandedDirs.clear(); renderTree(); });
  $("btn-expand-all").addEventListener("click", () => { allPaths.forEach(expandAncestors); renderTree(); });

  $("btn-revert").addEventListener("click", () => {
    if (!activePath) return;
    files[activePath] = originalFiles[activePath];
    openFile(activePath);
  });

  for (const b of $$(".ide-tpl-btn")) {
    b.addEventListener("click", () => applyTemplate(b.dataset.tpl));
  }

  for (const b of $$(".ide-btab")) {
    b.addEventListener("click", () => switchBottomTab(b.dataset.btab));
  }

  $("ide-bottom").addEventListener("click", (e) => {
    const el = e.target.closest("[data-open-path]");
    if (el && el.dataset.openPath in files) {
      openFile(el.dataset.openPath);
    }
  });

  $("btn-run").addEventListener("click", triggerRun);
  $("step-first").addEventListener("click", () => { stopPlayback(); renderDebuggerAt(0); });
  $("step-prev").addEventListener("click", () => { stopPlayback(); renderDebuggerAt(cursor - 1); });
  $("step-next").addEventListener("click", () => { stopPlayback(); renderDebuggerAt(cursor + 1); });
  $("step-last").addEventListener("click", () => { stopPlayback(); renderDebuggerAt(lastEvents.length - 1); });
  $("step-scrub").addEventListener("input", (e) => { stopPlayback(); renderDebuggerAt(Number(e.target.value)); });
  $("step-play").addEventListener("click", () => {
    if (playTimer !== null) return stopPlayback();
    if (!lastEvents.length) return;
    if (cursor >= lastEvents.length - 1) renderDebuggerAt(0);
    $("step-play").textContent = "⏸ Pause";
    playTimer = setInterval(() => {
      if (cursor >= lastEvents.length - 1) return stopPlayback();
      renderDebuggerAt(cursor + 1);
    }, 600);
  });

  $("act-explorer").addEventListener("click", () => {
    const hidden = $("ide-sidebar").classList.toggle("is-hidden");
    $("act-explorer").classList.toggle("is-active", !hidden);
  });
  $("act-search").addEventListener("click", openQuickOpen);
  $("btn-quickopen").addEventListener("click", openQuickOpen);
  $("act-debug").addEventListener("click", () => {
    const bot = $("ide-bottom");
    bot.style.height = bot.offsetHeight < 60 ? "300px" : "34px";
  });
  $("btn-toggle-bottom").addEventListener("click", () => {
    const bot = $("ide-bottom");
    bot.style.height = bot.offsetHeight < 120 ? "320px" : (bot.offsetHeight < 420 ? "55vh" : "34px");
  });

  $("btn-theme").addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    editorView.dispatch({ effects: themeSlot.reconfigure(next === "dark" ? oneDark : []) });
  });

  // Quick Open interactions + Cmd/Ctrl+P shortcut
  $("quickopen-modal").addEventListener("click", (e) => {
    if (e.target === $("quickopen-modal")) closeQuickOpen();
    const item = e.target.closest("[data-qo-path]");
    if (item) { closeQuickOpen(); openFile(item.dataset.qoPath); }
  });
  $("quickopen-input").addEventListener("input", (e) => renderQuickOpen(e.target.value));
  $("quickopen-input").addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeQuickOpen();
    if (e.key === "ArrowDown") {
      e.preventDefault();
      qoIdx = Math.min(qoMatches.length - 1, qoIdx + 1);
      $$(".ide-qo-item").forEach((el, i) => el.classList.toggle("is-sel", i === qoIdx));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      qoIdx = Math.max(0, qoIdx - 1);
      $$(".ide-qo-item").forEach((el, i) => el.classList.toggle("is-sel", i === qoIdx));
    } else if (e.key === "Enter" && qoMatches[qoIdx]) {
      e.preventDefault();
      closeQuickOpen();
      openFile(qoMatches[qoIdx]);
    }
  });

  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && (e.key === "p" || e.key === "k")) {
      e.preventDefault();
      openQuickOpen();
    }
  });

  // Drag splitters (sidebar width + bottom panel height)
  $("vsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = $("ide-sidebar").offsetWidth;
    const onMove = (ev) => {
      $("ide-sidebar").style.width = `${Math.max(180, Math.min(520, startW + (ev.clientX - startX)))}px`;
    };
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  $("hsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = $("ide-bottom").offsetHeight;
    const onMove = (ev) => {
      $("ide-bottom").style.height = `${Math.max(34, Math.min(window.innerHeight * 0.78, startH - (ev.clientY - startY)))}px`;
    };
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  renderRingPanel();
  openFile(activePath);
}

boot().catch((err) => {
  const el = document.getElementById("bottom-status");
  if (el) { el.textContent = String(err); el.dataset.kind = "error"; }
  console.error(err);
});
