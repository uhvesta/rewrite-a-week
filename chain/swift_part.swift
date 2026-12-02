import PolyglotAbi

@_cdecl("swift_hop")
public func swiftHop(_ ctx: UnsafeMutablePointer<PolyglotCtx>) -> Int32 {
    let before = ctx.pointee.value
    let after = before &* 2 &+ 5
    ctx.pointee.value = after
    let depth = ctx.pointee.depth
    let step = ctx.pointee.step

    let enterMsg = "[depth=\(depth) step=\(step)] ENTER Swift (swift 6.4): \(before) -> \(after) (x*2+5)"
    enterMsg.withCString { cstr in
        polyglot_trace_append(ctx, cstr)
    }

    let rc = polyglot_next(ctx)
    if rc != 0 {
        return rc
    }

    let exitMsg = "[depth=\(depth) step=\(step)] EXIT  Swift (swift 6.4): value=\(ctx.pointee.value)"
    exitMsg.withCString { cstr in
        polyglot_trace_append(ctx, cstr)
    }
    return 0
}
