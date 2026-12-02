// Embedded Swift 6.4.2 compiled to wasm32 (-parse-stdlib -module-name Swift).
public struct Bool {
    var _value: Builtin.Int1
    public func _getBuiltinLogicValue() -> Builtin.Int1 { return _value }
}

@_extern(wasm, module: "env", name: "go_fib")
func go_fib(_ n: Builtin.Int32) -> Builtin.Int64

@_extern(wasm, module: "env", name: "fib_enter")
func fib_enter(_ langId: Builtin.Int32, _ n: Builtin.Int32)

@_extern(wasm, module: "env", name: "fib_exit")
func fib_exit(_ langId: Builtin.Int32, _ n: Builtin.Int32, _ value: Builtin.Int32)

@_expose(wasm, "swift_fib")
public func swiftFib(_ n: Builtin.Int32) -> Builtin.Int64 {
    let one64 = Builtin.zext_Int1_Int64(Builtin.cmp_eq_Int32(n, n))
    let one32 = Builtin.trunc_Int64_Int32(one64)
    let two32 = Builtin.add_Int32(one32, one32)
    let five32 = Builtin.add_Int32(Builtin.add_Int32(two32, two32), one32)
    let two64 = Builtin.add_Int64(one64, one64)
    let four64 = Builtin.add_Int64(two64, two64)
    let eight64 = Builtin.add_Int64(four64, four64)
    let sixteen64 = Builtin.add_Int64(eight64, eight64)
    let shift32 = Builtin.add_Int64(sixteen64, sixteen64)

    fib_enter(five32, n)
    if Bool(_value: Builtin.cmp_sle_Int32(n, one32)) {
        fib_exit(five32, n, n)
        return Builtin.or_Int64(
            Builtin.shl_Int64(one64, shift32),
            Builtin.zext_Int32_Int64(n)
        )
    }

    let aBits = go_fib(Builtin.sub_Int32(n, one32))
    let bBits = go_fib(Builtin.sub_Int32(n, two32))

    let aVal = Builtin.trunc_Int64_Int32(aBits)
    let aCalls = Builtin.trunc_Int64_Int32(Builtin.lshr_Int64(aBits, shift32))
    let bVal = Builtin.trunc_Int64_Int32(bBits)
    let bCalls = Builtin.trunc_Int64_Int32(Builtin.lshr_Int64(bBits, shift32))

    let val = Builtin.add_Int32(aVal, bVal)
    let calls = Builtin.add_Int32(Builtin.add_Int32(aCalls, bCalls), one32)

    fib_exit(five32, n, val)
    return Builtin.or_Int64(
        Builtin.shl_Int64(Builtin.zext_Int32_Int64(calls), shift32),
        Builtin.zext_Int32_Int64(val)
    )
}
