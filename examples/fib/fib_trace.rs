use std::ffi::c_char;
use std::fmt::Write as _;
use std::sync::Mutex;

const LANG_NAMES: [&str; 9] = [
    "C", "C++", "JavaScript", "Rust", "Zig", "Swift", "Go", "Python", "Java",
];

const FN_NAMES: [&str; 9] = [
    "c_fib",
    "cpp_fib",
    "js_fib",
    "rust_fib",
    "zig_fib",
    "swift_fib",
    "go_fib",
    "py_fib",
    "java_fib",
];

struct TraceState {
    depth: i32,
    max_depth: i32,
    counts: [i32; 9],
    lines: Vec<String>,
    dump_buf: Vec<u8>,
}

impl TraceState {
    const fn new() -> Self {
        Self {
            depth: 0,
            max_depth: 0,
            counts: [0; 9],
            lines: Vec::new(),
            dump_buf: Vec::new(),
        }
    }
}

static TRACE: Mutex<TraceState> = Mutex::new(TraceState::new());

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_reset() {
    let mut s = TRACE.lock().unwrap();
    s.depth = 0;
    s.max_depth = 0;
    s.counts = [0; 9];
    s.lines.clear();
    s.dump_buf.clear();
}

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_enter(lang_id: i32, n: i32) {
    let mut s = TRACE.lock().unwrap();
    s.depth += 1;
    if s.depth > s.max_depth {
        s.max_depth = s.depth;
    }
    let idx = lang_id as usize;
    if idx < 9 {
        s.counts[idx] += 1;
    }
    if s.lines.len() < 400 {
        let indent = "  ".repeat((s.depth - 1).max(0) as usize);
        let name = if idx < 9 { FN_NAMES[idx] } else { "?" };
        let lang = if idx < 9 { LANG_NAMES[idx] } else { "?" };
        let mut line = String::new();
        let _ = write!(&mut line, "{indent}-> {name}({n}) [{lang}, depth={}]", s.depth);
        s.lines.push(line);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_exit(lang_id: i32, n: i32, value: i32) {
    let mut s = TRACE.lock().unwrap();
    let idx = lang_id as usize;
    if s.lines.len() < 400 {
        let indent = "  ".repeat((s.depth - 1).max(0) as usize);
        let name = if idx < 9 { FN_NAMES[idx] } else { "?" };
        let mut line = String::new();
        let _ = write!(&mut line, "{indent}<- {name}({n}) = {value}");
        s.lines.push(line);
    }
    s.depth -= 1;
}

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_max_depth() -> i32 {
    TRACE.lock().unwrap().max_depth
}

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_lang_count(lang_id: i32) -> i32 {
    let idx = lang_id as usize;
    if idx < 9 {
        TRACE.lock().unwrap().counts[idx]
    } else {
        0
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn fib_trace_dump() -> *const c_char {
    let mut s = TRACE.lock().unwrap();
    let joined = s.lines.join("\n");
    s.dump_buf.clear();
    s.dump_buf.extend_from_slice(joined.as_bytes());
    s.dump_buf.push(0);
    s.dump_buf.as_ptr() as *const c_char
}
