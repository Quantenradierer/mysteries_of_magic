// Wizard display names (T-858, T-901): the core stores no wizard name (it would change the save format), so the
// client keeps a seat-local registry: the page remembers each wizard's name when it learns one (the new-game
// wizard screen, a diplomacy greeting) and every screen asks `wizardLabel` for the display form. A wizard
// nobody has named yet shows its id (`wizardLabel`), or `"Unknown wizard"` (`knownWizardLabel`) on advisor panels.
import type { SavedWizard } from "client-sdk";
import { english } from "i18n";

export interface WizardBannerInfo {
  index: number;
  colour: string;
}

const names = new Map<number, string>();
const races = new Map<number, string>();
const portraits = new Map<number, string>();
const banners = new Map<number, WizardBannerInfo>();
let fallbackCandidates: string[] = [];

/** Registers localized preset wizard names used as deterministic fallback labels for unnamed rivals. */
export function rememberWizardCandidates(candidates: readonly string[]): void {
  fallbackCandidates = candidates.map((c) => c.trim()).filter(Boolean);
}

/** Ensures wizard `id` has a human-readable registered name, using `fallback` or an unused preset candidate. */
export function ensureWizardName(id: number, fallback?: string): string {
  const existing = names.get(id);
  if (existing !== undefined) return existing;
  if (fallback !== undefined && fallback.trim() !== "") {
    names.set(id, fallback.trim());
    return fallback.trim();
  }
  if (fallbackCandidates.length > 0) {
    const used = new Set(names.values());
    const start = Math.abs(Math.trunc(id)) % fallbackCandidates.length;
    for (let offset = 0; offset < fallbackCandidates.length; offset++) {
      const pick = fallbackCandidates[(start + offset) % fallbackCandidates.length]!;
      if (!used.has(pick)) {
        names.set(id, pick);
        return pick;
      }
    }
    const pick = fallbackCandidates[start]!;
    names.set(id, pick);
    return pick;
  }
  return String(id);
}

export function rememberWizardName(id: number, name: string | undefined): void {
  if (name === undefined || name.trim() === "") return;
  names.set(id, name);
}

export function hasWizardName(id: number): boolean {
  return names.has(id);
}

export function wizardLabel(id: number): string {
  return names.get(id) ?? String(id);
}

export function knownWizardLabel(id: number): string {
  return names.get(id) ?? english.t("ui/wizard/unknown");
}

export function rememberWizardRace(id: number, race: string | undefined): void {
  if (race === undefined || race.trim() === "") return;
  races.set(id, race);
}

export function wizardRace(id: number): string | undefined {
  return races.get(id);
}

/** Remembers whose face wizard `id` has: a premade wizard's id, or `stranger-<n>` for a custom one. */
export function rememberWizardPortrait(id: number, face: string | undefined): void {
  if (face) portraits.set(id, face);
  else portraits.delete(id);
}

export function wizardPortrait(id: number): string | undefined {
  return portraits.get(id);
}

export function rememberWizardBanner(id: number, banner: WizardBannerInfo | undefined): void {
  if (banner === undefined || banner.index < 0 || banner.colour.trim() === "") return;
  banners.set(id, banner);
}

export function wizardBanner(id: number): WizardBannerInfo | undefined {
  return banners.get(id);
}

/** Every wizard with a name, `own` first: what a save keeps of them (B-20). */
export function namedWizards(own?: number): SavedWizard[] {
  return [...names]
    .sort(([a], [b]) => Number(b === own) - Number(a === own) || a - b)
    .map(([id, name]) => {
      const face = portraits.get(id);
      const race = races.get(id);
      return { id, name, ...(face ? { face } : {}), ...(race ? { race } : {}) };
    });
}

/** Forgets every remembered name, race, portrait and banner: a new game or a load starts the registry over. */
export function forgetWizardNames(): void {
  names.clear();
  races.clear();
  portraits.clear();
  banners.clear();
}
