// i18n: every UI string and content name is a key (architecture §11). Catalogs are data; a key
// that is missing in the active locale falls back to English, never to the key text.
import catalogEn from "./en.json" with { type: "json" };
import catalogDe from "./de.json" with { type: "json" };
import catalogSjn from "./sjn.json" with { type: "json" };
import catalogTlh from "./tlh.json" with { type: "json" };

export type Catalog = Record<string, string>;

// Named arguments fill `{name}` placeholders in a text. A missing argument throws, like a missing key.
export type Args = Record<string, string | number>;

export interface Translator {
  t(key: string, args?: Args): string;
  has(key: string): boolean;
}

export function createTranslator(catalog: Catalog): Translator {
  return {
    t(key, args) {
      const text = catalog[key];
      if (text === undefined) throw new Error(`i18n: missing key ${key}`);
      return text.replace(/\{([a-zA-Z0-9]+)\}/g, (_, name: string) => {
        const value = args?.[name];
        if (value === undefined) throw new Error(`i18n: missing argument ${name} for ${key}`);
        return String(value);
      });
    },
    has: (key) => Object.hasOwn(catalog, key),
  };
}

// The English catalogue: the fallback every locale falls back to (`en`), exported under its own name.
export const en: Catalog = catalogEn;
export const de: Catalog = catalogDe;
export const sjn: Catalog = catalogSjn;
export const tlh: Catalog = catalogTlh;
export const english: Translator = {
  t: (key, args) => active.t(key, args),
  has: (key) => active.has(key),
};

/**
 * The catalogue text of an engine or content label (`core:city.farmers`, `explain.base`). Labels
 * come from data, so the one mapping from them to catalogue keys is here: `:` and `.` read as `/`.
 */
export function labelText(label: string, args?: Args): string {
  return english.t(label.replace(/[:.]/g, "/"), args);
}

// ---------------------------------------------------------------------------
// Runtime locales (T-834b, architecture §11): a registry of locales with a live
// active locale. A key missing in the active locale falls back to English; a key
// missing in both throws, like a missing key. `en` is always registered.

export type Dir = "ltr" | "rtl";

export interface Locale {
  id: string;
  dir: Dir;
  catalog: Catalog;
}

const FALLBACK_ID = "en";
const STATE_KEY = Symbol.for("mysteries.i18n.state");

interface I18nState {
  locales: Map<string, Locale>;
  activeId: string;
  localeListeners: Set<(locale: Locale) => void>;
}

const g = globalThis as typeof globalThis & { [STATE_KEY]?: I18nState };
const state: I18nState =
  g[STATE_KEY] ??
  (g[STATE_KEY] = {
    locales: new Map<string, Locale>([
      [FALLBACK_ID, { id: FALLBACK_ID, dir: "ltr", catalog: en }],
      ["de", { id: "de", dir: "ltr", catalog: de }],
      ["sjn", { id: "sjn", dir: "ltr", catalog: sjn }],
      ["tlh", { id: "tlh", dir: "ltr", catalog: tlh }],
    ]),
    activeId: FALLBACK_ID,
    localeListeners: new Set<(locale: Locale) => void>(),
  });
const { locales, localeListeners } = state;

/** Subscribes to active locale changes; returns an unsubscribe callback. */
export function subscribeLocale(fn: (locale: Locale) => void): () => void {
  localeListeners.add(fn);
  return () => void localeListeners.delete(fn);
}

/** Registers a locale (or replaces it when its id is known). */
export function registerLocale(locale: Locale): void {
  locales.set(locale.id, locale);
}

/** The ids of the registered locales, in registration order. */
export function localeIds(): string[] {
  return [...locales.keys()];
}

/**
 * Picks the best registered locale id for `candidates` (defaulting to `navigator.languages` /
 * `navigator.language` in a browser), matching exact tags first and primary subtags second.
 */
export function detectLocale(candidates?: readonly string[]): string {
  const tags =
    candidates ??
    (typeof navigator !== "undefined"
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : []);
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const tag = raw.trim().toLowerCase();
    if (!tag) continue;
    if (locales.has(tag)) return tag;
    const primary = tag.split(/[-_]/)[0];
    if (primary && locales.has(primary)) return primary;
  }
  return FALLBACK_ID;
}

/** The active locale; `en` until `setLocale` says otherwise. */
export function getLocale(): Locale {
  return locales.get(state.activeId) ?? locales.get(FALLBACK_ID)!;
}

/**
 * Makes `id` the active locale and applies its `dir` to `root` (the document element in a browser).
 * Throws when the id is not registered: a language the build does not ship is an error, not a guess.
 */
export function setLocale(id: string, root?: HTMLElement | null): Locale {
  const locale = locales.get(id);
  if (!locale) throw new Error(`i18n: unknown locale ${id}`);
  state.activeId = id;
  applyDir(root ?? (typeof document !== "undefined" ? document.documentElement : undefined), locale);
  localeListeners.forEach((fn) => fn(locale));
  return locale;
}

/** Sets the `dir` attribute of `root` to the locale's direction (a no-op without a root). */
export function applyDir(root: HTMLElement | null | undefined, locale: Locale): void {
  if (root) root.setAttribute("dir", locale.dir);
}

/** The active locale's translator, with the English fallback for missing keys. */
export const active: Translator = {
  t(key, args) {
    const locale = getLocale();
    const text = locale.catalog[key] ?? en[key];
    if (text === undefined) throw new Error(`i18n: missing key ${key}`);
    return fill(text, key, args, locale.id);
  },
  has(key) {
    return Object.hasOwn(getLocale().catalog, key) || Object.hasOwn(en, key);
  },
};

