public class PolyglotHop {
    // Registered directly by chain/java_bridge.c via JNI RegisterNatives.
    private static native int nativeStep(long ctxPtr);
    private static native int nativeDepth(long ctxPtr);
    private static native long nativeGetValue(long ctxPtr);
    private static native void nativeSetValue(long ctxPtr, long value);
    private static native void nativeTrace(long ctxPtr, String line);
    private static native int nativeNext(long ctxPtr);

    public static int javaHop(long ctxPtr) {
        long before = nativeGetValue(ctxPtr);
        long after = before * 2L + 29L;
        nativeSetValue(ctxPtr, after);
        int depth = nativeDepth(ctxPtr);
        int step = nativeStep(ctxPtr);
        int feature = Runtime.version().feature();

        nativeTrace(
            ctxPtr,
            "[depth=" + depth + " step=" + step + "] ENTER Java (OpenJDK " + feature
                + " JNI): " + before + " -> " + after + " (x*2+29)"
        );

        int rc = nativeNext(ctxPtr);
        if (rc != 0) {
            return rc;
        }

        long finalVal = nativeGetValue(ctxPtr);
        nativeTrace(
            ctxPtr,
            "[depth=" + depth + " step=" + step + "] EXIT  Java (OpenJDK " + feature
                + " JNI): value=" + finalVal
        );
        return 0;
    }
}
