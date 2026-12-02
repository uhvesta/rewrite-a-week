#include "chain/polyglot_abi.h"

#include <Python.h>
#include <dlfcn.h>
#include <libgen.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

// Dynamically resolved CPython C API function pointers so we load the exact
// hermetic libpython3.14 from Bazel runfiles with zero host dependency.
typedef void (*fn_Py_InitializeEx)(int);
typedef int (*fn_Py_IsInitialized)(void);
typedef int (*fn_PyRun_SimpleString)(const char *);
typedef PyObject *(*fn_PyImport_ImportModule)(const char *);
typedef PyObject *(*fn_PyObject_GetAttrString)(PyObject *, const char *);
typedef PyObject *(*fn_PyObject_CallFunction)(PyObject *, const char *, ...);
typedef long (*fn_PyLong_AsLong)(PyObject *);
typedef PyObject *(*fn_PyErr_Occurred)(void);
typedef void (*fn_PyErr_Print)(void);
typedef void (*fn_Py_DecRef)(PyObject *);
typedef PyGILState_STATE (*fn_PyGILState_Ensure)(void);
typedef void (*fn_PyGILState_Release)(PyGILState_STATE);

static void *g_py_handle = NULL;
static PyObject *g_py_hop_fn = NULL;
static fn_PyObject_CallFunction p_PyObject_CallFunction = NULL;
static fn_PyLong_AsLong p_PyLong_AsLong = NULL;
static fn_PyErr_Occurred p_PyErr_Occurred = NULL;
static fn_PyErr_Print p_PyErr_Print = NULL;
static fn_Py_DecRef p_Py_DecRef = NULL;
static fn_PyGILState_Ensure p_PyGILState_Ensure = NULL;
static fn_PyGILState_Release p_PyGILState_Release = NULL;

static int resolve_python_home(char *home_out, size_t cap, char *lib_out, size_t lib_cap) {
    const char *py_bin = getenv("POLYGLOT_PYTHON_BIN");
    if (!py_bin || !py_bin[0]) return -1;

    char resolved[PATH_MAX];
    if (!realpath(py_bin, resolved)) {
        snprintf(resolved, sizeof(resolved), "%s", py_bin);
    }
    // py_bin is <PYTHONHOME>/bin/python3(.14)
    char tmp1[PATH_MAX];
    snprintf(tmp1, sizeof(tmp1), "%s", resolved);
    char *bin_dir = dirname(tmp1);
    char tmp2[PATH_MAX];
    snprintf(tmp2, sizeof(tmp2), "%s", bin_dir);
    char *home_dir = dirname(tmp2);

    snprintf(home_out, cap, "%s", home_dir);
#if defined(__APPLE__)
    snprintf(lib_out, lib_cap, "%s/lib/libpython3.14.dylib", home_dir);
#else
    snprintf(lib_out, lib_cap, "%s/lib/libpython3.14.so", home_dir);
#endif
    return 0;
}

