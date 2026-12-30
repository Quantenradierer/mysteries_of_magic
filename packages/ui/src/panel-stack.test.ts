// The panel stack (T-872, UI-02, UI-04): one top-bar panel at a time, Escape closes it, and the
// mandatory decisions queue above the panels. Pure state, so it runs in Node without a DOM.
import { describe, expect, it } from "vitest";
import { PanelStack } from "./panel-stack";

describe("PanelStack: one top-bar panel at a time", () => {
  it("opens a panel and closes whatever else was open (mutually exclusive)", () => {
    const stack = new PanelStack();
    stack.open("game");
    expect(stack.state()).toEqual({ open: "game", decisionOpen: false });
    // Opening Spells while Game is open closes Game; at most one is visible.
    stack.open("spells");
    expect(stack.state()).toEqual({ open: "spells", decisionOpen: false });
  });

  it("closes the active panel when its button is clicked again", () => {
    const stack = new PanelStack();
    stack.open("cities");
    stack.open("cities");
    expect(stack.openPanel).toBeUndefined();
  });

  it("Escape closes the open panel on every top-bar screen", () => {
    for (const panel of ["game", "spells", "armies", "cities", "magic", "info", "plane"] as const) {
      const stack = new PanelStack();
      stack.open(panel);
      expect(stack.openPanel).toBe(panel);
      stack.escape();
      expect(stack.openPanel).toBeUndefined();
    }
  });

  it("fires onOpen and onClose for the owner", () => {
    const opened: string[] = [];
    const closed: string[] = [];
    const stack = new PanelStack({
      onOpen: (p) => void opened.push(p),
      onClose: () => void closed.push("x"),
    });
    stack.open("game");
    stack.open("spells"); // closes game, opens spells
    stack.escape(); // closes spells
    expect(opened).toEqual(["game", "spells"]);
    expect(closed.length).toBe(2);
  });
});

describe("PanelStack: the mandatory decisions queue above the panels", () => {
  it("ignores panel hotkeys while a decision is open, and Escape does not dismiss the decision", () => {
    const stack = new PanelStack();
    stack.open("info"); // F1 opens Info on top of the mandatory research pick
    stack.decisionOpened();
    expect(stack.hasDecision).toBe(true);
    expect(stack.hotkeyAllowed()).toBe(false);
    // Escape closes the panel but leaves the decision open.
    stack.escape();
    expect(stack.openPanel).toBeUndefined();
    expect(stack.hasDecision).toBe(true);
  });

  it("lets hotkeys run again once the queue is empty", () => {
    const stack = new PanelStack();
    stack.decisionOpened();
    expect(stack.hotkeyAllowed()).toBe(false);
    stack.decisionClosed(0);
    expect(stack.hasDecision).toBe(false);
    expect(stack.hotkeyAllowed()).toBe(true);
  });

  it("keeps the decision open while more remain in the queue", () => {
    const stack = new PanelStack();
    stack.decisionOpened();
    stack.decisionClosed(1); // one more queued
    expect(stack.hasDecision).toBe(true);
    expect(stack.hotkeyAllowed()).toBe(false);
  });

  it("resets for a new game", () => {
    const stack = new PanelStack();
    stack.open("magic");
    stack.decisionOpened();
    stack.reset();
    expect(stack.state()).toEqual({ open: undefined, decisionOpen: false });
    expect(stack.subviewDepth).toBe(0);
  });
});

describe("PanelStack: nested subview Escape handling (T-902)", () => {
  it("steps out of nested subviews before closing the panel on Escape", () => {
    const closed: string[] = [];
    const stack = new PanelStack({ onClose: () => void closed.push("panel") });
    stack.open("armies");
    stack.pushSubview(() => void closed.push("items"));
    stack.pushSubview(() => void closed.push("confirm"));
    expect(stack.subviewDepth).toBe(2);

    stack.escape();
    expect(closed).toEqual(["confirm"]);
    expect(stack.openPanel).toBe("armies");
    expect(stack.subviewDepth).toBe(1);

    stack.escape();
    expect(closed).toEqual(["confirm", "items"]);
    expect(stack.openPanel).toBe("armies");
    expect(stack.subviewDepth).toBe(0);

    stack.escape();
    expect(closed).toEqual(["confirm", "items", "panel"]);
    expect(stack.openPanel).toBeUndefined();
  });

  it("clears nested subviews when switching panels, closing, or resetting", () => {
    const leaked: string[] = [];
    const stack = new PanelStack();
    stack.open("armies");
    stack.pushSubview(() => void leaked.push("stale"));
    stack.open("cities");
    expect(stack.subviewDepth).toBe(0);
    expect(stack.popSubview()).toBe(false);
    expect(leaked).toEqual([]);

    stack.pushSubview(() => void leaked.push("stale2"));
    stack.close();
    expect(stack.subviewDepth).toBe(0);
    stack.open("game");
    stack.pushSubview(() => void leaked.push("stale3"));
    stack.reset();
    expect(stack.subviewDepth).toBe(0);
    expect(leaked).toEqual([]);
  });
});
