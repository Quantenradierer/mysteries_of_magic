// @vitest-environment happy-dom
// UX-20, B-16: the Treasury behind the gold and mana totals.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MagicView, TaxView } from "client-sdk";
import { english } from "i18n";
import { TreasuryScreenView, mountTreasury, type TreasuryHooks, type TreasuryView } from "./treasury-screen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = "";
});

const tax = (over: Partial<TaxView> = {}): TaxView =>
  ({ wizard: 0, rate: 2, steps: [0, 2, 3], previews: [{ rate: 0, gold: 1, rebels: 0 }, { rate: 2, gold: 10, rebels: 1 }, { rate: 3, gold: 14, rebels: 3 }], cities: [{ id: 1, name: "Foxhollow", gold: 10, food: 4, production: 3 }], gold: 10, noble_gold: 0, food: 4, upkeep: 6, unit_upkeep: 4, building_upkeep: 2, auto_production: false, ...over }) as TaxView;
const magic = (over: Partial<MagicView> = {}): MagicView => ({ wizard: 0, gold: 75, mana: 0, power: 10, shares: [3, 4, 3], alchemy: 2, mana_upkeep: 5, upkeep_breakdown: { unit: 1, city: 1, global: 1, summons: 2, total: 5 }, rivals: [], ...over }) as unknown as MagicView;
const view = (t = tax(), m = magic()): TreasuryView => ({ tax: t, magic: m });

async function mount(v: TreasuryView, hooks: TreasuryHooks = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const run = vi.fn(async () => undefined);
  await act(async () => createRoot(host).render(createElement(TreasuryScreenView, { view: v, ctx: { run, say: () => undefined } as never, hooks })));
  return { host, run };
}
const amounts = (host: HTMLElement, id: string) => Array.from(host.querySelectorAll(`${id} dd`)).map((d) => d.textContent);

describe("the Treasury (UX-20)", () => {
  it("lists where gold and mana come from and go, with building upkeep apart from the pay of units (B-16)", async () => {
    const { host } = await mount(view());
    expect(amounts(host, "#treasury-gold")).toEqual(["+10", "-4", "-2", "+4"]);
    const rows = Array.from(host.querySelectorAll("#treasury-gold dt")).map((d) => d.textContent);
    expect(rows).toContain(english.t("ui/treasury/units"));
    expect(rows).toContain(english.t("ui/treasury/buildings"));
    expect(amounts(host, "#treasury-mana")).toEqual(["+3", "-3", "-2", "-2"]);
  });

  it("includes noble hero gold in net income and tax step previews when present", async () => {
    const { host } = await mount(view(tax({ noble_gold: 10 })));
    expect(amounts(host, "#treasury-gold")).toEqual(["+10", "+10", "-4", "-2", "+14"]);
    const rows = Array.from(host.querySelectorAll("#treasury-gold dt")).map((d) => d.textContent);
    expect(rows).toContain(english.t("ui/treasury/noble"));
    const steps = Array.from(host.querySelectorAll<HTMLButtonElement>("#tax-steps button"));
    expect(steps[2]!.textContent).toContain(english.t("ui/tax/step-gold", { gold: "+18" }));
  });

  it("offers each tax rate with the gold and rebels it would bring, and sends the choice", async () => {
    const { host, run } = await mount(view());
    const steps = Array.from(host.querySelectorAll<HTMLButtonElement>("#tax-steps button"));
    expect(steps.map((s) => s.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(steps[2]!.textContent).toContain(english.t("ui/tax/step-gold", { gold: "+8" }));
    expect(steps[2]!.textContent).toContain(english.t("ui/tax/step-rebels", { rebels: 3 }));
    await act(async () => steps[2]!.click());
    expect(run).toHaveBeenCalledWith({ t: "WizardSetTax", wizard: 0, half_gold: 3n });
  });

  it("converts gold to mana with a preview, and says what is missing the other way (T-911)", async () => {
    const { host, run } = await mount(view());
    expect(host.querySelector("#alchemy-preview")!.textContent).toBe("10 Gold → 5 Mana");
    await act(async () => host.querySelector<HTMLButtonElement>("#alchemy-convert")!.click());
    expect(run).toHaveBeenCalledWith({ t: "AlchemyConvert", wizard: 0, from: "gold", amount: 10n });
    await act(async () => host.querySelector<HTMLButtonElement>('[data-alchemy-dir="mana"]')!.click());
    expect(host.querySelector<HTMLButtonElement>("#alchemy-convert")!.disabled).toBe(true);
    expect(host.querySelector("#alchemy-preview")!.textContent).toBe("Need at least 2 mana (have 0)");
  });

  it("previews mana to gold at the core's rate: the ratio divides both ways", async () => {
    const { host, run } = await mount(view(tax(), magic({ mana: 11 })));
    await act(async () => host.querySelector<HTMLButtonElement>('[data-alchemy-dir="mana"]')!.click());
    expect(host.querySelector("#alchemy-preview")!.textContent).toBe("10 Mana → 5 Gold");
    await act(async () => host.querySelector<HTMLButtonElement>("#alchemy-convert")!.click());
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ t: "AlchemyConvert", amount: 10n }));
  });

  it("sorts the cities by a column, highest amount first", async () => {
    const city = (id: number, name: string, gold: number) => ({ id, name, gold, food: 1, production: 1 });
    const { host } = await mount(view(tax({ cities: [city(1, "Lowgold", 3), city(2, "Highgold", 12)] as never })));
    const order = () => Array.from(host.querySelectorAll("#tax-cities tbody tr")).map((r) => r.getAttribute("data-city"));
    const press = (col: string) => act(async () => host.querySelector<HTMLButtonElement>(`[data-sort="${col}"]`)!.click());
    expect(order()).toEqual(["1", "2"]);
    await press("gold");
    expect(order()).toEqual(["2", "1"]);
    await press("gold");
    expect(order()).toEqual(["1", "2"]);
    await press("name");
    expect(order()).toEqual(["2", "1"]);
  });

  it("explains a city's gold on demand", async () => {
    const explain = vi.fn(async () => ({ stat: 206, value: 10, scale: 3, steps: [], parts: [] }) as never);
    const { host } = await mount(view(), { explain });
    await act(async () => host.querySelector<HTMLButtonElement>(".treasury-why")!.click());
    expect(explain).toHaveBeenCalledWith(1, expect.any(Number));
    expect(host.querySelector("#tax-explain h4")!.textContent).toBe("Foxhollow");
  });

  it("focuses the alchemy amount on A", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const mounted = mountTreasury(host, async () => ({ t: "Ok" }) as never, {});
    await act(async () => mounted.show(view()));
    await act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" })));
    expect(document.activeElement?.id).toBe("alchemy-amount");
    mounted.dispose();
  });
});
