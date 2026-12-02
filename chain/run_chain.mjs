import path from "node:path";

const LANG_IDS = {
  c: 0,
  cpp: 1,
  rust: 2,
  zig: 3,
  swift: 4,
  go: 5,
  python: 6,
  javascript: 7,
  js: 7,
  java: 8,
};

// Reference math to verify every single hop actually transformed the value.
const TRANSFORMS = {
  0: (x) => x * 2n + 1n,   // C
  1: (x) => x + 10n,       // C++
  2: (x) => x * 3n - 2n,   // Rust
  3: (x) => x + 7n,        // Zig
  4: (x) => x * 2n + 5n,   // Swift
  5: (x) => x + 13n,       // Go
  6: (x) => x * 2n + 17n,  // Python
  7: (x) => x + 23n,       // JavaScript
  8: (x) => x * 2n + 29n,  // Java
};

const root = process.env.POLYGLOT_RUNFILES_ROOT || process.cwd();
const resolveRunfile = (rel) => (path.isAbsolute(rel) ? rel : path.join(root, rel));

// Resolve relative env vars to absolute paths so dlopen / JVM / Python find them reliably.
for (const key of ["POLYGLOT_GO_LIB", "POLYGLOT_JAVA_JAR", "POLYGLOT_PY_DIR", "POLYGLOT_NAPI_ADDON"]) {
  if (process.env[key]) {
    process.env[key] = resolveRunfile(process.env[key]);
  }
}

const addonPath = process.env.POLYGLOT_NAPI_ADDON;
if (!addonPath) {
  console.error("POLYGLOT_NAPI_ADDON is not set");
  process.exit(1);
}

const addonMod = { exports: {} };
process.dlopen(addonMod, addonPath);
const addon = addonMod.exports;

// Register our real JavaScript (Node.js V8) hop handler for bidirectional N-API FFI.
addon.setJsHandler((ctxPtr) => {
  const before = addon.ctxGetValue(ctxPtr);
  const after = before + 23n;
  addon.ctxSetValue(ctxPtr, after);
  const depth = addon.ctxDepth(ctxPtr);
  const step = addon.ctxStep(ctxPtr);

  addon.ctxTrace(
    ctxPtr,
    `[depth=${depth} step=${step}] ENTER JavaScript (Node ${process.version} N-API): ${before} -> ${after} (x+23)`
  );

  const rc = addon.ctxNext(ctxPtr);
  if (rc !== 0) return rc;

  const finalVal = addon.ctxGetValue(ctxPtr);
  addon.ctxTrace(
    ctxPtr,
    `[depth=${depth} step=${step}] EXIT  JavaScript (Node ${process.version} N-API): value=${finalVal}`
  );
  return 0;
});

// Parse CLI arguments.
let chainArg = "javascript,cpp,rust,zig,swift,go,c,python,java";
let initialValue = 1n;
let verify = false;
let allPairs = false;

for (const arg of process.argv.slice(2)) {
  if (arg.startsWith("--chain=")) {
    chainArg = arg.slice("--chain=".length);
  } else if (arg.startsWith("--value=")) {
    initialValue = BigInt(arg.slice("--value=".length));
  } else if (arg === "--verify") {
    verify = true;
  } else if (arg === "--all-pairs") {
    allPairs = true;
  }
}

if (allPairs) {
  const allNames = ["c", "cpp", "rust", "zig", "swift", "go", "python", "javascript", "java"];
  let passed = 0;
  const t0 = performance.now();
  for (const a of allNames) {
    for (const b of allNames) {
      const ids = [LANG_IDS[a], LANG_IDS[b]];
      const expected = ids.reduce((acc, id) => TRANSFORMS[id](acc), 1n);
      const res = addon.runChain(ids, 1n);
      if (res.code !== 0 || res.value !== expected || res.maxDepth !== 2) {
        console.error(`FAIL pair ${a} -> ${b}: code=${res.code} val=${res.value} expected=${expected} depth=${res.maxDepth} err=${res.error}`);
        process.exit(1);
      }
      passed++;
    }
  }
  const ms = (performance.now() - t0).toFixed(2);
  console.log(`PASS: verified all ${passed}/81 directed FFI pairs (9x9 matrix) in ${ms} ms!`);
  process.exit(0);
}

const names = chainArg.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const ids = names.map((n) => {
  if (!(n in LANG_IDS)) {
    console.error(`Unknown language: ${n}`);
    process.exit(2);
  }
  return LANG_IDS[n];
});

const expected = ids.reduce((acc, id) => TRANSFORMS[id](acc), initialValue);
const t0 = performance.now();
const res = addon.runChain(ids, initialValue);
const elapsedMs = (performance.now() - t0).toFixed(2);

if (res.code !== 0) {
  console.error(`FFI chain failed (code=${res.code}): ${res.error}`);
  if (res.trace) console.error(res.trace);
  process.exit(1);
}

console.log(`=== Polyglot FFI Chain (${ids.length} hops, peak stack depth=${res.maxDepth}, ${elapsedMs} ms) ===`);
console.log(`Chain: ${names.join(" -> ")}`);
console.log(`Value: ${initialValue} -> ${res.value} (expected ${expected})`);
console.log(res.trace.trimEnd());

if (verify) {
  if (res.value !== expected) {
    console.error(`FAIL: value mismatch: got ${res.value}, expected ${expected}`);
    process.exit(1);
  }
  if (res.maxDepth !== ids.length) {
    console.error(`FAIL: maxDepth mismatch: got ${res.maxDepth}, expected ${ids.length}`);
    process.exit(1);
  }
  console.log(`PASS: verified ${ids.length}-hop unbroken call stack!`);
}
