// The keyboard map (UI-04, NFR-06, T-106a): defaults, overrides, rebinding that keeps keys unique.
import { describe, expect, it } from "vitest";
import { ACTIONS, DEFAULT_KEYS, actionFor, buildKeymap, keyLabel, keyName, overridesOf, rebind, typingTarget } from "./keymap";

describe("keymap", () => {
  it("binds every action to a distinct default key, and the modern 4X keys to their actions", () => {
    const keys = ACTIONS.map((id) => DEFAULT_KEYS[id]);
    expect(new Set(keys).size).toBe(keys.length);
    const map = buildKeymap();
    const is = (key: string, action: string) => expect(actionFor(map, { key })).toBe(action);
    is("Enter", "nextTurn");
    is(" ", "nextTurnIdle");
    is("Tab", "nextUnit");
    is("n", "nextUnit");
    is("z", "wait");
    is("f", "done");
    is("c", "centre");
    is("p", "plane");
    is("m", "magic");
    is("k", "spell");
    is("q", "income");
    is("b", "build");
    is("F10", "save");
    is("Home", "scrollHome");
    is("PageDown", "scrollPageDown");
    is("ArrowLeft", "scrollLeft");
    is("w", "scrollUp");
    is("a", "scrollLeft");
    is("s", "scrollDown");
    is("d", "scrollRight");
  });

  it("names a key press without Shift, with Alt and Ctrl in front", () => {
    expect(keyName({ key: "N" })).toBe("n");
    expect(keyName({ key: " " })).toBe("Space");
    expect(keyName({ key: "g", altKey: true })).toBe("Alt+g");
    expect(keyName({ key: "F10" })).toBe("F10");
    expect(keyLabel("b")).toBe("B");
    expect(keyLabel("Alt+g")).toBe("Alt+G");
    expect(keyLabel("Space")).toBe("Space");
    expect(keyLabel("ArrowLeft")).toBe("←");
    expect(keyLabel("PageUp")).toBe("PgUp");
  });

  it("applies overrides, ignores unknown ones, and gives them back as the difference from the defaults", () => {
    const map = buildKeymap({ wait: "x", nonsense: "z", done: "" });
    expect(map.wait).toBe("x");
    expect(map.done).toBe("f");
    expect(actionFor(map, { key: "z" })).toBeUndefined();
    expect(overridesOf(map)).toEqual({ wait: "x" });
    expect(overridesOf(buildKeymap())).toEqual({});
  });

  it("rebinds a key, and swaps with the action that held it so no binding is lost", () => {
    const map = buildKeymap();
    const free = rebind(map, "wait", "x");
    expect(free.wait).toBe("x");
    expect(actionFor(free, { key: "x" })).toBe("wait");
    const swapped = rebind(map, "wait", "f");
    expect(swapped.wait).toBe("f");
    expect(swapped.done).toBe("z");
    expect(new Set(ACTIONS.map((id) => swapped[id])).size).toBe(ACTIONS.length);
    expect(rebind(map, "wait", "")).toBe(map);
  });

  it("leaves typing in a text field alone", () => {
    expect(typingTarget({ tagName: "INPUT" })).toBe(true);
    expect(typingTarget({ tagName: "select" })).toBe(true);
    expect(typingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
    expect(typingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(typingTarget(null)).toBe(false);
  });
});
