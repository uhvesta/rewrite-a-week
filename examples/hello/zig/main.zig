const std = @import("std");
const builtin = @import("builtin");

pub fn main() void {
    std.debug.print("hello from Zig on {s} {s}\n", .{ @tagName(builtin.os.tag), @tagName(builtin.cpu.arch) });
}
