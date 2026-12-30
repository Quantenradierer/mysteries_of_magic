// The server's mod bundles (T-122, LP-02): the lock a game runs under, and the bundle zips by
// content hash. HTTP only, no rule logic. Hashes are decimal strings, as the server
// sends them (`mysteries-server`'s `bundles.rs`).

/** A mod as a game's lock names it. */
export interface ModRef {
  id: string;
  version: string;
  content_hash: string;
}

/** `GET /games/{id}/lock`: what a client must hold before it joins, and the hash to join with. */
export interface LockView {
  engine: string;
  mods: ModRef[];
  hash: string;
}

/** A bundle request the server refused or could not answer. */
export class BundleError extends Error {
  constructor(readonly status: number) {
    super(`bundle request failed (${status})`);
  }
}

/** The lock of a game. */
export async function fetchLock(serverUrl: string, game: number, fetcher: typeof fetch = fetch): Promise<LockView> {
  const res = await fetcher(new URL(`/games/${game}/lock`, serverUrl).toString());
  if (!res.ok) throw new BundleError(res.status);
  return (await res.json()) as LockView;
}

/** The zip stored under a content hash. */
export async function fetchBundle(serverUrl: string, contentHash: string, fetcher: typeof fetch = fetch): Promise<Uint8Array> {
  const res = await fetcher(new URL(`/bundles/${contentHash}`, serverUrl).toString());
  if (!res.ok) throw new BundleError(res.status);
  return new Uint8Array(await res.arrayBuffer());
}

/** Stores a mod's zip on the server; the reply is the mod it holds, with its content hash. */
export async function uploadBundle(serverUrl: string, zip: Uint8Array, fetcher: typeof fetch = fetch): Promise<ModRef> {
  const res = await fetcher(new URL("/bundles", serverUrl).toString(), { method: "PUT", body: zip as Uint8Array<ArrayBuffer> });
  if (!res.ok) throw new BundleError(res.status);
  return (await res.json()) as ModRef;
}
