// The editor's mod lifecycle (T-834b): a new mod from scratch, adding and deleting records and
// files, live schema validation on every change, and an export zip that re-imports cleanly.
import { describe, expect, it } from "vitest";
import { mountEditor, type EditorApi, type Files, type UnitPreview } from "../src/editor";

const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** A fake zip: the files map as JSON bytes (each file's bytes as a number array), so `exportZip` → `readZip` round-trips. */
const zipOf = (files: Files): Uint8Array =>
  new TextEncoder().encode(JSON.stringify([...files.entries()].map(([name, data]) => [name, [...data]])));
const unzip = (bytes: Uint8Array): Files => {
  const rows = JSON.parse(new TextDecoder().decode(bytes)) as [string, number[]][];
  return new Map(rows.map(([name, data]) => [name, Uint8Array.from(data)]));
};

describe("the editor's mod lifecycle (T-834b)", () => {
  it("creates a mod from scratch, adds and deletes records and files, validates, exports and re-imports", async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const host = byId<HTMLElement>("host");
    const validated: Files[] = [];
    const exported: Files[] = [];
    const api: EditorApi = {
      validate: async (sources) => {
        validated.push(sources[sources.length - 1]!.files);
        return { ok: true, problems: [] };
      },
      preview: async (_s, unit): Promise<UnitPreview> => ({ unit, combat: false, figures: 0, hits: 0, stats: [] }),
      exportZip: async (files) => {
        exported.push(files);
        return zipOf(files);
      },
    };
    const saved: string[] = [];
    const editor = mountEditor(host, {
      api,
      readZip: async (bytes) => unzip(bytes),
      base: async () => [],
      schema: async () => undefined, // the build ships no schemas: the form says so, validation still runs
      save: (name) => saved.push(name),
      onClose: () => undefined,
    });
    editor.open();

    // A new mod from scratch: a `mod.json` and nothing else.
    byId<HTMLInputElement>("editor-new-id").value = "m";
    byId<HTMLInputElement>("editor-new-version").value = "2.0.0";
    byId<HTMLButtonElement>("editor-new-mod").click();
    await tick();
    await tick();
    expect(validated.at(-1)).toEqual(new Map([["mod.json", expect.any(Uint8Array)]]));
    expect(JSON.parse(new TextDecoder().decode(validated.at(-1)!.get("mod.json")!))).toEqual({
      id: "m",
      version: "2.0.0",
      tier: "data",
      engine: "^1.0.0",
      schemaVersion: 1,
      content: ["content/*.json"],
    });
    expect(byId<HTMLButtonElement>("editor-export").disabled).toBe(false);

    // Add a record: the kind's content file is created and the change re-validates live.
    byId<HTMLInputElement>("editor-kind").value = "unit";
    byId<HTMLButtonElement>("editor-add-record").click();
    await tick();
    await tick();
    const afterAdd = validated.at(-1)!;
    expect(afterAdd.get("content/units.json")).toBeDefined();
    expect(JSON.parse(new TextDecoder().decode(afterAdd.get("content/units.json")!))).toEqual([{ kind: "unit", id: "m:unit/new" }]);
    expect(byId<HTMLSelectElement>("editor-records").options.length).toBe(1);

    // An unsupported kind is refused and changes nothing.
    byId<HTMLInputElement>("editor-kind").value = "creature";
    byId<HTMLButtonElement>("editor-add-record").click();
    await tick();
    expect(validated.at(-1)).toBe(afterAdd);

    // Export the zip; the export re-reads it, so the status says what the author will get.
    byId<HTMLButtonElement>("editor-export").click();
    await tick();
    await tick();
    expect(saved).toEqual(["m-2.0.0.zip"]);
    const roundTrip = exported.at(-1)!;
    expect([...roundTrip.keys()].sort()).toEqual(["content/units.json", "mod.json"]);
    expect(byId<HTMLElement>("editor-status").dataset.exported).toBe("true");

    // The exported zip re-imports cleanly: the same files, the same records.
    await editor.load(zipOf(roundTrip));
    await tick();
    await tick();
    const reimported = validated.at(-1)!;
    expect([...reimported.keys()].sort()).toEqual(["content/units.json", "mod.json"]);
    expect(JSON.parse(new TextDecoder().decode(reimported.get("content/units.json")!))).toEqual([{ kind: "unit", id: "m:unit/new" }]);
    expect(byId<HTMLSelectElement>("editor-records").options.length).toBe(1);

    // Add a second kind of record, then delete the first one shown.
    byId<HTMLInputElement>("editor-kind").value = "spell";
    byId<HTMLButtonElement>("editor-add-record").click();
    await tick();
    await tick();
    expect(validated.at(-1)!.get("content/spells.json")).toBeDefined();
    byId<HTMLButtonElement>("editor-delete-record").click();
    await tick();
    await tick();
    const afterDelete = validated.at(-1)!;
    expect(JSON.parse(new TextDecoder().decode(afterDelete.get("content/spells.json")!))).toEqual([]);
    expect(byId<HTMLSelectElement>("editor-records").options.length).toBe(1);

    // Add a file, then remove the file of the record now shown (the spells record, first in file order).
    byId<HTMLInputElement>("editor-file-name").value = "content/items.json";
    byId<HTMLButtonElement>("editor-add-file").click();
    await tick();
    await tick();
    expect(validated.at(-1)!.get("content/items.json")).toBeDefined();
    byId<HTMLButtonElement>("editor-remove-file").click();
    await tick();
    await tick();
    const afterRemove = validated.at(-1)!;
    expect(afterRemove.has("content/units.json")).toBe(false);
    expect([...afterRemove.keys()].sort()).toEqual(["content/items.json", "content/spells.json", "mod.json"]);

    // The final export carries exactly the files left.
    byId<HTMLButtonElement>("editor-export").click();
    await tick();
    await tick();
    expect([...exported.at(-1)!.keys()].sort()).toEqual(["content/items.json", "content/spells.json", "mod.json"]);
    expect(byId<HTMLElement>("editor-status").dataset.exported).toBe("true");
  });

  it("shows the validator's problems and keeps exporting when validation fails", async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const host = byId<HTMLElement>("host");
    const api: EditorApi = {
      validate: async () => ({ ok: false, problems: [{ mod: "m", file: "content/units.json", path: "[0].cost", message: "too high" }] }),
      preview: async (_s, unit): Promise<UnitPreview> => ({ unit, combat: false, figures: 0, hits: 0, stats: [] }),
      exportZip: async (files) => zipOf(files),
    };
    const editor = mountEditor(host, {
      api,
      readZip: async (bytes) => unzip(bytes),
      base: async () => [],
      schema: async () => undefined,
      save: () => undefined,
      onClose: () => undefined,
    });
    editor.open();
    byId<HTMLInputElement>("editor-new-id").value = "m";
    byId<HTMLButtonElement>("editor-new-mod").click();
    await tick();
    await tick();
    expect(byId<HTMLElement>("editor-status").dataset.ok).toBe("false");
    expect(byId<HTMLElement>("editor-problems").textContent).toContain("too high");
    // Live validation: the export stays live even while the mod is invalid.
    expect(byId<HTMLButtonElement>("editor-export").disabled).toBe(false);
  });
});

