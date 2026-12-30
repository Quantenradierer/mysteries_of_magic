// @vitest-environment happy-dom
// T-916: Diplomacy Panel & ConfirmDialog, UnitWindow InfoIcon & no duplicate title,
// ItemDesigner icon picker & power counter & preview, Decision offer affordability, ScoreTable headers.
import { setSkinResolver } from "./skin-image";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DecisionRow, DesignerView, QuoteView, ScoreBreakdownView, UnitView } from "client-sdk";
import { english } from "i18n";
import { ScoreTable } from "./announcements";
import { HeroDecision, MercenaryDecision, MerchantDecision, TreasureDialog } from "./decisions";
import { DiplomacyScreenView, type DiplomacyView } from "./diplomacy-screen";
import { ItemDesignerView } from "./item-designer";
import { unitCard } from "./unit-card.test.util";
import { UnitWindowView } from "./unit-window";

afterEach(() => {
  document.body.innerHTML = "";
});

async function mount(node: React.ReactElement): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => {
    createRoot(host).render(node);
  });
  return host;
}

describe("T-916 Diplomacy Panel, Portrait, ConfirmDialog, and Reserves", () => {
  const diploView: DiplomacyView = {
    wizard: 0,
    gold: 40,
    mana: 20,
    rival: {
      id: 2,
      treaty: 2,
      dp: 10,
      mood: 2,
      casting: null,
      books: [],
      wizardTraits: [],
      gold: 0,
      mana: 0,
      fame: 0,
      heroes: [],
      personality: null,
      objective: null,
      defeated: false,
      banished: false,
      exchangeable: [],
      receivable: [],
    },
  };

  it("wraps in Panel, shows banner crest + mood badge, and requires ConfirmDialog for War and BreakAlliance", async () => {
    const onPropose = vi.fn();
    const host = await mount(<DiplomacyScreenView view={diploView} onPropose={onPropose} onClose={() => undefined} />);

    expect(host.querySelector("#diplomacy-screen[data-panel]")).not.toBeNull();
    expect(host.querySelector(".rival-crest[data-banner]")).not.toBeNull();
    expect(host.querySelector(".rival-mood")?.textContent).toBe(english.t("ui/mood/neutral"));

    // War is blocked by ConfirmDialog until Yes is clicked.
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="War"]')!.click();
    });
    expect(onPropose).not.toHaveBeenCalled();
    expect(host.querySelector('[data-confirm="war"]')).not.toBeNull();

    // Cancel returns without proposing.
    await act(async () => {
      const no = Array.from(host.querySelectorAll('[data-confirm="war"] button')).find((b) => b.textContent === english.t("ui/confirm/no"))!;
      (no as HTMLButtonElement).click();
    });
    expect(onPropose).not.toHaveBeenCalled();
    expect(host.querySelector('[data-confirm="war"]')).toBeNull();

    // Re-open War and confirm Yes.
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="War"]')!.click();
    });
    await act(async () => {
      const yes = Array.from(host.querySelectorAll('[data-confirm="war"] button')).find((b) => b.textContent === english.t("ui/confirm/yes"))!;
      (yes as HTMLButtonElement).click();
    });
    expect(onPropose).toHaveBeenCalledWith("War");

    // Tribute shows reserve and disables submit when default 50 > gold 40.
    await act(async () => {
      host.querySelector<HTMLButtonElement>('[data-offer="Tribute"]')!.click();
    });
    expect(host.querySelector("#diplomacy-tribute-reserve")?.textContent).toContain("40");
    expect(host.querySelector("#diplomacy-tribute-reason")?.textContent).toContain("40");
    expect(host.querySelector<HTMLButtonElement>("#diplomacy-tribute-send")!.disabled).toBe(true);
  });
});

describe("T-916 UnitWindow Panel, no duplicate title, sprite, and InfoIcon", () => {
  const unitView: UnitView = {
    id: 7,
    plane: 0,
    x: 4,
    moves_left: 2,
    ranged: 0,
    ammo: 0,
    order: null,
    y: 9,
    mine: true,
    owner: 0,
    record: "test:unit/spearman",
    figures: 4,
    hits: 2,
    xp: 30,
    level: 1,
    level_label: null,
    stats: [{ stat: 212, explanation: { stat: 212, value: 3000, scale: 3, parts: [], steps: [] } as never }],
    enchantments: [],
    abilities: [],
    card: unitCard({ id: 7 }),
  };

  it("frames UnitWindowView in Panel, shows its rank under the title, and opens a number from its tile", () => {
    const html = renderToStaticMarkup(
      <UnitWindowView view={unitView} onExplain={() => undefined} onCancel={() => undefined} onClose={() => undefined} />,
    );
    expect(html).toContain('id="unit-window-panel"');
    expect(html).toContain('data-panel=""');
    expect(html).toContain("Recruit, 0/20 experience");
    expect(html).not.toContain("at 4, 9");
    expect(html).toMatch(/<button type="button" class="unit-number unit-number-btn" data-stat="212"/);
    expect(html).toContain("unit-window-sprite");
  });
});

