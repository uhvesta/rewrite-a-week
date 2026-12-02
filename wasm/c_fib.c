#include <stdint.h>

typedef struct {
    int32_t value;
    int32_t calls;
} FibResult;

static inline uint64_t pack(FibResult r) {
    return ((uint64_t)(uint32_t)r.calls << 32) | (uint64_t)(uint32_t)r.value;
}
static inline FibResult unpack(uint64_t bits) {
    FibResult r = { (int32_t)(uint32_t)bits, (int32_t)(uint32_t)(bits >> 32) };
    return r;
}

extern uint64_t cpp_fib(int32_t n);
extern void fib_enter(int32_t lang_id, int32_t n);
extern void fib_exit(int32_t lang_id, int32_t n, int32_t value);

uint64_t c_fib(int32_t n) {
    fib_enter(0, n);
    FibResult res;
    if (n <= 1) {
        res = (FibResult){ n, 1 };
    } else {
        FibResult a = unpack(cpp_fib(n - 1));
        FibResult b = unpack(cpp_fib(n - 2));
        res = (FibResult){ a.value + b.value, a.calls + b.calls + 1 };
    }
    fib_exit(0, n, res.value);
    return pack(res);
}
