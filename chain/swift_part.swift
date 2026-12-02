import PolyglotAbi

// Idiomatic Swift algebraic data type (enum with associated values).
enum PolyglotValue {
    case int(Int64)
    case pair(Int32, Int32)
    case ratio(Int32, Int32)

    init(abi: PolyglotVal) {
        switch abi.tag {
        case 1:
            self = .pair(abi.payload.pair.a, abi.payload.pair.b)
        case 2:
            self = .ratio(abi.payload.ratio.num, abi.payload.ratio.den)
        default:
            self = .int(abi.payload.int_val)
        }
    }

    func toAbi() -> PolyglotVal {
        var out = PolyglotVal()
        switch self {
        case .int(let v):
            out.tag = 0
            out.payload.int_val = v
        case .pair(let a, let b):
            out.tag = 1
            out.payload.pair = PolyglotPair(a: a, b: b)
        case .ratio(let n, let d):
            out.tag = 2
            out.payload.ratio = PolyglotRatio(num: n, den: d)
        }
        return out
    }

    var description: String {
        switch self {
        case .int(let v): return "Int(\(v))"
        case .pair(let a, let b): return "Pair(\(a),\(b))"
        case .ratio(let n, let d): return "Ratio(\(n)/\(d))"
        }
    }
}

@_cdecl("swift_hop")
public func swiftHop(_ ctx: UnsafeMutablePointer<PolyglotCtx>) -> Int32 {
    let before = PolyglotValue(abi: ctx.pointee.val)
    let after: PolyglotValue
    switch before {
    case .int(let v):
        after = .int(v &* 2 &+ 5)
    case .pair(let a, let b):
        after = .int(Int64(a) &* 2 &+ Int64(b) &+ 5)
    case .ratio(let n, let d):
        after = .ratio(n &* 2 &+ 5, d &+ 1)
    }
    ctx.pointee.val = after.toAbi()

    let depth = ctx.pointee.depth
    let step = ctx.pointee.step
    "[depth=\(depth) step=\(step)] ENTER Swift (enum): \(before.description) -> \(after.description)"
        .withCString { polyglot_trace_append(ctx, $0) }

    let rc = polyglot_next(ctx)
    if rc != 0 {
        return rc
    }

    let finalVal = PolyglotValue(abi: ctx.pointee.val)
    "[depth=\(depth) step=\(step)] EXIT  Swift (enum): \(finalVal.description)"
        .withCString { polyglot_trace_append(ctx, $0) }
    return 0
}
