#ifndef EXAMPLES_FIB_FIB_ABI_H
#define EXAMPLES_FIB_FIB_ABI_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Custom value type passed & returned across all 9 languages.
typedef struct {
    int32_t value;  // computed Fibonacci number
    int32_t calls;  // total cross-language calls in this subtree
} FibResult;

enum {
    FIB_LANG_C = 0,
    FIB_LANG_CPP = 1,
    FIB_LANG_JS = 2,
    FIB_LANG_RUST = 3,
    FIB_LANG_ZIG = 4,
    FIB_LANG_SWIFT = 5,
    FIB_LANG_GO = 6,
    FIB_LANG_PYTHON = 7,
    FIB_LANG_JAVA = 8,
    FIB_LANG_COUNT = 9,
};

// Direct cross-language mutual recursion ring:
//   c_fib -> cpp_fib -> js_fib -> rust_fib -> zig_fib
//         -> swift_fib -> go_fib -> py_fib -> java_fib -> c_fib
FibResult c_fib(int32_t n);
FibResult cpp_fib(int32_t n);
FibResult js_fib(int32_t n);
FibResult rust_fib(int32_t n);
FibResult zig_fib(int32_t n);
FibResult swift_fib(int32_t n);
FibResult go_fib(int32_t n);
FibResult py_fib(int32_t n);
FibResult java_fib(int32_t n);

// Packed helpers for runtimes passing 64-bit scalars across FFI (Go/Python/Java/JS).
static inline uint64_t fib_pack(FibResult r) {
    return ((uint64_t)(uint32_t)r.calls << 32) | (uint64_t)(uint32_t)r.value;
}
static inline FibResult fib_unpack(uint64_t bits) {
    FibResult r;
    r.value = (int32_t)(uint32_t)(bits & 0xFFFFFFFFu);
    r.calls = (int32_t)(uint32_t)(bits >> 32);
    return r;
}

// Trace & stats recorder (implemented in Rust: examples/fib/fib_trace.rs).
void fib_trace_reset(void);
void fib_trace_enter(int32_t lang_id, int32_t n);
void fib_trace_exit(int32_t lang_id, int32_t n, int32_t value);
int32_t fib_trace_max_depth(void);
int32_t fib_trace_lang_count(int32_t lang_id);
const char *fib_trace_dump(void);

#ifdef __cplusplus
}
#endif

#endif  // EXAMPLES_FIB_FIB_ABI_H
