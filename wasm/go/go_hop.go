//go:build js && wasm

package main

import (
	"strconv"
	"syscall/js"
)

func transform(x int64) int64 {
	return x + 13
}

func main() {
	hop := js.FuncOf(func(this js.Value, args []js.Value) any {
		before, _ := strconv.ParseInt(args[0].String(), 10, 64)
		after := transform(before)
		js.Global().Call("wasmEnterStr", 5, strconv.FormatInt(before, 10), strconv.FormatInt(after, 10))
		resStr := js.Global().Call("wasmNextStr", strconv.FormatInt(after, 10)).String()
		js.Global().Call("wasmExitStr", 5, resStr)
		return resStr
	})
	js.Global().Set("polyglotGoHop", hop)
	if ready := js.Global().Get("onGoHopReady"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}
	select {}
}
