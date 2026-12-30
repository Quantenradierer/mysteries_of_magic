// @vitest-environment happy-dom
// UX-07: the Wizards screen, with the Historian's graph (T-830d, LP-08), the Astrologer and the Mirror in it.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PALETTES, type HistoryView, type MagicView, type RivalView } from "client-sdk";
import { english } from "i18n";
import aiContent from "../../../data/core-content/content/ai.json";
import data from "./advisors-data.json";
import { SERIES_DASHES } from "./chart-marks";
import { PowerGraph, WizardsScreenView, type WizardsHooks, type WizardsView } from "./wizards-screen";
import { forgetWizardNames, rememberWizardName } from "./wizard-names";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rival = (over: Partial<RivalView> = {}): RivalView => ({ id: 1, treaty: 1, dp: 25, mood: 3, casting: "test:spell/web", gold: 40, mana: 15, fame: 3, books: [["core:realm/chaos", 4]], wizardTraits: [], heroes: ["core:unit/kiri"], personality: null, objective: null, exchangeable: [], receivable: [], ...over }) as RivalView;
const magic = (over: Partial<MagicView> = {}): MagicView => ({ wizard: 0, gold: 75, mana: 12, fame: 4, skill: 20, power: 10, books: [["core:realm/sorcery", 3]], wizardTraits: [], detect: false, enchantments: [], rivals: [rival()], ...over }) as unknown as MagicView;
const history: HistoryView = { turn: 3, series: [{ wizard: 0, mine: true, points: [[1, 10], [2, 20], [3, 30]] }, { wizard: 1, mine: false, points: [[1, 5], [2, 8]] }] } as never;
const view = (over: Partial<WizardsView> = {}): WizardsView => ({ magic: magic(), strengths: [{ wizard: 0, mine: true, army: 10, power: 5, research: 4 }] as never, history, heroes: [], unmet: 0, ...over });

afterEach(() => {
  forgetWizardNames();
  document.body.innerHTML = "";
});
async function mount(v: WizardsView, hooks: Partial<WizardsHooks> = {}, run = vi.fn(async () => undefined)) {
  const host = document.createElement("div");
  document.body.append(host);
  await act(async () => createRoot(host).render(createElement(WizardsScreenView, { view: v, ctx: { run, say: () => undefined } as never, hooks: { onTalk: () => undefined, ...hooks } })));
  return { host, run };
}

describe("the Wizards screen (UX-07)", () => {
  it("shows the player first, then each rival met with its treaty, mood, strength and what is known", async () => {
    rememberWizardName(0, "Aldric");
    rememberWizardName(1, "Pyreus");
    const onTalk = vi.fn();
    const { host } = await mount(view({ unmet: 2 }), { onTalk });
    const rows = Array.from(host.querySelectorAll(".wizard-row"));
    expect(rows.map((r) => r.querySelector("h3")!.textContent)).toEqual([english.t("ui/wizards/you-named", { name: "Aldric" }), "Pyreus"]);
    expect(rows[1]!.querySelector(".gem")!.textContent).toBe(english.t("ui/magic/treaty/pact"));
    expect(rows[1]!.querySelector('.magic-book-pill[data-realm="chaos"]')).not.toBeNull();
    // The strengths of a wizard the core gives no row for stay unknown.
    expect(rows[0]!.querySelectorAll(".wizard-bar")).toHaveLength(3);
    expect(rows[1]!.querySelector(".wizard-strengths")!.textContent).toContain(english.t("ui/wizards/unknown"));
    expect(host.querySelector(".wizards-unmet")!.textContent).toBe(english.t("ui/wizards/unmet", { count: 2 }));
    await act(async () => host.querySelector<HTMLButtonElement>('[data-talk="1"]')!.click());
    expect(onTalk).toHaveBeenCalledWith(1);
  });

  it("names a rival's goal in the order of the ruleset, with its character and relation", async () => {
    const objectives = (aiContent as { objectives?: { id: string }[] }[]).flatMap((row) => row.objectives ?? []).map((o) => o.id);
    expect(data.objectives).toEqual(objectives);
    const { host } = await mount(view({ magic: magic({ rivals: [rival({ personality: "chaotic", objective: 3, dp: -12 })] }) }));
    const facts = host.querySelectorAll(".wizard-facts")[1]!.textContent!;
    for (const word of ["chaotic", "theurgist", "-12"]) expect(facts).toContain(word);
  });

  it("keeps a rival's stores and spell to itself until Detect Magic shows them", async () => {
    const without = (await mount(view())).host;
    expect(without.querySelector('[data-wizard="1"] .wizard-facts')!.textContent).not.toContain("40");
    expect(without.querySelector(".rival-casting")).toBeNull();
    const seen = (await mount(view({ magic: magic({ detect: true }) }))).host;
    expect(seen.querySelector('[data-wizard="1"] .wizard-facts')!.textContent).toContain("40");
    expect(seen.querySelector(".rival-casting")).not.toBeNull();
  });

  it("names a wizard without a name 'Unknown wizard', never by its number", async () => {
    const { host } = await mount(view({ magic: magic({ rivals: [rival({ id: 324 })] }) }));
    expect(host.textContent).not.toContain("324");
  });

  it("offers no talk with a wizard who is gone", async () => {
    const { host } = await mount(view({ magic: magic({ rivals: [rival({ defeated: true } as never)] }) }));
    expect(host.querySelector("[data-talk]")).toBeNull();
    expect(host.textContent).toContain(english.t("ui/wizards/defeated"));
  });

  it("lets the player choose the wizard a finished spell strikes", async () => {
    const { host, run } = await mount(view({ target: { decision: 9, spell: "test:spell/web" } }));
    expect(host.querySelector("[data-talk]")).toBeNull();
    await act(async () => host.querySelector<HTMLButtonElement>('[data-target="1"]')!.click());
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ t: "Decide", decision: 9 }));
  });

  it("opens on the player's own details from F9", async () => {
    const { host } = await mount(view({ section: "you" }));
    expect(Array.from(host.querySelectorAll<HTMLDetailsElement>(".wizard-row details")).map((d) => d.open)).toEqual([true, false]);
  });
});

describe("the power graph (T-830d)", () => {
  const draw = (h: HistoryView | null, palette?: (typeof PALETTES)[number]): HTMLElement => {
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(<PowerGraph history={h} palette={palette} />);
    return host;
  };
  it("tells the wizards apart by dash and end mark, not by colour alone", () => {
    const host = draw(history);
    const [a, b] = Array.from(host.querySelectorAll('svg[role="img"] g[data-wizard]'));
    expect(a!.querySelector("[data-marker]")!.getAttribute("data-marker")).not.toBe(b!.querySelector("[data-marker]")!.getAttribute("data-marker"));
    expect(a!.querySelector("polyline")!.getAttribute("points")!.split(" ")).toHaveLength(3);
    expect(new Set(SERIES_DASHES).size).toBe(SERIES_DASHES.length);
  });
  it("follows the colour-blind-safe palette", () => {
    const stroke = (p?: (typeof PALETTES)[number]) => draw(history, p).querySelector("polyline")!.getAttribute("stroke");
    expect(stroke(PALETTES[1])).toBe("#0072b2");
    expect(stroke()).not.toBe("#0072b2");
  });
  it("says so while there is no record yet", () => {
    expect(draw(null).textContent).toBe(english.t("ui/historian/none"));
  });
});
