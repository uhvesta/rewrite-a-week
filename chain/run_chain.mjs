import path from "node:path";

const LANG_IDS = {
  c: 0, cpp: 1, rust: 2, zig: 3, swift: 4, go: 5, python: 6, javascript: 7, js: 7, java: 8,
};

const i32 = (x) => Number(BigInt.asIntN(32, BigInt(x)));
const packPair = (a, b) => BigInt.asIntN(64, (BigInt(a >>> 0) << 32n) | BigInt(b >>> 0));
const unpackPair = (raw) => {
  const u = BigInt.asUintN(64, raw);
  return [i32(u >> 32n), i32(u & 0xffffffffn)];
};

function decodeVal(tag, raw) {
  if (tag === 1) { const [a, b] = unpackPair(raw); return { tag: "pair", a, b }; }
  if (tag === 2) { const [num, den] = unpackPair(raw); return { tag: "ratio", num, den }; }
  return { tag: "int", value: raw };
}

function encodeVal(v) {
  if (v.tag === "pair") return [1, packPair(v.a, v.b)];
  if (v.tag === "ratio") return [2, packPair(v.num, v.den)];
  return [0, BigInt(v.value)];
}

function showVal(v) {
  if (v.tag === "pair") return `Pair(${v.a},${v.b})`;
  if (v.tag === "ratio") return `Ratio(${v.num}/${v.den})`;
  return `Int(${v.value})`;
}

// Reference tagged-union transforms for verification across all 9 languages.
const TRANSFORMS = {
  0: (v) => v.tag === "pair" ? { tag: "int", value: BigInt(v.a) + BigInt(v.b) + 1n }
          : v.tag === "ratio" ? { tag: "int", value: BigInt(v.num) * 2n + BigInt(v.den) }
          : { tag: "int", value: v.value * 2n + 1n },
  1: (v) => v.tag === "pair" ? { tag: "pair", a: i32(v.a + 10), b: i32(v.b + 1) }
          : v.tag === "ratio" ? { tag: "ratio", num: i32(v.num + 10), den: v.den }
          : { tag: "pair", a: i32(v.value), b: 10 },
  2: (v) => v.tag === "pair" ? { tag: "ratio", num: i32(v.a * 3 - 2), den: i32(v.b + 1) }
          : v.tag === "ratio" ? { tag: "int", value: BigInt(v.num) * 3n - BigInt(v.den) }
          : { tag: "ratio", num: i32(Number(BigInt.asIntN(32, v.value)) * 3 - 2), den: 2 },
  3: (v) => v.tag === "pair" ? { tag: "pair", a: i32(v.a + 7), b: i32(v.b * 2) }
          : v.tag === "ratio" ? { tag: "pair", a: i32(v.num + 7), b: v.den }
          : { tag: "pair", a: i32(v.value + 7n), b: 7 },
  4: (v) => v.tag === "pair" ? { tag: "int", value: BigInt(v.a) * 2n + BigInt(v.b) + 5n }
          : v.tag === "ratio" ? { tag: "ratio", num: i32(v.num * 2 + 5), den: i32(v.den + 1) }
          : { tag: "int", value: v.value * 2n + 5n },
  5: (v) => v.tag === "pair" ? { tag: "int", value: BigInt(v.a) + BigInt(v.b) + 13n }
          : v.tag === "ratio" ? { tag: "pair", a: i32(v.num + 13), b: i32(v.den + 13) }
          : { tag: "pair", a: i32(v.value + 13n), b: 13 },
  6: (v) => v.tag === "pair" ? { tag: "ratio", num: i32(v.a + v.b + 17), den: 3 }
          : v.tag === "ratio" ? { tag: "int", value: BigInt(v.num) * 2n + BigInt(v.den) + 17n }
          : { tag: "ratio", num: i32(v.value * 2n + 17n), den: 3 },
  7: (v) => v.tag === "pair" ? { tag: "pair", a: i32(v.a + 23), b: v.b }
          : v.tag === "ratio" ? { tag: "ratio", num: i32(v.num + 23), den: v.den }
          : { tag: "int", value: v.value + 23n },
  8: (v) => v.tag === "pair" ? { tag: "int", value: BigInt(v.a) + BigInt(v.b) + 29n }
          : v.tag === "ratio" ? { tag: "int", value: BigInt(v.num) * 2n + BigInt(v.den) + 29n }
          : { tag: "int", value: v.value * 2n + 29n },
};

const root = process.env.POLYGLOT_RUNFILES_ROOT || process.cwd();
const resolveRunfile = (rel) => (path.isAbsolute(rel) ? rel : path.join(root, rel));
for (const key of ["POLYGLOT_GO_LIB", "POLYGLOT_JAVA_JAR", "POLYGLOT_PY_DIR", "POLYGLOT_NAPI_ADDON"]) {
  if (process.env[key]) process.env[key] = resolveRunfile(process.env[key]);
}

