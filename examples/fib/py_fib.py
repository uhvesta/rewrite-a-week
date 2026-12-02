"""8. Python -> directly calls Java (java_fib via JNI!)."""

import ctypes
from dataclasses import dataclass

_JAVA_FIB_FN = ctypes.CFUNCTYPE(ctypes.c_uint64, ctypes.c_int32)
_ENTER_FN = ctypes.CFUNCTYPE(None, ctypes.c_int32, ctypes.c_int32)
_EXIT_FN = ctypes.CFUNCTYPE(None, ctypes.c_int32, ctypes.c_int32, ctypes.c_int32)

_java_fib_raw = None
_trace_enter = None
_trace_exit = None


@dataclass(frozen=True)
class FibResult:
    value: int
    calls: int

    def pack(self) -> int:
        return ((self.calls & 0xFFFFFFFF) << 32) | (self.value & 0xFFFFFFFF)

    @staticmethod
    def unpack(bits: int) -> "FibResult":
        val = bits & 0xFFFFFFFF
        if val >= 0x80000000:
            val -= 0x100000000
        calls = (bits >> 32) & 0xFFFFFFFF
        return FibResult(val, calls)


def init_callbacks(java_fib_addr: int, enter_addr: int, exit_addr: int) -> None:
    global _java_fib_raw, _trace_enter, _trace_exit
    _java_fib_raw = _JAVA_FIB_FN(java_fib_addr)
    _trace_enter = _ENTER_FN(enter_addr)
    _trace_exit = _EXIT_FN(exit_addr)


def java_fib(n: int) -> FibResult:
    return FibResult.unpack(_java_fib_raw(n))


def py_fib(n: int) -> int:
    _trace_enter(7, n)
    if n <= 1:
        res = FibResult(n, 1)
    else:
        a = java_fib(n - 1)
        b = java_fib(n - 2)
        res = FibResult(a.value + b.value, a.calls + b.calls + 1)
    _trace_exit(7, n, res.value)
    return res.pack()
