#include <stdint.h>

struct FibResult {
    int32_t value;
    int32_t calls;
};

static inline uint64_t pack(FibResult r) {
    return (static_cast<uint64_t>(static_cast<uint32_t>(r.calls)) << 32) |
           static_cast<uint64_t>(static_cast<uint32_t>(r.value));
}

static inline FibResult unpack(uint64_t bits) {
    return FibResult{
        static_cast<int32_t>(static_cast<uint32_t>(bits)),
        static_cast<int32_t>(static_cast<uint32_t>(bits >> 32)),
    };
}

// C++ directly imports and calls JavaScript (js_fib)!
extern "C" uint64_t js_fib(int32_t n);
extern "C" void fib_enter(int32_t lang_id, int32_t n);
extern "C" void fib_exit(int32_t lang_id, int32_t n, int32_t value);

extern "C" uint64_t cpp_fib(int32_t n) {
    fib_enter(1, n);
    FibResult res;
    if (n <= 1) {
        res = FibResult{n, 1};
    } else {
        FibResult a = unpack(js_fib(n - 1));
        FibResult b = unpack(js_fib(n - 2));
        res = FibResult{a.value + b.value, a.calls + b.calls + 1};
    }
    fib_exit(1, n, res.value);
    return pack(res);
}
