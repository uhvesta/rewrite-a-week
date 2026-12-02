#include <stdint.h>

extern "C" {
__attribute__((import_module("env"), import_name("wasm_enter")))
void wasm_enter(int32_t lang_id, int32_t b_tag, int64_t b_pay, int32_t a_tag, int64_t a_pay);

__attribute__((import_module("env"), import_name("wasm_next")))
int64_t wasm_next(int32_t tag, int64_t pay);

__attribute__((import_module("env"), import_name("wasm_res_tag")))
int32_t wasm_res_tag(void);

__attribute__((import_module("env"), import_name("wasm_set_ret_tag")))
void wasm_set_ret_tag(int32_t tag);

__attribute__((import_module("env"), import_name("wasm_exit")))
void wasm_exit(int32_t lang_id, int32_t f_tag, int64_t f_pay);
}

namespace polyglot {

struct Tagged {
    int32_t tag;
    int64_t pay;

    static constexpr int64_t pack(int32_t a, int32_t b) noexcept {
        return static_cast<int64_t>((static_cast<uint64_t>(static_cast<uint32_t>(a)) << 32) |
                                    static_cast<uint32_t>(b));
    }

    constexpr Tagged transform() const noexcept {
        const int32_t hi = static_cast<int32_t>(static_cast<uint64_t>(pay) >> 32);
        const int32_t lo = static_cast<int32_t>(static_cast<uint64_t>(pay) & 0xffffffffULL);
        if (tag == 1) return {1, pack(hi + 10, lo + 1)};
        if (tag == 2) return {2, pack(hi + 10, lo)};
        return {1, pack(static_cast<int32_t>(pay), 10)};
    }
};

}  // namespace polyglot

extern "C" __attribute__((export_name("cpp_hop")))
int64_t cpp_hop(int32_t tag, int64_t pay) {
    const polyglot::Tagged before{tag, pay};
    const polyglot::Tagged after = before.transform();
    wasm_enter(1, before.tag, before.pay, after.tag, after.pay);
    const int64_t r_pay = wasm_next(after.tag, after.pay);
    const int32_t r_tag = wasm_res_tag();
    wasm_exit(1, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
