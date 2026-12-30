// The Settings screen's page wiring (T-490, SYS-02): the settings load at startup, and both OK and Esc write the record through the store.
import { defaultSettings, RECORD_KEY, settingsStore, type RecordBackend, type Settings } from "client-sdk";
import { detectLocale, setLocale } from "i18n";
import { mountSettings } from "ui";
import { applyDisplay } from "./display";

export interface SettingsPage {
  /** The settings the session runs with (stored, or the defaults until loaded). */
  current(): Settings;
  /** Stores the player's key bindings (the main screen's keys panel, UI-04) with the rest of the record. */
  setKeymap(keymap: Record<string, string>): Promise<void>;
  /** Stores pinned favourite spell IDs for the spellbook (T-886, LP-18). */
  setFavouriteSpells(favouriteSpells: string[]): Promise<void>;
  /** Stores the game rules a new game was started with (the rule toggles), so the session and the record agree (UX-22). */
  setToggles(toggles: Settings["toggles"]): Promise<void>;
  /** Shows the screen with the current settings. */
  open(): void;
  /** Calls `fn` with the settings now and on every change (apply, load); returns an unsubscribe. */
  subscribe(fn: (s: Settings) => void): () => void;
  /** Resolves once the stored settings are read. */
  ready: Promise<void>;
}

/** Mounts the screen in `host` (hidden until `open`); `onClose` runs when it is left, OK or Esc. */
export function mountSettingsPage(
  host: HTMLElement,
  backend: RecordBackend,
  onClose: () => void,
): SettingsPage {
  const store = settingsStore(backend);
  const applyLocale = (id: string): void => {
    try {
      setLocale(id);
    } catch {
      // A language the build does not ship is not selectable.
    }
  };
  const detected = detectLocale();
  let settings: Settings = { ...defaultSettings(), locale: detected };
  applyLocale(settings.locale);
  const listeners = new Set<(s: Settings) => void>();
  const emit = (): void => listeners.forEach((fn) => fn(settings));
  const screen = mountSettings(
    host,
    {
      apply: (next) => {
        settings = next;
        applyDisplay(document.documentElement, next.display);
        emit();
      },
      save: (next) => store.save(next),
      close: () => {
        host.hidden = true;
        onClose();
      },
      setLocale: applyLocale,
    },
  );
  const ready = Promise.all([backend.get(RECORD_KEY), store.load()]).then(([raw, loaded]) => {
    const hasExplicitLocale =
      typeof raw === "object" &&
      raw !== null &&
      typeof (raw as Record<string, unknown>).locale === "string" &&
      (raw as Record<string, unknown>).locale !== "";
    settings = hasExplicitLocale ? loaded : { ...loaded, locale: detectLocale() };
    applyLocale(settings.locale);
    applyDisplay(document.documentElement, settings.display);
    emit();
  });
  return {
    current: () => settings,
    subscribe: (fn) => {
      listeners.add(fn);
      fn(settings);
      return () => void listeners.delete(fn);
    },
    setKeymap: async (keymap) => {
      settings = { ...settings, keymap };
      await store.save(settings);
    },
    setFavouriteSpells: async (favouriteSpells) => {
      settings = { ...settings, favouriteSpells };
      emit();
      await store.save(settings);
    },
    setToggles: async (toggles) => {
      settings = { ...settings, toggles };
      emit();
      await store.save(settings);
    },
    open: () => {
      host.hidden = false;
      screen.open(settings);
    },
    ready,
  };
}
