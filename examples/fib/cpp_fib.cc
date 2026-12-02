#include "examples/fib/fib_abi.h"

#include <variant>

namespace {

struct BaseCase {
    int32_t value;
};

struct RecursivePair {
    FibResult left;
    FibResult right;
};

using FibStep = std::variant<BaseCase, RecursivePair>;

FibResult eval_step(const FibStep &step) {
    return std::visit([](const auto &node) -> FibResult {
        using T = std::decay_t<decltype(node)>;
        if constexpr (std::is_same_v<T, BaseCase>) {
            return FibResult{node.value, 1};
        } else {
            return FibResult{
                node.left.value + node.right.value,
                node.left.calls + node.right.calls + 1,
            };
        }
    }, step);
}

}  // namespace

// 2. C++ -> directly calls JavaScript (js_fib via Node.js N-API!)
extern "C" FibResult cpp_fib(int32_t n) {
    fib_trace_enter(FIB_LANG_CPP, n);
    FibStep step = (n <= 1)
        ? FibStep{BaseCase{n}}
        : FibStep{RecursivePair{js_fib(n - 1), js_fib(n - 2)}};
    FibResult res = eval_step(step);
    fib_trace_exit(FIB_LANG_CPP, n, res.value);
    return res;
}
