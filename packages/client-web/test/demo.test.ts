// The single-player demo screen in Node, converted from the Playwright tests
// map.spec.ts (T-043), main-screen.spec.ts (T-044), city.spec.ts (T-044a) and battle.spec.ts (T-045)
// with the same steps and assertions. The page's own wiring (`mountDemo`: map, unit panel, city
// panel, battle) runs on a happy-dom DOM over the shipped WASM game module through `CoreClient`.
// Only the canvases are stand-ins: the map's tiles, chunk redraws and fog come from the renderer's
// `MapTiles`, as on the page. What needs a real browser (the Worker, WASM in each engine, storage,
// two browsers online) stays in e2e/.
import { configure, fireEvent, getByRole, getByText, queryByRole, queryByText, waitFor, within } from "@testing-library/dom";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { builders, type BattleView, type Command, type CoreSetup, type SessionReply } from "client-sdk";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug } from "../src/map";
import type { BattleDebug } from "../src/battle";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";
import { orderFirstBuild } from "./town";

configure({ asyncUtilTimeout: 10_000 });
afterAll(closeCores);

const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;
const mystBattle = (): BattleDebug => (window as unknown as { mystBattle: BattleDebug }).mystBattle;
/** The element with this ID; throws while there is none, so `waitFor` retries. */
function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no element #${id}`);
  return el;
}

/** A fresh page body and the demo started on a fresh core, as main.ts does it. */
let core: ReturnType<typeof nodeCore>;
let demo: Demo;
beforeEach(async () => {
  document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
    <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
  const setup = {
    seed: session.seed,
    width: session.width,
    height: session.height,
    debug: session.debug,
    controllers: session.controllers as CoreSetup["controllers"],
  };
  const hosts = {
    map: byId("map"),
    battleField: byId("battle-field"),
    battlePanel: byId("battle-panel"),
    screen: byId("screen"),
    city: byId("city"),
    help: byId("help"),
    unitWindow: byId("unit-window"),
  };
  core = nodeCore();
  demo = mountDemo(core, setup, hosts, byId("map-hint"), nodeSurfaces);
  await demo.start();
  expect(mystMap().ready).toBe(true);
});

/** Clicks a button once it is enabled, as Playwright's click waits for it. */
async function click(container: HTMLElement, name: string | RegExp): Promise<void> {
  const button = await waitFor(() => {
    const found = getByRole(container, "button", { name }) as HTMLButtonElement;
    expect(found.disabled).toBe(false);
    return found;
  });
  fireEvent.click(button);
}

/** Picks the option with this label in a select, as a user does. */
function selectLabel(select: HTMLElement, label: string): void {
  const option = within(select).getByRole("option", { name: label }) as HTMLOptionElement;
  fireEvent.change(select, { target: { value: option.value } });
}

describe("the map (was e2e/map.spec.ts, T-043)", () => {
  it("draws fog, the unit and only the chunks a move changes", async () => {
    // First draw: all 12 chunks of the 60 × 40 map (4 across, 3 down).
    expect(mystMap().stats().redraws).toBe(12);

    // Fog hides the far corner and shows the spawn's own tile.
    expect(mystMap().fogAt(59, 39)).toBe("unexplored");
    expect(mystMap().fogAt(3, 0)).toBe("visible");

    // Select the unit, preview a path to (5, 0) and commit it by picking the same target again.
    await mystMap().pick(3, 0);
    await mystMap().pick(5, 0);
    const preview = mystMap().preview();
    expect(preview?.at(0)).toEqual({ x: 3, y: 0 });
    expect(preview?.at(-1)).toEqual({ x: 5, y: 0 });
    await mystMap().pick(5, 0);

    // Two half points buy one plain step: the unit stops on (4, 0) and queues GoTo to (5, 0).
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 0 }));

    // The sight moved one tile east, which changes tiles in chunk 0,0 only.
    const after = mystMap().stats();
    expect(after.redraws).toBe(13);
    expect(after.lastRedrawn).toEqual(["0,0"]);
    expect(mystMap().fogAt(59, 39)).toBe("unexplored");

    // Next turn advances along the automatically queued GoTo to (5, 0).
    await orderFirstBuild(core, demo);
    await click(document.body, "Next turn");
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 5, y: 0 }));
  });
});

