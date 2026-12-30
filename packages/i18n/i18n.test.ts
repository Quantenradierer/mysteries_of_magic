// Vitest: the English catalogue resolves its keys and reports missing ones (T-042).
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createTranslator, english, en } from "./index";

describe("i18n", () => {
  it("translates a key from the English catalogue", () => {
    expect(english.t("ui/button/next-turn")).toBe("Next turn");
  });

  it("throws on a missing key instead of returning the key", () => {
    expect(() => english.t("ui/button/nope")).toThrow("missing key ui/button/nope");
  });

  it("fills named arguments and throws when one is missing", () => {
    const tr = createTranslator({ "a/b": "step {i} of {n}" });
    expect(tr.t("a/b", { i: 2, n: 5 })).toBe("step 2 of 5");
    expect(() => tr.t("a/b", { i: 2 })).toThrow("missing argument n for a/b");
  });

  it("reports which keys a catalogue holds", () => {
    const tr = createTranslator({ "a/b": "x" });
    expect(tr.has("a/b")).toBe(true);
    expect(tr.has("a/c")).toBe(false);
  });

  it("keeps every key namespaced by a slash and free of empty text", () => {
    for (const [key, text] of Object.entries(en)) {
      expect(key).toMatch(/^[a-z]+(\/[a-z0-9-]+)+$/);
      expect(text.trim()).not.toBe("");
    }
  });

  it("holds every nameKey and descKey that Core content records use", () => {
    const dir = new URL("../../data/core-content/content/", import.meta.url);
    const missing: string[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === "object") {
        for (const [k, v] of Object.entries(node)) {
          if (typeof v === "string" && /Key$/.test(k) && v.startsWith("core/")) {
            if (!(v in en)) missing.push(v);
          } else walk(v);
        }
      }
    };
    for (const f of readdirSync(dir)) walk(JSON.parse(readFileSync(new URL(f, dir), "utf8")));
    expect(missing).toEqual([]);
  });
});
