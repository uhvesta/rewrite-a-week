const Pair = struct { a: i32, b: i32 };
const Ratio = struct { num: i32, den: i32 };

// Native Zig tagged union!
const PolyglotVal = union(enum) {
    int: i64,
    pair: Pair,
    ratio: Ratio,

    fn decode(tag: i32, pay: i64) PolyglotVal {
        const u: u64 = @bitCast(pay);
        const hi: i32 = @bitCast(@as(u32, @truncate(u >> 32)));
        const lo: i32 = @bitCast(@as(u32, @truncate(u)));
        return switch (tag) {
            1 => .{ .pair = .{ .a = hi, .b = lo } },
            2 => .{ .ratio = .{ .num = hi, .den = lo } },
            else => .{ .int = pay },
        };
    }

    fn encode(self: PolyglotVal) struct { tag: i32, pay: i64 } {
        return switch (self) {
            .int => |v| .{ .tag = 0, .pay = v },
            .pair => |p| .{
                .tag = 1,
                .pay = @bitCast((@as(u64, @as(u32, @bitCast(p.a))) << 32) | @as(u64, @as(u32, @bitCast(p.b)))),
            },
            .ratio => |r| .{
                .tag = 2,
                .pay = @bitCast((@as(u64, @as(u32, @bitCast(r.num))) << 32) | @as(u64, @as(u32, @bitCast(r.den)))),
            },
        };
    }
};

extern "env" fn wasm_enter(lang_id: i32, b_tag: i32, b_pay: i64, a_tag: i32, a_pay: i64) void;
extern "env" fn wasm_next(tag: i32, pay: i64) i64;
extern "env" fn wasm_res_tag() i32;
extern "env" fn wasm_set_ret_tag(tag: i32) void;
extern "env" fn wasm_exit(lang_id: i32, f_tag: i32, f_pay: i64) void;

export fn zig_hop(tag: i32, pay: i64) i64 {
    const before = PolyglotVal.decode(tag, pay);
    const after: PolyglotVal = switch (before) {
        .int => |v| .{ .pair = .{ .a = @truncate(v +% 7), .b = 7 } },
        .pair => |p| .{ .pair = .{ .a = p.a +% 7, .b = p.b *% 2 } },
        .ratio => |r| .{ .pair = .{ .a = r.num +% 7, .b = r.den } },
    };
    const enc = after.encode();
    wasm_enter(3, tag, pay, enc.tag, enc.pay);
    const r_pay = wasm_next(enc.tag, enc.pay);
    const r_tag = wasm_res_tag();
    wasm_exit(3, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
