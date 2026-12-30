// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ArmiesView, Command, DesignerView } from "client-sdk";
import { english } from "i18n";
import { ArmiesScreenView } from "./armies-screen";
import type { PanelContext } from "./panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(() => {
  while (roots.length > 0) roots.pop()!.unmount();
  document.body.innerHTML = "";
});

async function mountArmies(
  armies: ArmiesView,
  designer: DesignerView | null,
  overrides?: { onClose?: () => void; onOpenUnit?: (id: number) => void; run?: (cmd: Command) => Promise<void> },
): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const ctx: PanelContext = {
    run: overrides?.run ?? (async () => undefined),
    say: () => undefined,
    message: undefined,
  };
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(ArmiesScreenView, {
        data: { armies, designer },
        ctx,
        quote: async () => null,
        onClose: overrides?.onClose ?? (() => undefined),
        onOpenUnit: overrides?.onOpenUnit,
      }),
    );
  });
  return host;
}

const sampleArmies = (): ArmiesView => ({
  upkeep: 5,
  vault_cap: 4,
  hero_limit: 6,
  overflow: null,
  units: [
    {
      id: 1,
      record: "test:unit/spearman",
      plane: 0,
      x: 2,
      y: 3,
      city: "Oakvale",
      hero: false,
      hp: 4,
      max_hp: 4,
      moves_left: 4,
      status: "idle",
      upkeep: 2,
      food_upkeep: 2,
      mana_upkeep: 0,
      xp: 0,
      level: 0,
      level_label: null,
    },
    {
      id: 2,
      record: "test:unit/hero",
      plane: 0,
      x: 2,
      y: 3,
      city: "Oakvale",
      hero: true,
      hp: 10,
      max_hp: 10,
      moves_left: 4,
      status: "idle",
      upkeep: 3,
      food_upkeep: 0,
      mana_upkeep: 3,
      xp: 0,
      level: 0,
      level_label: null,
    },
  ],
  heroes: [
    {
      id: 2,
      record: "test:unit/hero",
      xp: 0,
      level_label: null,
      abilities: [],
      slots: [
        { kind: "test:slot/weapon", item: null },
        { kind: "test:slot/armor", item: null },
        { kind: "test:slot/misc", item: null },
      ],
    },
  ],
  items: [
    {
      id: 77,
      record: "test:item/sword",
      kind: "test:slot/weapon",
      icon: 0,
      name: null,
      powers: [],
      bonuses: {},
      value: 100,
      anvil: 50,
      holder: null,
      spell: null,
      charges: 0,
    },
  ],
});

const closedDesigner: DesignerView = {
  casting: false,
  open: false,
  types: [],
  powers: [],
  spells: [],
  icons: null,
  name_max: 24,
  max_powers: 4,
  max_charges: null,
  mana: 0,
};

describe("T-910: Armies consolidation and upkeep summary", () => {
  it("removes duplicate Items toggle and second OK button, and sums Gold, Food, and Mana upkeep", async () => {
    const host = await mountArmies(sampleArmies(), closedDesigner);
    expect(host.querySelector("#items-screen")).toBeNull();
    const okButtons = Array.from(host.querySelectorAll("button")).filter((b) => b.textContent === english.t("ui/button/ok"));
    expect(okButtons).toHaveLength(1);
    const itemsButtons = Array.from(host.querySelectorAll("button")).filter((b) => b.textContent === english.t("ui/armies/items-button"));
    expect(itemsButtons).toHaveLength(0);
    expect(host.querySelector("#armies-upkeep")?.textContent).toBe("Upkeep: 5 gold · 2 food · 3 mana / turn");
  });

  it("says how to get the item designer when the wizard knows no forging spell", async () => {
    const host = await mountArmies(sampleArmies(), closedDesigner);
    await act(async () => host.querySelector<HTMLButtonElement>('[data-tab="gear"]')!.click());
    expect(host.querySelector("#armies-design")).toBeNull();
    expect(host.querySelector(".gear-forge")?.textContent).toBe(english.t("ui/armies/designer-learn"));
  });

  it("opens a unit from its row, keeps Go to, and asks before it breaks an item", async () => {
    const onOpenUnit = vi.fn();
    const run = vi.fn(async () => undefined);
    const host = await mountArmies(sampleArmies(), closedDesigner, { onOpenUnit, run });

    const firstRow = host.querySelector('.army-unit-row[data-unit="1"]')!;
    expect(firstRow.querySelector(".army-unit-icon")).not.toBeNull();
    (firstRow.querySelector(".army-unit-main") as HTMLButtonElement).click();
    expect(onOpenUnit).toHaveBeenCalledWith(1);
    expect(firstRow.querySelector(".army-goto-btn")).not.toBeNull();

    await act(async () => {
      (host.querySelector('button[data-tab="gear"]') as HTMLButtonElement).click();
    });
    expect(host.querySelector('[class*="alchemy"]')).toBeNull();
    await act(async () => {
      (host.querySelector('#armies-vault [data-item="77"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (host.querySelector('[data-break="77"]') as HTMLButtonElement).click();
    });
    const confirm = host.querySelector('[data-confirm="anvil"]')!;
    expect(confirm).not.toBeNull();
    expect(confirm.textContent).toContain("50 mana");
    await act(async () => {
      Array.from(confirm.querySelectorAll("button"))
        .find((b) => b.textContent === english.t("ui/confirm/yes"))!
        .click();
    });
    expect(run).toHaveBeenCalledWith({ t: "ItemBreak", item: 77 });
  });
});
