import ctypes
import sys

_NEXT_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_TRACE_TYPE = ctypes.CFUNCTYPE(None, ctypes.c_void_p, ctypes.c_char_p)
_STEP_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_DEPTH_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_GET_VAL_TYPE = ctypes.CFUNCTYPE(ctypes.c_int64, ctypes.c_void_p)
_SET_VAL_TYPE = ctypes.CFUNCTYPE(None, ctypes.c_void_p, ctypes.c_int64)

_next_fn = None
_trace_fn = None
_step_fn = None
_depth_fn = None
_get_val_fn = None
_set_val_fn = None


def init_callbacks(next_addr, trace_addr, step_addr, depth_addr, get_val_addr, set_val_addr):
    global _next_fn, _trace_fn, _step_fn, _depth_fn, _get_val_fn, _set_val_fn
    _next_fn = _NEXT_TYPE(next_addr)
    _trace_fn = _TRACE_TYPE(trace_addr)
    _step_fn = _STEP_TYPE(step_addr)
    _depth_fn = _DEPTH_TYPE(depth_addr)
    _get_val_fn = _GET_VAL_TYPE(get_val_addr)
    _set_val_fn = _SET_VAL_TYPE(set_val_addr)


def py_hop(ctx_ptr: int) -> int:
    before = _get_val_fn(ctx_ptr)
    after = before * 2 + 17
    _set_val_fn(ctx_ptr, after)
    depth = _depth_fn(ctx_ptr)
    step = _step_fn(ctx_ptr)
    ver = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"

    enter_msg = (
        f"[depth={depth} step={step}] ENTER Python (CPython {ver} ctypes): "
        f"{before} -> {after} (x*2+17)"
    )
    _trace_fn(ctx_ptr, enter_msg.encode("utf-8"))

    rc = _next_fn(ctx_ptr)
    if rc != 0:
        return int(rc)

    final_val = _get_val_fn(ctx_ptr)
    exit_msg = f"[depth={depth} step={step}] EXIT  Python (CPython {ver} ctypes): value={final_val}"
    _trace_fn(ctx_ptr, exit_msg.encode("utf-8"))
    return 0
