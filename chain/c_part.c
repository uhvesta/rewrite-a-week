#include "chain/polyglot_abi.h"

#include <stdio.h>

int32_t c_hop(PolyglotCtx *ctx) {
    int64_t before = ctx->value;
    ctx->value = before * 2 + 1;

    char line[256];
    snprintf(line, sizeof(line),
             "[depth=%d step=%d] ENTER C (LLVM clang): %lld -> %lld (x*2+1)",
             ctx->depth, ctx->step, (long long)before, (long long)ctx->value);
    polyglot_trace_append(ctx, line);

    int32_t rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    snprintf(line, sizeof(line),
             "[depth=%d step=%d] EXIT  C (LLVM clang): value=%lld",
             ctx->depth, ctx->step, (long long)ctx->value);
    polyglot_trace_append(ctx, line);
    return 0;
}
