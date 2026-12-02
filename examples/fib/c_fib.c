#include "examples/fib/fib_abi.h"

// 1. C -> directly calls C++ (cpp_fib)
FibResult c_fib(int32_t n) {
    fib_trace_enter(FIB_LANG_C, n);
    FibResult res;
    if (n <= 1) {
        res = (FibResult){.value = n, .calls = 1};
    } else {
        FibResult a = cpp_fib(n - 1);
        FibResult b = cpp_fib(n - 2);
        res = (FibResult){.value = a.value + b.value, .calls = a.calls + b.calls + 1};
    }
    fib_trace_exit(FIB_LANG_C, n, res.value);
    return res;
}
