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
#   minijvm.wasm            JVM bytecode VM compiled to wasm32 by @rules_rust
#   PolyglotHopWasm.class   Real OpenJDK 21 javac bytecode executed on minijvm.wasm
#   c2wasm.wasm             In-browser C-to-WASM compiler compiled by @rules_rust
#   go_hop.wasm             Prebuilt Go hop (GOOS=js GOARCH=wasm) for instant run
#   wasm_exec.js            Go WASM runtime glue matching our pinned Go 1.27.1 SDK
#   compile.wasm.gz         Real Go cmd/compile built for js/wasm
#   link.wasm.gz            Real Go cmd/link built for js/wasm
#   gopkg.bin.gz            Precompiled js/wasm Go stdlib packages (incl. syscall/js)
#   sizes.json              Exact byte sizes for browser download progress bars
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${REPO_ROOT}/docs/playground"
cd "${REPO_ROOT}"

mkdir -p "${OUT}"

BAZEL_FLAGS=()
if [[ "$(uname -s)" == "Darwin" ]]; then
  BAZEL_FLAGS+=(--config=no_xcode)
fi

echo "build-playground: Bazel WASM modules (C, C++, Rust, Zig, Swift, Java, MiniJVM, C2WASM)" >&2
bazel build "${BAZEL_FLAGS[@]}" //wasm:all_wasm_modules

cp -L bazel-bin/wasm/c_hop.wasm "${OUT}/c_hop.wasm"
cp -L bazel-bin/wasm/cpp_hop.wasm "${OUT}/cpp_hop.wasm"
cp -L bazel-bin/wasm/rust_hop.wasm "${OUT}/rust_hop.wasm"
cp -L bazel-bin/wasm/zig_hop.wasm "${OUT}/zig_hop.wasm"
cp -L bazel-bin/wasm/swift_hop.wasm "${OUT}/swift_hop.wasm"
cp -L bazel-bin/wasm/minijvm.wasm "${OUT}/minijvm.wasm"
cp -L bazel-bin/wasm/c2wasm.wasm "${OUT}/c2wasm.wasm"
chmod 644 "${OUT}"/*.wasm

# Extract PolyglotHopWasm.class from the Bazel-built OpenJDK 21 JAR using hermetic Python.
python3 - "bazel-bin/wasm/java/libpolyglot_hop_wasm_jar.jar" "${OUT}/PolyglotHopWasm.class" <<'EOF'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    with open(sys.argv[2], "wb") as f:
        f.write(z.read("PolyglotHopWasm.class"))
EOF

# Hermetic Go from Bazel's @rules_go SDK.
go_cmd() {
  bazel run "${BAZEL_FLAGS[@]}" --ui_event_filters=-info,-stdout,-stderr --noshow_progress @rules_go//go -- "$@"
}

tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT

echo "build-playground: prebuilt Go hop (go_hop.wasm) + wasm_exec.js" >&2
GOOS=js GOARCH=wasm go_cmd build -trimpath -ldflags="-s -w" -o "${OUT}/go_hop.wasm" ./wasm/go/go_hop.go
GOROOT_DIR="$(go_cmd env GOROOT)"
cp "${GOROOT_DIR}/lib/wasm/wasm_exec.js" "${OUT}/wasm_exec.js"
chmod 644 "${OUT}/wasm_exec.js" "${OUT}/go_hop.wasm"

# Packages user-edited Go code in the playground may import.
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
    "minijvm.wasm",
    "c2wasm.wasm",
    "PolyglotHopWasm.class",
    "go_hop.wasm",
    "compile.wasm.gz",
    "link.wasm.gz",
    "gopkg.bin.gz",
]
with open(os.path.join(out, "sizes.json"), "w") as f:
    json.dump({name: os.path.getsize(os.path.join(out, name)) for name in files}, f, indent=2)
    f.write("\n")
EOF

echo "build-playground: done!" >&2
ls -lh "${OUT}"/*.wasm "${OUT}"/*.gz "${OUT}/PolyglotHopWasm.class" "${OUT}/wasm_exec.js" "${OUT}/sizes.json" >&2
