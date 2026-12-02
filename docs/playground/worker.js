// Polyglot 9-Language Tagged-Union FFI Chain Web Worker — 100% REAL toolchains in WebAssembly.
//
//   0 C          : Bazel @llvm c_hop.wasm, OR live-compiled by REAL LLVM 22 clang + wasm-ld (@yowasp/clang)
//   1 C++        : Bazel @llvm cpp_hop.wasm, OR live-compiled by REAL LLVM 22 clang++ + wasm-ld (@yowasp/clang)
//   2 Rust       : Bazel @rules_rust rust_hop.wasm (enum PolyglotVal)
//   3 Zig        : Bazel @rules_zig zig_hop.wasm (union(enum) PolyglotVal)
//   4 Swift      : Bazel @swift_toolchains swift_hop.wasm (Embedded Swift 6.4.2 enum PolyglotVal)
//   5 Go         : Bazel @rules_go go_hop.wasm, OR live-compiled by REAL Go 1.27 cmd/compile.wasm + cmd/link.wasm
//   6 Python     : REAL CPython compiled to WebAssembly (Pyodide, @dataclass + match)
//   7 JavaScript : Native Browser JS engine (discriminated union)
//   8 Java       : REAL OpenJDK 27 (javac + HotSpot Zero VM via uhvesta/browser-jvm, sealed records)
"use strict";

const LANG_META = {
  0: { key: "c",          name: "C",          runtime: "LLVM clang wasm32 (tagged union)" },
  1: { key: "cpp",        name: "C++",        runtime: "LLVM clang++ wasm32 (tagged union)" },
  2: { key: "rust",       name: "Rust",       runtime: "rustc 1.100 wasm32 (enum)" },
  3: { key: "zig",        name: "Zig",        runtime: "zig 0.17 wasm32 (union(enum))" },
  4: { key: "swift",      name: "Swift",      runtime: "Embedded Swift 6.4 (enum)" },
  5: { key: "go",         name: "Go",         runtime: "go 1.27 js/wasm (sealed interface)" },
  6: { key: "python",     name: "Python",     runtime: "CPython WASM Pyodide (match)" },
  7: { key: "javascript", name: "JavaScript", runtime: "Browser JS (discriminated union)" },
  8: { key: "java",       name: "Java",       runtime: "OpenJDK 27 Zero VM (sealed record)" },
};

const YOWASP_CLANG_URL = "https://cdn.jsdelivr.net/npm/@yowasp/clang@22.0.0-git20695-13/gen/bundle.js";

// Tagged union helpers: (tag: 0=Int, 1=Pair, 2=Ratio, pay: BigInt 64-bit)
const i32 = (x) => Number(BigInt.asIntN(32, BigInt(x)));
const packPair = (a, b) => BigInt.asIntN(64, (BigInt(a >>> 0) << 32n) | BigInt(b >>> 0));
const unpackPair = (raw) => {
  const u = BigInt.asUintN(64, BigInt(raw));
  return [i32(u >> 32n), i32(u & 0xffffffffn)];
};
function formatTagged(tag, pay) {
  if (tag === 1) { const [a, b] = unpackPair(pay); return `Pair(${a},${b})`; }
  if (tag === 2) { const [n, d] = unpackPair(pay); return `Ratio(${n}/${d})`; }
  return `Int(${BigInt(pay)})`;
}
function decodeTaggedJs(tag, pay) {
  if (tag === 1) { const [a, b] = unpackPair(pay); return { tag: "pair", a, b }; }
  if (tag === 2) { const [num, den] = unpackPair(pay); return { tag: "ratio", num, den }; }
  return { tag: "int", value: BigInt(pay) };
}
function encodeTaggedJs(v) {
  if (v.tag === "pair") return { tag: 1, pay: packPair(v.a, v.b) };
  if (v.tag === "ratio") return { tag: 2, pay: packPair(v.num, v.den) };
  return { tag: 0, pay: BigInt(v.value) };
}

// --- Minimal in-memory POSIX FS for Go cmd/compile.wasm + cmd/link.wasm
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const O = { O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_EXCL: 128, O_TRUNC: 512, O_APPEND: 1024, O_DIRECTORY: 65536 };
function fsError(code) { const e = new Error(code); e.code = code; return e; }

