#include "chain/polyglot_abi.h"

#include <stdio.h>
#include <string.h>

static polyglot_hop_fn g_custom_handlers[LANG_COUNT] = {0};

const char *polyglot_lang_name(int32_t lang_id) {
    switch (lang_id) {
        case LANG_C: return "c";
        case LANG_CPP: return "cpp";
        case LANG_RUST: return "rust";
        case LANG_ZIG: return "zig";
        case LANG_SWIFT: return "swift";
        case LANG_GO: return "go";
        case LANG_PYTHON: return "python";
        case LANG_JAVASCRIPT: return "javascript";
        case LANG_JAVA: return "java";
        default: return "unknown";
    }
}

void polyglot_register_handler(int32_t lang_id, polyglot_hop_fn fn) {
    if (lang_id >= 0 && lang_id < LANG_COUNT) {
        g_custom_handlers[lang_id] = fn;
    }
}

void polyglot_set_error(PolyglotCtx *ctx, const char *msg) {
    if (!ctx || !msg) return;
    snprintf(ctx->error, sizeof(ctx->error), "%s", msg);
}

void polyglot_trace_append(PolyglotCtx *ctx, const char *line) {
    if (!ctx || !ctx->trace || !line || ctx->trace_cap <= 0) return;
    int rem = ctx->trace_cap - ctx->trace_len;
    if (rem <= 1) return;
    int n = snprintf(ctx->trace + ctx->trace_len, (size_t)rem, "%s\n", line);
    if (n > 0) {
        if (n >= rem) {
            ctx->trace_len = ctx->trace_cap - 1;
        } else {
            ctx->trace_len += n;
        }
    }
}

int32_t polyglot_ctx_step(const PolyglotCtx *ctx) { return ctx ? ctx->step : -1; }
int32_t polyglot_ctx_depth(const PolyglotCtx *ctx) { return ctx ? ctx->depth : -1; }
int64_t polyglot_ctx_get_value(const PolyglotCtx *ctx) { return ctx ? ctx->value : 0; }
void polyglot_ctx_set_value(PolyglotCtx *ctx, int64_t value) {
    if (ctx) ctx->value = value;
}

int32_t polyglot_dispatch(PolyglotCtx *ctx) {
    if (!ctx) return -1;
    if (ctx->step < 0 || ctx->step >= ctx->chain_len) return 0;

    int32_t lang = ctx->chain[ctx->step];
    if (lang < 0 || lang >= LANG_COUNT) {
        char err[128];
        snprintf(err, sizeof(err), "Unknown language id %d at step %d", lang, ctx->step);
        polyglot_set_error(ctx, err);
        return -2;
    }

    ctx->depth++;
    if (ctx->depth > ctx->max_depth) {
        ctx->max_depth = ctx->depth;
    }

    int32_t rc = 0;
    if (g_custom_handlers[lang] != NULL) {
        rc = g_custom_handlers[lang](ctx);
    } else {
        switch (lang) {
            case LANG_C:
                rc = c_hop(ctx);
                break;
            case LANG_CPP:
                rc = cpp_hop(ctx);
                break;
            case LANG_RUST:
                rc = rust_hop(ctx);
                break;
            case LANG_ZIG:
                rc = zig_hop(ctx);
                break;
            case LANG_SWIFT:
                rc = swift_hop(ctx);
                break;
            case LANG_GO:
                rc = go_hop_bridge(ctx);
                break;
            case LANG_PYTHON:
                rc = python_hop_bridge(ctx);
                break;
            case LANG_JAVA:
                rc = java_hop_bridge(ctx);
                break;
            case LANG_JAVASCRIPT:
                polyglot_set_error(ctx, "No JavaScript handler registered (run via Node.js N-API host)");
                rc = -40;
                break;
            default:
                rc = -3;
                break;
        }
    }

    ctx->depth--;
    return rc;
}

int32_t polyglot_next(PolyglotCtx *ctx) {
    if (!ctx) return -1;
    if (ctx->step + 1 >= ctx->chain_len) {
        return 0;
    }
    ctx->step++;
    int32_t rc = polyglot_dispatch(ctx);
    ctx->step--;
    return rc;
}

int32_t polyglot_run_chain(
    const int32_t *chain,
    int32_t chain_len,
    int64_t initial_value,
    int64_t *out_value,
    int32_t *out_max_depth,
    char *out_trace,
    int32_t out_trace_cap,
    char *out_error,
    int32_t out_error_cap) {
    PolyglotCtx ctx;
    memset(&ctx, 0, sizeof(ctx));
    ctx.chain = chain;
    ctx.chain_len = chain_len;
    ctx.step = 0;
    ctx.depth = 0;
    ctx.max_depth = 0;
    ctx.value = initial_value;
    ctx.trace = out_trace;
    ctx.trace_len = 0;
    ctx.trace_cap = out_trace_cap;
    if (out_trace && out_trace_cap > 0) {
        out_trace[0] = '\0';
    }

    int32_t rc = chain_len > 0 ? polyglot_dispatch(&ctx) : 0;
    if (out_value) *out_value = ctx.value;
    if (out_max_depth) *out_max_depth = ctx.max_depth;
    if (out_error && out_error_cap > 0) {
        snprintf(out_error, (size_t)out_error_cap, "%s", ctx.error);
    }
    return rc;
}
