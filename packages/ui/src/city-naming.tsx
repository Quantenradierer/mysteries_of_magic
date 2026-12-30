// The naming dialog (CTY-01, UI-05, T-844): after settlers found a city, the player may rename it.
// The default name is already the city's (the core named it); OK sends `CityRename`, Esc keeps the default.
import { useEffect, useState } from "react";
import type { Event, SessionReply } from "client-sdk";
import { english } from "i18n";
import { rememberCityName } from "./city-names";
import { SubDialog } from "./sub-dialog";
import keys from "./screen-hotkeys.json";

/** The longest city name the core accepts (mirrors `NAME_MAX_CHARS`); the field enforces it, the core decides. */
export const CITY_NAME_MAX = 12;
const NAMING_TOKENS = ["naming"] as const;

/** The founded city and its default name in a reply, when the core named it; otherwise undefined. */
export function foundedCity(reply: SessionReply): { city: number; name: string } | undefined {
  if (reply.t !== "Ok") return undefined;
  const events: Event[] = reply.events;
  const founded = events.find((e) => e.kind.t === "OutpostFounded");
  if (!founded || founded.kind.t !== "OutpostFounded") return undefined;
  const id = founded.kind.city;
  for (const e of events) {
    if (e.kind.t === "CityRenamed" && e.kind.city === id) {
      rememberCityName(id, e.kind.name);
      return { city: id, name: e.kind.name };
    }
  }
  return undefined;
}

export interface NamingDialogProps {
  /** The default name, filled in. */
  name: string;
  onOk(name: string): void;
  /** Esc: the default stays. */
  onCancel(): void;
}

/** The naming dialog as markup: a text field with the default, OK and (Esc) keep. */
export function NamingDialog({ name, onOk, onCancel }: NamingDialogProps) {
  const [text, setText] = useState(name);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== keys.esc) return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onCancel]);

  return (
    <SubDialog
      kind={NAMING_TOKENS[0]}
      title={english.t("ui/naming/title")}
      actions={
        <button type="button" className="primary" onClick={() => onOk(text)}>
          {english.t("ui/button/ok")}
        </button>
      }
      onClose={onCancel}
    >
      <label className="naming-field">
        {english.t("ui/naming/label")}{" "}
        <input
          type="text"
          autoFocus
          value={text}
          maxLength={CITY_NAME_MAX}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              onCancel();
            } else if (e.key === "Enter") {
              e.stopPropagation();
              onOk(text);
            }
          }}
        />
      </label>
    </SubDialog>
  );
}
