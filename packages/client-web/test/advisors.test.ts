// UX-03, UX-07, UX-09, UX-20 (UI-08, T-111b, T-112): the nine parts of the old Info window in their new
// places, diplomacy and the news, on the demo game in Node. Every number shown is the core's.
import { configure, fireEvent, getByRole, getByText, queryByText, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { builders, debugOp } from "client-sdk";
import { english } from "i18n";
import { rememberWizardName } from "ui";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(async () => {
  // Unmount every React root, then let the scheduler drain before happy-dom goes away.
  h.demo.dispose();
  await new Promise((r) => setTimeout(r, 20));
});

const key = (k: string): void => {
  fireEvent.keyDown(document.body, { key: k });
};
const $ = <E extends HTMLElement = HTMLElement>(selector: string): E | null => document.querySelector<E>(selector);
const shown = <E extends HTMLElement = HTMLElement>(selector: string): Promise<E> => waitFor(() => $<E>(selector)!  ?? expect.fail(`no ${selector}`));

describe("AT-UI-07, UX-03: F1 to F9 lead to where each advisor's subject lives now", () => {
  it.each([
    ["F1", "#surveyor #surveyor-overlay"],
    ["F2", "#atlas #atlas-screen"],
    ["F3", "#spells section"],
    ["F4", "#wizards #wizards-screen .wizards-graph"],
    ["F5", "#wizards #wizards-screen .wizard-strengths"],
    ["F6", "#news"],
    ["F7", "#treasury #treasury-screen"],
    ["F8", "#cities #cities-vizier-toggle"],
    ["F9", "#wizards #wizards-screen .wizard-row details[open]"],
  ])("%s opens %s, and closes it again", async (k, selector) => {
    key(k);
    await shown(selector);
    key(k);
    await waitFor(() => {
      const el = $(selector);
      if (el && !el.closest("[hidden]")) expect.fail(`${selector} still open`);
    });
  });
});

describe("the Surveyor is a map mode (T-891, B-08)", () => {
  it("reports the square under the pointer without any coordinate input, and Esc leaves it", async () => {
    key("F1");
    await shown("#surveyor-pick");
    expect($("#surveyor input, #surveyor select")).toBeNull();
    (window as unknown as { mystMap: { hover?: (x: number, y: number) => void } }).mystMap.hover?.(3, 4);
    const tile = await shown("#surveyor-tile");
    expect(tile.textContent).not.toMatch(/\b3, 4\b/);
    key("Escape");
    await waitFor(() => expect($("#surveyor-overlay")).toBeNull());
    expect($('[data-top="7"]')?.getAttribute("aria-pressed") ?? "false").toBe("false");
  });
});

describe("the Treasury (UX-20)", () => {
  it("opens from the gold and the mana total", async () => {
    for (const total of ["#totals-gold button", "#totals-mana button"]) {
      fireEvent.click(await shown(total));
      await shown("#treasury-screen");
      fireEvent.click(getByRole($("#treasury-screen")!, "button", { name: english.t("ui/button/close") }));
      await waitFor(() => expect(byId("treasury").hidden).toBe(true));
    }
  });

  it("sets the ruleset's tax rate through the core and converts gold to mana", async () => {
    await h.debug(debugOp.giveGold(h.me, 100));
    key("F7");
    await shown("#tax-steps button");
    const submit = vi.spyOn(h.core, "submit");
    const step = document.querySelectorAll<HTMLButtonElement>("#tax-steps button")[2]!;
    const rate = step.dataset.step;
    fireEvent.click(step);
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "WizardSetTax" })));
    await waitFor(() => expect($("#tax-steps [aria-checked='true']")?.dataset.step).toBe(rate));
    submit.mockRestore();
    const mana = (): number => Number($("#treasury-mana h3 .stat-num")!.textContent);
    const before = mana();
    fireEvent.click(byId("alchemy-convert"));
    await waitFor(() => expect(mana()).toBeGreaterThan(before));
  });

  it("sets the tax rate and the Grand Vizier in the Cities table too", async () => {
    key("F8");
    const box = await shown<HTMLInputElement>("#cities-vizier-toggle");
    const submit = vi.spyOn(h.core, "submit");
    fireEvent.click(box);
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "WizardSetAutoProduction" })));
    fireEvent.click($('#cities .cities-tax [data-step="0"]')!);
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "WizardSetTax", half_gold: 0n })));
    submit.mockRestore();
  });
});

