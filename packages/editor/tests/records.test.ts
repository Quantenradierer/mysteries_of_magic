import { describe, expect, it, beforeEach } from "vitest";
import { addRecord, deleteRecord, recordAt, recordsOf, removeFile, replaceRecord, splitPath, type RecordRef } from "./records";

describe("Records", () => {
  let files: Map<string, Uint8Array>;

  beforeEach(() => {
    files = new Map();
  });

  it("recordsOf returns empty for empty files", () => {
    expect(recordsOf(files)).toEqual([]);
  });

  it("addRecord adds a record to a file", () => {
    const file = "content/test.json";
    const record = { id: "1", kind: "test" };
    files = addRecord(files, file, record);
    
    const refs = recordsOf(files);
    expect(refs).toHaveLength(1);
    expect(refs[0].id).toBe("1");
  });

  it("deleteRecord removes a record", () => {
    const file = "content/test.json";
    files = addRecord(files, file, { id: "1", kind: "test" });
    const ref = recordsOf(files)[0];
    
    files = deleteRecord(files, ref);
    expect(recordsOf(files)).toHaveLength(0);
  });

  it("removeFile removes a file", () => {
    const file = "content/test.json";
    files = addRecord(files, file, { id: "1", kind: "test" });
    files = removeFile(files, file);
    expect(files.has(file)).toBe(false);
  });

  it("splitPath parses paths correctly", () => {
    expect(splitPath("[0].combat.melee")).toEqual({ index: 0, field: "/combat/melee" });
    expect(splitPath("combat.melee")).toEqual({ index: undefined, field: "/combat/melee" });
  });
});

describe("Editor Integration", () => {
  it("creates a new mod and can add records", () => {
    let files = new Map();
    const id = "test-mod";
    const version = "1.0.0";
    
    // Simulate newMod logic
    files = new Map([["mod.json", new TextEncoder().encode(JSON.stringify({ id, version, schemaVersion: 1 }, null, 2) + "\n")]]);
    
    const kind = "spell";
    files = addRecord(files, `content/${kind}s.json`, { kind, id: `${id}:${kind}/new` });
    
    expect(files.has(`content/${kind}s.json`)).toBe(true);
    const refs = recordsOf(files);
    expect(refs).toHaveLength(1);
    expect(refs[0].id).toBe(`${id}:${kind}/new`);
  });
});
