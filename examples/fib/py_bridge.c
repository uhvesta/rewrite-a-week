#include "examples/fib/fib_abi.h"

#include <Python.h>
#include <dlfcn.h>
#include <libgen.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef void (*fn_Py_InitializeEx)(int);
typedef int (*fn_Py_IsInitialized)(void);
typedef int (*fn_PyRun_SimpleString)(const char *);
typedef PyObject *(*fn_PyImport_ImportModule)(const char *);
typedef PyObject *(*fn_PyObject_GetAttrString)(PyObject *, const char *);
typedef PyObject *(*fn_PyObject_CallFunction)(PyObject *, const char *, ...);
typedef unsigned long long (*fn_PyLong_AsUnsignedLongLong)(PyObject *);
typedef PyObject *(*fn_PyErr_Occurred)(void);
typedef void (*fn_PyErr_Print)(void);
typedef void (*fn_Py_DecRef)(PyObject *);
typedef PyGILState_STATE (*fn_PyGILState_Ensure)(void);
typedef void (*fn_PyGILState_Release)(PyGILState_STATE);

static void *g_py_handle = NULL;
static PyObject *g_py_fib_fn = NULL;
static fn_PyObject_CallFunction p_PyObject_CallFunction = NULL;
static fn_PyLong_AsUnsignedLongLong p_PyLong_AsUnsignedLongLong = NULL;
static fn_PyErr_Occurred p_PyErr_Occurred = NULL;
static fn_PyErr_Print p_PyErr_Print = NULL;
static fn_Py_DecRef p_Py_DecRef = NULL;
static fn_PyGILState_Ensure p_PyGILState_Ensure = NULL;
static fn_PyGILState_Release p_PyGILState_Release = NULL;

static uint64_t java_fib_packed(int32_t n) {
    return fib_pack(java_fib(n));
}

static void init_python_fib(void) {
    if (g_py_fib_fn) return;
    const char *py_bin = getenv("POLYGLOT_PYTHON_BIN");
    if (!py_bin || !py_bin[0]) {
        fprintf(stderr, "POLYGLOT_PYTHON_BIN is not set\n");
        abort();
    }
    char resolved[PATH_MAX];
    if (!realpath(py_bin, resolved)) snprintf(resolved, sizeof(resolved), "%s", py_bin);
    char tmp1[PATH_MAX], tmp2[PATH_MAX];
    snprintf(tmp1, sizeof(tmp1), "%s", resolved);
    char *bin_dir = dirname(tmp1);
    snprintf(tmp2, sizeof(tmp2), "%s", bin_dir);
    char *home_dir = dirname(tmp2);

    char lib_path[PATH_MAX];
#if defined(__APPLE__)
    snprintf(lib_path, sizeof(lib_path), "%s/lib/libpython3.14.dylib", home_dir);
#else
    snprintf(lib_path, sizeof(lib_path), "%s/lib/libpython3.14.so", home_dir);
#endif
    setenv("PYTHONHOME", home_dir, 1);
    setenv("PYTHONDONTWRITEBYTECODE", "1", 1);

    g_py_handle = dlopen(lib_path, RTLD_NOW | RTLD_GLOBAL);
    if (!g_py_handle) {
        fprintf(stderr, "dlopen(libpython) failed at %s: %s\n", lib_path, dlerror());
        abort();
    }

    fn_Py_InitializeEx p_Init = (fn_Py_InitializeEx)dlsym(g_py_handle, "Py_InitializeEx");
    fn_Py_IsInitialized p_IsInit = (fn_Py_IsInitialized)dlsym(g_py_handle, "Py_IsInitialized");
    fn_PyRun_SimpleString p_RunStr = (fn_PyRun_SimpleString)dlsym(g_py_handle, "PyRun_SimpleString");
    fn_PyImport_ImportModule p_Import = (fn_PyImport_ImportModule)dlsym(g_py_handle, "PyImport_ImportModule");
    fn_PyObject_GetAttrString p_GetAttr = (fn_PyObject_GetAttrString)dlsym(g_py_handle, "PyObject_GetAttrString");
    p_PyObject_CallFunction = (fn_PyObject_CallFunction)dlsym(g_py_handle, "PyObject_CallFunction");
    p_PyLong_AsUnsignedLongLong = (fn_PyLong_AsUnsignedLongLong)dlsym(g_py_handle, "PyLong_AsUnsignedLongLong");
    p_PyErr_Occurred = (fn_PyErr_Occurred)dlsym(g_py_handle, "PyErr_Occurred");
    p_PyErr_Print = (fn_PyErr_Print)dlsym(g_py_handle, "PyErr_Print");
    p_Py_DecRef = (fn_Py_DecRef)dlsym(g_py_handle, "Py_DecRef");
    p_PyGILState_Ensure = (fn_PyGILState_Ensure)dlsym(g_py_handle, "PyGILState_Ensure");
    p_PyGILState_Release = (fn_PyGILState_Release)dlsym(g_py_handle, "PyGILState_Release");

    if (!p_IsInit()) p_Init(0);

    const char *py_dir = getenv("POLYGLOT_FIB_PY_DIR");
    if (py_dir && py_dir[0]) {
        char cmd[PATH_MAX + 64];
        snprintf(cmd, sizeof(cmd), "import sys; sys.path.insert(0, \"%s\")", py_dir);
        p_RunStr(cmd);
    }

    PyObject *mod = p_Import("py_fib");
    if (!mod) {
        p_PyErr_Print();
        abort();
    }
    PyObject *init_fn = p_GetAttr(mod, "init_callbacks");
    g_py_fib_fn = p_GetAttr(mod, "py_fib");
    p_Py_DecRef(mod);

    PyObject *res = p_PyObject_CallFunction(
        init_fn,
        "KKK",
        (unsigned long long)(uintptr_t)&java_fib_packed,
        (unsigned long long)(uintptr_t)&fib_trace_enter,
        (unsigned long long)(uintptr_t)&fib_trace_exit);
    p_Py_DecRef(init_fn);
    if (!res) {
        p_PyErr_Print();
        abort();
    }
    p_Py_DecRef(res);
}

FibResult py_fib(int32_t n) {
    init_python_fib();
    PyGILState_STATE gstate = p_PyGILState_Ensure();
    PyObject *res = p_PyObject_CallFunction(g_py_fib_fn, "i", (int)n);
    if (!res) {
        p_PyErr_Print();
        p_PyGILState_Release(gstate);
        abort();
    }
    uint64_t bits = (uint64_t)p_PyLong_AsUnsignedLongLong(res);
    p_Py_DecRef(res);
    if (p_PyErr_Occurred()) {
        p_PyErr_Print();
        p_PyGILState_Release(gstate);
        abort();
    }
    p_PyGILState_Release(gstate);
    return fib_unpack(bits);
}
