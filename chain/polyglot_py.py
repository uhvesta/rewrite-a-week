import ctypes
import sys
from dataclasses import dataclass


@dataclass(frozen=True)
class IntVal:
    value: int


@dataclass(frozen=True)
class PairVal:
    a: int
    b: int


@dataclass(frozen=True)
class RatioVal:
    num: int
    den: int


PolyglotVal = IntVal | PairVal | RatioVal

_NEXT_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_TRACE_TYPE = ctypes.CFUNCTYPE(None, ctypes.c_void_p, ctypes.c_char_p)
_STEP_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_DEPTH_TYPE = ctypes.CFUNCTYPE(ctypes.c_int32, ctypes.c_void_p)
_GET_TAG_TYPE = ctypes.CFUNCTYPE(ctypes.c_uint32, ctypes.c_void_p)
_GET_PAYLOAD_TYPE = ctypes.CFUNCTYPE(ctypes.c_int64, ctypes.c_void_p)
_SET_TAGGED_TYPE = ctypes.CFUNCTYPE(None, ctypes.c_void_p, ctypes.c_uint32, ctypes.c_int64)

_next_fn = None
_trace_fn = None
_step_fn = None
_depth_fn = None
_get_tag_fn = None
_get_payload_fn = None
_set_tagged_fn = None


def init_callbacks(next_a, trace_a, step_a, depth_a, get_tag_a, get_payload_a, set_tagged_a):
    global _next_fn, _trace_fn, _step_fn, _depth_fn, _get_tag_fn, _get_payload_fn, _set_tagged_fn
    _next_fn = _NEXT_TYPE(next_a)
    _trace_fn = _TRACE_TYPE(trace_a)
    _step_fn = _STEP_TYPE(step_a)
    _depth_fn = _DEPTH_TYPE(depth_a)
    _get_tag_fn = _GET_TAG_TYPE(get_tag_a)
    _get_payload_fn = _GET_PAYLOAD_TYPE(get_payload_a)
    _set_tagged_fn = _SET_TAGGED_TYPE(set_tagged_a)


def _i32(x: int) -> int:
    x &= 0xFFFFFFFF
    return x - 0x100000000 if x & 0x80000000 else x


def _pack_pair(a: int, b: int) -> int:
    u = ((a & 0xFFFFFFFF) << 32) | (b & 0xFFFFFFFF)
    return u - 0x10000000000000000 if u & 0x8000000000000000 else u


def _unpack_pair(raw: int) -> tuple[int, int]:
    u = raw & 0xFFFFFFFFFFFFFFFF
    return _i32(u >> 32), _i32(u & 0xFFFFFFFF)


def _read_val(ctx_ptr: int) -> PolyglotVal:
    tag = _get_tag_fn(ctx_ptr)
    raw = _get_payload_fn(ctx_ptr)
    if tag == 1:
        a, b = _unpack_pair(raw)
        return PairVal(a, b)
    if tag == 2:
        n, d = _unpack_pair(raw)
        return RatioVal(n, d)
    return IntVal(raw)


def _write_val(ctx_ptr: int, val: PolyglotVal) -> None:
    match val:
        case IntVal(v):
            _set_tagged_fn(ctx_ptr, 0, v)
        case PairVal(a, b):
            _set_tagged_fn(ctx_ptr, 1, _pack_pair(a, b))
        case RatioVal(n, d):
            _set_tagged_fn(ctx_ptr, 2, _pack_pair(n, d))


def _show(val: PolyglotVal) -> str:
    match val:
        case IntVal(v):
            return f"Int({v})"
        case PairVal(a, b):
            return f"Pair({a},{b})"
        case RatioVal(n, d):
            return f"Ratio({n}/{d})"


def py_hop(ctx_ptr: int) -> int:
    before = _read_val(ctx_ptr)
    match before:
        case IntVal(v):
            after: PolyglotVal = RatioVal(_i32(v * 2 + 17), 3)
        case PairVal(a, b):
            after = RatioVal(_i32(a + b + 17), 3)
        case RatioVal(n, d):
            after = IntVal(n * 2 + d + 17)

    _write_val(ctx_ptr, after)
    depth = _depth_fn(ctx_ptr)
    step = _step_fn(ctx_ptr)
    ver = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"

    _trace_fn(
        ctx_ptr,
        f"[depth={depth} step={step}] ENTER Python (CPython {ver} match): {_show(before)} -> {_show(after)}".encode(),
    )

    rc = _next_fn(ctx_ptr)
    if rc != 0:
        return int(rc)

    final_val = _read_val(ctx_ptr)
    _trace_fn(
        ctx_ptr,
        f"[depth={depth} step={step}] EXIT  Python (CPython {ver} match): {_show(final_val)}".encode(),
    )
    return 0