class MemFS {
  constructor() {
    this.constants = O; this.nodes = new Map(); this.fds = new Map();
    this.nextFd = 3; this.nextIno = 1; this.cwd = "/"; this.onOutput = () => {};
    this.mkdirAll("/");
  }
  resolve(p) {
    const parts = (p.startsWith("/") ? p : `${this.cwd}/${p}`).split("/");
    const out = [];
    for (const seg of parts) { if (seg === "" || seg === ".") continue; if (seg === "..") out.pop(); else out.push(seg); }
    return "/" + out.join("/");
  }
  parent(p) { const i = p.lastIndexOf("/"); return i <= 0 ? "/" : p.slice(0, i); }
  newNode(dir, data) { return { dir, data: data || new Uint8Array(0), size: data ? data.length : 0, shared: !!data, ino: this.nextIno++, mtimeMs: Date.now() }; }
  mkdirAll(p) { p = this.resolve(p); if (this.nodes.has(p)) return; if (p !== "/") this.mkdirAll(this.parent(p)); this.nodes.set(p, this.newNode(true)); }
  writeFile(p, data) { p = this.resolve(p); this.mkdirAll(this.parent(p)); this.nodes.set(p, this.newNode(false, data)); }
  readFile(p) { const n = this.nodes.get(this.resolve(p)); return n && !n.dir ? n.data.subarray(0, n.size) : null; }
  removeTree(p) { p = this.resolve(p); for (const k of [...this.nodes.keys()]) if (k === p || k.startsWith(p + "/")) this.nodes.delete(k); }
  statNode(node) {
    return {
      dev: 1, ino: node.ino, mode: node.dir ? S_IFDIR | 0o755 : S_IFREG | 0o644, nlink: 1,
      uid: 0, gid: 0, rdev: 0, size: node.dir ? 0 : node.size, blksize: 4096,
      blocks: Math.ceil(node.size / 512), atimeMs: node.mtimeMs, mtimeMs: node.mtimeMs, ctimeMs: node.mtimeMs,
      isDirectory: () => node.dir,
    };
  }
  grow(node, need) {
    if (node.shared || need > node.data.length) {
      const buf = new Uint8Array(Math.max(need, node.shared ? node.size : node.data.length * 2, 1024));
      buf.set(node.data.subarray(0, node.size)); node.data = buf; node.shared = false;
    }
  }
  open(p, flags, mode, cb) {
    p = this.resolve(p); let node = this.nodes.get(p);
    if (node && flags & O.O_CREAT && flags & O.O_EXCL) return cb(fsError("EEXIST"));
    if (!node) {
      if (!(flags & O.O_CREAT)) return cb(fsError("ENOENT"));
      const dir = this.nodes.get(this.parent(p)); if (!dir || !dir.dir) return cb(fsError("ENOENT"));
      node = this.newNode(false); this.nodes.set(p, node);
    }
    if (flags & O.O_DIRECTORY && !node.dir) return cb(fsError("ENOTDIR"));
    if (node.dir && flags & (O.O_WRONLY | O.O_RDWR)) return cb(fsError("EISDIR"));
    if (flags & O.O_TRUNC && !node.dir) { node.size = 0; node.mtimeMs = Date.now(); }
    const fd = this.nextFd++; this.fds.set(fd, { node, pos: 0, flags }); cb(null, fd);
  }
  close(fd, cb) { if (!this.fds.delete(fd)) return cb(fsError("EBADF")); cb(null); }
  read(fd, buf, off, len, pos, cb) {
    if (fd === 0) return cb(null, 0);
    const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF")); if (f.node.dir) return cb(fsError("EISDIR"));
    const p = pos == null ? f.pos : pos; const n = Math.max(0, Math.min(len, f.node.size - p));
    buf.set(f.node.data.subarray(p, p + n), off); if (pos == null) f.pos += n; cb(null, n);
  }
  writeSync(fd, buf) { if (fd === 1 || fd === 2) { this.onOutput(fd, buf.slice()); return buf.length; } throw fsError("EBADF"); }
  write(fd, buf, off, len, pos, cb) {
    if (fd === 1 || fd === 2) { this.onOutput(fd, buf.slice(off, off + len)); return cb(null, len); }
    const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF"));
    let p = pos == null ? f.pos : pos; if (f.flags & O.O_APPEND) p = f.node.size;
    this.grow(f.node, p + len); f.node.data.set(buf.subarray(off, off + len), p);
    f.node.size = Math.max(f.node.size, p + len); f.node.mtimeMs = Date.now();
    if (pos == null) f.pos = p + len; cb(null, len);
  }
  fstat(fd, cb) { const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF")); cb(null, this.statNode(f.node)); }
  stat(p, cb) { const n = this.nodes.get(this.resolve(p)); if (!n) return cb(fsError("ENOENT")); cb(null, this.statNode(n)); }
  lstat(p, cb) { this.stat(p, cb); }
  readdir(p, cb) {
    p = this.resolve(p); const n = this.nodes.get(p); if (!n) return cb(fsError("ENOENT")); if (!n.dir) return cb(fsError("ENOTDIR"));
    const prefix = p === "/" ? "/" : p + "/"; const names = [];
    for (const k of this.nodes.keys()) if (k !== p && k.startsWith(prefix) && !k.slice(prefix.length).includes("/")) names.push(k.slice(prefix.length));
    cb(null, names.sort());
  }
  mkdir(p, perm, cb) {
    p = this.resolve(p); if (this.nodes.has(p)) return cb(fsError("EEXIST"));
    const d = this.nodes.get(this.parent(p)); if (!d || !d.dir) return cb(fsError("ENOENT"));
    this.nodes.set(p, this.newNode(true)); cb(null);
  }
  unlink(p, cb) { p = this.resolve(p); const n = this.nodes.get(p); if (!n) return cb(fsError("ENOENT")); if (n.dir) return cb(fsError("EISDIR")); this.nodes.delete(p); cb(null); }
  rmdir(p, cb) { p = this.resolve(p); if (!this.nodes.has(p)) return cb(fsError("ENOENT")); this.nodes.delete(p); cb(null); }
  rename(from, to, cb) {
    from = this.resolve(from); to = this.resolve(to); if (!this.nodes.has(from)) return cb(fsError("ENOENT"));
    for (const [k, n] of [...this.nodes]) if (k === from || k.startsWith(from + "/")) { this.nodes.delete(k); this.nodes.set(to + k.slice(from.length), n); }
    cb(null);
  }
  ftruncate(fd, len, cb) { const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF")); this.grow(f.node, len); f.node.size = len; cb(null); }
  truncate(p, len, cb) { const n = this.nodes.get(this.resolve(p)); if (!n) return cb(fsError("ENOENT")); this.grow(n, len); n.size = len; cb(null); }
  fsync(fd, cb) { cb(null); } chmod(p, m, cb) { cb(null); } fchmod(fd, m, cb) { cb(null); }
  chown(p, u, g, cb) { cb(null); } fchown(fd, u, g, cb) { cb(null); } lchown(p, u, g, cb) { cb(null); }
  utimes(p, a, m, cb) { cb(null); } link(p, l, cb) { cb(fsError("EPERM")); } symlink(p, l, cb) { cb(fsError("EPERM")); } readlink(p, cb) { cb(fsError("EINVAL")); }
}

const memfs = new MemFS();
if (typeof globalThis.fs === "undefined") {
  globalThis.fs = memfs;
  globalThis.process = {
    getuid: () => 0, getgid: () => 0, geteuid: () => 0, getegid: () => 0, getgroups: () => [0],
    pid: 1, ppid: 0, umask: () => 0o022, cwd: () => memfs.cwd, chdir: (d) => { memfs.cwd = memfs.resolve(d); },
  };
  globalThis.path = { resolve: (...segs) => memfs.resolve(segs.join("/")) };
}

// --- SharedArrayBuffer synchronous bridge to real OpenJDK 27 (jvm_worker.js)
let jvmPort = null;
let jvmSabCtrl = null;
let jvmSabBytes = null;

function waitForJvmSignal() {
  if (!jvmSabCtrl || !jvmSabBytes) {
    throw new Error("OpenJDK 27 JVM bridge requires SharedArrayBuffer (reload page once for service worker isolation)");
  }
  Atomics.wait(jvmSabCtrl, 0, 0);
  const state = Atomics.load(jvmSabCtrl, 0);
  const len = Atomics.load(jvmSabCtrl, 1);
  const text = new TextDecoder().decode(jvmSabBytes.slice(0, len));
  Atomics.store(jvmSabCtrl, 0, 0);
  return { state, payload: JSON.parse(text) };
}

function runJvmHopSync(bTag, bPay) {
  Atomics.store(jvmSabCtrl, 0, 0);
  jvmPort.postMessage({ type: "hop", tag: bTag, pay: bPay.toString() });

  const ev1 = waitForJvmSignal();
  if (ev1.state === 3) throw new Error(ev1.payload.error || "OpenJDK error");
  if (ev1.state !== 1) throw new Error(`Unexpected JVM state ${ev1.state}`);

  const aTag = ev1.payload.aTag;
  const aPay = BigInt(ev1.payload.aPay);
  const rtLabel = `${ev1.payload.version} HotSpot Zero (sealed record)`;
  hostEnter(8, bTag, bPay, aTag, aPay, rtLabel);

  const res = hostNext(aTag, aPay);

  Atomics.store(jvmSabCtrl, 0, 0);
  jvmPort.postMessage({ type: "res", tag: res.tag, pay: res.pay.toString() });

  const ev2 = waitForJvmSignal();
  if (ev2.state === 3) throw new Error(ev2.payload.error || "OpenJDK error");
  if (ev2.state !== 2) throw new Error(`Unexpected JVM state ${ev2.state}`);

  const fTag = ev2.payload.fTag;
  const fPay = BigInt(ev2.payload.fPay);
  hostExit(8, fTag, fPay, rtLabel);
  return { tag: fTag, pay: fPay };
}

// --- Direct 9-Language Mutual-Recursive Fibonacci runtime ---
// Ring order (fibLangId 0..8):
//   0:C -> 1:C++ -> 2:JavaScript -> 3:Rust -> 4:Zig -> 5:Swift -> 6:Go -> 7:Python -> 8:Java -> 0:C
const FIB_TO_UI_LANG = [0, 1, 7, 2, 3, 4, 5, 6, 8];
const FIB_FN_NAMES = ["c_fib", "cpp_fib", "js_fib", "rust_fib", "zig_fib", "swift_fib", "go_fib", "py_fib", "JavaFib.fib"];
const FIB_NEXT_FN = ["cpp_fib", "js_fib", "rust_fib", "zig_fib", "swift_fib", "go_fib", "py_fib", "JavaFib.fib", "c_fib"];
const FIB_BRIDGE = [
  "WASM export c_fib(n: i32) → import env.cpp_fib(n)",
  "WASM export cpp_fib(n: i32) → direct JS import env.js_fib(n)",
  "Browser JS js_fib(n) → WASM export rust_fib(n)",
  "WASM export rust_fib(n: i32) → import env.zig_fib(n)",
  "WASM export zig_fib(n: i32) → import env.swift_fib(n)",
  "Embedded Swift swift_fib(n) → import env.go_fib(n)",
  "Go js.FuncOf(polyglotGoFib) → Pyodide wasmPyFib(n)",
  "Pyodide CPython py_fib(n) → OpenJDK 27 wasmJavaFib(n)",
  "OpenJDK 27 JavaFib.fib(n) → SharedArrayBuffer CALL_C → WASM c_fib(n)",
];
const FIB_TYPE_SIG = [
  "struct FibResult { int32_t value, calls; }",
  "struct FibResult { int32_t value, calls; }",
  "{ value: number, calls: number }",
  "enum FibExpr { Base(i32), Sum(FibResult, FibResult) }",
  "union(enum) FibNode { base: i32, sum: { a, b } }",
  "Embedded Swift FibResult (packed i64)",
  "type FibResult struct { Value, Calls int }",
  "@dataclass class FibResult(value: int, calls: int)",
  "public record FibResult(int value, int calls) {}",
];

const packFib = (value, calls) => BigInt.asUintN(64, (BigInt(calls >>> 0) << 32n) | BigInt(value >>> 0));
const unpackFib = (bits) => {
  const u = BigInt.asUintN(64, BigInt(bits));
  return { value: i32(u & 0xffffffffn), calls: i32(u >> 32n) };
};

let activeFib = null;

function fibHostEnter(fibLangId, n) {
  if (!activeFib) return;
  const uiId = FIB_TO_UI_LANG[fibLangId];
  const meta = LANG_META[uiId];
  const rt = activeFib.runtimeOverrides[uiId] || meta.runtime;
  activeFib.depth++;
  if (activeFib.depth > activeFib.maxDepth) activeFib.maxDepth = activeFib.depth;
  activeFib.counts[fibLangId]++;
  const callerFibId = activeFib.stack.length ? activeFib.stack[activeFib.stack.length - 1] : -1;
  activeFib.stack.push(fibLangId);

  const fnName = FIB_FN_NAMES[fibLangId];
  const nextFn = FIB_NEXT_FN[fibLangId];
  const nextUiId = FIB_TO_UI_LANG[(fibLangId + 1) % 9];
  const willRecurse = n > 1;
  if (activeFib.events.length < 600) {
    const ev = {
      kind: "enter",
      mode: "fib",
      langId: uiId,
      fibLangId,
      lang: meta.name,
      key: meta.key,
      fnName,
      n,
      runtime: rt,
      bridge: FIB_BRIDGE[fibLangId],
      typeSig: FIB_TYPE_SIG[fibLangId],
      callerLang: callerFibId >= 0 ? `${LANG_META[FIB_TO_UI_LANG[callerFibId]].name} (${FIB_FN_NAMES[callerFibId]})` : "Browser Host",
      calleeLang: willRecurse ? `${LANG_META[nextUiId].name} (${nextFn})` : null,
      depth: activeFib.depth,
      step: fibLangId,
      before: `${fnName}(${n})`,
      after: willRecurse ? `${nextFn}(${n - 1}) + ${nextFn}(${n - 2})` : `base case → FibResult(${n}, 1)`,
      bTag: 0,
      bHex: `n = ${n}`,
      aTag: 0,
      aHex: FIB_TYPE_SIG[fibLangId],
    };
    activeFib.events.push(ev);
    const indent = "  ".repeat(activeFib.depth - 1);
    activeFib.lines.push(`${indent}→ ${fnName}(${n}) [${meta.name}, depth=${activeFib.depth}]`);
  }
}

function fibHostExit(fibLangId, n, value) {
  if (!activeFib) return;
  const uiId = FIB_TO_UI_LANG[fibLangId];
  const meta = LANG_META[uiId];
  const rt = activeFib.runtimeOverrides[uiId] || meta.runtime;
  activeFib.stack.pop();
  const returnToFibId = activeFib.stack.length ? activeFib.stack[activeFib.stack.length - 1] : -1;
  const fnName = FIB_FN_NAMES[fibLangId];

  if (activeFib.events.length < 600) {
    const ev = {
      kind: "exit",
      mode: "fib",
      langId: uiId,
      fibLangId,
      lang: meta.name,
      key: meta.key,
      fnName,
      n,
      runtime: rt,
      bridge: FIB_BRIDGE[fibLangId],
      typeSig: FIB_TYPE_SIG[fibLangId],
      returnToLang: returnToFibId >= 0 ? `${LANG_META[FIB_TO_UI_LANG[returnToFibId]].name} (${FIB_FN_NAMES[returnToFibId]})` : "Browser Host",
      depth: activeFib.depth,
      step: fibLangId,
      value: `${fnName}(${n}) = ${value}`,
      fTag: 0,
      fHex: `FibResult { value: ${value} }`,
    };
    activeFib.events.push(ev);
    const indent = "  ".repeat(activeFib.depth - 1);
    activeFib.lines.push(`${indent}← ${fnName}(${n}) = ${value}`);
  }
  activeFib.depth--;
}

function runJavaFibSync(n) {
  fibHostEnter(8, n);
  Atomics.store(jvmSabCtrl, 0, 0);
  jvmPort.postMessage({ type: "fib", n });

  while (true) {
    const ev = waitForJvmSignal();
    if (ev.state === 3) throw new Error(ev.payload.error || "OpenJDK error");
    if (ev.state === 4) {
      // JavaFib.fib called PolyglotDriver.callCFib(m) -> invoke C WASM synchronously!
      const cRes = unpackFib(activeFib.cFib(ev.payload.n));
      Atomics.store(jvmSabCtrl, 0, 0);
      jvmPort.postMessage({ type: "fib_res", value: cRes.value, calls: cRes.calls });
    } else if (ev.state === 5) {
      const res = { value: ev.payload.value, calls: ev.payload.calls };
      if (ev.payload.version) {
        activeFib.runtimeOverrides[8] = `${ev.payload.version} HotSpot Zero (JavaFib.java)`;
      }
      fibHostExit(8, n, res.value);
      return res;
    } else {
      throw new Error(`Unexpected JVM fib state ${ev.state}`);
    }
  }
}

globalThis.wasmFibEnter = (fibLangId, n) => fibHostEnter(Number(fibLangId), Number(n));
globalThis.wasmFibExit = (fibLangId, n, val) => fibHostExit(Number(fibLangId), Number(n), Number(val));
globalThis.wasmPyFib = (n) => {
  const r = activeFib.pyFib(Number(n));
  return { value: Number(r.get(0)), calls: Number(r.get(1)) };
};
globalThis.wasmJavaFib = (n) => runJavaFibSync(Number(n));

const fibWasmImports = {
  env: {
    fib_enter: (langId, n) => fibHostEnter(langId, n),
    fib_exit: (langId, n, val) => fibHostExit(langId, n, val),
    cpp_fib: (n) => activeFib.cppFib(n),
    js_fib: (n) => {
      const r = activeFib.jsFib(n);
      return packFib(r.value, r.calls);
    },
    zig_fib: (n) => fibModules.zig.exports.zig_fib(n),
    swift_fib: (n) => fibModules.swift.exports.swift_fib(n),
    go_fib: (n) => {
      const r = globalThis.polyglotGoFib(n);
      return packFib(r.value, r.calls);
    },
  },
};

// --- Active chain call-stack state (synchronous tagged-union stack across all 9 runtimes!)
let activeRun = null;

const BRIDGE_INFO = {
  0: "WASM export c_hop(tag: i32, pay: i64) → import env.wasm_next",
  1: "WASM export cpp_hop(tag: i32, pay: i64) → import env.wasm_next",
  2: "WASM export rust_hop(tag: i32, pay: i64) → import env.wasm_next",
  3: "WASM export zig_hop(tag: i32, pay: i64) → import env.wasm_next",
  4: "Embedded Swift @_expose(wasm) swift_hop(i32, i64) → @_extern(wasm) wasm_next",
  5: "Go js.FuncOf(polyglotGoHop) → syscall/js wasmNextTagged",
  6: "Pyodide CPython _polyglot_py_hop → js.wasmNextTagged",
  7: "Browser JS function call → hostNext(tag, pay)",
  8: "SharedArrayBuffer Atomics.wait ↔ OpenJDK 27 stdin/stdout (PolyglotDriver)",
};

function hex64(pay) {
  const u = BigInt.asUintN(64, BigInt(pay));
  const h = u.toString(16).padStart(16, "0");
  return `0x${h.slice(0, 8)}_${h.slice(8)}`;
}

function hostEnter(langId, bTag, bPay, aTag, aPay, extraRuntime) {
  if (!activeRun) return;
  const meta = LANG_META[langId];
  const rt = extraRuntime || activeRun.runtimeOverrides[langId] || meta.runtime;
  const before = formatTagged(bTag, bPay);
  const after = formatTagged(aTag, aPay);
  const prevId = activeRun.step > 0 ? activeRun.chain[activeRun.step - 1] : -1;
  const nextId = activeRun.step + 1 < activeRun.chain.length ? activeRun.chain[activeRun.step + 1] : -1;
  const ev = {
    kind: "enter",
    langId,
    lang: meta.name,
    key: meta.key,
    runtime: rt,
    bridge: BRIDGE_INFO[langId],
    callerLang: prevId >= 0 ? LANG_META[prevId].name : "Browser Host",
    calleeLang: nextId >= 0 ? LANG_META[nextId].name : null,
    depth: activeRun.depth,
    step: activeRun.step,
    before,
    after,
    bTag: Number(bTag),
    bHex: hex64(bPay),
    aTag: Number(aTag),
    aHex: hex64(aPay),
  };
  activeRun.events.push(ev);
  activeRun.lines.push(`[depth=${ev.depth} step=${ev.step}] ENTER ${meta.name} (${rt}): ${before} -> ${after}`);
}

function hostExit(langId, fTag, fPay, extraRuntime) {
  if (!activeRun) return;
  const meta = LANG_META[langId];
  const rt = extraRuntime || activeRun.runtimeOverrides[langId] || meta.runtime;
  const value = formatTagged(fTag, fPay);
  const prevId = activeRun.step > 0 ? activeRun.chain[activeRun.step - 1] : -1;
  const ev = {
    kind: "exit",
    langId,
    lang: meta.name,
    key: meta.key,
    runtime: rt,
    bridge: BRIDGE_INFO[langId],
    returnToLang: prevId >= 0 ? LANG_META[prevId].name : "Browser Host",
    depth: activeRun.depth,
    step: activeRun.step,
    value,
    fTag: Number(fTag),
    fHex: hex64(fPay),
  };
  activeRun.events.push(ev);
  activeRun.lines.push(`[depth=${ev.depth} step=${ev.step}] EXIT  ${meta.name} (${rt}): ${value}`);
}

function dispatchCurrent(tag, pay) {
  const run = activeRun;
  if (!run || run.step >= run.chain.length) return { tag, pay };

  const langId = run.chain[run.step];
  run.depth++;
  if (run.depth > run.maxDepth) run.maxDepth = run.depth;

  try {
    let outPay;
    switch (langId) {
      case 0: outPay = run.cHop(tag, pay); return { tag: run.retTag, pay: outPay };
      case 1: outPay = run.cppHop(tag, pay); return { tag: run.retTag, pay: outPay };
      case 2: outPay = coreModules.rust.exports.rust_hop(tag, pay); return { tag: run.retTag, pay: outPay };
      case 3: outPay = coreModules.zig.exports.zig_hop(tag, pay); return { tag: run.retTag, pay: outPay };
      case 4: outPay = coreModules.swift.exports.swift_hop(tag, pay); return { tag: run.retTag, pay: outPay };
      case 5: {
        const obj = globalThis.polyglotGoHop(tag, pay.toString());
        return { tag: Number(obj.tag), pay: BigInt(obj.pay) };
      }
      case 6: {
        const res = run.pyHop(tag, pay.toString());
        return { tag: Number(res.get(0)), pay: BigInt(res.get(1)) };
      }
      case 7: return run.jsHop(tag, pay);
      case 8: return runJvmHopSync(tag, pay);
      default: throw new Error(`Unknown langId ${langId}`);
    }
  } finally {
    run.depth--;
  }
}

function hostNext(tag, pay) {
  const run = activeRun;
  if (!run || run.step + 1 >= run.chain.length) return { tag, pay };
  run.step++;
  try {
    return dispatchCurrent(tag, pay);
  } finally {
    run.step--;
  }
}

globalThis.wasmEnterTagged = (langId, bTag, bPayStr, aTag, aPayStr) =>
  hostEnter(Number(langId), Number(bTag), BigInt(bPayStr), Number(aTag), BigInt(aPayStr));
globalThis.wasmNextTagged = (tag, payStr) => {
  const r = hostNext(Number(tag), BigInt(payStr));
  return { tag: r.tag, pay: r.pay.toString() };
};
globalThis.wasmExitTagged = (langId, fTag, fPayStr) =>
  hostExit(Number(langId), Number(fTag), BigInt(fPayStr));

const wasmEnvImports = {
  env: {
    wasm_enter: (langId, bTag, bPay, aTag, aPay) => hostEnter(langId, bTag, bPay, aTag, aPay),
    wasm_next: (tag, pay) => {
      const r = hostNext(tag, pay);
      activeRun.lastResTag = r.tag;
      return r.pay;
    },
    wasm_res_tag: () => activeRun.lastResTag,
    wasm_set_ret_tag: (tag) => { activeRun.retTag = tag; },
    wasm_exit: (langId, fTag, fPay) => hostExit(langId, fTag, fPay),
  },
};

// --- Asset loading helpers
const baseUrl = new URL(".", self.location.href);
let sizesCache = null;

async function getSizes() {
  if (!sizesCache) {
    try { const r = await fetch(new URL("sizes.json", baseUrl)); sizesCache = r.ok ? await r.json() : {}; }
    catch { sizesCache = {}; }
  }
  return sizesCache;
}

async function fetchBytes(url, onChunk) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching ${url}`);
  if (!resp.body) { const b = new Uint8Array(await resp.arrayBuffer()); if (onChunk) onChunk(b.length); return b; }
  const reader = resp.body.getReader();
  const chunks = []; let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); total += value.length;
    if (onChunk) onChunk(value.length);
  }
  const out = new Uint8Array(total); let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

async function fetchGz(url, onChunk) {
  const raw = await fetchBytes(url, onChunk);
  if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  }
  return raw;
}

// --- Bazel freestanding WASM modules
let coreModules = null;

async function ensureCoreModules(emit) {
  if (coreModules) return coreModules;
  emit({ type: "status", text: "Loading Bazel WASM modules (C, C++, Rust, Zig, Swift)…", progress: -1 });
  const [cB, cppB, rustB, zigB, swiftB] = await Promise.all([
    fetchBytes(new URL("c_hop.wasm", baseUrl)),
    fetchBytes(new URL("cpp_hop.wasm", baseUrl)),
    fetchBytes(new URL("rust_hop.wasm", baseUrl)),
    fetchBytes(new URL("zig_hop.wasm", baseUrl)),
    fetchBytes(new URL("swift_hop.wasm", baseUrl)),
  ]);
  const [cInst, cppInst, rustInst, zigInst, swiftInst] = await Promise.all([
    WebAssembly.instantiate(cB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(cppB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(rustB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(zigB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(swiftB, wasmEnvImports).then((r) => r.instance),
  ]);
  coreModules = { c: cInst, cpp: cppInst, rust: rustInst, zig: zigInst, swift: swiftInst };
  return coreModules;
}

let fibModules = null;

async function ensureFibModules(emit) {
  if (fibModules) return fibModules;
  emit({ type: "status", text: "Loading Bazel Fibonacci WASM modules (C, C++, Rust, Zig, Swift)…", progress: -1 });
  const [cB, cppB, rustB, zigB, swiftB] = await Promise.all([
    fetchBytes(new URL("c_fib.wasm", baseUrl)),
    fetchBytes(new URL("cpp_fib.wasm", baseUrl)),
    fetchBytes(new URL("rust_fib.wasm", baseUrl)),
    fetchBytes(new URL("zig_fib.wasm", baseUrl)),
    fetchBytes(new URL("swift_fib.wasm", baseUrl)),
  ]);
  const [cInst, cppInst, rustInst, zigInst, swiftInst] = await Promise.all([
    WebAssembly.instantiate(cB, fibWasmImports).then((r) => r.instance),
    WebAssembly.instantiate(cppB, fibWasmImports).then((r) => r.instance),
    WebAssembly.instantiate(rustB, fibWasmImports).then((r) => r.instance),
    WebAssembly.instantiate(zigB, fibWasmImports).then((r) => r.instance),
    WebAssembly.instantiate(swiftB, fibWasmImports).then((r) => r.instance),
  ]);
  fibModules = { c: cInst, cpp: cppInst, rust: rustInst, zig: zigInst, swift: swiftInst };
  return fibModules;
}

// --- Real LLVM 22 Clang / Clang++ / wasm-ld in WebAssembly (@yowasp/clang)
let yowaspClang = null;
const clangCache = new Map();

async function ensureYowaspClang(emit) {
  if (yowaspClang) return yowaspClang;
  emit({ type: "status", text: "Loading real LLVM 22 Clang + LLD WebAssembly toolchain (@yowasp/clang)…", progress: -1 });
  yowaspClang = await import(YOWASP_CLANG_URL);
  return yowaspClang;
}

async function compileWithRealClang(lang, src, emit, exportOverride, importsOverride) {
  const exportName = exportOverride || (lang === "cpp" ? "cpp_hop" : "c_hop");
  const cacheKey = `${lang}:${exportName}:${src}`;
  if (clangCache.has(cacheKey)) return { instance: clangCache.get(cacheKey), ms: 0 };

  const clangPkg = await ensureYowaspClang(emit);
  const t0 = performance.now();
  const isCpp = lang === "cpp";
  const fileName = isCpp ? "module.cc" : "module.c";
  const tool = isCpp ? "clang++" : "clang";

  const dec = new TextDecoder();
  let stderrText = "";
  const onStderr = (bytes) => { if (bytes) stderrText += dec.decode(bytes, { stream: true }); };
  const onProgress = ({ doneLength, totalLength }) => {
    if (totalLength) {
      emit({
        type: "status",
        text: `Downloading real LLVM 22 Clang/LLD · ${(doneLength / 1e6).toFixed(1)} / ${(totalLength / 1e6).toFixed(1)} MB`,
        progress: Math.min(doneLength / totalLength, 1),
      });
    }
  };

  emit({ type: "status", text: `Compiling ${fileName} with real LLVM 22 ${tool} (WASM)…`, progress: -1 });
  let objOut;
  try {
    objOut = await clangPkg.commands[tool](
      ["-target", "wasm32-unknown-unknown", "-Os", "-fno-builtin", ...(isCpp ? ["-fno-exceptions", "-fno-rtti"] : []), "-c", fileName, "-o", "module.o"],
      { [fileName]: src },
      { stderr: onStderr, fetchProgress: onProgress }
    );
  } catch (err) {
    stderrText += dec.decode();
    throw new Error(`${tool} failed:\n${stderrText || err.message}`);
  }

  emit({ type: "status", text: "Linking with real LLVM 22 wasm-ld (WASM)…", progress: -1 });
  let wasmOut;
  try {
    wasmOut = await clangPkg.commands["wasm-ld"](
      ["--no-entry", "--allow-undefined", `--export=${exportName}`, "module.o", "-o", "module.wasm"],
      { "module.o": objOut["module.o"] },
      { stderr: onStderr }
    );
  } catch (err) {
    stderrText += dec.decode();
    throw new Error(`wasm-ld failed:\n${stderrText || err.message}`);
  }

  const { instance } = await WebAssembly.instantiate(wasmOut["module.wasm"], importsOverride || wasmEnvImports);
  clangCache.set(cacheKey, instance);
  return { instance, ms: Math.round(performance.now() - t0) };
}

// --- Real Go 1.27 WASM runtime + live cmd/compile.wasm + cmd/link.wasm
let wasmExecLoaded = false;
let goDefaultReady = false;
let goToolchain = null;
let lastGoSource = null;

function ensureWasmExec() {
  if (!wasmExecLoaded) { importScripts(new URL("wasm_exec.js", baseUrl).href); wasmExecLoaded = true; }
}

async function startGoHopWasm(wasmBytes) {
  ensureWasmExec();
  const go = new Go();
  let resolveReady;
  const readyPromise = new Promise((r) => { resolveReady = r; });
  globalThis.onGoHopReady = resolveReady;
  const { instance } = await WebAssembly.instantiate(wasmBytes, go.importObject);
  go.run(instance).catch((err) => console.error("Go WASM runtime exited:", err));
  await readyPromise;
}

async function ensurePrebuiltGo(emit) {
  if (goDefaultReady && lastGoSource === null) return;
  const sizes = await getSizes();
  const total = sizes["go_hop.wasm"] || 0;
  let got = 0;
  const bytes = await fetchBytes(new URL("go_hop.wasm", baseUrl), (n) => {
    got += n;
    emit({ type: "status", text: `Loading Go 1.27 WASM module · ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ""} MB`, progress: total ? Math.min(got / total, 1) : -1 });
  });
  emit({ type: "status", text: "Starting Go 1.27 WASM runtime…", progress: -1 });
  await startGoHopWasm(bytes);
  goDefaultReady = true;
  lastGoSource = null;
}

function unpackGoPackages(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hlen = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hlen)));
  let off = 4 + hlen;
  const packages = [];
  for (const [pkgPath, size] of header) { memfs.writeFile(`/pkg/${pkgPath}.a`, bytes.subarray(off, off + size)); packages.push(pkgPath); off += size; }
  return packages;
}

async function ensureGoCompiler(emit) {
  if (goToolchain) return goToolchain;
  ensureWasmExec();
  const sizes = await getSizes();
  const files = ["compile.wasm.gz", "link.wasm.gz", "gopkg.bin.gz"];
  const total = files.reduce((s, f) => s + (sizes[f] || 0), 0);
  let got = 0;
  const tick = (n) => {
    got += n;
    emit({ type: "status", text: `Downloading Go 1.27 compiler (WASM) · ${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`, progress: total ? Math.min(got / total, 1) : -1 });
  };
  const [cBytes, lBytes, pBytes] = await Promise.all(files.map((f) => fetchGz(new URL(f, baseUrl), tick)));
  emit({ type: "status", text: "Preparing Go 1.27 compiler (cmd/compile + cmd/link)…", progress: -1 });
  const packages = unpackGoPackages(pBytes);
  memfs.writeFile("/pkg/importcfg", new TextEncoder().encode(packages.map((p) => `packagefile ${p}=/pkg/${p}.a`).join("\n") + "\n"));
  const [compile, link] = await Promise.all([WebAssembly.compile(cBytes), WebAssembly.compile(lBytes)]);
  goToolchain = { compile, link, packages };
  return goToolchain;
}

async function runGoTool(mod, argv) {
  const go = new Go();
  go.argv = argv;
  go.env = { GOOS: "js", GOARCH: "wasm", GOROOT: "/goroot", HOME: "/home", TMPDIR: "/tmp", PWD: memfs.cwd };
  let exitCode = 0; go.exit = (c) => { exitCode = c; };
  const dec = new TextDecoder(); let text = "";
  memfs.onOutput = (fd, bytes) => { text += dec.decode(bytes, { stream: true }); };
  const inst = await WebAssembly.instantiate(mod, go.importObject);
  await go.run(inst);
  return { exitCode, output: text + dec.decode() };
}

async function compileAndStartGoFiles(fileEntries, mode, emit) {
  const isFib = mode === "fib";
  const cacheKey = JSON.stringify(fileEntries);
  if (isFib && lastGoFibSource === cacheKey && typeof globalThis.polyglotGoFib === "function") return 0;
  if (!isFib && lastGoSource === cacheKey && typeof globalThis.polyglotGoHop === "function") return 0;

  const tc = await ensureGoCompiler(emit);
  const t0 = performance.now();
  memfs.removeTree("/work"); memfs.removeTree("/tmp");
  memfs.mkdirAll("/work"); memfs.mkdirAll("/tmp"); memfs.mkdirAll("/home");

  const used = new Set();
  const goFileNames = [];
  for (const [rawName, src] of fileEntries) {
    let base = rawName.split("/").pop() || "main.go";
    if (!base.endsWith(".go")) base += ".go";
    if (used.has(base)) base = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
    used.add(base);
    memfs.writeFile(`/work/${base}`, new TextEncoder().encode(src));
    goFileNames.push(base);
  }
  memfs.cwd = "/work";

  const label = isFib ? "Go Fibonacci" : "Go";
  emit({ type: "status", text: `Compiling ${label} (${goFileNames.join(", ")}) with real cmd/compile.wasm…`, progress: -1 });
  let r = await runGoTool(tc.compile, [
    "compile", "-o", "/work/main.a", "-p", "main", "-complete", "-c=1",
    "-nolocalimports", "-trimpath", "/work=>", "-importcfg", "/pkg/importcfg", "-pack",
    ...goFileNames,
  ]);
  if (r.exitCode !== 0) throw new Error(`Go compile failed:\n${r.output}`);

  emit({ type: "status", text: `Linking ${label} binary with real cmd/link.wasm…`, progress: -1 });
  r = await runGoTool(tc.link, ["link", "-o", "/work/main.wasm", "-importcfg", "/pkg/importcfg", "-buildmode=exe", "-s", "-w", "/work/main.a"]);
  if (r.exitCode !== 0) throw new Error(`Go link failed:\n${r.output}`);

  const wasmBytes = memfs.readFile("/work/main.wasm").slice();
  memfs.removeTree("/work/main.a"); memfs.removeTree("/work/main.wasm");
  if (isFib) {
    await startGoFibWasm(wasmBytes);
    lastGoFibSource = cacheKey;
  } else {
    await startGoHopWasm(wasmBytes);
    lastGoSource = cacheKey;
  }
  return Math.round(performance.now() - t0);
}

async function compileAndStartGo(src, emit) {
  return compileAndStartGoFiles([["main.go", src]], "hop", emit);
}

// --- Real CPython in WebAssembly (Pyodide) with @dataclass + match
let pyodideInstance = null;

async function ensurePyodide(emit) {
  if (pyodideInstance) return pyodideInstance;
  emit({ type: "status", text: "Loading real CPython WebAssembly runtime (Pyodide)…", progress: -1 });
  importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js");
  pyodideInstance = await loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/" });
  return pyodideInstance;
}

async function preparePythonHop(pySrc, emit) {
  const pyodide = await ensurePyodide(emit);
  const wrapper = `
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

${pySrc}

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
`;
  pyodide.runPython(wrapper);
  return pyodide.globals.get("_polyglot_py_hop");
}

function prepareJsHop(jsSrc) {
  const factory = new Function(`
    ${jsSrc}
    return transform;
  `);
  const transformFn = factory();
  return (bTag, bPay) => {
    const before = decodeTaggedJs(bTag, bPay);
    const after = transformFn(before);
    const { tag: aTag, pay: aPay } = encodeTaggedJs(after);
    hostEnter(7, bTag, bPay, aTag, aPay);
    const res = hostNext(aTag, aPay);
    hostExit(7, res.tag, res.pay);
    return res;
  };
}

let goFibDefaultReady = false;
let lastGoFibSource = null;

async function startGoFibWasm(wasmBytes) {
  ensureWasmExec();
  const go = new Go();
  let resolveReady;
  const readyPromise = new Promise((r) => { resolveReady = r; });
  globalThis.onGoFibReady = resolveReady;
  const { instance } = await WebAssembly.instantiate(wasmBytes, go.importObject);
  go.run(instance).catch((err) => console.error("Go Fib WASM runtime exited:", err));
  await readyPromise;
}

async function ensurePrebuiltGoFib(emit) {
  if (goFibDefaultReady && lastGoFibSource === null) return;
  const sizes = await getSizes();
  const total = sizes["go_fib.wasm"] || 0;
  let got = 0;
  const bytes = await fetchBytes(new URL("go_fib.wasm", baseUrl), (n) => {
    got += n;
    emit({ type: "status", text: `Loading Go 1.27 Fibonacci WASM · ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ""} MB`, progress: total ? Math.min(got / total, 1) : -1 });
  });
  emit({ type: "status", text: "Starting Go 1.27 Fibonacci WASM runtime…", progress: -1 });
  await startGoFibWasm(bytes);
  goFibDefaultReady = true;
  lastGoFibSource = null;
}

async function compileAndStartGoFib(src, emit) {
  return compileAndStartGoFiles([["main.go", src]], "fib", emit);
}

async function preparePythonFib(pySrc, emit) {
  const pyodide = await ensurePyodide(emit);
  const wrapper = `
import js
from dataclasses import dataclass

@dataclass(frozen=True)
class FibResult:
    value: int
    calls: int

def java_fib(n: int) -> FibResult:
    r = js.wasmJavaFib(int(n))
    return FibResult(int(r.value), int(r.calls))

${pySrc}

def _polyglot_py_fib(n):
    n = int(n)
    js.wasmFibEnter(7, n)
    res = py_fib(n)
    js.wasmFibExit(7, n, int(res.value))
    return [int(res.value), int(res.calls)]
`;
  pyodide.runPython(wrapper);
  return pyodide.globals.get("_polyglot_py_fib");
}

function prepareJsFib(jsSrc) {
  const factory = new Function("rust_fib", `
    ${jsSrc}
    return js_fib;
  `);
  const rustFibWrapper = (n) => unpackFib(fibModules.rust.exports.rust_fib(n));
  const userJsFib = factory(rustFibWrapper);
  return (n) => {
    fibHostEnter(2, n);
    const res = userJsFib(n);
    fibHostExit(2, n, res.value);
    return res;
  };
}

function toYowaspTree(flatFiles) {
  const root = {};
  for (const [rel, content] of Object.entries(flatFiles)) {
    const parts = rel.split("/").filter(Boolean);
    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]]) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = content;
  }
  return root;
}

const wsWasmBytesCache = new Map();
let prebuiltFibBytes = null;

async function ensurePrebuiltFibBytes(emit) {
  if (prebuiltFibBytes) return prebuiltFibBytes;
  emit({ type: "status", text: "Fetching Bazel-prebuilt wasm32 modules (C, C++, Rust, Zig, Swift)…", progress: -1 });
  const [c, cpp, rust, zig, swift] = await Promise.all([
    fetchBytes(new URL("c_fib.wasm", baseUrl)),
    fetchBytes(new URL("cpp_fib.wasm", baseUrl)),
    fetchBytes(new URL("rust_fib.wasm", baseUrl)),
    fetchBytes(new URL("zig_fib.wasm", baseUrl)),
    fetchBytes(new URL("swift_fib.wasm", baseUrl)),
  ]);
  prebuiltFibBytes = { c, cpp, rust, zig, swift };
  return prebuiltFibBytes;
}

function syncWorkspacePythonToPyodide(pyodide, workspaceFiles) {
  const pyPaths = Object.keys(workspaceFiles).filter((p) => p.endsWith(".py")).sort();
  const dirs = new Set(["/home/pyodide"]);
  const modNames = new Set();

  for (const rel of pyPaths) {
    const clean = rel.replace(/^\/+/, "");
    const full = `/home/pyodide/${clean}`;
    const parts = full.split("/");
    parts.pop();
    const dir = parts.join("/") || "/home/pyodide";
    dirs.add(dir);
    try {
      pyodide.FS.mkdirTree(dir);
    } catch {
      let acc = "";
      for (const seg of dir.split("/").filter(Boolean)) {
        acc += "/" + seg;
        try { pyodide.FS.mkdir(acc); } catch {}
      }
    }
    pyodide.FS.writeFile(full, workspaceFiles[rel], { encoding: "utf8" });

    const base = clean.split("/").pop().replace(/\.py$/, "");
    const dotted = clean.replace(/\.py$/, "").replace(/\//g, ".");
    modNames.add(base);
    modNames.add(dotted);
    const topPkg = dotted.split(".")[0];
    if (topPkg) modNames.add(topPkg);
  }

  const dirsJson = JSON.stringify([...dirs]);
  const modsJson = JSON.stringify([...modNames]);
  pyodide.runPython(`
import sys, importlib, json
for _d in json.loads(${JSON.stringify(dirsJson)}):
    if _d not in sys.path:
        sys.path.insert(0, _d)
if "." not in sys.path:
    sys.path.insert(0, ".")
for _m in json.loads(${JSON.stringify(modsJson)}):
    sys.modules.pop(_m, None)
importlib.invalidate_caches()
`);
}

function concatJsSources(srcPaths, workspaceFiles) {
  return srcPaths
    .map((p) => (workspaceFiles[p] || "").replace(/^\s*export\s+(?:default\s+)?(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, ""))
    .join("\n\n");
}

const CHAIN_NAME_TO_ID = {
  c: 0,
  cpp: 1, "c++": 1, cc: 1,
  rust: 2, rs: 2,
  zig: 3,
  swift: 4,
  go: 5,
  py: 6, python: 6,
  js: 7, javascript: 7, mjs: 7,
  java: 8,
};

function resolveChainIds(rawChain) {
  if (!Array.isArray(rawChain) || rawChain.length === 0) return [7, 1, 2, 3, 4, 5, 0, 6, 8];
  return rawChain.map((item) => {
    if (typeof item === "number" && Number.isInteger(item) && item >= 0 && item <= 8) return item;
    const key = String(item).trim().toLowerCase();
    if (key in CHAIN_NAME_TO_ID) return CHAIN_NAME_TO_ID[key];
    throw new Error(`Unknown chain language "${item}". Valid: c, cpp, rust, zig, swift, go, py, js, java`);
  });
}

async function compileWorkspaceCcToBytes({ lang, srcPath, srcPaths, exportsList, copts, workspaceFiles, emit }) {
  const isCpp = lang === "cpp";
  const srcs = Array.isArray(srcPaths) && srcPaths.length ? srcPaths : [srcPath];
  const opts = Array.isArray(copts) ? copts : ["-Os"];
  const exps = Array.isArray(exportsList) && exportsList.length ? exportsList : [isCpp ? "cpp_fib" : "c_fib"];
  const ccWorkspaceKeys = Object.keys(workspaceFiles)
    .filter((p) => /\.(c|cc|cpp|h|hpp)$/.test(p))
    .sort();
  const cacheKey = JSON.stringify({
    lang,
    srcs,
    files: ccWorkspaceKeys.map((k) => [k, workspaceFiles[k]]),
    opts,
    exps,
  });
  if (wsWasmBytesCache.has(cacheKey)) {
    return { bytes: wsWasmBytesCache.get(cacheKey), cached: true, ms: 0 };
  }

  const clangPkg = await ensureYowaspClang(emit);
  const t0 = performance.now();
  const dec = new TextDecoder();
  let stderrText = "";
  const onStderr = (bytes) => { if (bytes) stderrText += dec.decode(bytes, { stream: true }); };
  const onProgress = ({ doneLength, totalLength }) => {
    if (totalLength) {
      emit({
        type: "status",
        text: `Downloading real LLVM 22 Clang/LLD · ${(doneLength / 1e6).toFixed(1)} / ${(totalLength / 1e6).toFixed(1)} MB`,
        progress: Math.min(doneLength / totalLength, 1),
      });
    }
  };

  const fsInput = {};
  for (const k of ccWorkspaceKeys) fsInput[k] = workspaceFiles[k];
  for (const sp of srcs) fsInput[sp] = workspaceFiles[sp];

  const objFiles = {};
  const objNames = [];
  for (let i = 0; i < srcs.length; i++) {
    const sp = srcs[i];
    const objName = `obj_${i}.o`;
    const fileIsCpp = isCpp && !sp.endsWith(".c");
    const fileTool = fileIsCpp ? "clang++" : "clang";
    const args = [
      "-target", "wasm32-unknown-unknown",
      "-I.",
      "-Isrc",
      "-fno-builtin",
      ...(fileIsCpp ? ["-fno-exceptions", "-fno-rtti"] : []),
      ...opts,
      "-c", sp,
      "-o", objName,
    ];
    emit({ type: "bazel_log", line: `  -> ${fileTool} ${args.join(" ")}` });
    emit({ type: "status", text: `Compiling ${sp} with real LLVM 22 ${fileTool}…`, progress: -1 });
    let objOut;
    try {
      objOut = await clangPkg.commands[fileTool](args, toYowaspTree(fsInput), { stderr: onStderr, fetchProgress: onProgress });
    } catch (err) {
      stderrText += dec.decode();
      throw new Error(`${fileTool} (${sp}) failed:\n${stderrText || err.message}`);
    }
    objFiles[objName] = objOut[objName];
    objNames.push(objName);
  }

  const ldArgs = ["--no-entry", "--allow-undefined", ...exps.map((e) => `--export=${e}`), ...objNames, "-o", "out.wasm"];
  emit({ type: "bazel_log", line: `  -> wasm-ld ${ldArgs.join(" ")}` });
  emit({ type: "status", text: `Linking ${objNames.length} object file(s) with real LLVM 22 wasm-ld…`, progress: -1 });
  let wasmOut;
  try {
    wasmOut = await clangPkg.commands["wasm-ld"](ldArgs, objFiles, { stderr: onStderr });
  } catch (err) {
    stderrText += dec.decode();
    throw new Error(`wasm-ld (${srcs.join(", ")}) failed:\n${stderrText || err.message}`);
  }

  const bytes = wasmOut["out.wasm"];
  wsWasmBytesCache.set(cacheKey, bytes);
  return { bytes, cached: false, ms: Math.round(performance.now() - t0) };
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === "attach_jvm") {
    jvmPort = msg.port;
    jvmSabCtrl = new Int32Array(msg.sab, 0, 4);
    jvmSabBytes = new Uint8Array(msg.sab, 16);
    self.postMessage({ type: "jvm_attached" });
    return;
  }

  if (msg.type === "run_workspace") {
    const { id, n, initialValue, chainOverride, plan, files, dirty } = msg;
    const emit = (m) => self.postMessage({ ...m, id });

    if (plan.mode === "chain") {
      try {
        let buildMs = 0;
        let executedActions = 0;
        let cachedActions = 0;
        const runtimeOverrides = {};

        const chain = resolveChainIds(chainOverride || plan.chain);
        const startVal = initialValue !== undefined ? String(initialValue) : String(plan.defaultValue ?? 1);
        await ensureCoreModules(emit);

        const hasC = chain.includes(0);
        const hasCpp = chain.includes(1);
        const hasGo = chain.includes(5);
        const hasPy = chain.includes(6);
        const hasJs = chain.includes(7);

        // 1. C target
        const cTarget = plan.c || { name: "c_hop", src: "src/c_hop.c", srcs: ["src/c_hop.c"], copts: ["-Os"], exports: ["c_hop"] };
        const cSrcs = cTarget.srcs && cTarget.srcs.length ? cTarget.srcs : [cTarget.src];
        let cHop = coreModules.c.exports.c_hop;
        if (hasC && (dirty.c || dirty.abi || dirty.hdrs || cTarget.customCopts || cSrcs.length > 1)) {
          emit({ type: "bazel_log", line: `[1/5] Compiling //:${cTarget.name || "c_hop"} (${cSrcs.join(", ")}) with @llvm//clang` });
          const r = await compileWorkspaceCcToBytes({
            lang: "c", srcPaths: cSrcs, exportsList: cTarget.exports || ["c_hop"], copts: cTarget.copts, workspaceFiles: files, emit,
          });
          const { instance } = await WebAssembly.instantiate(r.bytes, wasmEnvImports);
          cHop = instance.exports[cTarget.exports?.[0] || "c_hop"];
          buildMs += r.ms;
          if (r.cached) { cachedActions++; emit({ type: "bazel_log", line: `      [action cache hit]` }); }
          else { executedActions++; }
          runtimeOverrides[0] = `Live LLVM 22 clang (${cTarget.copts.join(" ")})`;
        } else if (hasC) {
          cachedActions++;
          emit({ type: "bazel_log", line: `[1/5] //:${cTarget.name || "c_hop"} (${cSrcs.join(", ")}) [prebuilt wasm32 cache hit]` });
        }

        // 2. C++ target
        const cppTarget = plan.cpp || { name: "cpp_hop", src: "src/cpp_hop.cc", srcs: ["src/cpp_hop.cc"], copts: ["-Os"], exports: ["cpp_hop"] };
        const cppSrcs = cppTarget.srcs && cppTarget.srcs.length ? cppTarget.srcs : [cppTarget.src];
        let cppHop = coreModules.cpp.exports.cpp_hop;
        if (hasCpp && (dirty.cpp || dirty.abi || dirty.hdrs || cppTarget.customCopts || cppSrcs.length > 1)) {
          emit({ type: "bazel_log", line: `[2/5] Compiling //:${cppTarget.name || "cpp_hop"} (${cppSrcs.join(", ")}) with @llvm//clang++` });
          const r = await compileWorkspaceCcToBytes({
            lang: "cpp", srcPaths: cppSrcs, exportsList: cppTarget.exports || ["cpp_hop"], copts: cppTarget.copts, workspaceFiles: files, emit,
          });
          const { instance } = await WebAssembly.instantiate(r.bytes, wasmEnvImports);
          cppHop = instance.exports[cppTarget.exports?.[0] || "cpp_hop"];
          buildMs += r.ms;
          if (r.cached) { cachedActions++; emit({ type: "bazel_log", line: `      [action cache hit]` }); }
          else { executedActions++; }
          runtimeOverrides[1] = `Live LLVM 22 clang++ (${cppTarget.copts.join(" ")})`;
        } else if (hasCpp) {
          cachedActions++;
          emit({ type: "bazel_log", line: `[2/5] //:${cppTarget.name || "cpp_hop"} (${cppSrcs.join(", ")}) [prebuilt wasm32 cache hit]` });
        }

        // 3. Go target
        const goTarget = plan.go || { name: "go_hop", src: "src/go_hop.go", srcs: ["src/go_hop.go"] };
        const goSrcs = goTarget.srcs && goTarget.srcs.length ? goTarget.srcs : [goTarget.src];
        if (hasGo) {
          if (dirty.go || goSrcs.length > 1) {
            emit({ type: "bazel_log", line: `[3/5] Compiling //:${goTarget.name || "go_hop"} (${goSrcs.join(", ")}) with @rules_go//cmd/compile.wasm + cmd/link.wasm` });
            const ms = await compileAndStartGoFiles(goSrcs.map((p) => [p, files[p]]), "hop", emit);
            buildMs += ms;
            if (ms > 0) executedActions++; else cachedActions++;
            runtimeOverrides[5] = "Live Go 1.27 (cmd/compile.wasm + cmd/link.wasm)";
          } else {
            cachedActions++;
            emit({ type: "bazel_log", line: `[3/5] //:${goTarget.name || "go_hop"} (${goSrcs.join(", ")}) [prebuilt js/wasm cache hit]` });
            await ensurePrebuiltGo(emit);
          }
        }

        // 4. Python target
        let pyHop = null;
        if (hasPy) {
          const pyTarget = plan.py || { name: "py_hop", src: "src/py_hop.py", srcs: ["src/py_hop.py"], bridge: "glue/py_chain_bridge.py" };
          const pySrcs = pyTarget.srcs && pyTarget.srcs.length ? pyTarget.srcs : [pyTarget.src];
          emit({ type: "bazel_log", line: `[4/5] Loading //:${pyTarget.name || "py_hop"} (${pyTarget.bridge} + ${pySrcs.join(", ")}) into CPython WASM` });
          const pyodide = await ensurePyodide(emit);
          syncWorkspacePythonToPyodide(pyodide, files);
          const pyCode = [files[pyTarget.bridge], ...pySrcs.map((p) => files[p])].join("\n\n") + "\n";
          pyodide.runPython(pyCode);
          pyHop = pyodide.globals.get("_polyglot_py_hop");
          if (typeof pyHop !== "function") throw new Error(`${pyTarget.bridge} must define _polyglot_py_hop(b_tag, b_pay_str)`);
          executedActions++;
        }

        // 5. JavaScript target
        let jsHop = null;
        if (hasJs) {
          const jsTarget = plan.js || { name: "js_hop", src: "src/js_hop.mjs", srcs: ["src/js_hop.mjs"] };
          const jsSrcs = jsTarget.srcs && jsTarget.srcs.length ? jsTarget.srcs : [jsTarget.src];
          emit({ type: "bazel_log", line: `[5/5] Evaluating //:${jsTarget.name || "js_hop"} (${jsSrcs.join(", ")})` });
          jsHop = prepareJsHop(concatJsSources(jsSrcs, files));
          executedActions++;
        }

        emit({ type: "bazel_log", line: `INFO: Build completed successfully (${executedActions} executed, ${cachedActions} cached) in ${buildMs} ms.` });
        emit({ type: "status", text: `Running //:${plan.binaryName || "polyglot_chain"} (--value=${startVal}, ${chain.length} hops)…`, progress: -1 });
        emit({ type: "bazel_log", line: `INFO: Running //:${plan.binaryName || "polyglot_chain"} -- --value=${startVal} (${chain.map((i) => LANG_META[i].name).join(" -> ")})` });

        activeRun = {
          chain, step: 0, depth: 0, maxDepth: 0, lastResTag: 0, retTag: 0,
          events: [], lines: [], cHop, cppHop, pyHop, jsHop, runtimeOverrides,
        };

        const t0 = performance.now();
        const finalRes = dispatchCurrent(0, BigInt(startVal));
        const runMs = +(performance.now() - t0).toFixed(2);
        const snapshot = activeRun;
        activeRun = null;

        emit({
          type: "done_workspace_chain",
          initialValue: startVal,
          chain,
          finalValue: formatTagged(finalRes.tag, finalRes.pay),
          maxDepth: snapshot.maxDepth,
          events: snapshot.events,
          trace: snapshot.lines.join("\n"),
          buildMs,
          runMs,
          executedActions,
          cachedActions,
        });
      } catch (err) {
        activeRun = null;
        emit({ type: "error", message: String((err && err.message) || err) });
      }
      return;
    }

    try {
      let buildMs = 0;
      let executedActions = 0;
      let cachedActions = 0;
      const runtimeOverrides = {};

      const baseBytes = await ensurePrebuiltFibBytes(emit);

      // 1. C target (compiles with real LLVM 22 clang whenever src, headers, extra srcs, or copts changed!)
      const cTarget = plan.c || { src: "src/c_fib.c", srcs: ["src/c_fib.c"], copts: ["-Os"], exports: ["c_fib"] };
      const cSrcs = cTarget.srcs && cTarget.srcs.length ? cTarget.srcs : [cTarget.src];
      let cBytes = baseBytes.c;
      const cNeedsCompile = dirty.c || dirty.abi || dirty.hdrs || cTarget.customCopts || cSrcs.length > 1;
      if (cNeedsCompile) {
        emit({ type: "bazel_log", line: `[1/6] Compiling //:${cTarget.name || "c_fib"} (${cSrcs.join(", ")}) with @llvm//clang` });
        const r = await compileWorkspaceCcToBytes({
          lang: "c", srcPaths: cSrcs, exportsList: cTarget.exports, copts: cTarget.copts, workspaceFiles: files, emit,
        });
        cBytes = r.bytes;
        buildMs += r.ms;
        if (r.cached) { cachedActions++; emit({ type: "bazel_log", line: `      [action cache hit]` }); }
        else { executedActions++; }
        runtimeOverrides[0] = `Live LLVM 22 clang (${cTarget.copts.join(" ")})`;
      } else {
        cachedActions++;
        emit({ type: "bazel_log", line: `[1/6] //:${cTarget.name || "c_fib"} (${cSrcs.join(", ")}) [prebuilt wasm32 cache hit]` });
      }

      // 2. C++ target (compiles with real LLVM 22 clang++ whenever src, headers, extra srcs, or copts changed!)
      const cppTarget = plan.cpp || { src: "src/cpp_fib.cc", srcs: ["src/cpp_fib.cc"], copts: ["-Os"], exports: ["cpp_fib"] };
      const cppSrcs = cppTarget.srcs && cppTarget.srcs.length ? cppTarget.srcs : [cppTarget.src];
      let cppBytes = baseBytes.cpp;
      const cppNeedsCompile = dirty.cpp || dirty.abi || dirty.hdrs || cppTarget.customCopts || cppSrcs.length > 1;
      if (cppNeedsCompile) {
        emit({ type: "bazel_log", line: `[2/6] Compiling //:${cppTarget.name || "cpp_fib"} (${cppSrcs.join(", ")}) with @llvm//clang++` });
        const r = await compileWorkspaceCcToBytes({
          lang: "cpp", srcPaths: cppSrcs, exportsList: cppTarget.exports, copts: cppTarget.copts, workspaceFiles: files, emit,
        });
        cppBytes = r.bytes;
        buildMs += r.ms;
        if (r.cached) { cachedActions++; emit({ type: "bazel_log", line: `      [action cache hit]` }); }
        else { executedActions++; }
        runtimeOverrides[1] = `Live LLVM 22 clang++ (${cppTarget.copts.join(" ")})`;
      } else {
        cachedActions++;
        emit({ type: "bazel_log", line: `[2/6] //:${cppTarget.name || "cpp_fib"} (${cppSrcs.join(", ")}) [prebuilt wasm32 cache hit]` });
      }

      // 3. Go target (compiles live with Go 1.27 cmd/compile.wasm + cmd/link.wasm if edited or multi-file!)
      const goTarget = plan.go || { src: "src/go_fib.go", srcs: ["src/go_fib.go"] };
      const goSrcs = goTarget.srcs && goTarget.srcs.length ? goTarget.srcs : [goTarget.src];
      if (dirty.go || goSrcs.length > 1) {
        emit({ type: "bazel_log", line: `[3/6] Compiling //:${goTarget.name || "go_fib"} (${goSrcs.join(", ")}) with @rules_go//cmd/compile.wasm + cmd/link.wasm` });
        const ms = await compileAndStartGoFiles(goSrcs.map((p) => [p, files[p]]), "fib", emit);
        buildMs += ms;
        if (ms > 0) executedActions++; else cachedActions++;
        runtimeOverrides[5] = "Live Go 1.27 (cmd/compile.wasm + cmd/link.wasm)";
      } else {
        cachedActions++;
        emit({ type: "bazel_log", line: `[3/6] //:${goTarget.name || "go_fib"} (${goSrcs.join(", ")}) [prebuilt js/wasm cache hit]` });
        await ensurePrebuiltGoFib(emit);
      }

      // 4. Python target (writes all workspace .py files to Pyodide FS + runs live bridge + srcs!)
      const pyTarget = plan.py || { src: "src/py_fib.py", srcs: ["src/py_fib.py"], bridge: "glue/py_bridge.py" };
      const pySrcs = pyTarget.srcs && pyTarget.srcs.length ? pyTarget.srcs : [pyTarget.src];
      emit({ type: "bazel_log", line: `[4/6] Loading //:${pyTarget.name || "py_fib"} (${pyTarget.bridge} + ${pySrcs.join(", ")}) into CPython WASM` });
      const pyodide = await ensurePyodide(emit);
      syncWorkspacePythonToPyodide(pyodide, files);
      const pyCode = [files[pyTarget.bridge], ...pySrcs.map((p) => files[p])].join("\n\n") + "\n";
      pyodide.runPython(pyCode);
      const pyFib = pyodide.globals.get("_polyglot_py_fib");
      if (typeof pyFib !== "function") throw new Error(`${pyTarget.bridge} must define _polyglot_py_fib(n)`);
      executedActions++;

      // 5. JavaScript target (concatenates and evaluates all .mjs/.js srcs!)
      const jsTarget = plan.js || { src: "src/js_fib.mjs", srcs: ["src/js_fib.mjs"] };
      const jsSrcs = jsTarget.srcs && jsTarget.srcs.length ? jsTarget.srcs : [jsTarget.src];
      const gluePath = plan.glue || "glue/wasm_imports.js";
      emit({ type: "bazel_log", line: `[5/6] Evaluating //:${jsTarget.name || "js_fib"} (${jsSrcs.join(", ")}) + ${gluePath}` });
      const jsFactory = new Function("rust_fib", "rt", `${concatJsSources(jsSrcs, files)}\nreturn js_fib;`);

      // 6. Instantiate ALL 5 WASM modules using the user's LIVE glue/wasm_imports.js!
      const glueFactory = new Function(`${files[gluePath]}\nreturn createWasmImports;`);
      const createWasmImports = glueFactory();
      if (typeof createWasmImports !== "function") {
        throw new Error(`${gluePath} must define function createWasmImports(rt)`);
      }

      const rt = {
        packFib,
        unpackFib,
        enter: (langId, valN) => fibHostEnter(langId, valN),
        exit: (langId, valN, resVal) => fibHostExit(langId, valN, resVal),
        log: (text) => emit({ type: "bazel_log", line: `[glue] ${text}` }),
        mods: {},
        callC: (x) => rt.mods.c.exports.c_fib(x),
        callCpp: (x) => rt.mods.cpp.exports.cpp_fib(x),
        callJs: (x) => {
          fibHostEnter(2, x);
          const r = userJsFib(x);
          fibHostExit(2, x, r.value);
          return packFib(r.value, r.calls);
        },
        callRust: (x) => rt.mods.rust.exports.rust_fib(x),
        callZig: (x) => rt.mods.zig.exports.zig_fib(x),
        callSwift: (x) => rt.mods.swift.exports.swift_fib(x),
        callGo: (x) => {
          const r = globalThis.polyglotGoFib(x);
          return packFib(r.value, r.calls);
        },
        callPy: (x) => {
          const r = pyFib(Number(x));
          return { value: Number(r.get(0)), calls: Number(r.get(1)) };
        },
        callJava: (x) => runJavaFibSync(Number(x)),
      };

      const userJsFib = jsFactory((x) => unpackFib(rt.callRust(x)), rt);
      const customImports = createWasmImports(rt);
      const [cInst, cppInst, rustInst, zigInst, swiftInst] = await Promise.all([
        WebAssembly.instantiate(cBytes, customImports).then((r) => r.instance),
        WebAssembly.instantiate(cppBytes, customImports).then((r) => r.instance),
        WebAssembly.instantiate(baseBytes.rust, customImports).then((r) => r.instance),
        WebAssembly.instantiate(baseBytes.zig, customImports).then((r) => r.instance),
        WebAssembly.instantiate(baseBytes.swift, customImports).then((r) => r.instance),
      ]);
      rt.mods = { c: cInst, cpp: cppInst, rust: rustInst, zig: zigInst, swift: swiftInst };
      executedActions++;

      emit({ type: "bazel_log", line: `[6/6] Linked 5 wasm32 modules + Go 1.27 + CPython + OpenJDK 27 via ${gluePath}` });
      emit({ type: "bazel_log", line: `INFO: Build completed successfully (${executedActions} executed, ${cachedActions} cached) in ${buildMs} ms.` });

      const entryFn = plan.entry || "c_fib";
      emit({ type: "status", text: `Running //:${plan.binaryName || "polyglot_fib"} -> ${entryFn}(${n})…`, progress: -1 });
      emit({ type: "bazel_log", line: `INFO: Running //:${plan.binaryName || "polyglot_fib"} (${entryFn}(${n}))` });

      activeFib = {
        depth: 0,
        maxDepth: 0,
        counts: new Array(9).fill(0),
        stack: [],
        events: [],
        lines: [],
        cFib: (x) => rt.callC(x),
        cppFib: (x) => rt.callCpp(x),
        jsFib: (x) => unpackFib(rt.callJs(x)),
        pyFib,
        runtimeOverrides,
      };

      const entryMap = {
        c_fib: (x) => unpackFib(rt.callC(x)),
        cpp_fib: (x) => unpackFib(rt.callCpp(x)),
        js_fib: (x) => unpackFib(rt.callJs(x)),
        rust_fib: (x) => unpackFib(rt.callRust(x)),
        zig_fib: (x) => unpackFib(rt.callZig(x)),
        swift_fib: (x) => unpackFib(rt.callSwift(x)),
        go_fib: (x) => unpackFib(rt.callGo(x)),
        py_fib: (x) => rt.callPy(x),
        java_fib: (x) => rt.callJava(x),
      };
      const invoke = entryMap[entryFn];
      if (!invoke) throw new Error(`Unknown BUILD.bazel entry "${entryFn}". Valid entries: ${Object.keys(entryMap).join(", ")}`);

      const t0 = performance.now();
      const result = invoke(n);
      const runMs = +(performance.now() - t0).toFixed(2);
      const snapshot = activeFib;
      activeFib = null;

      emit({
        type: "done_workspace",
        n,
        entry: entryFn,
        value: result.value,
        totalCalls: result.calls,
        maxDepth: snapshot.maxDepth,
        counts: snapshot.counts,
        events: snapshot.events,
        trace: snapshot.lines.join("\n"),
        buildMs,
        runMs,
        executedActions,
        cachedActions,
      });
    } catch (err) {
      activeFib = null;
      emit({ type: "error", message: String((err && err.message) || err) });
    }
    return;
  }

  if (msg.type === "run_fib") {
    const { id, n, sources, modified } = msg;
    const emit = (m) => self.postMessage({ ...m, id });
    try {
      let buildMs = 0;
      await ensureFibModules(emit);
      const runtimeOverrides = {};

      let cFib = fibModules.c.exports.c_fib;
      if (modified.c) {
        const { instance, ms } = await compileWithRealClang("c", sources.c, emit, "c_fib", fibWasmImports);
        buildMs += ms;
        cFib = instance.exports.c_fib;
        runtimeOverrides[0] = "Live LLVM 22 clang + wasm-ld (c_fib)";
      }

      let cppFib = fibModules.cpp.exports.cpp_fib;
      if (modified.cpp) {
        const { instance, ms } = await compileWithRealClang("cpp", sources.cpp, emit, "cpp_fib", fibWasmImports);
        buildMs += ms;
        cppFib = instance.exports.cpp_fib;
        runtimeOverrides[1] = "Live LLVM 22 clang++ + wasm-ld (cpp_fib)";
      }

      if (modified.go) {
        buildMs += await compileAndStartGoFib(sources.go, emit);
        runtimeOverrides[5] = "Live Go 1.27 (cmd/compile.wasm + cmd/link.wasm)";
      } else {
        await ensurePrebuiltGoFib(emit);
      }

      const pyFib = await preparePythonFib(sources.python, emit);
      const jsFib = prepareJsFib(sources.javascript);

      emit({ type: "status", text: `Running 9-language mutual-recursive c_fib(${n})…`, progress: -1 });

      activeFib = {
        depth: 0,
        maxDepth: 0,
        counts: new Array(9).fill(0),
        stack: [],
        events: [],
        lines: [],
        cFib,
        cppFib,
        jsFib,
        pyFib,
        runtimeOverrides,
      };

      const t0 = performance.now();
      const result = unpackFib(cFib(n));
      const runMs = +(performance.now() - t0).toFixed(2);
      const snapshot = activeFib;
      activeFib = null;

      emit({
        type: "done_fib",
        n,
        value: result.value,
        totalCalls: result.calls,
        maxDepth: snapshot.maxDepth,
        counts: snapshot.counts,
        events: snapshot.events,
        trace: snapshot.lines.join("\n"),
        buildMs,
        runMs,
      });
    } catch (err) {
      activeFib = null;
      emit({ type: "error", message: String((err && err.message) || err) });
    }
    return;
  }

  if (msg.type !== "run") return;

  const { id, chain, initialValue, sources, modified } = msg;
  const emit = (m) => self.postMessage({ ...m, id });
  try {
    let buildMs = 0;
    await ensureCoreModules(emit);

    const hasC = chain.includes(0);
    const hasCpp = chain.includes(1);
    const hasGo = chain.includes(5);
    const hasPy = chain.includes(6);
    const hasJs = chain.includes(7);

    const runtimeOverrides = {};

    let cHop = coreModules.c.exports.c_hop;
    if (hasC && modified.c) {
      const { instance, ms } = await compileWithRealClang("c", sources.c, emit);
      buildMs += ms;
      cHop = instance.exports.c_hop;
      runtimeOverrides[0] = "Live LLVM 22 clang + wasm-ld";
    }

    let cppHop = coreModules.cpp.exports.cpp_hop;
    if (hasCpp && modified.cpp) {
      const { instance, ms } = await compileWithRealClang("cpp", sources.cpp, emit);
      buildMs += ms;
      cppHop = instance.exports.cpp_hop;
      runtimeOverrides[1] = "Live LLVM 22 clang++ + wasm-ld";
    }

    if (hasGo) {
      if (modified.go) {
        buildMs += await compileAndStartGo(sources.go, emit);
        runtimeOverrides[5] = "Live Go 1.27 (cmd/compile.wasm + cmd/link.wasm)";
      } else {
        await ensurePrebuiltGo(emit);
      }
    }

    let pyHop = null;
    if (hasPy) pyHop = await preparePythonHop(sources.python, emit);

    let jsHop = null;
    if (hasJs) jsHop = prepareJsHop(sources.javascript);

    emit({ type: "status", text: `Executing ${chain.length}-hop tagged-union FFI chain…`, progress: -1 });

    activeRun = {
      chain, step: 0, depth: 0, maxDepth: 0, lastResTag: 0, retTag: 0,
      events: [], lines: [], cHop, cppHop, pyHop, jsHop, runtimeOverrides,
    };

    const t0 = performance.now();
    const finalRes = dispatchCurrent(0, BigInt(initialValue));
    const runMs = +(performance.now() - t0).toFixed(2);
    const snapshot = activeRun;
    activeRun = null;

    emit({
      type: "done",
      finalValue: formatTagged(finalRes.tag, finalRes.pay),
      maxDepth: snapshot.maxDepth,
      events: snapshot.events,
      trace: snapshot.lines.join("\n"),
      buildMs,
      runMs,
    });
  } catch (err) {
    activeRun = null;
    emit({ type: "error", message: String((err && err.message) || err) });
  }
};
