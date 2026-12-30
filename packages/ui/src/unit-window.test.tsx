// The unit window as markup (UNT-02, T-107a). The core's answers and the clicks are checked in
// client-web's test/unit-window.test.ts.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UnitView } from "client-sdk";
import { unitCard } from "./unit-card.test.util";
import { UnitWindowView, nameOf } from "./unit-window";

const explanation = (value: number) => ({ stat: 212, value, scale: 3, parts: [], steps: [] }) as never;
const view: UnitView = {
  id: 4,
  plane: 0,
  x: 3,
  moves_left: 2,
  ranged: 0,
  ammo: 0,
  order: null,
  y: 0,
  mine: true,
  owner: 0,
  record: "test:unit/spearman",
  figures: 1,
  hits: 1,
  xp: 70,
  level: 2,
  level_label: "core:experience.veteran",
  stats: [
    { stat: 212, explanation: explanation(4000) },
    { stat: 213, explanation: explanation(3000) },
  ],
  enchantments: [{ id: 1, record: "core:spell/bless", upkeep: 1, cancel: true }],
  abilities: ["core:ability/first-strike"],
  card: unitCard({ id: 4, melee: 4, defence: 3, xp: 70, next_xp: 120, level: 2, level_label: "core:experience.veteran", abilities: [{ id: "core:ability/first-strike", value: null }, { id: "core:ability/thrown", value: 3 }] }),
};
const handlers = { onExplain() {}, onCancel() {}, onClose() {} };
const render = (props: Partial<Parameters<typeof UnitWindowView>[0]> = {}): string => renderToStaticMarkup(<UnitWindowView view={view} {...handlers} {...props} />);

describe("UnitWindowView", () => {
  it("shows nothing without a unit", () => {
    expect(render({ view: undefined })).toBe("");
  });

  it("shows the record, stats, experience, enchantments and abilities", () => {
    const html = render();
    // The name is the title; its rank stands under it, never its tile (UX-05).
    expect(html).toContain(">Spearman<");
    expect(html).toContain("Veteran, 70/120 experience");
    expect(html).not.toContain("at 3, 0");
    for (const [key, value] of [["figures", "8/8"], ["health", "8/8"], ["melee", "4"], ["defence", "3"], ["resistance", "4"], ["moves", "1/1"]]) {
      expect(html).toMatch(new RegExp(`data-number="${key}".*?<strong[^>]*>${value}</strong>`));
    }
    expect(html).toContain("Upkeep: 1 gold, 1 food each turn");
    expect(html).toContain("Thrown 3");
    expect(html).toContain("Bless (upkeep 1 mana)");
    expect(html).toContain("First Strike");
    expect(html).toContain('data-help="ability:core:ability/first-strike"');
  });

  it("opens the explain table of the chosen stat only", () => {
    expect(render()).not.toContain("<table");
    expect(render({ open: 212 })).toContain("<table");
  });

  it("offers Cancel only for an enchantment the seat cast, and has no empty boxes", () => {
    expect(render()).toContain(">Cancel<");
    const other: UnitView = { ...view, enchantments: [{ id: 2, record: "core:spell/bless", upkeep: 0, cancel: false }], abilities: [] };
    const html = render({ view: other });
    expect(html).not.toContain(">Cancel<");
    expect(html).not.toContain("None.");
    expect(render({ view: { ...view, enchantments: [] } })).not.toContain('id="unit-enchantments"');
  });

  it("names a recruit and humanizes a record the catalogue does not know", () => {
    const html = render({ view: { ...view, record: "test:unit/unlisted", card: unitCard({ record: "test:unit/unlisted" }) } });
    expect(html).toContain("Recruit, 0/20 experience");
    expect(nameOf("test:unit/unlisted")).toBe("Unlisted");
  });

  it("keeps Disband out of the way, in the More menu", () => {
    const html = render({ onDisband() {} });
    expect(html).toMatch(/<details class="unit-more"><summary[^>]*>More<\/summary>.*unit-disband-btn/);
  });
});
