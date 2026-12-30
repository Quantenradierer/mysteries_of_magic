// The Settings screen's language selector (T-834b): changing the language updates the UI live
// (the document's `dir` follows the locale) and persists through the `MAGIC.SET` record.
import { fireEvent, getByRole, waitFor } from "@testing-library/dom";
import { describe, expect, it } from "vitest";
import { defaultSettings, normalizeSettings, type RecordBackend } from "client-sdk";
import { english, registerLocale, setLocale } from "i18n";
import { mountSettingsPage } from "../src/settings-page";

describe("the Settings screen's language selector (T-834b)", () => {
  const map = new Map<string, unknown>();
  const backend: RecordBackend = { get: async (k) => map.get(k), put: async (k, v) => void map.set(k, v) };

  it("switches the language live and persists it across reloads", async () => {
    registerLocale({ id: "fr", dir: "rtl", catalog: {} });
    setLocale("en");
    document.body.innerHTML = `<div id="settings" hidden></div>`;
    const host = document.getElementById("settings")!;
    const page = mountSettingsPage(host, backend, () => undefined);
    await page.ready;
    page.open();
    await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    fireEvent.click(getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    const language = await waitFor(() => getByRole(host, "combobox", { name: /language/i }) as HTMLSelectElement);
    expect(language.value).toBe("en");

    // The switch is live: the document's direction follows the locale.
    fireEvent.change(language, { target: { value: "fr" } });
    await waitFor(() => expect(document.documentElement.getAttribute("dir")).toBe("rtl"));

    // OK writes the record with the chosen language; a reload starts on it.
    fireEvent.click(getByRole(host, "button", { name: /ok/i }));
    await waitFor(() => expect(host.hidden).toBe(true));
    const stored = normalizeSettings(map.get("MAGIC.SET"));
    expect(stored.locale).toBe("fr");
    setLocale(stored.locale); // what the page does at startup
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");
  });

  it("keeps the default language when none is stored", () => {
    expect(defaultSettings().locale).toBe("en");
    expect(normalizeSettings({}).locale).toBe("en");
    expect(normalizeSettings({ locale: "fr" }).locale).toBe("fr");
    expect(normalizeSettings({ locale: "" }).locale).toBe("en");
  });

  it("lists English, Deutsch, Sindarin, and tlhIngan Hol in Settings and switches between them", async () => {
    setLocale("en");
    document.body.innerHTML = `<div id="settings" hidden></div>`;
    const host = document.getElementById("settings")!;
    const page = mountSettingsPage(host, backend, () => undefined);
    await page.ready;
    page.open();
    await waitFor(() => getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    fireEvent.click(getByRole(host, "tab", { name: english.t("ui/settings/tab/accessibility") }));
    const language = await waitFor(() => getByRole(host, "combobox", { name: /language/i }) as HTMLSelectElement);
    const labels = Array.from(language.options).map((o) => o.textContent);
    expect(labels).toEqual(expect.arrayContaining(["English", "Deutsch", "Sindarin", "tlhIngan Hol"]));

    for (const id of ["de", "sjn", "tlh"]) {
      fireEvent.change(language, { target: { value: id } });
      await waitFor(() => expect(language.value).toBe(id));
    }
    setLocale("en");
  });

  it("auto-detects the browser locale when no language is stored, without overriding an explicit choice", async () => {
    const emptyMap = new Map<string, unknown>();
    const emptyBackend: RecordBackend = { get: async (k) => emptyMap.get(k), put: async (k, v) => void emptyMap.set(k, v) };
    const prevLanguages = navigator.languages;
    Object.defineProperty(navigator, "languages", { value: ["de-DE", "en-US"], configurable: true });
    try {
      document.body.innerHTML = `<div id="settings" hidden></div>`;
      const host = document.getElementById("settings")!;
      const page = mountSettingsPage(host, emptyBackend, () => undefined);
      await page.ready;
      expect(page.current().locale).toBe("de");

      // An explicit stored locale wins over navigator.languages.
      emptyMap.set("MAGIC.SET", { locale: "tlh" });
      const page2 = mountSettingsPage(host, emptyBackend, () => undefined);
      await page2.ready;
      expect(page2.current().locale).toBe("tlh");
    } finally {
      Object.defineProperty(navigator, "languages", { value: prevLanguages, configurable: true });
      setLocale("en");
    }
  });
});
