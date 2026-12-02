// Minimal, uncluttered VS Code Remote IDE powered by Monaco Editor + in-browser Bazel + real WASM toolchains.
import { evaluateBuildBazel } from "./bazel_browser.js";
import { IDE_TEMPLATES } from "./workspace_files.js";

const MONACO_BASE = "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/";
const PLAYGROUND_URL = (name) => new URL(`../playground/${name}`, import.meta.url).href;

// Root-scoped COOP/COEP Service Worker so SharedArrayBuffer works for OpenJDK 27.
async function ensureCrossOriginIsolation() {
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
    console.warn("Service worker registration skipped:", err);
  }
  return self.crossOriginIsolated;
}

// Load real VS Code Monaco Editor cleanly under COEP: require-corp using a same-origin blob worker.
function loadMonaco() {
  return new Promise((resolve, reject) => {
    const workerSrc = `self.MonacoEnvironment = { baseUrl: "${MONACO_BASE}" }; importScripts("${MONACO_BASE}vs/base/worker/workerMain.js");`;
    const workerUrl = URL.createObjectURL(new Blob([workerSrc], { type: "text/javascript" }));
    window.MonacoEnvironment = { getWorkerUrl: () => workerUrl };
    window.require.config({ paths: { vs: `${MONACO_BASE}vs` } });
    window.require(["vs/editor/editor.main"], resolve, reject);
  });
}

const FILE_INFO = {
  c:     { monaco: "c",          label: "C",          color: "#8b949e" },
  h:     { monaco: "c",          label: "C Header",   color: "#607d8b" },
  cc:    { monaco: "cpp",        label: "C++",        color: "#f34b7d" },
  cpp:   { monaco: "cpp",        label: "C++",        color: "#f34b7d" },
  hpp:   { monaco: "cpp",        label: "C++ Header", color: "#f34b7d" },
  rs:    { monaco: "rust",       label: "Rust",       color: "#dea584" },
  zig:   { monaco: "cpp",        label: "Zig",        color: "#ec915c" },
  swift: { monaco: "swift",      label: "Swift",      color: "#f05138" },
  go:    { monaco: "go",         label: "Go",         color: "#00add8" },
  py:    { monaco: "python",     label: "Python",     color: "#3572a5" },
  js:    { monaco: "javascript", label: "JavaScript", color: "#f1e05a" },
  mjs:   { monaco: "javascript", label: "JavaScript", color: "#f1e05a" },
  java:  { monaco: "java",       label: "Java",       color: "#b07219" },
  bazel: { monaco: "python",     label: "Bazel",      color: "#43a047" },
};

function fileInfo(path) {
  if (path.endsWith(".bazel")) return FILE_INFO.bazel;
  const ext = path.includes(".") ? path.split(".").pop().toLowerCase() : "";
  return FILE_INFO[ext] || { monaco: "plaintext", label: "Plain Text", color: "#858585" };
}

function starterContentFor(path) {
  const base = path.split("/").pop();
  const ext = base.includes(".") ? base.split(".").pop().toLowerCase() : "";
  const stem = base.replace(/\.[^.]+$/, "");
  if (ext === "h" || ext === "hpp") {
    const guard = path.toUpperCase().replace(/[^A-Z0-9]/g, "_");
    return `#ifndef ${guard}\n#define ${guard}\n\n#include <stdint.h>\n\n\n#endif  // ${guard}\n`;
  }
  if (ext === "c" || ext === "cc" || ext === "cpp") return `#include <stdint.h>\n\n`;
  if (ext === "go") return `package main\n\n`;
  if (ext === "py") return `# Helper module imported by Python target\n\n`;
  if (ext === "java") return `public final class ${stem || "Helper"} {\n    \n}\n`;
  if (ext === "js" || ext === "mjs") return `// Helper JavaScript module\n\n`;
  return "";
}

