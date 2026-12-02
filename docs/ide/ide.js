// Remote Polyglot IDE — Minimal, 100%-LIVE Bazel + 9-Language WASM Interop Workspace.
// Edit BUILD.bazel, abi/fib_abi.h, glue/*, or src/* and run `bazel run //:polyglot_fib` in-browser!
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

import { evaluateBuildBazel } from "./bazel_browser.js";
import { WORKSPACE_FILES, WORKSPACE_TEMPLATES } from "./workspace_files.js";

const GITHUB_REPO = "https://github.com/uhvesta/rewrite-a-week";
const PLAYGROUND_URL = (name) => new URL(`../playground/${name}`, import.meta.url).href;

// Root-scoped COOP/COEP Service Worker so SharedArrayBuffer works for OpenJDK 27!
async function ensureCrossOriginIsolation() {
  const sbCoi = document.getElementById("sb-coi");
  const update = () => {
    if (sbCoi) sbCoi.textContent = self.crossOriginIsolated ? "SAB: isolated ✓" : "SAB: activating…";
  };
  update();
  if (self.crossOriginIsolated) return true;
  if (!("serviceWorker" in navigator)) return false;
  try {
    const swUrl = new URL("../sw.js", import.meta.url).href;
    const scope = new URL("../", import.meta.url).pathname;
    const reg = await navigator.serviceWorker.register(swUrl, { scope });
    if (reg.installing || reg.waiting) {
      const sw = reg.installing || reg.waiting;
      await new Promise((resolve) => {
        sw.addEventListener("statechange", () => { if (sw.state === "activated") resolve(); });
      });
    }
    if (!self.crossOriginIsolated && !sessionStorage.getItem("ide_sw_reloaded")) {
      sessionStorage.setItem("ide_sw_reloaded", "1");
      location.reload();
      return false;
    }
  } catch (err) {
    console.warn("Service worker skipped:", err);
  }
  update();
  return self.crossOriginIsolated;
}

const EXT_META = {
  c:     { name: "C",          color: "#8b949e", cm: cpp },
  h:     { name: "C/C++ ABI",  color: "#607d8b", cm: cpp },
  cc:    { name: "C++",        color: "#f34b7d", cm: cpp },
  rs:    { name: "Rust",       color: "#dea584", cm: rust },
  zig:   { name: "Zig",        color: "#ec915c", cm: cpp },
  swift: { name: "Swift",      color: "#f05138", cm: cpp },
  go:    { name: "Go",         color: "#00add8", cm: go },
  py:    { name: "Python",     color: "#3572a5", cm: python },
  js:    { name: "JavaScript", color: "#f1e05a", cm: javascript },
  mjs:   { name: "JavaScript", color: "#f1e05a", cm: javascript },
  java:  { name: "Java",       color: "#b07219", cm: java },
  bazel: { name: "Bazel",      color: "#43a047", cm: python },
};

function fileMeta(path) {
  if (path.endsWith(".bazel")) return EXT_META.bazel;
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "";
  return EXT_META[ext] || { name: "Text", color: "#8b949e", cm: cpp };
}

// Which workspace files directly drive live in-browser compilation & execution!
const LIVE_FILE_INFO = {
  "BUILD.bazel":             { label: "LIVE · In-browser Bazel Starlark engine", gh: "examples/fib/BUILD.bazel" },
  "MODULE.bazel":            { label: "Bzlmod toolchain pins",                   gh: "MODULE.bazel" },
  "abi/fib_abi.h":           { label: "LIVE · #include'd by LLVM 22 clang/clang++", gh: "examples/fib/fib_abi.h" },
  "glue/wasm_imports.js":    { label: "LIVE · WebAssembly import table & FFI wiring", gh: "wasm/wasm_e2e_test.mjs" },
  "glue/py_bridge.py":       { label: "LIVE · CPython WASM (Pyodide) FFI bridge", gh: "examples/fib/py_bridge.c" },
  "glue/PolyglotDriver.java":{ label: "LIVE · OpenJDK 27 javac + HotSpot Zero bridge", gh: "examples/fib/java_bridge.c" },
  "src/c_fib.c":             { label: "LIVE · LLVM 22 clang + wasm-ld",          gh: "wasm/c_fib.c" },
  "src/cpp_fib.cc":          { label: "LIVE · LLVM 22 clang++ + wasm-ld",        gh: "wasm/cpp_fib.cc" },
  "src/js_fib.mjs":          { label: "LIVE · Browser JS Engine",                gh: "wasm/js_fib.mjs" },
  "src/rust_fib.rs":         { label: "Bazel wasm32 · rustc 1.100",              gh: "wasm/rust_fib.rs", prebuilt: true },
  "src/zig_fib.zig":         { label: "Bazel wasm32 · zig 0.17",                 gh: "wasm/zig_fib.zig", prebuilt: true },
  "src/swift_fib.swift":     { label: "Bazel wasm32 · Embedded Swift 6.4.2",     gh: "wasm/swift_fib.swift", prebuilt: true },
  "src/go_fib.go":           { label: "LIVE · Go 1.27 cmd/compile.wasm + link.wasm", gh: "wasm/go/go_fib.go" },
  "src/py_fib.py":           { label: "LIVE · CPython WASM (Pyodide)",           gh: "wasm/py_fib.py" },
  "src/JavaFib.java":        { label: "LIVE · OpenJDK 27 javac + HotSpot Zero",  gh: "wasm/JavaFib.java" },
};

