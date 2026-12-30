// T-880: the first turn opens on the capital, not on a black canvas, and the coach marks guide the
// first decisions. The permanent instruction line is gone (LP-34).
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultSettings, normalizeSettings } from "client-sdk";
import { TILE_PX } from "renderer";
import { mountDemo, type Demo } from "../src/demo";
import type { MapDebug, Surfaces } from "../src/map";
import { newGameLists, startRequest, type ContentRow, type SetupRow } from "../src/new-game-lists";
import { closeCores, nodeCore, nodeSurfaces } from "./node-core";
import {
  COACH_MARK_TOKENS,
  coachMarksOn,
  mountCoachMarks,
  raiseCoachMark,
  rememberCoachMark,
  type CoachMarkId,
} from "../src/coach-marks";

describe("T-880 first turn", () => {
  const dir = join(import.meta.dirname, "../../../data/core-content");
  const files: ContentRow[] = readdirSync(join(dir, "content"))
    .filter((n) => n.endsWith(".json"))
    .sort()
    .flatMap((n) => JSON.parse(readFileSync(join(dir, "content", n), "utf8")) as ContentRow[]);
  const lists = newGameLists(JSON.parse(readFileSync(join(dir, "content/setup.json"), "utf8")) as SetupRow[]);
  const options = { difficulty: lists.difficulties[2]!.id, wizards: 4, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 80, height: 50 };

  // The canvas stand-in with a view the test can move, as a player's drag or zoom does.
  let shown = { x: 0, y: 0, tilesX: 20, tilesY: 14 };
  let moved: (() => void) | undefined;
  const surfaces: Surfaces = {
    ...nodeSurfaces,
    map: async (host) => ({
      ...(await nodeSurfaces.map(host)),
      scrollTo: (x, y) => void (shown = { ...shown, x, y }),
      viewOrigin: () => shown,
      onView: (handler) => void (moved = handler),
    }),
  };

  let demo: Demo;
  beforeEach(async () => {
    document.body.innerHTML = `<p id="map-hint"></p><div id="map"></div><div id="battle-field"></div>
      <div id="battle-panel"></div><div id="screen"></div><div id="city"></div><div id="help"></div><div id="unit-window"></div>`;
    const core = nodeCore();
    await core.startGame(startRequest(options, "11", files, [], undefined, "", {}, 1));
    const byId = (id: string): HTMLElement => {
      const el = document.getElementById(id);
      if (!el) throw new Error(`no element #${id}`);
      return el;
    };
    demo = mountDemo(core, { seed: "1", width: 60, height: 40, debug: false, controllers: [] }, { map: byId("map"), battleField: byId("battle-field"), battlePanel: byId("battle-panel"), screen: byId("screen"), city: byId("city"), help: byId("help"), unitWindow: byId("unit-window") }, byId("map-hint"), surfaces);
    await demo.startLive();
  });
  afterEach(() => demo?.dispose());
  afterAll(closeCores);

  const mystMap = (): MapDebug => (window as unknown as { mystMap: MapDebug }).mystMap;

  it("opens on the capital at a tile size of at least 32 px", () => {
    // The window is centred on the seat's first city (the capital).
    const city = mystMap().pieces().cities.find((c) => c.mine)!;
    expect(mystMap().plane()).toBe(city.plane);
    const origin = mystMap().origin();
    expect(origin.x).toBeLessThanOrEqual(city.x);
    expect(origin.x + 20).toBeGreaterThan(city.x);
    expect(origin.y).toBeLessThanOrEqual(city.y);
    expect(origin.y + 14).toBeGreaterThan(city.y);
    // The zoom makes a tile at least 32 px on screen (TILE_PX is the size at zoom 1).
    const tilePx = TILE_PX * mystMap().zoom();
    expect(tilePx).toBeGreaterThanOrEqual(32);
  });

  it("scrolls on from where a drag or zoom left the view", async () => {
    shown = { x: 7, y: 9, tilesX: 12, tilesY: 9 };
    moved!();
    expect(mystMap().origin()).toEqual({ x: 7, y: 9 });
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", code: "ArrowRight", bubbles: true }));
    await vi.waitFor(() => expect(shown).toMatchObject({ x: 8, y: 9 }));
  });

  it("has no permanent instruction line above the map", () => {
    // The old "Click one of your units to select it…" sentence is gone; the hint element stays empty.
    const hint = document.getElementById("map-hint")!;
    expect(hint.textContent).toBe("");
  });
});

describe("T-880 coach marks", () => {
  it("are on by default and off with one setting (the real coachMarksOn)", () => {
    expect(coachMarksOn(defaultSettings().toggles)).toBe(true);
    const off = normalizeSettings({ toggles: { coach_marks: false } });
    expect(coachMarksOn(off.toggles)).toBe(false);
    // A missing toggle defaults to on.
    expect(coachMarksOn({})).toBe(true);
  });

  it("show once per profile using the real raiseCoachMark/rememberCoachMark", () => {
    const seen = new Set<string>();
    const id: CoachMarkId = "select-unit";
    // First offer raises the mark ...
    expect(raiseCoachMark(seen, id)).toBe(true);
    rememberCoachMark(seen, id);
    // ... and the same mark is never raised again for that profile.
    expect(raiseCoachMark(seen, id)).toBe(false);
    // A different mark still raises.
    expect(raiseCoachMark(seen, "production")).toBe(true);
  });

  it("mounts a skippable mark and remembers it once per profile", () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const seen = new Set<string>();
    const shown: CoachMarkId[] = [];
    const marks = mountCoachMarks(host, seen, (id) => shown.push(id));
    // Offering the first mark shows it and remembers it.
    marks.offer("select-unit");
    expect(shown).toEqual(["select-unit"]);
    expect(seen.has("select-unit")).toBe(true);
    // Offering it again does nothing: it was already shown for this profile.
    marks.offer("select-unit");
    expect(shown).toEqual(["select-unit"]);
    // Skip dismisses the current mark without raising another.
    const skip = host.querySelector<HTMLButtonElement>(".coach-mark-skip");
    expect(skip).not.toBeNull();
    skip?.click();
    expect(marks.current()).toBeUndefined();
    expect((host.querySelector(".coach-mark") as HTMLElement | null)?.hidden).toBe(true);
    // A different mark still shows after a skip.
    marks.offer("end-turn");
    expect(shown).toEqual(["select-unit", "end-turn"]);
    host.remove();
  });

  it("offers exactly the four first-turn marks, in order", () => {
    expect([...COACH_MARK_TOKENS]).toEqual(["select-unit", "production", "research", "end-turn"]);
  });
});
