#ifndef CHAIN_POLYGLOT_ABI_H_
#define CHAIN_POLYGLOT_ABI_H_

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum PolyglotLang {
    LANG_C          = 0,
    LANG_CPP        = 1,
    LANG_RUST       = 2,
    LANG_ZIG        = 3,
    LANG_SWIFT      = 4,
    LANG_GO         = 5,
    LANG_PYTHON     = 6,
    LANG_JAVASCRIPT = 7,
    LANG_JAVA       = 8,
    LANG_COUNT      = 9
} PolyglotLang;

typedef enum PolyglotTag {
    TAG_INT   = 0,
    TAG_PAIR  = 1,
    TAG_RATIO = 2
} PolyglotTag;

// 16-byte LLVM-native tagged union matching Rust's `#[repr(C, u32)] enum`,
// Zig's `union(enum)`, Swift's `enum` associated values, C++ `std::variant`,
// Go sealed interface, Python dataclass union, and Java sealed records.
typedef struct PolyglotPair {
    int32_t a;
    int32_t b;
} PolyglotPair;

typedef struct PolyglotRatio {
    int32_t num;
    int32_t den;
} PolyglotRatio;

typedef struct PolyglotVal {
    uint32_t tag;
    uint32_t _pad;
    union {
        int64_t int_val;
        PolyglotPair pair;
        PolyglotRatio ratio;
    } payload;
} PolyglotVal;

typedef struct PolyglotCtx {
    const int32_t *chain;
    int32_t chain_len;
    int32_t step;
    int32_t depth;
    int32_t max_depth;
    PolyglotVal val;
    char *trace;
    int32_t trace_len;
    int32_t trace_cap;
    char error[512];
} PolyglotCtx;

typedef int32_t (*polyglot_hop_fn)(PolyglotCtx *ctx);
typedef void (*polyglot_trace_fn)(PolyglotCtx *ctx, const char *line);

// Core dispatcher implemented in Rust (chain/dispatcher.rs).
int32_t polyglot_dispatch(PolyglotCtx *ctx);
int32_t polyglot_next(PolyglotCtx *ctx);
void polyglot_trace_append(PolyglotCtx *ctx, const char *line);
void polyglot_set_error(PolyglotCtx *ctx, const char *msg);
void polyglot_register_handler(int32_t lang_id, polyglot_hop_fn fn);

// Context accessors for Python ctypes / Java JNI / JS N-API.
int32_t polyglot_ctx_step(const PolyglotCtx *ctx);
int32_t polyglot_ctx_depth(const PolyglotCtx *ctx);
uint32_t polyglot_ctx_get_tag(const PolyglotCtx *ctx);
int64_t polyglot_ctx_get_raw_payload(const PolyglotCtx *ctx);
void polyglot_ctx_set_tagged(PolyglotCtx *ctx, uint32_t tag, int64_t raw_payload);

int32_t polyglot_run_chain(
    const int32_t *chain,
    int32_t chain_len,
    uint32_t initial_tag,
    int64_t initial_payload,
    uint32_t *out_tag,
    int64_t *out_payload,
    int32_t *out_max_depth,
    char *out_trace,
    int32_t out_trace_cap,
    char *out_error,
    int32_t out_error_cap);

int32_t c_hop(PolyglotCtx *ctx);
int32_t cpp_hop(PolyglotCtx *ctx);
int32_t rust_hop(PolyglotCtx *ctx);
int32_t zig_hop(PolyglotCtx *ctx);
int32_t swift_hop(PolyglotCtx *ctx);
int32_t go_hop_bridge(PolyglotCtx *ctx);
int32_t python_hop_bridge(PolyglotCtx *ctx);
int32_t java_hop_bridge(PolyglotCtx *ctx);

#ifdef __cplusplus
}
#endif

#endif  // CHAIN_POLYGLOT_ABI_H_
