// In-Browser Bazel Starlark Evaluator & Build-Graph Planner.
// Parses real BUILD.bazel Starlark syntax, validates target deps & input files,
// extracts real compiler flags (copts, javacopts, exports, entry, default_n),
// and produces the execution plan for the live WebAssembly toolchains.
"use strict";

function tokenizeStarlark(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  while (i < src.length) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\r") { i++; continue; }
    if (ch === "\n") { line++; i++; continue; }
    if (ch === "#") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      const startLine = line;
      i++;
      let val = "";
      while (i < src.length && src[i] !== q) {
        if (src[i] === "\\" && i + 1 < src.length) {
          i++;
          const esc = src[i];
          val += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
        } else {
          if (src[i] === "\n") line++;
          val += src[i];
        }
        i++;
      }
      if (i >= src.length) throw new Error(`BUILD.bazel:${startLine}: unterminated string literal`);
      i++;
      tokens.push({ type: "str", value: val, line: startLine });
      continue;
    }
    if ((ch >= "0" && ch <= "9") || (ch === "-" && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      let num = ch;
      i++;
      while (i < src.length && src[i] >= "0" && src[i] <= "9") num += src[i++];
      tokens.push({ type: "num", value: Number(num), line });
      continue;
    }
    if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_") {
      let id = ch;
      i++;
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) id += src[i++];
      if (id === "True") tokens.push({ type: "bool", value: true, line });
      else if (id === "False") tokens.push({ type: "bool", value: false, line });
      else if (id === "None") tokens.push({ type: "null", value: null, line });
      else tokens.push({ type: "id", value: id, line });
      continue;
    }
    if ("()[],=:{}".includes(ch)) {
      tokens.push({ type: ch, value: ch, line });
      i++;
      continue;
    }
    throw new Error(`BUILD.bazel:${line}: unexpected character '${ch}'`);
  }
  return tokens;
}

