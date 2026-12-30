// The `.myst` header reader (T-054a) on the recorded save fixture: the native save bytes.
import { describe, expect, it } from "vitest";
import session from "../../fixtures/save-replay.json";
import { SaveError, readSaveSummary, slotFileName } from "./save-format";

function fromHex(hex: string): Uint8Array {
  return Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16)));
}

describe("readSaveSummary", () => {
  it("reads title, turn and save time from the recorded save's header", () => {
    const summary = readSaveSummary(fromHex(session.save_hex));
    expect(summary.title).toBe(session.title);
    expect(summary.savedAt).toBe(session.saved_at);
    expect(summary.turn).toBeGreaterThanOrEqual(0);
  });

  it("refuses bytes that are not a save", () => {
    expect(() => readSaveSummary(Uint8Array.from([1, 2]))).toThrow(SaveError);
    const bytes = fromHex(session.save_hex);
    bytes[4] ^= 0xff; // the header's first MessagePack byte
    expect(() => readSaveSummary(bytes)).toThrow(SaveError);
  });

  it("names slot files by slot number", () => {
    expect(slotFileName(3)).toBe("save-3.myst");
    expect(() => slotFileName(10)).toThrow(SaveError);
  });
});
