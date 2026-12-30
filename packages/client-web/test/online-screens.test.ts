// The online empire screens (T-850, design): each opens from the top bar and draws the seat's own
// answers to server queries; a seat that the server answers nil shows nothing.
import { configure, fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { afterEach, describe, expect, it } from "vitest";
import type { Command, OnlineMapModel, Piece, SeatSummary } from "client-sdk";
import { mountOnlineHud, type HudSocket } from "../src/online-hud";

configure({ asyncUtilTimeout: 5_000 });

const summary = { seat: 0, turn: 3, wizard: 1, gold: 120, mana: 40, planes: 2, width: 4, height: 3, seats: 2, units: [], cities: [] } as unknown as SeatSummary;
const unit: Piece = { id: 7, x: 1, y: 1, mine: true, plane: 0 };
const model = { width: 4, height: 3, terrain: new Map([[0, 1]]), visible: new Set(), units: [unit], cities: [] } as unknown as OnlineMapModel;

const ledger = {
  cities: [
    { id: 5, name: "Avalon", x: 1, y: 1, mine: true, owner: 1, race: "Human", outpost: false, population: 4, food: 2, production: 3, gold: 5, build: null, turns: null },
  ],
};

function mount(answers: Record<string, unknown>) {
  document.body.innerHTML = `<div id="s"></div><div id="m"></div><div id="d"></div><div id="u"></div><div id="o"></div>`;
  const asked: { q: string }[] = [];
  const socket: HudSocket = {
    command: (_seat: number, _cmd: Command) => undefined,
    ready: () => undefined,
    query: <T,>(q: unknown) => {
      asked.push(q as { q: string });
      return Promise.resolve((answers[(q as { q: string }).q] ?? null) as T);
    },
  };
  let drawn: ((m: OnlineMapModel, s: Piece | undefined) => void) | undefined;
  const hud = mountOnlineHud({
    hosts: { screen: document.getElementById("s")!, menu: document.getElementById("m")!, dialogs: document.getElementById("d")!, unavailable: document.getElementById("u")!, screens: document.getElementById("o")! },
    seat: () => 0,
    socket: () => socket,
    summary: () => Promise.resolve(summary),
    map: { onDrawn: (l) => void (drawn = l), centreOn: () => undefined, scrollBy: () => undefined, scrollToEdge: () => undefined, togglePlane: () => undefined, modelOf: () => undefined },
    leave: () => undefined,
    settings: () => undefined,
  });
  drawn!(model, unit);
  return { hud, asked };
}

let current: ReturnType<typeof mount> | undefined;
afterEach(() => {
  current?.hud.dispose();
  current = undefined;
});

const press = async (name: RegExp) => {
  await waitFor(() => expect(document.querySelectorAll(".topbar button").length).toBeGreaterThanOrEqual(7));
  fireEvent.click(getByRole(document.querySelector(".topbar") as HTMLElement, "button", { name }));
};

describe("the online empire screens", () => {
  it("lists the seat's own cities on the Cities screen from its CitiesOverview answer", async () => {
    current = mount({ CitiesOverview: ledger });
    await press(/cities/i);
    await waitFor(() => expect(document.getElementById("join-screen-cities")!.textContent).toContain("Avalon"));
    expect(current.asked.map((a) => a.q)).toContain("CitiesOverview");
  });

  it("asks for the Magic, Spells and Armies views when each opens, and for no more than the totals and the waiting list need before", async () => {
    current = mount({});
    expect(current.asked.map((a) => a.q).filter((q) => q !== "Decisions" && q !== "CitiesOverview" && q !== "Tax" && q !== "Magic" && q !== "Spells" && q !== "TurnState" && q !== "UnitCards")).toEqual([]);
    await press(/magic/i);
    await waitFor(() => expect(current!.asked.map((a) => a.q)).toContain("Magic"));
    await press(/spells/i);
    await waitFor(() => expect(current!.asked.map((a) => a.q)).toContain("Spells"));
    await press(/armies/i);
    await waitFor(() => expect(current!.asked.map((a) => a.q)).toEqual(expect.arrayContaining(["Armies", "Designer"])));
  });

  it("shows nothing for a seat the server answers nil, and does not throw", async () => {
    current = mount({});
    await press(/cities/i);
    await waitFor(() => expect(current!.asked.map((a) => a.q)).toContain("CitiesOverview"));
    expect(document.getElementById("join-screen-cities")!.textContent).not.toContain("Avalon");
  });

  it("opens the Wizards screen and the Treasury over the same queries, never the retired Info window (UX-03)", async () => {
    current = mount({});
    await press(/wizards/i);
    await waitFor(() => expect(document.getElementById("join-screen-wizards")!.hidden).toBe(false));
    await waitFor(() => expect(current!.asked.map((a) => a.q)).toEqual(expect.arrayContaining(["History", "Astrologer"])));
    fireEvent.click(document.querySelector<HTMLElement>("#totals-gold button")!);
    await waitFor(() => expect(document.getElementById("join-screen-treasury")!.hidden).toBe(false));
    expect(document.getElementById("join-screen-info")).toBeNull();
  });

  it("opens the City panel from a ledger row with the CityView answer", async () => {
    current = mount({ CitiesOverview: ledger });
    await press(/cities/i);
    await waitFor(() => expect(document.getElementById("join-screen-cities")!.textContent).toContain("Avalon"));
    fireEvent.click(document.querySelector<HTMLElement>("#join-screen-cities tr[data-city=\"5\"]")!);
    await waitFor(() => expect(current!.asked).toContainEqual({ q: "CityView", city: 5 }));
  });
});
