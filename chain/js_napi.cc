#include "chain/polyglot_abi.h"

#include <node_api.h>

#include <cstdint>
#include <string>
#include <vector>

namespace {

napi_env g_env = nullptr;
napi_ref g_js_handler_ref = nullptr;

int32_t napi_js_hop(PolyglotCtx *ctx) {
    if (!g_env || !g_js_handler_ref) {
        polyglot_set_error(ctx, "N-API JavaScript handler is not registered");
        return -41;
    }

    napi_handle_scope scope = nullptr;
    napi_open_handle_scope(g_env, &scope);

    napi_value fn = nullptr;
    napi_get_reference_value(g_env, g_js_handler_ref, &fn);

    napi_value global = nullptr;
    napi_get_global(g_env, &global);

    napi_value arg = nullptr;
    napi_create_bigint_uint64(g_env, static_cast<uint64_t>(reinterpret_cast<uintptr_t>(ctx)), &arg);

    napi_value result = nullptr;
    napi_status st = napi_call_function(g_env, global, fn, 1, &arg, &result);
    int32_t rc = 0;
    if (st != napi_ok) {
        bool pending = false;
        napi_is_exception_pending(g_env, &pending);
        if (pending) {
            napi_value exc = nullptr;
            napi_get_and_clear_last_exception(g_env, &exc);
        }
        polyglot_set_error(ctx, "JavaScript hop callback threw an exception");
        rc = -42;
    } else if (result) {
        napi_get_value_int32(g_env, result, &rc);
    }

    napi_close_handle_scope(g_env, scope);
    return rc;
}

PolyglotCtx *unwrap_ctx(napi_env env, napi_value val) {
    uint64_t raw = 0;
    bool lossless = false;
    napi_get_value_bigint_uint64(env, val, &raw, &lossless);
    return reinterpret_cast<PolyglotCtx *>(static_cast<uintptr_t>(raw));
}

napi_value SetJsHandler(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    if (argc < 1) {
        napi_throw_type_error(env, nullptr, "Expected callback function");
        return nullptr;
    }
    if (g_js_handler_ref) {
        napi_delete_reference(env, g_js_handler_ref);
        g_js_handler_ref = nullptr;
    }
    g_env = env;
    napi_create_reference(env, args[0], 1, &g_js_handler_ref);
    polyglot_register_handler(LANG_JAVASCRIPT, napi_js_hop);
    return nullptr;
}

napi_value CtxStep(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    napi_value out = nullptr;
    napi_create_int32(env, polyglot_ctx_step(unwrap_ctx(env, args[0])), &out);
    return out;
}

napi_value CtxDepth(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    napi_value out = nullptr;
    napi_create_int32(env, polyglot_ctx_depth(unwrap_ctx(env, args[0])), &out);
    return out;
}

napi_value CtxGetValue(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    napi_value out = nullptr;
    napi_create_bigint_int64(env, polyglot_ctx_get_value(unwrap_ctx(env, args[0])), &out);
    return out;
}

napi_value CtxSetValue(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int64_t v = 0;
    bool lossless = false;
    napi_get_value_bigint_int64(env, args[1], &v, &lossless);
    polyglot_ctx_set_value(unwrap_ctx(env, args[0]), v);
    return nullptr;
}

napi_value CtxTrace(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    size_t len = 0;
    napi_get_value_string_utf8(env, args[1], nullptr, 0, &len);
    std::string buf(len + 1, '\0');
    napi_get_value_string_utf8(env, args[1], buf.data(), buf.size(), &len);
    polyglot_trace_append(unwrap_ctx(env, args[0]), buf.c_str());
    return nullptr;
}

napi_value CtxNext(napi_env env, napi_callback_info info) {
    size_t argc = 1;
    napi_value args[1];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    int32_t rc = polyglot_next(unwrap_ctx(env, args[0]));
    napi_value out = nullptr;
    napi_create_int32(env, rc, &out);
    return out;
}

napi_value RunChain(napi_env env, napi_callback_info info) {
    size_t argc = 2;
    napi_value args[2];
    napi_get_cb_info(env, info, &argc, args, nullptr, nullptr);
    if (argc < 2) {
        napi_throw_type_error(env, nullptr, "Expected (langIdsArray, initialValueBigInt)");
        return nullptr;
    }

    uint32_t len = 0;
    napi_get_array_length(env, args[0], &len);
    std::vector<int32_t> chain(len);
    for (uint32_t i = 0; i < len; ++i) {
        napi_value elem = nullptr;
        napi_get_element(env, args[0], i, &elem);
        napi_get_value_int32(env, elem, &chain[i]);
    }

    int64_t init_val = 0;
    bool lossless = false;
    napi_get_value_bigint_int64(env, args[1], &init_val, &lossless);

    std::vector<char> trace_buf(65536, '\0');
    char err_buf[512] = {0};
    int64_t out_val = 0;
    int32_t max_depth = 0;

    g_env = env;
    int32_t rc = polyglot_run_chain(
        chain.data(),
        static_cast<int32_t>(chain.size()),
        init_val,
        &out_val,
        &max_depth,
        trace_buf.data(),
        static_cast<int32_t>(trace_buf.size()),
        err_buf,
        static_cast<int32_t>(sizeof(err_buf)));

    napi_value obj = nullptr;
    napi_create_object(env, &obj);

    napi_value v_rc = nullptr;
    napi_value v_val = nullptr;
    napi_value v_depth = nullptr;
    napi_value v_trace = nullptr;
    napi_value v_err = nullptr;
    napi_create_int32(env, rc, &v_rc);
    napi_create_bigint_int64(env, out_val, &v_val);
    napi_create_int32(env, max_depth, &v_depth);
    napi_create_string_utf8(env, trace_buf.data(), NAPI_AUTO_LENGTH, &v_trace);
    napi_create_string_utf8(env, err_buf, NAPI_AUTO_LENGTH, &v_err);

    napi_set_named_property(env, obj, "code", v_rc);
    napi_set_named_property(env, obj, "value", v_val);
    napi_set_named_property(env, obj, "maxDepth", v_depth);
    napi_set_named_property(env, obj, "trace", v_trace);
    napi_set_named_property(env, obj, "error", v_err);
    return obj;
}

napi_value Init(napi_env env, napi_value exports) {
    napi_property_descriptor descs[] = {
        {"setJsHandler", nullptr, SetJsHandler, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxStep", nullptr, CtxStep, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxDepth", nullptr, CtxDepth, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxGetValue", nullptr, CtxGetValue, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxSetValue", nullptr, CtxSetValue, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxTrace", nullptr, CtxTrace, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"ctxNext", nullptr, CtxNext, nullptr, nullptr, nullptr, napi_default, nullptr},
        {"runChain", nullptr, RunChain, nullptr, nullptr, nullptr, napi_default, nullptr},
    };
    napi_define_properties(env, exports, sizeof(descs) / sizeof(descs[0]), descs);
    return exports;
}

}  // namespace

NAPI_MODULE(NODE_GYP_MODULE_NAME, Init)
