// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import type { MagicView } from "client-sdk";
import { MagicScreenView } from "./magic-screen";
import type { PanelContext } from "./panel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

afterEach(() => {
  while (roots.length > 0) roots.pop()!.unmount();
  document.body.innerHTML = "";
});

async function mountMagic(view: MagicView): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  const ctx: PanelContext = {
    run: async () => undefined,
    say: () => undefined,
    message: undefined,
  };
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(
      createElement(MagicScreenView, {
        view,
        ctx,
        onClose: () => undefined,
      }),
    );
  });
  return host;
}

const sampleMagic = (over?: Partial<MagicView>): MagicView => ({
  wizard: 0,
  gold: 75,
  mana: 0,
  fame: 4,
  skill: 20,
  skill_points: 20,
  power: 10,
  banished: false,
  defeated: false,
  shares: [3, 4, 3],
  split: { mana: 330, research: 340, skill: 330, lock_mana: false, lock_research: false, lock_skill: false },
  alchemy: 2,
  books: [
    ["core:realm/sorcery", 3],
    ["core:realm/life", 2],
  ],
  wizardTraits: [],
  casting: null,
  researching: null,
  detect: false,
  enchantments: [],
  rivals: [
    {
      id: 1,
      treaty: 1,
      dp: 25,
      mood: 3,
      casting: null,
      gold: 40,
      mana: 15,
      fame: 3,
      banished: false, defeated: false, books: [["core:realm/chaos", 4]],
      wizardTraits: [],
      heroes: [],
      personality: null,
      objective: null,
      exchangeable: [],
      receivable: [],
    },
  ],
  ...over,
});

describe("T-911: Magic screen staves and unified summary", () => {
  it("shows a single unified resource and spellbook header without duplicate Power/Casting skill lines", async () => {
    const host = await mountMagic(sampleMagic());
    expect(host.querySelector("#magic-power")).toBeNull();
    expect(host.querySelector("#magic-power-readout")).toBeNull();
    const stock = host.querySelector("#magic-stock")!;
    expect(stock.textContent).toContain("Gold 75");
    expect(stock.textContent).toContain("Mana 0");
    expect(stock.textContent).toContain("Power / turn 10");
    expect(stock.textContent).toContain("Casting skill 20");
    expect(host.querySelectorAll("#magic-books .magic-book-pill")).toHaveLength(2);
    expect(host.querySelector('#magic-books [data-realm="sorcery"]')).not.toBeNull();
  });

  it("leaves alchemy to the Treasury and the rivals to the Wizards screen (UX-07, UX-20)", async () => {
    const host = await mountMagic(sampleMagic());
    expect(host.querySelector('[id*="alchemy"], [data-alchemy-dir]')).toBeNull();
    expect(host.querySelector(".rival-card, [data-talk]")).toBeNull();
  });
});
