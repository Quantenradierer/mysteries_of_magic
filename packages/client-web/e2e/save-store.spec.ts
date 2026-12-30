import { test, expect } from "./fixtures";
import session from "../../../fixtures/save-replay.json" with { type: "json" };
import type { SaveStore } from "client-sdk";

// The browser save store (T-054a): a save written to slot 3 reads back byte-identical and is in
// the index; export then import gives the same bytes; bytes that are not a save are refused.
test("a save written to slot 3 reads back identical, is indexed, and survives export and import", async ({ page }) => {
  await page.goto("/?dev=replays");
  await page.waitForFunction(() => "mystStorage" in window);
  const hex = session.save_hex;
  const result = await page.evaluate(async (hex) => {
    const store = (window as unknown as { mystStorage: SaveStore }).mystStorage;
    const fromHex = (h: string) => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));
    const same = (a: Uint8Array | null, b: Uint8Array) =>
      a !== null && a.length === b.length && a.every((x, i) => x === b[i]);
    const original = fromHex(hex);

    // Firefox asks the user for persistence and never answers in automation: the request is not awaited.
    const persisted = store.persist().catch(() => false);
    const entry = await store.write(3, original);
    const back = await store.read(3);
    const indexed = (await store.list()).find((e) => e.slot === 3);

    const exported = await store.exportSave(3);
    const exportedBytes = new Uint8Array(await exported.arrayBuffer());
    await store.importSave(new Blob([exportedBytes]), 5);
    const imported = await store.read(5);

    let refused = false;
    try {
      await store.write(4, Uint8Array.from([1, 2, 3, 4, 5, 6]));
    } catch {
      refused = true;
    }
    return {
      entry,
      readBackSame: same(back, original),
      indexed,
      exportSame: same(exportedBytes, original),
      importSame: same(imported, original),
      refused,
      emptyAfterRefusal: (await store.read(4)) === null,
    };
  }, hex);

  expect(result.entry.slot).toBe(3);
  expect(result.readBackSame).toBe(true);
  expect(result.indexed).toMatchObject({ slot: 3, title: session.title, savedAt: session.saved_at });
  expect(result.exportSame).toBe(true);
  expect(result.importSame).toBe(true);
  expect(result.refused).toBe(true);
  expect(result.emptyAfterRefusal).toBe(true);
});
