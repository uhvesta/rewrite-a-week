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
