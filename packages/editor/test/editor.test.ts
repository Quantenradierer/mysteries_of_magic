import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mountEditor, type EditorApi, type Files, type Source, type UnitPreview } from "../src/editor";
import type { Schema } from "../src/form";

const schema = JSON.parse(readFileSync(join(import.meta.dirname, "../../../data/schemas/1/unit.json"), "utf8")) as Schema;
const encode = (v: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(v));
const mod: Files = new Map([
  ["mod.json", encode({ id: "m", version: "1.0.0", schemaVersion: 1 })],
  ["content/units.json", encode([{ kind: "unit", id: "m:unit/a", cost: 1, combat: { melee: 1 } }])],
]);

/** A stand-in for `mysteries-editor`: melee 9 or more is an error; the preview echoes the record. */
function fakeApi(): EditorApi & { exports: Files[] } {
  const exports: Files[] = [];
  const melee = (s: Source[]): number => (JSON.parse(new TextDecoder().decode(s[s.length - 1]!.files.get("content/units.json")!)) as { combat: { melee: number } }[])[0]!.combat.melee;
  return {
    exports,
    validate: async (s) => (melee(s) >= 9 ? { ok: false, problems: [{ mod: "m", file: "content/units.json", path: "[0].combat.melee", message: "too high" }] } : { ok: true, problems: [] }),
    preview: async (s, unit): Promise<UnitPreview> => ({ unit, combat: true, figures: 1, hits: 1, stats: [{ stat: "melee", points: melee(s), explanation: { value: melee(s) * 1000, scale: 1000, steps: [{ label: "explain.base", op: "set", operand: melee(s) * 1000, result: melee(s) * 1000 }] } }] }),
    exportZip: async (f) => {
      exports.push(f);
      return new Uint8Array([1]);
    },
  };
}

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe("the editor page (T-123a)", () => {
  it("edits a unit, shows the preview and the inline error, and exports", async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const api = fakeApi();
    const saved: string[] = [];
    const host = document.getElementById("host")!;
    const editor = mountEditor(host, {
      api,
      readZip: async () => mod,
      base: async () => [],
      schema: async () => schema,
      save: (name) => saved.push(name),
      onClose: () => undefined,
    });
    editor.open();
    await editor.load(new Uint8Array([0]));
    await tick();
    await tick();
    expect(host.querySelector('[data-stat="melee"] .points')?.textContent).toBe("1");

    const melee = host.querySelector<HTMLInputElement>('[data-path="/combat/melee"]')!;
    melee.value = "3";
    melee.dispatchEvent(new Event("input"));
    await tick();
    await tick();
    expect(host.querySelector('[data-stat="melee"] .points')?.textContent).toBe("3");

    melee.value = "9";
    melee.dispatchEvent(new Event("input"));
    await tick();
    await tick();
    expect(host.querySelector('[data-field="/combat/melee"] .field-error')?.textContent).toBe("too high");
    expect(host.querySelector("#editor-problems li")?.textContent).toContain("too high");
    expect(host.querySelector('[data-stat="melee"]')).toBeNull();

    melee.value = "4";
    melee.dispatchEvent(new Event("input"));
    await tick();
    await tick();
    host.querySelector<HTMLButtonElement>("#editor-export")!.click();
    await tick();
    await tick();
    expect(saved).toEqual(["m-1.0.0.zip"]);
    expect(new TextDecoder().decode(api.exports[0]!.get("content/units.json")!)).toContain('"melee": 4');
    expect(host.querySelector("#editor-status")?.getAttribute("data-exported")).toBe("true");
  });
});