describe("a new target replaces the old one", () => {
  /** Walks the unit to (4, 0) with (5, 0) queued: it has no moves left. */
  async function queued(): Promise<void> {
    await mystMap().pick(3, 0);
    await mystMap().pick(5, 0);
    await mystMap().pick(5, 0);
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 4, y: 0 }));
  }

  it("walks to the target picked last, even when it was picked with no moves left", async () => {
    await orderFirstBuild(core, demo);
    await queued();
    await mystMap().pick(4, 0);
    await mystMap().pick(3, 0);
    await mystMap().pick(3, 0);
    expect(byId("toasts").textContent).toBe("");
    // Nothing is written above the map, so the map keeps its size.
    expect(byId("map-hint").textContent).toBe("");
    await click(document.body, "Next turn");
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 3, y: 0 }));
  });

  it("stays where it is once its order is cancelled", async () => {
    await orderFirstBuild(core, demo);
    await queued();
    await mystMap().pick(4, 0);
    await click(document.body, "Cancel order");
    await waitFor(() => expect(queryByText(document.body, "Cancel order")).toBeNull());
    await click(document.body, "Next turn");
    await waitFor(() => expect(byId("turn-status").textContent).toBe("Turn 2"));
    expect(mystMap().unit()).toEqual({ x: 4, y: 0 });
  });

  it("drops a previewed path once the unit has walked", async () => {
    await orderFirstBuild(core, demo);
    await queued();
    await mystMap().pick(4, 0);
    await mystMap().pick(3, 0);
    await click(document.body, "Next turn");
    await waitFor(() => expect(mystMap().unit()).toEqual({ x: 5, y: 0 }));
    await waitFor(() => expect(mystMap().preview()).toBeNull());
  });

  it("commits a quick second pick that arrives before the preview is ready", async () => {
    await mystMap().pick(3, 0);
    await Promise.all([mystMap().pick(4, 0), mystMap().pick(4, 0)]);
    expect(mystMap().unit()).toEqual({ x: 4, y: 0 });
  });

  it("lets go of the target, then of the unit, on Escape", async () => {
    await mystMap().pick(3, 0);
    await mystMap().pick(5, 0);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(mystMap().preview()).toBeNull();
    expect(mystMap().selected()).toBeDefined();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(mystMap().selected()).toBeUndefined();
  });

  it("lets go of the unit when its own tile is picked again", async () => {
    for (let i = 0; i < 3; i++) await mystMap().pick(3, 0);
    expect(mystMap().selected()).toBeUndefined();
    expect(byId("toasts").textContent).toBe("");
  });
});

