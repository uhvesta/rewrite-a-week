import path from "node:path";

const root = process.env.POLYGLOT_RUNFILES_ROOT || process.cwd();
const resolveRunfile = (rel) => (path.isAbsolute(rel) ? rel : path.join(root, rel));

process.env.POLYGLOT_FIB_GO_LIB = resolveRunfile(process.env.POLYGLOT_FIB_GO_LIB);
process.env.POLYGLOT_FIB_JAVA_JAR = resolveRunfile(process.env.POLYGLOT_FIB_JAVA_JAR);
process.env.POLYGLOT_FIB_PY_DIR = resolveRunfile(process.env.POLYGLOT_FIB_PY_DIR);

const addonMod = { exports: {} };
process.dlopen(addonMod, resolveRunfile(process.env.POLYGLOT_FIB_ADDON));
const addon = addonMod.exports;

const LANG_NAMES = ["C", "C++", "JavaScript", "Rust", "Zig", "Swift", "Go", "Python", "Java"];

// 3. JavaScript -> directly calls Rust (rust_fib), called directly BY C++ (cpp_fib)!
function jsFib(n) {
  addon.traceEnter(2, n);
  let res;
  if (n <= 1) {
    res = { value: n, calls: 1 };
  } else {
    const a = addon.rustFib(n - 1);
    const b = addon.rustFib(n - 2);
    res = { value: a.value + b.value, calls: a.calls + b.calls + 1 };
  }
  addon.traceExit(2, n, res.value);
  return res;
}

addon.setJsFib(jsFib);

const args = process.argv.slice(2);
const testMode = args.includes("--test");
const nArg = args.find((a) => /^\d+$/.test(a));
const targetN = nArg ? Number(nArg) : 10;

function runFib(n) {
  addon.traceReset();
  const res = addon.cFib(n);
  const stats = addon.getStats();
  return { res, stats };
}

if (testMode) {
  const expected = [
    [0, 0],
    [1, 1],
    [2, 1],
    [5, 5],
    [9, 34],
    [10, 55],
  ];
  for (const [n, want] of expected) {
    const { res, stats } = runFib(n);
    if (res.value !== want) {
      console.error(`FAIL: c_fib(${n}) = ${res.value}, expected ${want}`);
      process.exit(1);
    }
    console.log(`c_fib(${n}) = ${res.value} (${res.calls} calls, max_depth=${stats.maxDepth})`);
    if (n === 10) {
      if (stats.maxDepth < 10) {
        console.error(`FAIL: expected maxDepth >= 10 (Java -> C wrap-around), got ${stats.maxDepth}`);
        process.exit(1);
      }
      for (let i = 0; i < LANG_NAMES.length; i++) {
        if (stats.counts[i] <= 0) {
          console.error(`FAIL: ${LANG_NAMES[i]} was never called during c_fib(10)!`);
          process.exit(1);
        }
      }
      console.log("Per-language calls for c_fib(10):");
      console.log(LANG_NAMES.map((name, i) => `  ${name}: ${stats.counts[i]}`).join("\n"));
    }
  }
  console.log("ALL 9-LANGUAGE MUTUAL-RECURSIVE FIBONACCI CHECKS PASSED!");
  process.exit(0);
}

const { res, stats } = runFib(targetN);
console.log(`=== 9-Language Mutual-Recursive Fibonacci: c_fib(${targetN}) ===`);
console.log("Ring: C -> C++ -> JavaScript -> Rust -> Zig -> Swift -> Go -> Python -> Java -> C");
console.log(`Result: fib(${targetN}) = ${res.value}`);
console.log(`Total cross-language calls: ${res.calls}, Max call-stack depth: ${stats.maxDepth}`);
console.log("Calls per language:", LANG_NAMES.map((l, i) => `${l}=${stats.counts[i]}`).join(", "));
console.log("\nCall tree (first 400 events):");
console.log(stats.trace);
