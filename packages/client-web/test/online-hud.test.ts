// The online seat's game screen and battle link (T-828b): the full HUD mounts on a fake seat
// connection, its commands go over the socket, and the battle link's ruleset questions are server queries.
import { configure, fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { english } from "i18n";
import { afterEach, describe, expect, it } from "vitest";
import type { Command, Event, OnlineMapModel, Piece, SeatSummary } from "client-sdk";
import { mountOnlineHud, TURN_SLOT_SELECTOR, type HudSocket } from "../src/online-hud";
import { onlineBattleLink } from "../src/join";
import { coverSpoils, takeCoveredSpoils } from "../src/spoils";

configure({ asyncUtilTimeout: 5_000 });

const summary: SeatSummary = { seat: 0, turn: 3, wizard: 1, gold: 120, mana: 40, planes: 2, width: 4, height: 3, seats: 2, units: [{ id: 7, x: 1, y: 1, moves_left: 2, actions: [] }], cities: [] } as unknown as SeatSummary;
const unit: Piece = { id: 7, x: 1, y: 1, mine: true, plane: 0 };
const model: OnlineMapModel = { width: 4, height: 3, terrain: new Map([[0, 1]]), visible: new Set(), units: [unit], cities: [] } as unknown as OnlineMapModel;

function fakeSocket(answers: Record<string, unknown> = {}) {
  const sent: { seat: number; cmd: Command }[] = [];
  const asked: unknown[] = [];
  let readied = 0;
  const socket: HudSocket & { sent: typeof sent; asked: unknown[]; readied(): number } = {
    sent,
    asked,
    readied: () => readied,
    command: (seat, cmd) => void sent.push({ seat, cmd }),
    ready: () => void readied++,
    query: <T,>(q: unknown) => {
      asked.push(q);
      return Promise.resolve(((q as { q: string }).q in answers ? answers[(q as { q: string }).q] : []) as unknown as T);
    },
  };
  return socket;
}

function mount(answers: Record<string, unknown> = {}) {
  document.body.innerHTML = `<div id="s"></div><div id="m"></div><div id="d"></div><div id="u"></div><div id="o"></div>`;
  const socket = fakeSocket(answers);
  let toggled = 0;
  let drawn: ((m: OnlineMapModel, s: Piece | undefined) => void) | undefined;
  const centred: [number, number][] = [];
  let left = 0;
  const hud = mountOnlineHud({
    hosts: { screen: document.getElementById("s")!, menu: document.getElementById("m")!, dialogs: document.getElementById("d")!, unavailable: document.getElementById("u")!, screens: document.getElementById("o")! },
    seat: () => 0,
    socket: () => socket,
    summary: () => Promise.resolve(summary),
    map: { onDrawn: (l) => void (drawn = l), centreOn: (x, y) => void centred.push([x, y]), scrollBy: () => undefined, scrollToEdge: () => undefined, togglePlane: () => void toggled++, modelOf: () => model },
    leave: () => void left++,
    settings: () => undefined,
  });
  return { hud, socket, centred, draw: () => drawn!(model, unit), left: () => left, toggled: () => toggled };
}

let current: ReturnType<typeof mount> | undefined;
afterEach(() => {
  current?.hud.dispose();
  current = undefined;
});

describe("the online game screen", () => {
  it("mounts the top bar with its status slot, the sidebar and the seat's totals", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.getElementById(TURN_SLOT_SELECTOR)).not.toBeNull());
    expect(document.querySelectorAll(".topbar button").length).toBeGreaterThanOrEqual(7);
    await waitFor(() => expect(document.body.textContent).toContain("120"));
  });

  it("sends orders and End Turn over the online transport", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.body.textContent).toContain("120"));
    fireEvent.click(getByRole(document.body, "button", { name: /done/i }));
    await waitFor(() => expect(current!.socket.sent.length).toBe(1));
    expect(current.socket.sent[0]!.seat).toBe(0);
    const turnBtn = document.querySelector<HTMLButtonElement>("p.next-turn button")!;
    for (let i = 0; i < 20 && turnBtn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(turnBtn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(getByRole(document.body, "button", { name: /next turn/i }));
    expect(current.socket.readied()).toBe(1);
  });

  it("locks UI at once and advances mover in sequential mode (T-894, T-895)", async () => {
    current = mount({
      TurnState: { mode: "sequential", active: 0, acting: [0, 1], awaiting: [0, 1] },
    });
    current.draw();
    await waitFor(() => expect(document.getElementById("mover-status")?.textContent).toContain(english.t("ui/mover/seat", { seat: 1 })));
    expect(document.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBeNull();
    const turnBtn = document.querySelector<HTMLButtonElement>("p.next-turn button")!;
    for (let i = 0; i < 20 && turnBtn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(turnBtn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(getByRole(document.body, "button", { name: /next turn/i }));
    expect(current.socket.readied()).toBe(1);
    await waitFor(() => expect(document.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBe("true"));
    expect(document.getElementById("mover-status")?.textContent).toContain(english.t("ui/mover/seat", { seat: 2 }));
  });

  it("keeps controls active in concurrent mode until last participant is ready (T-896)", async () => {
    current = mount({
      TurnState: { mode: "concurrent", active: null, acting: [0, 1], awaiting: [0, 1] },
    });
    current.draw();
    current.hud.setTurn({ turn: 3, timer_secs: 60, acting: [0, 1], awaiting: [0, 1] });
    await waitFor(() => expect(document.getElementById("mover-status")?.textContent).toContain(english.t("ui/mover/all")));
    const turnBtn = document.querySelector<HTMLButtonElement>("p.next-turn button")!;
    for (let i = 0; i < 20 && turnBtn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(turnBtn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(getByRole(document.body, "button", { name: /next turn/i }));
    expect(current.socket.readied()).toBe(1);
    await waitFor(() => expect(document.querySelector("p.next-turn button")?.textContent).toBe(english.t("ui/button/waiting-others")));
    expect(document.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBeNull();
    // Clicking Done remains interactive while waiting for Seat 2.
    fireEvent.click(getByRole(document.body, "button", { name: /done/i }));
    await waitFor(() => expect(current!.socket.sent.length).toBe(1));

    // When Seat 0 is the last seat awaiting, clicking Next Turn locks UI immediately to resolving.
    current.hud.setTurn({ turn: 3, timer_secs: 60, acting: [0, 1], awaiting: [0] });
    await waitFor(() => expect((document.querySelector("p.next-turn button") as HTMLButtonElement).disabled).toBe(false));
    for (let i = 0; i < 20 && turnBtn.dataset.turnStep !== "turn"; i++) {
      fireEvent.click(turnBtn);
      await new Promise((r) => setTimeout(r, 0));
    }
    fireEvent.click(getByRole(document.body, "button", { name: /next turn/i }));
    expect(current.socket.readied()).toBe(2);
    await waitFor(() => expect(document.querySelector(".screen-root")?.getAttribute("data-ui-disabled")).toBe("true"));
    expect(document.getElementById("mover-status")?.textContent).toContain(english.t("ui/mover/resolving"));
  });

  it("asks the server for the open decisions after a refresh", async () => {
    current = mount();
    current.hud.refresh();
    await waitFor(() => expect(current!.socket.asked).toContainEqual({ q: "Decisions" }));
  });

  it("opens an empire screen from the top bar by asking the server for its data", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.querySelectorAll(".topbar button").length).toBeGreaterThanOrEqual(7));
    fireEvent.click(getByRole(document.querySelector(".topbar") as HTMLElement, "button", { name: /spells/i }));
    await waitFor(() => expect(current!.socket.asked).toContainEqual({ q: "Spells" }));
  });

  it("tells a batch's events as news beside the map, not in a dialog (UX-09)", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.body.textContent).toContain("120"));
    const events: Event[] = [
      { seq: 1, turn: 3, vis: "All", kind: { t: "EventChosen", event: "core:event/harvest-moon", victim: null } } as unknown as Event,
      { seq: 2, turn: 4, vis: "All", kind: { t: "TurnStarted", turn: 4 } } as unknown as Event,
    ];
    current.hud.pushEvents(events);
    current.draw();
    await waitFor(() => expect(document.querySelector('#news [data-news="ui/report/event"]')).not.toBeNull());
    expect(document.querySelector('#d [role="dialog"]')).toBeNull();
  });
});

