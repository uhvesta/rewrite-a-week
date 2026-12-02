#!/usr/bin/env bash
# Builds all WebAssembly assets for the browser playground (docs/playground/)
# hermetically using Bazel's registered toolchains.
#
# Assets produced in docs/playground/:
#   c_hop.wasm              C hop compiled by hermetic @llvm clang --target=wasm32
#   cpp_hop.wasm            C++ hop compiled by hermetic @llvm clang++ --target=wasm32
#   rust_hop.wasm           Rust hop compiled by hermetic @rules_rust wasm32
#   zig_hop.wasm            Zig hop compiled by hermetic @rules_zig wasm32
#   swift_hop.wasm          Swift hop compiled by hermetic swiftc 6.4.2 Embedded WASM
#   go_hop.wasm             Prebuilt Go hop (GOOS=js GOARCH=wasm) for instant run
#   wasm_exec.js            Go WASM runtime glue matching our pinned Go 1.27.1 SDK
#   compile.wasm.gz         Real Go cmd/compile built for js/wasm
#   link.wasm.gz            Real Go cmd/link built for js/wasm
#   gopkg.bin.gz            Precompiled js/wasm Go stdlib packages (incl. syscall/js)
#   sizes.json              Exact byte sizes for browser download progress bars
#
# Real C/C++ compiler (@yowasp/clang LLVM 22), real CPython (Pyodide), and real
# OpenJDK 27 (uhvesta/browser-jvm) load on demand in the browser.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${REPO_ROOT}/docs/playground"
cd "${REPO_ROOT}"

mkdir -p "${OUT}"

BAZEL_FLAGS=()
if [[ "$(uname -s)" == "Darwin" ]]; then
  BAZEL_FLAGS+=(--config=no_xcode)
fi

echo "build-playground: Bazel WASM modules (C, C++, Rust, Zig, Swift)" >&2
bazel build "${BAZEL_FLAGS[@]}" //wasm:all_wasm_modules

for m in c_hop cpp_hop rust_hop zig_hop swift_hop c_fib cpp_fib rust_fib zig_fib swift_fib; do
  cp -L "bazel-bin/wasm/${m}.wasm" "${OUT}/${m}.wasm"
