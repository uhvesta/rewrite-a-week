#include "chain/polyglot_abi.h"

#include <sstream>
#include <string>
#include <variant>

namespace {

struct IntVal { int64_t v; };
struct PairVal { int32_t a, b; };
struct RatioVal { int32_t num, den; };
using Variant = std::variant<IntVal, PairVal, RatioVal>;

Variant from_abi(PolyglotVal raw) {
    switch (raw.tag) {
        case TAG_PAIR: return PairVal{raw.payload.pair.a, raw.payload.pair.b};
        case TAG_RATIO: return RatioVal{raw.payload.ratio.num, raw.payload.ratio.den};
        default: return IntVal{raw.payload.int_val};
    }
}

PolyglotVal to_abi(const Variant &v) {
    PolyglotVal out{};
    std::visit([&](const auto &x) {
        using T = std::decay_t<decltype(x)>;
        if constexpr (std::is_same_v<T, IntVal>) {
            out.tag = TAG_INT;
            out.payload.int_val = x.v;
        } else if constexpr (std::is_same_v<T, PairVal>) {
            out.tag = TAG_PAIR;
            out.payload.pair = {x.a, x.b};
        } else {
            out.tag = TAG_RATIO;
            out.payload.ratio = {x.num, x.den};
        }
    }, v);
    return out;
}

std::string show(const Variant &v) {
    std::ostringstream ss;
    std::visit([&](const auto &x) {
        using T = std::decay_t<decltype(x)>;
        if constexpr (std::is_same_v<T, IntVal>) ss << "Int(" << x.v << ")";
        else if constexpr (std::is_same_v<T, PairVal>) ss << "Pair(" << x.a << "," << x.b << ")";
        else ss << "Ratio(" << x.num << "/" << x.den << ")";
    }, v);
    return ss.str();
}

}  // namespace

extern "C" int32_t cpp_hop(PolyglotCtx *ctx) {
    const Variant before = from_abi(ctx->val);
    const Variant after = std::visit([](const auto &x) -> Variant {
        using T = std::decay_t<decltype(x)>;
        if constexpr (std::is_same_v<T, IntVal>) return PairVal{static_cast<int32_t>(x.v), 10};
        else if constexpr (std::is_same_v<T, PairVal>) return PairVal{x.a + 10, x.b + 1};
        else return RatioVal{x.num + 10, x.den};
    }, before);
    ctx->val = to_abi(after);

    std::ostringstream enter_ss;
    enter_ss << "[depth=" << ctx->depth << " step=" << ctx->step
             << "] ENTER C++ (std::variant): " << show(before) << " -> " << show(after);
    polyglot_trace_append(ctx, enter_ss.str().c_str());

    const int32_t rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    std::ostringstream exit_ss;
    exit_ss << "[depth=" << ctx->depth << " step=" << ctx->step
            << "] EXIT  C++ (std::variant): " << show(from_abi(ctx->val));
    polyglot_trace_append(ctx, exit_ss.str().c_str());
    return 0;
}
