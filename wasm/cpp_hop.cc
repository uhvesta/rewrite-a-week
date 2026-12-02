#include <stdint.h>

extern "C" {
__attribute__((import_module("env"), import_name("wasm_enter")))
void wasm_enter(int32_t lang_id, int64_t before, int64_t after);

__attribute__((import_module("env"), import_name("wasm_next")))
int64_t wasm_next(int64_t value);

__attribute__((import_module("env"), import_name("wasm_exit")))
void wasm_exit(int32_t lang_id, int64_t final_val);
}

namespace polyglot {

template <int64_t Delta>
struct Adder {
    constexpr int64_t operator()(int64_t v) const noexcept { return v + Delta; }
};

}  // namespace polyglot

extern "C" __attribute__((export_name("cpp_hop")))
int64_t cpp_hop(int64_t x) {
    constexpr polyglot::Adder<10> add10{};
    const int64_t after = add10(x);
    wasm_enter(1, x, after);
    const int64_t result = wasm_next(after);
    wasm_exit(1, result);
    return result;
}
