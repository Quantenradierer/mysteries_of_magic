import { describe, expect, it } from "vitest";
import { TopScreen } from "ui";
import { Route } from "../src/router";
import {
  clearRestoredSession,
  NEWS_TOKEN,
  parseRestoredSession,
  patchRestoredSession,
  playingScreenName,
  readRestoredSession,
  writeRestoredSession,
  type RestoredSessionState,
} from "../src/session-restore";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => void map.delete(k),
    setItem: (k, v) => void map.set(k, v),
  };
}

describe("session-restore", () => {
  it("returns undefined for empty, invalid JSON, wrong version, or unknown route/step", () => {
    expect(parseRestoredSession(null)).toBeUndefined();
    expect(parseRestoredSession("")).toBeUndefined();
    expect(parseRestoredSession("{not-json")).toBeUndefined();
    expect(parseRestoredSession(JSON.stringify({ v: 2, route: Route.Settings }))).toBeUndefined();
    expect(parseRestoredSession(JSON.stringify({ v: 1, route: "bogus-route" }))).toBeUndefined();
    expect(parseRestoredSession(JSON.stringify({ v: 1, route: Route.Setup, setupStep: "bogus-step" }))).toBeUndefined();
  });

  it("round-trips route, setup step, wizard/setup drafts, and playing dialog", () => {
    const storage = memoryStorage();
    const state: RestoredSessionState = {
      v: 1,
      route: Route.Setup,
      setupStep: "wizard",
      newGameOptions: { mode: 0, difficulty: "d/normal", land: "l/fair", magic: "m/normal", wizards: 4, width: 60, height: 40, autoSeats: [] },
      wizardState: {
        customAllowed: true,
        custom: { name: "Aldric", portrait: 3, books: { "r/life": 4 }, wizardTraits: ["t/alchemy"] },
      },
    };
    writeRestoredSession(state, storage);
    expect(readRestoredSession(storage)).toEqual(state);

    patchRestoredSession({ route: Route.Playing, setupStep: undefined, playingScreen: "Wizards" }, storage);
    const updated = readRestoredSession(storage);
    expect(updated?.route).toBe(Route.Playing);
    expect(updated?.setupStep).toBeUndefined();
    expect(updated?.playingScreen).toBe("Wizards");

    clearRestoredSession(storage);
    expect(readRestoredSession(storage)).toBeUndefined();
  });

  it("names every open screen, and drops one this version does not have (the old Info window)", () => {
    for (const [name, open] of Object.entries(TopScreen)) expect(playingScreenName(open)).toBe(name);
    expect(playingScreenName(undefined)).toBeUndefined();
    const read = (playingScreen: unknown) => parseRestoredSession(JSON.stringify({ v: 1, route: Route.Playing, playingScreen }));
    for (const name of ["Wizards", "Treasury", NEWS_TOKEN]) expect(read(name)?.playingScreen).toBe(name);
    // The number 5 was Info before; the game still comes back, on the map.
    for (const old of ["5", "Info", "Plane", 5, "toString"]) expect(read(old)).toEqual({ v: 1, route: Route.Playing });
  });

  it("ignores storage unavailability without throwing", () => {
    const broken = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(readRestoredSession(broken)).toBeUndefined();
    expect(() => writeRestoredSession({ v: 1, route: Route.Settings }, broken)).not.toThrow();
    expect(() => clearRestoredSession(broken)).not.toThrow();
  });
});
