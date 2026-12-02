const std = @import("std");

pub const PolyglotCtx = extern struct {
    chain: [*]const i32,
    chain_len: i32,
    step: i32,
    depth: i32,
    max_depth: i32,
    value: i64,
    trace: [*]u8,
    trace_len: i32,
    trace_cap: i32,
    @"error": [512]u8,
};

extern "C" fn polyglot_next(ctx: *PolyglotCtx) i32;
extern "C" fn polyglot_trace_append(ctx: *PolyglotCtx, line: [*:0]const u8) void;

export fn zig_hop(ctx: *PolyglotCtx) callconv(.c) i32 {
    const before = ctx.value;
    ctx.value = before +% 7;

    var buf: [256]u8 = undefined;
    if (std.fmt.bufPrint(
        buf[0 .. buf.len - 1],
        "[depth={d} step={d}] ENTER Zig (zig 0.17): {d} -> {d} (x+7)",
        .{ ctx.depth, ctx.step, before, ctx.value },
    )) |msg| {
        buf[msg.len] = 0;
        polyglot_trace_append(ctx, buf[0..msg.len :0].ptr);
    } else |_| {}

    const rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    if (std.fmt.bufPrint(
        buf[0 .. buf.len - 1],
        "[depth={d} step={d}] EXIT  Zig (zig 0.17): value={d}",
        .{ ctx.depth, ctx.step, ctx.value },
    )) |msg| {
        buf[msg.len] = 0;
        polyglot_trace_append(ctx, buf[0..msg.len :0].ptr);
    } else |_| {}

    return 0;
}
