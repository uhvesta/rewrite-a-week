// Real OpenJDK 27 JVM Worker powered by uhvesta/browser-jvm (HotSpot Zero VM in WebAssembly).
//
// Emscripten spawns each JVM pthread as a Worker running this exact script with
// self.name === "em-pthread". Only the main JVM worker runs host().
"use strict";

const JVM_BASE =
  self.location.hostname === "uhvesta.github.io"
    ? "/browser-jvm/playground/"
    : "https://uhvesta.github.io/browser-jvm/playground/";

importScripts(JVM_BASE + "java.js");

if (self.name !== "em-pthread") {
  importScripts(JVM_BASE + "jvm-host.js");
  host();
}

function host() {
  const { runJava, fetchBundle, toolArgs } = self.JvmHost;
  const JVM_OPTIONS = ["-XX:+UseSerialGC", "-XX:-UsePerfData"];
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  // Unified driver supporting BOTH:
  //  1) Custom Chain Mode: HOP <tag> <pay> -> NEXT / DONE (PolyglotHop.java)
  //  2) Direct Fibonacci Mode: FIB <n> -> CALL_C <m> / FIB_RES <val> <calls> / FIB_DONE <val> <calls> (JavaFib.java)
  const DRIVER_JAVA = `import java.io.BufferedReader;
import java.io.InputStreamReader;

public class PolyglotDriver {
    private static final BufferedReader IN = new BufferedReader(new InputStreamReader(System.in));

    private static PolyglotHop.PolyglotVal decode(int tag, long pay) {
        return switch (tag) {
            case 1 -> new PolyglotHop.PairVal((int) (pay >>> 32), (int) pay);
            case 2 -> new PolyglotHop.RatioVal((int) (pay >>> 32), (int) pay);
            default -> new PolyglotHop.IntVal(pay);
        };
    }

    private static int tagOf(PolyglotHop.PolyglotVal v) {
        return switch (v) {
            case PolyglotHop.IntVal ignored -> 0;
            case PolyglotHop.PairVal ignored -> 1;
            case PolyglotHop.RatioVal ignored -> 2;
        };
    }

    private static long payOf(PolyglotHop.PolyglotVal v) {
        return switch (v) {
            case PolyglotHop.IntVal(long x) -> x;
            case PolyglotHop.PairVal(int a, int b) -> ((long) a << 32) | (b & 0xFFFFFFFFL);
            case PolyglotHop.RatioVal(int n, int d) -> ((long) n << 32) | (d & 0xFFFFFFFFL);
        };
    }

    private static String runHop(int bTag, long bPay) throws Exception {
        PolyglotHop.PolyglotVal before = decode(bTag, bPay);
        PolyglotHop.PolyglotVal after = PolyglotHop.transform(before);
        int aTag = tagOf(after);
        long aPay = payOf(after);
        System.out.println("NEXT " + bTag + " " + bPay + " " + aTag + " " + aPay);
        System.out.flush();
        while (true) {
            String line = IN.readLine();
            if (line == null) return aTag + " " + aPay;
            if (line.startsWith("HOP ")) {
                String[] p = line.split("\\\\s+");
                String nested = runHop(Integer.parseInt(p[1]), Long.parseLong(p[2]));
                System.out.println("DONE " + nested);
                System.out.flush();
            } else if (line.startsWith("RES ")) {
                return line.substring(4).trim();
            }
        }
    }

    // Called directly by JavaFib.fib(n) to invoke C's c_fib(m) over the WASM bridge!
    public static JavaFib.FibResult callCFib(int m) throws Exception {
        System.out.println("CALL_C " + m);
        System.out.flush();
        while (true) {
            String line = IN.readLine();
            if (line == null) return new JavaFib.FibResult(0, 1);
            if (line.startsWith("FIB ")) {
                int nestedN = Integer.parseInt(line.substring(4).trim());
                JavaFib.FibResult nested = JavaFib.fib(nestedN);
                System.out.println("FIB_DONE " + nested.value() + " " + nested.calls());
                System.out.flush();
            } else if (line.startsWith("FIB_RES ")) {
                String[] p = line.split("\\\\s+");
                return new JavaFib.FibResult(Integer.parseInt(p[1]), Integer.parseInt(p[2]));
            }
        }
    }

    public static void main(String[] args) throws Exception {
        System.out.println("READY " + Runtime.version());
        System.out.flush();
        String line;
        while ((line = IN.readLine()) != null) {
            if (line.startsWith("HOP ")) {
                String[] p = line.split("\\\\s+");
                String res = runHop(Integer.parseInt(p[1]), Long.parseLong(p[2]));
                System.out.println("DONE " + res);
                System.out.flush();
            } else if (line.startsWith("FIB ")) {
                int n = Integer.parseInt(line.substring(4).trim());
                JavaFib.FibResult res = JavaFib.fib(n);
                System.out.println("FIB_DONE " + res.value() + " " + res.calls());
                System.out.flush();
            } else if (line.equals("QUIT")) {
                break;
            }
        }
    }
}
`;

  let sabCtrl = null;
  let sabBytes = null;

  function signalWorker(state, payloadObj) {
    if (!sabCtrl || !sabBytes) return;
    const raw = enc.encode(JSON.stringify(payloadObj));
    sabBytes.set(raw.subarray(0, sabBytes.length), 0);
    Atomics.store(sabCtrl, 1, Math.min(raw.length, sabBytes.length));
    Atomics.store(sabCtrl, 0, state);
    Atomics.notify(sabCtrl, 0);
  }

  let factory = null;
  let wasm = null;
  let jdk = null;
  let workspace = new Map();
  let compiledKey = null;
  let liveInput = null;
  let jvmVersion = "OpenJDK 27";
  let readyResolve = null;

  async function ensureJdk(emit) {
    if (wasm && jdk) return;
    factory = self.createJava;
    emit({ type: "status", text: "Downloading OpenJDK 27 WebAssembly (uhvesta/browser-jvm)…", progress: 0 });
    const compiled = WebAssembly.compileStreaming(fetch(JVM_BASE + "java.wasm")).catch(async () =>
      WebAssembly.compile(await (await fetch(JVM_BASE + "java.wasm")).arrayBuffer())
    );
    [wasm, jdk] = await Promise.all([
      compiled,
      fetchBundle(JVM_BASE + "jdk.bundle.gz", (loaded, total) => {
        emit({
          type: "status",
          text: `Downloading OpenJDK 27 WebAssembly · ${(loaded / 1e6).toFixed(1)}${total ? ` / ${(total / 1e6).toFixed(1)}` : ""} MB`,
          progress: total ? Math.min(loaded / total, 1) : -1,
        });
      }),
    ]);
  }

  function normalizeExtraJava(extraJavaFiles) {
    if (!extraJavaFiles || typeof extraJavaFiles !== "object") return [];
    const baseNames = new Set(["PolyglotHop.java", "JavaFib.java", "PolyglotDriver.java"]);
    const entries = [];
    for (const [rawName, src] of Object.entries(extraJavaFiles)) {
      if (typeof src !== "string") continue;
      const name = rawName.split("/").pop();
      if (!name || !name.endsWith(".java") || baseNames.has(name)) continue;
      entries.push([name, src]);
    }
    entries.sort((a, b) => a[0].localeCompare(b[0]));
    return entries;
  }

  function makeCompileKey(hopSource, fibSource, driverSource, opts, extraEntries) {
    return JSON.stringify([hopSource, fibSource, driverSource || "", opts, extraEntries]);
  }

  async function compileJava(hopSource, fibSource, driverSource, javacopts, extraEntries, emit) {
    const nextWs = new Map();
    nextWs.set("PolyglotHop.java", enc.encode(hopSource));
    nextWs.set("JavaFib.java", enc.encode(fibSource));
    nextWs.set("PolyglotDriver.java", enc.encode(driverSource || DRIVER_JAVA));
    const javaFiles = ["PolyglotHop.java", "JavaFib.java", "PolyglotDriver.java"];
    for (const [name, src] of extraEntries) {
      nextWs.set(name, enc.encode(src));
      javaFiles.push(name);
    }
    const opts = Array.isArray(javacopts) ? javacopts : [];
    emit({ type: "status", text: `Compiling ${javaFiles.length} Java file(s) with real OpenJDK 27 javac ${opts.join(" ")}…`.trim(), progress: -1 });
    let errText = "";
    const res = await runJava({
      factory,
      jdk,
      args: toolArgs("javac", [...opts, ...javaFiles], JVM_OPTIONS),
      workspace: [...nextWs],
      stdout: (b) => { errText += dec.decode(b, { stream: true }); },
      stderr: (b) => { errText += dec.decode(b, { stream: true }); },
      options: {
        instantiateWasm(imports, done) {
          WebAssembly.instantiate(wasm, imports).then((inst) => done(inst, wasm));
          return {};
        },
      },
    });
    errText += dec.decode();
    workspace = new Map(res.workspace);
    if (res.code !== 0) {
      throw new Error(`javac failed (exit ${res.code}):\n${errText}`);
    }
    compiledKey = makeCompileKey(hopSource, fibSource, driverSource, opts, extraEntries);
  }

  function startPersistentJvm(emit) {
    if (liveInput) {
      try { liveInput.write(enc.encode("QUIT\n")); liveInput.end(); } catch {}
      liveInput = null;
    }
    emit({ type: "status", text: "Starting OpenJDK 27 HotSpot Zero VM…", progress: -1 });

    let lineBuf = "";
    let stderrBuf = "";
    return new Promise((resolve, reject) => {
      readyResolve = resolve;
      runJava({
        factory,
        jdk,
        args: toolArgs("java", ["PolyglotDriver"], JVM_OPTIONS),
        workspace: [...workspace],
        stdin: (inp) => { liveInput = inp; },
        stdout: (bytes) => {
          lineBuf += dec.decode(bytes, { stream: true });
          let nl;
          while ((nl = lineBuf.indexOf("\n")) !== -1) {
            const line = lineBuf.slice(0, nl).trim();
            lineBuf = lineBuf.slice(nl + 1);
            if (!line) continue;
            if (line.startsWith("READY ")) {
              jvmVersion = "OpenJDK " + line.slice(6).trim();
              if (readyResolve) { const fn = readyResolve; readyResolve = null; fn(jvmVersion); }
            } else if (line.startsWith("NEXT ")) {
              const [, bTag, bPay, aTag, aPay] = line.split(/\s+/);
              signalWorker(1, { bTag: Number(bTag), bPay, aTag: Number(aTag), aPay, version: jvmVersion });
            } else if (line.startsWith("DONE ")) {
              const [, fTag, fPay] = line.split(/\s+/);
              signalWorker(2, { fTag: Number(fTag), fPay, version: jvmVersion });
            } else if (line.startsWith("CALL_C ")) {
              const m = Number(line.slice(7).trim());
              signalWorker(4, { n: m, version: jvmVersion });
            } else if (line.startsWith("FIB_DONE ")) {
              const [, val, calls] = line.split(/\s+/);
              signalWorker(5, { value: Number(val), calls: Number(calls), version: jvmVersion });
            }
          }
        },
        stderr: (bytes) => { stderrBuf += dec.decode(bytes, { stream: true }); },
        options: {
          instantiateWasm(imports, done) {
            WebAssembly.instantiate(wasm, imports).then((inst) => done(inst, wasm));
            return {};
          },
        },
      })
        .then((res) => {
          liveInput = null;
          if (readyResolve) {
            const fn = readyResolve; readyResolve = null;
            reject(new Error(`OpenJDK exited early (${res.code}): ${stderrBuf}`));
          } else if (res.code !== 0) {
            signalWorker(3, { error: `OpenJDK exited (${res.code}): ${stderrBuf}` });
          }
        })
        .catch((err) => {
          liveInput = null;
          if (readyResolve) { const fn = readyResolve; readyResolve = null; reject(err); }
          else signalWorker(3, { error: String((err && err.message) || err) });
        });
    });
  }

  let port = null;
  self.onmessage = async (e) => {
    const msg = e.data;
    if (msg.type === "attach") {
      port = msg.port;
      sabCtrl = new Int32Array(msg.sab, 0, 4);
      sabBytes = new Uint8Array(msg.sab, 16);
      port.onmessage = (pe) => {
        const m = pe.data;
        if (!liveInput) { signalWorker(3, { error: "OpenJDK VM is not running" }); return; }
        if (m.type === "hop") liveInput.write(enc.encode(`HOP ${m.tag} ${m.pay}\n`));
        else if (m.type === "res") liveInput.write(enc.encode(`RES ${m.tag} ${m.pay}\n`));
        else if (m.type === "fib") liveInput.write(enc.encode(`FIB ${m.n}\n`));
        else if (m.type === "fib_res") liveInput.write(enc.encode(`FIB_RES ${m.value} ${m.calls}\n`));
      };
      self.postMessage({ type: "attached" });
      return;
    }

    if (msg.type === "prepare") {
      const emit = (m) => self.postMessage({ ...m, id: msg.id });
      try {
        const t0 = performance.now();
        await ensureJdk(emit);
        let compiled = false;
        const opts = Array.isArray(msg.javacopts) ? msg.javacopts : [];
        const extraEntries = normalizeExtraJava(msg.extraJavaFiles);
        const nextKey = makeCompileKey(msg.javaSource, msg.javaFibSource, msg.driverSource, opts, extraEntries);
        if (compiledKey !== nextKey || !liveInput) {
          if (compiledKey !== nextKey) {
            await compileJava(msg.javaSource, msg.javaFibSource, msg.driverSource, opts, extraEntries, emit);
            compiled = true;
          }
          await startPersistentJvm(emit);
        }
        emit({ type: "prepared", version: jvmVersion, buildMs: compiled ? Math.round(performance.now() - t0) : 0 });
      } catch (err) {
        emit({ type: "prepare_error", message: String((err && err.message) || err) });
      }
    }
  };
}
