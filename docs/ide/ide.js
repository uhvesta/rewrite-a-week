// Minimal, uncluttered VS Code Remote IDE powered by Monaco Editor + in-browser Bazel + real WASM toolchains.
import { evaluateBuildBazel } from "./bazel_browser.js";
import { WORKSPACE_FILES } from "./workspace_files.js";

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

// Cross-language FFI call-site jump rules inside Monaco
const FFI_CALLS = [
  { re: /#include\s+"abi\/fib_abi\.h"/g,                 target: "abi/fib_abi.h" },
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
  { re: /rt\.callCpp\s*\([^)\n]*\)/g,                    target: "src/cpp_fib.cc" },
  { re: /rt\.callJs\s*\([^)\n]*\)/g,                     target: "src/js_fib.mjs" },
  { re: /rt\.callRust\s*\([^)\n]*\)/g,                   target: "src/rust_fib.rs" },
  { re: /rt\.callZig\s*\([^)\n]*\)/g,                    target: "src/zig_fib.zig" },
  { re: /rt\.callSwift\s*\([^)\n]*\)/g,                  target: "src/swift_fib.swift" },
  { re: /rt\.callGo\s*\([^)\n]*\)/g,                     target: "src/go_fib.go" },
  { re: /"(src\/[^"]+|abi\/[^"]+|glue\/[^"]+)"/g,        target: null },
];

const RING_NAMES = ["C", "C++", "JavaScript", "Rust", "Zig", "Swift", "Go", "Python", "Java"];

// --- Real Browser WASM Runner (reuses ../playground/worker.js + ../playground/jvm_worker.js)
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
        type: "prepare", id, javaSource: DEFAULT_JAVA_HOP, javaFibSource, driverSource, javacopts,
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
          onMessage({ type: "bazel_log", line: `[jvm] Compiling //:${plan.java.name} (${plan.java.src} + ${plan.java.driver}) with @openjdk27//javac` });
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

