// Polyglot 9-Language FFI Chain Web Worker.
//
// Runs all 9 languages FOR REAL in WebAssembly / Browser on ONE unbroken call stack:
//   0 C          : Bazel @llvm c_hop.wasm, OR live-compiled via c2wasm.wasm
//   1 C++        : Bazel @llvm cpp_hop.wasm
//   2 Rust       : Bazel @rules_rust rust_hop.wasm
//   3 Zig        : Bazel @rules_zig zig_hop.wasm
//   4 Swift      : Bazel @swift_toolchains Embedded Swift 6.4 swift_hop.wasm
//   5 Go         : Bazel @rules_go go_hop.wasm, OR live-compiled via Go cmd/compile.wasm + cmd/link.wasm
//   6 Python     : Real CPython compiled to WASM via Pyodide
//   7 JavaScript : Native Browser JS engine inside this Web Worker
//   8 Java       : Bazel OpenJDK 21 PolyglotHopWasm.class interpreted by minijvm.wasm
"use strict";

const LANG_META = {
  0: { key: "c",          name: "C",          runtime: "LLVM clang wasm32" },
  1: { key: "cpp",        name: "C++",        runtime: "LLVM clang++ wasm32" },
  2: { key: "rust",       name: "Rust",       runtime: "rustc 1.100 wasm32" },
  3: { key: "zig",        name: "Zig",        runtime: "zig 0.17 wasm32" },
  4: { key: "swift",      name: "Swift",      runtime: "Embedded Swift 6.4 wasm32" },
  5: { key: "go",         name: "Go",         runtime: "go 1.27 js/wasm" },
  6: { key: "python",     name: "Python",     runtime: "CPython WASM (Pyodide)" },
  7: { key: "javascript", name: "JavaScript", runtime: "Browser JS Engine" },
  8: { key: "java",       name: "Java",       runtime: "OpenJDK 21 .class on minijvm.wasm" },
};

// --- Minimal in-memory POSIX FS for Go cmd/compile.wasm + cmd/link.wasm (from go-borrow).
const S_IFDIR = 0o040000;
const S_IFREG = 0o100000;
const O = { O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_EXCL: 128, O_TRUNC: 512, O_APPEND: 1024, O_DIRECTORY: 65536 };

function fsError(code) {
  const err = new Error(code);
  err.code = code;
  return err;
}

