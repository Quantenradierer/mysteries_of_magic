// @vitest-environment happy-dom
// Numeric bonuses in the item designer: one tier per stat, and jewelry pays double.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import type { DesignerView } from "client-sdk";
import { ItemDesignerView, type DesignerProps } from "./item-designer";

const view: DesignerView = {
  casting: false,
  open: true,
  types: [{ id: "test:item/ring", base: 100, bonus_cost: 0, numeric_cost_pct: 200, kind: null }],
  powers: [
    { id: "core:itemPower/attack-1", cost: 50, group: "attack" },
    { id: "core:itemPower/attack-2", cost: 200, group: "attack" },
  ],
  spells: [],
  icons: null,
  name_max: 24,
  max_powers: 1,
  max_charges: null,
  mana: 1000,
};

describe("item designer numeric bonuses", () => {
  it("doubles the cost on jewelry and replaces a tier of the same stat", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const props = { view, ctx: { run: async () => undefined }, quote: async () => null } as unknown as DesignerProps;
    await act(async () => root.render(createElement(ItemDesignerView, props)));

    const costs = Array.from(host.querySelectorAll(".designer-power-cost")).map((e) => e.textContent);
    expect(costs).toEqual(["100", "400"]);
    const boxes = (): HTMLInputElement[] => Array.from(host.querySelectorAll<HTMLInputElement>("#designer-powers input"));
    await act(async () => boxes()[0]!.click());
    expect(boxes()[1]!.disabled).toBe(false);
    await act(async () => boxes()[1]!.click());
    expect(boxes().map((b) => b.checked)).toEqual([false, true]);

    await act(async () => root.unmount());
    host.remove();
  });
});