done
chmod 644 "${OUT}"/*.wasm

# Hermetic Go from Bazel's @rules_go SDK.
go_cmd() {
  bazel run "${BAZEL_FLAGS[@]}" --ui_event_filters=-info,-stdout,-stderr --noshow_progress @rules_go//go -- "$@"
}

tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT

echo "build-playground: prebuilt Go modules (go_hop.wasm + go_fib.wasm) + wasm_exec.js" >&2
GOOS=js GOARCH=wasm go_cmd build -trimpath -ldflags="-s -w" -o "${OUT}/go_hop.wasm" ./wasm/go/go_hop.go
GOOS=js GOARCH=wasm go_cmd build -trimpath -ldflags="-s -w" -o "${OUT}/go_fib.wasm" ./wasm/go/go_fib.go
GOROOT_DIR="$(go_cmd env GOROOT)"
cp "${GOROOT_DIR}/lib/wasm/wasm_exec.js" "${OUT}/wasm_exec.js"
chmod 644 "${OUT}/wasm_exec.js" "${OUT}/go_hop.wasm" "${OUT}/go_fib.wasm"

PACKAGES=(
  errors fmt math sort strconv strings syscall/js
)

echo "build-playground: Go toolchain in WebAssembly (cmd/compile + cmd/link + stdlib)" >&2
GOOS=js GOARCH=wasm go_cmd build -trimpath -ldflags="-s -w" -o "${tmp}/compile.wasm" cmd/compile
GOOS=js GOARCH=wasm go_cmd build -trimpath -ldflags="-s -w" -o "${tmp}/link.wasm" cmd/link
GOOS=js GOARCH=wasm go_cmd list -deps -export -f '{{if .Export}}{{.ImportPath}}={{.Export}}{{end}}' \
  "${PACKAGES[@]}" >"${tmp}/js.txt"

python3 - "${tmp}/js.txt" "${tmp}/gopkg.bin" <<'EOF'
import json, struct, sys
items = [line.strip().split("=", 1) for line in open(sys.argv[1]) if line.strip()]
blobs = [open(path, "rb").read() for _, path in items]
header = json.dumps([[ip, len(b)] for (ip, _), b in zip(items, blobs)], separators=(",", ":")).encode()
with open(sys.argv[2], "wb") as f:
    f.write(struct.pack("<I", len(header)))
    f.write(header)
    for b in blobs:
        f.write(b)
EOF

for f in compile.wasm link.wasm gopkg.bin; do
  gzip -9 -n -c "${tmp}/${f}" >"${OUT}/${f}.gz"
done

python3 - "${OUT}" <<'EOF'
import json, os, sys
out = sys.argv[1]
files = [
    "c_hop.wasm",
    "cpp_hop.wasm",
    "rust_hop.wasm",
    "zig_hop.wasm",
    "swift_hop.wasm",
    "go_hop.wasm",
    "c_fib.wasm",
    "cpp_fib.wasm",
    "rust_fib.wasm",
    "zig_fib.wasm",
    "swift_fib.wasm",
    "go_fib.wasm",
    "compile.wasm.gz",
    "link.wasm.gz",
    "gopkg.bin.gz",
]
with open(os.path.join(out, "sizes.json"), "w") as f:
    json.dump({name: os.path.getsize(os.path.join(out, name)) for name in files}, f, indent=2)
    f.write("\n")

repo_root = os.path.dirname(os.path.dirname(out))
repo_files = [
    "examples/fib/fib_abi.h",
    "examples/fib/fib_trace.rs",
    "examples/fib/js_napi.cc",
    "examples/fib/go_bridge.c",
    "examples/fib/py_bridge.c",
    "examples/fib/java_bridge.c",
    "examples/fib/BUILD.bazel",
    "examples/fib/go/BUILD.bazel",
    "chain/polyglot_abi.h",
    "chain/dispatcher.rs",
    "chain/js_napi.cc",
    "chain/go_bridge.c",
    "chain/python_bridge.c",
    "chain/java_bridge.c",
    "chain/BUILD.bazel",
    "chain/go/BUILD.bazel",
]
bundled = {}
for rel in repo_files:
    full = os.path.join(repo_root, rel)
    if os.path.exists(full):
        with open(full, "r", encoding="utf-8") as src_f:
            bundled[rel] = src_f.read()
with open(os.path.join(out, "repo_files.json"), "w", encoding="utf-8") as f:
    json.dump(bundled, f)

# Bundle the entire real repo source tree for the standalone Remote IDE (docs/ide/workspace.json).
ide_out = os.path.join(repo_root, "docs", "ide")
os.makedirs(ide_out, exist_ok=True)
ide_roots = ["examples", "chain", "wasm", "bazel"]
ide_top_files = ["MODULE.bazel", ".bazelrc"]
workspace = {}
for rel in ide_top_files:
    full = os.path.join(repo_root, rel)
    if os.path.isfile(full):
        with open(full, "r", encoding="utf-8", errors="replace") as src_f:
            workspace[rel] = src_f.read()
for root_dir in ide_roots:
    abs_root = os.path.join(repo_root, root_dir)
    if not os.path.isdir(abs_root):
        continue
    for dirpath, dirnames, filenames in os.walk(abs_root):
        dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d != "__pycache__")
        for fn in sorted(filenames):
            if fn.endswith((".wasm", ".gz", ".class", ".o", ".a", ".so", ".dylib")):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, repo_root).replace(os.sep, "/")
            with open(full, "r", encoding="utf-8", errors="replace") as src_f:
                workspace[rel] = src_f.read()
with open(os.path.join(ide_out, "workspace.json"), "w", encoding="utf-8") as f:
    json.dump(workspace, f, sort_keys=True)
print(f"build-playground: bundled {len(workspace)} real repo files into docs/ide/workspace.json", file=sys.stderr)
EOF

echo "build-playground: done!" >&2
ls -lh "${OUT}"/*.wasm "${OUT}"/*.gz "${OUT}/wasm_exec.js" "${OUT}/sizes.json" >&2
