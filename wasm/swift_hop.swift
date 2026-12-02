// Embedded Swift 6.4.2 tagged union compiled directly to wasm32 by hermetic swiftc.
// Uses pure Builtin bit-selects so it compiles with -parse-stdlib (zero stdlib dependency).

@_extern(wasm, module: "env", name: "wasm_enter")
func wasm_enter(_ langId: Builtin.Int32, _ bTag: Builtin.Int32, _ bPay: Builtin.Int64, _ aTag: Builtin.Int32, _ aPay: Builtin.Int64)

@_extern(wasm, module: "env", name: "wasm_next")
func wasm_next(_ tag: Builtin.Int32, _ pay: Builtin.Int64) -> Builtin.Int64

@_extern(wasm, module: "env", name: "wasm_res_tag")
func wasm_res_tag() -> Builtin.Int32

@_extern(wasm, module: "env", name: "wasm_set_ret_tag")
func wasm_set_ret_tag(_ tag: Builtin.Int32)

@_extern(wasm, module: "env", name: "wasm_exit")
func wasm_exit(_ langId: Builtin.Int32, _ fTag: Builtin.Int32, _ fPay: Builtin.Int64)

func sel64(_ cond: Builtin.Int1, _ t: Builtin.Int64, _ f: Builtin.Int64) -> Builtin.Int64 {
    let m = Builtin.sext_Int1_Int64(cond)
    let negOne = Builtin.sext_Int1_Int64(Builtin.cmp_eq_Int64(t, t))
    let inv = Builtin.xor_Int64(m, negOne)
    return Builtin.or_Int64(Builtin.and_Int64(t, m), Builtin.and_Int64(f, inv))
}

func sel32(_ cond: Builtin.Int1, _ t: Builtin.Int32, _ f: Builtin.Int32) -> Builtin.Int32 {
    let m = Builtin.sext_Int1_Int32(cond)
    let negOne = Builtin.sext_Int1_Int32(Builtin.cmp_eq_Int32(t, t))
    let inv = Builtin.xor_Int32(m, negOne)
    return Builtin.or_Int32(Builtin.and_Int32(t, m), Builtin.and_Int32(f, inv))
}

@_expose(wasm, "swift_hop")
public func swiftHop(_ tag: Builtin.Int32, _ pay: Builtin.Int64) -> Builtin.Int64 {
    let one64 = Builtin.zext_Int1_Int64(Builtin.cmp_eq_Int64(pay, pay))
    let zero32 = Builtin.sub_Int32(tag, tag)
    let one32 = Builtin.trunc_Int64_Int32(one64)
    let two32 = Builtin.add_Int32(one32, one32)
    let four32 = Builtin.add_Int32(two32, two32)
    let five32 = Builtin.add_Int32(four32, one32)
    let two64 = Builtin.add_Int64(one64, one64)
    let four64 = Builtin.add_Int64(two64, two64)
    let five64 = Builtin.add_Int64(four64, one64)
    let eight64 = Builtin.add_Int64(four64, four64)
    let sixteen64 = Builtin.add_Int64(eight64, eight64)
    let shift32 = Builtin.add_Int64(sixteen64, sixteen64)

    let hi = Builtin.trunc_Int64_Int32(Builtin.lshr_Int64(pay, shift32))
    let lo = Builtin.trunc_Int64_Int32(pay)
    let hi64 = Builtin.sext_Int32_Int64(hi)
    let lo64 = Builtin.sext_Int32_Int64(lo)

    // Case .int(v) -> .int(v * 2 + 5)
    let intPay = Builtin.add_Int64(Builtin.mul_Int64(pay, two64), five64)

    // Case .pair(a, b) -> .int(a * 2 + b + 5)
    let pairPay = Builtin.add_Int64(Builtin.add_Int64(Builtin.mul_Int64(hi64, two64), lo64), five64)

    // Case .ratio(n, d) -> .ratio(n * 2 + 5, d + 1)
    let nn = Builtin.add_Int32(Builtin.mul_Int32(hi, two32), five32)
    let dd = Builtin.add_Int32(lo, one32)
    let ratioPay = Builtin.or_Int64(
        Builtin.shl_Int64(Builtin.zext_Int32_Int64(nn), shift32),
        Builtin.zext_Int32_Int64(dd)
    )

    let isPair = Builtin.cmp_eq_Int32(tag, one32)
    let isRatio = Builtin.cmp_eq_Int32(tag, two32)

    let aTag = sel32(isRatio, two32, zero32)
    let aPay = sel64(isRatio, ratioPay, sel64(isPair, pairPay, intPay))

    wasm_enter(four32, tag, pay, aTag, aPay)
    let rPay = wasm_next(aTag, aPay)
    let rTag = wasm_res_tag()
    wasm_exit(four32, rTag, rPay)
    wasm_set_ret_tag(rTag)
    return rPay
}
