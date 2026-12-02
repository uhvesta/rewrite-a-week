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
*/
import "C"

import (
	"fmt"
	"runtime"
	"unsafe"
)

//export go_init_callbacks
func go_init_callbacks(nextFn C.polyglot_hop_fn, traceFn C.polyglot_trace_fn) {
	C.set_callbacks(nextFn, traceFn)
}

//export go_hop
func go_hop(ctx *C.PolyglotCtx) C.int32_t {
	before := int64(ctx.value)
	after := before + 13
	ctx.value = C.int64_t(after)
	depth := int(ctx.depth)
	step := int(ctx.step)
	ver := runtime.Version()

	enterStr := C.CString(fmt.Sprintf(
		"[depth=%d step=%d] ENTER Go (%s cgo): %d -> %d (x+13)",
		depth, step, ver, before, after,
	))
	C.call_trace(ctx, enterStr)
	C.free(unsafe.Pointer(enterStr))

	rc := C.call_next(ctx)
	if rc != 0 {
		return rc
	}

	exitStr := C.CString(fmt.Sprintf(
		"[depth=%d step=%d] EXIT  Go (%s cgo): value=%d",
		depth, step, ver, int64(ctx.value),
	))
	C.call_trace(ctx, exitStr)
	C.free(unsafe.Pointer(exitStr))
	return 0
}

func main() {}
