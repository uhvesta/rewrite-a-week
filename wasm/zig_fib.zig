const FibResult = struct {
    value: i32,
    calls: i32,
};

const FibNode = union(enum) {
    base: i32,
    sum: struct { a: FibResult, b: FibResult },
};

inline fn pack(r: FibResult) u64 {
    const c: u64 = @as(u32, @bitCast(r.calls));
    const v: u64 = @as(u32, @bitCast(r.value));
    return (c << 32) | v;
}

inline fn unpack(bits: u64) FibResult {
    return .{
        .value = @bitCast(@as(u32, @truncate(bits))),
        .calls = @bitCast(@as(u32, @truncate(bits >> 32))),
    };
}

extern "env" fn swift_fib(n: i32) callconv(.c) u64;
extern "env" fn fib_enter(lang_id: i32, n: i32) callconv(.c) void;
extern "env" fn fib_exit(lang_id: i32, n: i32, value: i32) callconv(.c) void;

export fn zig_fib(n: i32) callconv(.c) u64 {
    fib_enter(4, n);
    const node: FibNode = if (n <= 1)
        .{ .base = n }
    else
        .{ .sum = .{ .a = unpack(swift_fib(n - 1)), .b = unpack(swift_fib(n - 2)) } };

    const res: FibResult = switch (node) {
        .base => |v| .{ .value = v, .calls = 1 },
        .sum => |s| .{ .value = s.a.value + s.b.value, .calls = s.a.calls + s.b.calls + 1 },
    };
    fib_exit(4, n, res.value);
    return pack(res);
}
