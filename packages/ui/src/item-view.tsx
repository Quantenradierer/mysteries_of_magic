// How an item looks and what it does (UX-13, UX-19): its picture, and its bonuses, powers and spell in
// words. The hero slots, the vault, the item designer and the merchant's offer share it.
import type { ReactNode } from "react";
import { english } from "i18n";
import { nameOf } from "./content-names";
import { SkinImage, itemIconKeys } from "./skin-image";

const ICON_PATHS = [
  "M18 3l3 3-9 9-2 5-3-3 5-2 9-9zM5 17l2 2", // Sword
  "M14 4l6 6-3 3-2-2-7 7-2-2 7-7-2-2 3-3z", // Broadsword
  "M15 4c3 0 5 2 5 5l-5 1-3-3 3-3zM12 7L4 15l3 3 8-8", // Axe
  "M7 4h10l-2 5 2 4H7l2-4-2-5zm5 9v7", // Battleaxe / Halberd
  "M16 4l4 4-3 3-4-4 3-3zM13 9L5 17l2 2 8-8", // Mace
  "M6 19L17 8m-2-4l5 5-3 1-1-3-3 1 2-4z", // Staff
  "M5 19c2-6 6-10 12-12m-2 10L19 5M6 18l11-11", // Bow
  "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3z", // Shield
  "M7 4h10l2 5-3 2v9H8v-9L5 9l2-5z", // Armour
  "M12 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm0 12v4", // Amulet / Ring
] as const;

/** The skin art of each stored icon number (same meaning as ICON_PATHS above; the numbers never change). */
const ICON_ART_TOKENS = ["sword", "broadsword", "axe", "halberd", "mace", "staff", "bow", "shield", "plate-mail", "jewelry"] as const;
/** The icon number of an item type that has no icon of its own name. */
const TYPE_ICON_IDS: Record<string, number> = { wand: 5, "chain-mail": 8, ring: 9, amulet: 9 };
const TYPE_SLUG_RE = /^.*[/:]/;

function InlineGlyph({ path, size }: { path: string; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

/** The picture of an icon number of the forge. */
export function ItemGlyph({ index, size = 24 }: { index: number; size?: number }) {
  const slot = ((index % ICON_PATHS.length) + ICON_PATHS.length) % ICON_PATHS.length;
  return <SkinImage keys={itemIconKeys(ICON_ART_TOKENS[slot])} size={size} fallback={<InlineGlyph path={ICON_PATHS[slot]!} size={size} />} />;
}

/** The icon number that shows an item type: an axe looks like an axe until its maker picks another. */
export function typeIcon(record: string): number {
  const slug = record.replace(TYPE_SLUG_RE, "");
  const own = (ICON_ART_TOKENS as readonly string[]).indexOf(slug);
  return own >= 0 ? own : (TYPE_ICON_IDS[slug] ?? 0);
}

/** An item's picture: the icon its maker picked, else the art of its type (found and bought items have no pick). */
export function ItemPicture({ item, size = 40 }: { item: { record: string; icon?: number }; size?: number }) {
  if (item.icon) return <ItemGlyph index={item.icon} size={size} />;
  return <SkinImage keys={itemIconKeys(item.record)} size={size} fallback={<ItemGlyph index={typeIcon(item.record)} size={size} />} />;
}

const BONUS_LABELS: Record<string, string> = {
  attack: "ui/bonus/attack",
  toHit: "ui/bonus/to-hit",
  toBlock: "ui/bonus/to-block",
  defence: "ui/bonus/defence",
  defense: "ui/bonus/defence",
  movement: "ui/bonus/movement",
  resistance: "ui/bonus/resistance",
  spellSkill: "ui/bonus/spell-skill",
  spellSave: "ui/bonus/spell-save",
  unitMelee: "ui/bonus/melee",
  unitRanged: "ui/bonus/ranged",
  unitDefence: "ui/bonus/defence",
  unitDefense: "ui/bonus/defence",
  unitResistance: "ui/bonus/resistance",
  unitMoves: "ui/bonus/movement",
  unitHits: "ui/bonus/hits",
};

export interface ItemEffects {
  powers: readonly string[];
  bonuses?: Readonly<Record<string, number | undefined>>;
  spell?: string | null;
  charges?: number;
}

/** What an item does: "+2 attack", "Flaming", "Fire Bolt, 4 charges"; "No bonus" when it does nothing. */
export function itemEffects(item: ItemEffects): string[] {
  const out: string[] = [];
  for (const [key, amount] of Object.entries(item.bonuses ?? {})) {
    if (!amount) continue;
    const stat = BONUS_LABELS[key] ? english.t(BONUS_LABELS[key]) : nameOf(key);
    out.push(english.t("ui/armies/item-bonus", { amount: amount > 0 ? `+${amount}` : String(amount), stat }));
  }
  out.push(...item.powers.map(nameOf));
  if (item.spell) out.push(english.t("ui/armies/item-spell", { spell: nameOf(item.spell), charges: item.charges ?? 0 }));
  return out.length > 0 ? out : [english.t("ui/armies/item-plain")];
}

/** The effects as a list of small tags. */
export function ItemFacts({ item }: { item: ItemEffects }): ReactNode {
  return (
    <ul className="item-facts">
      {itemEffects(item).map((text, i) => (
        <li key={i}>{text}</li>
      ))}
    </ul>
  );
}
