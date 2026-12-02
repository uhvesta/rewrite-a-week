// 9. Java -> directly calls C (c_fib via JNI), closing the 9-language mutual recursion ring!
public final class JavaFib {
    public record FibResult(int value, int calls) {
        public long pack() {
            return (((long) calls & 0xFFFFFFFFL) << 32) | ((long) value & 0xFFFFFFFFL);
        }

        public static FibResult unpack(long bits) {
            return new FibResult((int) bits, (int) (bits >>> 32));
        }
    }

    private static native long nativeCFib(int n);
    private static native void nativeTraceEnter(int langId, int n);
    private static native void nativeTraceExit(int langId, int n, int value);

    public static FibResult cFib(int n) {
        return FibResult.unpack(nativeCFib(n));
    }

    public static long javaFib(int n) {
        nativeTraceEnter(8, n);
        FibResult res;
        if (n <= 1) {
            res = new FibResult(n, 1);
        } else {
            FibResult a = cFib(n - 1);
            FibResult b = cFib(n - 2);
            res = new FibResult(a.value() + b.value(), a.calls() + b.calls() + 1);
        }
        nativeTraceExit(8, n, res.value());
        return res.pack();
    }
}
