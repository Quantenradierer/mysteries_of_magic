// @vitest-environment happy-dom
// The town window (T-044a, T-108, T-875, T-908): the small scroll with the town, the building list beside it, and the small
// windows over both. Clicks through the real core are checked in client-web's test/demo.test.ts and the browser tests.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CityView, Command, Explanation, SessionReply } from "client-sdk";
import { english } from "i18n";
import { CITY_STATS, CityPanelView, formatFixed, mountCityPanel, type CityPanelProps } from "./city-panel";
import { B, SPEARMEN, testBuilds, testCity as city } from "./city.test.util";
import { rememberWizardName } from "./wizard-names";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: Root[] = [];
afterEach(async () => {
  await act(async () => roots.splice(0).forEach((r) => r.unmount()));
  document.body.innerHTML = "";
});
async function mount(element: ReactElement): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(element));
  return host;
}
const handlers = () => ({
  onRename: vi.fn(), onSell: vi.fn(), onCancel: vi.fn(), onCloseExplain: vi.fn(), onClose: vi.fn(), onBuild: vi.fn(), onCancelBuild: vi.fn(),
  onSwapBuild: vi.fn(), onQueue: vi.fn(), onFarmers: vi.fn(), onBuy: vi.fn(), onExplain: vi.fn(),
});
async function show(props: Partial<CityPanelProps> = {}) {
  const on = handlers();
  const host = await mount(<CityPanelView city={city} builds={testBuilds} {...on} {...props} />);
  const get = <E extends HTMLElement = HTMLButtonElement>(selector: string): E => {
    const found = host.querySelector<E>(selector);
    if (!found) throw new Error(`nothing matches ${selector}`);
    return found;
  };
  const press = (selector: string): Promise<void> => act(async () => get(selector).click());
  const button = (text: string): Promise<void> => act(async () => Array.from(host.querySelectorAll("button")).find((b) => b.textContent === text)!.click());
  return { host, on, get, press, button, has: (selector: string) => host.querySelector(selector) !== null };
}
const openBook = (w: Awaited<ReturnType<typeof show>>): Promise<void> => w.press("[data-work]");

const explanation: Explanation = {
  stat: CITY_STATS.production,
  value: 5000,
  scale: 3,
  parts: [],
  steps: [
    { phase: "Flat", source: "Stat", label: "explain/base", args: [], op: "Add", operand: 0, result: 0 },
    { phase: "Flat", source: "Stat", label: "core/city/farmers", args: [], op: "Add", operand: 1000, result: 1000 },
    { phase: "Flat", source: "Stat", label: "core/city/workers", args: [], op: "Add", operand: 4000, result: 5000 },
  ],
} as unknown as Explanation;

