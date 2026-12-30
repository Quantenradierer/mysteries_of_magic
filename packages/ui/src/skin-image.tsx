// Skin images for the React UI. The host (client-web) installs a resolver that maps a skin key
// (`spell/magic-missile/icon`) to a served URL; until then, and for keys with no art, the
// first key that resolves wins, else nothing is drawn and the caller's fallback shows.
import type { ReactNode } from "react";
import { wizardPortrait } from "./wizard-names";

type Resolver = (key: string) => string | undefined;
let resolver: Resolver = () => undefined;

/** Installs the lookup from skin key to URL (called once at start-up by the host). */
export function setSkinResolver(r: Resolver): void {
  resolver = r;
}

/** The URL of the first key that has art, or undefined. */
export function skinUrl(...keys: string[]): string | undefined {
  for (const k of keys) {
    const u = resolver(k);
    if (u !== undefined) return u;
  }
  return undefined;
}

const SKIN_IMAGE_TOKENS = ["skin-image"] as const;
const SKIN_PREFIX_TOKENS = ["spell/", "wizard/", "unit/", "building/", "race/", "wizard-trait/"] as const;
const SKIN_ART_PREFIX_TOKENS = ["building/", "event/", "item/", "scene/"] as const;
const SKIN_ART_SUFFIX_TOKENS = ["/sprite", "/picture", "/icon", "/art"] as const;
const SKIN_UI_PATH_TOKENS = ["ui", "resource", "badge", "level-"] as const;
const SKIN_PATH_SEP = "/";
const SKIN_SUFFIX_TOKENS = ["/icon", "/portrait", "/figure", "/emblem", "/portrait-static"] as const;
const SKIN_UNIT_FALLBACK_TOKENS = ["infantry"] as const;
const SKIN_STRANGER_TOKENS = ["stranger-"] as const;
const STRANGERS = 14;
const MAX_LEVEL_BADGE = 9;
const WIZARD_STRIP_RE = /['’.,!?]/g;
const WIZARD_DASH_RE = /[^a-z0-9]+/g;
const WIZARD_TRIM_RE = /^-+|-+$/g;

const bareId = (id: string): string => id.replace(/^.*[:/]/, "");

/** Normalizes a wizard record ID or display name into its skin slug (`"Xaliss"` -> `"xaliss"`, `"Shen Wei"` -> `"shen-wei"`, `T-941`). */
export function normalizeWizardSlug(idOrName: string): string {
  return bareId(idOrName)
    .toLowerCase()
    .replace(WIZARD_STRIP_RE, "")
    .replace(WIZARD_DASH_RE, "-")
    .replace(WIZARD_TRIM_RE, "");
}

/** Skin keys for a spell icon: the spell's own icon, else its realm's. */
export function spellIconKeys(id: string, realm: string): string[] {
  return [
    `${SKIN_PREFIX_TOKENS[0]}${bareId(id)}${SKIN_SUFFIX_TOKENS[0]}`,
    `${SKIN_PREFIX_TOKENS[0]}${bareId(realm)}${SKIN_SUFFIX_TOKENS[0]}`,
  ];
}

/** Skin key for a premade wizard's portrait (`wizard/lumina/portrait`, `T-941`). */
export function wizardPortraitKey(idOrName: string): string {
  return `${SKIN_PREFIX_TOKENS[1]}${normalizeWizardSlug(idOrName)}${SKIN_SUFFIX_TOKENS[1]}`;
}

/** Skin key for a premade wizard's static grid thumbnail (`wizard/lumina/portrait-static`). */
export function wizardStaticPortraitKey(idOrName: string): string {
  return `${SKIN_PREFIX_TOKENS[1]}${normalizeWizardSlug(idOrName)}${SKIN_SUFFIX_TOKENS[4]}`;
}

/** Skin keys for the portrait of a wizard in play: the remembered face, else the premade wizard of that name. */
export function wizardFaceKeys(id: number, name: string): string[] {
  const face = wizardPortrait(id);
  return [...(face ? [wizardPortraitKey(face)] : []), wizardPortraitKey(name)];
}

/** Skin key of the portrait of a wizard without one of their own: one of fourteen strangers, by any whole number. */
export function strangerPortraitKey(index: number): string {
  return `${SKIN_PREFIX_TOKENS[1]}${SKIN_STRANGER_TOKENS[0]}${Math.max(0, Math.floor(index)) % STRANGERS}${SKIN_SUFFIX_TOKENS[1]}`;
}

/** Skin key of the static grid thumbnail for a stranger portrait (`wizard/stranger-0/portrait-static`). */
export function strangerStaticPortraitKey(index: number): string {
  return `${SKIN_PREFIX_TOKENS[1]}${SKIN_STRANGER_TOKENS[0]}${Math.max(0, Math.floor(index)) % STRANGERS}${SKIN_SUFFIX_TOKENS[4]}`;
}

/** Skin keys for a unit in a panel: its picture, else its figure sprite, else generic infantry (`T-907`). */
export function unitFigureKeys(record?: string): string[] {
  const fallback = `${SKIN_PREFIX_TOKENS[2]}${SKIN_UNIT_FALLBACK_TOKENS[0]}${SKIN_SUFFIX_TOKENS[2]}`;
  const unit = record ? `${SKIN_PREFIX_TOKENS[2]}${bareId(record)}` : "";
  return record ? [`${unit}${SKIN_ART_SUFFIX_TOKENS[1]}`, `${unit}${SKIN_SUFFIX_TOKENS[2]}`, fallback] : [fallback];
}

/** Skin keys for a building icon (`building/<id>/icon`, `T-940`). */
export function buildingIconKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_PREFIX_TOKENS[3]}${slug}${SKIN_SUFFIX_TOKENS[0]}`] : [];
}

/** Skin keys for a race emblem (`race/<id>/emblem`, `T-940`). */
export function raceEmblemKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_PREFIX_TOKENS[4]}${slug}${SKIN_SUFFIX_TOKENS[3]}`] : [];
}

