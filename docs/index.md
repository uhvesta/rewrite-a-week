# polyglot-chain

Nine **100% hermetic Bazel toolchains** (zero Xcode, zero host compilers, zero host runtimes) wired into a single universal FFI call stack where **all 9 languages call each other in any order** — both natively in one OS process and live in WebAssembly in your browser.

[Open Full-Screen Remote IDE](https://uhvesta.github.io/rewrite-a-week/ide/){ .md-button .md-button--primary }
[Open Inline Playground](playground.md){ .md-button }

## The 9 Languages on One Call Stack

```text
JavaScript (Node v24 N-API)
  └─▶ C++ (LLVM libc++)
        └─▶ Rust (rustc 1.100)
              └─▶ Zig (zig 0.17)
                    └─▶ Swift (swift 6.4 @_cdecl)
                          └─▶ Go (go 1.27 c-shared + cgo)
                                └─▶ C (LLVM clang)
                                      └─▶ Python (CPython 3.14 + ctypes)
                                            └─▶ Java (OpenJDK 21 HotSpot JNI)
                                                  └─▶ ...and back into any language!
```

Because every language exports and invokes the same C ABI (`chain/polyglot_abi.h`), **all 81 directed pairs (9×9)** work in-process — including **9-hop**, **18-hop**, and **27-hop** multi-cycle chains where all 9 runtimes remain live on the same thread stack simultaneously.

## Quickstart

```bash
# Verify all 9 hermetic toolchains without Xcode or host compilers (macOS):
bazel test --config=no_xcode //...

# Run a custom chain across all 9 languages:
bazel run --config=no_xcode //chain:polyglot_chain -- \
  --chain=javascript,cpp,rust,zig,swift,go,c,python,java --value=1 --verify

# Build all browser playground WebAssembly assets:
./scripts/build-playground.sh
```