describe("resigning online (T-848)", () => {
  it("confirms, sends Resign and leaves for the lobby", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.querySelectorAll(".topbar button").length).toBeGreaterThanOrEqual(7));
    fireEvent.click(getByRole(document.querySelector(".topbar") as HTMLElement, "button", { name: /game/i }));
    fireEvent.click(await waitFor(() => getByRole(document.body, "button", { name: english.t("ui/game/resign") })));
    expect(current.left()).toBe(0);
    fireEvent.click(await waitFor(() => getByRole(document.body, "button", { name: english.t("ui/confirm/yes") })));
    await waitFor(() => expect(current!.socket.sent.length).toBe(1));
    expect(current.socket.sent[0]!.cmd).toEqual({ t: "Resign" });
    expect(current.left()).toBe(1);
  });
});

describe("the online plane switch and food", () => {
  it("shows the food surplus of the seat's own cities, not a placeholder zero", async () => {
    const cities = [
      { id: 1, mine: true, food: 4 },
      { id: 2, mine: true, food: -1 },
      { id: 3, mine: false, food: 50 },
    ];
    current = mount({ CitiesOverview: { cities } });
    current.draw();
    await waitFor(() => expect(current!.socket.asked).toContainEqual({ q: "CitiesOverview" }));
    await waitFor(() => expect(document.querySelector("#totals-food button")!.getAttribute("aria-label")).toBe(english.t("ui/totals/food", { change: "+3" })));
  });

  it("switches the map's plane with the plane key", async () => {
    current = mount();
    current.draw();
    await waitFor(() => expect(document.querySelectorAll(".topbar button").length).toBeGreaterThanOrEqual(7));
    fireEvent.keyDown(document, { key: "p" });
    await waitFor(() => expect(current!.toggled()).toBe(1));
  });
});