describe("the town's own scroll", () => {
  it("shows the name, the race and the numbers, each a button that opens how it adds up", async () => {
    const w = await show({ city: { ...city, rebels: 1 } });
    expect(w.get("h2").textContent).toBe("Yellowby");
    expect(w.get("#city-owner").textContent).toBe("Human");
    const expected = [["Population", CITY_STATS.limit, "ui/city/pop-label", "4 of 9 citizens"], ["Growth", CITY_STATS.growth, "ui/city/growth", undefined], ["Food", CITY_STATS.food, "ui/city/food", "0"], ["Production", CITY_STATS.production, "ui/city/production", "+10"], ["Gold", CITY_STATS.gold, "ui/city/gold", "+4"], ["Power", CITY_STATS.power, "ui/city/power", "+2"], ["Research", CITY_STATS.research, "ui/city/research", "+3"], ["Unrest", CITY_STATS.rebels, "ui/city/unrest", "1"]] as const;
    expect(w.host.querySelectorAll("button[data-stat]")).toHaveLength(expected.length);
    for (const [label, stat, key, value] of expected) {
      const number = w.get(`button[data-stat="${stat}"]`);
      expect(number.getAttribute("aria-label")).toContain(label);
      if (value) expect(number.querySelector("strong")!.textContent).toBe(value);
      // As in the top bar: a picture and a figure; the name is in the tooltip and for screen readers.
      if (number.closest(".town-numbers")) expect(number.querySelector("small")).toBeNull();
      await w.press(`button[data-stat="${stat}"]`);
      expect(w.on.onExplain).toHaveBeenLastCalledWith(stat, key);
    }
    expect(w.has(`button[data-stat="${CITY_STATS.rebels}"][data-bad]`)).toBe(true);
    expect((await show()).has("button[data-bad]")).toBe(false);
  });

  it("shows how a number adds up, or why it cannot", async () => {
    const w = await show({ popover: { label: "ui/city/production", explanation } });
    const rows = Array.from(w.host.querySelectorAll('[data-sub="city-explain"] tr')).map((r) => Array.from(r.children).map((c) => c.textContent).join("|"));
    expect(rows).toContain("Workers|Stat|+4|5");
    expect(rows).toContain("Farmers|Stat|+1|1");
    expect((await show({ popover: { label: "ui/city/food", error: "UnknownCity" } })).host.textContent).toContain("Explanation unavailable: UnknownCity");
  });

  it("renames the town", async () => {
    const w = await show();
    await w.press(".town-rename");
    const input = w.get<HTMLInputElement>(".town-rename-form input");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Arcania");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await w.press(".town-rename-form button[type=submit]");
    expect(w.on.onRename).toHaveBeenCalledWith("Arcania");
  });

  it("moves citizens, but not below the farmers it needs", async () => {
    const w = await show({ city: { ...city, farmers: 3, rebels: 1 } });
    expect(w.get("#city-farmers").textContent).toBe("Farmers: 3");
    expect(w.get("#city-workers").textContent).toBe("Workers: 0");
    expect(w.get("#city-rebels").textContent).toBe("Rebels: 1");
    expect(w.get(`[aria-label="${english.t("ui/button/farmers-more")}"]`).disabled).toBe(true);
    await w.press(`[aria-label="${english.t("ui/button/farmers-less")}"]`);
    expect(w.on.onFarmers).toHaveBeenCalledWith(2);
    const least = await show();
    const less = least.get(`[aria-label="${english.t("ui/button/farmers-less")}"]`);
    expect(less.disabled).toBe(true);
    expect(less.title).toBe(english.t("ui/town/farmer-share", { min: 2 }));
  });

  it("shows what is in work, its turns, and what it costs to buy", async () => {
    const w = await show();
    expect(w.get("[data-work]").textContent).toContain("Smithy");
    expect(w.get("#city-turns").textContent).toContain("5");
    const bar = w.get("[role=progressbar]");
    expect([bar.getAttribute("aria-valuenow"), bar.getAttribute("aria-valuemax")]).toEqual(["10", "60"]);
    expect(w.get(".town-buy").textContent).toBe("Buy for 48");
    await w.press(".town-buy");
    expect(w.on.onBuy).toHaveBeenCalled();
    const poor = await show({ city: { ...city, buy: 160, treasury: 75 } });
    expect(poor.get(".town-buy").disabled).toBe(true);
    expect(poor.get(".town-buy").title).toBe("Need 160 gold to buy (have 75).");
    expect(poor.get(".town-buy").textContent).not.toContain("85");
    expect((await show({ city: { ...city, buy: null } })).has(".town-buy")).toBe(false);
    const paid = await show({ city: { ...city, buy: null, reserve: 60 } });
    expect(paid.get(".town-paid").textContent).toBe(english.t("ui/town/paid"));
    expect((await show({ city: { ...city, turns: null } })).get("#city-turns").textContent).toBe(english.t("ui/city/turn-never"));
  });

  it("says when nothing is in work and leads to the book", async () => {
    const w = await show({ city: { ...city, build: null, build_cost: 0, buy: null, queue: [] } });
    expect(w.get("#city-work").textContent).toBe(english.t("ui/town/choose"));
    await w.press(".town-go");
    expect(w.has("#town-book")).toBe(true);
    // What is ordered now starts at once.
    await w.press(`[data-item="${B("granary")}"] .town-add`);
    expect(w.on.onBuild).toHaveBeenCalledWith(B("granary"));
    // Several steps go into the queue; the core starts the first.
    await w.press("[data-part=later]");
    await w.press(`[data-item="${B("university")}"] .town-add`);
    expect(w.on.onQueue).toHaveBeenCalledWith([B("library"), B("university")]);
  });

  it("keeps the keyboard on the item it moves in the queue", async () => {
    const rows = (ids: string[]) => ids.map((id) => ({ id: B(id), cost: 40, turns: 9, ongoing: false }));
    const host = await mount(<div />);
    const root = roots[roots.length - 1]!;
    const draw = (ids: string[]): Promise<void> => act(async () => root.render(<CityPanelView city={{ ...city, queue: rows(ids) }} builds={testBuilds} {...handlers()} />));
    await draw(["marketplace", "granary", "library"]);
    await act(async () => host.querySelector<HTMLElement>("[data-work]")!.click());
    const grip = host.querySelector<HTMLElement>(`[data-queued="${B("library")}"] .town-chip`)!;
    grip.focus();
    await draw(["marketplace", "library", "granary"]);
    expect(host.querySelectorAll("[data-queued]")[1]!.contains(grip)).toBe(true);
  });

  it("reorders and empties the queue", async () => {
    const queue = ["marketplace", "granary", "library"].map((id) => ({ id: B(id), cost: 40, turns: 9, ongoing: false }));
    const w = await show({ city: { ...city, queue, builds: [{ id: B("marketplace"), cost: 100, unit: false, turns: 10, ongoing: false }] } });
    // The town itself shows only the work; the queue is in the book.
    expect(w.has("#city-queue")).toBe(false);
    await openBook(w);
    const chip = (id: string): string => `[data-queued="${B(id)}"] .town-chip`;
    const key = (id: string, name: string): Promise<void> => act(async () => void w.get(chip(id)).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })));
    await key("library", "ArrowLeft");
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("marketplace"), B("library"), B("granary")]);
    await key("marketplace", "ArrowRight");
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("granary"), B("marketplace"), B("library")]);
    await w.press(`[data-queued="${B("granary")}"] .town-remove`);
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("marketplace"), B("library")]);
    // Without keys or dragging, for a finger: a press on the item unfolds it, with its orders.
    await w.press(chip("library"));
    await w.press("[data-order=earlier]");
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("marketplace"), B("library"), B("granary")]);
  });

  it("changes places with the item in work", async () => {
    const queue = [{ id: B("granary"), cost: 40, turns: 9, ongoing: false }];
    const w = await show({ city: { ...city, queue } });
    await openBook(w);
    await w.press(`[data-queued="${B("granary")}"] .town-chip`);
    await w.press("[data-order=build]");
    expect(w.on.onSwapBuild).toHaveBeenCalled();
  });

  it("leaves the units to the main screen, and does not say in words that a full town is full", async () => {
    const full = await show({ city: { ...city, population: 16, max_pop: 16, growth_state: "full", garrison: [{ id: 1, record: SPEARMEN }] } });
    expect(full.has("#city-garrison")).toBe(false);
    expect(full.get("#city-population").textContent).toBe("16 of 16 citizens");
    const line = async (more: Partial<CityView>): Promise<string | null> => (await show({ city: { ...city, population: 4, max_pop: 10, ...more } })).get("#city-population").textContent;
    expect(await line({ growth_state: "grows", growth_turns: 20 })).toBe("4 of 10 citizens(+1 in 20 turns)");
    expect(await line({ growth_state: "starves", growth_turns: 1 })).toBe("4 of 10 citizens(-1 next turn)");
  });

  it("ends only a spell of the seat, and asks first", async () => {
    const enchantments = [{ id: 1, record: "core:spell/bless", upkeep: 3, cancel: true }, { id: 2, record: "core:spell/righteousness", upkeep: 0, cancel: false }];
    const w = await show({ city: { ...city, enchantments } });
    const [own, other] = Array.from(w.host.querySelectorAll<HTMLButtonElement>("#city-enchantments button"));
    expect(own!.title).toContain("Bless (upkeep 3 mana)");
    expect(own!.querySelector("span")!.textContent).toBe("Bless");
    expect(own!.textContent).not.toBe("Bless");
    expect(other!.textContent).toBe("Righteousness");
    expect(other!.disabled).toBe(true);
    await act(async () => own!.click());
    expect(w.on.onCancel).not.toHaveBeenCalled();
    await w.button("Yes");
    expect(w.on.onCancel).toHaveBeenCalledWith(1);
  });

  it("shows another owner's town as scouted, with no orders and no economy", async () => {
    rememberWizardName(7, "Thornwall");
    const w = await show({ city: { ...city, mine: false, owner: 7, population: 6, builds: [], buildings: [] } });
    expect(w.get("#city-owner").textContent).toBe("A city of wizard Thornwall.");
    expect(w.get("#city-size").textContent).toBe("Citizens: 6");
    expect(w.host.textContent).toContain("You see only what a scout can");
    for (const gone of ["#city-work", "#city-citizens", "#city-garrison", "button[data-stat]", ".town-rename", "[data-work]", ".town-go"]) expect(w.has(gone), gone).toBe(false);
    expect((await show({ city: { ...city, mine: false, owner: null } })).get("#city-owner").textContent).toBe("A neutral city.");
  });

  it("shows an outpost with its houses, the seat's own and a rival's", async () => {
    const own = await show({ city: { ...city, outpost: true, houses: 4, population: 0 } });
    expect(own.get("#city-outpost").textContent).toContain("An outpost with 4 houses.");
    expect(own.has("#city-work")).toBe(false);
    expect((await show({ city: { ...city, mine: false, owner: 3, outpost: true, houses: 5 } })).get("#city-outpost").textContent).toContain("An outpost with 5 houses.");
  });

  it("shows the message of the last command", async () => {
    expect((await show({ message: "Order accepted." })).get("#city-message").textContent).toBe("Order accepted.");
  });
});

