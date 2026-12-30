// The core's refusals as text (T-108).
import { describe, expect, it } from "vitest";
import type { SessionReply } from "client-sdk";
import { replyText } from "./reasons";

const rejected = (core: unknown): SessionReply => ({ t: "Rejected", error: { core } }) as unknown as SessionReply;

describe("replyText", () => {
  it("says an accepted order is accepted", () => {
    expect(replyText({ t: "Ok" } as unknown as SessionReply)).toBe("Order accepted.");
  });

  it("names the reason of a refusal and fills in what the sentence needs", () => {
    expect(replyText(rejected({ FarmersBelowMinimum: 1 }), { min: 3 })).toBe("Refused: the city needs at least 3 farmers to feed its citizens");
    expect(replyText(rejected({ InsufficientGold: { price: 48n, gold: 10n } }))).toBe("Refused: not enough gold: the price is 48, you have 10");
    expect(replyText(rejected({ NotSellable: "test:building/shrine" }))).toBe("Refused: Shrine cannot be sold");
    expect(replyText(rejected({ NotAnEnemy: 192 }))).toBe("Refused: that target cannot be attacked");
    expect(replyText(rejected("NoRules"))).toBe("Refused: this game has no rules for that");
  });

  it("shows a plain sentence for session-level rejections and never raw JSON", () => {
    expect(replyText({ t: "Rejected", error: "not_your_turn" } as unknown as SessionReply)).toBe("Refused: it is not your turn");
    expect(replyText({ t: "Rejected", error: { open_decisions: 2 } } as unknown as SessionReply)).toBe("Refused: there are 2 open decisions to answer first");
    const unmapped = replyText({ t: "Rejected", error: { FutureSessionError: 1 } } as unknown as SessionReply);
    expect(unmapped).not.toContain("{");
    expect(unmapped).toContain("FutureSessionError");
  });

  it("shows a reason it has no sentence for as the core gave it without raw JSON", () => {
    const text = replyText(rejected({ Overflow: 0 }));
    expect(text).toContain("Overflow");
    expect(text).not.toContain("{");
  });
});
