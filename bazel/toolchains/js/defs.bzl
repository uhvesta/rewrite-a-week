"""Hermetic JavaScript (Node.js) binary and N-API C/C++ header rules."""

load("@rules_cc//cc/common:cc_common.bzl", "cc_common")
load("@rules_cc//cc/common:cc_info.bzl", "CcInfo")
load("@rules_java//java/common:java_common.bzl", "java_common")

def _node_api_headers_impl(ctx):
    node = ctx.toolchains["@rules_nodejs//nodejs:toolchain_type"].nodeinfo
    napi_headers = []
    include_dir = None
    for f in node.npm_files:
        if f.basename in ("node_api.h", "node_api_types.h", "js_native_api.h", "js_native_api_types.h"):
            napi_headers.append(f)
            if f.basename == "node_api.h":
                include_dir = f.dirname
    if not include_dir:
        fail("Could not locate node_api.h in Node.js toolchain npm_files")

    compilation_context = cc_common.create_compilation_context(
        headers = depset(napi_headers),
        includes = depset([include_dir]),
    )
    return [
        DefaultInfo(files = depset(napi_headers)),
        CcInfo(compilation_context = compilation_context),
    ]

node_api_headers = rule(
    implementation = _node_api_headers_impl,
    toolchains = ["@rules_nodejs//nodejs:toolchain_type"],
)

def _js_binary_impl(ctx):
    node = ctx.toolchains["@rules_nodejs//nodejs:toolchain_type"].nodeinfo
    node_files = node.tool_files
    node_exe = None
    for f in node_files:
        if f.path == node.target_tool_path or f.basename == "node":
            node_exe = f
            break
    if not node_exe:
        fail("Could not find node executable in nodeinfo.tool_files")

    extra_runfiles = []
    env_lines = []
    if ctx.attr.include_python_runtime:
        py_rt = ctx.toolchains["@rules_python//python:toolchain_type"].py3_runtime
        extra_runfiles.append(py_rt.files)
        env_lines.append('export POLYGLOT_PYTHON_BIN="${ROOT}/' + py_rt.interpreter.short_path + '"')
    if ctx.attr.include_java_runtime:
        java_rt = ctx.attr._java_runtime[java_common.JavaRuntimeInfo]
        extra_runfiles.append(java_rt.files)
        env_lines.append('export POLYGLOT_JAVA_BIN="${ROOT}/' + java_rt.java_executable_runfiles_path + '"')

    for k, v in ctx.attr.env.items():
        env_lines.append('export {k}="{v}"'.format(k = k, v = ctx.expand_location(v, ctx.attr.data)))

    swift_lib_dirs = {}
    for f in ctx.files.data:
        if f.basename == "libswiftCore.so":
            d = f.short_path.rsplit("/", 1)[0]
            swift_lib_dirs[d] = True
    if swift_lib_dirs:
        dirs = ":".join(['"${ROOT}/' + d + '"' for d in sorted(swift_lib_dirs.keys())])
        env_lines.append('export LD_LIBRARY_PATH=' + dirs + '${LD_LIBRARY_PATH:+:${LD_LIBRARY_PATH}}')

    launcher = ctx.actions.declare_file(ctx.label.name + ".sh")
    ctx.actions.write(
        output = launcher,
        content = """#!/usr/bin/env bash
set -euo pipefail
if [[ -n "${{RUNFILES_DIR:-}}" ]]; then
  ROOT="${{RUNFILES_DIR}}/_main"
elif [[ -d "$0.runfiles/_main" ]]; then
  ROOT="$0.runfiles/_main"
else
  ROOT="$(cd "$(dirname "$0")" && pwd)"
fi
export POLYGLOT_RUNFILES_ROOT="${{ROOT}}"
{env_block}
exec "${{ROOT}}/{node_short}" "${{ROOT}}/{entry}" "$@"
""".format(
            env_block = "\n".join(env_lines),
            node_short = node_exe.short_path,
            entry = ctx.file.entry_point.short_path,
        ),
        is_executable = True,
    )

    runfiles = ctx.runfiles(
        files = [ctx.file.entry_point] + ctx.files.data + node_files,
        transitive_files = depset(transitive = extra_runfiles),
    )
    for d in ctx.attr.data:
        runfiles = runfiles.merge(d[DefaultInfo].default_runfiles)

    return [DefaultInfo(
        executable = launcher,
        runfiles = runfiles,
    )]

js_binary = rule(
    implementation = _js_binary_impl,
    attrs = {
        "entry_point": attr.label(
            allow_single_file = [".js", ".mjs", ".cjs"],
            mandatory = True,
        ),
        "data": attr.label_list(allow_files = True),
        "env": attr.string_dict(),
        "include_python_runtime": attr.bool(default = False),
        "include_java_runtime": attr.bool(default = False),
        "_java_runtime": attr.label(default = "@rules_java//toolchains:current_java_runtime"),
    },
    executable = True,
    toolchains = [
        "@rules_nodejs//nodejs:toolchain_type",
        "@rules_python//python:toolchain_type",
    ],
)
