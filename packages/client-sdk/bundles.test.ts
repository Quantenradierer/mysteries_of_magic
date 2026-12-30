// Vitest: the bundle HTTP client (T-122). A fake fetch answers the way `bundles.rs` does.
import { describe, expect, it } from "vitest";
import { BundleError, fetchBundle, fetchLock, uploadBundle } from "./bundles";

const lock = { engine: "0.0.1", mods: [{ id: "frost-data", version: "1.0.0", content_hash: "18446744073709551615" }], hash: "77" };

function fakeFetch(): { urls: string[]; fetcher: typeof fetch } {
  const urls: string[] = [];
  const fetcher = (async (input: string, init?: RequestInit) => {
    urls.push(`${init?.method ?? "GET"} ${input}`);
    const url = new URL(input);
    if (url.pathname === "/games/3/lock") return { ok: true, status: 200, json: async () => lock } as Response;
    if (url.pathname === "/bundles/18446744073709551615") return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer } as Response;
    if (url.pathname === "/bundles" && init?.method === "PUT") return { ok: true, status: 201, json: async () => lock.mods[0] } as Response;
    return { ok: false, status: 404 } as Response;
  }) as typeof fetch;
  return { urls, fetcher };
}

describe("bundles", () => {
  it("reads a game's lock and fetches a bundle by its content hash, a decimal string", async () => {
    const { urls, fetcher } = fakeFetch();
    const view = await fetchLock("http://host:1", 3, fetcher);
    expect(view.mods[0]!.content_hash).toBe("18446744073709551615");
    const zip = await fetchBundle("http://host:1", view.mods[0]!.content_hash, fetcher);
    expect([...zip]).toEqual([1, 2, 3]);
    expect(urls).toEqual(["GET http://host:1/games/3/lock", "GET http://host:1/bundles/18446744073709551615"]);
  });

  it("uploads a zip and refuses what the server refuses", async () => {
    const { fetcher } = fakeFetch();
    expect((await uploadBundle("http://host:1", new Uint8Array([9]), fetcher)).id).toBe("frost-data");
    await expect(fetchLock("http://host:1", 4, fetcher)).rejects.toBeInstanceOf(BundleError);
  });
});
