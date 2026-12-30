// T-893: the dev stale-WASM banner (T-846) is a warning, not an obstacle. It has a close button
// that dismisses it for the session, and it sits in normal flow at the top of the page, so it
// reserves its own height and covers no control.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { english } from "i18n";
import { STALE_BANNER_ID, warnIfWasmStale } from "../src/stale-wasm";

function mockStale(stale: string[]): void {
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => stale })));
}

// happy-dom keeps one document across tests; drop any banner a previous test left behind.
function clearBanner(): void {
  document.getElementById(STALE_BANNER_ID)?.remove();
}

beforeEach(() => {
  clearBanner();
});

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  clearBanner();
});

describe("the dev stale-WASM banner (T-893)", () => {
  it("shows a dismissible warning in normal flow when the build is stale", async () => {
    mockStale(["core"]);
    await warnIfWasmStale(document);
    const bar = document.getElementById(STALE_BANNER_ID);
    expect(bar).not.toBeNull();
    // A warning, not an overlay: a normal-flow block at the top of <body>, so it reserves its own
    // height and covers no control (the real-browser proof is e2e/stale-banner.spec.ts).
    expect(bar!.classList.contains("wasm-stale-banner")).toBe(true);
    expect(document.body.firstElementChild).toBe(bar);
    expect(bar!.textContent).toContain(english.t("ui/stale-wasm/banner", { packages: "core" }));
    const close = bar!.querySelector<HTMLButtonElement>("button");
    expect(close).not.toBeNull();
    expect(close!.getAttribute("aria-label")).toBe(english.t("ui/stale-wasm/close"));
  });

  it("dismisses for the session and stays away on a re-check", async () => {
    mockStale(["core"]);
    await warnIfWasmStale(document);
    document.getElementById(STALE_BANNER_ID)!.querySelector<HTMLButtonElement>("button")!.click();
    expect(document.getElementById(STALE_BANNER_ID)).toBeNull();
    // The dismissal is remembered for the session: a re-check does not bring the banner back.
    await warnIfWasmStale(document);
    expect(document.getElementById(STALE_BANNER_ID)).toBeNull();
  });

  it("warns again in a new session", async () => {
    mockStale(["core"]);
    await warnIfWasmStale(document);
    document.getElementById(STALE_BANNER_ID)!.querySelector<HTMLButtonElement>("button")!.click();
    sessionStorage.clear();
    await warnIfWasmStale(document);
    expect(document.getElementById(STALE_BANNER_ID)).not.toBeNull();
  });

  it("stays away when the build is fresh or the endpoint is missing", async () => {
    mockStale([]);
    await warnIfWasmStale(document);
    expect(document.getElementById(STALE_BANNER_ID)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("no endpoint"); }));
    await warnIfWasmStale(document);
    expect(document.getElementById(STALE_BANNER_ID)).toBeNull();
  });
});
