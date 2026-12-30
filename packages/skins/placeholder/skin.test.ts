// Vitest: the placeholder skin maps logical keys to files and reports unknown ones (T-042).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assetFor, placeholder } from "./index";

describe("placeholder skin", () => {
  it("maps a logical key to its placeholder file", () => {
    expect(assetFor(placeholder, "spell/fire-bolt/icon")).toBe("spells/fire-bolt.webp");
  });

  it("returns undefined for a key the skin does not provide", () => {
    expect(assetFor(placeholder, "unit/nobody/figure")).toBeUndefined();
  });

  it("uses only logical keys of the documented shapes", () => {
    for (const key of Object.keys(placeholder.entries)) {
      expect(key).toMatch(/^(unit|city|terrain|ui|sfx|feature|spell|building|wizard|race|wizardTrait|battle|scene|event|item|ground)\/[a-z0-9-]+\/[a-z0-9-]+(\/[a-z0-9-]+)?$/);
    }
  });

  // Graphics gaps: each buildable building has a skyline sprite (housing and trade-goods are not buildable).
  it("has a skyline sprite for every buildable building", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    const list = JSON.parse(readFileSync(join(dir, "../../../data/core-content/content/buildings.json"), "utf8")) as { id: string }[];
    const ids = list.map((b) => b.id.replace(/^core:building\//, "")).filter((id) => id !== "housing" && id !== "trade-goods");
    expect(ids.length).toBe(33);
    for (const id of ids) {
      const file = assetFor(placeholder, `building/${id}/sprite`);
      expect(file, id).toBeDefined();
      expect(existsSync(join(dir, file!)), id).toBe(true);
    }
  });

  it("has art for every story scene", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const id of ["intro-0", "intro-1", "conquest", "return", "mastery-win", "mastery-loss", "game-win", "game-loss", "city-enchant"]) {
      const file = assetFor(placeholder, `scene/${id}/art`);
      expect(file, id).toBe(`scene/${id}.webp`);
      expect(existsSync(join(dir, file!)), id).toBe(true);
    }
  });

  it("has art for every random event", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const id of ["eclipse", "harvest-moon", "chaos-tide", "green-conjunction", "blue-conjunction", "mana-drought", "sever-magic", "starfall", "earthquake", "plague", "rebellion", "piracy", "depletion", "new-minerals", "population-boom", "donation", "gift", "diplomatic-marriage"]) {
      const file = assetFor(placeholder, `event/${id}/picture`);
      expect(file, id).toBe(`event/${id}.webp`);
      expect(existsSync(join(dir, file!)), id).toBe(true);
    }
  });

  it("has art for every item type and every designer icon", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const id of ["sword", "mace", "axe", "bow", "staff", "wand", "shield", "chain-mail", "plate-mail", "jewelry", "broadsword", "halberd"]) {
      const file = assetFor(placeholder, `item/${id}/icon`);
      expect(file, id).toBe(`item/${id}.webp`);
      expect(existsSync(join(dir, file!)), id).toBe(true);
    }
  });

  it("has art for the housing and trade goods builds", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const id of ["housing", "trade-goods"]) {
      const file = assetFor(placeholder, `building/${id}/icon`);
      expect(file, id).toBe(`buildings/${id}.webp`);
      expect(existsSync(join(dir, file!)), id).toBe(true);
    }
  });

  // docs/art/pictures-3d.md: what a panel shows is a picture of a 3D model.
  it("has a picture for every unit and spell of the content, and the portraits of strangers", () => {
    const content = join(dirname(fileURLToPath(import.meta.url)), "../../../data/core-content/content");
    const ids = (part: string): string[] => readdirSync(content).filter((f) => f.startsWith(part)).flatMap((f) => (JSON.parse(readFileSync(join(content, f), "utf8")) as { id: string }[]).map((r) => r.id)).filter((id) => /^core:(unit|spell)\//.test(id));
    const units = [...ids("units"), ...ids("heroes")];
    const spells = ids("spells-");
    expect(units.length).toBeGreaterThan(150);
    expect(spells.length).toBeGreaterThan(200);
    for (const id of units) expect(assetFor(placeholder, `${id.replace("core:", "")}/picture`), id).toMatch(/^units\/.*\.webp$/);
    for (const id of spells) expect(assetFor(placeholder, `${id.replace("core:", "")}/icon`), id).toMatch(/^spells\/.*\.webp$/);
    for (let n = 0; n < 14; n++) {
      expect(assetFor(placeholder, `wizard/stranger-${n}/portrait`)).toBe(`wizards/stranger-${n}.webp`);
      expect(assetFor(placeholder, `wizard/stranger-${n}/portrait-static`)).toBe(`wizards/stranger-${n}-static.webp`);
    }
  });

  // T-830: every manifest entry is a file on disk, a well-formed SVG with no embedded raster or a WebP picture.
  it("has a file on disk for every manifest entry", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const [key, file] of Object.entries(placeholder.entries)) {
      const path = join(dir, file);
      expect(existsSync(path), `${key} -> ${file}`).toBe(true);
      if (file.endsWith(".webp")) {
        expect(readFileSync(path).toString("latin1", 0, 12), file).toMatch(/^RIFF[^]{4}WEBP$/);
        continue;
      }
      const text = readFileSync(path, "utf8");
      expect(text.startsWith("<svg"), file).toBe(true);
      expect(text, file).not.toMatch(/<image|data:image/);
    }
  });
});
