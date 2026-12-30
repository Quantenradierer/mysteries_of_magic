// @vitest-environment happy-dom
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SpellUnitPickerDialog, isUnitTargetRule, matchingTargetUnits, type SpellUnitCandidate } from "./spell-unit-picker";
import { unitCard } from "./unit-card.test.util";

let root: Root | undefined;
let host: HTMLElement | undefined;

const renderDialog = (node: React.ReactElement): HTMLElement => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  flushSync(() => root!.render(node));
  return host;
};

afterEach(() => {
  if (root) flushSync(() => root!.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
});

const candidate = (over: Partial<SpellUnitCandidate> = {}): SpellUnitCandidate => ({
  id: 10,
  record: "test:unit/spearman",
  mine: true,
  card: unitCard({ id: 10, hp: 12, max_hp: 16, level: 1, level_label: "Regular", xp: 25, next_xp: 60 }),
  hits: 2,
  figures: 6,
  xp: 25,
  level: 1,
  levelLabel: "Regular",
  enchantments: [],
  eligible: true,
  ...over,
});

describe("unit target helpers", () => {
  it("recognizes unit target rules and filters by reach", () => {
    expect(isUnitTargetRule("own-unit")).toBe(true);
    expect(isUnitTargetRule("enemy-unit")).toBe(true);
    expect(isUnitTargetRule("unit")).toBe(true);
    expect(isUnitTargetRule("own-city")).toBe(false);
    expect(isUnitTargetRule("tile")).toBe(false);

    const units = [
      { id: 1, mine: true },
      { id: 2, mine: false },
      { id: 3, mine: true },
    ];
    expect(matchingTargetUnits("own-unit", units).map((u) => u.id)).toEqual([1, 3]);
    expect(matchingTargetUnits("enemy-unit", units).map((u) => u.id)).toEqual([2]);
    expect(matchingTargetUnits("unit", units).map((u) => u.id)).toEqual([1, 2, 3]);
    expect(matchingTargetUnits("own-city", units)).toEqual([]);
  });
});

describe("SpellUnitPickerDialog", () => {
  it("lists each unit with name, HP, rank/XP, enchantments, and eligibility", () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    const container = renderDialog(
      <SpellUnitPickerDialog
        picker={{
          decision: 42,
          rule: "own-unit",
          spell: "core:spell/heroism",
          units: [
            candidate({
              id: 10,
              enchantments: ["core:spell/heroism"],
              eligible: false,
            }),
            candidate({
              id: 11,
              record: "test:unit/halberdier",
              card: unitCard({ id: 11, hp: 18, max_hp: 20, level: 2, level_label: "Veteran", xp: 75, next_xp: 120 }),
              enchantments: ["core:spell/holy-weapon"],
              eligible: true,
            }),
          ],
        }}
        onPick={onPick}
        onClose={onClose}
      />,
    );

    const first = container.querySelector('button[data-unit-target="10"]') as HTMLButtonElement;
    const second = container.querySelector('button[data-unit-target="11"]') as HTMLButtonElement;
    expect(first.disabled).toBe(true);
    expect(second.disabled).toBe(false);
    expect(first.textContent).toContain("Already active");
    expect(first.textContent).toContain("12/16 HP");
    expect(second.textContent).toContain("18/20 HP");
    expect(second.textContent).toContain("Veteran, 75/120 experience");
    expect(second.textContent).toContain("Enchantments: Holy Weapon");

    flushSync(() => second.click());
    expect(onPick).toHaveBeenCalledWith(11);

    const closeBtn = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Close") as HTMLButtonElement;
    flushSync(() => closeBtn.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape", () => {
    const onClose = vi.fn();
    renderDialog(
      <SpellUnitPickerDialog
        picker={{
          decision: 42,
          rule: "own-unit",
          units: [candidate({ id: 10 }), candidate({ id: 11 })],
        }}
        onPick={() => {}}
        onClose={onClose}
      />,
    );
    flushSync(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
