// @vitest-environment happy-dom
// UX-01: "Waiting for you" and the button that says what is next.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DecisionRow, Piece, SpellsView } from "client-sdk";
import { english } from "i18n";
import { TopScreen, mountScreen, type MountedScreen, type ScreenHooks } from "./main-screen";
import { nextUp, progressLines, waitingItems, type WaitingFacts, type WaitingItem } from "./waiting";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const city = (id: number, over: Partial<WaitingFacts["cities"][number]> = {}) => ({ id, name: `City${id}`, mine: true, outpost: false, build: null, ...over });
const book = (over: Partial<SpellsView> = {}): SpellsView => ({ known: [], offered: [{ id: "test:spell/web" }], researching: null, casting: null, target: null, ...over }) as unknown as SpellsView;
const facts = (over: Partial<WaitingFacts> = {}): WaitingFacts => ({ decisions: [], cities: [], units: [], ...over });

describe("what waits for the player (UX-01)", () => {
  it("lists a spell to aim, a full vault, research, idle cities and units, the most pressing first", () => {
    const items = waitingItems(
      facts({
        decisions: [{ kind: "core:decision/vault" }, { kind: "spell.target" }] as unknown as DecisionRow[],
        book: book({ target: { decision: 1, spell: "test:spell/web" } as never }),
        cities: [city(4)],
        units: [7, 9],
      }),
    );
    expect(items.map((i) => i.kind)).toEqual(expect.arrayContaining(["target", "research", "city", "units"]));
    expect(items[0]!.kind).toBe("target");
    expect(items.at(-1)).toMatchObject({ kind: "units", units: [7, 9], title: english.t("ui/waiting/units", { count: 2 }) });
    expect(items.find((i) => i.kind === "city")).toMatchObject({ city: 4, title: "City4", next: english.t("ui/waiting/next-city", { name: "City4" }) });
  });

  it("leaves out what needs nothing: busy cities, outposts, others' cities, research under way, and cities the Grand Vizier runs", () => {
    expect(waitingItems(facts({ cities: [city(1, { build: "x" as never }), city(2, { outpost: true }), city(3, { mine: false })], book: book({ researching: "test:spell/web" }) }))).toEqual([]);
    expect(waitingItems(facts({ cities: [city(1)], vizier: true }))).toEqual([]);
    expect(waitingItems(facts({ book: book({ offered: [] }) }))).toEqual([]);
  });

  it("folds many idle cities into two lines and the rest, so the list stays short", () => {
    const items = waitingItems(facts({ cities: [1, 2, 3, 4, 5].map((id) => city(id)) }));
    expect(items.map((i) => i.title)).toEqual(["City1", "City2", english.t("ui/waiting/more-cities", { count: 3 })]);
    expect(waitingItems(facts({ cities: [1, 2, 3].map((id) => city(id)) }))).toHaveLength(3);
  });

  it("does not offer 'Next unit' while the only idle units are the ones in hand", () => {
    const items = waitingItems(facts({ units: [7, 8] }));
    expect(nextUp(items, [{ id: 7 }, { id: 8 }])).toBeUndefined();
    expect(nextUp(items, [{ id: 7 }])?.kind).toBe("units");
    expect(nextUp(items)?.kind).toBe("units");
  });

  it("tells of research and casting that go on by themselves", () => {
    expect(progressLines(book({ researching: "test:spell/web", research_turns: 3, casting: "test:spell/fire", cast_turns: null } as never))).toMatchObject([
      { kind: "research", turns: 3 },
      { kind: "casting", turns: null },
    ]);
    expect(progressLines(book({ casting: "test:spell/fire", cast_turns: 0, target: { decision: 1, spell: "test:spell/fire" } } as never))).toEqual([]);
    expect(progressLines(null)).toEqual([]);
  });
});