class MemFS {
  constructor() {
    this.constants = O;
    this.nodes = new Map();
    this.fds = new Map();
    this.nextFd = 3;
    this.nextIno = 1;
    this.cwd = "/";
    this.onOutput = () => {};
    this.mkdirAll("/");
  }
  resolve(p) {
    const parts = (p.startsWith("/") ? p : `${this.cwd}/${p}`).split("/");
    const out = [];
    for (const seg of parts) {
      if (seg === "" || seg === ".") continue;
      if (seg === "..") out.pop();
      else out.push(seg);
    }
    return "/" + out.join("/");
  }
  parent(p) {
    const i = p.lastIndexOf("/");
    return i <= 0 ? "/" : p.slice(0, i);
  }
  newNode(dir, data) {
    const now = Date.now();
    return { dir, data: data || new Uint8Array(0), size: data ? data.length : 0, shared: !!data, ino: this.nextIno++, mtimeMs: now };
  }
  mkdirAll(p) {
    p = this.resolve(p);
    if (this.nodes.has(p)) return;
    if (p !== "/") this.mkdirAll(this.parent(p));
    this.nodes.set(p, this.newNode(true));
  }
  writeFile(p, data) {
    p = this.resolve(p);
    this.mkdirAll(this.parent(p));
    this.nodes.set(p, this.newNode(false, data));
  }
  readFile(p) {
    const n = this.nodes.get(this.resolve(p));
    return n && !n.dir ? n.data.subarray(0, n.size) : null;
  }
  removeTree(p) {
    p = this.resolve(p);
    for (const k of [...this.nodes.keys()]) {
      if (k === p || k.startsWith(p + "/")) this.nodes.delete(k);
    }
  }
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
      buf.set(node.data.subarray(0, node.size));
      node.data = buf;
      node.shared = false;
    }
  }
  open(p, flags, mode, cb) {
    p = this.resolve(p);
    let node = this.nodes.get(p);
    if (node && flags & O.O_CREAT && flags & O.O_EXCL) return cb(fsError("EEXIST"));
    if (!node) {
      if (!(flags & O.O_CREAT)) return cb(fsError("ENOENT"));
      const dir = this.nodes.get(this.parent(p));
      if (!dir || !dir.dir) return cb(fsError("ENOENT"));
      node = this.newNode(false);
      this.nodes.set(p, node);
    }
    if (flags & O.O_DIRECTORY && !node.dir) return cb(fsError("ENOTDIR"));
    if (node.dir && flags & (O.O_WRONLY | O.O_RDWR)) return cb(fsError("EISDIR"));
    if (flags & O.O_TRUNC && !node.dir) { node.size = 0; node.mtimeMs = Date.now(); }
    const fd = this.nextFd++;
    this.fds.set(fd, { node, pos: 0, flags });
    cb(null, fd);
  }
  close(fd, cb) { if (!this.fds.delete(fd)) return cb(fsError("EBADF")); cb(null); }
  read(fd, buf, offset, length, position, cb) {
    if (fd === 0) return cb(null, 0);
    const f = this.fds.get(fd);
    if (!f) return cb(fsError("EBADF"));
    if (f.node.dir) return cb(fsError("EISDIR"));
    const pos = position == null ? f.pos : position;
    const n = Math.max(0, Math.min(length, f.node.size - pos));
    buf.set(f.node.data.subarray(pos, pos + n), offset);
    if (position == null) f.pos += n;
    cb(null, n);
  }
  writeSync(fd, buf) {
    if (fd === 1 || fd === 2) { this.onOutput(fd, buf.slice()); return buf.length; }
    throw fsError("EBADF");
  }
  write(fd, buf, offset, length, position, cb) {
    if (fd === 1 || fd === 2) { this.onOutput(fd, buf.slice(offset, offset + length)); return cb(null, length); }
    const f = this.fds.get(fd);
    if (!f) return cb(fsError("EBADF"));
    const node = f.node;
    let pos = position == null ? f.pos : position;
    if (f.flags & O.O_APPEND) pos = node.size;
    this.grow(node, pos + length);
    node.data.set(buf.subarray(offset, offset + length), pos);
    node.size = Math.max(node.size, pos + length);
    node.mtimeMs = Date.now();
    if (position == null) f.pos = pos + length;
    cb(null, length);
  }
  fstat(fd, cb) { const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF")); cb(null, this.statNode(f.node)); }
  stat(p, cb) { const n = this.nodes.get(this.resolve(p)); if (!n) return cb(fsError("ENOENT")); cb(null, this.statNode(n)); }
  lstat(p, cb) { this.stat(p, cb); }
  readdir(p, cb) {
    p = this.resolve(p);
    const n = this.nodes.get(p);
    if (!n) return cb(fsError("ENOENT"));
    if (!n.dir) return cb(fsError("ENOTDIR"));
    const prefix = p === "/" ? "/" : p + "/";
    const names = [];
    for (const k of this.nodes.keys()) {
      if (k !== p && k.startsWith(prefix) && !k.slice(prefix.length).includes("/")) names.push(k.slice(prefix.length));
    }
    cb(null, names.sort());
  }
  mkdir(p, perm, cb) {
    p = this.resolve(p);
    if (this.nodes.has(p)) return cb(fsError("EEXIST"));
    const dir = this.nodes.get(this.parent(p));
    if (!dir || !dir.dir) return cb(fsError("ENOENT"));
    this.nodes.set(p, this.newNode(true));
    cb(null);
  }
  unlink(p, cb) { p = this.resolve(p); const n = this.nodes.get(p); if (!n) return cb(fsError("ENOENT")); if (n.dir) return cb(fsError("EISDIR")); this.nodes.delete(p); cb(null); }
  rmdir(p, cb) { p = this.resolve(p); if (!this.nodes.has(p)) return cb(fsError("ENOENT")); this.nodes.delete(p); cb(null); }
  rename(from, to, cb) {
    from = this.resolve(from); to = this.resolve(to);
    if (!this.nodes.has(from)) return cb(fsError("ENOENT"));
    for (const [k, n] of [...this.nodes]) {
      if (k === from || k.startsWith(from + "/")) { this.nodes.delete(k); this.nodes.set(to + k.slice(from.length), n); }
    }
    cb(null);
  }
  ftruncate(fd, len, cb) { const f = this.fds.get(fd); if (!f) return cb(fsError("EBADF")); this.grow(f.node, len); f.node.size = len; cb(null); }
  truncate(p, len, cb) { const n = this.nodes.get(this.resolve(p)); if (!n) return cb(fsError("ENOENT")); this.grow(n, len); n.size = len; cb(null); }
  fsync(fd, cb) { cb(null); }
  chmod(p, m, cb) { cb(null); }
  fchmod(fd, m, cb) { cb(null); }
  chown(p, u, g, cb) { cb(null); }
  fchown(fd, u, g, cb) { cb(null); }
  lchown(p, u, g, cb) { cb(null); }
  utimes(p, a, m, cb) { cb(null); }
  link(p, l, cb) { cb(fsError("EPERM")); }
  symlink(p, l, cb) { cb(fsError("EPERM")); }
  readlink(p, cb) { cb(fsError("EINVAL")); }
}

