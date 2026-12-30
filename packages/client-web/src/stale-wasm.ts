// T-846: dev-only warning when the WASM packages are older than the Rust or content sources.
// T-893: the banner sits at the top of the page in normal flow, so it never covers a control;
// its close button dismisses it for the session (it is not re-shown until the next reload).
import { english } from "i18n";

export const STALE_BANNER_ID = "wasm-stale-banner";
const DISMISS_KEY = "mysteries-wasm-stale-dismissed";

export async function warnIfWasmStale(doc: Document = document): Promise<void> {
  // The `/__wasm-stale` endpoint is dev-only (vite `apply: "serve"`), so a production build's
  // fetch 404s and no banner ever shows. No `import.meta.env.DEV` guard: the e2e preview build
  // stubs the fetch to exercise the banner (T-893).
  try {
    const res = await fetch("/__wasm-stale");
    if (!res.ok) return;
    const stale = (await res.json()) as string[];
    if (stale.length === 0) return;
    // The dismissal is remembered for the session only: a reload re-checks and re-warns.
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // Storage unavailable (private mode): warn every load.
    }
    const bar = doc.createElement("div");
    bar.id = STALE_BANNER_ID;
    bar.setAttribute("role", "alert");
    bar.className = "wasm-stale-banner";
    const message = doc.createElement("span");
    message.textContent = english.t("ui/stale-wasm/banner", { packages: stale.join(", ") });
    const close = doc.createElement("button");
    close.type = "button";
    close.setAttribute("aria-label", english.t("ui/stale-wasm/close"));
    close.textContent = "\u2715";
    close.addEventListener("click", () => {
      try {
        sessionStorage.setItem(DISMISS_KEY, "1");
      } catch {
        // Storage unavailable: the banner still goes away for this page.
      }
      bar.remove();
    });
    bar.append(message, close);
    doc.body.prepend(bar);
  } catch {
    // No dev endpoint (preview or production build): nothing to warn about.
  }
}