// Cross-language FFI call-site jump rules inside Monaco
const FFI_CALLS = [
  { re: /#include\s+"([^"]+)"/g,                         target: null },
  { re: /\bcpp_fib\s*\([^)\n]*\)/g,                      target: "src/cpp_fib.cc" },
  { re: /\bjs_fib\s*\([^)\n]*\)/g,                       target: "src/js_fib.mjs" },
  { re: /\brust_fib\s*\([^)\n]*\)/g,                     target: "src/rust_fib.rs" },
  { re: /\bzig_fib\s*\([^)\n]*\)/g,                      target: "src/zig_fib.zig" },
  { re: /\bswift_fib\s*\([^)\n]*\)/g,                    target: "src/swift_fib.swift" },
  { re: /\bgo_fib\s*\([^)\n]*\)/g,                       target: "src/go_fib.go" },
  { re: /js\.Global\(\)\.Call\("wasmPyFib"[^)\n]*\)/g,   target: "glue/py_bridge.py" },
  { re: /\bpy_fib\s*\([^)\n]*\)/g,                       target: "src/py_fib.py" },
  { re: /\bjava_fib\s*\([^)\n]*\)/g,                     target: "src/JavaFib.java" },
  { re: /js\.wasmJavaFib\s*\([^)\n]*\)/g,                target: "glue/PolyglotDriver.java" },
  { re: /PolyglotDriver\.callCFib\s*\([^)\n]*\)/g,       target: "glue/PolyglotDriver.java" },
  { re: /JavaFib\.fib\s*\([^)\n]*\)/g,                   target: "src/JavaFib.java" },
  { re: /PolyglotHop\.transform\s*\([^)\n]*\)/g,         target: "src/PolyglotHop.java" },
  { re: /rt\.callCpp\s*\([^)\n]*\)/g,                    target: "src/cpp_fib.cc" },
  { re: /rt\.callJs\s*\([^)\n]*\)/g,                     target: "src/js_fib.mjs" },
  { re: /rt\.callRust\s*\([^)\n]*\)/g,                   target: "src/rust_fib.rs" },
  { re: /rt\.callZig\s*\([^)\n]*\)/g,                    target: "src/zig_fib.zig" },
  { re: /rt\.callSwift\s*\([^)\n]*\)/g,                  target: "src/swift_fib.swift" },
  { re: /rt\.callGo\s*\([^)\n]*\)/g,                     target: "src/go_fib.go" },
  { re: /"(src\/[^"]+|abi\/[^"]+|glue\/[^"]+)"/g,        target: null },
];

const RING_NAMES = ["C", "C++", "JavaScript", "Rust", "Zig", "Swift", "Go", "Python", "Java"];
const CHAIN_NAMES = ["C", "C++", "Rust", "Zig", "Swift", "Go", "Python", "JavaScript", "Java"];

// Minimal stub classes for the inactive Java mode when compiling with OpenJDK 27 javac
const DEFAULT_JAVA_HOP = `public final class PolyglotHop {
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {}
    public record PairVal(int a, int b) implements PolyglotVal {}
    public record RatioVal(int num, int den) implements PolyglotVal {}
    public static PolyglotVal transform(PolyglotVal v) { return v; }
}`;

const DEFAULT_JAVA_FIB = `public final class JavaFib {
    public record FibResult(int value, int calls) {}
    public static FibResult fib(int n) { return new FibResult(n, 1); }
}`;

