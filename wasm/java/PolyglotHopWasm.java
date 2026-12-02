public class PolyglotHopWasm {
    // Intercepted by wasm/minijvm.wasm via invokestatic native dispatch.
    public static native void wasmEnter(int langId, long before, long after);
    public static native long wasmNext(long value);
    public static native void wasmExit(int langId, long finalVal);

    // Real JVM bytecode compiled by OpenJDK 21 javac and interpreted by minijvm.wasm!
    public static long javaHop(long x) {
        long after = x * 2L + 29L;
        wasmEnter(8, x, after);
        long result = wasmNext(after);
        wasmExit(8, result);
        return result;
    }
}