export function evaluateBuildBazel(buildSrc, workspaceFiles) {
  const tokens = tokenizeStarlark(buildSrc);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const expect = (type) => {
    const t = next();
    if (!t || t.type !== type) {
      throw new Error(`BUILD.bazel:${t ? t.line : "EOF"}: expected '${type}', got '${t ? t.value : "EOF"}'`);
    }
    return t;
  };

  const vars = {};
  const loads = [];
  const targets = new Map();

  function parseValue() {
    const t = peek();
    if (!t) throw new Error("BUILD.bazel: unexpected EOF while parsing value");
    if (t.type === "str" || t.type === "num" || t.type === "bool" || t.type === "null") { next(); return t.value; }
    if (t.type === "id") {
      next();
      if (t.value in vars) return vars[t.value];
      throw new Error(`BUILD.bazel:${t.line}: undefined identifier '${t.value}'`);
    }
    if (t.type === "[") {
      next();
      const arr = [];
      while (peek() && peek().type !== "]") {
        arr.push(parseValue());
        if (peek() && peek().type === ",") next();
      }
      expect("]");
      return arr;
    }
    if (t.type === "{") {
      next();
      const obj = {};
      while (peek() && peek().type !== "}") {
        const k = parseValue();
        expect(":");
        const v = parseValue();
        obj[k] = v;
        if (peek() && peek().type === ",") next();
      }
      expect("}");
      return obj;
    }
    throw new Error(`BUILD.bazel:${t.line}: unexpected token '${t.value}'`);
  }

  function parseCall(ruleName, callLine) {
    expect("(");
    const positional = [];
    const kwargs = {};
    while (peek() && peek().type !== ")") {
      if (peek().type === "id" && tokens[pos + 1] && tokens[pos + 1].type === "=") {
        const key = next().value;
        next(); // '='
        kwargs[key] = parseValue();
      } else {
        positional.push(parseValue());
      }
      if (peek() && peek().type === ",") next();
    }
    expect(")");

    if (ruleName === "load") {
      loads.push({ bzl: positional[0], symbols: positional.slice(1), line: callLine });
      return;
    }
    if (!kwargs.name) {
      throw new Error(`BUILD.bazel:${callLine}: rule '${ruleName}' requires a 'name' attribute`);
    }
    if (targets.has(kwargs.name)) {
      throw new Error(`BUILD.bazel:${callLine}: duplicate target name ':${kwargs.name}'`);
    }
    targets.set(kwargs.name, { rule: ruleName, line: callLine, attrs: kwargs });
  }

  while (pos < tokens.length) {
    const t = expect("id");
    if (peek() && peek().type === "=") {
      next();
      vars[t.value] = parseValue();
    } else if (peek() && peek().type === "(") {
      parseCall(t.value, t.line);
    } else {
      throw new Error(`BUILD.bazel:${t.line}: expected '(' or '=' after '${t.value}'`);
    }
  }

  // Validate all referenced files & deps!
  const checkFile = (targetName, line, filePath) => {
    if (!filePath || !(filePath in workspaceFiles)) {
      throw new Error(`BUILD.bazel:${line}: target '//:${targetName}' references missing file '${filePath}'`);
    }
  };

  for (const [name, t] of targets) {
    const a = t.attrs;
    for (const field of ["srcs", "hdrs"]) {
      if (Array.isArray(a[field])) {
        for (const f of a[field]) checkFile(name, t.line, f);
      }
    }
    for (const field of ["bridge", "driver", "glue"]) {
      if (typeof a[field] === "string") checkFile(name, t.line, a[field]);
    }
    if (Array.isArray(a.deps)) {
      for (const dep of a.deps) {
        const clean = dep.replace(/^(\/\/)?:/, "");
        if (!targets.has(clean)) {
          throw new Error(`BUILD.bazel:${t.line}: target '//:${name}' depends on unknown target '${dep}'`);
        }
      }
    }
  }

  // Locate the main polyglot_binary target and resolve its language targets.
  const bin = [...targets.values()].find((t) => t.rule === "polyglot_binary");
  if (!bin) {
    throw new Error("BUILD.bazel: missing a 'polyglot_binary(...)' target");
  }

  const mode = bin.attrs.mode || (Array.isArray(bin.attrs.chain) ? "chain" : "fib");
  const isChain = mode === "chain";

  const findByRule = (rule, pred) => [...targets.values()].find((t) => t.rule === rule && (!pred || pred(t)));
  const cppT = findByRule("cc_wasm_library", (t) => (t.attrs.srcs || []).some((s) => s.endsWith(".cc") || s.endsWith(".cpp")));
  const cT = findByRule("cc_wasm_library", (t) => t !== cppT && (t.attrs.srcs || []).some((s) => s.endsWith(".c")));
  const goT = findByRule("go_wasm_binary");
  const pyT = findByRule("py_wasm_library");
  const jsT = findByRule("js_library");
  const javaT = findByRule("java_wasm_library");

  const reqSrcs = (t) => {
    if (!Array.isArray(t.attrs.srcs) || t.attrs.srcs.length === 0) {
      throw new Error(`BUILD.bazel:${t.line}: target '//:${t.attrs.name}' requires a non-empty 'srcs' list`);
    }
    return t.attrs.srcs;
  };

  const defaultCopts = ["-Os"];
  const sameList = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

  const plan = {
    mode,
    binaryName: bin.attrs.name,
    entry: bin.attrs.entry || (isChain ? "chain" : "c_fib"),
    defaultN: Number.isInteger(bin.attrs.default_n) ? bin.attrs.default_n : 10,
    defaultValue: bin.attrs.default_value !== undefined ? bin.attrs.default_value : 1,
    chain: Array.isArray(bin.attrs.chain)
      ? bin.attrs.chain
      : ["js", "cpp", "rust", "zig", "swift", "go", "c", "py", "java"],
    glue: bin.attrs.glue || (isChain ? null : "glue/wasm_imports.js"),
    c: cT ? (() => {
      const srcs = reqSrcs(cT);
      return {
        name: cT.attrs.name,
        src: srcs[0],
        srcs,
        hdrs: cT.attrs.hdrs || [],
        copts: cT.attrs.copts || defaultCopts,
        customCopts: !sameList(cT.attrs.copts || defaultCopts, defaultCopts),
        exports: cT.attrs.exports || [isChain ? "c_hop" : "c_fib"],
      };
    })() : null,
    cpp: cppT ? (() => {
      const srcs = reqSrcs(cppT);
      return {
        name: cppT.attrs.name,
        src: srcs[0],
        srcs,
        hdrs: cppT.attrs.hdrs || [],
        copts: cppT.attrs.copts || defaultCopts,
        customCopts: !sameList(cppT.attrs.copts || defaultCopts, defaultCopts),
        exports: cppT.attrs.exports || [isChain ? "cpp_hop" : "cpp_fib"],
      };
    })() : null,
    go: goT ? (() => {
      const srcs = reqSrcs(goT);
      return { name: goT.attrs.name, src: srcs[0], srcs };
    })() : null,
    py: pyT ? (() => {
      const srcs = reqSrcs(pyT);
      return {
        name: pyT.attrs.name,
        src: srcs[0],
        srcs,
        bridge: pyT.attrs.bridge || (isChain ? "glue/py_chain_bridge.py" : "glue/py_bridge.py"),
      };
    })() : null,
    js: jsT ? (() => {
      const srcs = reqSrcs(jsT);
      return { name: jsT.attrs.name, src: srcs[0], srcs };
    })() : null,
    java: javaT ? (() => {
      const srcs = reqSrcs(javaT);
      return {
        name: javaT.attrs.name,
        src: srcs[0],
        srcs,
        driver: javaT.attrs.driver || "glue/PolyglotDriver.java",
        javacopts: javaT.attrs.javacopts || [],
      };
    })() : null,
  };

  return {
    loads,
    targets: [...targets.values()],
    plan,
  };
}