/** Skin keys for a wizardTrait icon (`wizard-trait/<id>/icon`, `T-940`). */
export function wizardTraitIconKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_PREFIX_TOKENS[5]}${slug}${SKIN_SUFFIX_TOKENS[0]}`] : [];
}

/** Skin keys for a resource icon (`ui/resource/<kind>`, `T-940`). */
export function resourceIconKeys(kind?: string): string[] {
  if (!kind) return [];
  const slug = bareId(kind);
  return slug ? [[SKIN_UI_PATH_TOKENS[0], SKIN_UI_PATH_TOKENS[1], slug].join(SKIN_PATH_SEP)] : [];
}

/** Skin keys for a unit experience badge (`ui/badge/level-<1..9>`, `T-940`). */
export function levelBadgeKeys(level: number): string[] {
  if (!Number.isFinite(level) || level < 1) return [];
  const clamped = Math.min(MAX_LEVEL_BADGE, Math.max(1, Math.floor(level)));
  return [[SKIN_UI_PATH_TOKENS[0], SKIN_UI_PATH_TOKENS[2], `${SKIN_UI_PATH_TOKENS[3]}${clamped}`].join(SKIN_PATH_SEP)];
}

/** Skin keys for a building's skyline sprite (`building/<id>/sprite`), else its icon. */
export function buildingSpriteKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_ART_PREFIX_TOKENS[0]}${slug}${SKIN_ART_SUFFIX_TOKENS[0]}`] : [];
}

/** Skin keys for a random event's picture (`event/<id>/picture`). */
export function eventPictureKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_ART_PREFIX_TOKENS[1]}${slug}${SKIN_ART_SUFFIX_TOKENS[1]}`] : [];
}

/** Skin keys for an item type's icon (`item/<type>/icon`). */
export function itemIconKeys(type?: string): string[] {
  if (!type) return [];
  const slug = bareId(type);
  return slug ? [`${SKIN_ART_PREFIX_TOKENS[2]}${slug}${SKIN_ART_SUFFIX_TOKENS[2]}`] : [];
}

/** Skin key of a story scene (`scene/<id>/art`). */
export function sceneKeys(id?: string): string[] {
  if (!id) return [];
  const slug = bareId(id);
  return slug ? [`${SKIN_ART_PREFIX_TOKENS[3]}${slug}${SKIN_ART_SUFFIX_TOKENS[3]}`] : [];
}

/** A decorative skin image (the neighbouring text names the thing); renders `fallback` when no key has art. */
export function SkinImage({ keys, size, className, fallback = null }: { keys: string[]; size: number; className?: string; fallback?: ReactNode }) {
  const url = skinUrl(...keys);
  if (url === undefined) return <>{fallback}</>;
  return <img className={className ?? SKIN_IMAGE_TOKENS[0]} src={url} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}
