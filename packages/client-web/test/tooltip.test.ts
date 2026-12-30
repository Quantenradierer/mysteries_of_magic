// UI-03, T-884: the one tooltip of the page never stands in the way of what the player does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOOLTIP_CLASS, TOOLTIP_DELAY_MS, mountTooltips, type MountedTooltips } from "ui";

let tips: MountedTooltips;
let button: HTMLButtonElement;
const tip = (): HTMLElement => document.querySelector(`.${TOOLTIP_CLASS}`)!;
const over = (): void => void button.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
const out = (): void => void button.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
const press = (): void => void button.dispatchEvent(new Event("pointerdown", { bubbles: true }));

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = `<button data-help="term:outpost">x</button>`;
  button = document.querySelector("button")!;
  tips = mountTooltips();
});
afterEach(() => {
  tips.dispose();
  vi.useRealTimers();
});

describe("the tooltip", () => {
  it("shows after a rest on the control and goes with the pointer", () => {
    over();
    expect(tip().hidden).toBe(true);
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
    expect(tip().hidden).toBe(false);
    out();
    expect(tip().hidden).toBe(true);
  });

  it("goes with a click and stays away until the pointer has left the control", () => {
    over();
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
    press();
    expect(tip().hidden).toBe(true);
    over();
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
    expect(tip().hidden).toBe(true);
    out();
    over();
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
    expect(tip().hidden).toBe(false);
  });

  it("does not come when the pointer left before the delay was over", () => {
    over();
    out();
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS * 2);
    expect(tip().hidden).toBe(true);
  });

  it("goes when its control is removed", () => {
    over();
    vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
    button.remove();
    vi.advanceTimersByTime(500);
    expect(tip().hidden).toBe(true);
  });
});
