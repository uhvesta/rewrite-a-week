#include "chain/polyglot_abi.h"

#include <stdio.h>

static void fmt_val(PolyglotVal v, char *buf, size_t cap) {
    switch (v.tag) {
        case TAG_PAIR:
            snprintf(buf, cap, "Pair(%d,%d)", v.payload.pair.a, v.payload.pair.b);
            break;
        case TAG_RATIO:
            snprintf(buf, cap, "Ratio(%d/%d)", v.payload.ratio.num, v.payload.ratio.den);
            break;
        default:
            snprintf(buf, cap, "Int(%lld)", (long long)v.payload.int_val);
            break;
    }
}

int32_t c_hop(PolyglotCtx *ctx) {
    PolyglotVal before = ctx->val;
    int64_t next_int = 0;
    switch (before.tag) {
        case TAG_PAIR:
            next_int = (int64_t)before.payload.pair.a + (int64_t)before.payload.pair.b + 1;
            break;
        case TAG_RATIO:
            next_int = (int64_t)before.payload.ratio.num * 2 + (int64_t)before.payload.ratio.den;
            break;
        default:
            next_int = before.payload.int_val * 2 + 1;
            break;
    }
    ctx->val.tag = TAG_INT;
    ctx->val.payload.int_val = next_int;

    char bstr[64], astr[64], line[256];
    fmt_val(before, bstr, sizeof(bstr));
    fmt_val(ctx->val, astr, sizeof(astr));
    snprintf(line, sizeof(line), "[depth=%d step=%d] ENTER C (tagged union): %s -> %s",
             ctx->depth, ctx->step, bstr, astr);
    polyglot_trace_append(ctx, line);

    int32_t rc = polyglot_next(ctx);
    if (rc != 0) return rc;

    fmt_val(ctx->val, astr, sizeof(astr));
    snprintf(line, sizeof(line), "[depth=%d step=%d] EXIT  C (tagged union): %s",
             ctx->depth, ctx->step, astr);
    polyglot_trace_append(ctx, line);
    return 0;
}
