# Hermetic Toolchains

Every compiler, linker, SDK, and runtime comes from a pinned Bazel download in `MODULE.bazel` (following [`uhvesta/atmosphere`](https://github.com/uhvesta/atmosphere)). On macOS, `--config=no_xcode` blocks `/Applications`, `/Library/Developer`, `/usr/bin/xcrun`, and `/usr/bin/xcode-select` inside the sandbox.

| # | Language | Bazel Module / Source | Version | Native ADT Form | Browser WASM Toolchain |
|---|----------|----------------------|---------|-----------------|------------------------|
| 1 | **C** | `rules_cc` + `@llvm` | LLVM `0.8.18` | C11 tagged union | `@llvm` `c_hop.wasm` + live **LLVM 22 `clang` + `wasm-ld`** |
| 2 | **C++** | `rules_cc` + `@llvm` | LLVM (`libc++`) | `std::variant` + `std::visit` | `@llvm` `cpp_hop.wasm` + live **LLVM 22 `clang++` + `wasm-ld`** |
| 3 | **Rust** | `rules_rust` + `//bazel/toolchains/rust` | `1.100.0` (ed. 2024) | `#[repr(C, u32)] enum` | `rust_hop.wasm` (`wasm32-unknown-unknown`) |
| 4 | **Zig** | `rules_zig` + `//bazel/toolchains/zig` | `0.17.0` | `union(enum)` + `switch` | `zig_hop.wasm` (`wasm32-freestanding`) |
| 5 | **Swift** | `rules_swift` + `//bazel/toolchains/swift` | `6.4.2` | `enum` w/ associated values | `swift_hop.wasm` (Embedded Swift 6.4.2) |
| 6 | **Go** | `rules_go` (`go.mod`) | `1.27.1` | Sealed interface + type `switch` | `go_hop.wasm` + live **Go 1.27 `cmd/compile` + `cmd/link`** |
| 7 | **Python** | `rules_python` (`bootstrap_impl=script`) | `3.14.4` | `@dataclass` + `match` | Live **CPython WASM (Pyodide)** |
| 8 | **JavaScript** | `rules_nodejs` + `//bazel/toolchains/js` | Node `24.11.1` | Discriminated union | Native Browser JS Web Worker |
| 9 | **Java** | `rules_java` (`remotejdk_21`) | OpenJDK `21` / `27` | `sealed interface` + `record`s | Live **OpenJDK 27 `javac` + HotSpot Zero VM (`browser-jvm`)** |