async function boot() {
  ensureCrossOriginIsolation();
  const $ = (id) => document.getElementById(id);

  const monaco = await loadMonaco();

  const files = { ...WORKSPACE_FILES };
  const allPaths = Object.keys(files).sort();
  const models = new Map();
  for (const p of allPaths) {
    models.set(p, monaco.editor.createModel(files[p], fileInfo(p).monaco, monaco.Uri.parse(`file:///${p}`)));
  }

  const expandedDirs = new Set(["abi", "glue", "src"]);
  let openTabs = ["BUILD.bazel", "src/cpp_fib.cc", "glue/wasm_imports.js", "abi/fib_abi.h"];
  let activePath = "src/cpp_fib.cc";
  let runningId = null;
  let ffiDecoIds = [];
  let activeLinkRanges = [];

  const isDirty = (p) => models.get(p).getValue() !== WORKSPACE_FILES[p];
  const snapshotFiles = () => Object.fromEntries(allPaths.map((p) => [p, models.get(p).getValue()]));

  // Create real VS Code Monaco Editor
  const editor = monaco.editor.create($("vsc-editor"), {
    model: models.get(activePath),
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
          const target = rule.target || m[1];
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
              hoverMessage: { value: `**Cross-language FFI call** → \`${target}\` *(Cmd/Ctrl+Click to open)*` },
            },
          });
        }
      }
    }
    activeLinkRanges = links;
    ffiDecoIds = editor.deltaDecorations(ffiDecoIds, decos);
  }

  // Cmd/Ctrl+Click (or normal click with Cmd/Ctrl) on any underlined FFI call jumps straight to the target file!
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
  });

  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => triggerRun());

  function syncFromBazel() {
    try {
      const { plan } = evaluateBuildBazel(models.get("BUILD.bazel").getValue(), snapshotFiles());
      $("entry-label").textContent = `${plan.entry}(`;
      $("sb-target").textContent = `//:${plan.binaryName}`;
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
    editor.focus();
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

  function renderTabs() {
    $("vsc-tabs").innerHTML = openTabs.map((p) => {
      const info = fileInfo(p);
      const name = p.split("/").pop();
      const dirty = isDirty(p);
      return `
        <div class="vsc-tab ${p === activePath ? "is-active" : ""}" data-tab="${p}" title="${p}">
          <span class="vsc-dot" style="background:${info.color}"></span>
          <span>${name}${dirty ? " ●" : ""}</span>
          <button type="button" class="vsc-tab-x" data-close="${p}" aria-label="Close">×</button>
        </div>`;
    }).join("");
  }

  function renderTree() {
    const rootNode = buildDirTree(allPaths);
    const dirOrder = { abi: 0, glue: 1, src: 2 };
    const srcOrder = ["src/c_fib.c", "src/cpp_fib.cc", "src/js_fib.mjs", "src/rust_fib.rs", "src/zig_fib.zig", "src/swift_fib.swift", "src/go_fib.go", "src/py_fib.py", "src/JavaFib.java"];
    const out = [];

    const emitFile = (f, depth) => {
      const info = fileInfo(f.path);
      const pad = 22 + depth * 12;
      out.push(`
        <button type="button" class="vsc-file ${f.path === activePath ? "is-active" : ""}" data-file="${f.path}" style="padding-left:${pad}px" title="${f.path}">
          <span class="vsc-dot" style="background:${info.color}"></span>
          <span class="vsc-fname">${f.name}</span>
          ${isDirty(f.path) ? `<span class="vsc-dirty">●</span>` : ""}
        </button>`);
    };

    const walk = (node, depth) => {
      const sortedFiles = [...node.files].sort((a, b) => {
        if (depth === 0) return a.name === "BUILD.bazel" ? -1 : b.name === "BUILD.bazel" ? 1 : a.name.localeCompare(b.name);
        const ia = srcOrder.indexOf(a.path), ib = srcOrder.indexOf(b.path);
        return ia !== -1 && ib !== -1 ? ia - ib : a.name.localeCompare(b.name);
      });
      if (depth === 0) sortedFiles.forEach((f) => emitFile(f, depth));

      const dirs = [...node.dirs.values()].sort((a, b) => (dirOrder[a.name] ?? 9) - (dirOrder[b.name] ?? 9));
      for (const d of dirs) {
        const isOpen = expandedDirs.has(d.path);
        out.push(`
          <button type="button" class="vsc-dir" data-dir="${d.path}" style="padding-left:${10 + depth * 12}px">
            <span class="vsc-chev">${isOpen ? "▾" : "▸"}</span>
            <span>${d.name}</span>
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

  function triggerRun(overrideN) {
    const btn = $("btn-run");
    if (runningId !== null) {
      BazelRunner.kill();
      runningId = null;
      btn.textContent = "▶ Run";
      btn.classList.remove("is-running");
      setStatus("Stopped", "error");
      logOut("^C Stopped.");
      return;
    }

    const curFiles = snapshotFiles();
    let evaluated;
    try {
      evaluated = evaluateBuildBazel(curFiles["BUILD.bazel"], curFiles);
    } catch (err) {
      setStatus(err.message, "error");
      logOut(`\n$ bazel run //:polyglot_fib\nERROR: ${err.message}`);
      return;
    }

    const { targets, plan } = evaluated;
    const n = overrideN !== undefined ? overrideN : Number($("fib-n").value);
    if (!Number.isInteger(n) || n < 0 || n > 50) {
      setStatus("n must be an integer between 0 and 50", "error");
      return;
    }
    $("fib-n").value = String(n);
    $("entry-label").textContent = `${plan.entry}(`;
    $("sb-target").textContent = `//:${plan.binaryName}`;

    btn.textContent = "■ Stop";
    btn.classList.add("is-running");
    setStatus(`Running //:${plan.binaryName}…`, "", -1);
    logOut(`\n$ bazel run //:${plan.binaryName} -- ${n}`);
    logOut(`INFO: Analyzed //:${plan.binaryName} (${targets.length} targets from BUILD.bazel).`);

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
      { n, plan, files: curFiles, dirty, needsJvm },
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
          const preview = msg.trace.split("\n").slice(0, 40).join("\n");
          if (preview) logOut(preview + (msg.trace.split("\n").length > 40 ? "\n  …" : ""));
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

  function handleCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    logOut(`\n$ ${cmd}`);
    if (cmd === "clear") { $("vsc-output").textContent = ""; return; }
    if (cmd === "reset") {
      for (const p of allPaths) models.get(p).setValue(WORKSPACE_FILES[p]);
      syncFromBazel();
      renderTabs();
      renderTree();
      logOut("Workspace reset to defaults.");
      return;
    }
    if (cmd === "bazel clean") {
      BazelRunner.kill();
      logOut("INFO: Cleaned WASM workers and action cache.");
      return;
    }
    if (cmd.startsWith("bazel query")) {
      try {
        const { targets } = evaluateBuildBazel(models.get("BUILD.bazel").getValue(), snapshotFiles());
        for (const t of targets) logOut(`//:${t.attrs.name} (${t.rule})`);
      } catch (e) { logOut(`ERROR: ${e.message}`); }
      return;
    }
    if (cmd.startsWith("bazel build")) {
      try {
        const { targets, plan } = evaluateBuildBazel(models.get("BUILD.bazel").getValue(), snapshotFiles());
        logOut(`INFO: Analyzed ${targets.length} targets (entry=${plan.entry}, cpp copts=${JSON.stringify(plan.cpp?.copts)}).`);
      } catch (e) { logOut(`ERROR: ${e.message}`); }
      return;
    }
    if (cmd.startsWith("bazel run")) {
      const m = cmd.match(/--\s*(\d+)/);
      triggerRun(m ? Number(m[1]) : undefined);
      return;
    }
    logOut("Commands: bazel run //:polyglot_fib -- <n> | bazel build //:all | bazel query //... | bazel clean | reset | clear");
  }

  // Events
  $("vsc-tree").addEventListener("click", (e) => {
    const dir = e.target.closest("[data-dir]");
    if (dir) {
      const p = dir.dataset.dir;
      if (expandedDirs.has(p)) expandedDirs.delete(p); else expandedDirs.add(p);
      renderTree();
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

  $("btn-run").addEventListener("click", () => triggerRun());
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
      <button type="button" class="vsc-qo-item ${i === 0 ? "is-sel" : ""}" data-qo="${p}">
        <span class="vsc-dot" style="background:${fileInfo(p).color}"></span><span>${p}</span>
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
  });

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

  syncFromBazel();
  openFile(activePath);
}

boot().catch((err) => {
  const el = document.getElementById("vsc-output");
  if (el) el.textContent += `\nERROR: ${err}`;
  console.error(err);
});
