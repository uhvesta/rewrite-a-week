import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = process.env.POLYGLOT_RUNFILES_ROOT || process.cwd();
const readWasm = (rel) => fs.readFileSync(path.join(root, rel));

// Extract PolyglotHopWasm.class from Bazel-built OpenJDK 21 JAR (minimal ZIP reader).
function readZipEntry(buf, targetName) {
  // Find End of Central Directory (PK\x05\x06)
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("EOCD not found in jar");
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const cdCount = buf.readUInt16LE(eocd + 10);
  let pos = cdOffset;
  for (let n = 0; n < cdCount; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error("Bad CD header");
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");
    pos += 46 + nameLen + extraLen + commentLen;
    if (name === targetName) {
      const lNameLen = buf.readUInt16LE(localOff + 26);
      const lExtraLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const slice = buf.subarray(dataStart, dataStart + compSize);
      return method === 0 ? slice : zlib.inflateRawSync(slice);
    }
  }
  throw new Error(`${targetName} not found in jar`);
}

let state = null;
const env = {
  env: {
    wasm_enter(langId, before, after) {
      state.events.push(`ENTER:${langId}:d${state.depth}:${before}->${after}`);
    },
    wasm_next(val) {
      if (state.step + 1 >= state.chain.length) return val;
      state.step++;
      try {
        return dispatch(val);
      } finally {
        state.step--;
      }
    },
    wasm_exit(langId, finalVal) {
      state.events.push(`EXIT:${langId}:d${state.depth}:${finalVal}`);
    },
  },
};

const [cMod, cppMod, rustMod, zigMod, swiftMod, jvmMod, c2wMod] = await Promise.all([
  WebAssembly.instantiate(readWasm("wasm/c_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/cpp_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/rust_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/zig_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/swift_hop.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/minijvm.wasm"), env).then((r) => r.instance),
  WebAssembly.instantiate(readWasm("wasm/c2wasm.wasm"), {}).then((r) => r.instance),
]);

// Load real OpenJDK 21 .class bytecode into minijvm.wasm
const jarBuf = readWasm("wasm/java/libpolyglot_hop_wasm_jar.jar");
const classBytes = readZipEntry(jarBuf, "PolyglotHopWasm.class");
const cPtr = jvmMod.exports.alloc_class_buf(classBytes.length);
new Uint8Array(jvmMod.exports.memory.buffer, cPtr, classBytes.length).set(classBytes);
const major = jvmMod.exports.load_class(classBytes.length);
if (major < 50) throw new Error(`Unexpected class major version: ${major}`);
console.log(`Loaded OpenJDK 21 PolyglotHopWasm.class (major=${major}, ${classBytes.length} B) into minijvm.wasm`);

let activeCHop = cMod.exports.c_hop;

function dispatch(val) {
  const lang = state.chain[state.step];
  state.depth++;
  if (state.depth > state.maxDepth) state.maxDepth = state.depth;
  try {
    switch (lang) {
      case 0: return activeCHop(val);
      case 1: return cppMod.exports.cpp_hop(val);
      case 2: return rustMod.exports.rust_hop(val);
      case 3: return zigMod.exports.zig_hop(val);
      case 4: return swiftMod.exports.swift_hop(val);
      case 7: {
        const after = val + 23n;
        env.env.wasm_enter(7, val, after);
        const res = env.env.wasm_next(after);
        env.env.wasm_exit(7, res);
        return res;
      }
      case 8: return jvmMod.exports.java_hop(val);
      default: throw new Error(`Unknown lang ${lang}`);
    }
  } finally {
    state.depth--;
  }
}

const TRANSFORMS = {
  0: (x) => x * 2n + 1n,
  1: (x) => x + 10n,
  2: (x) => x * 3n - 2n,
  3: (x) => x + 7n,
  4: (x) => x * 2n + 5n,
  7: (x) => x + 23n,
  8: (x) => x * 2n + 29n,
};

// Test 1: Full 7-module native WASM chain (JS -> C++ -> Rust -> Zig -> Swift -> C -> Java)
{
  const chain = [7, 1, 2, 3, 4, 0, 8];
  const expected = chain.reduce((a, id) => TRANSFORMS[id](a), 1n);
  state = { chain, step: 0, depth: 0, maxDepth: 0, events: [] };
  const got = dispatch(1n);
  if (got !== expected || state.maxDepth !== chain.length) {
    throw new Error(`WASM Test 1 failed: got=${got} expected=${expected} maxDepth=${state.maxDepth}`);
  }
  console.log(`PASS WASM Test 1: 7-hop WASM stack (C/C++/Rust/Zig/Swift/Java-MiniJVM/JS) 1 -> ${got}, maxDepth=${state.maxDepth}, javaInsns=${jvmMod.exports.last_insn_count()}`);
}

// Test 2: Re-entrant 14-hop double cycle across all WASM modules (including Java -> ... -> Java)
{
  const chain = [8, 0, 1, 2, 3, 4, 7, 4, 3, 2, 1, 0, 8, 7];
  const expected = chain.reduce((a, id) => TRANSFORMS[id](a), 2n);
  state = { chain, step: 0, depth: 0, maxDepth: 0, events: [] };
  const got = dispatch(2n);
  if (got !== expected || state.maxDepth !== chain.length) {
    throw new Error(`WASM Test 2 failed: got=${got} expected=${expected} maxDepth=${state.maxDepth}`);
  }
  console.log(`PASS WASM Test 2: 14-hop re-entrant WASM stack 2 -> ${got}, maxDepth=${state.maxDepth}`);
}

// Test 3: Live in-browser C-to-WASM compilation via c2wasm.wasm!
{
  const customC = `
#include <stdint.h>
int64_t transform(int64_t x) {
    int64_t acc = x;
    int64_t i = 0;
    while (i < 3) {
        acc = acc + 10;
        i = i + 1;
    }
    if (acc > 20) {
        return acc * 2;
    }
    return acc;
}
`;
  const enc = new TextEncoder().encode(customC);
  const sPtr = c2wMod.exports.alloc_src(enc.length);
  new Uint8Array(c2wMod.exports.memory.buffer, sPtr, enc.length).set(enc);
  const wasmLen = c2wMod.exports.compile(enc.length);
  if (wasmLen <= 0) {
    const ePtr = c2wMod.exports.err_ptr();
    const eLen = c2wMod.exports.err_len();
    throw new Error(`c2wasm failed: ${new TextDecoder().decode(new Uint8Array(c2wMod.exports.memory.buffer, ePtr, eLen))}`);
  }
  const oPtr = c2wMod.exports.out_ptr();
  const compiledBytes = new Uint8Array(c2wMod.exports.memory.buffer, oPtr, wasmLen).slice();
  const { instance } = await WebAssembly.instantiate(compiledBytes, env);
  activeCHop = instance.exports.c_hop;

  // Custom C on 1 -> (1 + 30) * 2 = 62 -> Rust (62*3-2=184) -> Swift (184*2+5=373) -> Java (373*2+29=775)
  state = { chain: [0, 2, 4, 8], step: 0, depth: 0, maxDepth: 0, events: [] };
  const got = dispatch(1n);
  if (got !== 775n || state.maxDepth !== 4) {
    throw new Error(`WASM Test 3 (c2wasm) failed: got=${got} expected=775 maxDepth=${state.maxDepth}`);
  }
  console.log(`PASS WASM Test 3: c2wasm.wasm live-compiled C (${wasmLen} B .wasm) -> Rust -> Swift -> Java: 1 -> ${got}`);
}
