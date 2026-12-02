#include <stdint.h>

__attribute__((import_module("env"), import_name("wasm_enter")))
extern void wasm_enter(int32_t lang_id, int64_t before, int64_t after);

__attribute__((import_module("env"), import_name("wasm_next")))
extern int64_t wasm_next(int64_t value);

__attribute__((import_module("env"), import_name("wasm_exit")))
extern void wasm_exit(int32_t lang_id, int64_t final_val);

__attribute__((export_name("c_hop")))
int64_t c_hop(int64_t x) {
    int64_t after = x * 2 + 1;
    wasm_enter(0, x, after);
    int64_t result = wasm_next(after);
    wasm_exit(0, result);
    return result;
}
