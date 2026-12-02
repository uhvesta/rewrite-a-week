#!/usr/bin/env bash
set -euo pipefail

expected=(
  "hello from C"
  "hello from C++"
  "hello from Rust"
  "hello from Zig"
  "hello from Swift"
  "hello from Go"
  "hello from Python"
  "hello from JavaScript"
  "hello from Java"
)

i=0
for bin in "$@"; do
  if ! out="$("$bin" 2>&1)"; then
    echo "FAIL [$((i + 1))/9] $bin exited non-zero:" >&2
    echo "$out" >&2
    exit 1
  fi
  echo "[$((i + 1))/9] $out"
  if [[ "$out" != *"${expected[$i]}"* ]]; then
    echo "FAIL: expected '${expected[$i]}' in '$out'" >&2
    exit 1
  fi
  i=$((i + 1))
done
echo "All 9 hermetic toolchains verified!"
