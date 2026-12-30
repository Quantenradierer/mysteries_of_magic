// The `.myst` container as the browser reads it (architecture §12, mysteries-persist lib.rs): a u32
// little-endian header length, then the MessagePack `SaveHeader`. Reading the header never touches
// the body, so the index can be built from the file itself. Pure: no I/O, no clock.
import { decode } from "@msgpack/msgpack";

/** Slots 1–8 are manual saves; slot 9 is the Continue save (SYS-04, T-054). */
export const FIRST_SLOT = 1;
export const LAST_SLOT = 9;
export const CONTINUE_SLOT = 9;

/** The container magic `MYST`. */
const MAGIC = [0x4d, 0x59, 0x53, 0x54];

/** A wizard as the page knew it when it saved: name, face and race (B-20). The seat's own comes first. */
export interface SavedWizard {
  id: number;
  name: string;
  face?: string;
  race?: string;
}

/** One row of the save index: what the save list shows, read from the file's header. */
export interface SaveEntry {
  slot: number;
  title: string;
  turn: number;
  savedAt: string;
  /** Length of the `.myst` file in bytes. */
  size: number;
  /** The player's wizard, when the save names it. */
  wizard?: string;
}

/**
 * A save-store failure, named by its code (`kind`); the UI turns the code into text through the
 * catalogue. Codes are not prose, so the UI string lint does not read them.
 */
export class SaveError extends Error {
  readonly kind: string;
  readonly slot?: number;

  constructor(init: { kind: string; slot?: number }) {
    super(init.kind);
    this.kind = init.kind;
    this.slot = init.slot;
  }
}

export function checkSlot(slot: number): number {
  if (!Number.isInteger(slot) || slot < FIRST_SLOT || slot > LAST_SLOT) {
    throw new SaveError({ kind: "slot-range", slot });
  }
  return slot;
}

interface RawHeader {
  magic?: unknown;
  title?: unknown;
  turn?: unknown;
  saved_at?: unknown;
  wizards?: unknown;
}

const text = (v: unknown): v is string => typeof v === "string" && v !== "";

function savedWizards(raw: unknown): SavedWizard[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item: Record<string, unknown> | null) => {
    if (typeof item?.id !== "number" || !text(item.name)) return [];
    return [{ id: item.id, name: item.name, ...(text(item.face) ? { face: item.face } : {}), ...(text(item.race) ? { race: item.race } : {}) }];
  });
}

/** The wizards a save names, the player's own first; none for a save made before B-20. */
export const readSavedWizards = (bytes: Uint8Array): SavedWizard[] => savedWizards(readHeader(bytes).wizards);

/** Reads the title, turn, save time and wizard from a `.myst` file. Throws when the bytes are not a save. */
export function readSaveSummary(bytes: Uint8Array): Omit<SaveEntry, "slot" | "size"> {
  const header = readHeader(bytes);
  const wizard = savedWizards(header.wizards)[0]?.name;
  return { title: header.title, turn: header.turn, savedAt: header.saved_at, ...(wizard ? { wizard } : {}) };
}

function readHeader(bytes: Uint8Array): { title: string; turn: number; saved_at: string; wizards?: unknown } {
  if (bytes.length < 4) throw new SaveError({ kind: "too-short" });
  const headLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  if (4 + headLength > bytes.length) throw new SaveError({ kind: "header-past-end" });
  const header = decode(bytes.subarray(4, 4 + headLength)) as RawHeader | null;
  if (header === null || typeof header !== "object") throw new SaveError({ kind: "no-header" });
  const magic = header.magic instanceof Uint8Array ? Array.from(header.magic) : header.magic;
  if (!Array.isArray(magic) || magic.length !== MAGIC.length || magic.some((b, i) => b !== MAGIC[i])) {
    throw new SaveError({ kind: "wrong-magic" });
  }
  if (typeof header.title !== "string" || typeof header.saved_at !== "string" || typeof header.turn !== "number") {
    throw new SaveError({ kind: "fields-missing" });
  }
  return { title: header.title, turn: header.turn, saved_at: header.saved_at, wizards: header.wizards };
}

/** The file name of a slot in the saves folder. */
export function slotFileName(slot: number): string {
  return `save-${checkSlot(slot)}.myst`;
}

/** The name a download of a slot gets. */
export function exportFileName(slot: number): string {
  return `mysteries-save-${checkSlot(slot)}.myst`;
}
