// @vitest-environment happy-dom
// T-887: Armies roster — stack grouping, names, level, HP, moves, status, gold/food/mana upkeep,
// Go to action, sort & filter (idle, heroes, plane), zero Up/Down buttons, Heroes & Vault tabs.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { ArmiesView, ArmyUnit } from "client-sdk";
import { unitCard } from "./unit-card.test.util";
import { ArmiesScreenView, buildUnitNames, filterUnits, formatMoves, groupByStack, isUnitIdle, sortUnits } from "./armies-screen";

function setSelectValue(select: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
  setter.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

async function mount(el: React.ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => {
    root.render(el);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return host;
}

const u1: ArmyUnit = {
  id: 1,
  record: "test:unit/spearman",
  plane: 0,
  x: 4,
  y: 1,
  city: "Yellowby",
  hero: false,
  hp: 6,
  max_hp: 8,
  moves_left: 4,
  status: "idle",
  upkeep: 1,
  food_upkeep: 1,
  mana_upkeep: 0,
  xp: 20,
  level: 2,
  level_label: "test:level/veteran",
  card: unitCard({ id: 1, hp: 6, moves_left: 4, moves: 4, level: 2, level_label: "core:experience.veteran" }),
};

const u2: ArmyUnit = {
  id: 2,
  record: "test:unit/hero",
  plane: 1,
  x: 8,
  y: 3,
  city: null,
  hero: true,
  hp: 15,
  max_hp: 15,
  moves_left: 3,
  status: "sentry",
  upkeep: 5,
  food_upkeep: 0,
  mana_upkeep: 2,
  xp: 90,
  level: 4,
  level_label: "test:level/champion",
  card: unitCard({ id: 2, hero: true, hp: 15, max_hp: 15, moves_left: 3, moves: 4, level: 4 }),
};

const u3: ArmyUnit = {
  id: 3,
  record: "test:unit/spearman",
  plane: 0,
  x: 4,
  y: 1,
  city: "Yellowby",
  hero: false,
  hp: 8,
  max_hp: 8,
  moves_left: 0,
  status: "spent",
  upkeep: 1,
  food_upkeep: 1,
  mana_upkeep: 0,
  xp: 0,
  level: 0,
  level_label: null,
};

function baseArmies(units: ArmyUnit[] = [u1, u2, u3]): ArmiesView {
  return {
    overflow: null,
    upkeep: 7,
    vault_cap: 4,
    hero_limit: 6,
    heroes: [],
    items: [],
    units,
  };
}

const noopCtx = { run: () => Promise.resolve(), say: () => undefined };

describe("T-887: Armies roster", () => {
  it("groups units by stack/location with facts and omits Up/Down buttons", () => {
    const html = renderToStaticMarkup(
      <ArmiesScreenView data={{ armies: baseArmies(), designer: null }} ctx={noopCtx} quote={() => Promise.resolve(null)} />,
    );
    expect(html).toContain("Yellowby · Solarius");
    expect(html).toContain("On the march · Lunarius");
    expect(html).not.toMatch(/\(\d+, \d+\)/);
    expect(html).toContain("Spearman 1");
    expect(html).toContain("Spearman 2");
    expect(html).toContain("Recruit");
    expect(html).toContain("Veteran");
    expect(html).toContain('aria-label="Health: 6/8 (1 each)"');
    expect(html).toContain('aria-label="Moves: 2/2"');
    expect(html).toContain('aria-label="Moves: 1.5/2"');
    expect(html).toContain("Idle");
    expect(html).toContain("Sentry");
    expect(html).toContain("1 gold");
    expect(html).toContain("1 food");
    expect(html).toContain("2 mana");
    expect(html).toContain("Go to");
    expect(html).not.toContain(">Up<");
    expect(html).not.toContain(">Down<");
    expect(formatMoves(3)).toBe("1.5");
    expect(isUnitIdle(u1)).toBe(true);
    expect(isUnitIdle(u2)).toBe(false);
    expect(groupByStack([u1, u2, u3])).toHaveLength(2);
  });

  it("sorts units by column and filters by idle, heroes, and plane", async () => {
    const units = [u1, u2, u3];
    const names = buildUnitNames(units);
    expect(sortUnits(units, "moves", names).map((u) => u.id)).toEqual([1, 2, 3]);
    expect(sortUnits(units, "hp", names).map((u) => u.id)).toEqual([2, 3, 1]);
    expect(sortUnits(units, "upkeep", names).map((u) => u.id)).toEqual([2, 1, 3]);
    expect(sortUnits(units, "level", names).map((u) => u.id)).toEqual([2, 1, 3]);
    expect(filterUnits(units, { idleOnly: true }).map((u) => u.id)).toEqual([1]);
    expect(filterUnits(units, { heroesOnly: true }).map((u) => u.id)).toEqual([2]);
    expect(filterUnits(units, { plane: 1 }).map((u) => u.id)).toEqual([2]);

    const host = await mount(
      createElement(ArmiesScreenView, {
        data: { armies: baseArmies(), designer: null },
        ctx: noopCtx,
        quote: () => Promise.resolve(null),
      }),
    );
    const ids = () =>
      Array.from(host.querySelectorAll(".army-unit-row")).map((el) => Number(el.getAttribute("data-unit")));

    // Sort by HP -> Hero (id 2, 15 HP) comes first.
    await act(async () => {
      (host.querySelector('button[data-sort="hp"]') as HTMLButtonElement).click();
    });
    expect(ids()[0]).toBe(2);

    // Filter to Idle only -> only unit 1.
    await act(async () => {
      (host.querySelector("#armies-filter-idle") as HTMLInputElement).click();
    });
    expect(ids()).toEqual([1]);
    await act(async () => {
      (host.querySelector("#armies-filter-idle") as HTMLInputElement).click();
    });

    // Plane filter -> Lunarius shows unit 2 only.
    const plane = host.querySelector("#armies-filter-plane") as HTMLSelectElement;
    await act(async () => {
      setSelectValue(plane, "1");
    });
    expect(ids()).toEqual([2]);
  });

  it("calls onGoTo when Go to is clicked and switches to Heroes & items, one tab with heroes and vault (UX-19)", async () => {
    const onGoTo = vi.fn();
    const host = await mount(
      createElement(ArmiesScreenView, {
        data: { armies: baseArmies(), designer: null },
        ctx: noopCtx,
        quote: () => Promise.resolve(null),
        onGoTo,
      }),
    );
    const goToBtn = host.querySelector('.army-unit-row[data-unit="2"] .army-goto-btn') as HTMLButtonElement;
    await act(async () => goToBtn.click());
    expect(onGoTo).toHaveBeenCalledWith(2);

    await act(async () => {
      (host.querySelector('button[role="tab"][data-tab="gear"]') as HTMLButtonElement).click();
    });
    expect(host.querySelector("#armies-heroes")).not.toBeNull();
    expect(host.querySelector("#armies-units")).toBeNull();

    expect(host.querySelector("#armies-vault")).not.toBeNull();
    expect(host.querySelectorAll('.armies-tabs [role="tab"]')).toHaveLength(2);
  });
});
