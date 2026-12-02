# polyglot-chain

A hermetic Bazel monorepo (in the style of [`uhvesta/atmosphere`](https://github.com/uhvesta/atmosphere)) with pinned, zero-host toolchains for **9 programming languages**, all wired into a single universal in-process FFI call stack — plus an in-browser WebAssembly playground (in the style of [`uhvesta/go-borrow`](https://github.com/uhvesta/go-borrow)) ready for GitHub Pages.

## 9 Hermetic Toolchains

| # | Language | Toolchain | Version |
|---|----------|-----------|---------|
| 1 | **C** | `rules_cc` + hermetic `@llvm` (`clang`, `lld`) | LLVM `0.8.18` |
| 2 | **C++** | `rules_cc` + hermetic `@llvm` (`clang++`, `libc++`) | LLVM `0.8.18` |
| 3 | **Rust** | `rules_rust` + `//bazel/toolchains/rust` | `1.100.0` (ed. 2024) |
| 4 | **Zig** | `rules_zig` + `//bazel/toolchains/zig` | `0.17.0` |
| 5 | **Swift** | `rules_swift` + `//bazel/toolchains/swift` | `6.4.2` |
| 6 | **Go** | `rules_go` (cgo via `@llvm`) | `1.27.1` |
| 7 | **Python** | `rules_python` (`bootstrap_impl=script`) | `3.14.4` |
| 8 | **JavaScript** | `rules_nodejs` + `//bazel/toolchains/js` | Node `24.11.1` |
| 9 | **Java** | `rules_java` (`remotejdk_21`) | OpenJDK `21` |

On macOS, `--config=no_xcode` blocks `/Applications`, `/Library/Developer`, `/usr/bin/xcrun`, and `/usr/bin/xcode-select` inside the Bazel sandbox.

## All 9 Languages on One Unbroken Call Stack

Every language implements the same C ABI (`chain/polyglot_abi.h`), so **all 81 directed FFI pairs (9×9)** work in one process and one thread stack — including 9-hop, 18-hop, and 27-hop multi-cycle chains:

```bash
# Run all tests (9 toolchain smoke tests + 9/18/27-hop & 81-pair FFI tests + WASM tests):
bazel test --config=no_xcode //...

# Run any custom chain of all 9 languages:
bazel run --config=no_xcode //chain:polyglot_chain -- \
  --chain=javascript,cpp,rust,zig,swift,go,c,python,java --value=1 --verify
```

Sample output (`9` simultaneous stack frames, unwinding cleanly in reverse):

```text
=== Polyglot FFI Chain (9 hops, peak stack depth=9) ===
Chain: javascript -> cpp -> rust -> zig -> swift -> go -> c -> python -> java
Value: 1 -> 1923 (expected 1923)
[depth=1 step=0] ENTER JavaScript (Node v24.11.1 N-API): 1 -> 24 (x+23)
[depth=2 step=1] ENTER C++ (LLVM libc++): 24 -> 34 (x+10)
[depth=3 step=2] ENTER Rust (rustc 1.100): 34 -> 100 (x*3-2)
[depth=4 step=3] ENTER Zig (zig 0.17): 100 -> 107 (x+7)
[depth=5 step=4] ENTER Swift (swift 6.4): 107 -> 219 (x*2+5)
[depth=6 step=5] ENTER Go (go1.27.1 cgo): 219 -> 232 (x+13)
[depth=7 step=6] ENTER C (LLVM clang): 232 -> 465 (x*2+1)
[depth=8 step=7] ENTER Python (CPython 3.14.4 ctypes): 465 -> 947 (x*2+17)
[depth=9 step=8] ENTER Java (OpenJDK 21 JNI): 947 -> 1923 (x*2+29)
[depth=9 step=8] EXIT  Java (OpenJDK 21 JNI): value=1923
...
[depth=1 step=0] EXIT  JavaScript (Node v24.11.1 N-API): value=1923
```

## Browser WebAssembly Playground (GitHub Pages)

The playground (`docs/playground/`) runs all 9 languages directly in the browser via WebAssembly — zero server required:

- **C, C++, Rust, Zig, Swift**: Real `.wasm` binaries compiled hermetically by Bazel (`@llvm`, `@rules_rust`, `@rules_zig`, and Embedded Swift 6.4.2).
- **Java**: Real OpenJDK 21 `javac`-compiled `PolyglotHopWasm.class` bytecode interpreted by `minijvm.wasm`.
- **Go**: Prebuilt `go_hop.wasm` plus the full Go 1.27 `cmd/compile.wasm` + `cmd/link.wasm` + stdlib (`gopkg.bin.gz`) for live in-browser Go compilation.
- **C (live edit)**: `c2wasm.wasm` compiles edited C functions directly to WebAssembly 1.0 binary opcodes in the browser.
- **Python**: Real CPython compiled to WebAssembly via Pyodide.
- **JavaScript**: Native browser JS execution inside the Web Worker.

Build the playground assets and preview locally:

```bash
./scripts/build-playground.sh
pip install -r docs/requirements.txt
mkdocs serve
```

`.github/workflows/docs.yml` automatically builds all WASM assets with Bazel, builds the MkDocs Material site, and deploys to GitHub Pages on pushes to `main`.
