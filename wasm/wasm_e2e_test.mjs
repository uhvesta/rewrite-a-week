import fs from "node:fs";
import path from "node:path";

const root = process.env.POLYGLOT_RUNFILES_ROOT || process.cwd();
const readWasm = (rel) => fs.readFileSync(path.join(root, rel));

const i32 = (x) => Number(BigInt.asIntN(32, BigInt(x)));
const packPair = (a, b) => BigInt.asIntN(64, (BigInt(a >>> 0) << 32n) | BigInt(b >>> 0));
const unpackPair = (raw) => {
  const u = BigInt.asUintN(64, raw);
  return [i32(u >> 32n), i32(u & 0xffffffffn)];
};
const showVal = (tag, pay) => {
  if (tag === 1) { const [a, b] = unpackPair(pay); return `Pair(${a},${b})`; }
  if (tag === 2) { const [n, d] = unpackPair(pay); return `Ratio(${n}/${d})`; }
  return `Int(${pay})`;
};

let state = null;
const env = {
  env: {
    wasm_enter(langId, bTag, bPay, aTag, aPay) {
      state.events.push(`ENTER:${langId}:d${state.depth}:${showVal(bTag, bPay)}->${showVal(aTag, aPay)}`);
    },
    wasm_next(tag, pay) {
      if (state.step + 1 >= state.chain.length) {
        state.lastResTag = tag;
        return pay;
      }
      state.step++;
      try {
        const res = dispatch(tag, pay);
        state.lastResTag = res.tag;
        return res.pay;
      } finally {
        state.step--;
      }
    },
    wasm_res_tag() {
      return state.lastResTag;
    },
    wasm_set_ret_tag(tag) {
      state.retTag = tag;
    },
    wasm_exit(langId, fTag, fPay) {
      state.events.push(`EXIT:${langId}:d${state.depth}:${showVal(fTag, fPay)}`);
    },
  },
};

const [cMod, cppMod, rustMod, zigMod, swiftMod] = await Promise.all([
  WebAssembly.instantiate(readWasm("wasm/c_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/cpp_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/rust_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/zig_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/swift_hop.wasm"), env).then((r) => r.instance),
]);

function dispatch(tag, pay) {
  const lang = state.chain[state.step];
  state.depth++;
  if (state.depth > state.maxDepth) state.maxDepth = state.depth;
  try {
    let outPay;
    switch (lang) {
      case 0: outPay = cMod.exports.c_hop(tag, pay); return { tag: state.retTag, pay: outPay };
      case 1: outPay = cppMod.exports.cpp_hop(tag, pay); return { tag: state.retTag, pay: outPay };
      case 2: outPay = rustMod.exports.rust_hop(tag, pay); return { tag: state.retTag, pay: outPay };
      case 3: outPay = zigMod.exports.zig_hop(tag, pay); return { tag: state.retTag, pay: outPay };
      case 4: outPay = swiftMod.exports.swift_hop(tag, pay); return { tag: state.retTag, pay: outPay };
      case 7: {
        let aTag = tag, aPay = pay;
        if (tag === 0) aPay = pay + 23n;
        else { const [hi, lo] = unpackPair(pay); aPay = packPair(i32(hi + 23), lo); }
        env.env.wasm_enter(7, tag, pay, aTag, aPay);
        const rPay = env.env.wasm_next(aTag, aPay);
        const rTag = env.env.wasm_res_tag();
        env.env.wasm_exit(7, rTag, rPay);
        return { tag: rTag, pay: rPay };
      }
      default: throw new Error(`Unknown lang ${lang}`);
    }
  } finally {
    state.depth--;
  }
}

// JS(Int 1 -> Int 24) -> C++(Pair 24,10) -> Rust(Ratio 70/11) -> Zig(Pair 77,11) -> Swift(Int 170) -> C(Int 341)
{
  const chain = [7, 1, 2, 3, 4, 0];
  state = { chain, step: 0, depth: 0, maxDepth: 0, lastResTag: 0, retTag: 0, events: [] };
  const got = dispatch(0, 1n);
  const shown = showVal(got.tag, got.pay);
  if (shown !== "Int(341)" || state.maxDepth !== 6) {
    throw new Error(`WASM Tagged-Union Test 1 failed: got=${shown} expected=Int(341) maxDepth=${state.maxDepth}`);
  }
  console.log(`PASS WASM Test 1: 6-hop tagged-union stack (JS->C++->Rust->Zig->Swift->C) Int(1) -> ${shown}`);
  for (const e of state.events) console.log("  " + e);
}