describe("the unit panel (was e2e/main-screen.spec.ts, T-044)", () => {
  it("gives orders to the selected unit and ends the turn, without a word where the map shows it (B-12)", async () => {
    const body = document.body;
    const orders = (): Element | null => document.querySelector(".order-buttons");
    // Select the unit on (3, 0), preview a path to (5, 0) and walk it with Go to.
    await mystMap().pick(3, 0);
    await waitFor(() => expect(orders()).not.toBeNull());
    await mystMap().pick(5, 0);
    await click(body, /^Go to/);
    // It walks at once, not only at the next turn start; one with moves left stays selected.
    await waitFor(() => expect(mystMap().unit()!.x).toBeGreaterThan(3));
    const at = mystMap().unit()!;
    if (!mystMap().selected()) await mystMap().pick(at.x, at.y);
    await click(body, /^Sentry/);
    await waitFor(() => expect(document.querySelector('.stack-slots [aria-label="Sentry"]')).not.toBeNull());
    await orderFirstBuild(core, demo);
    await click(body, "Next turn");
    await waitFor(() => expect(byId("turn-status").textContent).toBe("Turn 2"));
    expect(byId("toasts").textContent).toBe("");
  });

  it("shows a persistent rejection toast with the reason when an order is refused (T-882)", async () => {
    const body = document.body;
    await mystMap().pick(3, 0);
    await waitFor(() => expect(document.querySelector(".order-buttons")).not.toBeNull());
    // The unit is gone from the core before the page hears of it: its order is refused.
    const unit = mystMap().selected()!.id;
    expect((await core.submit(0, builders.UnitDisband({ units: [unit] }))).t).toBe("Ok");
    fireEvent.click(getByRole(body, "button", { name: /^Patrol/ }));

    // The rejection toast stays (no auto-dismiss) and carries the reason from reasons.json.
    const toasts = byId("toasts");
    await waitFor(() => expect(toasts.textContent).toMatch(/Refused: /));
    const rejected = within(toasts).getAllByRole("button", { name: "Dismiss" });
    expect(rejected.length).toBeGreaterThan(0);
    // The toast is marked as a rejection and persists until dismissed.
    // Dismissing it removes it from the region.
    fireEvent.click(rejected[0]!);
    await waitFor(() => expect(within(toasts).queryAllByRole("button", { name: "Dismiss" })).toHaveLength(0));
  });

  it("shows turn progress while Next turn runs and blocks a second click (T-882)", async () => {
    const body = document.body;
    await orderFirstBuild(core, demo);
    await waitFor(() => expect(document.querySelector(".waiting")).not.toBeNull());
    const turnBtn = () => body.querySelector<HTMLButtonElement>(".next-turn button")!;
    for (let i = 0; i < 20 && turnBtn().dataset.turnStep !== "turn"; i++) {
      fireEvent.click(turnBtn());
      await new Promise((r) => setTimeout(r, 0));
    }
    expect(turnBtn().dataset.turnStep).toBe("turn");
    // Click Next turn: the button is pressed and disabled while the turn runs.
    fireEvent.click(getByRole(body, "button", { name: "Next turn" }));
    // Progress appears inside the button itself, with no separate #turn-progress text beneath it.
    expect(document.getElementById("turn-progress")).toBeNull();
    await waitFor(() => expect(turnBtn().textContent).toMatch(/Ending turn…|AI wizards are moving \d+ of \d+/));
    expect(turnBtn().textContent).not.toContain("0 of 0");
    // The button is disabled while the turn runs, so a repeated click is ignored.
    const nextTurn = turnBtn();
    expect(nextTurn.disabled).toBe(true);
    fireEvent.click(nextTurn);
    // When numeric progress is shown, done <= total and total > 0.
    await waitFor(() => {
      const text = turnBtn().textContent ?? "";
      expect(text).not.toContain("0 of 0");
      const match = text.match(/moving (\d+) of (\d+)/);
      if (match) {
        const done = Number(match[1]);
        const total = Number(match[2]);
        expect(done).toBeLessThanOrEqual(total);
        expect(total).toBeGreaterThan(0);
      }
    });
  });
});