describe("T-916 ItemDesigner visual icons, filterable powers, live counter, and preview", () => {
  const designerView: DesignerView = {
    casting: false,
    open: true,
    mana: 500,
    max_powers: 2,
    icons: 4,
    name_max: 24,
    max_charges: 4,
    types: [{ id: "test:item/sword", base: 100, bonus_cost: 25, numeric_cost_pct: 100, kind: null }],
    powers: [
      { id: "core:power/flaming", cost: 40 },
      { id: "core:power/haste", cost: 120 },
      { id: "core:power/wraith-form", cost: 200 },
    ],
    spells: [],
  };
  const quote: QuoteView = {
    ok: true,
    base: 100,
    bonus: 0,
    powers: [],
    spell: 0,
    value: 100,
    reduction_pct: 0,
    paid: 100,
    error: null,
  };
  const ctx = { run: async () => undefined, say: () => undefined };

  it("renders visual icon radiogroup, power search filter, Selected N / max counter, pagination, and preview card inside Panel", async () => {
    const manyPowers = [
      ...designerView.powers,
      { id: "core:power/defense-1", cost: 30 },
      { id: "core:power/defense-2", cost: 60 },
      { id: "core:power/attack-1", cost: 30 },
      { id: "core:power/attack-2", cost: 60 },
      { id: "core:power/to-hit-1", cost: 40 },
      { id: "core:power/resistance-1", cost: 50 },
    ];
    const pagedView: DesignerView = { ...designerView, powers: manyPowers };
    const host = await mount(<ItemDesignerView view={pagedView} ctx={ctx} quote={async () => quote} onClose={() => undefined} />);
    expect(host.querySelector("#item-designer[data-panel]")).not.toBeNull();
    expect(host.querySelector("#designer-type")).not.toBeNull();
    expect(host.querySelector("#designer-item-name")).not.toBeNull();
    expect(host.querySelectorAll('#designer-icon [role="radio"]').length).toBe(4);
    expect(host.querySelector("#designer-power-count")?.textContent).toBe("Selected: 0 / 2");
    expect(host.querySelector("#designer-power-page")?.textContent).toBe("Page 1 of 2");
    expect(host.querySelector<HTMLButtonElement>("#designer-power-back")!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>("#designer-power-forward")!.disabled).toBe(false);
    expect(host.querySelectorAll("#designer-powers li").length).toBe(8);

    // Advance to page 2 -> shows the remaining 1 power and disables forward.
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#designer-power-forward")!.click();
    });
    expect(host.querySelector("#designer-power-page")?.textContent).toBe("Page 2 of 2");
    expect(host.querySelectorAll("#designer-powers li").length).toBe(1);
    expect(host.querySelector<HTMLButtonElement>("#designer-power-forward")!.disabled).toBe(true);

    // Return to page 1.
    await act(async () => {
      host.querySelector<HTMLButtonElement>("#designer-power-back")!.click();
    });
    expect(host.querySelector("#designer-power-page")?.textContent).toBe("Page 1 of 2");

    // Select 2 powers -> counter updates to 2 / 2 and 3rd checkbox disables.
    const boxes = host.querySelectorAll<HTMLInputElement>('#designer-powers input[type="checkbox"]');
    await act(async () => {
      boxes[0]!.click();
    });
    await act(async () => {
      boxes[1]!.click();
    });
    expect(host.querySelector("#designer-power-count")?.textContent).toBe("Selected: 2 / 2");
    expect(host.querySelectorAll<HTMLInputElement>('#designer-powers input[type="checkbox"]')[2]!.disabled).toBe(true);
    expect(host.querySelector("#designer-preview")).not.toBeNull();
    expect(host.querySelector("#designer-name")?.textContent).not.toContain("Name:");

    // Filter search narrows list without losing selection state.
    const search = host.querySelector<HTMLInputElement>("#designer-power-search")!;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(search, "Haste");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelectorAll("#designer-powers li").length).toBe(1);
    expect(host.querySelector("#designer-powers")?.textContent).toContain("Haste");
    expect(host.querySelector("#designer-power-page")?.textContent).toBe("Page 1 of 1");

    // Clear filter button restores page 1 of 2, and selected power chip removes power.
    await act(async () => {
      host.querySelector<HTMLButtonElement>(".designer-power-clear")!.click();
    });
    expect(host.querySelectorAll("#designer-powers li").length).toBe(8);
    expect(host.querySelectorAll(".designer-power-chip").length).toBe(2);
    await act(async () => {
      host.querySelector<HTMLButtonElement>(".designer-power-chip")!.click();
    });
    expect(host.querySelector("#designer-power-count")?.textContent).toBe("Selected: 1 / 2");
  });

  it("starts a cast the mana in hand cannot cover, has bonus & charge steppers, and shows a refusal", async () => {
    const lowManaView: DesignerView = { ...designerView, mana: 40 };
    const host = await mount(<ItemDesignerView view={lowManaView} ctx={ctx} quote={async () => quote} onClose={() => undefined} />);
    // The cost is paid over turns, so 40 mana is enough to start a cast of 100.
    expect(host.querySelector(".designer-cast-note")).not.toBeNull();
    expect(host.querySelector<HTMLButtonElement>("#designer-create")!.disabled).toBe(false);

    // Bonus stepper increments #designer-bonus input.
    const inc = host.querySelector<HTMLButtonElement>('button[aria-label="Increase bonus"]')!;
    await act(async () => {
      inc.click();
    });
    expect(host.querySelector<HTMLInputElement>("#designer-bonus")!.value).toBe("1");

    // A view with spells offers them.
    const spellView: DesignerView = { ...designerView, spells: [{ id: "core:spell/fireball", cost: 15 }] };
    const richHost = await mount(<ItemDesignerView view={spellView} ctx={ctx} quote={async () => quote} onClose={() => undefined} />);
    // Selecting a spell reveals #designer-charges with stepper controls.
    const spellSelect = richHost.querySelector<HTMLSelectElement>("#designer-spell")!;
    await act(async () => {
      spellSelect.value = "core:spell/fireball";
      spellSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(richHost.querySelector<HTMLInputElement>("#designer-charges")!.value).toBe("1");
    await act(async () => {
      richHost.querySelector<HTMLButtonElement>('button[aria-label="Increase charges"]')!.click();
    });
    expect(richHost.querySelector<HTMLInputElement>("#designer-charges")!.value).toBe("2");

    // Refused quote shows #designer-refusal and disables #designer-create.
    const refusedQuote: QuoteView = { ...quote, ok: false, error: { t: "TooExpensive" } as never };
    const refusedHost = await mount(<ItemDesignerView view={designerView} ctx={ctx} quote={async () => refusedQuote} onClose={() => undefined} />);
    expect(refusedHost.querySelector("#designer-refusal")).not.toBeNull();
    expect(refusedHost.querySelector<HTMLButtonElement>("#designer-create")!.disabled).toBe(true);
  });
});