describe("the list and the main button in the sidebar (UX-01)", () => {
  let screen: MountedScreen | undefined;
  afterEach(() => {
    screen?.dispose();
    document.body.innerHTML = "";
  });
  const unit = { id: 7, x: 3, y: 0, mine: true, plane: 0 } as Piece;
  const items: WaitingItem[] = waitingItems(facts({ book: book(), cities: [city(4)], units: [7, 9] }));
  const mount = async (hooks: ScreenHooks) => {
    const host = document.createElement("div");
    document.body.append(host);
    const send = vi.fn(async () => ({ t: "Ok", events: [] }) as never);
    screen = mountScreen(host, send, hooks);
    await act(async () => screen!.update({ turn: 2, waiting: items }));
    return { host, send };
  };

  it("steps the single turn-flow button sequentially: Research -> Idle city -> Next unit (once each) -> Next turn, and resets on the next turn", async () => {
    const onWaiting = vi.fn();
    const onNextUnit = vi.fn();
    const { host, send } = await mount({ onWaiting, onNextUnit });
    const rows = Array.from(host.querySelectorAll<HTMLButtonElement>(".waiting-row"));
    expect(rows.map((r) => r.dataset.waiting)).toEqual(["research", "city", "units"]);
    await act(async () => rows[1]!.click());
    expect(onWaiting).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "city", city: 4 }));

    const btn = () => host.querySelector<HTMLButtonElement>(".next-turn button")!;
    expect(btn().dataset.turnStep).toBe("research");
    expect(btn().textContent).toBe(english.t("ui/waiting/research"));

    // Step 1: click Research -> opens research and advances to Idle city even if waiting still has research.
    await act(async () => btn().click());
    expect(onWaiting).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "research" }));
    expect(send).not.toHaveBeenCalled();
    expect(btn().dataset.turnStep).toBe("city");
    expect(btn().textContent).toBe(english.t("ui/waiting/next-city", { name: "City4" }));

    // Step 2: Idle city cannot be skipped or ended past until the player chooses what to build.
    await act(async () => btn().click());
    expect(onWaiting).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "city", city: 4 }));
    expect(send).not.toHaveBeenCalled();
    expect(btn().dataset.turnStep).toBe("city");
    // Pressing Next turn (`Enter`) while an idle city remains also takes the player to the city instead of ending the turn.
    await act(async () => void screen!.press({ key: "Enter" }));
    expect(onWaiting).toHaveBeenLastCalledWith(expect.objectContaining({ kind: "city", city: 4 }));
    expect(send).not.toHaveBeenCalled();

    // Once the city has a build (no longer idle in waiting), the flow advances to Next unit.
    await act(async () => screen!.setWaiting(waitingItems(facts({ book: book(), cities: [], units: [7, 9] })), []));
    expect(btn().dataset.turnStep).toBe("units");
    expect(btn().textContent).toBe(english.t("ui/waiting/next-unit"));

    // Step 3: click Next unit -> visits unit 7, then unit 9 (once per turn each), then advances to Next turn.
    await act(async () => btn().click());
    expect(onNextUnit).toHaveBeenNthCalledWith(1, false, 7);
    expect(btn().dataset.turnStep).toBe("units");
    await act(async () => btn().click());
    expect(onNextUnit).toHaveBeenNthCalledWith(2, false, 9);
    expect(send).not.toHaveBeenCalled();
    expect(btn().dataset.turnStep).toBe("turn");
    expect(btn().textContent).toBe(english.t("ui/button/next-turn"));

    // Step 4: click Next turn -> ends the turn.
    await act(async () => btn().click());
    expect(send).toHaveBeenCalledTimes(1);

    // Next turn resets the per-turn visited state.
    await act(async () => screen!.update({ turn: 3, waiting: items }));
    expect(btn().dataset.turnStep).toBe("research");
  });

  it("follows the sequential turn-flow button with Space, and ends the turn with it once nothing waits", async () => {
    const onWaiting = vi.fn();
    const { send } = await mount({ onWaiting });
    await act(async () => void screen!.press({ key: " " }));
    expect(onWaiting).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    await act(async () => screen!.setWaiting([], []));
    await act(async () => void screen!.press({ key: " " }));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("closes the list to its heading while a stack is selected, and opens the cities from the waiting row", async () => {
    const onScreen = vi.fn();
    const { host } = await mount({ onScreen });
    expect(host.querySelector<HTMLDetailsElement>(".waiting")!.open).toBe(true);
    await act(async () => screen!.update({ unit, stack: [unit], waiting: [{ kind: "cities", title: "a", need: "b", next: "c" }] }));
    expect(host.querySelector<HTMLDetailsElement>(".waiting")!.open).toBe(false);
    await act(async () => host.querySelector<HTMLButtonElement>(".waiting-row")!.click());
    expect(onScreen).toHaveBeenCalledWith(TopScreen.Cities, undefined);
  });
});
