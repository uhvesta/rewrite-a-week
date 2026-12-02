#include <stdint.h>

__attribute__((import_module("env"), import_name("wasm_enter")))
extern void wasm_enter(int32_t lang_id, int32_t b_tag, int64_t b_pay, int32_t a_tag, int64_t a_pay);

__attribute__((import_module("env"), import_name("wasm_next")))
extern int64_t wasm_next(int32_t tag, int64_t pay);

__attribute__((import_module("env"), import_name("wasm_res_tag")))
extern int32_t wasm_res_tag(void);

__attribute__((import_module("env"), import_name("wasm_set_ret_tag")))
extern void wasm_set_ret_tag(int32_t tag);

__attribute__((import_module("env"), import_name("wasm_exit")))
extern void wasm_exit(int32_t lang_id, int32_t f_tag, int64_t f_pay);

__attribute__((export_name("c_hop")))
int64_t c_hop(int32_t tag, int64_t pay) {
    int32_t hi = (int32_t)((uint64_t)pay >> 32);
    int32_t lo = (int32_t)((uint64_t)pay & 0xffffffffULL);
    int64_t next_int = 0;
    if (tag == 1) next_int = (int64_t)hi + (int64_t)lo + 1;
    else if (tag == 2) next_int = (int64_t)hi * 2 + (int64_t)lo;
    else next_int = pay * 2 + 1;

    wasm_enter(0, tag, pay, 0, next_int);
    int64_t r_pay = wasm_next(0, next_int);
    int32_t r_tag = wasm_res_tag();
    wasm_exit(0, r_tag, r_pay);
    wasm_set_ret_tag(r_tag);
    return r_pay;
}
