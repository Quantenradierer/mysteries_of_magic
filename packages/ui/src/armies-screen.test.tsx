// T-870: the Armies list names each unit by its type and, for several of a kind, a short ordinal.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ArmiesView } from "client-sdk";
import { ArmiesScreenView } from "./armies-screen";

const unit = (id: number, record: string | null) => ({
  id,
  record,
  plane: 0,
  x: 0,
  y: 0,
  city: null,
  hero: false,
  hp: 4,
  max_hp: 4,
  moves_left: 2,
  status: "idle",
  upkeep: 1,
  food_upkeep: 1,
  mana_upkeep: 0,
  xp: 0,
  level: 0,
  level_label: null,
});

const view = (units: ArmiesView["units"]) =>
  ({ overflow: null, units, upkeep: 0, heroes: [], items: [], vault_cap: 0, hero_limit: 0 }) as unknown as ArmiesView;

const render = (units: ArmiesView["units"]) =>
  renderToStaticMarkup(
    <ArmiesScreenView
      data={{ armies: view(units), designer: null }}
      ctx={{ run: () => Promise.resolve(), say: () => undefined }}
      quote={() => Promise.resolve(null)}
    />,
  );

describe("T-870: unit rows show the type name and a short ordinal", () => {
  it("numbers several units of a kind and leaves a lone unit unnumbered", () => {
    const html = render([unit(1, "test:unit/spearman"), unit(2, "test:unit/spearman"), unit(3, "test:unit/spearman"), unit(4, null)]);
    expect(html).toContain("Spearman 1");
    expect(html).toContain("Spearman 2");
    expect(html).toContain("Spearman 3");
    // A unit with no record falls back to its id, never "undefined".
    expect(html).toContain("4");
    expect(html).not.toContain("undefined");
  });
  it("shows a single unit of a kind without an ordinal", () => {
    const html = render([unit(1, "test:unit/spearman")]);
    expect(html).toContain("Spearman");
    expect(html).not.toContain("Spearman 1");
  });
});