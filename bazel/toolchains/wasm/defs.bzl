"""Hermetic Bazel rules for building WebAssembly (.wasm) modules from C, C++, Swift, Rust, and Zig."""

load("@rules_cc//cc:find_cc_toolchain.bzl", "find_cc_toolchain")

def _find_tool(files, names):
    for f in files.to_list():
        if f.basename in names:
            return f
    fail("Could not find any of {} in toolchain files".format(names))

def _cc_wasm_module_impl(ctx):
    cc_toolchain = find_cc_toolchain(ctx)
    all_files = cc_toolchain.all_files
    is_cpp = ctx.file.src.extension in ("cc", "cpp", "cxx")
    compiler = _find_tool(all_files, ["clang++"] if is_cpp else ["clang"])
    wasm_ld = _find_tool(all_files, ["wasm-ld"])

    obj = ctx.actions.declare_file(ctx.label.name + ".o")
    out = ctx.actions.declare_file(ctx.label.name + ".wasm")

    compile_args = [
        "--target=wasm32-unknown-unknown",
        "-Os",
        "-fno-builtin",
        "-c",
        ctx.file.src.path,
        "-o",
        obj.path,
    ]
    if is_cpp:
        compile_args = ["-fno-exceptions", "-fno-rtti"] + compile_args

    ctx.actions.run(
        executable = compiler,
        arguments = compile_args,
        inputs = depset([ctx.file.src], transitive = [all_files]),
        outputs = [obj],
        mnemonic = "CcWasmCompile",
        progress_message = "Compiling {} to wasm32".format(ctx.file.src.short_path),
    )

    link_args = [
        "--no-entry",
        "--allow-undefined",
        "--strip-all",
    ]
    for exp in ctx.attr.exports:
        link_args.append("--export=" + exp)
    link_args.extend([obj.path, "-o", out.path])

    ctx.actions.run(
        executable = wasm_ld,
        arguments = link_args,
        inputs = depset([obj], transitive = [all_files]),
        outputs = [out],
        mnemonic = "CcWasmLink",
        progress_message = "Linking {}".format(out.short_path),
    )

    return [DefaultInfo(files = depset([out]))]

cc_wasm_module = rule(
    implementation = _cc_wasm_module_impl,
    attrs = {
        "src": attr.label(allow_single_file = [".c", ".cc", ".cpp"], mandatory = True),
        "exports": attr.string_list(mandatory = True),
    },
    toolchains = ["@bazel_tools//tools/cpp:toolchain_type"],
    fragments = ["cpp"],
)

def _swift_wasm_module_impl(ctx):
    cc_toolchain = find_cc_toolchain(ctx)
    cc_files = cc_toolchain.all_files
    wasm_ld = _find_tool(cc_files, ["wasm-ld"])

    swift_tc = ctx.toolchains["@rules_swift//toolchains:toolchain_type"].swift_toolchain
    swift_cfg = [c for c in swift_tc.tool_configs.values() if c.executable and c.executable.basename == "swiftc"][0]
    swiftc = swift_cfg.executable
    swift_inputs = depset(swift_cfg.additional_tools)

    obj = ctx.actions.declare_file(ctx.label.name + ".o")
    out = ctx.actions.declare_file(ctx.label.name + ".wasm")

    swift_args = [
        "-target",
        "wasm32-unknown-none-wasm",
        "-enable-experimental-feature",
        "Embedded",
        "-enable-experimental-feature",
        "Extern",
        "-parse-stdlib",
        "-wmo",
        "-Osize",
        "-c",
        ctx.file.src.path,
        "-o",
        obj.path,
    ]
    if ctx.attr.module_name:
        swift_args = ["-module-name", ctx.attr.module_name] + swift_args

    ctx.actions.run(
        executable = swiftc,
        arguments = swift_args,
        inputs = depset([ctx.file.src, swiftc], transitive = [swift_inputs]),
        outputs = [obj],
        mnemonic = "SwiftWasmCompile",
        progress_message = "Compiling {} (Embedded Swift) to wasm32".format(ctx.file.src.short_path),
    )

    link_args = [
        "--no-entry",
        "--allow-undefined",
        "--strip-all",
    ]
    for exp in ctx.attr.exports:
        link_args.append("--export=" + exp)
    link_args.extend([obj.path, "-o", out.path])

    ctx.actions.run(
        executable = wasm_ld,
        arguments = link_args,
        inputs = depset([obj], transitive = [cc_files]),
        outputs = [out],
        mnemonic = "SwiftWasmLink",
        progress_message = "Linking {}".format(out.short_path),
    )

    return [DefaultInfo(files = depset([out]))]

swift_wasm_module = rule(
    implementation = _swift_wasm_module_impl,
    attrs = {
        "src": attr.label(allow_single_file = [".swift"], mandatory = True),
        "exports": attr.string_list(mandatory = True),
        "module_name": attr.string(default = ""),
    },
    toolchains = [
        "@bazel_tools//tools/cpp:toolchain_type",
        "@rules_swift//toolchains:toolchain_type",
    ],
    fragments = ["cpp"],
)

def _zig_wasm_module_impl(ctx):
    zig_tc = ctx.toolchains["@rules_zig//zig:toolchain_type"].zigtoolchaininfo
    zig_exe = zig_tc.zig_exe.file
    zig_lib = zig_tc.zig_lib.file

    out = ctx.actions.declare_file(ctx.label.name + ".wasm")
    ctx.actions.run_shell(
        command = 'TMP_CACHE="$(mktemp -d)" && trap "rm -rf $TMP_CACHE" EXIT && "$1" build-exe -target wasm32-freestanding -O ReleaseSmall -fno-entry -rdynamic --zig-lib-dir "$2" --cache-dir "$TMP_CACHE" --global-cache-dir "$TMP_CACHE" -femit-bin="$3" "$4"',
        arguments = [
            zig_exe.path,
            zig_lib.path,
            out.path,
            ctx.file.src.path,
        ],
        inputs = depset([ctx.file.src, zig_exe, zig_lib]),
        outputs = [out],
        mnemonic = "ZigWasmBuild",
        progress_message = "Compiling {} to wasm32".format(ctx.file.src.short_path),
    )
    return [DefaultInfo(files = depset([out]))]

zig_wasm_module = rule(
    implementation = _zig_wasm_module_impl,
    attrs = {
        "src": attr.label(allow_single_file = [".zig"], mandatory = True),
    },
    toolchains = ["@rules_zig//zig:toolchain_type"],
)

def _wasm32_transition_impl(settings, attr):
    return {
        "//command_line_option:platforms": "//bazel/platforms:wasm32",
        "//command_line_option:compilation_mode": "opt",
    }

_wasm32_transition = transition(
    implementation = _wasm32_transition_impl,
    inputs = [],
    outputs = [
        "//command_line_option:platforms",
        "//command_line_option:compilation_mode",
    ],
)

def _wasm32_copy_impl(ctx):
    src = ctx.files.target[0]
    out = ctx.actions.declare_file(ctx.attr.out_name)
    ctx.actions.symlink(output = out, target_file = src)
    return [DefaultInfo(files = depset([out]))]

wasm32_artifact = rule(
    implementation = _wasm32_copy_impl,
    attrs = {
        "target": attr.label(cfg = _wasm32_transition, mandatory = True),
        "out_name": attr.string(mandatory = True),
        "_allowlist_function_transition": attr.label(
            default = "@bazel_tools//tools/allowlists/function_transition_allowlist",
        ),
    },
)