describe("the city panel (was e2e/city.spec.ts, T-044a)", () => {
  it("sets a build, and after two turns its progress shows", async () => {
    const panel = byId("city");
    const body = document.body;
    const byData = (name: string, value: string | number): HTMLElement => panel.querySelector<HTMLElement>(`[data-${name}="${value}"]`)!;
    // The window opens on a press on the town, and only then.
    expect(panel.children).toHaveLength(0);
    await mystMap().pick(4, 1);
    // T-873: its heading is the town's own name (here "City 1"), never the generic "Selected city".
    const heading = await waitFor(() => getByRole(panel, "heading", { level: 2 }));
    expect(heading.textContent).toBeTruthy();
    expect(heading.textContent).not.toBe("Selected city");
    expect(byId("city-population").textContent).toContain("4 of 13 citizens");
    expect(byId("city-work").textContent).toBe("Choose a building");

    // Order a Spearman with the + of his row, then end two turns.
    await click(byId("city-work"), /Choose/);
    const add = (): HTMLElement | null => panel.querySelector<HTMLElement>('[data-item="test:unit/spearman"] .town-add');
    await waitFor(() => expect(add()).not.toBeNull());
    fireEvent.click(add()!);
    const progress = (): string | null | undefined => panel.querySelector("[role=progressbar]")?.getAttribute("aria-label");
    await waitFor(() => expect(progress()).toBe("Building Spearman: 0 of 12"));

    const endTurn = async () => {
      await waitFor(() => expect(document.querySelector(".waiting")).not.toBeNull());
      const btn = () => body.querySelector<HTMLButtonElement>(".next-turn button")!;
      for (let i = 0; i < 20 && btn().dataset.turnStep !== "turn"; i++) {
        fireEvent.click(btn());
        await new Promise((r) => setTimeout(r, 0));
      }
      fireEvent.click(btn());
    };
    await endTurn();
    // T-882: confirmations no longer use the sidebar line.
    expect(document.getElementById("screen-message")).toBeNull();
    await waitFor(() => expect(progress()).toBe("Building Spearman: 5 of 12"));

    await endTurn();
    // The way through the turn led to a unit elsewhere, and so out of the town.
    if (!progress()) await demo.handle()!.focus({ city: 1, open: true });
    await waitFor(() => expect(progress()).toBe("Building Spearman: 10 of 12"));
    // T-882: confirmations no longer use the sidebar line.
    expect(document.getElementById("screen-message")).toBeNull();
    // Growth of 60 tenths a turn passes the threshold of 100 in the second turn: one citizen more.
    await waitFor(() => expect(byId("city-population").textContent).toContain("5 of 13 citizens"));
    // At five citizens the default 1 gold tax gives one rebel (ECO-02, CTY-07), who does not work:
    // and three farmers must feed five (CTY-06): one worker at 2 and three farmers' halves make 4.
    expect(byData("stat", 206).textContent).toBe("+4");
    await waitFor(() => expect(byData("stat", 209).title).toMatch(/1 rebel does no work|Tax unrest \+1/));

    // The explanation of production lists its sources: the farmers' halves and the worker's 2.
    fireEvent.click(byData("stat", 206));
    // The city window is a dialog itself; the explanation opens over it.
    const explained = (): HTMLElement | null => panel.querySelector<HTMLElement>(".sub-dialog[role=dialog]");
    const popover = await waitFor(() => {
      expect(explained()).not.toBeNull();
      return explained()!;
    });
    getByText(popover, "Total: 4");
    const workers = getByText(popover, "Workers").closest("tr")!;
    getByText(workers, "+2");
    await click(popover, "Close");
    await waitFor(() => expect(explained()).toBeNull());
  });
});

/** One scripted act for the side that acts: strike when adjacent, step toward the enemy, else finish. */
async function scriptStep(): Promise<void> {
  const hook = mystBattle();
  const view = hook.view() as (BattleView & { battle: number }) | null;
  if (!view) return;
  const side = view.active;
  const mine = view.combatants.find((c) => c.side === side);
  const foe = view.combatants.find((c) => c.side !== side);
  if (!mine || !foe) return;
  const adjacent = Math.abs(mine.at.x - foe.at.x) <= 1 && Math.abs(mine.at.y - foe.at.y) <= 1;
  let act: unknown = { k: "Done", unit: mine.unit };
  // Only the attacking side (index 1) walks in and strikes; the defender holds.
  if (side === 1 && adjacent && !mine.struck) act = { k: "Melee", unit: mine.unit, target: foe.unit };
  else if (side === 1 && !adjacent && mine.moves > 0) {
    const to = { x: mine.at.x + Math.sign(foe.at.x - mine.at.x), y: mine.at.y + Math.sign(foe.at.y - mine.at.y) };
    act = { k: "Move", unit: mine.unit, path: [mine.at, to] };
  }
  await (hook.command({ t: "BattleAct", battle: view.battle, act } as unknown as Command) as Promise<SessionReply | undefined>);
}