// Double cycle (12 hops)
{
  const chain = [0, 1, 2, 3, 4, 7, 4, 3, 2, 1, 0, 7];
  state = { chain, step: 0, depth: 0, maxDepth: 0, lastResTag: 0, retTag: 0, events: [] };
  const got = dispatch(0, 2n);
  if (state.maxDepth !== 12) {
    throw new Error(`WASM Tagged-Union Test 2 failed: maxDepth=${state.maxDepth}`);
  }
  console.log(`PASS WASM Test 2: 12-hop re-entrant tagged-union WASM stack Int(2) -> ${showVal(got.tag, got.pay)}, maxDepth=${state.maxDepth}`);
}

// Test 3: Direct mutual-recursive Fibonacci WASM ring:
// c_fib.wasm -> cpp_fib.wasm -> js_fib -> rust_fib.wasm -> zig_fib.wasm -> swift_fib.wasm -> c_fib.wasm
{
  let fibDepth = 0, fibMaxDepth = 0;
  const counts = new Array(9).fill(0);
  const unpackFib = (bits) => {
    const u = BigInt.asUintN(64, bits);
    return { value: i32(u & 0xffffffffn), calls: i32(u >> 32n) };
  };
  const packFib = (value, calls) => BigInt.asUintN(64, (BigInt(calls >>> 0) << 32n) | BigInt(value >>> 0));

  let cFibInst, cppFibInst, rustFibInst, zigFibInst, swiftFibInst;
  const fibEnv = {
    env: {
      fib_enter(langId) {
        counts[langId]++;
        fibDepth++;
        if (fibDepth > fibMaxDepth) fibMaxDepth = fibDepth;
      },
      fib_exit() {
        fibDepth--;
      },
      cpp_fib: (n) => cppFibInst.exports.cpp_fib(n),
      js_fib: (n) => {
        fibEnv.env.fib_enter(2);
        let res;
        if (n <= 1) res = { value: n, calls: 1 };
        else {
          const a = unpackFib(rustFibInst.exports.rust_fib(n - 1));
          const b = unpackFib(rustFibInst.exports.rust_fib(n - 2));
          res = { value: a.value + b.value, calls: a.calls + b.calls + 1 };
        }
        fibEnv.env.fib_exit();
        return packFib(res.value, res.calls);
      },
      zig_fib: (n) => zigFibInst.exports.zig_fib(n),
      swift_fib: (n) => swiftFibInst.exports.swift_fib(n),
      go_fib: (n) => cFibInst.exports.c_fib(n), // wrap ring back to C for 6-module test
    },
  };

  [cFibInst, cppFibInst, rustFibInst, zigFibInst, swiftFibInst] = await Promise.all([
    WebAssembly.instantiate(readWasm("wasm/c_fib.wasm"), fibEnv).then((r) => r.instance),
    WebAssembly.instantiate(readWasm("wasm/cpp_fib.wasm"), fibEnv).then((r) => r.instance),
    WebAssembly.instantiate(readWasm("wasm/rust_fib.wasm"), fibEnv).then((r) => r.instance),
    WebAssembly.instantiate(readWasm("wasm/zig_fib.wasm"), fibEnv).then((r) => r.instance),
    WebAssembly.instantiate(readWasm("wasm/swift_fib.wasm"), fibEnv).then((r) => r.instance),
  ]);

  const got = unpackFib(cFibInst.exports.c_fib(10));
  if (got.value !== 55 || got.calls !== 177 || fibMaxDepth < 10) {
    throw new Error(`WASM Fib Test 3 failed: value=${got.value} calls=${got.calls} maxDepth=${fibMaxDepth}`);
  }
  console.log(`PASS WASM Test 3: Direct mutual-recursive c_fib(10) = ${got.value} (${got.calls} calls, maxDepth=${fibMaxDepth}, C/C++/JS/Rust/Zig/Swift all active!)`);
}
