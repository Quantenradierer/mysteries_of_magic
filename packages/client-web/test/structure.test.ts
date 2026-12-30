// UX-01, UX-09, B-11, B-12: what waits for the player and the news, wired to a game as the page does it.
import { configure, fireEvent, waitFor } from "@testing-library/dom";
import { english } from "i18n";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { debugOp } from "client-sdk";
import type { StoredNews } from "ui";
import { closeCores } from "./node-core";
import { byId, mystMap, startHarness, type Harness } from "./screens-harness";
import { startFirstBuild } from "./town";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(async () => {
  h.demo.dispose();
  await new Promise((r) => setTimeout(r, 20));
});
const line = (kind: string): HTMLButtonElement | null => document.querySelector(`.waiting-row[data-waiting="${kind}"]`);

describe("Waiting for you (UX-01)", () => {
  it("lists the idle city and unit; each line leads to its place, and settling it takes the line away", async () => {
    await waitFor(() => expect(line("city")).not.toBeNull());
    expect(line("units")).not.toBeNull();
    fireEvent.click(line("units")!);
    await waitFor(() => expect(document.querySelector(".order-buttons")).not.toBeNull());
    fireEvent.click(document.querySelector('[data-order="Sentry"]')!);
    await waitFor(() => expect(line("units")).toBeNull());
    fireEvent.click(line("city")!);
    await waitFor(() => expect(document.getElementById("town-book")).not.toBeNull());
    await startFirstBuild();
    await waitFor(() => expect(line("city")).toBeNull());
  });

  it("prompts for idle cities before Next turn, then steps through units to Next turn (, )", async () => {
    await waitFor(() => expect(document.querySelector(".waiting")).not.toBeNull());
    expect(document.querySelector(".next-up")).toBeNull();
    const next = document.querySelector<HTMLButtonElement>(".next-turn button")!;
    expect(next.disabled).toBe(false);
    // Idle city comes before units/turn and cannot be skipped until a build is chosen.
    expect(next.dataset.turnStep).toBe("city");
    expect(next.textContent).toMatch(new RegExp(`^${english.t("ui/waiting/next-city", { name: ".+" })}$`));
    fireEvent.click(next);
    await waitFor(() => expect(document.getElementById("town-book")).not.toBeNull());
    expect(byId("turn-status").textContent).toBe("Turn 1");
    expect(next.dataset.turnStep).toBe("city");

    // Choosing a build clears the idle city and advances the turn-flow button to units -> turn.
    await startFirstBuild();
    await waitFor(() => expect(line("city")).toBeNull());
    for (let i = 0; i < 20 && next.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(next);
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(next.dataset.turnStep).toBe("turn");
    expect(next.textContent).toBe(english.t("ui/button/next-turn"));
    fireEvent.click(next);
    await waitFor(() => expect(byId("turn-status").textContent).toBe("Turn 2"));
  });
});

describe("the news after loading a game (B-11)", () => {
  it("has the saved lines, read already, and does not open by itself", async () => {
    const news: StoredNews = { turn: 1, entries: [{ id: 4, turn: 1, key: "ui/report/city-grew", args: {}, text: "Willowmere grew to 5.", at: { plane: 0, x: 30, y: 20 } }] };
    await h.demo.startLive(news);
    expect(document.getElementById("news")).toBeNull();
    const bell = byId("notification-bell");
    expect(bell.querySelector(".bell-badge")).toBeNull();
    fireEvent.click(bell);
    await waitFor(() => expect(byId("news").textContent).toContain("Willowmere grew to 5."));
    const before = mystMap().origin();
    fireEvent.click(byId("news").querySelector(".news-row")!);
    await waitFor(() => expect(mystMap().origin()).not.toEqual(before));
    // A game without stored news starts with an empty list, not with the last game's.
    await h.demo.startLive();
    expect(h.demo.log.all()).toEqual([]);
  });
});

describe("diplomacy over the Wizards screen (UX-07)", () => {
  it("takes Escape before the screen below it, and goes when another screen opens", async () => {
    await h.debug(debugOp.setRelation(h.me, h.rival, 0, 0, true));
    const wizards = await h.open("Wizards", "wizards");
    const talk = async (): Promise<void> => {
      fireEvent.click(await waitFor(() => wizards.querySelector<HTMLElement>("[data-talk]") ?? Promise.reject(new Error("no Talk"))));
      await waitFor(() => expect(byId("diplomacy").querySelector("[data-panel]")).not.toBeNull());
    };
    await talk();
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => expect(byId("diplomacy").querySelector("[data-panel]")).toBeNull());
    expect(byId("wizards").hidden).toBe(false);
    await talk();
    fireEvent.keyDown(document.body, { key: "F7" });
    await waitFor(() => expect(byId("treasury").querySelector("[data-panel]")).not.toBeNull());
    await waitFor(() => expect(byId("diplomacy").querySelector("[data-panel]")).toBeNull());
  });
});