// --- Real Browser WASM Runner (reuses ../playground/worker.js + ../playground/jvm_worker.js)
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

  async ensureJvmAttached({ javaSource, javaFibSource, driverSource, javacopts, extraJavaFiles }, id, onMessage) {
    if (!self.crossOriginIsolated) {
      throw new Error("OpenJDK 27 WebAssembly requires SharedArrayBuffer — reload once to activate isolation.");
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
        javaSource: javaSource || DEFAULT_JAVA_HOP,
        javaFibSource: javaFibSource || DEFAULT_JAVA_FIB,
        driverSource,
        javacopts,
        extraJavaFiles,
      });
    });
  },

  startWorkspace({ n, initialValue, chainOverride, plan, files, dirty, needsJvm }, onMessage) {
    const id = this.nextId++;
    (async () => {
      try {
        await this.ensureWorkers();
        let jvmBuildMs = 0;
        if (needsJvm && plan.java) {
          const javaSrcs = plan.java.srcs && plan.java.srcs.length ? plan.java.srcs : [plan.java.src];
          const primaryName = plan.mode === "chain" ? "PolyglotHop.java" : "JavaFib.java";
          const primaryPath = javaSrcs.find((p) => p.split("/").pop() === primaryName) || javaSrcs[0];
          const extraJavaFiles = {};
          for (const p of javaSrcs) {
            if (p !== primaryPath) extraJavaFiles[p.split("/").pop()] = files[p];
          }
          onMessage({
            type: "bazel_log",
            line: `[jvm] Compiling //:${plan.java.name} (${javaSrcs.join(", ")} + ${plan.java.driver}) with @openjdk27//javac`,
          });
          const prep = await this.ensureJvmAttached({
            javaSource: plan.mode === "chain" ? files[primaryPath] : DEFAULT_JAVA_HOP,
            javaFibSource: plan.mode === "chain" ? DEFAULT_JAVA_FIB : files[primaryPath],
            driverSource: files[plan.java.driver],
            javacopts: plan.java.javacopts,
            extraJavaFiles,
          }, id, onMessage);
          jvmBuildMs = prep.buildMs || 0;
        }
        this.handlers.set(id, (msg) => {
          if (msg.type === "done_workspace" || msg.type === "done_workspace_chain") {
            msg.buildMs = (msg.buildMs || 0) + jvmBuildMs;
            this.handlers.delete(id);
          } else if (msg.type === "error") {
            this.handlers.delete(id);
          }
          onMessage(msg);
        });
        this.worker.postMessage({
          type: "run_workspace",
          id,
          n,
          initialValue,
          chainOverride,
          plan,
          files,
          dirty,
        });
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
    let cur = root, acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      if (!cur.dirs.has(parts[i])) cur.dirs.set(parts[i], { name: parts[i], path: acc, dirs: new Map(), files: [] });
      cur = cur.dirs.get(parts[i]);
    }
    cur.files.push({ name: parts[parts.length - 1], path: p });
  }
  return root;
}

function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function formatDefaultRunCommand(plan) {
  if (plan.mode === "chain") {
    return `bazel run //:${plan.binaryName} -- --value=${plan.defaultValue ?? 1}`;
  }
  return `bazel run //:${plan.binaryName} -- ${plan.defaultN ?? 10}`;
}

async function boot() {
  ensureCrossOriginIsolation();
  const $ = (id) => document.getElementById(id);
  const monaco = await loadMonaco();

  let currentTpl = IDE_TEMPLATES.fib;
  let baseFiles = {};
  let allPaths = [];
  const models = new Map();
  let userFiles = new Set();
  let expandedDirs = new Set(["abi", "glue", "src"]);
  let openTabs = [];
  let activePath = "";
  let runningId = null;
  let ffiDecoIds = [];
  let activeLinkRanges = [];
  let lastAutoCmd = "";
  let uriEpoch = 0;
  let saveTimer = null;
  let restoring = false;

  const STORAGE_PREFIX = "polyglot_ide_v1:";
  const storageKeyFor = (tplId) => `${STORAGE_PREFIX}ws:${tplId}`;

  function setSaveIndicator(text) {
    const el = $("sb-save");
    if (el) el.textContent = text;
  }

  function saveNow({ flash = false } = {}) {
    if (restoring || !currentTpl) return;
    if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      const edits = {};
      for (const p of allPaths) {
        const val = models.get(p)?.getValue();
        if (val !== undefined && (userFiles.has(p) || val !== baseFiles[p])) {
          edits[p] = val;
        }
      }
      const payload = {
        edits,
        userFiles: [...userFiles],
        openTabs,
        activePath,
        expandedDirs: [...expandedDirs],
        runCmd: $("run-cmd")?.value || "",
        savedAt: Date.now(),
      };
      localStorage.setItem(storageKeyFor(currentTpl.id), JSON.stringify(payload));
      localStorage.setItem(`${STORAGE_PREFIX}active_tpl`, currentTpl.id);
      setSaveIndicator(flash ? "Saved ✓" : "Saved");
      if (flash) {
        setTimeout(() => {
          if ($("sb-save")?.textContent === "Saved ✓") setSaveIndicator("Saved");
        }, 1200);
      }
    } catch (err) {
      setSaveIndicator("Save failed (storage full)");
      console.warn("Auto-save failed:", err);
    }
  }

  function scheduleSave() {
    if (restoring) return;
    setSaveIndicator("Saving…");
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(), 300);
  }

  function clearSavedTemplate(tplId) {
    try { localStorage.removeItem(storageKeyFor(tplId)); } catch {}
  }

  function readSavedTemplate(tplId) {
    try {
      const raw = localStorage.getItem(storageKeyFor(tplId));
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  const isDirty = (p) => userFiles.has(p) || (models.has(p) && models.get(p).getValue() !== baseFiles[p]);
  const anyDirty = (list) => (list || []).some((p) => isDirty(p));
  const snapshotFiles = () => Object.fromEntries(allPaths.map((p) => [p, models.get(p).getValue()]));

  // Create real VS Code Monaco Editor
  const editor = monaco.editor.create($("vsc-editor"), {
    model: null,
    theme: "vs-dark",
    automaticLayout: true,
    fontSize: 13,
    lineHeight: 20,
    minimap: { enabled: true },
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    renderWhitespace: "selection",
    tabSize: 2,
    padding: { top: 8 },
  });

  function updateCallsiteDecorations() {
    const model = editor.getModel();
    if (!model) return;
    const decos = [];
    const links = [];
    const lineCount = model.getLineCount();
    for (let ln = 1; ln <= lineCount; ln++) {
      const text = model.getLineContent(ln);
      const trimmed = text.trimStart();
      if (
        trimmed.startsWith("//") || trimmed.startsWith("# ") || trimmed === "#" ||
        trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith("extern ") ||
        trimmed.startsWith("func ") || trimmed.startsWith("fn ") || trimmed.startsWith("pub ") ||
        trimmed.startsWith("export ") || trimmed.startsWith("function ") || trimmed.startsWith("def ") ||
        trimmed.startsWith("@_")
      ) continue;

      for (const rule of FFI_CALLS) {
        rule.re.lastIndex = 0;
        let m;
        while ((m = rule.re.exec(text)) !== null) {
          let target = rule.target || m[1];
          if (target && !models.has(target) && models.has(`src/${target}`)) target = `src/${target}`;
          if (!target || target === activePath || !models.has(target)) continue;
          const before = text.slice(0, m.index);
          if (/\b(?:uint64_t|int64_t|int32_t|void|FibResult|public\s+static)\s+$/.test(before)) continue;
          const cmt = text.indexOf("//");
          if (cmt !== -1 && m.index >= cmt) continue;
          const range = new monaco.Range(ln, m.index + 1, ln, m.index + m[0].length + 1);
          links.push({ range, target });
          decos.push({
            range,
            options: {
              inlineClassName: "vsc-ffi-call",
              hoverMessage: { value: `**Jump to** \`${target}\` *(Cmd/Ctrl+Click)*` },
            },
          });
        }
      }
    }
    activeLinkRanges = links;
    ffiDecoIds = editor.deltaDecorations(ffiDecoIds, decos);
  }

  editor.onMouseDown((e) => {
    if (!e.target.position) return;
    if (!(e.event.metaKey || e.event.ctrlKey)) return;
    const hit = activeLinkRanges.find((l) => l.range.containsPosition(e.target.position));
    if (hit) {
      e.event.preventDefault();
      openFile(hit.target);
    }
  });

  editor.onDidChangeCursorPosition((e) => {
    $("sb-cursor").textContent = `Ln ${e.position.lineNumber}, Col ${e.position.column}`;
  });

  editor.onDidChangeModelContent(() => {
    if (activePath === "BUILD.bazel") syncFromBazel();
    renderTabs();
    renderTree();
    updateCallsiteDecorations();
    scheduleSave();
  });

  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runFromTopBar());
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveNow({ flash: true }));

  function syncFromBazel() {
    const buildModel = models.get("BUILD.bazel");
    if (!buildModel) return;
    try {
      const { plan } = evaluateBuildBazel(buildModel.getValue(), snapshotFiles());
      $("sb-target").textContent = `//:${plan.binaryName}`;
      const nextAuto = formatDefaultRunCommand(plan);
      const runInput = $("run-cmd");
      if (!runInput.value.trim() || runInput.value.trim() === lastAutoCmd) {
        runInput.value = nextAuto;
      }
      lastAutoCmd = nextAuto;
    } catch {}
  }

  function openFile(path) {
    if (!models.has(path)) return;
    activePath = path;
    if (!openTabs.includes(path)) openTabs.push(path);
    const parts = path.split("/");
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : parts[i];
      expandedDirs.add(acc);
    }
    editor.setModel(models.get(path));
    $("sb-lang").textContent = fileInfo(path).label;
    renderTabs();
    renderTree();
    updateCallsiteDecorations();
    scheduleSave();
    editor.focus();
  }

  function closeTab(path) {
    const idx = openTabs.indexOf(path);
    if (idx === -1) return;
    openTabs.splice(idx, 1);
    if (activePath === path) {
      activePath = openTabs[Math.max(0, idx - 1)] || openTabs[0] || allPaths[0];
      if (activePath && !openTabs.includes(activePath)) openTabs.push(activePath);
      if (activePath) openFile(activePath);
    } else {
      renderTabs();
      scheduleSave();
    }
  }

  function renderTabs() {
    $("vsc-tabs").innerHTML = openTabs.map((p) => {
      const info = fileInfo(p);
      const name = p.split("/").pop();
      const dirty = isDirty(p);
      const ep = escapeAttr(p);
      return `
        <div class="vsc-tab ${p === activePath ? "is-active" : ""}" data-tab="${ep}" title="${ep}">
          <span class="vsc-dot" style="background:${info.color}"></span>
          <span>${escapeAttr(name)}${dirty ? " ●" : ""}</span>
          <button type="button" class="vsc-tab-x" data-close="${ep}" aria-label="Close">×</button>
        </div>`;
    }).join("");
  }

  function renderTree() {
    const rootNode = buildDirTree(allPaths);
    const dirOrder = { abi: 0, glue: 1, src: 2 };
    const srcOrder = currentTpl.srcOrder || [];
    const out = [];

    const emitFile = (f, depth) => {
      const info = fileInfo(f.path);
      const pad = 22 + depth * 12;
      const canDelete = userFiles.has(f.path) && f.path !== "BUILD.bazel";
      const ep = escapeAttr(f.path);
      out.push(`
        <div class="vsc-file ${f.path === activePath ? "is-active" : ""}" data-file="${ep}" style="padding-left:${pad}px" title="${ep}" role="button" tabindex="0">
          <span class="vsc-dot" style="background:${info.color}"></span>
          <span class="vsc-fname">${escapeAttr(f.name)}</span>
          ${isDirty(f.path) ? `<span class="vsc-dirty" title="Modified">●</span>` : ""}
          ${canDelete ? `<button type="button" class="vsc-del-btn" data-del="${ep}" title="Delete ${ep}" aria-label="Delete ${ep}">×</button>` : ""}
        </div>`);
    };

    const walk = (node, depth) => {
      const sortedFiles = [...node.files].sort((a, b) => {
        if (depth === 0) return a.name === "BUILD.bazel" ? -1 : b.name === "BUILD.bazel" ? 1 : a.name.localeCompare(b.name);
        const ia = srcOrder.indexOf(a.path), ib = srcOrder.indexOf(b.path);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
      if (depth === 0) sortedFiles.forEach((f) => emitFile(f, depth));

      const dirs = [...node.dirs.values()].sort((a, b) => (dirOrder[a.name] ?? 9) - (dirOrder[b.name] ?? 9) || a.name.localeCompare(b.name));
      for (const d of dirs) {
        const isOpen = expandedDirs.has(d.path);
        out.push(`
          <button type="button" class="vsc-dir" data-dir="${escapeAttr(d.path)}" style="padding-left:${10 + depth * 12}px">
            <span class="vsc-chev">${isOpen ? "▾" : "▸"}</span>
            <span>${escapeAttr(d.name)}</span>
          </button>`);
        if (isOpen) walk(d, depth + 1);
      }
      if (depth > 0) sortedFiles.forEach((f) => emitFile(f, depth));
    };

    walk(rootNode, 0);
    $("vsc-tree").innerHTML = out.join("");
  }

  function setStatus(text, kind = "", progress) {
    const el = $("console-status");
    el.textContent = text;
    el.className = `vsc-console-status ${kind === "ok" ? "is-ok" : kind === "error" ? "is-err" : ""}`;
    const bar = $("vsc-progress");
    const known = typeof progress === "number";
    bar.hidden = !known;
    bar.classList.toggle("is-busy", progress === -1);
    if (known && progress >= 0) bar.firstElementChild.style.width = `${(progress * 100).toFixed(1)}%`;
  }

  function logOut(line) {
    const out = $("vsc-output");
    out.textContent += (out.textContent ? "\n" : "") + line;
    out.scrollTop = out.scrollHeight;
  }

  function stopRunning() {
    if (runningId === null) return;
    BazelRunner.kill();
    runningId = null;
    $("btn-run").textContent = "▶ Run";
    $("btn-run").classList.remove("is-running");
    setStatus("Stopped", "error");
    logOut("^C Stopped.");
  }

  function createNewFile(rawPath) {
    const clean = String(rawPath || "")
      .trim()
      .replace(/\\/g, "/")
      .replace(/^(?:\.\/|\/)+/, "")
      .replace(/\/+/g, "/");
    if (!clean || clean.endsWith("/") || clean.split("/").some((seg) => !seg || seg === "." || seg === "..")) {
      setStatus("Invalid file path (e.g. src/helper.c, src/util.py, src/Helper.java)", "error");
      return false;
    }
    if (models.has(clean)) {
      openFile(clean);
      setStatus(`Opened existing ${clean}`, "");
      return true;
    }
    const content = starterContentFor(clean);
    const uri = monaco.Uri.parse(`file:///ws${uriEpoch}/${clean}`);
    models.set(clean, monaco.editor.createModel(content, fileInfo(clean).monaco, uri));
    allPaths.push(clean);
    allPaths.sort();
    userFiles.add(clean);
    openFile(clean);
    saveNow();
    setStatus(`Created ${clean}`, "ok");
    return true;
  }

  function deleteUserFile(path) {
    if (!path || path === "BUILD.bazel" || !userFiles.has(path)) return;
    userFiles.delete(path);
    allPaths = allPaths.filter((p) => p !== path);
    const model = models.get(path);
    if (openTabs.includes(path)) {
      closeTab(path);
    }
    models.delete(path);
    if (model) model.dispose();
    renderTabs();
    renderTree();
    syncFromBazel();
    saveNow();
    setStatus(`Deleted ${path}`, "");
  }

  function loadTemplate(tplId, { reset = false } = {}) {
    if (runningId !== null) stopRunning();
    if (!reset && currentTpl && models.size > 0) saveNow();
    if (reset) clearSavedTemplate(tplId);

    restoring = true;
    currentTpl = IDE_TEMPLATES[tplId] || IDE_TEMPLATES.fib;
    uriEpoch++;

    editor.setModel(null);
    for (const m of models.values()) m.dispose();
    models.clear();

    baseFiles = { ...currentTpl.files };
    allPaths = Object.keys(baseFiles).sort();
    userFiles = new Set();
    expandedDirs = new Set(["abi", "glue", "src"]);

    const saved = reset ? null : readSavedTemplate(currentTpl.id);

    for (const p of allPaths) {
      const text = saved && saved.edits && typeof saved.edits[p] === "string" ? saved.edits[p] : baseFiles[p];
      const uri = monaco.Uri.parse(`file:///ws${uriEpoch}/${p}`);
      models.set(p, monaco.editor.createModel(text, fileInfo(p).monaco, uri));
    }

    if (saved && Array.isArray(saved.userFiles)) {
      for (const up of saved.userFiles) {
        if (!models.has(up) && saved.edits && typeof saved.edits[up] === "string") {
          const uri = monaco.Uri.parse(`file:///ws${uriEpoch}/${up}`);
          models.set(up, monaco.editor.createModel(saved.edits[up], fileInfo(up).monaco, uri));
          allPaths.push(up);
          userFiles.add(up);
        }
      }
      allPaths.sort();
    }

    if (saved && Array.isArray(saved.expandedDirs)) {
      expandedDirs = new Set(saved.expandedDirs);
    }

    const savedTabs = saved && Array.isArray(saved.openTabs)
      ? saved.openTabs.filter((p) => models.has(p))
      : [];
    openTabs = savedTabs.length ? savedTabs : currentTpl.openTabs.filter((p) => models.has(p));
    activePath = saved && saved.activePath && models.has(saved.activePath)
      ? saved.activePath
      : (models.has(currentTpl.active) ? currentTpl.active : allPaths[0]);

    $("tpl-select").value = currentTpl.id;
    $("gh-link").href = currentTpl.githubUrl;
    const restoredCmd = saved && typeof saved.runCmd === "string" && saved.runCmd.trim()
      ? saved.runCmd
      : currentTpl.defaultCommand;
    $("run-cmd").value = restoredCmd;
    lastAutoCmd = currentTpl.defaultCommand;
    $("term-input").placeholder = `${currentTpl.defaultCommand} | bazel query //... | bazel clean`;
    const restoredNote = saved && Object.keys(saved.edits || {}).length
      ? ` (restored ${Object.keys(saved.edits).length} auto-saved file${Object.keys(saved.edits).length === 1 ? "" : "s"})`
      : "";
    $("vsc-output").textContent = `$ ${restoredCmd}\nReady (${currentTpl.label}${restoredNote}). Edit files or add new ones with +, then press ▶ Run (or Cmd/Ctrl+Enter).\n`;
    setStatus("");
    setSaveIndicator(saved ? "Saved" : "Auto-save on");

    syncFromBazel();
    openFile(activePath);
    restoring = false;
    try { localStorage.setItem(`${STORAGE_PREFIX}active_tpl`, currentTpl.id); } catch {}
  }

  function parseRunArgs(rawCmd, plan) {
    const afterSep = rawCmd.includes("--") ? rawCmd.slice(rawCmd.indexOf("--") + 2).trim() : "";
    const argStr = afterSep || rawCmd.replace(/^bazel\s+run\s+\S+\s*/i, "").trim();

    if (plan.mode === "chain") {
      let val = plan.defaultValue ?? 1;
      const mVal = argStr.match(/--value(?:=|\s+)(-?\d+)/i) || argStr.match(/(?:^|\s)(-?\d+)(?:\s|$)/);
      if (mVal) val = mVal[1];

      let chainOverride = null;
      const mChain = argStr.match(/--chain(?:=|\s+)([a-z0-9_+,.-]+)/i);
      if (mChain) {
        chainOverride = mChain[1].split(",").map((s) => s.trim()).filter(Boolean);
      }
      return { initialValue: String(val), chainOverride };
    }

    let n = plan.defaultN ?? 10;
    const mN = argStr.match(/--n(?:=|\s+)(\d+)/i) || argStr.match(/(?:^|\s)(\d+)(?:\s|$)/);
    if (mN) n = Number(mN[1]);

    let entryOverride = null;
    const mEntry = argStr.match(/--entry(?:=|\s+)([a-z0-9_]+)/i);
    if (mEntry) entryOverride = mEntry[1];

    return { n, entryOverride };
  }

  function triggerWorkspaceRun(rawCmd) {
    const curFiles = snapshotFiles();
    let evaluated;
    try {
      evaluated = evaluateBuildBazel(curFiles["BUILD.bazel"], curFiles);
    } catch (err) {
      setStatus(err.message, "error");
      logOut(`\n$ ${rawCmd}\nERROR: ${err.message}`);
      return;
    }

    const { targets, plan } = evaluated;
    $("sb-target").textContent = `//:${plan.binaryName}`;

    const parsed = parseRunArgs(rawCmd, plan);
    if (plan.mode !== "chain") {
      if (!Number.isInteger(parsed.n) || parsed.n < 0 || parsed.n > 50) {
        setStatus("n must be an integer between 0 and 50", "error");
        logOut(`\n$ ${rawCmd}\nERROR: n must be an integer between 0 and 50`);
        return;
      }
      if (parsed.entryOverride) plan.entry = parsed.entryOverride;
    }

    const btn = $("btn-run");
    btn.textContent = "■ Stop";
    btn.classList.add("is-running");
    setStatus(`Running //:${plan.binaryName}…`, "", -1);
    logOut(`\n$ ${rawCmd}`);
    logOut(`INFO: Analyzed //:${plan.binaryName} (${targets.length} targets from BUILD.bazel).`);

    const anyHdrDirty = allPaths.some((p) => (p.endsWith(".h") || p.endsWith(".hpp")) && isDirty(p));
    const dirty = {
      c: anyDirty(plan.c?.srcs) || anyDirty(plan.c?.hdrs),
      cpp: anyDirty(plan.cpp?.srcs) || anyDirty(plan.cpp?.hdrs),
      abi: isDirty("abi/fib_abi.h") || isDirty("abi/chain_abi.h"),
      hdrs: anyHdrDirty,
      go: anyDirty(plan.go?.srcs),
    };

    let needsJvm = false;
    const javaSrcs = plan.java?.srcs || (plan.java?.src ? [plan.java.src] : []);
    if (plan.mode === "chain") {
      const chainItems = parsed.chainOverride || plan.chain || [];
      needsJvm = chainItems.some((c) => c === 8 || String(c).toLowerCase() === "java");
    } else {
      const entryOrder = ["c_fib", "cpp_fib", "js_fib", "rust_fib", "zig_fib", "swift_fib", "go_fib", "py_fib", "java_fib"];
      const entryIdx = Math.max(0, entryOrder.indexOf(plan.entry));
      const hopsToJava = (8 - entryIdx + 9) % 9;
      needsJvm =
        parsed.n > hopsToJava ||
        plan.entry === "java_fib" ||
        anyDirty(javaSrcs) ||
        javaSrcs.length > 1 ||
        (plan.java?.driver ? isDirty(plan.java.driver) : false);
    }

    const id = BazelRunner.startWorkspace(
      {
        n: parsed.n,
        initialValue: parsed.initialValue,
        chainOverride: parsed.chainOverride,
        plan,
        files: curFiles,
        dirty,
        needsJvm,
      },
      (msg) => {
        if (runningId !== id) return;
        if (msg.type === "bazel_log") {
          logOut(msg.line);
        } else if (msg.type === "status") {
          setStatus(msg.text, "", msg.progress);
        } else if (msg.type === "done_workspace") {
          runningId = null;
          btn.textContent = "▶ Run";
          btn.classList.remove("is-running");
          const activeLangs = msg.counts.filter((c) => c > 0).length;
          const buildNote = msg.buildMs ? ` · build ${msg.buildMs}ms` : "";
          const summary = `${msg.entry}(${msg.n}) = ${msg.value} · ${msg.totalCalls} calls · ${activeLangs}/9 langs · depth ${msg.maxDepth}${buildNote} · ${msg.runMs}ms`;
          setStatus(summary, "ok");
          logOut(`✓ ${summary}`);
          logOut("  Calls: " + RING_NAMES.map((name, i) => `${name}=${msg.counts[i]}`).join("  "));
          const lines = msg.trace ? msg.trace.split("\n") : [];
          const preview = lines.slice(0, 40).join("\n");
          if (preview) logOut(preview + (lines.length > 40 ? "\n  …" : ""));
        } else if (msg.type === "done_workspace_chain") {
          runningId = null;
          btn.textContent = "▶ Run";
          btn.classList.remove("is-running");
          const buildNote = msg.buildMs ? ` · build ${msg.buildMs}ms` : "";
          const summary = `Int(${msg.initialValue}) → ${msg.finalValue} · ${msg.chain.length} hops · depth ${msg.maxDepth}${buildNote} · ${msg.runMs}ms`;
          setStatus(summary, "ok");
          logOut(`✓ ${summary}`);
          logOut("  Chain: " + msg.chain.map((i) => CHAIN_NAMES[i] || i).join(" → "));
          if (msg.trace) logOut(msg.trace);
        } else if (msg.type === "error") {
          runningId = null;
          btn.textContent = "▶ Run";
          btn.classList.remove("is-running");
          setStatus("Failed", "error");
          logOut(`ERROR: ${msg.message}`);
        }
      }
    );
    runningId = id;
  }

  function handleCommand(raw, { fromTopBar = false } = {}) {
    const cmd = String(raw || "").trim();
    if (!cmd) return;
    if (cmd === "clear") { $("vsc-output").textContent = ""; return; }
    if (cmd === "reset") {
      loadTemplate(currentTpl.id, { reset: true });
      logOut("Workspace reset to template defaults (cleared saved edits).");
      return;
    }
    if (cmd === "bazel clean") {
      logOut(`\n$ ${cmd}`);
      BazelRunner.kill();
      logOut("INFO: Cleaned WASM workers and action cache.");
      setStatus("Cleaned cache", "");
      return;
    }
    if (cmd.startsWith("bazel query")) {
      logOut(`\n$ ${cmd}`);
      try {
        const { targets } = evaluateBuildBazel(models.get("BUILD.bazel").getValue(), snapshotFiles());
        for (const t of targets) logOut(`//:${t.attrs.name} (${t.rule})`);
      } catch (e) { logOut(`ERROR: ${e.message}`); }
      return;
    }
    if (cmd.startsWith("bazel build")) {
      logOut(`\n$ ${cmd}`);
      try {
        const { targets, plan } = evaluateBuildBazel(models.get("BUILD.bazel").getValue(), snapshotFiles());
        const detail = plan.mode === "chain"
          ? `mode=chain, hops=${plan.chain.length}`
          : `entry=${plan.entry}, cpp copts=${JSON.stringify(plan.cpp?.copts)}`;
        logOut(`INFO: Analyzed ${targets.length} targets (${detail}).`);
      } catch (e) { logOut(`ERROR: ${e.message}`); }
      return;
    }
    if (cmd.startsWith("bazel run") || fromTopBar) {
      if (!fromTopBar) $("run-cmd").value = cmd;
      triggerWorkspaceRun(cmd);
      return;
    }
    logOut(`\n$ ${cmd}`);
    logOut(`Commands: ${currentTpl.defaultCommand} | bazel build //:all | bazel query //... | bazel clean | reset | clear`);
  }

  function runFromTopBar() {
    if (runningId !== null) {
      stopRunning();
      return;
    }
    const raw = $("run-cmd").value.trim() || currentTpl.defaultCommand;
    $("run-cmd").value = raw;
    handleCommand(raw, { fromTopBar: true });
  }

  // Events: Titlebar
  $("tpl-select").addEventListener("change", (e) => loadTemplate(e.target.value));
  $("run-cmd").addEventListener("input", () => scheduleSave());
  $("run-form").addEventListener("submit", (e) => {
    e.preventDefault();
    saveNow();
    runFromTopBar();
  });
  $("btn-reset-ws").addEventListener("click", () => {
    loadTemplate(currentTpl.id, { reset: true });
    setStatus("Reset workspace to defaults", "");
  });

  // Events: Explorer (+ New File, Delete user file, open file, toggle dir)
  const newfileRow = $("newfile-row");
  const newfileInput = $("newfile-input");

  const closeNewFileInput = () => {
    newfileRow.hidden = true;
    newfileInput.value = "";
  };

  $("btn-new-file").addEventListener("click", () => {
    newfileRow.hidden = false;
    newfileInput.value = "";
    newfileInput.focus();
  });

  newfileInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeNewFileInput();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const val = newfileInput.value;
      closeNewFileInput();
      createNewFile(val);
    }
  });

  newfileInput.addEventListener("blur", () => {
    if (!newfileRow.hidden) closeNewFileInput();
  });

  $("vsc-tree").addEventListener("click", (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      e.stopPropagation();
      deleteUserFile(del.dataset.del);
      return;
    }
    const dir = e.target.closest("[data-dir]");
    if (dir) {
      const p = dir.dataset.dir;
      if (expandedDirs.has(p)) expandedDirs.delete(p); else expandedDirs.add(p);
      renderTree();
      scheduleSave();
      return;
    }
    const f = e.target.closest("[data-file]");
    if (f) openFile(f.dataset.file);
  });

  $("vsc-tabs").addEventListener("click", (e) => {
    const x = e.target.closest("[data-close]");
    if (x) { e.stopPropagation(); closeTab(x.dataset.close); return; }
    const t = e.target.closest("[data-tab]");
    if (t) openFile(t.dataset.tab);
  });

  $("btn-clear").addEventListener("click", () => { $("vsc-output").textContent = ""; });
  $("term-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("term-input").value;
    $("term-input").value = "";
    handleCommand(v);
  });

  // Quick Open (Cmd/Ctrl+P)
  let qoList = [], qoIdx = 0;
  const openQO = () => {
    $("qo-modal").hidden = false;
    $("qo-input").value = "";
    renderQO("");
    $("qo-input").focus();
  };
  const closeQO = () => { $("qo-modal").hidden = true; };
  const renderQO = (q) => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    qoList = allPaths.filter((p) => terms.every((t) => p.toLowerCase().includes(t)));
    qoIdx = 0;
    $("qo-list").innerHTML = qoList.map((p, i) => `
      <button type="button" class="vsc-qo-item ${i === 0 ? "is-sel" : ""}" data-qo="${escapeAttr(p)}">
        <span class="vsc-dot" style="background:${fileInfo(p).color}"></span><span>${escapeAttr(p)}</span>
      </button>`).join("");
  };
  $("qo-modal").addEventListener("click", (e) => {
    if (e.target === $("qo-modal")) closeQO();
    const it = e.target.closest("[data-qo]");
    if (it) { closeQO(); openFile(it.dataset.qo); }
  });
  $("qo-input").addEventListener("input", (e) => renderQO(e.target.value));
  $("qo-input").addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeQO();
    if (e.key === "ArrowDown") { e.preventDefault(); qoIdx = Math.min(qoList.length - 1, qoIdx + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); qoIdx = Math.max(0, qoIdx - 1); }
    else if (e.key === "Enter" && qoList[qoIdx]) { e.preventDefault(); closeQO(); openFile(qoList[qoIdx]); return; }
    [...$("qo-list").children].forEach((el, i) => el.classList.toggle("is-sel", i === qoIdx));
  });
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "p") { e.preventDefault(); openQO(); }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveNow({ flash: true }); }
  });
  window.addEventListener("beforeunload", () => saveNow());

  // Resizable splitters
  $("vsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const sx = e.clientX, sw = $("vsc-sidebar").offsetWidth;
    const mv = (ev) => { $("vsc-sidebar").style.width = `${Math.max(160, Math.min(420, sw + ev.clientX - sx))}px`; };
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  });
  $("hsplit").addEventListener("mousedown", (e) => {
    e.preventDefault();
    const sy = e.clientY, sh = $("vsc-console").offsetHeight;
    const mv = (ev) => { $("vsc-console").style.height = `${Math.max(80, Math.min(window.innerHeight * 0.7, sh - (ev.clientY - sy)))}px`; };
    const up = () => { window.removeEventListener("mousemove", mv); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", mv);
    window.addEventListener("mouseup", up);
  });

  let initialTpl = "fib";
  try {
    const savedTpl = localStorage.getItem(`${STORAGE_PREFIX}active_tpl`);
    if (savedTpl && savedTpl in IDE_TEMPLATES) initialTpl = savedTpl;
  } catch {}
  loadTemplate(initialTpl);
}

boot().catch((err) => {
  const el = document.getElementById("vsc-output");
  if (el) el.textContent += `\nERROR: ${err}`;
  console.error(err);
});
