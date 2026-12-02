#include "examples/fib/fib_abi.h"

#include <node_api.h>

#include <cstdint>
#include <cstdio>
#include <cstdlib>

namespace {

napi_env g_env = nullptr;
napi_ref g_js_fib_ref = nullptr;

napi_value make_result_obj(napi_env env, FibResult r) {
    napi_value obj = nullptr, v = nullptr, c = nullptr;
    napi_create_object(env, &obj);
    napi_create_int32(env, r.value, &v);
    napi_create_int32(env, r.calls, &c);
    napi_set_named_property(env, obj, "value", v);
    napi_set_named_property(env, obj, "calls", c);
    return obj;
}

napi_value SetJsFib(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    if (g_js_fib_ref) napi_delete_reference(env, g_js_fib_ref);
    g_env = env;
    napi_create_reference(env, args[0], 1, &g_js_fib_ref);
    return nullptr;
}

napi_value CallCFib(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int32_t n = 0;
    napi_get_value_int32(env, args[0], &n);
    g_env = env;
    return make_result_obj(env, c_fib(n));
}

napi_value CallRustFib(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int32_t n = 0;
    napi_get_value_int32(env, args[0], &n);
    return make_result_obj(env, rust_fib(n));
}

napi_value TraceReset(napi_env env, napi_callback_info) {
    (void)env;
    fib_trace_reset();
    return nullptr;
}

napi_value TraceEnter(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int32_t lang = 0, n = 0;
    napi_get_value_int32(env, args[0], &lang);
    napi_get_value_int32(env, args[1], &n);
    fib_trace_enter(lang, n);
    return nullptr;
}

napi_value TraceExit(napi_env env, napi_callback_info info) {
    size_t argc = 3;
    napi_value args[3];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int32_t lang = 0, n = 0, val = 0;
    napi_get_value_int32(env, args[0], &lang);
    napi_get_value_int32(env, args[1], &n);
    napi_get_value_int32(env, args[2], &val);
    fib_trace_exit(lang, n, val);
    return nullptr;
}

napi_value GetStats(napi_env env, napi_callback_info) {
    napi_value obj = nullptr, max_d = nullptr, counts = nullptr, dump = nullptr;
    napi_create_object(env, &obj);
    napi_create_int32(env, fib_trace_max_depth(), &max_d);
    napi_create_array_with_length(env, FIB_LANG_COUNT, &counts);
    for (int32_t i = 0; i < FIB_LANG_COUNT; ++i) {
        napi_value cnt = nullptr;
        napi_create_int32(env, fib_trace_lang_count(i), &cnt);
        napi_set_element(env, counts, static_cast<uint32_t>(i), cnt);
    }
    napi_create_string_utf8(env, fib_trace_dump(), NAPI_AUTO_LENGTH, &dump);
    napi_set_named_property(env, obj, "maxDepth", max_d);
    napi_set_named_property(env, obj, "counts", counts);
    napi_set_named_property(env, obj, "trace", dump);
    return obj;
}

napi_value Init(napi_env env, napi_value exports) {
    napi_property_descriptor descs[] = {
        {"setJsFib", nullptr, SetJsFib, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"cFib", nullptr, CallCFib, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"rustFib", nullptr, CallRustFib, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"traceReset", nullptr, TraceReset, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"traceEnter", nullptr, TraceEnter, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"traceExit", nullptr, TraceExit, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"getStats", nullptr, GetStats, nullptr, nullptr, nullptr, napi_default, nullptr},
    };
    napi_define_properties(env, exports, sizeof(descs) / sizeof(descs[0]), descs);
    return exports;
}

}  // namespace

// 3. Direct C++ -> JavaScript entry point! Called by cpp_fib(n) in cpp_fib.cc.
extern "C" FibResult js_fib(int32_t n) {
    if (!g_env || !g_js_fib_ref) {
        std::fprintf(stderr, "js_fib callback not registered\n");
        std::abort();
    }
    napi_handle_scope scope = nullptr;
    napi_open_handle_scope(g_env, &scope);

    napi_value fn = nullptr, global = nullptr, arg = nullptr, result = nullptr;
    napi_get_reference_value(g_env, g_js_fib_ref, &fn);
    napi_get_global(g_env, &global);
    napi_create_int32(g_env, n, &arg);

    if (napi_call_function(g_env, global, fn, 1, &arg, &result) != napi_ok || !result) {
        std::fprintf(stderr, "js_fib threw a JS exception\n");
        std::abort();
    }
    napi_value v_val = nullptr, v_calls = nullptr;
    napi_get_named_property(g_env, result, "value", &v_val);
    napi_get_named_property(g_env, result, "calls", &v_calls);

    FibResult out{0, 0};
    napi_get_value_int32(g_env, v_val, &out.value);
    napi_get_value_int32(g_env, v_calls, &out.calls);
    napi_close_handle_scope(g_env, scope);
    return out;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