const FIB_RING_META = [
  { fibId: 0, key: "c",          name: "C",          fn: "c_fib",       calls: "cpp_fib",     color: "#8b949e", file: "src/c_fib.c",       glue: "abi/fib_abi.h" },
  { fibId: 1, key: "cpp",        name: "C++",        fn: "cpp_fib",     calls: "js_fib",      color: "#f34b7d", file: "src/cpp_fib.cc",    glue: "glue/wasm_imports.js" },
  { fibId: 2, key: "javascript", name: "JavaScript", fn: "js_fib",      calls: "rust_fib",    color: "#f1e05a", file: "src/js_fib.mjs",    glue: "glue/wasm_imports.js" },
  { fibId: 3, key: "rust",       name: "Rust",       fn: "rust_fib",    calls: "zig_fib",     color: "#dea584", file: "src/rust_fib.rs",   glue: "glue/wasm_imports.js" },
  { fibId: 4, key: "zig",        name: "Zig",        fn: "zig_fib",     calls: "swift_fib",   color: "#ec915c", file: "src/zig_fib.zig",   glue: "glue/wasm_imports.js" },
  { fibId: 5, key: "swift",      name: "Swift",      fn: "swift_fib",   calls: "go_fib",      color: "#f05138", file: "src/swift_fib.swift",glue: "glue/wasm_imports.js" },
  { fibId: 6, key: "go",         name: "Go",         fn: "go_fib",      calls: "py_fib",      color: "#00add8", file: "src/go_fib.go",     glue: "glue/py_bridge.py" },
  { fibId: 7, key: "python",     name: "Python",     fn: "py_fib",      calls: "java_fib",    color: "#3572a5", file: "src/py_fib.py",     glue: "glue/py_bridge.py" },
  { fibId: 8, key: "java",       name: "Java",       fn: "JavaFib.fib", calls: "c_fib (wrap)",color: "#b07219", file: "src/JavaFib.java",  glue: "glue/PolyglotDriver.java" },
];

const RING_BY_KEY = Object.fromEntries(FIB_RING_META.map((r) => [r.key, r]));

