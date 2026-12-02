#include "examples/fib/fib_abi.h"

#include <dlfcn.h>
#include <jni.h>
#include <libgen.h>
#include <limits.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

typedef jint(JNICALL *fn_JNI_CreateJavaVM)(JavaVM **, void **, void *);
typedef jint(JNICALL *fn_JNI_GetCreatedJavaVMs)(JavaVM **, jsize, jsize *);

static void *g_jvm_handle = NULL;
static JavaVM *g_jvm = NULL;
static jclass g_fib_cls = NULL;
static jmethodID g_fib_mid = NULL;

static jlong JNICALL jni_c_fib(JNIEnv *env, jclass cls, jint n) {
    (void)env;
    (void)cls;
    return (jlong)fib_pack(c_fib((int32_t)n));
}

static void JNICALL jni_trace_enter(JNIEnv *env, jclass cls, jint lang_id, jint n) {
    (void)env;
    (void)cls;
    fib_trace_enter((int32_t)lang_id, (int32_t)n);
}

static void JNICALL jni_trace_exit(JNIEnv *env, jclass cls, jint lang_id, jint n, jint val) {
    (void)env;
    (void)cls;
    fib_trace_exit((int32_t)lang_id, (int32_t)n, (int32_t)val);
}

static JNIEnv *ensure_jvm(void) {
    JNIEnv *env = NULL;
    if (g_jvm && g_fib_cls && g_fib_mid) {
        if ((*g_jvm)->GetEnv(g_jvm, (void **)&env, JNI_VERSION_21) == JNI_EDETACHED) {
            (*g_jvm)->AttachCurrentThread(g_jvm, (void **)&env, NULL);
        }
        return env;
    }

    extern void fib_go_preload(void);
    fib_go_preload();

    const char *java_bin = getenv("POLYGLOT_JAVA_BIN");
    if (!java_bin || !java_bin[0]) {
        fprintf(stderr, "POLYGLOT_JAVA_BIN is not set\n");
        abort();
    }
    char resolved[PATH_MAX];
    if (!realpath(java_bin, resolved)) snprintf(resolved, sizeof(resolved), "%s", java_bin);
    char tmp1[PATH_MAX], tmp2[PATH_MAX];
    snprintf(tmp1, sizeof(tmp1), "%s", resolved);
    char *bin_dir = dirname(tmp1);
    snprintf(tmp2, sizeof(tmp2), "%s", bin_dir);
    char *java_home = dirname(tmp2);

    char libjvm_path[PATH_MAX];
#if defined(__APPLE__)
    snprintf(libjvm_path, sizeof(libjvm_path), "%s/lib/server/libjvm.dylib", java_home);
#else
    snprintf(libjvm_path, sizeof(libjvm_path), "%s/lib/server/libjvm.so", java_home);
#endif
    g_jvm_handle = dlopen(libjvm_path, RTLD_NOW | RTLD_LOCAL);
    if (!g_jvm_handle) {
        fprintf(stderr, "dlopen(libjvm) failed at %s: %s\n", libjvm_path, dlerror());
        abort();
    }
    fn_JNI_GetCreatedJavaVMs p_GetVMs = (fn_JNI_GetCreatedJavaVMs)dlsym(g_jvm_handle, "JNI_GetCreatedJavaVMs");
    fn_JNI_CreateJavaVM p_CreateVM = (fn_JNI_CreateJavaVM)dlsym(g_jvm_handle, "JNI_CreateJavaVM");

    jsize n_vms = 0;
    if (p_GetVMs(&g_jvm, 1, &n_vms) == JNI_OK && n_vms > 0 && g_jvm) {
        if ((*g_jvm)->GetEnv(g_jvm, (void **)&env, JNI_VERSION_21) == JNI_EDETACHED) {
            (*g_jvm)->AttachCurrentThread(g_jvm, (void **)&env, NULL);
        }
    } else {
        const char *jar = getenv("POLYGLOT_FIB_JAVA_JAR");
        char cp_opt[PATH_MAX + 32];
        snprintf(cp_opt, sizeof(cp_opt), "-Djava.class.path=%s", jar ? jar : "");
        JavaVMOption options[2];
        options[0].optionString = cp_opt;
        options[1].optionString = "-Xrs";
        JavaVMInitArgs vm_args;
        vm_args.version = JNI_VERSION_21;
        vm_args.nOptions = 2;
        vm_args.options = options;
        vm_args.ignoreUnrecognized = JNI_TRUE;
        if (p_CreateVM(&g_jvm, (void **)&env, &vm_args) != JNI_OK || !env) {
            fprintf(stderr, "JNI_CreateJavaVM failed\n");
            abort();
        }
    }

    jclass local_cls = (*env)->FindClass(env, "JavaFib");
    if (!local_cls) {
        (*env)->ExceptionDescribe(env);
        abort();
    }
    static JNINativeMethod methods[] = {
        {"nativeCFib", "(I)J", (void *)&jni_c_fib},
        {"nativeTraceEnter", "(II)V", (void *)&jni_trace_enter},
        {"nativeTraceExit", "(III)V", (void *)&jni_trace_exit},
    };
    if ((*env)->RegisterNatives(env, local_cls, methods, 3) != 0) {
        (*env)->ExceptionDescribe(env);
        abort();
    }
    g_fib_cls = (jclass)(*env)->NewGlobalRef(env, local_cls);
    (*env)->DeleteLocalRef(env, local_cls);
    g_fib_mid = (*env)->GetStaticMethodID(env, g_fib_cls, "javaFib", "(I)J");
    return env;
}

FibResult java_fib(int32_t n) {
    JNIEnv *env = ensure_jvm();
    jlong bits = (*env)->CallStaticLongMethod(env, g_fib_cls, g_fib_mid, (jint)n);
    if ((*env)->ExceptionCheck(env)) {
        (*env)->ExceptionDescribe(env);
        abort();
    }
    return fib_unpack((uint64_t)bits);
}
