// @vitest-environment happy-dom
// The hover card (UX-10), casting progress and the aiming banner (UX-04), names in the save list (B-20) and the ending (UX-25).
import { afterEach, expect, it, vi } from "vitest";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import type { ReactElement } from "react";
import type { CityView, SpellsView, TileInfoView, UnitView } from "client-sdk";
import { SequenceOverlayView } from "./announcements";
import { GameMenuView, GamePage } from "./game-menu";
import { HoverCardView, siteLabel, stackNames, worthACard } from "./hover-card";
import { AimBanner, ProgressList, progressLines } from "./waiting";
import { forgetWizardNames, namedWizards, rememberWizardName, rememberWizardRace } from "./wizard-names";

const byRole = (role: string, name?: string): HTMLElement | undefined =>
  Array.from(document.querySelectorAll<HTMLElement>(role === "button" ? "button" : `[role="${role}"]`)).find((el) => name === undefined || (el.getAttribute("aria-label") ?? el.textContent) === name);
const screen = {
  queryByRole: (role: string, o: { name?: string } = {}): HTMLElement | null => byRole(role, o.name) ?? null,
  getByRole: (role: string, o: { name?: string } = {}): HTMLElement => {
    const el = byRole(role, o.name);
    if (!el) throw new Error(`no ${role} ${o.name ?? ""}`);
    return el;
  },
};
const fireEvent = { click: (el: HTMLElement): void => flushSync(() => el.click()) };
let root: Root | undefined;
function render(view: ReactElement): { rerender(next: ReactElement): void } {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const rerender = (next: ReactElement): void => flushSync(() => root!.render(next));
  rerender(view);
  return { rerender };
}

afterEach(() => {
  flushSync(() => root?.unmount());
  document.body.replaceChildren();
  forgetWizardNames();
});

const tile = { plane: 0, x: 1, y: 1, explored: true, terrain: 1, special: 0, road: true, enchanted_road: false, corrupted: false, river: false, can_found: false, max_size: null, blocker: null } as TileInfoView;

it("names a rival's stack, its owner and the land under it", () => {
  rememberWizardName(9, "Ysolde");
  const units = [{ id: 1, record: "test:unit/spearman", mine: false }, { id: 2, mine: false }];
  render(<HoverCardView facts={{ tile, units, lead: { owner: 9, record: "test:unit/spearman" } as UnitView }} />);
  const card = screen.getByRole("tooltip").textContent!;
  expect(card).toContain("Ysolde");
  expect(card).toContain("Spearman");
  expect(card).toContain("Road");
});

it("tells a city's size and what an own one builds", () => {
  const city = { id: 3, name: "Willowmere", mine: true, owner: 1, race: "core:race/clansfolk", outpost: false, population: 4, build: null, turns: null } as unknown as CityView;
  render(<HoverCardView facts={{ tile, units: [], city }} />);
  const card = screen.getByRole("tooltip").textContent!;
  expect(card).toContain("Willowmere");
  expect(card).toContain("Clansfolk");
  expect(card).toContain("Builds nothing");
});

it("counts a stack by kind, words sites and stays silent over the unknown", () => {
  expect(stackNames([{ record: "test:unit/a" }, { record: "test:unit/b" }, { record: "test:unit/b" }])).toBe("B ×2, A");
  expect(siteLabel({ kind: "node-chaos" })).toContain("Chaos");
  expect(worthACard({ tile: { ...tile, explored: false }, units: [] })).toBe(false);
});

it("shows how much of a spell is paid and offers to stop it", () => {
  const stop = vi.fn();
  render(<ProgressList lines={progressLines({ casting: "test:spell/x", cast_spent: 10, cast_cost: 40, cast_turns: 3 } as SpellsView)} onOpen={() => {}} onCancel={stop} />);
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("25");
  expect(document.body.textContent).toContain("10 of 40 mana");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(stop).toHaveBeenCalledOnce();
});

it("says what to click for a finished spell, and leads to the wizards for one aimed at a wizard", () => {
  const go = vi.fn();
  const { rerender } = render(<AimBanner aim={{ decision: 1, spell: "test:spell/x", rule: "own-unit" }} onWizards={go} onLater={() => {}} onCancel={() => {}} />);
  expect(document.body.textContent).toContain("one of your units");
  expect(screen.queryByRole("button", { name: "Wizards" })).toBeNull();
  rerender(<AimBanner aim={{ decision: 1, spell: "test:spell/x", rule: "enemy-wizard" }} onWizards={go} onLater={() => {}} onCancel={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Wizards" }));
  expect(go).toHaveBeenCalledOnce();
});

it("keeps the player's wizard first among the names a save takes along", () => {
  rememberWizardName(2, "Rival");
  rememberWizardName(7, "Me");
  rememberWizardRace(7, "core:race/clansfolk");
  expect(namedWizards(7)).toEqual([{ id: 7, name: "Me", race: "core:race/clansfolk" }, { id: 2, name: "Rival" }]);
});

it("names the wizard in the save list", () => {
  const saves = [{ slot: 1, title: "Before the war", turn: 12, savedAt: "", size: 1, wizard: "Ysolde" }];
  render(<GameMenuView page={GamePage.Load} saves={saves} onPage={() => {}} onSlot={() => {}} onContinue={() => {}} />);
  expect(document.querySelector('[data-slot="1"]')!.textContent).toContain("Ysolde · Turn 12");
});

it("ends the game with its figures and three ways on", () => {
  const [skip, start] = [vi.fn(), vi.fn()];
  const summary = { turn: 88, cities: 6, history: { turn: 88, series: [{ wizard: 1, mine: true, points: [[1, 5], [88, 60]] as [number, number][] }] } };
  render(<SequenceOverlayView item={{ t: "sequence", kind: "score", victory: true, score: 900, percent: 11 }} summary={summary} onSkip={skip} onNewGame={start} onHallOfFame={() => {}} />);
  const page = screen.getByRole("dialog", { name: "Victory" });
  expect(page.textContent).toContain("88");
  expect(page.querySelector(".power-graph")).not.toBeNull();
  screen.getByRole("button", { name: "Hall of Fame" });
  screen.getByRole("button", { name: "Look at the map" });
  fireEvent.click(screen.getByRole("button", { name: "New game" }));
  expect(skip).toHaveBeenCalledOnce();
  expect(start).toHaveBeenCalledOnce();
});