describe("the battle (was e2e/battle.spec.ts, T-045)", () => {
  it("opens on an attack, is won with scripted moves, then shows the results", async () => {
    const panel = byId("battle-panel");
    expect(mystBattle().ready).toBe(true);

    // Attack the enemy stack on (3, 1): select ours, preview the path, pick the target again.
    await mystMap().pick(3, 0);
    await mystMap().pick(3, 1);
    await mystMap().pick(3, 1);

    // The battlefield replaces the map and hides the overland sidebar; the round is shown in the top strip.
    await waitFor(() => expect(panel.textContent).toContain("Round 1"));
    expect(byId("map").hidden).toBe(true);
    expect(byId("screen").hidden).toBe(true);
    // A battle opens with its first unit that can act already selected (UX-23).
    await waitFor(() => expect(mystBattle().selected()).not.toBeUndefined());
    // One button goes through the speeds: Fast, then Instant.
    for (const speed of ["2", "3"]) {
      fireEvent.click(byId("battle-speed"));
      await waitFor(() => expect(byId("battle-speed").dataset.speed).toBe(speed));
    }

    // Scripted play until the battle ends (a few dozen acts at most).
    for (let i = 0; i < 80; i++) {
      if (mystBattle().finished()) break;
      await scriptStep();
    }
    expect(mystBattle().finished()).toBe(true);

    // The results dialog shows once the log has played; Skip plays it at once.
    fireEvent.click(getByRole(panel, "button", { name: "Skip playback" }));
    const results = await waitFor(() => byId("battle-results"));
    expect(results.textContent).toContain("Victory: Archmage");
    expect(results.textContent).toContain("Stacks lost: 1 on the defending side, 0 on the attacking side.");
    expect(results.textContent).toContain("+10");

    // Close returns to the map and restores the overland HUD, with the battle gone.
    await click(results, "Close");
    await waitFor(() => expect(document.getElementById("battle-results")).toBeNull());
    await waitFor(() => expect(byId("map").hidden).toBe(false));
    expect(byId("screen").hidden).toBe(false);
    expect(panel.textContent).toBe("");
  });

  it("closes an open town scroll when entering a battle", async () => {
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    await mystMap().pick(city.x, city.y);
    await mystMap().pick(city.x, city.y);
    await waitFor(() => expect(document.getElementById("city-modal")).not.toBeNull());

    await mystMap().pick(3, 0);
    await mystMap().pick(3, 1);
    await mystMap().pick(3, 1);

    await waitFor(() => expect(byId("battle-panel").textContent).toContain("Turn 1:"));
    expect(document.getElementById("city-modal")).toBeNull();
  });
});

describe("patrol order", () => {
  it("sets Patrol on the selected unit", async () => {
    document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
      <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
    const setup = {
      seed: session.seed,
      width: session.width,
      height: session.height,
      debug: false,
      controllers: session.controllers as CoreSetup["controllers"],
    };
    const core = nodeCore();
    const demo = mountDemo(
      core,
      setup,
      {
        map: byId("map"),
        battleField: byId("battle-field"),
        battlePanel: byId("battle-panel"),
        screen: byId("screen"),
        city: byId("city"),
        help: byId("help"),
        unitWindow: byId("unit-window"),
      },
      byId("map-hint"),
      nodeSurfaces,
    );
    await demo.start();

    try {
      await mystMap().pick(3, 0);
      const patrolBtn = await waitFor(() => getByRole(byId("screen"), "button", { name: /^Patrol/ }));
      fireEvent.click(patrolBtn);
      await waitFor(() => expect(patrolBtn.getAttribute("aria-pressed")).toBe("true"));
      await waitFor(() => getByRole(byId("screen"), "button", { name: /^Cancel order/ }));

    } finally {
      demo.dispose();
    }
  });
});
