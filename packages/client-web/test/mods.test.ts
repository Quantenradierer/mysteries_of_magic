// T-122: server-provided mods: validate bundles, merge enabled mods, fetch missing bundles on join (LP-02).
// The loader is the Rust one (`wasm-mods`); the game is the shipped game module.
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { checkRequest, ModImportError, ModsController, type ModReport } from "../src/mods/mods";
import { ensureBundles } from "../src/mods/online";
import { ids, showMissingMods } from "../src/mods/missing-dialog";
import { contentRows } from "./content-rows";
import { newGameLists, startRequest, type SetupRow } from "../src/new-game-lists";
import { coreSource, memoryBackend, nodeChecker, sampleZip, zipOf } from "./mods-harness";
import { closeCores, nodeCore } from "./node-core";
import setupContent from "../../../data/core-content/content/setup.json";

afterAll(closeCores);

let controller: ModsController;
beforeEach(() => {
  document.body.innerHTML = "";
  controller = new ModsController(memoryBackend(), nodeChecker, coreSource);
});

describe("ModsController validation and conflicts", () => {
  it("validates core-content alone through wasm-mods, including needsCatchment buildings", async () => {
    const raw = await nodeChecker(checkRequest([await coreSource()]));
    const report = JSON.parse(raw) as ModReport;
    expect(report.error).toBeUndefined();
    expect(report.ok).toBe(true);
    const stables = report.rows.find((r) => r.id === "core:building/stables") as
      | (typeof report.rows[number] & { needsCatchment?: string[] })
      | undefined;
    expect(stables?.needsCatchment).toEqual(["core:terrain/grassland"]);
  });

  it("validates a sample data mod and detects conflicts between mods", async () => {
    const frost = await controller.import(sampleZip("frost-data"));
    expect(frost.id).toBe("frost-data");
    expect(frost.report.ok).toBe(true);
    await controller.import(sampleZip("gold-rush"));
    const conflicts = await controller.conflicts();
    expect(conflicts.error).toBeUndefined();
    expect(conflicts.conflicts).toEqual([
      {
        record: "core:difficulty/intro",
        path: "/startingGold",
        mods: ["frost-data", "gold-rush"],
        winner: "gold-rush",
      },
    ]);
  });

  it("reports the mod, file and JSON path of an invalid mod", async () => {
    const patch = '[{"target":"core:difficulty/missing","patch":[{"op":"replace","path":"/x","value":1}]}]';
    const entry = await controller.import(sampleZip("frost-data", { "patches/gold.json": patch }));
    expect(entry.report.ok).toBe(false);
    expect(entry.report.error).toMatchObject({ mod: "frost-data", file: "patches/gold.json", path: "[0]" });
  });

  it("reads deflated entries, as `mysteries-mod pack` writes them", async () => {
    const entry = await controller.import(sampleZip("frost-data", {}, true));
    expect(entry.report.ok).toBe(true);
    expect(entry.id).toBe("frost-data");
  });

  it("refuses a file that is not a mod zip and keeps what was imported", async () => {
    await expect(controller.import(new Uint8Array([1, 2, 3]))).rejects.toThrow(ModImportError);
    await expect(controller.import(zipOf({ "readme.txt": "no manifest" }))).rejects.toMatchObject({ key: "ui/mods/import-failed/no-manifest" });
    await expect(controller.import(zipOf({ "mod.json": "{}" }))).rejects.toMatchObject({ key: "ui/mods/import-failed/bad-manifest" });
    expect(await controller.list()).toEqual([]);
  });

  it("reads a mod zipped inside one top-level folder, and removes a mod", async () => {
    const inner = Object.fromEntries(Object.entries({ "mod.json": '{"id":"tiny","version":"1.0.0","tier":"data","engine":"^1.0.0","schemaVersion":1,"affectsSim":false,"content":[]}' }).map(([k, v]) => [`tiny/${k}`, v]));
    const entry = await controller.import(zipOf(inner));
    expect(entry.id).toBe("tiny");
    expect(entry.report.ok).toBe(true);
    await controller.remove("tiny");
    expect(await controller.list()).toEqual([]);
  });
});

