//! Panic report for the session build (T-028b, design). A panic in the core names the last
//! submitted command (MessagePack bytes) and the state hash it was applied to, through a sink
//! (the browser console in WASM). Under `panic = "abort"` (the wasm profile) the hook is the last
//! code that runs, so the report is the console line and not a reply.

#[cfg(test)]
use std::cell::Cell;
use std::cell::RefCell;
use std::fmt::Write;

struct Last {
    cmd: Vec<u8>,
    hash: String,
}

thread_local! {
    static LAST: RefCell<Option<Last>> = const { RefCell::new(None) };
    #[cfg(test)]
    static FORCE: Cell<bool> = const { Cell::new(false) };
}

/// Records the command about to be applied and the state hash it is applied to.
pub(crate) fn record(cmd: &[u8], hash: String) {
    LAST.with(|last| {
        *last.borrow_mut() = Some(Last {
            cmd: cmd.to_vec(),
            hash,
        })
    });
}

/// The report for a panic with `message`, naming the last recorded command and its hash.
pub fn report(message: &str) -> String {
    let mut out = format!("mysteries-wasm panic: {message}");
    LAST.with(|last| match &*last.borrow() {
        Some(last) => {
            let _ = write!(out, "\nlast command (MessagePack, hex): ");
            for b in &last.cmd {
                let _ = write!(out, "{b:02x}");
            }
            let _ = write!(out, "\nstate hash before it: {}", last.hash);
        }
        None => out.push_str("\nno command was submitted"),
    });
    out
}

/// Installs the panic hook: every panic goes through `sink` as `report`.
pub fn install(sink: fn(&str)) {
    std::panic::set_hook(Box::new(move |info| sink(&report(&info.to_string()))));
}

/// Test builds only: the next `panic_if_armed` panics, inside a submit.
#[cfg(test)]
pub(crate) fn arm_forced_panic() {
    FORCE.with(|f| f.set(true));
}

#[cfg(test)]
pub(crate) fn panic_if_armed() {
    if FORCE.with(|f| f.replace(false)) {
        panic!("forced panic (test)");
    }
}

#[cfg(test)]
mod tests {
    use std::panic::{catch_unwind, AssertUnwindSafe};
    use std::sync::Mutex;

    use mysteries_core::Command;

    use super::{arm_forced_panic, install};
    use crate::GameHandle;

    static SEEN: Mutex<Vec<String>> = Mutex::new(Vec::new());

    fn sink(text: &str) {
        SEEN.lock().unwrap().push(text.to_string());
    }

    #[test]
    fn forced_panic_reports_the_command_and_the_hash() {
        install(sink);
        let mut game = GameHandle::new(
            "7",
            8,
            8,
            false,
            &rmp_serde::to_vec(&Vec::<(u32, mysteries_session::ControllerKind)>::new()).unwrap(),
        )
        .unwrap();
        let cmd = rmp_serde::to_vec_named(&Command::Roll { sides: 6 }).unwrap();
        let hash_before = game.hash();
        let hex: String = cmd.iter().map(|b| format!("{b:02x}")).collect();

        arm_forced_panic();
        let outcome = catch_unwind(AssertUnwindSafe(|| game.submit(0, &cmd)));

        assert!(outcome.is_err(), "the forced panic must unwind");
        let seen = SEEN.lock().unwrap();
        let report = seen.last().expect("the hook reported the panic");
        assert!(report.contains("forced panic (test)"), "{report}");
        assert!(
            report.contains(&hex),
            "report names the command bytes: {report}"
        );
        assert!(
            report.contains(&hash_before),
            "report names the hash: {report}"
        );
    }
}