describe("AT-DIP-03, T-111b: the Wizards screen (UX-07)", () => {
  const open = async (): Promise<HTMLElement> => {
    await h.open("Wizards", "wizards");
    return byId("wizards");
  };

  it("shows the treaty gem and the mood of each wizard met", async () => {
    await open();
    // The demo's two stacks stand next to each other, so the wizards have met already.
    for (const [pact, gem] of [[0, "No treaty"], [1, "Wizard Pact"], [2, "Alliance"], [3, "War"]] as const) {
      await h.debug(debugOp.setRelation(h.rival, h.me, pact, 30, true));
      await waitFor(() => getByText(byId("wizards"), gem));
    }
    getByText(byId("wizards"), "friendly");
  });

  it("shows the spell a rival casts only while Detect Magic is in effect", async () => {
    await h.debug(debugOp.setRelation(h.rival, h.me, 0, 0, true));
    await h.debug(debugOp.learnSpell(h.rival, "test:spell/alpha-bolt"));
    // Seat 0 ends its turn, so seat 1 may cast; its end closes the round.
    expect((await h.core.submit(0, builders.EndTurn())).t).toBe("Ok");
    expect((await h.core.submit(1, builders.SpellCast({ wizard: h.rival, spell: "test:spell/alpha-bolt", extra_mana: 0 }))).t).toBe("Ok");
    expect((await h.core.submit(1, builders.EndTurn())).t).toBe("Ok");
    await h.demo.handle()!.refresh();
    await open();
    expect(queryByText(byId("wizards"), "casting Alpha Bolt", { exact: false })).toBeNull();
    await h.debug(debugOp.addWorldEnchantment(h.me, "test:spell/detect-magic", 2));
    await waitFor(() => getByText(byId("wizards"), "casting Alpha Bolt", { exact: false }));
  });

  it("talks to a wizard the seat has met and sends the chosen proposal", async () => {
    // T-870: the seat has named the rival, so the screen shows the name, never the raw id.
    rememberWizardName(h.rival, "TestName");
    await open();
    fireEvent.click(await shown(`#wizards [data-talk="${h.rival}"]`));
    const box = await waitFor(() => getByRole(byId("diplomacy"), "dialog"));
    getByText(box, "Diplomacy with TestName");
    // The audience chamber shows the wizard's face.
    expect(getByRole(box, "img", { name: "Portrait of TestName" }).querySelector(".wizard-portrait")).not.toBeNull();
    const submit = vi.spyOn(h.core, "submit");
    fireEvent.click(getByRole(box, "button", { name: "Propose Wizard Pact" }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "DiploPropose" })));
    submit.mockRestore();
    fireEvent.click(getByRole(box, "button", { name: "Good Bye" }));
    await waitFor(() => expect(queryByText(byId("diplomacy"), "Diplomacy with TestName")).toBeNull());
  });
});

describe("AT-TRN-03, UX-09, UX-11: the news lists what was built and shows the place", () => {
  it("opens beside the map without a dialog, names the city, and 'Show' centres the map on it", async () => {
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    await h.debug(debugOp.giveGold(h.me, 500));
    await h.demo.handle()!.command(builders.CitySetBuild({ city: city.id, item: "test:unit/spearman" }));
    expect((await h.demo.handle()!.command(builders.CityBuy({ city: city.id }))).t).toBe("Ok");
    expect((await h.core.submit(0, builders.EndTurn())).t).toBe("Ok");
    expect((await h.core.submit(1, builders.EndTurn())).t).toBe("Ok");
    await h.demo.handle()!.refresh();
    const line = await shown('#news [data-news="ui/report/build-completed"]');
    expect(document.querySelector('#dialogs [role="dialog"]')).toBeNull();
    expect(line.textContent).not.toMatch(/City \d/);
    await mystMap().pick(12, 12);
    key("End");
    const before = mystMap().origin();
    fireEvent.click(line.querySelector("button")!);
    await waitFor(() => expect(mystMap().origin()).not.toEqual(before));
  });
});
