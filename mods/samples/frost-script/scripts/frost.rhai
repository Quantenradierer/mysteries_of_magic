// Sample script mod for the determinism matrix (T-120b1). Integers only: no floats, no clock.

// Turn end: count the turn and cool down with a die from the mod's own stream.
fn on_turn_end() {
    set("turns", stat("turn"));
    let roll = rng(6);
    set("rolls", get("rolls") + roll);
    emit("cooled", roll);
}

// Command: chill by args[0], plus a die; the seat's number is mixed in.
fn chill(args) {
    let amount = args[0] + rng(4) + seat();
    set("chill", get("chill") + amount);
    emit("chill", get("chill"));
}

// A runaway command: the budget disables the mod at this exact command on every target.
fn spin(args) {
    set("chill", 999);
    loop { }
}

fn score(args) { args[0] * 10 + get("chill") }
