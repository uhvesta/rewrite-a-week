#include "chain/polyglot_abi.h"

#include <dlfcn.h>
#include <jni.h>
#include <libgen.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef jint(JNICALL *fn_JNI_CreateJavaVM)(JavaVM **, void **, void *);
typedef jint(JNICALL *fn_JNI_GetCreatedJavaVMs)(JavaVM **, jsize, jsize *);

static void *g_jvm_handle = NULL;
static JavaVM *g_jvm = NULL;
static jclass g_hop_class = NULL;
static jmethodID g_hop_method = NULL;

static jint JNICALL jni_native_step(JNIEnv *env, jclass cls, jlong ctx_ptr) {
    (void)env;
    (void)cls;
    return polyglot_ctx_step((const PolyglotCtx *)(uintptr_t)ctx_ptr);
}

static jint JNICALL jni_native_depth(JNIEnv *env, jclass cls, jlong ctx_ptr) {
    (void)env;
    (void)cls;
    return polyglot_ctx_depth((const PolyglotCtx *)(uintptr_t)ctx_ptr);
}

static jint JNICALL jni_native_get_tag(JNIEnv *env, jclass cls, jlong ctx_ptr) {
    (void)env;
    (void)cls;
    return (jint)polyglot_ctx_get_tag((const PolyglotCtx *)(uintptr_t)ctx_ptr);
}

static jlong JNICALL jni_native_get_payload(JNIEnv *env, jclass cls, jlong ctx_ptr) {
    (void)env;
    (void)cls;
    return (jlong)polyglot_ctx_get_raw_payload((const PolyglotCtx *)(uintptr_t)ctx_ptr);
}

static void JNICALL jni_native_set_tagged(JNIEnv *env, jclass cls, jlong ctx_ptr, jint tag, jlong payload) {
    (void)env;
    (void)cls;
    polyglot_ctx_set_tagged((PolyglotCtx *)(uintptr_t)ctx_ptr, (uint32_t)tag, (int64_t)payload);
}

static void JNICALL jni_native_trace(JNIEnv *env, jclass cls, jlong ctx_ptr, jstring line) {
    (void)cls;
    const char *utf = (*env)->GetStringUTFChars(env, line, NULL);
    if (utf) {
        polyglot_trace_append((PolyglotCtx *)(uintptr_t)ctx_ptr, utf);
        (*env)->ReleaseStringUTFChars(env, line, utf);
    }
}

static jint JNICALL jni_native_next(JNIEnv *env, jclass cls, jlong ctx_ptr) {
    (void)env;
    (void)cls;
    return (jint)polyglot_next((PolyglotCtx *)(uintptr_t)ctx_ptr);
}

static int resolve_libjvm_path(char *lib_out, size_t cap) {
    const char *java_bin = getenv("POLYGLOT_JAVA_BIN");
    if (!java_bin || !java_bin[0]) return -1;

    char resolved[PATH_MAX];
    if (!realpath(java_bin, resolved)) {
        snprintf(resolved, sizeof(resolved), "%s", java_bin);
    }
    // java_bin is <JAVA_HOME>/bin/java
    char tmp1[PATH_MAX];
    snprintf(tmp1, sizeof(tmp1), "%s", resolved);
    char *bin_dir = dirname(tmp1);
    char tmp2[PATH_MAX];
    snprintf(tmp2, sizeof(tmp2), "%s", bin_dir);
    char *java_home = dirname(tmp2);

#if defined(__APPLE__)
    snprintf(lib_out, cap, "%s/lib/server/libjvm.dylib", java_home);
#else
    snprintf(lib_out, cap, "%s/lib/server/libjvm.so", java_home);
#endif
    return 0;
}

