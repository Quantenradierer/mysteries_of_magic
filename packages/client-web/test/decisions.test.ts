// T-111, T-111a: the decision dialogs on the demo game in Node: the page's own `mountDemo`
// wiring over the shipped WASM module. Decisions are opened through the `OpenDecision` debug op; the
// answers, the gold, the heroes and the units are the core's.
import { configure, fireEvent, getByRole, getByText, queryByRole, queryByText, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { builders, debugOp } from "client-sdk";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";
import { orderFirstBuild } from "./town";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(() => {
  h.demo.help.dispose();
  h.demo.screen.dispose();
});

const dialog = (): HTMLElement => getByRole(byId("dialogs"), "dialog");
const noDialog = (): void => {
  expect(queryByRole(byId("dialogs"), "dialog")).toBeNull();
};
const open = (kind: string, options: string[], dflt: string, parts: Parameters<typeof debugOp.openDecision>[4] = {}) => h.debug(debugOp.openDecision(0, kind, options, dflt, parts));
const gold = async (): Promise<number> => (await h.core.magicView(0))!.gold;
const heroes = async (): Promise<number> => (await h.core.armiesView(0))!.heroes.length;
const click = (name: string | RegExp): void => {
  fireEvent.click(getByRole(dialog(), "button", { name }));
};

describe("T-111: the generic decision dialog", () => {
  it("shows an open decision with its options and deadline, and answers it", async () => {
    await open("test:probe", ["a", "b"], "b");
    const box = await waitFor(dialog);
    getByText(box, "Decision: Test prompt");
    getByText(box, "Answer within 1 turns, or the default answer (Option B) is given.");
    getByRole(box, "button", { name: "Option B (default)" });
    const before = (await h.core.decisions(0))!;
    expect(before.map((d) => [d.kind, d.options, d.default])).toEqual([["test:probe", ["a", "b"], "b"]]);
    click("Option A");
    await waitFor(noDialog);
    expect(await h.core.decisions(0)).toEqual([]);
  });

  it("shows the next decision once one is answered, and a kind nobody registered is refused by the core", async () => {
    await open("test:probe", ["a", "b"], "b");
    await open("test:probe", ["a", "b"], "a");
    await waitFor(dialog);
    click("Option A");
    await waitFor(() => getByRole(byId("dialogs"), "button", { name: "Option A (default)" }));
    const reply = await h.core.submit(0, builders.Debug({ op: debugOp.openDecision(0, "mod:no-such-kind", ["x"], "x") }));
    expect(reply.t).toBe("Rejected");
  });
});

describe("T-111a: site confirmation", () => {
  it("names the guardians and lets the seat decline or fight", async () => {
    await open("encounter.enter", ["no", "yes"], "no", { lists: [["core:encounter/guardians", ["test:unit/spearman", "test:unit/hero"]], ["core:encounter/site", ["0", "7", "2"]]] });
    const box = await waitFor(dialog);
    getByText(box, /^The site is guarded by .*spearman.*, .*hero.* Fight them\?$/i);
    getByText(box, "The site stands in the wilds of Solarius.");
    click("No (default)");
    await waitFor(noDialog);
  });

  it("calls the guardians unknown when none is scouted", async () => {
    await open("encounter.enter", ["no", "yes"], "no");
    getByText(await waitFor(dialog), "The guardians are unknown. Fight them?");
  });
});

describe("T-111a: offers", () => {
  const offerParts = (parts: { texts?: [string, string][]; numbers?: [string, number][]; lists?: [string, string[]][] }) => ({
    ...parts,
    numbers: [["core:offer/wizard", h.me] as [string, number], ...(parts.numbers ?? [])],
  });
  beforeEachFortress();

  function beforeEachFortress(): void {
    beforeEach(async () => {
      const city = mystMap().pieces().cities.find((c) => c.mine)!;
      await h.debug(debugOp.setCityInt(city.id, "core:component/fortress", 1));
      await h.debug(debugOp.giveGold(h.me, 500));
    });
  }

  it("a hero offer can be accepted: the fee is paid and the hero joins", async () => {
    const before = await gold();
    await open("core:decision/hero", ["accept", "decline"], "decline", offerParts({ texts: [["core:offer/record", "test:unit/hero"]], numbers: [["core:offer/level", 1], ["core:offer/price", 30]] }));
    const box = await waitFor(dialog);
    // What it brings and what it costs, now and every turn (UX-13).
    expect(box.querySelector(".offer-card")!.textContent).toBe("Hero");
    expect(box.querySelector('[data-cost="price"]')!.textContent).toContain("30 gold");
    expect(box.querySelector('[data-cost="upkeep"]')!.textContent).toContain("gold");
    expect(box.querySelector('[data-number="melee"]')).not.toBeNull();
    getByText(box, "First Strike");
    click("Hire");
    await waitFor(noDialog);
    expect(await heroes()).toBe(1);
    expect(await gold()).toBe(before - 30);
  });

  it("a hero offer can be rejected: nothing is paid and no hero comes", async () => {
    const before = await gold();
    await open("core:decision/hero", ["accept", "decline"], "decline", offerParts({ texts: [["core:offer/record", "test:unit/hero"]], numbers: [["core:offer/level", 0], ["core:offer/price", 30]] }));
    await waitFor(dialog);
    click("Reject");
    await waitFor(noDialog);
    expect(await heroes()).toBe(0);
    expect(await gold()).toBe(before);
  });

  it("mercenaries are hired for the price, and the merchant's item goes to the vault", async () => {
    const units = async (): Promise<number> => (await h.core.armiesView(0))!.units.length;
    const before = { gold: await gold(), units: await units() };
    await open("core:decision/mercenary", ["accept", "decline"], "decline", offerParts({ texts: [["core:offer/record", "test:unit/spearman"]], numbers: [["core:offer/count", 2], ["core:offer/xp", 20], ["core:offer/price", 40]] }));
    getByText(await waitFor(dialog), "2 × Spearman");
    click("Hire");
    await waitFor(noDialog);
    expect(await units()).toBe(before.units + 2);
    expect(await gold()).toBe(before.gold - 40);

    await open("core:decision/merchant", ["accept", "decline"], "decline", offerParts({ texts: [["core:offer/record", "test:item/sword"]], lists: [["core:offer/powers", ["test:power/spark"]]], numbers: [["core:offer/value", 100], ["core:offer/price", 60]] }));
    const box = await waitFor(dialog);
    getByText(box, "Spark");
    click("Accept");
    await waitFor(noDialog);
    expect((await h.core.armiesView(0))!.items.map((i) => i.record)).toContain("test:item/sword");
    expect(await gold()).toBe(before.gold - 100);
  });
});

describe("T-111a: raze or occupy", () => {
  it("asks about the captured city and sends the answer", async () => {
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    await open("conquest.razeOrOccupy", ["occupy", "raze"], "occupy", { numbers: [["core:conquest/city", city.id], ["core:conquest/wizard", h.me]] });
    const box = await waitFor(dialog);
    getByText(box, `City ${city.id} is yours.`, { exact: false });
    // The demo has no conquest in progress, so the core refuses the answer: the dialog sends it and says why.
    const submit = vi.spyOn(h.core, "submit");
    click("Raze");
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "Decide" })));
    submit.mockRestore();
  });
});

