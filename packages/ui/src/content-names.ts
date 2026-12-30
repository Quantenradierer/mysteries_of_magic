// The readable names of content records: the catalogue's text, else a title made of the ID's last part.
import { english, labelText } from "i18n";

/** Turns an uncatalogued record ID (`mod:kind/slug-name`) into a readable title (`Slug Name`). */
export function humanizeId(id: string): string {
  const tail = id.includes("/") ? id.slice(id.lastIndexOf("/") + 1) : id.includes(":") ? id.slice(id.lastIndexOf(":") + 1) : id;
  return tail
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** A record's catalogue name, or a humanized fallback when the catalogue has none. */
export function nameOf(id: string): string {
  const key = id.replace(/[:.]/g, "/");
  if (english.has(key)) return labelText(id);
  return id.includes(":") || id.includes("/") ? humanizeId(id) : id;
}
