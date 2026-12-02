package main

/*
#include <stdint.h>
typedef uint64_t (*py_fib_packed_fn)(int32_t);
typedef void (*trace_enter_fn)(int32_t, int32_t);
typedef void (*trace_exit_fn)(int32_t, int32_t, int32_t);

static py_fib_packed_fn g_py_fib = 0;
static trace_enter_fn g_enter = 0;
static trace_exit_fn g_exit = 0;

static void set_go_fib_cbs(py_fib_packed_fn py_fn, trace_enter_fn en, trace_exit_fn ex) {
    g_py_fib = py_fn;
    g_enter = en;
    g_exit = ex;
}
static uint64_t call_py_fib(int32_t n) { return g_py_fib(n); }
static void call_enter(int32_t lang, int32_t n) { g_enter(lang, n); }
static void call_exit(int32_t lang, int32_t n, int32_t v) { g_exit(lang, n, v); }
*/
import "C"

type FibResult struct {
	Value int32
	Calls int32
}

func packResult(r FibResult) C.uint64_t {
	return (C.uint64_t(uint32(r.Calls)) << 32) | C.uint64_t(uint32(r.Value))
}

func unpackResult(bits C.uint64_t) FibResult {
	return FibResult{
		Value: int32(uint32(bits & 0xFFFFFFFF)),
		Calls: int32(uint32(bits >> 32)),
	}
}

//export go_fib_init
func go_fib_init(pyFn C.py_fib_packed_fn, en C.trace_enter_fn, ex C.trace_exit_fn) {
	C.set_go_fib_cbs(pyFn, en, ex)
}

// 7. Go -> directly calls Python (py_fib)
//export go_fib_packed
func go_fib_packed(n C.int32_t) C.uint64_t {
	C.call_enter(6, n)
	var res FibResult
	if n <= 1 {
		res = FibResult{Value: int32(n), Calls: 1}
	} else {
		a := unpackResult(C.call_py_fib(n - 1))
		b := unpackResult(C.call_py_fib(n - 2))
		res = FibResult{Value: a.Value + b.Value, Calls: a.Calls + b.Calls + 1}
	}
	C.call_exit(6, n, C.int32_t(res.Value))
	return packResult(res)
}

func main() {}