// Cross-language Go-To-Definition call sites across src/, abi/, glue/, and BUILD.bazel!
const CALLSITE_RULES = [
  { re: /#include\s+"abi\/fib_abi\.h"/g,                 target: "abi/fib_abi.h",           label: "↗ abi/fib_abi.h",    color: "#607d8b" },
  { re: /\bcpp_fib\s*\([^)\n]*\)/g,                      target: "src/cpp_fib.cc",          label: "↗ src/cpp_fib.cc",   color: "#f34b7d" },
  { re: /\bjs_fib\s*\([^)\n]*\)/g,                       target: "src/js_fib.mjs",          label: "↗ src/js_fib.mjs",   color: "#f1e05a" },
  { re: /\brust_fib\s*\([^)\n]*\)/g,                     target: "src/rust_fib.rs",         label: "↗ src/rust_fib.rs",  color: "#dea584" },
  { re: /\bzig_fib\s*\([^)\n]*\)/g,                      target: "src/zig_fib.zig",         label: "↗ src/zig_fib.zig",  color: "#ec915c" },
  { re: /\bswift_fib\s*\([^)\n]*\)/g,                    target: "src/swift_fib.swift",     label: "↗ src/swift_fib.swift", color: "#f05138" },
  { re: /\bgo_fib\s*\([^)\n]*\)/g,                       target: "src/go_fib.go",           label: "↗ src/go_fib.go",    color: "#00add8" },
  { re: /js\.Global\(\)\.Call\("wasmPyFib"[^)\n]*\)/g,   target: "glue/py_bridge.py",       label: "↗ glue/py_bridge.py",color: "#3572a5" },
  { re: /\bpy_fib\s*\([^)\n]*\)/g,                       target: "src/py_fib.py",           label: "↗ src/py_fib.py",    color: "#3572a5" },
  { re: /\bjava_fib\s*\([^)\n]*\)/g,                     target: "src/JavaFib.java",        label: "↗ src/JavaFib.java", color: "#b07219" },
  { re: /js\.wasmJavaFib\s*\([^)\n]*\)/g,                target: "glue/PolyglotDriver.java",label: "↗ PolyglotDriver.java", color: "#b07219" },
  { re: /PolyglotDriver\.callCFib\s*\([^)\n]*\)/g,       target: "glue/PolyglotDriver.java",label: "↗ PolyglotDriver.java", color: "#8b949e" },
  { re: /JavaFib\.fib\s*\([^)\n]*\)/g,                   target: "src/JavaFib.java",        label: "↗ src/JavaFib.java", color: "#b07219" },
  { re: /rt\.callCpp\s*\([^)\n]*\)/g,                    target: "src/cpp_fib.cc",          label: "↗ src/cpp_fib.cc",   color: "#f34b7d" },
  { re: /rt\.callJs\s*\([^)\n]*\)/g,                     target: "src/js_fib.mjs",          label: "↗ src/js_fib.mjs",   color: "#f1e05a" },
  { re: /rt\.callRust\s*\([^)\n]*\)/g,                   target: "src/rust_fib.rs",         label: "↗ src/rust_fib.rs",  color: "#dea584" },
  { re: /rt\.callZig\s*\([^)\n]*\)/g,                    target: "src/zig_fib.zig",         label: "↗ src/zig_fib.zig",  color: "#ec915c" },
  { re: /rt\.callSwift\s*\([^)\n]*\)/g,                  target: "src/swift_fib.swift",     label: "↗ src/swift_fib.swift", color: "#f05138" },
  { re: /rt\.callGo\s*\([^)\n]*\)/g,                     target: "src/go_fib.go",           label: "↗ src/go_fib.go",    color: "#00add8" },
  { re: /"(src\/[^"]+|abi\/[^"]+|glue\/[^"]+)"/g,        target: null,                      label: "↗ open",             color: "#43a047" },
];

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
    el.title = `Click to open ${this.targetPath}`;
    return el;
  }
  ignoreEvent() { return false; }
}

function buildCallsiteDecorations(view, getCurrentPath, hasFile) {
  const curPath = getCurrentPath();
  if (!curPath) return Decoration.none;
  const hits = [];
  for (const { from, to } of view.visibleRanges) {
    const startLine = view.state.doc.lineAt(from).number;
    const endLine = view.state.doc.lineAt(to).number;
    for (let ln = startLine; ln <= endLine; ln++) {
      const line = view.state.doc.line(ln);
      const text = line.text;
      const trimmed = text.trimStart();
      if (
        trimmed.startsWith("//") || trimmed.startsWith("# ") || trimmed === "#" ||
        trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith("extern ") ||
        trimmed.startsWith("func ") || trimmed.startsWith("fn ") || trimmed.startsWith("pub ") ||
        trimmed.startsWith("export ") || trimmed.startsWith("function ") || trimmed.startsWith("def ") ||
        trimmed.startsWith("@_")
      ) continue;

      for (const rule of CALLSITE_RULES) {
        rule.re.lastIndex = 0;
        let m;
        while ((m = rule.re.exec(text)) !== null) {
          const target = rule.target || m[1];
          if (!target || target === curPath || !hasFile(target)) continue;
          const before = text.slice(0, m.index);
          if (/\b(?:uint64_t|int64_t|int32_t|void|FibResult|public\s+static)\s+$/.test(before)) continue;
          const commentIdx = text.indexOf("//");
          if (commentIdx !== -1 && m.index >= commentIdx) continue;
          const label = rule.target ? rule.label : `↗ ${target.split("/").pop()}`;
          hits.push({ from: line.from + m.index, to: line.from + m.index + m[0].length, target, label, color: rule.color });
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
        style: `--call-color:${h.color}`,
        "data-jump-path": h.target,
        title: `Cross-language link → click to open ${h.target}`,
      },
    }));
    builder.add(h.to, h.to, Decoration.widget({
      widget: new CallsitePillWidget(h.label, h.color, h.target),
      side: 1,
    }));
  }
  return builder.finish();
}

