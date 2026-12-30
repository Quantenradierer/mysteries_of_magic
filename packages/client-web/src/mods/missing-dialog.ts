// The warning for mods a game names that are not installed (design, owner decision 2026-12-06):
// a save or an online game decides which mods to load, and a missing one is a warning the player
// continues past, never a refusal. The dialog has one action, Continue.
import { english } from "i18n";
import tokens from "./tokens.json";
import type { MissingLockedMod } from "./online";

/** DOM IDs the tests and CSS use. */
export const ids = { box: tokens.ids.missing, continue: tokens.ids.missingContinue } as const;

function createElement<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  id?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (id !== undefined) node.id = id;
  return node;
}

/** Shows the dialog in `host` and resolves when the player presses Continue (the dialog is removed). */
export function showMissingMods(
  host: HTMLElement,
  missing: MissingLockedMod[],
): Promise<void> {
  return new Promise((resolve) => {
    const box = createElement("div", undefined, ids.box);
    const title = createElement("h2", english.t("ui/mods/missing/title"));
    const text = createElement("p", english.t("ui/mods/missing/text"));
    const list = createElement("ul");
    for (const mod of missing)
      list.append(
        createElement(
          "li",
          english.t("ui/mods/missing/line", {
            id: mod.id,
            version: mod.version,
          }),
        ),
      );
    const go = createElement(
      "button",
      english.t("ui/mods/missing/continue"),
      ids.continue,
    );
    go.addEventListener("click", () => {
      box.remove();
      resolve();
    });
    box.append(title, text, list, go);
    host.append(box);
    go.focus();
  });
}