// ---------------------------------------------------------------------------
// `Intl`-backed formatting (T-834b): `{name}` interpolation stays for plain
// values; a placeholder named `count` pluralizes through `Intl.PluralRules`,
// and a number argument formats through `Intl.NumberFormat` in the locale.

const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"] as const;
export type PluralCategory = (typeof PLURAL_CATEGORIES)[number];

/** The plural category of `count` in `localeId` (`Intl.PluralRules`). */
export function pluralCategory(count: number, localeId: string): PluralCategory {
  return new Intl.PluralRules(localeId).select(count) as PluralCategory;
}

/** Formats `value` in `localeId` (`Intl.NumberFormat`, maximumFractionDigits 3). */
export function formatNumber(value: number, localeId: string): string {
  // `+ 0` turns -0, which a negated sum of nothing gives, into 0.
  return new Intl.NumberFormat(localeId, { maximumFractionDigits: 3 }).format(value + 0);
}

/**
 * Fills `{name}` placeholders of `text` (a catalogue line) with `args`. A placeholder named
 * `count` selects a `{zero|one|two|few|many|other}` branch in the text, which is replaced by the
 * count formatted through `Intl.NumberFormat` in `localeId`; every other number formats the same
 * way. A missing argument throws, like a missing key.
 */
export function fill(text: string, key: string, args: Args | undefined, localeId: string): string {
  const count = args?.count;
  const arg = (name: string): string => {
    const value = args?.[name];
    if (value === undefined) throw new Error(`i18n: missing argument ${name} for ${key}`);
    return typeof value === "number" ? formatNumber(value, localeId) : String(value);
  };
  // A plural construct is a `|`-separated run of `{category} …` branches (`{one} item|{other} items`).
  // The branch whose category matches `count` wins: the construct is replaced by the count formatted
  // through the locale's NumberFormat, followed by the winning branch's text (from just after its
  // placeholder to the end of the construct), with its `{name}` placeholders then filled.
  //
  // Single pass: every `{category}` placeholder is located, the run of branches it belongs to is
  // measured (the construct's exact span), the whole span is replaced in one operation, and the
  // cursor always tracks the exact end of the replaced segment so text between constructs survives.
  const CATEGORY = new RegExp(`\\{(${PLURAL_CATEGORIES.join("|")})\\}`, "g");
  const starts: Array<{ index: number; end: number; category: string }> = [];
  for (const m of text.matchAll(CATEGORY)) {
    const index = m.index ?? 0;
    starts.push({ index, end: index + m[0].length, category: m[1] });
  }
  if (starts.length === 0) return text.replace(/\{([a-zA-Z0-9]+)\}/g, (_, name: string) => arg(name));
  if (typeof count !== "number") {
    // No count: the plural construct has no branch to select, so the missing `count` argument
    // throws, like a missing key.
    throw new Error(`i18n: missing argument count for ${key}`);
  }
  // Group the branch starts into constructs: a branch joins the current construct when the text
  // between the previous branch's end and this one contains a `|` (the branch separator).
  const groups: Array<Array<{ index: number; end: number; category: string }>> = [];
  let group: Array<{ index: number; end: number; category: string }> = [starts[0]];
  for (let i = 1; i < starts.length; i++) {
    // Check if there's a `|` between the previous branch's end and this branch's start.
    const prevEnd = starts[i - 1].end;
    const currStart = starts[i].index;
    if (text.slice(prevEnd, currStart).includes("|")) group.push(starts[i]);
    else {
      groups.push(group);
      group = [starts[i]];
    }
  }
  groups.push(group);
  const category = pluralCategory(count, localeId);

  // Single pass over the constructs: each construct's exact span runs from its first branch's
  // placeholder to the end of its last branch's text (the next `|` after that placeholder, or the
  // end of the text). The cursor always lands on the exact end of the replaced span, so any text
  // between constructs is preserved by the `text.slice(cursor, first.index)` append below.
  let out = "";
  let cursor = 0;

  for (const g of groups) {
    const first = g[0];
    const last = g[g.length - 1];

    // Append text before this construct.
    out += text.slice(cursor, first.index);

    // Find the winning branch.
    const chosen = g.find((b) => b.category === category) ?? last;

    // The winning branch's text runs from just after its `{category}` to the next `|` or end of text.
    const chosenTextStart = chosen.end;
    const nextPipe = text.indexOf("|", chosenTextStart);
    const chosenTextEnd = nextPipe === -1 ? text.length : nextPipe;

    // Append the formatted count and the winning branch's text.
    out += formatNumber(count, localeId);
    out += text.slice(chosenTextStart, chosenTextEnd);

    // Move the cursor to the exact end of this construct: the end of the last branch's text, so
    // the gap between this construct and the next one is appended by the next iteration.
    const lastPipe = text.indexOf("|", last.end);
    const nextGroup = groups[groups.indexOf(g) + 1];
    cursor = lastPipe === -1
      ? (nextGroup ? nextGroup[0].index : text.length)
      : Math.min(lastPipe, nextGroup ? nextGroup[0].index : text.length);
  }

  // Append any remaining text.
  out += text.slice(cursor);
  
  // Fill the remaining placeholders.
  return out.replace(/\{([a-zA-Z0-9]+)\}/g, (_, name: string) => arg(name));
}