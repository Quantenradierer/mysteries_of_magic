// @vitest-environment happy-dom
// T-908: Cities overview: sortable headers, the Grand Vizier and the tax in place.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CitiesOverviewView, TaxView } from "client-sdk";
import { english } from "i18n";
import { CitiesScreenView } from "./cities-screen";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) act(() => r.unmount());
  document.body.innerHTML = "";
});

async function mount(el: ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(el);
  });
  return host;
}

describe("T-908: Cities overview polish", () => {
  const overview: CitiesOverviewView = {
    cities: [
      { id: 1, name: "Ironbridge", plane: 0, x: 1, y: 1, mine: true, owner: 0, race: "core:race/human", outpost: false, population: 4, food: 1, production: 5, gold: 4, build: null, turns: null },
      { id: 2, name: "Oakbridge", plane: 0, x: 5, y: 2, mine: true, owner: 0, race: "core:race/human", outpost: false, population: 6, food: 2, production: 8, gold: 6, build: "test:building/granary", turns: 2 },
    ],
  };
  const tax: TaxView = { wizard: 0, rate: 2, steps: [0, 1, 2, 3], previews: [0, 1, 2, 3].map((rate) => ({ rate, gold: 5 * rate, rebels: 0 })), cities: [], gold: 10, noble_gold: 0, food: 3, upkeep: 0, unit_upkeep: 0, building_upkeep: 0, auto_production: true };

  it("shows Grand Vizier toggle, the tax rate in place (UX-20), sortable header arrows, Idle badge, and Open affordance", async () => {
    const onToggleVizier = vi.fn();
    const onTax = vi.fn();
    const host = await mount(
      createElement(CitiesScreenView, {
        view: { ...overview, tax },
        onOpen() {},
        onClose() {},
        onToggleVizier,
        onTax,
      }),
    );

    const vizier = host.querySelector<HTMLInputElement>("#cities-vizier-toggle")!;
    expect(vizier.checked).toBe(true);
    await act(async () => vizier.click());
    expect(onToggleVizier).toHaveBeenCalledWith(false);

    // The rate is chosen here, without another window: its heading says the present one.
    const rate = host.querySelector<HTMLDetailsElement>(".cities-tax")!;
    expect(rate.querySelector("summary")!.textContent).toContain(english.t("ui/cities/tax-pill", { gold: "1" }));
    await act(async () => host.querySelector<HTMLButtonElement>('#tax-steps [data-step="3"]')!.click());
    expect(onTax).toHaveBeenCalledTimes(1);

    // It opens with idle cities first; a header sorts, a second press turns it round.
    expect(host.querySelector(".cities-sort-arrow")).toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('[data-sort="id"]')!.click());
    expect(host.querySelector('th[aria-sort="ascending"] .cities-sort-arrow')?.textContent).toContain("\u25b2");
    await act(async () => host.querySelector<HTMLButtonElement>('[data-sort="id"]')!.click());
    expect(host.querySelector('th[aria-sort="descending"] .cities-sort-arrow')?.textContent).toContain("\u25bc");

    // Idle city flagged & Open affordance present
    expect(host.querySelector('tr[data-city="1"] .cities-idle-badge')?.textContent).toBe("Idle");
    expect(host.querySelector('tr[data-city="2"] .cities-idle-badge')).toBeNull();
    expect(host.querySelector('tr[data-city="1"] .cities-row-open')?.textContent).toContain("Open");
  });
});
