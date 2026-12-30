import { describe, expect, it } from "vitest";
import { GameMode, clampInt, defaultOptions, hotseatCountsValid, maxAiOpponents, minMapSize, optionsValid, type NewGameLists } from "./new-game";

const lists: NewGameLists = {
  difficulties: [
    { id: "d/intro", nameKey: "core/difficulty/intro", gold: 125 },
    { id: "d/easy", nameKey: "core/difficulty/easy", gold: 100 },
    { id: "d/normal", nameKey: "core/difficulty/normal", gold: 75 },
  ],
  lands: [
    { id: "l/small", nameKey: "ui/new-game/land/small", pct: 15 },
    { id: "l/medium", nameKey: "ui/new-game/land/medium", pct: 20 },
    { id: "l/large", nameKey: "ui/new-game/land/large", pct: 30 },
  ],
  magics: [
    { id: "m/weak", nameKey: "ui/new-game/magic/weak", pct: 50 },
    { id: "m/normal", nameKey: "ui/new-game/magic/normal", pct: 100 },
  ],
  wizards: { min: 2, max: 14 },
  map: { maxWidth: 240, maxHeight: 160, defaultWidth: 60, defaultHeight: 40 },
};

describe("new-game options (AT-NFR-01)", () => {
  it("preselects single player, the middle choices and the default map size", () => {
    const o = defaultOptions(lists);
    expect(o).toEqual({ mode: GameMode.Single, difficulty: "d/easy", wizards: 2, land: "l/medium", magic: "m/normal", width: 60, height: 40, autoSeats: [] });
    expect(optionsValid(lists, o)).toBe(true);
  });

  it("accepts 2 to 14 wizards and rejects 1 or 15", () => {
    const base = defaultOptions(lists);
    expect(optionsValid(lists, { ...base, wizards: 14 })).toBe(true);
    expect(optionsValid(lists, { ...base, wizards: 1 })).toBe(false);
    expect(optionsValid(lists, { ...base, wizards: 15 })).toBe(false);
  });

  it("keeps the map size between the minimum (60 x 40) and maximum (240 x 160)", () => {
    const base = defaultOptions(lists);
    expect(minMapSize(lists)).toEqual({ minWidth: 60, minHeight: 40 });
    expect(optionsValid(lists, { ...base, width: 240, height: 160 })).toBe(true);
    expect(optionsValid(lists, { ...base, width: 241 })).toBe(false);
    expect(optionsValid(lists, { ...base, height: 161 })).toBe(false);
    expect(optionsValid(lists, { ...base, width: 36, height: 24 })).toBe(false);
    expect(optionsValid(lists, { ...base, width: 59 })).toBe(false);
    expect(optionsValid(lists, { ...base, height: 39 })).toBe(false);
    expect(optionsValid(lists, { ...base, width: 0 })).toBe(false);
  });

  it("refuses an ID that is not in the content lists", () => {
    const base = defaultOptions(lists);
    expect(optionsValid(lists, { ...base, difficulty: "d/none" })).toBe(false);
    expect(optionsValid(lists, { ...base, land: "l/none" })).toBe(false);
    expect(optionsValid(lists, { ...base, mode: 9 as GameMode })).toBe(false);
  });

  it("clamps typed numbers into range and treats NaN as the minimum", () => {
    expect(clampInt(99, 2, 14)).toBe(14);
    expect(clampInt(-3, 1, 240)).toBe(1);
    expect(clampInt(Number.NaN, 2, 14)).toBe(2);
    expect(clampInt(7.9, 2, 14)).toBe(7);
  });

  it("caps hotseat AI opponents at 14 minus humans and rejects humans + AI above 14 (T-196b, SET-03)", () => {
    expect(maxAiOpponents(lists, 1)).toBe(13);
    expect(maxAiOpponents(lists, 4)).toBe(10);
    expect(maxAiOpponents(lists, 14)).toBe(0);
    expect(hotseatCountsValid(lists, 4, 10)).toBe(true);
    expect(hotseatCountsValid(lists, 14, 0)).toBe(true);
    expect(hotseatCountsValid(lists, 4, 11)).toBe(false);
    expect(hotseatCountsValid(lists, 8, 7)).toBe(false);
    expect(hotseatCountsValid(lists, 0, 5)).toBe(false);
    expect(hotseatCountsValid(lists, 1, 0)).toBe(false);

    const base = { ...defaultOptions(lists), mode: GameMode.Hotseat };
    expect(optionsValid(lists, { ...base, humans: 4, ai: 10, wizards: 14, autoSeats: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13] })).toBe(true);
    expect(optionsValid(lists, { ...base, humans: 4, ai: 11, wizards: 15, autoSeats: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] })).toBe(false);
    expect(optionsValid(lists, { ...base, humans: 10, ai: 5, wizards: 14, autoSeats: [10, 11, 12, 13] })).toBe(false);
  });

  it("accepts AI vs AI mode with 2 to max wizards", () => {
    const aiVsAi = { ...defaultOptions(lists), mode: GameMode.AiVsAi, wizards: 3 };
    expect(optionsValid(lists, aiVsAi)).toBe(true);
  });
});