describe("T-916 Decision offer affordability, Panel notices, and ScoreTable headers", () => {
  const ctx = { run: async () => undefined, say: () => undefined };
  const row = (kind: string, parts: [string, string[]][]): DecisionRow => ({
    id: 1,
    kind,
    options: ["accept", "decline"],
    default: "decline",
    deadline: 0,
    turn: 1,
    parts,
  });

  it("shows player gold reserve and disables unaffordable Accept/Hire buttons with a reason", () => {
    const heroHtml = renderToStaticMarkup(
      <HeroDecision
        row={row("core:decision/hero", [["core:offer/record", ["test:unit/hero"]], ["core:offer/level", ["2"]], ["core:offer/price", ["100"]]])}
        ctx={ctx}
        gold={50}
      />,
    );
    expect(heroHtml).toContain('data-panel=""');
    expect(heroHtml).toContain(`<dd>${english.t("ui/offer/gold-amount", { amount: 50 })}`);
    expect(heroHtml).toContain(english.t("ui/offer/not-enough-gold", { gold: 50, price: 100 }));
    expect(heroHtml).toMatch(/<button[^>]*data-answer="accept"[^>]*disabled=""/);

    const merchantHtml = renderToStaticMarkup(
      <MerchantDecision
        row={row("core:decision/merchant", [["core:offer/record", ["test:item/sword"]], ["core:offer/value", ["100"]], ["core:offer/price", ["200"]]])}
        ctx={ctx}
        gold={250}
      />,
    );
    expect(merchantHtml).toContain(`<dd>${english.t("ui/offer/gold-amount", { amount: 250 })}`);
    expect(merchantHtml).not.toMatch(/<button[^>]*data-answer="accept"[^>]*disabled=""/);

    const mercHtml = renderToStaticMarkup(
      <MercenaryDecision
        row={row("core:decision/mercenary", [["core:offer/record", ["test:unit/spearman"]], ["core:offer/count", ["2"]], ["core:offer/xp", ["0"]], ["core:offer/price", ["80"]]])}
        ctx={ctx}
        gold={30}
      />,
    );
    expect(mercHtml).toContain(english.t("ui/offer/not-enough-gold", { gold: 30, price: 80 }));
  });

  it("renders notice dialogs in shared Panel chrome and ScoreTable with thead headers + highlighted total row", () => {
    expect(renderToStaticMarkup(<TreasureDialog rows={[]} onOk={() => undefined} />)).toContain('data-panel=""');

    const b: ScoreBreakdownView = {
      wizard: 0, spells_known: 1, spells_points: 2, population: 10, population_points: 10, wizards_defeated: 0, defeated_points: 0,
      fame: 5, fame_points: 5, turn: 10, turn_points: 2, mastery_points: 0, raw: 19, difficulty: 1, difficulty_pct: 100, score: 19, percent: 50,
    };
    const scoreHtml = renderToStaticMarkup(<ScoreTable b={b} />);
    expect(scoreHtml).toContain("<thead>");
    expect(scoreHtml).toContain(english.t("ui/score/col-category"));
    expect(scoreHtml).toContain(english.t("ui/score/col-count"));
    expect(scoreHtml).toContain(english.t("ui/score/col-points"));
    expect(scoreHtml).toContain('data-term="total" class="score-total-row"');
  });
});
