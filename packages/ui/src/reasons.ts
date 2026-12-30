// The core's reason for a refused command, as text (T-108): a refusal names a variant of `Reject`
// and its payload, and the screens show the catalogue's sentence for it. A reason the catalogue
// does not know is shown as the core gave it. Nothing here decides; the core already refused.
import type { SessionReply } from "client-sdk";
import { english } from "i18n";
import { nameOf } from "./content-names";
import reasons from "./reasons.json";

const RECORD_ID_RE = /^[a-z][\w-]*:[\w./-]+$/i;
/** A payload value as the player reads it: a content record by its name (B-21), a number as it is. */
const shown = (value: unknown): string => (typeof value === "string" && RECORD_ID_RE.test(value) ? nameOf(value) : String(value));

const KEYS: Record<string, string> = reasons.keys;
const SESSION_KEYS: Record<string, string> = reasons.session;

function lookupReason(key: string | undefined, payload: unknown, args: Record<string, string | number>): string | undefined {
  if (key === undefined) return undefined;
  const fill: Record<string, string | number> = { ...args };
  if (payload !== null && typeof payload === "object") {
    for (const [field, value] of Object.entries(payload)) fill[field] = shown(value);
  } else if (payload !== undefined) {
    fill.value = shown(payload);
  }
  return english.t(key, fill);
}

function fallbackReason(error: unknown): string | undefined {
  if (typeof error === "string") return error;
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  if (reasons.tag in record) {
    const core = record[reasons.tag];
    if (typeof core === "string") return core;
    if (typeof core === "object" && core !== null) return Object.keys(core)[0];
    return undefined;
  }
  return Object.keys(record)[0];
}

/** The sentence for a refusal's reason (a `SessionError` or its `core` `Reject`), or undefined when the catalogue has none. */
export function reasonText(error: unknown, args: Record<string, string | number> = {}): string | undefined {
  if (typeof error === "string") return lookupReason(SESSION_KEYS[error], undefined, args);
  if (typeof error !== "object" || error === null) return undefined;
  const record = error as Record<string, unknown>;
  if (reasons.tag in record) {
    const core = record[reasons.tag];
    const [name, payload] = typeof core === "string" ? [core, undefined] : core && typeof core === "object" ? (Object.entries(core)[0] ?? []) : [];
    return lookupReason(name === undefined ? undefined : KEYS[name], payload, args);
  }
  const [name, payload] = Object.entries(record)[0] ?? [];
  return lookupReason(name === undefined ? undefined : SESSION_KEYS[name], payload, args);
}

/** The text of a reply: "Order accepted." or the reason, with `args` (a city's farmers minimum) for the sentence. */
export function replyText(reply: SessionReply, args: Record<string, string | number> = {}): string {
  if (reply.t === "Ok") return english.t("ui/status/ok");
  if (reply.t === "BadInput") return english.t("ui/status/refused", { reason: reply.message });
  const reason = reasonText(reply.error as unknown, args);
  return english.t("ui/status/refused", { reason: reason ?? fallbackReason(reply.error as unknown) ?? english.t("ui/reject/unknown") });
}
