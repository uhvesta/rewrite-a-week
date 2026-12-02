# Hermetic Toolchains

Every compiler, linker, SDK, and runtime comes from a pinned Bazel download in `MODULE.bazel` (following the architecture of [`uhvesta/atmosphere`](https://github.com/uhvesta/atmosphere)). On macOS, `--config=no_xcode` blocks `/Applications`, `/Library/Developer`, `/usr/bin/xcrun`, and `/usr/bin/xcode-select` in the sandbox to prove zero host toolchain leakage.

| # | Language | Bazel Module / Source | Version | Native Linker / Bridge | Browser WASM Target |
|---|----------|----------------------|---------|------------------------|---------------------|
| 1 | **C** | `rules_cc` + `@llvm` | LLVM (`0.8.18`) | `@llvm` clang + lld | `c_hop.wasm` (173 B) + live `c2wasm.wasm` |
| 2 | **C++** | `rules_cc` + `@llvm` | LLVM (`libc++`) | `@llvm` clang++ + lld | `cpp_hop.wasm` (172 B) |
| 3 | **Rust** | `rules_rust` + `//bazel/toolchains/rust` | `1.100.0` (ed. 2024) | `rust_static_library` via `@llvm` | `rust_hop.wasm` (550 B) |
| 4 | **Zig** | `rules_zig` + `//bazel/toolchains/zig` | `0.17.0` | `zig_static_library` via `@llvm` | `zig_hop.wasm` (191 B) |
| 5 | **Swift** | `rules_swift` + `//bazel/toolchains/swift` | `6.4.2` | `swift_library` (`@_cdecl`) via `@llvm` | `swift_hop.wasm` (223 B, Embedded Swift) |
| 6 | **Go** | `rules_go` (`go.mod`) | `1.27.1` | `go_binary(linkmode="c-shared", cgo=True)` | `go_hop.wasm` + live `compile.wasm` + `link.wasm` |
| 7 | **Python** | `rules_python` (`bootstrap_impl=script`) | `3.14.4` | Embedded `libpython3.14` + `ctypes` + GIL | Live CPython WASM (Pyodide) |
| 8 | **JavaScript** | `rules_nodejs` + `//bazel/toolchains/js` | Node `24.11.1` | Native N-API addon (`node_api.h`) | Native Browser JS Web Worker |
| 9 | **Java** | `rules_java` (`remotejdk_21`) | OpenJDK `21` | Embedded `libjvm` + JNI `RegisterNatives` | `PolyglotHopWasm.class` on `minijvm.wasm` |

## Cross-Compilation & Isolation

- **macOS (`--config=no_xcode`)**: Blocks Xcode, CLT, and `xcrun`. `rules_python` uses `bootstrap_impl=script` so `py_binary` never touches Apple's `/usr/bin/python3` shim. `rules_rust` includes `rules_rust_libtool_ar.patch` so `cc-rs` uses `@llvm`'s archiver. `rules_swift` includes `rules_swift_no_xcrun.patch` so the Swift worker never calls `xcrun`.
- **Linux (`--config=linux`)**: Targets static musl (`//bazel/platforms:linux_host`) with `@llvm`'s musl sysroot and Swift's open-source Static Linux SDK.
- **WebAssembly (`--config=wasm32`)**: Targets `//bazel/platforms:wasm32` (`@platforms//cpu:wasm32`, `@platforms//os:none`) for Rust, Zig, C, C++, and Embedded Swift.
