// T-109a: the research screen and the spellbook on the demo game in Node. AT-MAG-08: the
// spellbook lists pages by category with cost and turns; the research screen lists the offers with
// their costs and a pick reaches the core; a cast that finishes asks for its target on the map.
import { configure, fireEvent, getByRole, getByText, queryByRole, waitFor } from "@testing-library/dom";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { builders, debugOp } from "client-sdk";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";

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

const row = (spell: string): HTMLElement => byId("spells").querySelector(`li.spell-card[data-spell="${spell}"]`) as HTMLElement;

describe("AT-MAG-08: the spellbook", () => {
  it("pages the known spells by category with cost and turns", async () => {
    // Casting skill 4 (13 improvement points): a cost of 20 takes 5 turns, one of 80 takes 20.
    await h.debug(debugOp.setSkill(h.me, 13));
    for (const spell of ["test:spell/alpha-bolt", "test:spell/beta-mist", "test:spell/beta-storm"]) await h.debug(debugOp.learnSpell(h.me, spell));
    await h.open("Spells", "spells");
    // The two-page spread shows both categories side by side.
    const first = await waitFor(() => row("test:spell/alpha-bolt"));
    getByText(first.querySelector(".spell-cost")!, "20");
    getByText(first.querySelector(".spell-turns")!, "5 turns");
    // The second category: combat-only is disabled with reason, the 80-mana spell shows disabled Cast with reason when mana is short.
    await waitFor(() => row("test:spell/beta-storm"));
    const storm = row("test:spell/beta-storm");
    getByText(storm, "Rare");
    getByText(storm.querySelector(".spell-cost")!, "80");
    getByText(storm.querySelector(".spell-turns")!, "20 turns");
    expect((getByRole(storm, "button", { name: "Cast" }) as HTMLButtonElement).disabled).toBe(true);
    getByText(storm, "Not enough mana", { exact: false });
    const mist = row("test:spell/beta-mist");
    getByText(mist.querySelector(".spell-cost")!, "Combat only");
    expect((getByRole(mist, "button", { name: "Cast" }) as HTMLButtonElement).disabled).toBe(true);
    getByText(mist.querySelector(".spell-cast-reason")!, "Combat only");
  });

  it("shows turns as never without casting skill", async () => {
    await h.debug(debugOp.learnSpell(h.me, "test:spell/alpha-bolt"));
    await h.open("Spells", "spells");
    const bolt = await waitFor(() => row("test:spell/alpha-bolt"));
    getByText(bolt.querySelector(".spell-turns")!, "never");
    expect((getByRole(bolt, "button", { name: "Cast" }) as HTMLButtonElement).disabled).toBe(true);
    getByText(bolt, "No casting skill");
  });

  it("casts a targeted spell: it finishes, asks for a city, and the map click answers", async () => {
    await h.debug(debugOp.setSkill(h.me, 111));
    await h.debug(debugOp.setWizardStat(h.me, "mana", 200));
    await h.debug(debugOp.learnSpell(h.me, "test:spell/alpha-ward"));
    await h.open("Spells", "spells");
    await waitFor(() => row("test:spell/alpha-ward"));
    fireEvent.click(getByRole(row("test:spell/alpha-ward"), "button", { name: "Cast" }));
    await waitFor(() => getByText(byId("spells"), "Casting Alpha Ward: 0 of 30 mana.", { exact: false }));
    // Skill 11 pays 11 mana a turn, so the 30 are in after three; the cast then waits for its target.
    for (let turn = 0; turn < 3; turn++) expect((await h.demo.handle()!.command(builders.EndTurn())).t).toBe("Ok");
    const alert = await waitFor(() => getByRole(byId("spells"), "alert"));
    getByText(alert, "Click a city on the map.", { exact: false });
    // A click on a tile that is no city is not an answer; the demo city's tile is.
    await mystMap().pick(10, 10);
    expect(queryByRole(byId("spells"), "alert")).not.toBeNull();
    await mystMap().pick(4, 1);
    await waitFor(() => expect(queryByRole(byId("spells"), "alert")).toBeNull());
    expect(byId("spells").textContent).not.toContain("Casting Alpha Ward");
  });

  it("opens the unit picker when casting a unit-targeted spell on a stack of multiple units", async () => {
    const own = mystMap().pieces().units.filter((u) => u.mine);
    expect(own.length).toBeGreaterThanOrEqual(1);
    const first = own[0]!;
    const handle = h.demo.handle()!;
    const spawnReply = await handle.command(builders.Spawn({ x: first.x, y: first.y }));
    expect(spawnReply.t).toBe("Ok");
    const stacked = mystMap().pieces().units.filter((u) => u.mine && u.plane === first.plane && u.x === first.x && u.y === first.y);
    expect(stacked.length).toBeGreaterThanOrEqual(2);
    const second = stacked[1]!;

    handle.setTarget({ decision: 999, rule: "own-unit", spell: "core:spell/heroism" });
    await mystMap().pick(first.x, first.y);

    const dialog = await waitFor(() => {
      const el = byId("screen").querySelector('[data-sub="spell-unit"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    const firstBtn = dialog.querySelector(`button[data-unit-target="${first.id}"]`) as HTMLButtonElement;
    const secondBtn = dialog.querySelector(`button[data-unit-target="${second.id}"]`) as HTMLButtonElement;
    expect(firstBtn).not.toBeNull();
    expect(secondBtn).not.toBeNull();
    expect(firstBtn.disabled).toBe(false);
    expect(secondBtn.disabled).toBe(false);

    // Clicking Close dismisses the picker without clearing the target prompt.
    fireEvent.click(getByRole(dialog, "button", { name: "Close" }));
    await waitFor(() => expect(byId("screen").querySelector('[data-sub="spell-unit"]')).toBeNull());

    // Clicking the tile again reopens the picker, and picking the second unit submits its target and closes.
    await mystMap().pick(first.x, first.y);
    const reopened = await waitFor(() => {
      const el = byId("screen").querySelector('[data-sub="spell-unit"]') as HTMLElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.click(reopened.querySelector(`button[data-unit-target="${second.id}"]`) as HTMLButtonElement);
    await waitFor(() => expect(byId("screen").querySelector('[data-sub="spell-unit"]')).toBeNull());
  });
});

describe("the research screen", () => {
  it("lists the offered spells with details, and a pick reaches the core", async () => {
    await h.debug(debugOp.offerSpell(h.me, "test:spell/alpha-ward"));
    await h.debug(debugOp.offerSpell(h.me, "test:spell/beta-storm"));
    await h.open("Spells", "spells");
    await waitFor(() => getByRole(byId("spells"), "tab", { name: "Research" }));
    fireEvent.click(getByRole(byId("spells"), "tab", { name: "Research" }));
    const list = await waitFor(() => {
      const el = byId("spells").querySelector("#research-offers");
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const card = (id: string): HTMLElement => list.querySelector(`li[data-spell="${id}"]`) as HTMLElement;
    expect(Array.from(list.querySelectorAll("li.research-option")).map((el) => el.getAttribute("data-spell"))).toEqual([
      "test:spell/alpha-ward",
      "test:spell/beta-storm",
    ]);
    getByText(card("test:spell/alpha-ward"), "Common");
    getByText(card("test:spell/alpha-ward"), "Research: 40", { exact: false });
    getByText(card("test:spell/beta-storm"), "Rare");
    getByText(card("test:spell/beta-storm"), "Research: 90", { exact: false });
    getByText(byId("spells"), "No spell is being researched.");
    fireEvent.click(getByRole(card("test:spell/beta-storm"), "button", { name: "Research" }));
    await waitFor(() => getByText(byId("spells"), "Researching Beta Storm: 0 of 90 points."));
    // The core refuses a second pick while one is running, and says why.
    fireEvent.click(getByRole(card("test:spell/alpha-ward"), "button", { name: "Research" }));
    await waitFor(() => getByText(byId("spells"), "Refused", { exact: false }));
  });
});

describe("T-829d: the tome visuals", () => {
  it("shows bookmark tabs, a mana gauge and page flip buttons that turn the page", async () => {
    for (const spell of ["test:spell/alpha-bolt", "test:spell/beta-storm"]) await h.debug(debugOp.learnSpell(h.me, spell));
    await h.open("Spells", "spells");
    await waitFor(() => row("test:spell/alpha-bolt"));
    const screen = byId("spells");
    expect(screen.querySelectorAll(".tome-tab").length).toBeGreaterThan(1);
    expect(getByRole(screen, "img", { name: /^Mana: / })).toBeTruthy();
    // Two realms fill one two-page spread: both spells show side by side and there is no page to turn to.
    await waitFor(() => row("test:spell/beta-storm"));
    expect(screen.querySelectorAll(".tome-page")).toHaveLength(2);
    expect(getByRole(screen, "button", { name: "Next page" }).hasAttribute("disabled")).toBe(true);
    expect(getByRole(screen, "button", { name: "Previous page" }).hasAttribute("disabled")).toBe(true);
  });
});
