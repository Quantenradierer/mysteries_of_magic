// @vitest-environment node
// B-24: the Credits link opens a real page that lists the licence of every shipped npm package.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import data from "../../ui/src/main-menu-data.json";
// @ts-expect-error plain ESM script without types
import { creditsPath, npmRuntimePackages } from "../scripts/credits.mjs";

describe("credits page (B-24)", () => {
  const html = readFileSync(creditsPath as string, "utf8");
  it("is a page of its own at /credits.html (the owner took the menu link away in ddc314f4)", () => {
    expect(data).not.toHaveProperty("creditsUrl");
    expect(String(creditsPath)).toContain("credits.html");
  });
  it("names the game's licence and its source", () => {
    expect(html).toContain("AGPL-3.0-or-later");
    expect(html).toContain("github.com/Quantenradierer/mysteries_of_magic");
  });
  it("lists every bundled npm package with its installed version and licence", () => {
    const pkgs = npmRuntimePackages() as { name: string; version: string; license: string }[];
    expect(pkgs.length).toBeGreaterThan(4);
    for (const p of pkgs) {
      expect(p.license).not.toBe("UNKNOWN");
      expect(html).toContain(`<td>${p.name}</td><td>${p.version}</td><td>${p.license}</td>`);
    }
  });
  it("lists the Rust crates of the game core", () => {
    expect(html).toContain("<td>serde</td>");
  });
});