describe("the building list", () => {
  const item = (id: string): string => `.town-item[data-item="${id.includes(":") ? id : B(id)}"]`;
  const row = (id: string): string => `${item(id)} .town-row`;
  const add = (id: string): string => `${item(id)} .town-add`;

  it("shows all that can be built now, the quickest first, and folds up the rest", async () => {
    const w = await show();
    expect(w.has("#town-book")).toBe(false);
    await openBook(w);
    expect(Array.from(w.host.querySelectorAll<HTMLElement>(".town-item")).map((r) => r.dataset.item)).toEqual([B("granary"), B("smithy"), B("library"), B("temple"), SPEARMEN, B("housing")]);
    expect(Array.from(w.host.querySelectorAll<HTMLElement>(".town-part[aria-expanded=false]")).map((r) => r.dataset.part)).toEqual(["later", "built", "never"]);
    await w.press("[data-part=later]");
    expect(w.has(item("bank"))).toBe(true);
    await w.press("[data-part=units]");
    expect(w.has(item(SPEARMEN))).toBe(false);
    await w.press("#town-book .town-close");
    expect(w.has("#town-book")).toBe(false);
  });

  it("shows on top what is in work, with Buy, and what follows", async () => {
    const w = await show();
    await openBook(w);
    expect(w.get("[data-making]").textContent).toContain("Smithy");
    await w.press(".town-pay");
    expect(w.on.onBuy).toHaveBeenCalled();
    expect(Array.from(w.host.querySelectorAll<HTMLElement>("#city-queue li")).map((r) => r.dataset.queued)).toEqual([B("marketplace")]);
    const poor = await show({ city: { ...city, buy: 160, treasury: 75 } });
    await openBook(poor);
    expect(poor.get(".town-pay").disabled).toBe(true);
    expect(poor.get(".town-pay").title).toBe("Need 160 gold to buy (have 75).");
  });

  it("orders with one press, and says on the same button what became of it", async () => {
    const w = await show();
    await openBook(w);
    await w.press(add("granary"));
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("marketplace"), B("granary")]);
    // Units may be ordered again and again.
    await w.press(add(SPEARMEN));
    expect(w.on.onQueue).toHaveBeenLastCalledWith([B("marketplace"), SPEARMEN]);
    await w.press("[data-part=later]");
    expect(w.get(add("marketplace")).textContent).toBe("1");
    expect(w.get(add("marketplace")).getAttribute("aria-label")).toBe("Marketplace: in the queue");
    w.on.onQueue.mockClear();
    await w.press(add("marketplace"));
    await w.press(add("smithy"));
    expect(w.on.onQueue).not.toHaveBeenCalled();
    // All the steps that are missing, at once.
    expect(w.get(add("bank")).textContent).toBe("+3");
    await w.press(add("bank"));
    expect(w.on.onQueue).toHaveBeenLastCalledWith(["marketplace", "library", "university", "bank"].map(B));
  });

  it("unfolds an item in its place, one at a time, and shows in the queue what an order would add", async () => {
    const w = await show();
    await openBook(w);
    expect(w.has(".town-detail")).toBe(false);
    await w.press("[data-part=later]");
    await w.press(row("bank"));
    expect(w.has(`${item("bank")} .town-detail`)).toBe(true);
    const steps = Array.from(w.host.querySelectorAll<HTMLElement>(".town-way li")).map((l) => [l.dataset.step, l.dataset.state]);
    expect(steps).toEqual([[B("smithy"), "work"], [B("marketplace"), "queued"], [B("library"), "now"], [B("university"), "far"], [B("bank"), "far"]]);
    expect(Array.from(w.host.querySelectorAll<HTMLElement>("#city-queue [data-new]")).map((l) => l.dataset.new)).toEqual(["library", "university", "bank"].map(B));
    await w.press(row("granary"));
    expect(w.host.querySelectorAll(".town-detail")).toHaveLength(1);
    expect(w.get(".town-way").textContent).toContain("Farmers' Market");
    await w.press(row("granary"));
    expect(w.has(".town-detail")).toBe(false);
    expect(w.has("#city-queue [data-new]")).toBe(false);
  });

  it("starts an item in the place of what is in work, and cancels the work", async () => {
    const w = await show();
    // While something is in work, a press on it is the way to the list; no button says so once more.
    expect(w.host.textContent).not.toContain(english.t("ui/town/choose"));
    await w.press("[data-work]");
    await w.press("[data-making]");
    expect(w.has(`${item("smithy")} .town-detail`)).toBe(true);
    await w.press("[data-order=cancel]");
    expect(w.on.onCancelBuild).toHaveBeenCalled();
    await w.press(row("granary"));
    await w.press("[data-order=build]");
    expect(w.on.onBuild).toHaveBeenCalledWith(B("granary"));
  });

  it("opens the building dialog when clicking anywhere on current work except Buy, and cancels via the X on current work", async () => {
    const w = await show();
    await w.press("#city-work .town-buy");
    expect(w.on.onBuy).toHaveBeenCalledTimes(1);
    expect(w.has("#town-book")).toBe(false);

    await w.press("#city-work .town-progress");
    expect(w.has("#town-book")).toBe(true);

    await w.press(".town-now .town-remove");
    expect(w.on.onCancelBuild).toHaveBeenCalledTimes(1);
    expect(w.has(".town-detail")).toBe(false);

    const w2 = await show();
    await w2.press("#city-turns");
    expect(w2.has("#town-book")).toBe(true);
  });

  it("opens an item of the queue where it stands, also in a part that is folded up", async () => {
    const w = await show();
    await openBook(w);
    await w.press(`[data-queued="${B("marketplace")}"] .town-chip`);
    expect(w.has(`${item("marketplace")} .town-detail`)).toBe(true);
  });

  it("goes through the list with the arrow keys and stays in its column", async () => {
    const w = await show();
    await openBook(w);
    const down = (): Promise<void> => act(async () => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    expect(document.activeElement).toBe(w.get(row("granary")));
    await down();
    expect(document.activeElement).toBe(w.get(row("smithy")));
    w.get(add("smithy")).focus();
    await down();
    expect(document.activeElement).toBe(w.get(add("library")));
  });

  it("marks the quickest building that raises an income, and a fighter while nobody guards the town", async () => {
    const advised = async (more: Partial<CityView>): Promise<(string | undefined)[]> => {
      const w = await show({ city: { ...city, ...more } });
      await openBook(w);
      return Array.from(w.host.querySelectorAll(".town-advice")).map((a) => a.closest<HTMLElement>(".town-item")!.dataset.item);
    };
    expect(await advised({})).toEqual([B("granary"), SPEARMEN]);
    expect(await advised({ garrison: [{ id: 1, record: SPEARMEN }] })).toEqual([B("granary")]);
    expect(await advised({ queue: [{ id: SPEARMEN, cost: 10, turns: 6, ongoing: false }] })).toEqual([B("granary")]);
  });

  it("prefers food and gold buildings over cheaper production, power, or research buildings", async () => {
    const buildsWithCheaperResearch = testBuilds.map((b) =>
      b.id === B("library") ? { ...b, cost: 10, effects: [{ kind: "research", amount: 2 }] } : b,
    );
    const advised = async (builds: typeof testBuilds, more: Partial<CityView> = {}): Promise<(string | undefined)[]> => {
      const w = await show({ city: { ...city, garrison: [{ id: 1, record: SPEARMEN }], ...more }, builds });
      await openBook(w);
      return Array.from(w.host.querySelectorAll(".town-advice")).map((a) => a.closest<HTMLElement>(".town-item")!.dataset.item);
    };
    expect(await advised(buildsWithCheaperResearch)).toEqual([B("granary")]);
    // Falls back to other income buildings when no food or gold building is available now.
    const withoutGranary = buildsWithCheaperResearch.filter((b) => b.id !== B("granary"));
    expect(await advised(withoutGranary)).toEqual([B("library")]);
  });

  it("says why an item is not possible here, and offers no order for it", async () => {
    const w = await show();
    await openBook(w);
    await w.press("[data-part=never]");
    for (const [id, why] of [["shipwrights-guild", "nearby"], ["shipyard", "Shipwrights' Guild"], ["fantastic-stable", "Human"]] as const) {
      await w.press(row(id));
      expect(w.get(".town-why").textContent).toContain(why);
      expect(w.has(add(id))).toBe(false);
      expect(w.has(".town-orders")).toBe(false);
    }
  });

  it("sells a building that stands, after a question", async () => {
    const w = await show();
    await openBook(w);
    await w.press("[data-part=built]");
    await w.press(row("shrine"));
    expect(w.get("[data-order=sell]").textContent).toBe("Sell for 33 gold");
    await w.press("[data-order=sell]");
    expect(w.on.onSell).not.toHaveBeenCalled();
    await w.button("Yes");
    expect(w.on.onSell).toHaveBeenCalledWith(B("shrine"));
    const sold = await show({ city: { ...city, buildings: [{ id: B("shrine"), sell: null }] } });
    await openBook(sold);
    await sold.press("[data-part=built]");
    await sold.press(row("shrine"));
    expect(sold.has("[data-order=sell]")).toBe(false);
  });
});