describe("ModsController active merged content", () => {
  it("merges enabled mods and applies changed starting gold", async () => {
    await controller.import(sampleZip("frost-data"));
    const lists = newGameLists(setupContent as SetupRow[]);
    const options = { difficulty: lists.difficulties[0]!.id, wizards: 2, land: lists.lands[1]!.id, magic: lists.magics[1]!.id, width: 60, height: 40 };
    const plain = nodeCore();
    await plain.startGame(startRequest(options, "5", contentRows(), [], undefined, "", {}, 1));
    const before = (await plain.seatSummary(0)).gold;

    await controller.setEnabled("frost-data", true);
    const active = await controller.active();
    expect(active?.ok).toBe(true);
    const modded = nodeCore();
    await modded.startGame(startRequest(options, "5", active!.rows as never));
    const after = (await modded.seatSummary(0)).gold;
    expect(before).toBe(125);
    expect(after).toBe(321);
  });

  it("uses no merged rows when no mod is enabled", async () => {
    await controller.import(sampleZip("frost-data"));
    expect(await controller.active()).toBeNull();
    await controller.setEnabled("frost-data", true);
    expect((await controller.active())?.lock?.mods.map((m) => m.id)).toEqual(["core-content", "frost-data"]);
  });
});

describe("T-122: joining a game whose lock names mods", () => {
  async function server(zips: Record<string, Uint8Array>, lock: { id: string; hash: string }) {
    const requests: string[] = [];
    const fetcher = (async (input: string) => {
      const url = new URL(input);
      requests.push(url.pathname);
      if (url.pathname === "/games/9/lock") {
        return { ok: true, status: 200, json: async () => ({ engine: "1", mods: [{ id: lock.id, version: "1.0.0", content_hash: lock.hash }], hash: "4242" }) } as Response;
      }
      const zip = zips[url.pathname.replace("/bundles/", "")];
      return zip ? ({ ok: true, status: 200, arrayBuffer: async () => zip.buffer } as Response) : ({ ok: false, status: 404 } as Response);
    }) as typeof fetch;
    return { requests, fetcher };
  }

  async function hashOfSample(name: string): Promise<{ zip: Uint8Array; hash: string }> {
    const zip = sampleZip(name);
    const entry = await controller.import(zip);
    const hash = entry.report.mods.find((m) => m.id === entry.id)!.contentHash;
    await controller.remove(entry.id);
    return { zip, hash };
  }

  it("fetches the missing bundle, checks its hash and returns the lock hash", async () => {
    const { zip, hash } = await hashOfSample("frost-data");
    const { requests, fetcher } = await server({ [hash]: zip }, { id: "frost-data", hash });
    const lockHash = await ensureBundles(controller, "http://host:1", 9, fetcher);
    expect(lockHash).toBe("4242");
    expect(requests).toEqual(["/games/9/lock", `/bundles/${hash}`]);
    const entry = (await controller.list())[0]!;
    expect(entry.id).toBe("frost-data");
    expect(entry.enabled).toBe(false);
    // The second join finds it held and fetches nothing.
    const again = await server({}, { id: "frost-data", hash });
    await ensureBundles(controller, "http://host:1", 9, again.fetcher);
    expect(again.requests).toEqual(["/games/9/lock"]);
  });

  it("warns about a bundle whose hash is not the lock's, waits for Continue and joins without the lock", async () => {
    const { zip: other } = await hashOfSample("gold-rush");
    const { hash } = await hashOfSample("frost-data");
    const { fetcher } = await server({ [hash]: other }, { id: "frost-data", hash });
    const seen: string[] = [];
    const lockHash = await ensureBundles(controller, "http://host:1", 9, fetcher, async (missing) => {
      seen.push(...missing.map((m) => m.id));
    });
    expect(seen).toEqual(["frost-data"]);
    expect(lockHash).toBeUndefined();
    expect(await controller.list()).toEqual([]);
  });

  it("warns about a bundle the server no longer holds", async () => {
    const { hash } = await hashOfSample("frost-data");
    const { fetcher } = await server({}, { id: "frost-data", hash });
    let warned = 0;
    await ensureBundles(controller, "http://host:1", 9, fetcher, async () => {
      warned++;
    });
    expect(warned).toBe(1);
  });

  it("shows the warning dialog with a Continue action", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const done = showMissingMods(host, [{ id: "frost-data", version: "1.0.0" }]);
    expect(host.textContent).toContain("frost-data 1.0.0");
    let resolved = false;
    void done.then(() => (resolved = true));
    await Promise.resolve();
    expect(resolved).toBe(false);
    (host.querySelector("#" + ids.continue + "") as HTMLButtonElement).click();
    await done;
    expect(host.querySelector("#" + ids.box)).toBeNull();
  });
});
