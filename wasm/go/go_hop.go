//go:build js && wasm

package main

import (
	"strconv"
	"syscall/js"
)

// Idiomatic Go sealed sum type for PolyglotVal.
type PolyglotVal interface{ isPolyglotVal() }
type IntVal struct{ V int64 }
type PairVal struct{ A, B int32 }
type RatioVal struct{ Num, Den int32 }

func (IntVal) isPolyglotVal()   {}
func (PairVal) isPolyglotVal()  {}
func (RatioVal) isPolyglotVal() {}

func transform(v PolyglotVal) PolyglotVal {
	switch x := v.(type) {
	case IntVal:
		return PairVal{A: int32(x.V + 13), B: 13}
	case PairVal:
		return IntVal{V: int64(x.A) + int64(x.B) + 13}
	case RatioVal:
		return PairVal{A: x.Num + 13, B: x.Den + 13}
	default:
		return v
	}
}

func decode(tag int, pay int64) PolyglotVal {
	u := uint64(pay)
	hi, lo := int32(u>>32), int32(u)
	switch tag {
	case 1:
		return PairVal{A: hi, B: lo}
	case 2:
		return RatioVal{Num: hi, Den: lo}
	default:
		return IntVal{V: pay}
	}
}

func encode(v PolyglotVal) (int, int64) {
	switch x := v.(type) {
	case PairVal:
		return 1, int64((uint64(uint32(x.A)) << 32) | uint64(uint32(x.B)))
	case RatioVal:
		return 2, int64((uint64(uint32(x.Num)) << 32) | uint64(uint32(x.Den)))
	case IntVal:
		return 0, x.V
	default:
		return 0, 0
	}
}

func main() {
	hop := js.FuncOf(func(this js.Value, args []js.Value) any {
		bTag := args[0].Int()
		bPay, _ := strconv.ParseInt(args[1].String(), 10, 64)
		before := decode(bTag, bPay)
		after := transform(before)
		aTag, aPay := encode(after)

		js.Global().Call("wasmEnterTagged", 5, bTag, strconv.FormatInt(bPay, 10), aTag, strconv.FormatInt(aPay, 10))
		resObj := js.Global().Call("wasmNextTagged", aTag, strconv.FormatInt(aPay, 10))
		rTag := resObj.Get("tag").Int()
		rPayStr := resObj.Get("pay").String()
		js.Global().Call("wasmExitTagged", 5, rTag, rPayStr)
		return resObj
	})
	js.Global().Set("polyglotGoHop", hop)
	if ready := js.Global().Get("onGoHopReady"); ready.Type() == js.TypeFunction {
		ready.Invoke()
	}
	select {}
}
