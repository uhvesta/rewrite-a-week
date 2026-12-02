# 8. Python (CPython WebAssembly / Pyodide) -> called BY Go (wasm/go/go_fib.go), directly calls Java (wasm/JavaFib.java)!
# Live-editable in the Remote IDE.
# Available from host bridge: @dataclass class FibResult(value: int, calls: int) and java_fib(n) -> FibResult
def py_fib(n: int) -> FibResult:
    if n <= 1:
        return FibResult(n, 1)
    a = java_fib(n - 1)
    b = java_fib(n - 2)
    return FibResult(a.value + b.value, a.calls + b.calls + 1)
