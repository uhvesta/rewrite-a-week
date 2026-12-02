#include "examples/fib/fib_abi.h"

#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>

typedef uint64_t (*py_fib_packed_fn)(int32_t);
typedef void (*trace_enter_fn)(int32_t, int32_t);
typedef void (*trace_exit_fn)(int32_t, int32_t, int32_t);
typedef void (*go_fib_init_fn)(py_fib_packed_fn, trace_enter_fn, trace_exit_fn);
typedef uint64_t (*go_fib_packed_fn)(int32_t);

static void *g_go_handle = NULL;
static go_fib_packed_fn g_go_fib_packed = NULL;

static uint64_t py_fib_packed(int32_t n) {
    return fib_pack(py_fib(n));
}

void fib_go_preload(void) {
    if (g_go_fib_packed) return;
    const char *lib_path = getenv("POLYGLOT_FIB_GO_LIB");
    if (!lib_path || !lib_path[0]) return;
    g_go_handle = dlopen(lib_path, RTLD_NOW | RTLD_LOCAL);
    if (!g_go_handle) {
        fprintf(stderr, "dlopen(go_fib) failed: %s\n", dlerror());
        return;
    }
    go_fib_init_fn init_fn = (go_fib_init_fn)dlsym(g_go_handle, "go_fib_init");
    g_go_fib_packed = (go_fib_packed_fn)dlsym(g_go_handle, "go_fib_packed");
    if (init_fn && g_go_fib_packed) {
        init_fn(py_fib_packed, fib_trace_enter, fib_trace_exit);
    }
}

FibResult go_fib(int32_t n) {
    if (!g_go_fib_packed) fib_go_preload();
    if (!g_go_fib_packed) {
        fprintf(stderr, "go_fib runtime not initialized\n");
        abort();
    }
    return fib_unpack(g_go_fib_packed(n));
}