const addonMod = { exports: {} };
process.dlopen(addonMod, process.env.POLYGLOT_NAPI_ADDON);
const addon = addonMod.exports;

// Idiomatic JS discriminated-union hop handler.
addon.setJsHandler((ctxPtr) => {
  const before = decodeVal(addon.ctxGetTag(ctxPtr), addon.ctxGetPayload(ctxPtr));
  const after = TRANSFORMS[7](before);
  const [aTag, aRaw] = encodeVal(after);
  addon.ctxSetTagged(ctxPtr, aTag, aRaw);

  const depth = addon.ctxDepth(ctxPtr);
  const step = addon.ctxStep(ctxPtr);
  addon.ctxTrace(
    ctxPtr,
    `[depth=${depth} step=${step}] ENTER JavaScript (Node ${process.version} union): ${showVal(before)} -> ${showVal(after)}`
  );

  const rc = addon.ctxNext(ctxPtr);
  if (rc !== 0) return rc;

  const finalVal = decodeVal(addon.ctxGetTag(ctxPtr), addon.ctxGetPayload(ctxPtr));
  addon.ctxTrace(
    ctxPtr,
    `[depth=${depth} step=${step}] EXIT  JavaScript (Node ${process.version} union): ${showVal(finalVal)}`
  );
  return 0;
});

let chainArg = "javascript,cpp,rust,zig,swift,go,c,python,java";
let initialValue = 1n;
let verify = false;
let allPairs = false;

for (const arg of process.argv.slice(2)) {
  if (arg.startsWith("--chain=")) chainArg = arg.slice("--chain=".length);
  else if (arg.startsWith("--value=")) initialValue = BigInt(arg.slice("--value=".length));
  else if (arg === "--verify") verify = true;
  else if (arg === "--all-pairs") allPairs = true;
}

if (allPairs) {
  const allNames = ["c", "cpp", "rust", "zig", "swift", "go", "python", "javascript", "java"];
  let passed = 0;
  const t0 = performance.now();
  for (const a of allNames) {
    for (const b of allNames) {
      const ids = [LANG_IDS[a], LANG_IDS[b]];
      const expected = ids.reduce((acc, id) => TRANSFORMS[id](acc), { tag: "int", value: 1n });
      const res = addon.runChain(ids, 0, 1n);
      const got = decodeVal(res.tag, res.payload);
      if (res.code !== 0 || showVal(got) !== showVal(expected) || res.maxDepth !== 2) {
        console.error(`FAIL pair ${a} -> ${b}: code=${res.code} got=${showVal(got)} expected=${showVal(expected)} depth=${res.maxDepth} err=${res.error}`);
        process.exit(1);
      }
      passed++;
    }
  }
  console.log(`PASS: verified all ${passed}/81 directed tagged-union FFI pairs (9x9 matrix) in ${(performance.now() - t0).toFixed(2)} ms!`);
  process.exit(0);
}

const names = chainArg.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const ids = names.map((n) => {
  if (!(n in LANG_IDS)) { console.error(`Unknown language: ${n}`); process.exit(2); }
  return LANG_IDS[n];
});

const initVal = { tag: "int", value: initialValue };
const expected = ids.reduce((acc, id) => TRANSFORMS[id](acc), initVal);
const t0 = performance.now();
const res = addon.runChain(ids, 0, initialValue);
const elapsedMs = (performance.now() - t0).toFixed(2);

if (res.code !== 0) {
  console.error(`FFI chain failed (code=${res.code}): ${res.error}`);
  if (res.trace) console.error(res.trace);
  process.exit(1);
}

const got = decodeVal(res.tag, res.payload);
console.log(`=== Polyglot Tagged-Union FFI Chain (${ids.length} hops, peak stack depth=${res.maxDepth}, ${elapsedMs} ms) ===`);
console.log(`Chain: ${names.join(" -> ")}`);
console.log(`Value: ${showVal(initVal)} -> ${showVal(got)} (expected ${showVal(expected)})`);
console.log(res.trace.trimEnd());

if (verify) {
  if (showVal(got) !== showVal(expected)) {
    console.error(`FAIL: value mismatch: got ${showVal(got)}, expected ${showVal(expected)}`);
    process.exit(1);
  }
  if (res.maxDepth !== ids.length) {
    console.error(`FAIL: maxDepth mismatch: got ${res.maxDepth}, expected ${ids.length}`);
    process.exit(1);
  }
  console.log(`PASS: verified ${ids.length}-hop unbroken tagged-union call stack!`);
}
