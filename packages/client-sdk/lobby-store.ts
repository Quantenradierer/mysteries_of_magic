// The lobby's browser storage (T-053a): the display name with its account token, and the seat token
// the page holds for a game it waits for or plays. IndexedDB keeps both across visits; the tokens
// are the only credentials there are (no passwords in v1).

export interface StoredAccount {
  name: string;
  token: string;
}

/** A seat this browser holds: the game, the seat and the token the seat is joined with. */
export interface StoredSeat {
  game: number;
  seat: number;
  token: string;
}

export interface LobbyStore {
  account(): Promise<StoredAccount | null>;
  saveAccount(account: StoredAccount): Promise<void>;
  seat(): Promise<StoredSeat | null>;
  saveSeat(seat: StoredSeat): Promise<void>;
  dropSeat(): Promise<void>;
  /** The lobby server's address the page last used (T-892); null when nothing is stored yet. */
  serverUrl(): Promise<string | null>;
  saveServerUrl(url: string): Promise<void>;
}

const DB_NAME = "mysteries-lobby";
const STORE = "kv";
const ACCOUNT = "account";
const SEAT = "seat";
const SERVER = "server";

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Opens the store. `factory` is `indexedDB` in the page and a fake in tests. */
export async function openLobbyStore(factory: IDBFactory = indexedDB): Promise<LobbyStore> {
  const open = factory.open(DB_NAME, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const db = await request(open);

  const run = <T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> =>
    request(op(db.transaction(STORE, mode).objectStore(STORE)));

  return {
    account: async () => ((await run("readonly", (s) => s.get(ACCOUNT))) as StoredAccount | undefined) ?? null,
    saveAccount: async (account) => void (await run("readwrite", (s) => s.put(account, ACCOUNT))),
    seat: async () => ((await run("readonly", (s) => s.get(SEAT))) as StoredSeat | undefined) ?? null,
    saveSeat: async (seat) => void (await run("readwrite", (s) => s.put(seat, SEAT))),
    dropSeat: async () => void (await run("readwrite", (s) => s.delete(SEAT))),
    serverUrl: async () => ((await run("readonly", (s) => s.get(SERVER))) as string | undefined) ?? null,
    saveServerUrl: async (url) => void (await run("readwrite", (s) => s.put(url, SERVER))),
  };
}
