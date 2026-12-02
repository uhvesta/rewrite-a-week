#![no_std]

#[panic_handler]
fn panic(_info: &core::panic::PanicInfo) -> ! {
    loop {}
}

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn wasm_enter(lang_id: i32, before: i64, after: i64);
    fn wasm_next(value: i64) -> i64;
    fn wasm_exit(lang_id: i32, final_val: i64);
}

#[unsafe(no_mangle)]
pub extern "C" fn rust_hop(x: i64) -> i64 {
    let after = x.wrapping_mul(3).wrapping_sub(2);
    unsafe {
        wasm_enter(2, x, after);
        let result = wasm_next(after);
        wasm_exit(2, result);
        result
    }
}
