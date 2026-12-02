#![no_std]

#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    loop {}
}

#[derive(Copy, Clone)]
enum PolyglotVal {
    Int(i64),
    Pair(i32, i32),
    Ratio(i32, i32),
}

impl PolyglotVal {
    fn decode(tag: i32, pay: i64) -> Self {
        let u = pay as u64;
        let hi = (u >> 32) as i32;
        let lo = (u & 0xffff_ffff) as i32;
        match tag {
            1 => PolyglotVal::Pair(hi, lo),
            2 => PolyglotVal::Ratio(hi, lo),
            _ => PolyglotVal::Int(pay),
        }
    }

    fn encode(self) -> (i32, i64) {
        match self {
            PolyglotVal::Int(v) => (0, v),
            PolyglotVal::Pair(a, b) => (1, (((a as u32 as u64) << 32) | (b as u32 as u64)) as i64),
            PolyglotVal::Ratio(n, d) => (2, (((n as u32 as u64) << 32) | (d as u32 as u64)) as i64),
        }
    }
}

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn wasm_enter(lang_id: i32, b_tag: i32, b_pay: i64, a_tag: i32, a_pay: i64);
    fn wasm_next(tag: i32, pay: i64) -> i64;
    fn wasm_res_tag() -> i32;
    fn wasm_set_ret_tag(tag: i32);
    fn wasm_exit(lang_id: i32, f_tag: i32, f_pay: i64);
}

#[unsafe(no_mangle)]
pub extern "C" fn rust_hop(tag: i32, pay: i64) -> i64 {
    let before = PolyglotVal::decode(tag, pay);
    let after = match before {
        PolyglotVal::Int(v) => PolyglotVal::Ratio((v as i32).wrapping_mul(3).wrapping_sub(2), 2),
        PolyglotVal::Pair(a, b) => PolyglotVal::Ratio(a.wrapping_mul(3).wrapping_sub(2), b.wrapping_add(1)),
        PolyglotVal::Ratio(n, d) => PolyglotVal::Int((n as i64).wrapping_mul(3).wrapping_sub(d as i64)),
    };
    let (a_tag, a_pay) = after.encode();
    unsafe {
        wasm_enter(2, tag, pay, a_tag, a_pay);
        let r_pay = wasm_next(a_tag, a_pay);
        let r_tag = wasm_res_tag();
        wasm_exit(2, r_tag, r_pay);
        wasm_set_ret_tag(r_tag);
        r_pay
    }
}