describe("T-111a: research pick, level-up and treasure", () => {
  it("opens the research pick when a turn ends with spells offered and none picked, and Pick sends ResearchPick", async () => {
    await orderFirstBuild(h.core, h.demo);
    await h.debug(debugOp.offerSpell(h.me, "test:spell/alpha-bolt"));
    h.demo.screen.press({ key: "Enter" });
    const box = await waitFor(dialog);
    getByText(box, "Choose a spell to research");
    fireEvent.click(getByRole(box, "button", { name: "Research" }));
    await waitFor(noDialog);
    expect((await h.core.spellsView(0))!.researching).toBe("test:spell/alpha-bolt");
  });

  it("hides the research dialog while a battle is active and does not re-open it mid-battle", async () => {
    await h.debug(debugOp.offerSpell(h.me, "test:spell/alpha-bolt"));
    await h.demo.raise({ t: "research", wizard: h.me });
    await waitFor(dialog);

    // Starting a battle hides any open dialog and keeps concurrent raise() calls hidden.
    await mystMap().pick(3, 0);
    await mystMap().pick(3, 1);
    await mystMap().pick(3, 1);
    await waitFor(() => expect(byId("screen").hidden).toBe(true));
    expect(queryByRole(byId("dialogs"), "dialog")).toBeNull();
    expect(byId("dialogs").hidden).toBe(true);

    await h.demo.raise({ t: "research", wizard: h.me });
    expect(queryByRole(byId("dialogs"), "dialog")).toBeNull();
    expect(byId("dialogs").hidden).toBe(true);
  });

  it("shows no treasure scroll for a tile without a cleared site", async () => {
    await h.demo.raise({ t: "battle", x: 3, y: 1 });
    expect(queryByText(byId("dialogs"), "Treasure")).toBeNull();
  });

  it("shows AI diplomatic proposal with Accept / Reject and sends Decide (T-115d)", async () => {
    await open("core:decision/treaty", ["accept", "decline"], "decline", {
      numbers: [["core:treaty/from", h.rival], ["core:treaty/offer", 0]],
    });
    const box = await waitFor(() => getByRole(byId("dialogs"), "dialog", { name: "A wizard proposes a treaty" }));
    getByText(box, `Wizard ${h.rival} proposes a Wizard Pact: neither of you attacks the other.`);
    const submit = vi.spyOn(h.core, "submit");
    fireEvent.click(getByRole(box, "button", { name: "Accept" }));
    await waitFor(() => expect(submit).toHaveBeenCalledWith(0, expect.objectContaining({ t: "Decide" })));
    submit.mockRestore();
  });
});