const memfs = new MemFS();
if (typeof globalThis.fs === "undefined") {
  globalThis.fs = memfs;
  globalThis.process = {
    getuid: () => 0, getgid: () => 0, geteuid: () => 0, getegid: () => 0, getgroups: () => [0],
    pid: 1, ppid: 0, umask: () => 0o022,
    cwd: () => memfs.cwd,
    chdir: (dir) => { memfs.cwd = memfs.resolve(dir); },
  };
  globalThis.path = { resolve: (...segs) => memfs.resolve(segs.join("/")) };
}

// --- Active chain call-stack state (synchronous across all 9 runtimes!)
let activeRun = null;

function hostEnter(langId, beforeBig, afterBig, extraRuntime) {
  if (!activeRun) return;
  const meta = LANG_META[langId];
  const rt = extraRuntime || activeRun.runtimeOverrides[langId] || meta.runtime;
  const ev = {
    kind: "enter",
    langId,
    lang: meta.name,
    key: meta.key,
    runtime: rt,
    depth: activeRun.depth,
    step: activeRun.step,
    before: beforeBig.toString(),
    after: afterBig.toString(),
  };
  activeRun.events.push(ev);
  activeRun.lines.push(
    `[depth=${ev.depth} step=${ev.step}] ENTER ${meta.name} (${rt}): ${ev.before} -> ${ev.after}`
  );
}

function hostExit(langId, finalBig, extraRuntime) {
  if (!activeRun) return;
  const meta = LANG_META[langId];
  const rt = extraRuntime || activeRun.runtimeOverrides[langId] || meta.runtime;
  const ev = {
    kind: "exit",
    langId,
    lang: meta.name,
    key: meta.key,
    runtime: rt,
    depth: activeRun.depth,
    step: activeRun.step,
    value: finalBig.toString(),
  };
  activeRun.events.push(ev);
  activeRun.lines.push(
    `[depth=${ev.depth} step=${ev.step}] EXIT  ${meta.name} (${rt}): value=${ev.value}`
  );
}

function dispatchCurrent(valBig) {
  const run = activeRun;
  if (!run || run.step >= run.chain.length) return valBig;

  const langId = run.chain[run.step];
  run.depth++;
  if (run.depth > run.maxDepth) run.maxDepth = run.depth;

  let out = valBig;
  try {
    switch (langId) {
      case 0: // C (WASM)
        out = run.cHop(valBig);
        break;
      case 1: // C++ (WASM)
        out = coreModules.cpp.exports.cpp_hop(valBig);
        break;
      case 2: // Rust (WASM)
        out = coreModules.rust.exports.rust_hop(valBig);
        break;
      case 3: // Zig (WASM)
        out = coreModules.zig.exports.zig_hop(valBig);
        break;
      case 4: // Swift (Embedded Swift WASM)
        out = coreModules.swift.exports.swift_hop(valBig);
        break;
      case 5: { // Go (js/wasm)
        const resStr = globalThis.polyglotGoHop(valBig.toString());
        out = BigInt(resStr);
        break;
      }
      case 6: { // Python (CPython WASM / Pyodide)
        const resStr = run.pyHop(valBig.toString());
        out = BigInt(resStr);
        break;
      }
      case 7: { // JavaScript (Browser JS)
        out = run.jsHop(valBig);
        break;
      }
      case 8: { // Java (OpenJDK 21 .class on minijvm.wasm)
        out = coreModules.minijvm.exports.java_hop(valBig);
        run.javaInsns = coreModules.minijvm.exports.last_insn_count();
        break;
      }
      default:
        throw new Error(`Unknown langId ${langId}`);
    }
  } finally {
    run.depth--;
  }
  return out;
}

function hostNext(valBig) {
  const run = activeRun;
  if (!run || run.step + 1 >= run.chain.length) return valBig;
  run.step++;
  try {
    return dispatchCurrent(valBig);
  } finally {
    run.step--;
  }
}

