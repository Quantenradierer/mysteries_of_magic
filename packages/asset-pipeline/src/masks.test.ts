import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

describe("coast mask variants", () => {
  const dir = join(import.meta.dirname, "../../skins/placeholder/src/masks");
  it("has at least 3 distinct shapes per straight-edge mask", () => {
    const files = readdirSync(dir);
    for (const m of ["03", "06", "09", "12"]) {
      const set = new Set(files.filter((f) => f.startsWith(`mask-${m}`)).map((f) => readFileSync(join(dir, f), "utf8")));
      expect(set.size).toBeGreaterThanOrEqual(3);
    }
  });
});
