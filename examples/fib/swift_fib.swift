import FibAbi

private enum FibStep {
    case base(Int32)
    case sum(FibResult, FibResult)

    func resolve() -> FibResult {
        switch self {
        case let .base(v):
            return FibResult(value: v, calls: 1)
        case let .sum(a, b):
            return FibResult(value: a.value + b.value, calls: a.calls + b.calls + 1)
        }
    }
}

// 6. Swift -> directly calls Go (go_fib)
@_cdecl("swift_fib")
public func swiftFib(_ n: Int32) -> FibResult {
    fib_trace_enter(5, n)
    let step: FibStep = (n <= 1)
        ? .base(n)
        : .sum(go_fib(n - 1), go_fib(n - 2))
    let res = step.resolve()
    fib_trace_exit(5, n, res.value)
    return res
}
