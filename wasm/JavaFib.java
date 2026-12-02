// 9. Java (OpenJDK 27 HotSpot Zero VM in WebAssembly) -> directly calls C (wasm/c_fib.c), closing the 9-language ring!
// Live-editable in the Remote IDE — compiled with real OpenJDK 27 javac in WebAssembly.
public final class JavaFib {
    public record FibResult(int value, int calls) {}

    public static FibResult fib(int n) throws Exception {
        if (n <= 1) {
            return new FibResult(n, 1);
        }
        FibResult a = PolyglotDriver.callCFib(n - 1);
        FibResult b = PolyglotDriver.callCFib(n - 2);
        return new FibResult(a.value() + b.value(), a.calls() + b.calls() + 1);
    }
}
