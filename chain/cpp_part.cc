#include "chain/polyglot_abi.h"

#include <sstream>
#include <string>

extern "C" int32_t cpp_hop(PolyglotCtx *ctx) {
    const int64_t before = ctx->value;
    ctx->value = before + 10;

    std::ostringstream enter_ss;
    enter_ss << "[depth=" << ctx->depth << " step=" << ctx->step
             << "] ENTER C++ (LLVM libc++): " << before << " -> " << ctx->value
             << " (x+10)";
    const std::string enter_msg = enter_ss.str();
    polyglot_trace_append(ctx, enter_msg.c_str());

    const int32_t rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    std::ostringstream exit_ss;
    exit_ss << "[depth=" << ctx->depth << " step=" << ctx->step
            << "] EXIT  C++ (LLVM libc++): value=" << ctx->value;
    const std::string exit_msg = exit_ss.str();
    polyglot_trace_append(ctx, exit_msg.c_str());
    return 0;
}
