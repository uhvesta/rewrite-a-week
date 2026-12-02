extern "env" fn wasm_enter(lang_id: i32, before: i64, after: i64) void;
extern "env" fn wasm_next(value: i64) i64;
extern "env" fn wasm_exit(lang_id: i32, final_val: i64) void;

export fn zig_hop(x: i64) i64 {
    const after = x +% 7;
    wasm_enter(3, x, after);
    const result = wasm_next(after);
    wasm_exit(3, result);
    return result;
}
