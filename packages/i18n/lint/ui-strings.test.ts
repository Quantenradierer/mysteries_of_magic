// UI string lint (T-042b): every user-facing string in UI source is an i18n key. The checker is
// pure (source text in, findings out); this file also scans the real UI sources.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { en } from "../index";
import manifest from "../../skins/placeholder/manifest.json" with { type: "json" };
import { lintHtml, lintTypeScript, markupKeys, usedKeys } from "./ui-strings";

const clientWeb = fileURLToPath(new URL("../../client-web/", import.meta.url));
const uiPackage = fileURLToPath(new URL("../../ui/", import.meta.url));

// The ui package's screen sources (T-044); its tests are not UI source.
function uiSources(): string[] {
  return [join(uiPackage, "index.ts"), ...filesUnder(join(uiPackage, "src"), /\.tsx?$/)].filter(
    (file) => !file.includes(".test."),
  );
}

// Generated WASM glue (src/wasm*, git-ignored) is not hand-written UI source; nor is the
// developer-only stale-build banner (T-846), which never ships in a production build.
function filesUnder(dir: string, pattern: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name.startsWith("wasm") ? [] : filesUnder(path, pattern);
    return pattern.test(name) && name !== "stale-wasm.ts" ? [path] : [];
  });
}

describe("ui string lint: TypeScript", () => {
  it("fails a deliberately hard-coded string assigned to the DOM", () => {
    const findings = lintTypeScript("fixture.ts", 'el.textContent = "Hard coded";');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.text).toBe("Hard coded");
    expect(findings[0]?.line).toBe(1);
  });

  it("fails hard-coded text in a template literal and in a conditional", () => {
    const src = [
      "const a = `step ${i} done`;",
      'const b = ok ? "match" : "mismatch";',
    ].join("\n");
    expect(lintTypeScript("fixture.ts", src).map((f) => f.line)).toEqual([1, 2, 2]);
  });

  it("fails hard-coded JSX text and aria-label", () => {
    const src = [
      "export const view = (",
      '  <button aria-label="Close panel" title="Hello there">',
      "    Next turn",
      "  </button>",
      ");",
    ].join("\n");
    const found = lintTypeScript("fixture.tsx", src).map((f) => f.text);
    expect(found).toEqual(["Close panel", "Hello there", "Next turn"]);
  });

  it("allows i18n keys, DOM and protocol tokens, and module paths", () => {
    const src = [
      'import { english } from "i18n";',
      'const out = document.getElementById("out");',
      'const w = new Worker(new URL("./core.worker.ts", import.meta.url), { type: "module" });',
      'if (reply.t !== "Ok") throw new Error(english.t("spike/refused", { stat: 99 }));',
      'const v = { kind: "World" };',
      'type K = Foo["controllers"];',
      'el.removeAttribute("data-i18n");',
    ].join("\n");
    expect(lintTypeScript("fixture.ts", src)).toEqual([]);
  });

  it("allows token lists, error messages, endsWith and aria-hidden, but not other arrays", () => {
    const ok = [
      'const RARITY_TOKENS = ["common", "rare"] as const;',
      'throw new Error("no sailable terrain");',
      'id.endsWith("/setup");',
      'const x = <span aria-hidden="true" />;',
    ].join("\n");
    expect(lintTypeScript("fixture.tsx", ok)).toEqual([]);
    expect(lintTypeScript("fixture.ts", 'const names = ["common", "rare"];').map((f) => f.text)).toEqual(["common", "rare"]);
  });

  it("allows property names before `in` and canvas drawing tokens, but not other assigned text", () => {
    const ok = ['if ("filter" in ctx) ctx.filter = "blur(2px)";', 'ctx.lineCap = "round";'].join("\n");
    expect(lintTypeScript("fixture.ts", ok)).toEqual([]);
    expect(lintTypeScript("fixture.ts", 'el.title = "Round";').map((f) => f.text)).toEqual(["Round"]);
  });

  it("fails a key argument that is not a literal", () => {
    const findings = lintTypeScript("fixture.ts", "english.t(`spike/${name}`);");
    expect(findings.map((f) => f.text)).toEqual(["t() key must be a string literal"]);
  });

  it("allows a key-shaped literal anywhere and lists every key a file names", () => {
    const src = [
      'english.t("spike/a");',
      't("spike/b", { n: 1 });',
      'const c = ok ? "spike/c" : "spike/d";',
    ].join("\n");
    expect(lintTypeScript("fixture.ts", src)).toEqual([]);
    expect(usedKeys("fixture.ts", src)).toEqual(["spike/a", "spike/b", "spike/c", "spike/d"]);
  });
});

describe("ui string lint: HTML", () => {
  it("fails visible text and user-facing attributes in markup", () => {
    const src = '<p>Hello <strong id="s">running</strong></p><img alt="Logo" src="a.svg">';
    expect(lintHtml("fixture.html", src).map((f) => f.text)).toEqual([
      "Hello",
      "running",
      "Logo",
    ]);
  });

  it("allows markup that carries its text as an i18n key", () => {
    const src = '<p><span data-i18n="spike/hashes"></span> <strong id="s" data-i18n="spike/running"></strong></p>';
    expect(lintHtml("fixture.html", src)).toEqual([]);
  });
});

describe("ui string lint: the real UI sources", () => {
  it("finds no hard-coded user-facing string in client-web", () => {
    const files = [
      ...filesUnder(join(clientWeb, "src"), /\.tsx?$/),
      join(clientWeb, "index.html"),
    ];
    const findings = files.flatMap((file) => {
      const source = readFileSync(file, "utf8");
      return file.endsWith(".html") ? lintHtml(file, source) : lintTypeScript(file, source);
    });
    expect(findings.map((f) => `${f.file}:${f.line} ${JSON.stringify(f.text)}`)).toEqual([]);
  });

  it("finds no hard-coded user-facing string in the ui package", () => {
    const findings = uiSources().flatMap((file) => lintTypeScript(file, readFileSync(file, "utf8")));
    expect(findings.map((f) => `${f.file}:${f.line} ${JSON.stringify(f.text)}`)).toEqual([]);
  });

  it("uses only keys that exist in the English catalogue", () => {
    const files = [...filesUnder(join(clientWeb, "src"), /\.tsx?$/), ...uiSources()];
    const html = join(clientWeb, "index.html");
    const sources = [...files.map((f) => [f, usedKeys(f, readFileSync(f, "utf8"))] as const)];
    sources.push([html, markupKeys(readFileSync(html, "utf8"))] as const);
    const missing = sources.flatMap(([file, keys]) =>
      keys.filter((key) => !Object.hasOwn(en, key)).map((key) => `${file}: ${key}`),
    );
    expect(missing).toEqual([]);
  });

  it("finds every ui/ key the placeholder skin names in the English catalogue", () => {
    const missing = Object.keys(manifest.entries).filter(
      (key) => key.startsWith("ui/") && !Object.hasOwn(en, key),
    );
    expect(missing).toEqual([]);
  });
});
