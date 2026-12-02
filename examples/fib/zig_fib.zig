pub const FibResult = extern struct {
    value: i32,
    calls: i32,
};

const FibNode = union(enum) {
    base: i32,
    sum: struct { a: FibResult, b: FibResult },
};

extern fn swift_fib(n: i32) callconv(.c) FibResult;
extern fn fib_trace_enter(lang_id: i32, n: i32) callconv(.c) void;
extern fn fib_trace_exit(lang_id: i32, n: i32, value: i32) callconv(.c) void;

// 5. Zig -> directly calls Swift (swift_fib)
export fn zig_fib(n: i32) callconv(.c) FibResult {
    fib_trace_enter(4, n);
    const node: FibNode = if (n <= 1)
        .{ .base = n }
    else
        .{ .sum = .{ .a = swift_fib(n - 1), .b = swift_fib(n - 2) } };

    const res: FibResult = switch (node) {
        .base => |v| .{ .value = v, .calls = 1 },
        .sum => |s| .{ .value = s.a.value + s.b.value, .calls = s.a.calls + s.b.calls + 1 },
    };
    fib_trace_exit(4, n, res.value);
    return res;
}