// Exposed on globalThis so Go (syscall/js) and Pyodide (js module) can call synchronously!
globalThis.wasmEnterStr = (langId, beforeStr, afterStr) =>
  hostEnter(Number(langId), BigInt(beforeStr), BigInt(afterStr));
globalThis.wasmNextStr = (valStr) => hostNext(BigInt(valStr)).toString();
globalThis.wasmExitStr = (langId, finalStr) =>
  hostExit(Number(langId), BigInt(finalStr));

const wasmEnvImports = {
  env: {
    wasm_enter: (langId, before, after) => hostEnter(langId, before, after),
    wasm_next: (val) => hostNext(val),
    wasm_exit: (langId, finalVal) => hostExit(langId, finalVal),
  },
};

// --- Asset loading helpers
const baseUrl = new URL(".", self.location.href);
let sizesCache = null;

async function getSizes() {
  if (!sizesCache) {
    try {
      const r = await fetch(new URL("sizes.json", baseUrl));
      sizesCache = r.ok ? await r.json() : {};
    } catch {
      sizesCache = {};
    }
  }
  return sizesCache;
}

async function fetchBytes(url, onChunk) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} fetching ${url}`);
  if (!resp.body) {
    const b = new Uint8Array(await resp.arrayBuffer());
    if (onChunk) onChunk(b.length);
    return b;
  }
  const reader = resp.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.length;
    if (onChunk) onChunk(value.length);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

async function fetchGz(url, onChunk) {
  const raw = await fetchBytes(url, onChunk);
  if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) {
    const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return raw;
}

// --- Core WASM modules (C, C++, Rust, Zig, Swift, MiniJVM + .class, C2WASM)
let coreModules = null;

async function ensureCoreModules(emit) {
  if (coreModules) return coreModules;
  emit({ type: "status", text: "Loading Bazel WASM modules (C, C++, Rust, Zig, Swift, Java MiniJVM, C2WASM)…", progress: -1 });
  const [cB, cppB, rustB, zigB, swiftB, jvmB, classB, c2wB] = await Promise.all([
    fetchBytes(new URL("c_hop.wasm", baseUrl)),
    fetchBytes(new URL("cpp_hop.wasm", baseUrl)),
    fetchBytes(new URL("rust_hop.wasm", baseUrl)),
    fetchBytes(new URL("zig_hop.wasm", baseUrl)),
    fetchBytes(new URL("swift_hop.wasm", baseUrl)),
    fetchBytes(new URL("minijvm.wasm", baseUrl)),
    fetchBytes(new URL("PolyglotHopWasm.class", baseUrl)),
    fetchBytes(new URL("c2wasm.wasm", baseUrl)),
  ]);

  const [cInst, cppInst, rustInst, zigInst, swiftInst, jvmInst, c2wInst] = await Promise.all([
    WebAssembly.instantiate(cB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(cppB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(rustB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(zigB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(swiftB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(jvmB, wasmEnvImports).then((r) => r.instance),
    WebAssembly.instantiate(c2wB, {}).then((r) => r.instance),
  ]);

  // Load real OpenJDK 21 PolyglotHopWasm.class bytecode into minijvm.wasm!
  const ptr = jvmInst.exports.alloc_class_buf(classB.length);
  new Uint8Array(jvmInst.exports.memory.buffer, ptr, classB.length).set(classB);
  const classMajor = jvmInst.exports.load_class(classB.length);
  if (classMajor < 0) {
    throw new Error(`minijvm.wasm failed to parse PolyglotHopWasm.class (code ${classMajor})`);
  }

  coreModules = {
    c: cInst,
    cpp: cppInst,
    rust: rustInst,
    zig: zigInst,
    swift: swiftInst,
    minijvm: jvmInst,
    c2wasm: c2wInst,
    javaClassMajor: classMajor,
  };
  return coreModules;
}

// --- Live C compilation via c2wasm.wasm
let cachedCSrc = null;
let cachedCInst = null;

async function compileCSource(src) {
  if (cachedCSrc === src && cachedCInst) return cachedCInst;
  const enc = new TextEncoder().encode(src);
  const c2w = coreModules.c2wasm.exports;
  const ptr = c2w.alloc_src(enc.length);
  new Uint8Array(c2w.memory.buffer, ptr, enc.length).set(enc);
  const outLen = c2w.compile(enc.length);
  if (outLen < 0) {
    const ePtr = c2w.err_ptr();
    const eLen = c2w.err_len();
    const errText = new TextDecoder().decode(new Uint8Array(c2w.memory.buffer, ePtr, eLen));
    throw new Error(`C compile error: ${errText}`);
  }
  const oPtr = c2w.out_ptr();
  const wasmBytes = new Uint8Array(c2w.memory.buffer, oPtr, outLen).slice();
  const { instance } = await WebAssembly.instantiate(wasmBytes, wasmEnvImports);
  cachedCSrc = src;
  cachedCInst = instance;
  return instance;
}

// --- Go WASM runtime + live in-browser Go compiler (cmd/compile.wasm + cmd/link.wasm)
let wasmExecLoaded = false;
let goDefaultReady = false;
let goToolchain = null;
let lastGoSource = null;

function ensureWasmExec() {
  if (!wasmExecLoaded) {
    importScripts(new URL("wasm_exec.js", baseUrl).href);
    wasmExecLoaded = true;
  }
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
    emit({
      type: "status",
      text: `Loading prebuilt Go WASM hop · ${(got / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ""} MB`,
      progress: total ? Math.min(got / total, 1) : -1,
    });
  });
  emit({ type: "status", text: "Starting Go WASM runtime…", progress: -1 });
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
  for (const [pkgPath, size] of header) {
    memfs.writeFile(`/pkg/${pkgPath}.a`, bytes.subarray(off, off + size));
    packages.push(pkgPath);
    off += size;
  }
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
    emit({
      type: "status",
      text: `Downloading Go compiler (WASM, first edit only) · ${(got / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB`,
      progress: total ? Math.min(got / total, 1) : -1,
    });
  };
  const [cBytes, lBytes, pBytes] = await Promise.all(files.map((f) => fetchGz(new URL(f, baseUrl), tick)));
  emit({ type: "status", text: "Preparing Go compiler (cmd/compile + cmd/link)…", progress: -1 });
  const packages = unpackGoPackages(pBytes);
  const importcfg = packages.map((p) => `packagefile ${p}=/pkg/${p}.a`).join("\n") + "\n";
  memfs.writeFile("/pkg/importcfg", new TextEncoder().encode(importcfg));
  const [compile, link] = await Promise.all([WebAssembly.compile(cBytes), WebAssembly.compile(lBytes)]);
  goToolchain = { compile, link, packages };
  return goToolchain;
}

async function runGoTool(mod, argv) {
  const go = new Go();
  go.argv = argv;
  go.env = { GOOS: "js", GOARCH: "wasm", GOROOT: "/goroot", HOME: "/home", TMPDIR: "/tmp", PWD: memfs.cwd };
  let exitCode = 0;
  go.exit = (c) => { exitCode = c; };
  const dec = new TextDecoder();
  let text = "";
  memfs.onOutput = (fd, bytes) => { text += dec.decode(bytes, { stream: true }); };
  const inst = await WebAssembly.instantiate(mod, go.importObject);
  await go.run(inst);
  text += dec.decode();
  return { exitCode, output: text };
}

async function compileAndStartGo(src, emit) {
  if (lastGoSource === src && typeof globalThis.polyglotGoHop === "function") return 0;
  const tc = await ensureGoCompiler(emit);
  const t0 = performance.now();
  memfs.removeTree("/work");
  memfs.removeTree("/tmp");
  memfs.mkdirAll("/work");
  memfs.mkdirAll("/tmp");
  memfs.mkdirAll("/home");
  memfs.writeFile("/work/main.go", new TextEncoder().encode(src));
  memfs.cwd = "/work";

  emit({ type: "status", text: "Compiling Go with cmd/compile.wasm…", progress: -1 });
  let r = await runGoTool(tc.compile, [
    "compile", "-o", "/work/main.a", "-p", "main", "-complete", "-c=1", "-nolocalimports",
    "-trimpath", "/work=>", "-importcfg", "/pkg/importcfg", "-pack", "main.go",
  ]);
  if (r.exitCode !== 0) {
    throw new Error(`Go compile failed:\n${r.output}`);
  }

  emit({ type: "status", text: "Linking Go binary with cmd/link.wasm…", progress: -1 });
  r = await runGoTool(tc.link, [
    "link", "-o", "/work/main.wasm", "-importcfg", "/pkg/importcfg", "-buildmode=exe", "-s", "-w", "/work/main.a",
  ]);
  if (r.exitCode !== 0) {
    throw new Error(`Go link failed:\n${r.output}`);
  }

  const wasmBytes = memfs.readFile("/work/main.wasm").slice();
  memfs.removeTree("/work/main.a");
  memfs.removeTree("/work/main.wasm");
  await startGoHopWasm(wasmBytes);
  lastGoSource = src;
  return Math.round(performance.now() - t0);
}

// --- Python (CPython WASM via Pyodide)
let pyodideInstance = null;

async function ensurePyodide(emit) {
  if (pyodideInstance) return pyodideInstance;
  emit({ type: "status", text: "Loading CPython WebAssembly runtime (Pyodide, first Python run only)…", progress: -1 });
  importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js");
  pyodideInstance = await loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.5/full/" });
  return pyodideInstance;
}

async function preparePythonHop(pySrc, emit) {
  const pyodide = await ensurePyodide(emit);
  const wrapper = `
import js
${pySrc}

def _polyglot_py_hop(val_str):
    before = int(val_str)
    after = int(transform(before))
    js.wasmEnterStr(6, str(before), str(after))
    res_str = str(js.wasmNextStr(str(after)))
    js.wasmExitStr(6, res_str)
    return res_str
`;
  pyodide.runPython(wrapper);
  return pyodide.globals.get("_polyglot_py_hop");
}

function prepareJsHop(jsSrc) {
  const factory = new Function(`
    ${jsSrc}
    return function(before) {
      const after = BigInt(transform(before));
      return after;
    };
  `);
  const transformFn = factory();
  return (beforeBig) => {
    const afterBig = transformFn(beforeBig);
    hostEnter(7, beforeBig, afterBig);
    const result = hostNext(afterBig);
    hostExit(7, result);
    return result;
  };
}

// --- Message handler
self.onmessage = async (e) => {
  const { type, id, chain, initialValue, sources, modified } = e.data;
  if (type !== "run") return;

  const emit = (msg) => self.postMessage({ ...msg, id });
  try {
    let buildMs = 0;
    await ensureCoreModules(emit);

    const hasC = chain.includes(0);
    const hasGo = chain.includes(5);
    const hasPy = chain.includes(6);
    const hasJs = chain.includes(7);

    const runtimeOverrides = {};

    // 1. C: use Bazel @llvm c_hop.wasm if unmodified, or compile live via c2wasm.wasm!
    let cHop = coreModules.c.exports.c_hop;
    if (hasC && modified.c) {
      emit({ type: "status", text: "Compiling C -> WebAssembly with c2wasm.wasm…", progress: -1 });
      const t0 = performance.now();
      const inst = await compileCSource(sources.c);
      buildMs += Math.round(performance.now() - t0);
      cHop = inst.exports.c_hop;
      runtimeOverrides[0] = "Live C -> WASM (c2wasm.wasm)";
    }

    // 2. Go: use prebuilt go_hop.wasm if unmodified, or compile live with cmd/compile.wasm + cmd/link.wasm!
    if (hasGo) {
      if (modified.go) {
        buildMs += await compileAndStartGo(sources.go, emit);
        runtimeOverrides[5] = "Live Go 1.27 (cmd/compile.wasm + cmd/link.wasm)";
      } else {
        await ensurePrebuiltGo(emit);
      }
    }

    // 3. Python: run user Python live in Pyodide (CPython WASM)
    let pyHop = null;
    if (hasPy) {
      pyHop = await preparePythonHop(sources.python, emit);
    }

    // 4. JavaScript: run user JS live in Worker
    let jsHop = null;
    if (hasJs) {
      jsHop = prepareJsHop(sources.javascript);
    }

    emit({ type: "status", text: `Executing ${chain.length}-hop polyglot FFI chain…`, progress: -1 });

    activeRun = {
      chain,
      step: 0,
      depth: 0,
      maxDepth: 0,
      events: [],
      lines: [],
      cHop,
      pyHop,
      jsHop,
      javaInsns: 0,
      runtimeOverrides,
    };

    const t0 = performance.now();
    const finalVal = dispatchCurrent(BigInt(initialValue));
    const runMs = +(performance.now() - t0).toFixed(2);
    const snapshot = activeRun;
    activeRun = null;

    emit({
      type: "done",
      finalValue: finalVal.toString(),
      maxDepth: snapshot.maxDepth,
      events: snapshot.events,
      trace: snapshot.lines.join("\n"),
      javaInsns: snapshot.javaInsns,
      javaClassMajor: coreModules.javaClassMajor,
      buildMs,
      runMs,
    });
  } catch (err) {
    activeRun = null;
    emit({ type: "error", message: String((err && err.message) || err) });
  }
};
