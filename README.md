# rewrite-a-week (`polyglot-chain`)

A hermetic Bazel monorepo (in the style of [`uhvesta/atmosphere`](https://github.com/uhvesta/atmosphere)) with pinned, zero-host toolchains for **9 programming languages**, all wired into a single universal in-process FFI call stack passing an **algebraic tagged union (`Int | Pair | Ratio`)** in each language's idiomatic representation — plus an in-browser WebAssembly playground (in the style of [`uhvesta/go-borrow`](https://github.com/uhvesta/go-borrow)) using **100% real WASM toolchains** on GitHub Pages.

- **Live Playground:** https://uhvesta.github.io/rewrite-a-week/playground/

## 9 Hermetic Toolchains & Idiomatic Tagged Unions

| # | Language | Bazel Toolchain | Idiomatic ADT | Browser WASM Toolchain |
|---|----------|----------------|---------------|------------------------|
| 1 | **C** | `@llvm` (`clang`, `lld`) | C11 tagged union | `@llvm` WASM + live **LLVM 22 `clang` + `wasm-ld`** |
| 2 | **C++** | `@llvm` (`clang++`, `libc++`) | `std::variant` + `std::visit` | `@llvm` WASM + live **LLVM 22 `clang++` + `wasm-ld`** |
| 3 | **Rust** | `rules_rust` (`1.100.0`) | `#[repr(C, u32)] enum` | `rust_hop.wasm` |
| 4 | **Zig** | `rules_zig` (`0.17.0`) | `union(enum)` + `switch` | `zig_hop.wasm` |
| 5 | **Swift** | `rules_swift` + `swift.org` (`6.4.2`) | `enum` w/ associated values | `swift_hop.wasm` (Embedded Swift) |
| 6 | **Go** | `rules_go` (`1.27.1`) | Sealed interface + type `switch` | `go_hop.wasm` + live **Go 1.27 `cmd/compile` + `cmd/link`** |
| 7 | **Python** | `rules_python` (`3.14.4`) | `@dataclass` + `match` | Live **CPython WASM (Pyodide)** |
| 8 | **JavaScript** | `rules_nodejs` (Node `24.11.1`) | Discriminated union | Native Browser JS Worker |
| 9 | **Java** | `rules_java` (OpenJDK `21`) | `sealed interface` + `record`s | Live **OpenJDK 27 `javac` + HotSpot Zero VM (`browser-jvm`)** |

## Run Locally

```bash
# Run all tests (9 toolchain smoke tests + 9/18/27-hop & 81-pair tagged-union FFI tests + WASM tests):
bazel test --config=no_xcode //...

# Run a custom 9-language tagged-union FFI chain:
bazel run --config=no_xcode //chain:polyglot_chain -- \
  --chain=javascript,cpp,rust,zig,swift,go,c,python,java --value=1 --verify

# Build browser playground WebAssembly assets:
./scripts/build-playground.sh
```