static int init_python_runtime(PolyglotCtx *ctx) {
    if (g_py_hop_fn) return 0;

    char py_home[PATH_MAX];
    char lib_path[PATH_MAX];
    if (resolve_python_home(py_home, sizeof(py_home), lib_path, sizeof(lib_path)) != 0) {
        polyglot_set_error(ctx, "POLYGLOT_PYTHON_BIN is not set");
        return -20;
    }

    setenv("PYTHONHOME", py_home, 1);
    setenv("PYTHONDONTWRITEBYTECODE", "1", 1);

    // RTLD_GLOBAL is required so Python C extension modules (like _ctypes)
    // can resolve Py_* symbols exported by libpython.
    g_py_handle = dlopen(lib_path, RTLD_NOW | RTLD_GLOBAL);
    if (!g_py_handle) {
        char err[512];
        snprintf(err, sizeof(err), "dlopen(libpython) failed at %s: %s", lib_path, dlerror());
        polyglot_set_error(ctx, err);
        return -21;
    }

    fn_Py_InitializeEx p_Py_InitializeEx = (fn_Py_InitializeEx)dlsym(g_py_handle, "Py_InitializeEx");
    fn_Py_IsInitialized p_Py_IsInitialized = (fn_Py_IsInitialized)dlsym(g_py_handle, "Py_IsInitialized");
    fn_PyRun_SimpleString p_PyRun_SimpleString = (fn_PyRun_SimpleString)dlsym(g_py_handle, "PyRun_SimpleString");
    fn_PyImport_ImportModule p_PyImport_ImportModule = (fn_PyImport_ImportModule)dlsym(g_py_handle, "PyImport_ImportModule");
    fn_PyObject_GetAttrString p_PyObject_GetAttrString = (fn_PyObject_GetAttrString)dlsym(g_py_handle, "PyObject_GetAttrString");
    p_PyObject_CallFunction = (fn_PyObject_CallFunction)dlsym(g_py_handle, "PyObject_CallFunction");
    p_PyLong_AsLong = (fn_PyLong_AsLong)dlsym(g_py_handle, "PyLong_AsLong");
    p_PyErr_Occurred = (fn_PyErr_Occurred)dlsym(g_py_handle, "PyErr_Occurred");
    p_PyErr_Print = (fn_PyErr_Print)dlsym(g_py_handle, "PyErr_Print");
    p_Py_DecRef = (fn_Py_DecRef)dlsym(g_py_handle, "Py_DecRef");
    p_PyGILState_Ensure = (fn_PyGILState_Ensure)dlsym(g_py_handle, "PyGILState_Ensure");
    p_PyGILState_Release = (fn_PyGILState_Release)dlsym(g_py_handle, "PyGILState_Release");

    if (!p_Py_InitializeEx || !p_Py_IsInitialized || !p_PyRun_SimpleString ||
        !p_PyImport_ImportModule || !p_PyObject_GetAttrString || !p_PyObject_CallFunction ||
        !p_PyLong_AsLong || !p_PyErr_Occurred || !p_PyErr_Print || !p_Py_DecRef ||
        !p_PyGILState_Ensure || !p_PyGILState_Release) {
        polyglot_set_error(ctx, "dlsym failed for CPython C API symbols");
        return -22;
    }

    if (!p_Py_IsInitialized()) {
        p_Py_InitializeEx(0);
    }

    const char *py_dir = getenv("POLYGLOT_PY_DIR");
    if (py_dir && py_dir[0]) {
        char cmd[PATH_MAX + 128];
        snprintf(cmd, sizeof(cmd), "import sys; sys.path.insert(0, %c%s%c)", '"', py_dir, '"');
        if (p_PyRun_SimpleString(cmd) != 0) {
            polyglot_set_error(ctx, "Failed to update Python sys.path");
            return -23;
        }
    }

    PyObject *mod = p_PyImport_ImportModule("polyglot_py");
    if (!mod) {
        p_PyErr_Print();
        polyglot_set_error(ctx, "Failed to import polyglot_py module");
        return -24;
    }

    PyObject *init_fn = p_PyObject_GetAttrString(mod, "init_callbacks");
    g_py_hop_fn = p_PyObject_GetAttrString(mod, "py_hop");
    p_Py_DecRef(mod);
    if (!init_fn || !g_py_hop_fn) {
        polyglot_set_error(ctx, "Missing init_callbacks or py_hop in polyglot_py");
        return -25;
    }

    PyObject *res = p_PyObject_CallFunction(
        init_fn,
        "KKKKKKK",
        (unsigned long long)(uintptr_t)&polyglot_next,
        (unsigned long long)(uintptr_t)&polyglot_trace_append,
        (unsigned long long)(uintptr_t)&polyglot_ctx_step,
        (unsigned long long)(uintptr_t)&polyglot_ctx_depth,
        (unsigned long long)(uintptr_t)&polyglot_ctx_get_tag,
        (unsigned long long)(uintptr_t)&polyglot_ctx_get_raw_payload,
        (unsigned long long)(uintptr_t)&polyglot_ctx_set_tagged);
    p_Py_DecRef(init_fn);
    if (!res) {
        p_PyErr_Print();
        polyglot_set_error(ctx, "polyglot_py.init_callbacks failed");
        return -26;
    }
    p_Py_DecRef(res);
    return 0;
}

int32_t python_hop_bridge(PolyglotCtx *ctx) {
    int rc = init_python_runtime(ctx);
    if (rc != 0) return rc;

    PyGILState_STATE gstate = p_PyGILState_Ensure();
    PyObject *res = p_PyObject_CallFunction(
        g_py_hop_fn,
        "K",
        (unsigned long long)(uintptr_t)ctx);
    if (!res) {
        p_PyErr_Print();
        p_PyGILState_Release(gstate);
        polyglot_set_error(ctx, "polyglot_py.py_hop raised a Python exception");
        return -27;
    }
    long out = p_PyLong_AsLong(res);
    p_Py_DecRef(res);
    if (p_PyErr_Occurred()) {
        p_PyErr_Print();
        p_PyGILState_Release(gstate);
        polyglot_set_error(ctx, "polyglot_py.py_hop returned non-integer");
        return -28;
    }
    p_PyGILState_Release(gstate);
    return (int32_t)out;
}