function makeCallsitePlugin(getCurrentPath, hasFile) {
  return ViewPlugin.fromClass(
    class {
      constructor(view) { this.decorations = buildCallsiteDecorations(view, getCurrentPath, hasFile); }
      update(upd) {
        if (upd.docChanged || upd.viewportChanged) {
          this.decorations = buildCallsiteDecorations(upd.view, getCurrentPath, hasFile);
        }
      }
    },
    { decorations: (v) => v.decorations }
  );
}

// --- Real Browser WASM Runner (uses ../playground/worker.js + ../playground/jvm_worker.js)
const DEFAULT_JAVA_HOP = `public final class PolyglotHop {
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {}
    public record PairVal(int a, int b) implements PolyglotVal {}
    public record RatioVal(int num, int den) implements PolyglotVal {}
    public static PolyglotVal transform(PolyglotVal v) { return v; }
}`;

const BazelRunner = {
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

  async ensureJvmAttached({ javaFibSource, driverSource, javacopts }, id, onMessage) {
    if (!self.crossOriginIsolated) {
      throw new Error("OpenJDK 27 WebAssembly needs SharedArrayBuffer (reload page once to activate service worker).");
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
      this.jvmWorker.postMessage({
        type: "prepare",
        id,
        javaSource: DEFAULT_JAVA_HOP,
        javaFibSource,
        driverSource,
        javacopts,
      });
    });
  },

  startWorkspace({ n, plan, files, dirty, needsJvm }, onMessage) {
    const id = this.nextId++;
    (async () => {
      try {
        await this.ensureWorkers();
        let jvmBuildMs = 0;
        if (needsJvm && plan.java) {
          onMessage({ type: "bazel_log", line: `[jvm] Building //:${plan.java.name} (${plan.java.src} + ${plan.java.driver}) with @openjdk27//javac` });
          const prep = await this.ensureJvmAttached({
            javaFibSource: files[plan.java.src],
            driverSource: files[plan.java.driver],
            javacopts: plan.java.javacopts,
          }, id, onMessage);
          jvmBuildMs = prep.buildMs || 0;
        }
        this.handlers.set(id, (msg) => {
          if (msg.type === "done_workspace") {
            msg.buildMs = (msg.buildMs || 0) + jvmBuildMs;
            this.handlers.delete(id);
          } else if (msg.type === "error") {
            this.handlers.delete(id);
          }
          onMessage(msg);
        });
        this.worker.postMessage({ type: "run_workspace", id, n, plan, files, dirty });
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

// --- Boot Remote Polyglot Bazel IDE
function boot() {
  ensureCrossOriginIsolation();

  const $ = (id) => document.getElementById(id);
  const $$ = (sel) => [...document.querySelectorAll(sel)];

  const files = { ...WORKSPACE_FILES };
  const allPaths = Object.keys(files).sort();
  $("sb-files").textContent = `${allPaths.length} workspace files`;

  const expandedDirs = new Set(["abi", "glue", "src"]);
  let currentTpl = "ring";
  let openTabs = [...WORKSPACE_TEMPLATES.ring.openTabs];
  let activePath = WORKSPACE_TEMPLATES.ring.active;
  let treeFilter = "";
  let runningId = null;
  let lastEvents = [];
  let cursor = 0;
  let playTimer = null;
  let lastCounts = new Array(9).fill(0);

  const isDirty = (p) => files[p] !== WORKSPACE_FILES[p];
  const isDark = () => document.documentElement.getAttribute("data-theme") !== "light";

  const themeSlot = new Compartment();
  const langSlot = new Compartment();

  const editorView = new EditorView({
    parent: $("ide-editor"),
    state: EditorState.create({
      doc: files[activePath] || "",
      extensions: [
        basicSetup,
        langSlot.of(fileMeta(activePath).cm()),
        themeSlot.of(isDark() ? oneDark : []),
        makeCallsitePlugin(() => activePath, (p) => p in files),
        EditorView.updateListener.of((upd) => {
          if (upd.docChanged && activePath) {
            files[activePath] = upd.state.doc.toString();
            if (activePath === "BUILD.bazel") syncRunBarFromBazel();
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

  $("ide-editor").addEventListener("click", (e) => {
    const el = e.target.closest("[data-jump-path]");
    if (!el) return;
    const target = el.dataset.jumpPath;
    if (target && target in files) {
      e.preventDefault();
      openFile(target);
    }
  });

  function syncRunBarFromBazel() {
    try {
      const { plan } = evaluateBuildBazel(files["BUILD.bazel"], files);
      $("run-entry-label").textContent = `${plan.entry}(`;
      $("sb-target").textContent = `//:${plan.binaryName}`;
    } catch {
      // Syntax error while typing — will be reported clearly when running bazel
    }
  }

  function openFile(path) {
    if (!(path in files)) return;
    activePath = path;
    if (!openTabs.includes(path)) openTabs.push(path);
    const parts = path.split("/");
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      expandedDirs.add(acc);
    }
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
    const info = LIVE_FILE_INFO[activePath];
    const dirty = isDirty(activePath);
    $("bc-dot").style.background = meta.color;
    $("bc-path").textContent = activePath.split("/").join(" › ");
    const badge = $("bc-badge");
    if (info && !info.prebuilt) {
      badge.textContent = dirty ? `${info.label} · modified` : info.label;
      badge.className = "ide-bc-badge is-live";
    } else if (info) {
      badge.textContent = info.label;
      badge.className = "ide-bc-badge";
    } else {
      badge.textContent = meta.name;
      badge.className = "ide-bc-badge";
    }
    $("btn-revert").hidden = !dirty;
    $("btn-file-gh").href = info && info.gh ? `${GITHUB_REPO}/blob/main/${info.gh}` : GITHUB_REPO;
    $("sb-lang").textContent = meta.name;
  }

  function renderTabs() {
    $("ide-tabbar").innerHTML = openTabs.map((p) => {
      const meta = fileMeta(p);
      const info = LIVE_FILE_INFO[p];
      const name = p.split("/").pop();
      const active = p === activePath;
      const dirty = isDirty(p);
      return `
        <div class="ide-tab ${active ? "is-active" : ""}" data-tab-path="${p}" style="--lang-color:${meta.color}" title="${p}">
          <span class="ide-file-dot" style="background:${meta.color}"></span>
          <span>${name}${dirty ? " ●" : ""}</span>
          ${info && !info.prebuilt ? `<span class="ide-pill-live">LIVE</span>` : ""}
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
    const dirOrder = { abi: 0, glue: 1, src: 2 };
    const srcOrder = ["src/c_fib.c", "src/cpp_fib.cc", "src/js_fib.mjs", "src/rust_fib.rs", "src/zig_fib.zig", "src/swift_fib.swift", "src/go_fib.go", "src/py_fib.py", "src/JavaFib.java"];

    const out = [];
    const walk = (node, depth) => {
      const topFiles = [...node.files].sort((a, b) => {
        if (depth === 0) return a.name === "BUILD.bazel" ? -1 : b.name === "BUILD.bazel" ? 1 : a.name.localeCompare(b.name);
        const ia = srcOrder.indexOf(a.path), ib = srcOrder.indexOf(b.path);
        if (ia !== -1 && ib !== -1) return ia - ib;
        return a.name.localeCompare(b.name);
      });

      // Put BUILD.bazel & MODULE.bazel at the very top of root!
      if (depth === 0) {
        for (const f of topFiles) renderFileRow(f, depth);
      }

      const dirs = [...node.dirs.values()].sort((a, b) => (dirOrder[a.name] ?? 9) - (dirOrder[b.name] ?? 9) || a.name.localeCompare(b.name));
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

      if (depth > 0) {
        for (const f of topFiles) renderFileRow(f, depth);
      }
    };

    function renderFileRow(f, depth) {
      const meta = fileMeta(f.path);
      const info = LIVE_FILE_INFO[f.path];
      const active = f.path === activePath;
      const dirty = isDirty(f.path);
      const pad = 20 + depth * 14;
      out.push(`
        <button type="button" class="ide-file-row ${active ? "is-active" : ""} ${dirty ? "is-dirty" : ""}"
                data-file-path="${f.path}" style="padding-left:${pad}px;--lang-color:${meta.color}" title="${f.path} — ${info ? info.label : ""}">
          <span class="ide-file-dot"></span>
          <span class="ide-file-name">${f.name}</span>
          <span class="ide-file-meta">
            ${info && !info.prebuilt ? `<span class="ide-pill-live">LIVE</span>` : ""}
          </span>
        </button>`);
    }

    walk(rootNode, 0);
    $("ide-tree").innerHTML = out.join("");
  }

  function renderRingPanel() {
    $("ring-wrap").innerHTML = FIB_RING_META.map((r, i) => {
      const cnt = lastCounts[i] || 0;
      const info = LIVE_FILE_INFO[r.file];
      return `
        <div class="ide-ring-card" style="--lang-color:${r.color}" data-open-path="${r.file}">
          <div class="ide-ring-head">
            <span>${i + 1}. ${r.name}</span>
            <span class="ide-ring-fn">${cnt ? `${cnt} calls` : `→ ${r.calls}`}</span>
          </div>
          <div class="ide-ring-fn">${r.fn}(n) → ${r.calls}</div>
          <div class="ide-ring-files">
            <button type="button" class="ide-ring-link" data-open-path="${r.file}">${r.file} ${info && !info.prebuilt ? "(LIVE)" : ""}</button>
            <button type="button" class="ide-ring-link" data-open-path="${r.glue}">${r.glue}</button>
          </div>
        </div>`;
    }).join("");
  }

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
    el.scrollTop = el.scrollHeight;
  }

  function stopPlayback() {
    if (playTimer !== null) { clearInterval(playTimer); playTimer = null; }
    $("step-play").textContent = "▶ Play";
  }

  function switchBottomTab(name) {
    for (const b of $$(".ide-btab")) b.classList.toggle("is-active", b.dataset.btab === name);
    $("bpanel-debugger").hidden = name !== "debugger";
    $("bpanel-terminal").hidden = name !== "terminal";
    $("bpanel-ring").hidden = name !== "ring";
    if (name === "terminal") $("term-input").focus();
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

    const stackPaths = new Set(activeFrames.map((f) => RING_BY_KEY[f.key]?.file).filter(Boolean));
    const nowPath = RING_BY_KEY[ev.key]?.file;
    for (const row of $$(".ide-file-row")) {
      const p = row.dataset.filePath;
      row.classList.toggle("is-exec-now", p === nowPath);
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
        <div class="ide-box ${isTop ? "is-top" : ""}" style="--lang-color:${r.color}" data-open-path="${r.file}">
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
          <button type="button" class="ide-ring-link" data-open-path="${r.file}">Open ${r.file}</button>
          <button type="button" class="ide-ring-link" data-open-path="${r.glue}">Open ${r.glue}</button>
          <button type="button" class="ide-ring-link" data-open-path="BUILD.bazel">Open BUILD.bazel</button>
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
          <button type="button" class="ide-ring-link" data-open-path="${r.file}">Open ${r.file}</button>
          <button type="button" class="ide-ring-link" data-open-path="${r.glue}">Open ${r.glue}</button>
        </div>
      `;
    }
  }

  function triggerRun(overrideN) {
    const btn = $("btn-run");
    if (runningId !== null) {
      BazelRunner.kill();
      runningId = null;
      btn.textContent = "▶ bazel run";
      btn.classList.remove("is-running");
      setBottomStatus("Stopped.", "error");
      appendTerm("^C Bazel run interrupted.");
      return;
    }

    // 1. Evaluate BUILD.bazel right in the browser!
    let evaluated;
    try {
      evaluated = evaluateBuildBazel(files["BUILD.bazel"], files);
    } catch (err) {
      setBottomStatus(`BUILD.bazel error: ${err.message}`, "error");
      appendTerm(`\n$ bazel run //:polyglot_fib\nERROR: ${err.message}`);
      switchBottomTab("terminal");
      return;
    }

    const { targets, plan } = evaluated;
    const n = overrideN !== undefined ? overrideN : Number($("fib-n").value);
    if (!Number.isInteger(n) || n < 0 || n > 50) {
      setBottomStatus("Choose n between 0 and 50.", "error");
      return;
    }
    $("fib-n").value = String(n);
    $("run-entry-label").textContent = `${plan.entry}(`;
    $("sb-target").textContent = `//:${plan.binaryName}`;

    btn.textContent = "■ Stop";
    btn.classList.add("is-running");
    setBottomStatus(`bazel run //:${plan.binaryName} -- ${n}…`, "", -1);
    appendTerm(`\n$ bazel run //:${plan.binaryName} -- ${n}`);
    appendTerm(`INFO: Analyzed target //:${plan.binaryName} (1 package loaded, ${targets.length} targets configured).`);

    // Determine whether Java can be reached from `plan.entry` with input `n`
    const entryOrder = ["c_fib", "cpp_fib", "js_fib", "rust_fib", "zig_fib", "swift_fib", "go_fib", "py_fib", "java_fib"];
    const entryIdx = Math.max(0, entryOrder.indexOf(plan.entry));
    const hopsToJava = (8 - entryIdx + 9) % 9;
    const needsJvm = n > hopsToJava || plan.entry === "java_fib" || isDirty("src/JavaFib.java") || isDirty("glue/PolyglotDriver.java");

    const dirty = {
      c: isDirty(plan.c?.src || "src/c_fib.c"),
      cpp: isDirty(plan.cpp?.src || "src/cpp_fib.cc"),
      abi: isDirty("abi/fib_abi.h"),
      go: isDirty(plan.go?.src || "src/go_fib.go"),
    };

    const id = BazelRunner.startWorkspace(
      { n, plan, files: { ...files }, dirty, needsJvm },
      (msg) => {
        if (runningId !== id) return;
        if (msg.type === "bazel_log") {
          appendTerm(msg.line);
        } else if (msg.type === "status") {
          setBottomStatus(msg.text, "", msg.progress);
        } else if (msg.type === "done_workspace") {
          runningId = null;
          btn.textContent = "▶ bazel run";
          btn.classList.remove("is-running");
          lastCounts = msg.counts;
          lastEvents = msg.events;
          const activeLangs = msg.counts.filter((c) => c > 0).length;
          const buildNote = msg.buildMs ? ` · built in ${msg.buildMs} ms` : "";
          const summary = `${msg.entry}(${msg.n}) = ${msg.value} · ${msg.totalCalls} calls · ${activeLangs}/9 langs · peak depth ${msg.maxDepth}${buildNote} · ${msg.runMs} ms`;
          setBottomStatus(summary, "ok");
          $("summary-inline").textContent = `${msg.entry}(${msg.n}) = ${msg.value} (depth ${msg.maxDepth})`;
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
        } else if (msg.type === "error") {
          runningId = null;
          btn.textContent = "▶ bazel run";
          btn.classList.remove("is-running");
          setBottomStatus("Bazel run failed — see Bazel Terminal.", "error");
          appendTerm(`ERROR: ${msg.message}`);
          switchBottomTab("terminal");
        }
      }
    );
    runningId = id;
  }

  // --- Interactive Bazel CLI in Terminal!
  function handleTerminalCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    appendTerm(`\npolyglot-bazel $ ${cmd}`);

    if (cmd === "help") {
      appendTerm([
        "Available in-browser Bazel commands:",
        "  bazel query //...                   List all targets parsed from BUILD.bazel",
        "  bazel build //:all                  Analyze BUILD.bazel and verify all inputs/deps",
        "  bazel run //:polyglot_fib -- <n>    Build & execute live across all 9 WASM runtimes",
        "  bazel clean                         Restart workers and clear in-memory action cache",
        "  clear                               Clear terminal output",
      ].join("\n"));
      return;
    }
    if (cmd === "clear") {
      $("term-out").textContent = "";
      return;
    }
    if (cmd === "bazel clean") {
      BazelRunner.kill();
      appendTerm("INFO: Starting clean (terminated WASM workers & cleared in-memory action cache).");
      return;
    }
    if (cmd.startsWith("bazel query")) {
      try {
        const { targets } = evaluateBuildBazel(files["BUILD.bazel"], files);
        for (const t of targets) {
          const srcs = (t.attrs.srcs || t.attrs.deps || []).join(", ");
          appendTerm(`//:${t.attrs.name}  (${t.rule})  [${srcs}]`);
        }
        appendTerm(`INFO: ${targets.length} targets found.`);
      } catch (err) {
        appendTerm(`ERROR: ${err.message}`);
      }
      return;
    }
    if (cmd.startsWith("bazel build")) {
      try {
        const { targets, plan } = evaluateBuildBazel(files["BUILD.bazel"], files);
        appendTerm(`INFO: Analyzed ${targets.length} targets from BUILD.bazel (entry=${plan.entry}, copts(c)=${JSON.stringify(plan.c?.copts)}, copts(cpp)=${JSON.stringify(plan.cpp?.copts)}).`);
        appendTerm(`INFO: Build graph valid. Run 'bazel run //:${plan.binaryName} -- ${plan.defaultN}' to execute.`);
      } catch (err) {
        appendTerm(`ERROR: ${err.message}`);
      }
      return;
    }
    if (cmd.startsWith("bazel run")) {
      const m = cmd.match(/--\s*(\d+)/);
      const nVal = m ? Number(m[1]) : undefined;
      triggerRun(nVal);
      return;
    }
    appendTerm(`Unknown command: '${cmd}'. Type 'help' for in-browser Bazel commands.`);
  }

  function applyTemplate(tplId) {
    const tpl = WORKSPACE_TEMPLATES[tplId];
    if (!tpl) return;
    currentTpl = tplId;
    for (const b of $$(".ide-tpl-btn")) b.classList.toggle("is-active", b.dataset.tpl === tplId);
    for (const k of allPaths) files[k] = WORKSPACE_FILES[k];
    for (const [k, v] of Object.entries(tpl.overrides)) files[k] = v;
    openTabs = [...tpl.openTabs];
    expandedDirs.clear();
    ["abi", "glue", "src"].forEach((d) => expandedDirs.add(d));
    try {
      const { plan } = evaluateBuildBazel(files["BUILD.bazel"], files);
      $("fib-n").value = String(plan.defaultN);
      $("run-entry-label").textContent = `${plan.entry}(`;
      $("sb-target").textContent = `//:${plan.binaryName}`;
    } catch {}
    openFile(tpl.active);
    setBottomStatus(`Loaded template "${tpl.label}" — ${tpl.desc}`, "");
  }

  // --- Quick Open Modal
  let qoMatches = [];
  let qoIdx = 0;
  function openQuickOpen() {
    $("quickopen-modal").hidden = false;
    $("quickopen-input").value = "";
    renderQuickOpen("");
    $("quickopen-input").focus();
  }
  function closeQuickOpen() { $("quickopen-modal").hidden = true; }
  function renderQuickOpen(q) {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    qoMatches = allPaths.filter((p) => terms.every((t) => p.toLowerCase().includes(t)));
    qoIdx = 0;
    $("quickopen-list").innerHTML = qoMatches.map((p, i) => {
      const m = fileMeta(p);
      const info = LIVE_FILE_INFO[p];
      return `
        <button type="button" class="ide-qo-item ${i === 0 ? "is-sel" : ""}" data-qo-path="${p}">
          <span class="ide-file-dot" style="background:${m.color}"></span>
          <span>${p}</span>
          ${info && !info.prebuilt ? `<span class="ide-pill-live" style="margin-left:auto">LIVE</span>` : ""}
        </button>`;
    }).join("");
  }

  // --- Events
  $("ide-tree").addEventListener("click", (e) => {
    const dir = e.target.closest("[data-dir-path]");
    if (dir) {
      const p = dir.dataset.dirPath;
      if (expandedDirs.has(p)) expandedDirs.delete(p); else expandedDirs.add(p);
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

  $("tree-filter").addEventListener("input", (e) => { treeFilter = e.target.value; renderTree(); });
  $("btn-reset-ws").addEventListener("click", () => applyTemplate(currentTpl));
  $("btn-collapse-all").addEventListener("click", () => { expandedDirs.clear(); renderTree(); });
  $("btn-expand-all").addEventListener("click", () => { ["abi", "glue", "src"].forEach((d) => expandedDirs.add(d)); renderTree(); });
  $("btn-revert").addEventListener("click", () => {
    if (!activePath) return;
    files[activePath] = WORKSPACE_FILES[activePath];
    syncRunBarFromBazel();
    openFile(activePath);
  });

  for (const b of $$(".ide-tpl-btn")) b.addEventListener("click", () => applyTemplate(b.dataset.tpl));
  for (const b of $$(".ide-btab")) b.addEventListener("click", () => switchBottomTab(b.dataset.btab));

  $("ide-bottom").addEventListener("click", (e) => {
    const el = e.target.closest("[data-open-path]");
    if (el && el.dataset.openPath in files) openFile(el.dataset.openPath);
  });

  $("term-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = $("term-input").value;
    $("term-input").value = "";
    handleTerminalCommand(val);
  });

  $("btn-run").addEventListener("click", () => triggerRun());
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
    bot.style.height = bot.offsetHeight < 60 ? "310px" : "34px";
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

  $("vsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = $("ide-sidebar").offsetWidth;
    const onMove = (ev) => { $("ide-sidebar").style.width = `${Math.max(180, Math.min(520, startW + (ev.clientX - startX)))}px`; };
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  $("hsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = $("ide-bottom").offsetHeight;
    const onMove = (ev) => { $("ide-bottom").style.height = `${Math.max(34, Math.min(window.innerHeight * 0.78, startH - (ev.clientY - startY)))}px`; };
    const onUp = () => { window.removeEventListener("mousemove", onMove); window.removeEventListener("mouseup", onUp); };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  renderRingPanel();
  syncRunBarFromBazel();
  openFile(activePath);
}

boot();
