// Compiled directly by hermetic swiftc 6.4.2 (-target wasm32-unknown-none-wasm
// -enable-experimental-feature Embedded -parse-stdlib) and linked by @llvm wasm-ld.

@_extern(wasm, module: "env", name: "wasm_enter")
func wasm_enter(_ langId: Builtin.Int32, _ before: Builtin.Int64, _ after: Builtin.Int64)

@_extern(wasm, module: "env", name: "wasm_next")
func wasm_next(_ value: Builtin.Int64) -> Builtin.Int64

@_extern(wasm, module: "env", name: "wasm_exit")
func wasm_exit(_ langId: Builtin.Int32, _ finalVal: Builtin.Int64)

@_expose(wasm, "swift_hop")
public func swiftHop(_ x: Builtin.Int64) -> Builtin.Int64 {
    let one64 = Builtin.zext_Int1_Int64(Builtin.cmp_eq_Int64(x, x))
    let two64 = Builtin.add_Int64(one64, one64)
    let four64 = Builtin.add_Int64(two64, two64)
    let five64 = Builtin.add_Int64(four64, one64)
    let langSwift = Builtin.trunc_Int64_Int32(four64) // LANG_SWIFT = 4

    let after = Builtin.add_Int64(Builtin.mul_Int64(x, two64), five64)
    wasm_enter(langSwift, x, after)
    let result = wasm_next(after)
    wasm_exit(langSwift, result)
    return result
}