describe("the online battle link", () => {
  it("answers battle info, ranged previews, the auto step, unit views and decisions from server queries", async () => {
    const asked: unknown[] = [];
    const socket = {
      query: <T,>(q: unknown) => {
        asked.push(q);
        return Promise.resolve({ answered: q } as unknown as T);
      },
      command: () => undefined,
    };
    const link = onlineBattleLink(() => 2, () => socket as never, { battleView: () => Promise.resolve(null) });
    expect(link.seat).toBe(2);
    await link.battleInfo?.(2);
    await link.rangedPreview?.(2, 5, 6);
    await link.battleAutoStep?.(2);
    await link.unitView?.(2, 9);
    await link.decisions?.(2);
    expect(asked).toEqual([{ q: "BattleInfo" }, { q: "RangedPreview", attacker: 5, target: 6 }, { q: "BattleAutoStep" }, { q: "UnitView", unit: 9 }, { q: "Decisions" }]);
  });

  it("asks for the spoils on both planes and the vault, and marks them covered (UX-24)", async () => {
    const asked: unknown[] = [];
    const socket = {
      query: <T,>(q: { q: string; plane?: number }) => {
        asked.push(q);
        return Promise.resolve((q.q === "Treasure" ? (q.plane === 0 ? [{ kind: "gold", amount: 30 }] : []) : { items: [{ id: 7 }] }) as unknown as T);
      },
      command: () => undefined,
    };
    const link = onlineBattleLink(() => 1, () => socket as never, { battleView: () => Promise.resolve(null) });
    const spoils = await link.spoils?.(1, 4, 5);
    expect(spoils?.rows).toEqual([{ kind: "gold", amount: 30 }]);
    expect(spoils?.items).toEqual([{ id: 7 }]);
    expect(asked).toContainEqual({ q: "Treasure", plane: 1, x: 4, y: 5 });
    expect(await link.vaultItems?.(1)).toEqual([{ id: 7 }]);
    expect(link.equip).toBeUndefined();
    coverSpoils(4, 5);
    expect(takeCoveredSpoils(4, 5)).toBe(true);
    expect(takeCoveredSpoils(4, 5)).toBe(false);
  });

  it("has no answers while the seat is not connected", async () => {
    const link = onlineBattleLink(() => 0, () => undefined, { battleView: () => Promise.resolve(null) });
    expect(await link.battleInfo?.(0)).toBeNull();
  });
});
