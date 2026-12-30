// T-123 (WASM half): the editor module `wasm-editor` validates a mod, previews a unit's final melee
// with its explain trace and exports a zip that validates again. The native half is
// `crates/mysteries-editor/tests/editor.rs`; both run the same Rust functions.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { encode } from "@msgpack/msgpack";
import { beforeAll, describe, expect, it } from "vitest";
import init, { editorExportZip, editorPreviewUnit, editorValidate } from "../src/wasm-editor/mysteries_wasm.js";

const root = join(import.meta.dirname, "../../../data/test-content");
const SPEARMAN = "test:unit/spearman";

function readFolder(dir: string, prefix = ""): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {};
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) Object.assign(out, readFolder(path, `${prefix}${name}/`));
    else out[`${prefix}${name}`] = readFileSync(path);
  }
  return out;
}

/** The test content mod with the spearman's melee changed. */
function withMelee(melee: number): Record<string, Uint8Array> {
  const files = readFolder(root);
  const text = new TextDecoder().decode(files["content/units.json"]);
  expect(text).toContain('"melee":1');
  files["content/units.json"] = new TextEncoder().encode(text.replace('"melee":1', `"melee":${melee}`));
  return files;
}

/** Unpacks a stored zip (the editor writes stored entries) into its files. */
function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out: Record<string, Uint8Array> = {};
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const size = view.getUint32(at + 20, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    out[name] = bytes.slice(dataAt, dataAt + size);
    at += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const project = (files: Record<string, Uint8Array>) => encode({ sources: [{ label: "test-content", files }] });

beforeAll(async () => {
  await init({ module_or_path: readFileSync(join(import.meta.dirname, "../src/wasm-editor/mysteries_wasm_bg.wasm")) });
});

describe("the data editor module (T-123)", () => {
  it("previews a changed melee with its explain trace, and the exported zip validates", () => {
    const changed = withMelee(3);
    expect(JSON.parse(editorValidate(project(changed))).ok).toBe(true);

    const preview = JSON.parse(editorPreviewUnit(encode({ sources: [{ label: "test-content", files: changed }], unit: SPEARMAN })));
    const melee = preview.stats.find((s: { stat: string }) => s.stat === "melee");
    expect(melee.points).toBe(3);
    expect(melee.explanation.value).toBe(3000);
    expect(melee.explanation.steps.length).toBeGreaterThan(0);
    expect(melee.explanation.steps.map((s: { label: string }) => s.label)).toContain("core:combat.unit-base");

    const zip = editorExportZip(encode({ files: changed }));
    const read = unzip(zip);
    expect(Object.keys(read).sort()).toEqual(Object.keys(changed).sort());
    expect(JSON.parse(editorValidate(project(read))).ok).toBe(true);
    const again = JSON.parse(editorPreviewUnit(encode({ sources: [{ label: "test-content", files: read }], unit: SPEARMAN })));
    expect(again.stats[0].points).toBe(3);
  });

  it("names the file and path of an invalid edit", () => {
    const files = readFolder(root);
    const text = new TextDecoder().decode(files["content/units.json"]).replace('"melee":1', '"melee":"many"');
    files["content/units.json"] = new TextEncoder().encode(text);
    const report = JSON.parse(editorValidate(project(files)));
    expect(report.ok).toBe(false);
    expect(report.problems[0].file).toBe("content/units.json");
    expect(report.problems[0].path).toContain("melee");
    expect(() => editorPreviewUnit(encode({ sources: [{ label: "test-content", files }], unit: SPEARMAN }))).toThrow();
  });
});
