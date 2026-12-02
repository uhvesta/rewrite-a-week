#!/usr/bin/env bash
set -euo pipefail

RUNNER="$1"

echo ">>> Test 1: All 9 languages forward (9 simultaneous FFI stack frames)"
"$RUNNER" --chain=javascript,cpp,rust,zig,swift,go,c,python,java --value=1 --verify

echo ""
echo ">>> Test 2: All 9 languages reverse (Java -> ... -> JavaScript)"
"$RUNNER" --chain=java,python,c,go,swift,zig,rust,cpp,javascript --value=3 --verify

echo ""
echo ">>> Test 3: 18-hop double cycle across ALL 9 runtimes on ONE call stack!"
"$RUNNER" --chain=javascript,c,java,rust,python,zig,go,swift,cpp,java,javascript,python,go,rust,swift,zig,cpp,c --value=2 --verify

echo ""
echo ">>> Test 4: 27-hop triple cycle across ALL 9 runtimes on ONE call stack!"
"$RUNNER" --chain=c,cpp,rust,zig,swift,go,python,javascript,java,java,javascript,python,go,swift,zig,rust,cpp,c,rust,go,java,javascript,python,swift,zig,cpp,c --value=1 --verify

echo ""
echo ">>> Test 5: Complete 9x9 directed FFI matrix (all 81 A -> B transitions)"
"$RUNNER" --all-pairs