static int init_jvm(PolyglotCtx *ctx, JNIEnv **env_out) {
    if (g_jvm && g_hop_class && g_hop_method) {
        jint rc = (*g_jvm)->GetEnv(g_jvm, (void **)env_out, JNI_VERSION_21);
        if (rc == JNI_EDETACHED) {
            rc = (*g_jvm)->AttachCurrentThread(g_jvm, (void **)env_out, NULL);
        }
        return rc == JNI_OK ? 0 : -30;
    }

    // Ensure Go's c-shared runtime installs its signal handlers BEFORE HotSpot
    // initializes its Mach/signal handlers, so JVM <-> Go re-entry is clean.
    extern void go_preload_runtime(void);
    go_preload_runtime();

    char libjvm_path[PATH_MAX];
    if (resolve_libjvm_path(libjvm_path, sizeof(libjvm_path)) != 0) {
        polyglot_set_error(ctx, "POLYGLOT_JAVA_BIN is not set");
        return -31;
    }

    g_jvm_handle = dlopen(libjvm_path, RTLD_NOW | RTLD_LOCAL);
    if (!g_jvm_handle) {
        char err[512];
        snprintf(err, sizeof(err), "dlopen(libjvm) failed at %s: %s", libjvm_path, dlerror());
        polyglot_set_error(ctx, err);
        return -32;
    }

    fn_JNI_GetCreatedJavaVMs p_GetVMs =
        (fn_JNI_GetCreatedJavaVMs)dlsym(g_jvm_handle, "JNI_GetCreatedJavaVMs");
    fn_JNI_CreateJavaVM p_CreateVM =
        (fn_JNI_CreateJavaVM)dlsym(g_jvm_handle, "JNI_CreateJavaVM");
    if (!p_GetVMs || !p_CreateVM) {
        polyglot_set_error(ctx, "dlsym failed for JNI_CreateJavaVM / JNI_GetCreatedJavaVMs");
        return -33;
    }

    JNIEnv *env = NULL;
    jsize n_vms = 0;
    if (p_GetVMs(&g_jvm, 1, &n_vms) == JNI_OK && n_vms > 0 && g_jvm != NULL) {
        if ((*g_jvm)->GetEnv(g_jvm, (void **)&env, JNI_VERSION_21) == JNI_EDETACHED) {
            (*g_jvm)->AttachCurrentThread(g_jvm, (void **)&env, NULL);
        }
    } else {
        const char *jar_path = getenv("POLYGLOT_JAVA_JAR");
        if (!jar_path || !jar_path[0]) {
            polyglot_set_error(ctx, "POLYGLOT_JAVA_JAR is not set");
            return -34;
        }
        char cp_opt[PATH_MAX + 32];
        snprintf(cp_opt, sizeof(cp_opt), "-Djava.class.path=%s", jar_path);

        JavaVMOption options[2];
        options[0].optionString = cp_opt;
        options[1].optionString = "-Xrs";  // Don't hijack signals from Go/Node/Python runtimes.

        JavaVMInitArgs vm_args;
        vm_args.version = JNI_VERSION_21;
        vm_args.nOptions = 2;
        vm_args.options = options;
        vm_args.ignoreUnrecognized = JNI_TRUE;

        jint rc = p_CreateVM(&g_jvm, (void **)&env, &vm_args);
        if (rc != JNI_OK || !env) {
            char err[256];
            snprintf(err, sizeof(err), "JNI_CreateJavaVM failed with code %d", (int)rc);
            polyglot_set_error(ctx, err);
            return -35;
        }
    }

    jclass local_cls = (*env)->FindClass(env, "PolyglotHop");
    if (!local_cls) {
        (*env)->ExceptionDescribe(env);
        (*env)->ExceptionClear(env);
        polyglot_set_error(ctx, "JNI FindClass(PolyglotHop) failed");
        return -36;
    }

    static JNINativeMethod methods[] = {
        {"nativeStep", "(J)I", (void *)&jni_native_step},
        {"nativeDepth", "(J)I", (void *)&jni_native_depth},
        {"nativeGetTag", "(J)I", (void *)&jni_native_get_tag},
        {"nativeGetPayload", "(J)J", (void *)&jni_native_get_payload},
        {"nativeSetTagged", "(JIJ)V", (void *)&jni_native_set_tagged},
        {"nativeTrace", "(JLjava/lang/String;)V", (void *)&jni_native_trace},
        {"nativeNext", "(J)I", (void *)&jni_native_next},
    };
    if ((*env)->RegisterNatives(env, local_cls, methods, (jint)(sizeof(methods) / sizeof(methods[0]))) != 0) {
        (*env)->ExceptionDescribe(env);
        (*env)->ExceptionClear(env);
        polyglot_set_error(ctx, "JNI RegisterNatives(PolyglotHop) failed");
        return -37;
    }

    g_hop_class = (jclass)(*env)->NewGlobalRef(env, local_cls);
    (*env)->DeleteLocalRef(env, local_cls);
    g_hop_method = (*env)->GetStaticMethodID(env, g_hop_class, "javaHop", "(J)I");
    if (!g_hop_method) {
        polyglot_set_error(ctx, "JNI GetStaticMethodID(javaHop) failed");
        return -38;
    }

    *env_out = env;
    return 0;
}

int32_t java_hop_bridge(PolyglotCtx *ctx) {
    JNIEnv *env = NULL;
    int rc = init_jvm(ctx, &env);
    if (rc != 0) return rc;

    jint jrc = (*env)->CallStaticIntMethod(
        env, g_hop_class, g_hop_method, (jlong)(uintptr_t)ctx);
    if ((*env)->ExceptionCheck(env)) {
        (*env)->ExceptionDescribe(env);
        (*env)->ExceptionClear(env);
        polyglot_set_error(ctx, "PolyglotHop.javaHop threw a Java exception");
        return -39;
    }
    return (int32_t)jrc;
}
