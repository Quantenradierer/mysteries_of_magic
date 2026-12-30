// Runtime locales (T-834b, architecture §11): switching the active locale live, the English
// fallback for missing keys, `Intl`-backed pluralization and number formatting, and the
// `dir` attribute on the document element.
import { describe, expect, it, beforeEach } from "vitest";
import { active, de, detectLocale, en, english, fill, formatNumber, getLocale, localeIds, pluralCategory, registerLocale, setLocale, sjn, subscribeLocale, tlh } from "i18n";

describe("runtime locales (T-834b)", () => {
  beforeEach(() => {
    // Every test starts on the shipped English locale.
    setLocale("en");
  });

  it("switches the active locale and translates through it", () => {
    registerLocale({ id: "fr", dir: "ltr", catalog: { "ui/settings/heading": "Paramètres" } });
    expect(localeIds()).toContain("fr");
    setLocale("fr");
    expect(getLocale().id).toBe("fr");
    expect(active.t("ui/settings/heading")).toBe("Paramètres");
    // A key the locale does not ship falls back to English, never to the key text.
    expect(active.t("ui/button/next-turn")).toBe("Next turn");
  });

  it("falls back to en for a key missing in the active locale", () => {
    registerLocale({ id: "fr", dir: "ltr", catalog: {} });
    setLocale("fr");
    expect(active.t("ui/button/next-turn")).toBe("Next turn");
    // A key missing in both locales throws, like a missing key.
    expect(() => active.t("ui/no/such/key")).toThrow("missing key ui/no/such/key");
  });

  it("throws when the locale is not registered", () => {
    expect(() => setLocale("xx")).toThrow("unknown locale xx");
  });

  it("applies the locale's dir to the element passed in on switch", () => {
    // The browser's `document` does not exist in Node: a detached element stands in for it.
    const attrs = new Map<string, string>();
    const root = {
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      getAttribute: (name: string) => attrs.get(name) ?? null,
    } as unknown as HTMLElement;
    registerLocale({ id: "ar", dir: "rtl", catalog: {} });
    setLocale("ar", root);
    expect(root.getAttribute("dir")).toBe("rtl");
    setLocale("en", root);
    expect(root.getAttribute("dir")).toBe("ltr");
  });

  it("pluralizes through Intl.PluralRules", () => {
    expect(pluralCategory(1, "en")).toBe("one");
    expect(pluralCategory(2, "en")).toBe("other");
    expect(pluralCategory(0, "fr")).toBe("one");
    expect(pluralCategory(2, "fr")).toBe("other");
  });

  it("formats numbers through Intl.NumberFormat", () => {
    expect(formatNumber(1234.5678, "en")).toBe("1,234.568");
    expect(formatNumber(-0, "en")).toBe("0");
  });

  it("selects the plural branch for a count placeholder and formats numbers", () => {
    // The plural construct is `{one} item|{other} items`, and the count is formatted and appended.
    expect(fill("{one} item|{other} items", "k", { count: 1 }, "en")).toBe("1 item");
    expect(fill("{one} item|{other} items", "k", { count: 5 }, "en")).toBe("5 items");
    // A non-count number formats through the locale's NumberFormat.
    expect(fill("gold {n}", "k", { n: 1234.5678 }, "en")).toBe("gold 1,234.568");
    // A missing argument throws, like a missing key.
    expect(() => fill("{one} item|{other} items", "k", {}, "en")).toThrow("missing argument count for k");
  });

  it("ships de, sjn, and tlh with full key and placeholder parity", () => {
    expect(localeIds()).toEqual(expect.arrayContaining(["en", "de", "sjn", "tlh"]));
    const enKeys = Object.keys(en);
    const placeholders = (s: string): string[] => [...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();
    for (const [id, catalog] of [["de", de], ["sjn", sjn], ["tlh", tlh]] as const) {
      expect(Object.keys(catalog).length).toBe(enKeys.length);
      for (const k of enKeys) {
        expect(catalog[k], `${id}:${k}`).toBeTypeOf("string");
        expect(catalog[k].trim(), `${id}:${k}`).not.toBe("");
        expect(placeholders(catalog[k]), `${id}:${k}`).toEqual(placeholders(en[k]));
      }
      setLocale(id);
      expect(getLocale().id).toBe(id);
      expect(active.t("ui/button/next-turn")).not.toBe(en["ui/button/next-turn"]);
    }
    expect(en["ui/language/sjn"]).toBe("Sindarin");
    expect(en["ui/language/tlh"]).toBe("tlhIngan Hol");
  });

  it("leaves no English sentence in the German catalogue", () => {
    // Names, numbers and commands may be the same in both; a line with four or more words never is.
    const words = (s: string): number => s.replace(/\{[a-zA-Z0-9_]+\}/g, " ").match(/[A-Za-z]{2,}/g)?.length ?? 0;
    expect(Object.keys(en).filter((k) => de[k] === en[k] && !k.startsWith("spike/") && words(en[k]) > 3)).toEqual([]);
  });

  it("detects the best matching registered locale from browser language tags", () => {
    expect(detectLocale(["de-DE", "en-US"])).toBe("de");
    expect(detectLocale(["pl-PL", "de-AT"])).toBe("de");
    expect(detectLocale(["sjn"])).toBe("sjn");
    expect(detectLocale(["tlh-Klingon"])).toBe("tlh");
    expect(detectLocale(["ja-JP", "es-ES"])).toBe("en");
    expect(detectLocale([])).toBe("en");
  });

  it("routes english.t through the active locale and notifies subscribeLocale listeners", () => {
    const seen: string[] = [];
    const off = subscribeLocale((locale) => seen.push(locale.id));
    setLocale("de");
    expect(english.t("ui/button/next-turn")).toBe(de["ui/button/next-turn"]);
    expect(english.t("ui/button/patrol")).toBe("Patrouille");
    setLocale("sjn");
    expect(english.t("ui/button/next-turn")).toBe(sjn["ui/button/next-turn"]);
    off();
    setLocale("en");
    expect(english.t("ui/button/next-turn")).toBe("Next turn");
    expect(seen).toEqual(["de", "sjn"]);
  });
});
