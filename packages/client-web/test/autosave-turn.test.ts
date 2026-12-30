import { describe, expect, it } from "vitest";
import { turnOpenedBy } from "../src/autosave";

describe("turnOpenedBy", () => {
  const ev = (kind: unknown, turn: number) => ({ kind, turn, seq: "0", vis: "Public" }) as never;
  it("finds the turn a Core start phase or TurnStarted opens", () => {
    expect(turnOpenedBy([ev({ t: "PhaseRaised", phase: "core:phase/turnStart" }, 4)])).toBe(4);
    expect(turnOpenedBy([ev({ t: "TurnStarted", turn: 8 }, 8)])).toBe(8);
    expect(turnOpenedBy([ev({ t: "PhaseRaised", phase: "core:phase/other" }, 5)])).toBeUndefined();
  });
});
