#include "chain/polyglot_abi.h"

#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>

typedef void (*go_init_fn)(polyglot_hop_fn, polyglot_trace_fn);

static void *g_go_handle = NULL;
static polyglot_hop_fn g_go_hop = NULL;

void go_preload_runtime(void) {
    if (g_go_hop) return;
    const char *lib_path = getenv("POLYGLOT_GO_LIB");
    if (!lib_path || !lib_path[0]) return;
    g_go_handle = dlopen(lib_path, RTLD_NOW | RTLD_LOCAL);
    if (!g_go_handle) return;
    go_init_fn init_fn = (go_init_fn)dlsym(g_go_handle, "go_init_callbacks");
    g_go_hop = (polyglot_hop_fn)dlsym(g_go_handle, "go_hop");
    if (init_fn && g_go_hop) {
        init_fn(polyglot_next, polyglot_trace_append);
    }
}

int32_t go_hop_bridge(PolyglotCtx *ctx) {
    if (!g_go_hop) {
        go_preload_runtime();
    }
    if (!g_go_hop) {
        const char *lib_path = getenv("POLYGLOT_GO_LIB");
        if (!lib_path || !lib_path[0]) {
            polyglot_set_error(ctx, "POLYGLOT_GO_LIB is not set");
            return -10;
        }
        char err[512];
        snprintf(err, sizeof(err), "dlopen(Go c-shared) failed at %s: %s", lib_path, dlerror());
        polyglot_set_error(ctx, err);
        return -11;
    }
    return g_go_hop(ctx);
}
