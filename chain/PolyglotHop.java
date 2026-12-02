public class PolyglotHop {
    // Idiomatic Java 21+ Algebraic Data Type (sealed interface + records + pattern switch).
    public sealed interface PolyglotVal permits IntVal, PairVal, RatioVal {}
    public record IntVal(long value) implements PolyglotVal {
        @Override public String toString() { return "Int(" + value + ")"; }
    }
    public record PairVal(int a, int b) implements PolyglotVal {
        @Override public String toString() { return "Pair(" + a + "," + b + ")"; }
    }
    public record RatioVal(int num, int den) implements PolyglotVal {
        @Override public String toString() { return "Ratio(" + num + "/" + den + ")"; }
    }

    private static native int nativeStep(long ctxPtr);
    private static native int nativeDepth(long ctxPtr);
    private static native int nativeGetTag(long ctxPtr);
    private static native long nativeGetPayload(long ctxPtr);
    private static native void nativeSetTagged(long ctxPtr, int tag, long payload);
    private static native void nativeTrace(long ctxPtr, String line);
    private static native int nativeNext(long ctxPtr);

    private static PolyglotVal readVal(long ctxPtr) {
        int tag = nativeGetTag(ctxPtr);
        long raw = nativeGetPayload(ctxPtr);
        return switch (tag) {
            case 1 -> new PairVal((int) (raw >>> 32), (int) raw);
            case 2 -> new RatioVal((int) (raw >>> 32), (int) raw);
            default -> new IntVal(raw);
        };
    }

    private static void writeVal(long ctxPtr, PolyglotVal val) {
        switch (val) {
            case IntVal(long v) -> nativeSetTagged(ctxPtr, 0, v);
            case PairVal(int a, int b) -> nativeSetTagged(ctxPtr, 1, ((long) a << 32) | (b & 0xFFFFFFFFL));
            case RatioVal(int n, int d) -> nativeSetTagged(ctxPtr, 2, ((long) n << 32) | (d & 0xFFFFFFFFL));
        }
    }

    public static int javaHop(long ctxPtr) {
        PolyglotVal before = readVal(ctxPtr);
        PolyglotVal after = switch (before) {
            case IntVal(long v) -> new IntVal(v * 2L + 29L);
            case PairVal(int a, int b) -> new IntVal((long) a + (long) b + 29L);
            case RatioVal(int n, int d) -> new IntVal((long) n * 2L + (long) d + 29L);
        };
        writeVal(ctxPtr, after);

        int depth = nativeDepth(ctxPtr);
        int step = nativeStep(ctxPtr);
        int feature = Runtime.version().feature();

        nativeTrace(
            ctxPtr,
            "[depth=" + depth + " step=" + step + "] ENTER Java (OpenJDK " + feature
                + " sealed record): " + before + " -> " + after
        );

        int rc = nativeNext(ctxPtr);
        if (rc != 0) {
            return rc;
        }

        PolyglotVal finalVal = readVal(ctxPtr);
        nativeTrace(
            ctxPtr,
            "[depth=" + depth + " step=" + step + "] EXIT  Java (OpenJDK " + feature
                + " sealed record): " + finalVal
        );
        return 0;
    }
}
