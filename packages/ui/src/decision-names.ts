// The name of a decision kind for headings and report lines (T-111): the catalogue's, else the kind as the core wrote it.
import { english } from "i18n";
import data from "./decisions-data.json";

export function kindName(kind: string): string {
  const key = (data.kindKeys as Record<string, string>)[kind];
  return key ? english.t(key) : kind;
}