describe("the editor's start (UX-31)", () => {
  it("starts with two choices, New mod or Open mod, and shows the work area only once a mod is loaded", async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const api: EditorApi = {
      validate: async () => ({ ok: true, problems: [] }),
      preview: async (_s, unit): Promise<UnitPreview> => ({ unit, combat: false, figures: 0, hits: 0, stats: [] }),
      exportZip: async (files) => zipOf(files),
    };
    const editor = mountEditor(byId<HTMLElement>("host"), {
      api,
      readZip: async (bytes) => unzip(bytes),
      base: async () => [],
      schema: async () => undefined,
      save: () => undefined,
      onClose: () => undefined,
    });
    editor.open();
    const start = document.querySelector<HTMLElement>('[data-editor-section="start"]')!;
    expect(start.hidden).toBe(false);
    expect(start.querySelector("#editor-choose-new")).not.toBeNull();
    expect(start.querySelector("#editor-file")).not.toBeNull();
    expect(byId<HTMLButtonElement>("editor-export").closest("[hidden]")).not.toBeNull();
    expect(document.querySelector<HTMLElement>("[data-editor-new-form]")!.hidden).toBe(true);

    byId<HTMLButtonElement>("editor-choose-new").click();
    expect(document.querySelector<HTMLElement>("[data-editor-new-form]")!.hidden).toBe(false);
    byId<HTMLInputElement>("editor-new-id").value = "m";
    byId<HTMLButtonElement>("editor-new-mod").click();
    await tick();
    await tick();
    expect(start.hidden).toBe(true);
    expect(byId<HTMLButtonElement>("editor-export").closest("[hidden]")).toBeNull();

    byId<HTMLButtonElement>("editor-close-mod").click();
    expect(start.hidden).toBe(false);
  });
});
