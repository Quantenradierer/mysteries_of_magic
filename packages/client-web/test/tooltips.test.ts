// B-06: the page shows tooltips on hover and keyboard focus, and a tap shows one too. `mountDemo`
// installs them, so the buttons of the bar and the sidebar explain themselves.
import { configure, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { TOOLTIP_CLASS, TOOLTIP_DELAY_MS } from "ui";
import { closeCores } from "./node-core";
import { startHarness, type Harness } from "./screens-harness";
import { mountTapTooltips } from "../src/tooltips";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness | undefined;
afterEach(() => {
  h?.demo.dispose();
  h = undefined;
});

const tip = (): HTMLElement | null => document.querySelector<HTMLElement>(`.${TOOLTIP_CLASS}`);
const shown = (): boolean => !!tip() && !tip()!.hidden;
const helped = (): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(".topbar button[data-help]"));

describe("B-06: tooltips are connected", () => {
  it("shows on focus, on hover after the delay, and on tap; hides again", async () => {
    h = await startHarness();
    await waitFor(() => expect(helped().length).toBeGreaterThan(1));
    const [a, b] = helped() as [HTMLElement, HTMLElement];
    expect(tip()).not.toBeNull();
    expect(shown()).toBe(false);

    // keyboard focus: at once
    a.focus();
    a.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    expect(shown()).toBe(true);
    expect(tip()!.textContent!.length).toBeGreaterThan(10);
    a.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    expect(shown()).toBe(false);

    // hover: after the delay
    vi.useFakeTimers();
    a.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(shown()).toBe(false);
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 5);
    vi.useRealTimers();
    expect(shown()).toBe(true);
    a.dispatchEvent(new MouseEvent("mouseout", { bubbles: true }));
    expect(shown()).toBe(false);

    // tap: shows; a tap elsewhere hides it
    b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }));
    expect(shown()).toBe(true);
    document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }));
    expect(shown()).toBe(false);
  });

  it("a mouse click does not double up, a second tap on the same control hides it", () => {
    const seen: string[] = [];
    const root = document.createElement("div");
    const btn = document.createElement("button");
    btn.setAttribute("data-help", "term:gold");
    root.appendChild(btn);
    document.body.appendChild(root);
    root.addEventListener("focusin", () => seen.push("in"));
    root.addEventListener("focusout", () => seen.push("out"));
    const stop = mountTapTooltips(document);
    btn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "mouse" }));
    expect(seen).toEqual([]);
    btn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }));
    btn.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch" }));
    expect(seen).toEqual(["in", "out"]);
    stop();
    root.remove();
  });
});
