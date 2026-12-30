// UI scale and text size (LP-08, T-115b): the settings become CSS variables on the root element.
// `ui.css` reads them: the scale zooms the page, the text size sets the root font size, which every
// size in the UI (rem) follows. The banner palette is read from the settings where banners are drawn.
import type { DisplaySettings } from "client-sdk";
import tokens from "./display-tokens.json";

/** The root element's custom property for the UI scale (a factor, 1 = normal). */
export const SCALE_VAR: string = tokens.scaleVar;
/** The root element's custom property for the text size (a percentage). */
export const TEXT_VAR: string = tokens.textVar;

/** Applies the display settings to `root` (the page's `documentElement`). */
export function applyDisplay(root: HTMLElement, display: DisplaySettings): void {
  root.style.setProperty(SCALE_VAR, String(display.scale / 100));
  root.style.setProperty(TEXT_VAR, `${display.text}%`);
  root.dataset.palette = display.palette;
}
