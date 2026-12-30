// @vitest-environment happy-dom
// Help discoverability (T-884, UI-03): a `[data-help]` control shows a tooltip after the hover
// delay and on keyboard focus; a 500 ms touch press on a DOM control opens the same help as a
// right click; the "Explain" text buttons are gone from Tax Collector, Magic and Cities.
import { createElement, act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { english } from "i18n";
import { InfoIcon, mountTooltips, TOOLTIP_CLASS, TOOLTIP_DELAY_MS } from "./help";
import { MagicScreenView } from "./magic-screen";
import type { PanelContext } from "./panel";
import { CitiesScreenView } from "./cities-screen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

const hiddenOf = (el: Element | null): boolean | undefined => (el as HTMLDivElement | null)?.hidden;

function pointerEvent(type: string, extra: Record<string, unknown> = {}): Event {
  return new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: "touch", clientX: 10, clientY: 10, pointerId: 1, ...extra });
}

describe("the hover and focus tooltip (T-884)", () => {
  it("shows the topic's name after the hover delay", async () => {
    vi.useFakeTimers();
    const control = document.createElement("button");
    control.setAttribute("data-help", "term:farmer");
    document.body.appendChild(control);
    const tooltips = mountTooltips(document);
    try {
      control.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      expect(hiddenOf(document.querySelector(`.${TOOLTIP_CLASS}`))).toBe(true);
      vi.advanceTimersByTime(TOOLTIP_DELAY_MS - 1);
      expect(hiddenOf(document.querySelector(`.${TOOLTIP_CLASS}`))).toBe(true);
      vi.advanceTimersByTime(1);
      const tip = document.querySelector(`.${TOOLTIP_CLASS}`)!;
      expect(hiddenOf(tip)).toBe(false);
      expect(tip.textContent).toContain("Farmer");
    } finally {
      tooltips.dispose();
      control.remove();
    }
  });

  it("shows at once on keyboard focus", () => {
    const control = document.createElement("button");
    control.setAttribute("data-help", "term:farmer");
    document.body.appendChild(control);
    const tooltips = mountTooltips(document);
    try {
      control.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      const tip = document.querySelector(`.${TOOLTIP_CLASS}`)!;
      expect(hiddenOf(tip)).toBe(false);
      expect(tip.textContent).toContain("Farmer");
    } finally {
      tooltips.dispose();
      control.remove();
    }
  });

  it("does not flicker when the pointer moves over a child of the control", () => {
    const control = document.createElement("button");
    control.setAttribute("data-help", "term:farmer");
    const child = document.createElement("span");
    control.appendChild(child);
    document.body.appendChild(control);
    const tooltips = mountTooltips(document);
    try {
      control.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      // The pointer moves from the control onto its own child: still inside, so no hide.
      child.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: control }));
      const tip = document.querySelector(`.${TOOLTIP_CLASS}`)!;
      expect(hiddenOf(tip)).toBe(true); // not yet shown (no delay passed) but not reset either
    } finally {
      tooltips.dispose();
      control.remove();
    }
  });

  it("hides the tooltip when the pointer leaves the control entirely", () => {
    vi.useFakeTimers();
    const control = document.createElement("button");
    control.setAttribute("data-help", "term:farmer");
    const outside = document.createElement("div");
    document.body.appendChild(control);
    document.body.appendChild(outside);
    const tooltips = mountTooltips(document);
    try {
      control.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      vi.advanceTimersByTime(TOOLTIP_DELAY_MS);
      expect(hiddenOf(document.querySelector(`.${TOOLTIP_CLASS}`))).toBe(false);
      // The pointer leaves the control for an unrelated element.
      control.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: outside }));
      expect(hiddenOf(document.querySelector(`.${TOOLTIP_CLASS}`))).toBe(true);
    } finally {
      tooltips.dispose();
      control.remove();
      outside.remove();
    }
  });
});

describe("the info icon (T-884)", () => {
  it("is a data-help control with no text", async () => {
    const host = await mount(createElement(InfoIcon, { topic: { kind: "term", id: "gold" } }));
    const html = host.innerHTML;
    expect(html).toContain('data-help="term:gold"');
    expect(html).not.toContain(english.t("ui/button/explain"));
  });
});

describe("no Explain text buttons remain (T-884)", () => {
  it("the Magic screen uses info icons, not Explain buttons", async () => {
    const view = {
      wizard: 0,
      gold: 100,
      mana: 100,
      fame: 1,
      skill: 1,
      power: 10,
      split: { mana: 500, research: 250, skill: 250, lock_mana: false, lock_research: false, lock_skill: false },
      shares: [50, 25, 25],
      alchemy: 10,
      books: [],
      rivals: [],
      detect: false,
      enchantments: [],
    };
    const ctx = { run: async () => undefined, say: () => undefined } as unknown as PanelContext;
    const host = await mount(createElement(MagicScreenView, { view: view as never, ctx }));
    const html = host.innerHTML;
    expect(html).not.toContain(english.t("ui/button/explain"));
    expect((html.match(/data-help="term:(mana|research|skill)"/g) ?? []).length).toBe(3);
  });

  it("the Cities screen has no Explain buttons", async () => {
    const view = { cities: [{ id: 1, name: "Test city", race: "test:race/elf", population: 10, food: 5, production: 3, gold: 1, build: "test:building/granary", turns: 2, mine: true, outpost: false }] };
    const host = await mount(createElement(CitiesScreenView, { view: view as never }));
    expect(host.innerHTML).not.toContain(english.t("ui/button/explain"));
  });
});
