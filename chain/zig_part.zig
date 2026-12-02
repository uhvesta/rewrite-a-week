const std = @import("std");

pub const Pair = extern struct { a: i32, b: i32 };
pub const Ratio = extern struct { num: i32, den: i32 };

// Idiomatic Zig tagged union!
pub const PolyglotUnion = union(enum(u32)) {
    int: i64,
    pair: Pair,
    ratio: Ratio,
};

pub const AbiPayload = extern union {
    int_val: i64,
    pair: Pair,
    ratio: Ratio,
};

pub const AbiVal = extern struct {
    tag: u32,
    _pad: u32 = 0,
    payload: AbiPayload,

    pub fn toUnion(self: AbiVal) PolyglotUnion {
        return switch (self.tag) {
            1 => .{ .pair = self.payload.pair },
            2 => .{ .ratio = self.payload.ratio },
            else => .{ .int = self.payload.int_val },
        };
    }

    pub fn fromUnion(u: PolyglotUnion) AbiVal {
        return switch (u) {
            .int => |v| .{ .tag = 0, .payload = .{ .int_val = v } },
            .pair => |p| .{ .tag = 1, .payload = .{ .pair = p } },
            .ratio => |r| .{ .tag = 2, .payload = .{ .ratio = r } },
        };
    }
};

pub const PolyglotCtx = extern struct {
    chain: [*]const i32,
    chain_len: i32,
    step: i32,
    depth: i32,
    max_depth: i32,
    val: AbiVal,
    trace: [*]u8,
    trace_len: i32,
    trace_cap: i32,
    @"error": [512]u8,
};

// Note: `extern fn` (NOT `extern "C"`) avoids telling Zig to link a shared lib named `libC`.
extern fn polyglot_next(ctx: *PolyglotCtx) callconv(.c) i32;
extern fn polyglot_trace_append(ctx: *PolyglotCtx, line: [*:0]const u8) callconv(.c) void;

fn fmtVal(buf: []u8, u: PolyglotUnion) []const u8 {
    return switch (u) {
        .int => |v| std.fmt.bufPrint(buf, "Int({d})", .{v}) catch "Int(?)",
        .pair => |p| std.fmt.bufPrint(buf, "Pair({d},{d})", .{ p.a, p.b }) catch "Pair(?)",
        .ratio => |r| std.fmt.bufPrint(buf, "Ratio({d}/{d})", .{ r.num, r.den }) catch "Ratio(?)",
    };
}

export fn zig_hop(ctx: *PolyglotCtx) callconv(.c) i32 {
    const before = ctx.val.toUnion();
    const after: PolyglotUnion = switch (before) {
        .int => |v| .{ .pair = .{ .a = @truncate(v +% 7), .b = 7 } },
        .pair => |p| .{ .pair = .{ .a = p.a +% 7, .b = p.b *% 2 } },
        .ratio => |r| .{ .pair = .{ .a = r.num +% 7, .b = r.den } },
    };
    ctx.val = AbiVal.fromUnion(after);

    var bbuf: [48]u8 = undefined;
    var abuf: [48]u8 = undefined;
    var line: [256]u8 = undefined;
    if (std.fmt.bufPrint(
        line[0 .. line.len - 1],
        "[depth={d} step={d}] ENTER Zig (union(enum)): {s} -> {s}",
        .{ ctx.depth, ctx.step, fmtVal(&bbuf, before), fmtVal(&abuf, after) },
    )) |msg| {
        line[msg.len] = 0;
        polyglot_trace_append(ctx, line[0..msg.len :0].ptr);
    } else |_| {}

    const rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    const final_u = ctx.val.toUnion();
    if (std.fmt.bufPrint(
        line[0 .. line.len - 1],
        "[depth={d} step={d}] EXIT  Zig (union(enum)): {s}",
        .{ ctx.depth, ctx.step, fmtVal(&abuf, final_u) },
    )) |msg| {
        line[msg.len] = 0;
        polyglot_trace_append(ctx, line[0..msg.len :0].ptr);
    } else |_| {}

    return 0;
}
