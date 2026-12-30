// The map's hover card (UX-10): what stands on the square under the pointer, and what the square is.
// The page gathers the facts from the core's views; nothing is computed here. It never takes the pointer.
import { createRoot } from "react-dom/client";
import type { CityView, SitePiece, TileInfoView, UnitView } from "client-sdk";
import { english } from "i18n";
import { cityLabel } from "./city-names";
import { nameOf } from "./content-names";
import { specialLabel, terrainLabel } from "./terrain-labels";
import { UnitChips, UnitPicture, rankOf } from "./unit-numbers";
import { useLocale } from "./use-locale";
import { ensureWizardName } from "./wizard-names";

export interface HoverFacts {
  tile: TileInfoView | null;
  /** The units on the square the seat sees; `lead` is the one whose numbers are known. */
  units: readonly { id: number; record?: string; mine: boolean }[];
  lead?: UnitView | null;
  city?: CityView | null;
  site?: SitePiece;
}

/** Where the pointer is, in client pixels. */
export interface HoverAt {
  x: number;
  y: number;
}

const NODE_PREFIX = "node-";
const REALM_PREFIX = "core/realm/";
const SITE_KEYS: Record<string, string> = { tower: "ui/hover/tower", lair: "ui/hover/lair" };
const CARD_NUMBER_TOKENS = ["figures", "health", "melee", "ranged", "defence", "resistance", "moves"] as const;
const PICTURE = 40;
/** Room kept between the pointer and the card, and between the card and the window's edge. */
const GAP = 18;
const EDGE = 8;
const UNIT_TOKENS = ["px"] as const;

const ownerText = (mine: boolean, owner: number | null | undefined): string =>
  mine ? english.t("ui/hover/yours") : owner == null ? english.t("ui/hover/neutral") : ensureWizardName(owner);

/** A site in words: "Chaos node", "Planar Spire", "Lair". */
export function siteLabel(site: Pick<SitePiece, "kind">): string {
  if (site.kind.startsWith(NODE_PREFIX)) {
    const realm = `${REALM_PREFIX}${site.kind.slice(NODE_PREFIX.length)}`;
    return english.t("ui/hover/node", { realm: english.has(realm) ? english.t(realm) : english.t("ui/realm/unknown") });
  }
  return english.t(SITE_KEYS[site.kind] ?? "ui/hover/site");
}

/** The units of a stack by name, the most common first: "Spearmen ×2, Cavalry". Unknown ones are only counted. */
export function stackNames(units: readonly { record?: string }[]): string {
  const counts = new Map<string, number>();
  for (const u of units) if (u.record) counts.set(nameOf(u.record), (counts.get(nameOf(u.record)) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => (n > 1 ? english.t("ui/hover/times", { name, count: n }) : name))
    .join(", ");
}

function Units({ units, lead }: Pick<HoverFacts, "units" | "lead">) {
  const first = units[0];
  if (!first) return null;
  const record = lead?.record ?? first.record;
  const names = stackNames(units);
  return (
    <div className="hover-units" data-hover="units">
      <UnitPicture record={record} size={PICTURE} />
      <div>
        <p className="hover-title">
          <strong>{units.length > 1 ? english.t("ui/stack/units", { count: units.length }) : record ? nameOf(record) : english.t("ui/unit/unknown")}</strong>
          <span className="hover-owner">{ownerText(first.mine, lead?.owner)}</span>
        </p>
        {units.length > 1 && names ? <p>{names}</p> : null}
        {units.length === 1 && lead?.card ? (
          <>
            {lead.card.level_label || lead.card.hero ? <p>{rankOf(lead.card)}</p> : null}
            <UnitChips card={lead.card} only={CARD_NUMBER_TOKENS} />
          </>
        ) : null}
      </div>
    </div>
  );
}

function City({ city }: { city: CityView }) {
  const race = city.race ? nameOf(city.race) : undefined;
  const size = city.outpost ? english.t("ui/hover/outpost") : english.t("ui/city/size", { count: city.population });
  return (
    <div data-hover="city">
      <p className="hover-title">
        <strong>{city.name ?? cityLabel(city.id)}</strong>
        <span className="hover-owner">{ownerText(city.mine, city.owner)}</span>
      </p>
      <p>{[race, size].filter(Boolean).join(" · ")}</p>
      {city.mine && !city.outpost ? (
        <p>
          {city.build === null
            ? english.t("ui/hover/idle")
            : city.turns === null
              ? english.t("ui/hover/builds", { item: nameOf(city.build) })
              : english.t("ui/hover/builds-in", { item: nameOf(city.build), turns: city.turns })}
        </p>
      ) : null}
    </div>
  );
}

function Land({ tile }: { tile: TileInfoView }) {
  const extra = [
    tile.special !== 0 ? specialLabel(tile.special) : undefined,
    tile.enchanted_road ? english.t("ui/hover/enchanted-road") : tile.road ? english.t("ui/hover/road") : undefined,
    tile.corrupted ? english.t("ui/hover/corrupted") : undefined,
  ].filter(Boolean);
  return (
    <div className="hover-land" data-hover="land">
      <p>{[terrainLabel(tile.terrain), ...extra].join(" · ")}</p>
      {tile.can_found && tile.max_size !== null ? <p className="hover-note">{english.t("ui/hover/can-found", { size: tile.max_size })}</p> : null}
    </div>
  );
}

/** Whether there is anything to say about a square: an unexplored one stays silent. */
export const worthACard = (facts: HoverFacts): boolean => facts.tile?.explored === true || facts.units.length > 0 || Boolean(facts.city);

export function HoverCardView({ facts }: { facts: HoverFacts }) {
  useLocale();
  return (
    <section className="hover-card" role="tooltip">
      {facts.city ? <City city={facts.city} /> : null}
      <Units units={facts.units} lead={facts.lead} />
      {facts.site ? (
        <p className="hover-title" data-hover="site">
          <strong>{siteLabel(facts.site)}</strong>
          {facts.site.owner != null ? <span className="hover-owner">{ownerText(facts.site.mine, facts.site.owner)}</span> : null}
        </p>
      ) : null}
      {facts.tile?.explored ? <Land tile={facts.tile} /> : null}
    </section>
  );
}

export interface MountedHoverCard {
  show(facts: HoverFacts | null, at?: HoverAt): void;
  dispose(): void;
}

/** Mounts the card. It stands beside the pointer, on the side where the window has room for it. */
export function mountHoverCard(host: HTMLElement): MountedHoverCard {
  const root = createRoot(host);
  host.hidden = true;
  const place = (at: HoverAt): void => {
    const { width, height } = host.getBoundingClientRect();
    const left = at.x + GAP + width > window.innerWidth - EDGE ? at.x - GAP - width : at.x + GAP;
    const top = Math.min(at.y + GAP, window.innerHeight - EDGE - height);
    host.style.translate = [left, top].map((n) => `${Math.max(EDGE, n)}${UNIT_TOKENS[0]}`).join(" ");
  };
  // The size is only known once the card is drawn.
  const placed = (at: HoverAt) => (el: HTMLElement | null) => void (el && place(at));
  return {
    show(facts, at) {
      const shown = facts !== null && worthACard(facts);
      host.hidden = !shown;
      root.render(
        shown && at ? (
          <div ref={placed(at)}>
            <HoverCardView facts={facts} />
          </div>
        ) : null,
      );
    },
    dispose: () => root.unmount(),
  };
}
