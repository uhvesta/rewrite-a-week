//go:build js && wasm

package main

import "syscall/js"

type FibResult struct {
	Value int
	Calls int
}

func goFib(n int) FibResult {
	js.Global().Call("wasmFibEnter", 6, n)
	var res FibResult
	if n <= 1 {
		res = FibResult{Value: n, Calls: 1}
	} else {
		aObj := js.Global().Call("wasmPyFib", n-1)
		bObj := js.Global().Call("wasmPyFib", n-2)
		res = FibResult{
			Value: aObj.Get("value").Int() + bObj.Get("value").Int(),
			Calls: aObj.Get("calls").Int() + bObj.Get("calls").Int() + 1,
		}
	}
	js.Global().Call("wasmFibExit", 6, n, res.Value)
	return res
}

func main() {
	fn := js.FuncOf(func(this js.Value, args []js.Value) any {
		res := goFib(args[0].Int())
		return map[string]any{"value": res.Value, "calls": res.Calls}
	})
	js.Global().Set("polyglotGoFib", fn)
	if ready := js.Global().Get("onGoFibReady"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}
	select {}
}
