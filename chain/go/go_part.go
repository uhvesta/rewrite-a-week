package main

/*
#include <stdlib.h>
#include "chain/polyglot_abi.h"

static polyglot_hop_fn g_next_fn = 0;
static polyglot_trace_fn g_trace_fn = 0;

static void set_callbacks(polyglot_hop_fn next_fn, polyglot_trace_fn trace_fn) {
    g_next_fn = next_fn;
    g_trace_fn = trace_fn;
}

static int32_t call_next(PolyglotCtx *ctx) {
    if (!g_next_fn) return -100;
    return g_next_fn(ctx);
}

static void call_trace(PolyglotCtx *ctx, const char *line) {
    if (g_trace_fn) g_trace_fn(ctx, line);
}

static uint32_t get_tag(const PolyglotCtx *ctx) { return ctx->val.tag; }
static int64_t get_int(const PolyglotCtx *ctx) { return ctx->val.payload.int_val; }
static int32_t get_p0(const PolyglotCtx *ctx) { return ctx->val.payload.pair.a; }
static int32_t get_p1(const PolyglotCtx *ctx) { return ctx->val.payload.pair.b; }

static void set_int(PolyglotCtx *ctx, int64_t v) {
    ctx->val.tag = TAG_INT;
    ctx->val.payload.int_val = v;
}
static void set_pair(PolyglotCtx *ctx, int32_t a, int32_t b) {
    ctx->val.tag = TAG_PAIR;
    ctx->val.payload.pair.a = a;
    ctx->val.payload.pair.b = b;
}
static void set_ratio(PolyglotCtx *ctx, int32_t n, int32_t d) {
    ctx->val.tag = TAG_RATIO;
    ctx->val.payload.ratio.num = n;
    ctx->val.payload.ratio.den = d;
}
*/
import "C"

import (
	"fmt"
	"runtime"
	"unsafe"
)

// Idiomatic Go sealed sum type.
type PolyglotVal interface{ isPolyglotVal() }
type IntVal struct{ V int64 }
type PairVal struct{ A, B int32 }
type RatioVal struct{ Num, Den int32 }

func (IntVal) isPolyglotVal()   {}
func (PairVal) isPolyglotVal()  {}
func (RatioVal) isPolyglotVal() {}

func readVal(ctx *C.PolyglotCtx) PolyglotVal {
	switch uint32(C.get_tag(ctx)) {
	case 1:
		return PairVal{A: int32(C.get_p0(ctx)), B: int32(C.get_p1(ctx))}
	case 2:
		return RatioVal{Num: int32(C.get_p0(ctx)), Den: int32(C.get_p1(ctx))}
	default:
		return IntVal{V: int64(C.get_int(ctx))}
	}
}

func writeVal(ctx *C.PolyglotCtx, v PolyglotVal) {
	switch x := v.(type) {
	case IntVal:
		C.set_int(ctx, C.int64_t(x.V))
	case PairVal:
		C.set_pair(ctx, C.int32_t(x.A), C.int32_t(x.B))
	case RatioVal:
		C.set_ratio(ctx, C.int32_t(x.Num), C.int32_t(x.Den))
	}
}

func showVal(v PolyglotVal) string {
	switch x := v.(type) {
	case IntVal:
		return fmt.Sprintf("Int(%d)", x.V)
	case PairVal:
		return fmt.Sprintf("Pair(%d,%d)", x.A, x.B)
	case RatioVal:
		return fmt.Sprintf("Ratio(%d/%d)", x.Num, x.Den)
	default:
		return "Unknown"
	}
}

//export go_init_callbacks
func go_init_callbacks(nextFn C.polyglot_hop_fn, traceFn C.polyglot_trace_fn) {
	C.set_callbacks(nextFn, traceFn)
}

//export go_hop
func go_hop(ctx *C.PolyglotCtx) C.int32_t {
	before := readVal(ctx)
	var after PolyglotVal
	switch x := before.(type) {
	case IntVal:
		after = PairVal{A: int32(x.V + 13), B: 13}
	case PairVal:
		after = IntVal{V: int64(x.A) + int64(x.B) + 13}
	case RatioVal:
		after = PairVal{A: x.Num + 13, B: x.Den + 13}
	}
	writeVal(ctx, after)

	depth := int(ctx.depth)
	step := int(ctx.step)
	ver := runtime.Version()

	enterStr := C.CString(fmt.Sprintf(
		"[depth=%d step=%d] ENTER Go (%s sealed interface): %s -> %s",
		depth, step, ver, showVal(before), showVal(after),
	))
	C.call_trace(ctx, enterStr)
	C.free(unsafe.Pointer(enterStr))

	rc := C.call_next(ctx)
	if rc != 0 {
		return rc
	}

	exitStr := C.CString(fmt.Sprintf(
		"[depth=%d step=%d] EXIT  Go (%s sealed interface): %s",
		depth, step, ver, showVal(readVal(ctx)),
	))
	C.call_trace(ctx, exitStr)
	C.free(unsafe.Pointer(exitStr))
	return 0
}

func main() {}