describe("the mounted window", () => {
  it("stays closed until it is opened, and goes to the next town without closing", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const sent: Command[] = [];
    const second: CityView = { ...city, id: 2, name: "Oakbridge" };
    const panel = mountCityPanel(
      host,
      async (cmd) => (sent.push(cmd), { t: "Ok", events: [] } as unknown as SessionReply),
      async () => explanation,
      { onNext: () => panel.update(second, true), builds: async () => testBuilds },
    );
    await act(async () => panel.update(city));
    expect(panel.isOpen()).toBe(false);
    expect(host.innerHTML).toBe("");
    await act(async () => panel.open());
    expect(host.querySelector("h2")!.textContent).toBe("Yellowby");
    await act(async () => host.querySelector<HTMLButtonElement>(`[aria-label="${english.t("ui/city/next")}"]`)!.click());
    expect(panel.isOpen()).toBe(true);
    expect(host.querySelector("h2")!.textContent).toBe("Oakbridge");
    await act(async () => host.querySelector<HTMLButtonElement>(".town-buy")!.click());
    expect(sent).toHaveLength(1);
    await act(async () => panel.close());
    expect(host.innerHTML).toBe("");
    panel.dispose();
  });

  it("opens the build list via openBook() without reopening it on later normal opens", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const panel = mountCityPanel(
      host,
      async () => ({ t: "Ok", events: [] } as unknown as SessionReply),
      async () => explanation,
      { builds: async () => testBuilds },
    );
    await act(async () => panel.update(city, true));
    expect(host.querySelector("#town-book")).toBeNull();
    await act(async () => panel.openBook());
    expect(host.querySelector("#town-book")).not.toBeNull();

    // Closing the town and opening it normally later keeps the build list closed.
    await act(async () => panel.close());
    await act(async () => panel.update(city, true));
    expect(host.querySelector("#town-book")).toBeNull();
    panel.dispose();
  });
});

describe("formatFixed", () => {
  it("reads a fixed-point value at its scale without trailing zeros", () => {
    expect(formatFixed(5000, 3)).toBe("5");
    expect(formatFixed(2500, 3)).toBe("2.5");
    expect(formatFixed(0, 3)).toBe("0");
    expect(formatFixed(-1500, 3)).toBe("-1.5");
  });

  it("keeps the digits of a whole number at scale 0", () => {
    expect(formatFixed(10, 0)).toBe("10");
    expect(formatFixed(100, 0)).toBe("100");
  });
});
