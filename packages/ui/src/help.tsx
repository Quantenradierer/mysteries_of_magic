// Context help (UI-03, T-107): a right-click on a unit, city, tile, button or spell opens a help
// window. Entity help comes from the content's `descKey` (the catalogue's `<id>/desc` text), the
// rule terms from the glossary data (`help-glossary.json`, keys into the catalogue), and button
// help from `help/button/<id>`. The window can carry an explain table for a number (LP-05). Pure
// markup in `HelpView`; `mountHelp` owns the React root, Escape and the right-click listener.
import { createRoot } from "react-dom/client";
import type { CityView, Explanation, SitePiece, TileInfoView } from "client-sdk";
import { english, labelText } from "i18n";
import { cityLabel } from "./city-names";
import { nameOf } from "./content-names";
import { siteLabel } from "./hover-card";
import { specialLabel, terrainLabel } from "./terrain-labels";
import { useLocale } from "./use-locale";
import { wizardLabel } from "./wizard-names";
import catalogData from "./help-catalog.json";
import classes from "./help-classes.json";
import glossary from "./help-glossary.json";
import ids from "./help-ids.json";
import stems from "./help-stems.json";
import terrainInfoData from "./terrain-info.json";
import { ExplainTable } from "./explain-table";
import { Panel } from "./panel-frame";

/** What a help window can be about. */
export type HelpKind = "unit" | "city" | "tile" | "button" | "spell" | "ability" | "building" | "term" | "race" | "wizardTrait";

/** One help request: what it is about, its ID, and optional details the page knows. */
export interface HelpTopic {
  kind: HelpKind;
  /** A content record for a unit or spell, a button or term name, or a city or tile label. */
  id: string;
  /** A line under the title: where the city or tile is, what the unit is. */
  detail?: string;
  /** Extra structured lines under the detail (stats, costs, terrain yields, prerequisites). */
  details?: string[];
  /** The maths of a number, when the help is for one (LP-05). */
  explanation?: Explanation;
}

interface CatalogBuilding { cost: number; upkeep: number; requires: string[]; }
interface CatalogUnit {
  cost: number;
  upkeepGold?: number;
  upkeepFood?: number;
  upkeepMana?: number;
  moves: number;
  figures: number;
  hits: number;
  melee: number;
  ranged: number;
  defence: number;
  resistance: number;
  requires: string[];
  abilities: string[];
}
interface CatalogSpell { realm: string; rarity: string; cost: number | null; combatCost: number | null; upkeep: number | null; }
interface CatalogWizardTrait { picks: number; requires?: string; }

const CATALOG = catalogData as {
  buildings: Record<string, CatalogBuilding>;
  units: Record<string, CatalogUnit>;
  spells: Record<string, CatalogSpell>;
  wizardTraits: Record<string, CatalogWizardTrait>;
};

const TERRAIN_INFO = terrainInfoData as {
  terrains: { moveCost: number; sailing?: boolean; foodTenths: number; productionPct: number; goldPct: number; power: number; descKey: string }[];
  specials: ({ descKey: string } | null)[];
};

/** The glossary: its terms and the terms each kind of help lists. Data, not code. */
export const GLOSSARY: { terms: string[]; byKind: Record<HelpKind, string[]> } = glossary as never;

/** The catalogue key stem of a topic: its name and its description are `<stem>` and `<stem>/desc`. */
export function topicStem(topic: HelpTopic): string {
  switch (topic.kind) {
    case "button":
      return `${stems.button}${topic.id}`;
    case "term":
      return `${stems.term}${topic.id}`;
    case "city":
    case "tile":
      return `${stems.term}${topic.kind}`;
    default:
      return topic.id;
  }
}

/** The topic's title: the content name, else the kind's glossary title when the record has none. */
export function topicTitle(topic: HelpTopic): string {
  const stem = topicStem(topic);
  if (topic.kind === "unit" || topic.kind === "spell" || topic.kind === "ability" || topic.kind === "building" || topic.kind === "wizardTrait") {
    const own = stem.replace(/[:.]/g, "/");
    return english.has(own) ? labelText(stem) : labelText(`${stems.term}${topic.kind}`);
  }
  return labelText(stem);
}

/** Structured stats, costs, upkeep, and prerequisites for content records (omitting trivial/card-redundant fields). */
export function catalogDetails(topic: HelpTopic): string[] {
  const out: string[] = [];
  if (topic.kind === "building") {
    const b = CATALOG.buildings[topic.id];
    if (!b) return out;
    if (b.cost > 0) out.push(english.t("ui/help/cost-prod", { cost: b.cost }));
    if (b.upkeep > 0) out.push(english.t("ui/help/upkeep-gold", { amount: b.upkeep }));
    if (b.requires.length > 0) out.push(english.t("ui/help/requires", { items: b.requires.map(nameOf).join(", ") }));
  } else if (topic.kind === "unit") {
    const u = CATALOG.units[topic.id];
    if (!u) return out;
    out.push(
      english.t("ui/help/unit-stats", {
        melee: u.melee,
        ranged: u.ranged,
        defence: u.defence,
        resistance: u.resistance,
        hits: u.hits,
        figures: u.figures,
        moves: u.moves,
      }),
    );
    if (u.cost > 0) out.push(english.t("ui/help/cost-prod", { cost: u.cost }));
    const upkeeps: string[] = [];
    if (u.upkeepGold) upkeeps.push(english.t("ui/numbers/upkeep-gold", { amount: u.upkeepGold }));
    if (u.upkeepFood) upkeeps.push(english.t("ui/numbers/upkeep-food", { amount: u.upkeepFood }));
    if (u.upkeepMana) upkeeps.push(english.t("ui/numbers/upkeep-mana", { amount: u.upkeepMana }));
    if (upkeeps.length > 0) out.push(english.t("ui/help/upkeep-list", { items: upkeeps.join(", ") }));
    if (u.requires.length > 0) out.push(english.t("ui/help/requires", { items: u.requires.map(nameOf).join(", ") }));
    if (u.abilities.length > 0) out.push(english.t("ui/help/abilities", { items: u.abilities.map(nameOf).join(", ") }));
  } else if (topic.kind === "spell") {
    const s = CATALOG.spells[topic.id];
    if (!s) return out;
    if (s.cost !== null && s.combatCost !== null) out.push(english.t("ui/help/cost-combat-mana", { cost: s.combatCost }));
    if (s.upkeep !== null && s.upkeep > 0) out.push(english.t("ui/help/upkeep-mana", { amount: s.upkeep }));
  }
  return out;
}

const planeName = (plane: number): string => english.t(plane === 1 ? "ui/help/plane-lunarius" : "ui/help/plane-solarius");

const ownerLabel = (mine: boolean, owner: number | null | undefined): string =>
  mine ? english.t("ui/hover/yours") : owner == null ? english.t("ui/hover/neutral") : wizardLabel(owner);

function tileDetails(tile: TileInfoView, site?: SitePiece): string[] {
  const out: string[] = [];
  const info = TERRAIN_INFO.terrains[tile.terrain];
  if (info) {
    if (english.has(info.descKey)) out.push(english.t(info.descKey));
    if (info.moveCost > 0) out.push(english.t("ui/help/tile-move", { cost: info.moveCost }));
    else out.push(english.t(info.sailing ? "ui/help/tile-move-sailing" : "ui/help/tile-move-impassable"));
    const yields: string[] = [];
    if (info.foodTenths > 0) yields.push(english.t("ui/help/tile-food", { amount: info.foodTenths / 10 }));
    if (info.productionPct > 0) yields.push(english.t("ui/help/tile-production", { pct: info.productionPct }));
    if (info.goldPct > 0) yields.push(english.t("ui/help/tile-gold", { pct: info.goldPct }));
    if (info.power > 0) yields.push(english.t("ui/help/tile-power", { amount: info.power }));
    if (yields.length > 0) out.push(english.t("ui/help/tile-yields", { yields: yields.join(" · ") }));
  }
  if (tile.special !== 0) {
    const sp = TERRAIN_INFO.specials[tile.special];
    const name = specialLabel(tile.special);
    const desc = sp && english.has(sp.descKey) ? english.t(sp.descKey) : "";
    out.push(desc ? english.t("ui/help/tile-special", { name, desc }) : name);
  }
  const features = [
    tile.enchanted_road ? english.t("ui/hover/enchanted-road") : tile.road ? english.t("ui/hover/road") : undefined,
    tile.river ? terrainLabel(6) : undefined,
    tile.corrupted ? english.t("ui/hover/corrupted") : undefined,
  ].filter((x): x is string => Boolean(x));
  if (features.length > 0) out.push(english.t("ui/help/tile-features", { features: features.join(", ") }));
  if (site && !site.cleared) {
    const label = siteLabel(site);
    out.push(site.owner != null ? english.t("ui/help/tile-site-owned", { site: label, owner: ownerLabel(site.mine, site.owner) }) : english.t("ui/help/tile-site", { site: label }));
  }
  if (tile.can_found && tile.max_size !== null) out.push(english.t("ui/help/tile-can-found", { size: tile.max_size }));
  else out.push(english.t("ui/help/tile-cannot-found"));
  return out;
}

/** Builds an informative HelpTopic for a map tile (). */
export function tileHelpTopic(plane: number, x: number, y: number, tile: TileInfoView | null, site?: SitePiece): HelpTopic {
  if (!tile || !tile.explored) {
    return { kind: "tile", id: "tile", detail: english.t("ui/help/tile-unexplored", { x, y, plane: planeName(plane) }) };
  }
  return {
    kind: "tile",
    id: "tile",
    detail: english.t("ui/help/tile-at", { terrain: terrainLabel(tile.terrain), x, y, plane: planeName(plane) }),
    details: tileDetails(tile, site),
  };
}

/** Builds an informative HelpTopic for a city on the map (). */
export function cityHelpTopic(
  plane: number,
  x: number,
  y: number,
  piece: { id: number; mine: boolean; owner?: number },
  city: CityView | null,
  tile: TileInfoView | null,
): HelpTopic {
  const name = city?.name ?? cityLabel(piece.id);
  const owner = ownerLabel(piece.mine, city?.owner ?? piece.owner);
  const details: string[] = [];
  if (city) {
    const race = city.race ? nameOf(city.race) : undefined;
    const size = city.outpost ? english.t("ui/hover/outpost") : english.t("ui/city/size", { count: city.population });
    details.push([race, size].filter(Boolean).join(" · "));
    if (city.mine && !city.outpost) {
      details.push(
        city.build === null
          ? english.t("ui/help/city-idle")
          : city.turns === null
            ? english.t("ui/help/city-building", { item: nameOf(city.build) })
            : english.t("ui/help/city-building-turns", { item: nameOf(city.build), turns: city.turns }),
      );
    }
  }
  if (tile?.explored) {
    details.push(english.t("ui/help/city-terrain", { terrain: terrainLabel(tile.terrain) }));
    if (tile.special !== 0) {
      const sp = TERRAIN_INFO.specials[tile.special];
      const spName = specialLabel(tile.special);
      const desc = sp && english.has(sp.descKey) ? english.t(sp.descKey) : "";
      details.push(desc ? english.t("ui/help/tile-special", { name: spName, desc }) : spName);
    }
  }
  return {
    kind: "city",
    id: "city",
    detail: english.t("ui/help/city-at", { name, owner, x, y, plane: planeName(plane) }),
    details,
  };
}

/** The topic's text: the description of the record or term, or a line saying there is none. */
export function topicText(topic: HelpTopic): string {
  const desc = `${topicStem(topic)}${stems.desc}`;
  return english.has(desc.replace(/[:.]/g, "/")) ? labelText(desc) : english.t("ui/help/none");
}

/** The glossary terms a kind of help lists below its text, each with its title and text. */
export function topicTerms(topic: HelpTopic): { id: string; title: string; text: string }[] {
  return GLOSSARY.byKind[topic.kind].map((id) => ({
    id,
    title: labelText(`${stems.term}${id}`),
    text: labelText(`${stems.term}${id}${stems.desc}`),
  }));
}

export interface HelpViewProps {
  topic?: HelpTopic;
  onClose(): void;
  /** The Expanding Help toggle: when false only the topic's own text shows, without the detail, table and terms. */
  expanded?: boolean;
}

/** The help window as markup. Pure: props in, elements out. */
export function HelpView({ topic, onClose, expanded = true }: HelpViewProps) {
  useLocale();
  if (!topic) return null;
  const details = expanded ? [...(topic.details ?? []), ...catalogDetails(topic)] : [];
  const showGenericText = !expanded || !((topic.kind === "tile" || topic.kind === "city") && topic.details && topic.details.length > 0);
  const title = english.t("ui/help/title", { name: topicTitle(topic) });
  return (
    <Panel
      ariaModal={true}
      size="m"
      title={title}
      titleContent={<h2 id={stems.titleId} className="panel-title">{title}</h2>}
      onClose={onClose}
    >
      {expanded && topic.detail ? <p id="help-detail">{topic.detail}</p> : null}
      {showGenericText ? <p id="help-text">{topicText(topic)}</p> : null}
      {details.length > 0 ? (
        <ul id={stems.detailsId}>
          {details.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      ) : null}
      {expanded && topic.explanation ? <ExplainTable explanation={topic.explanation} /> : null}
      {expanded && topicTerms(topic).length > 0 ? (
        <>
          <h3>{english.t("ui/help/terms")}</h3>
          <dl>
            {topicTerms(topic).map((term) => (
              <div key={term.id}>
                <dt>{term.title}</dt>
                <dd>{term.text}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : null}
    </Panel>
  );
}

/** Reads a `data-help` value (`kind:id`, the id may hold colons) into a topic, or undefined. */
export function parseHelp(value: string | null | undefined): HelpTopic | undefined {
  if (!value) return undefined;
  const at = value.indexOf(":");
  if (at < 1) return undefined;
  const kind = value.slice(0, at) as HelpKind;
  if (!(kind in GLOSSARY.byKind)) return undefined;
  return { kind, id: value.slice(at + 1) };
}

/** The `data-help` value of a topic, for markup. */
export function helpAttr(topic: Pick<HelpTopic, "kind" | "id">): string {
  return `${topic.kind}:${topic.id}`;
}

/** The help IDs of the buttons (`help-ids.json`; the catalogue holds `help/button/<id>`). */
export const HELP_IDS = ids;

/** The `data-help` value of a button, by its name in `help-ids.json`. */
export const helpButton = (id: string): string => helpAttr({ kind: "button", id });

/** The `data-help` value of a spell record. */
export const helpSpell = (id: string): string => helpAttr({ kind: "spell", id });

/** The `data-help` value of a building record. */
export const helpBuilding = (id: string): string => helpAttr({ kind: "building", id });

/** The `data-help` value of a unit record. */
export const helpUnit = (id: string): string => helpAttr({ kind: "unit", id });

/** The `data-help` value of a race on the setup screen: its trait text is the record's `<id>/desc` (SET-13, T-828). */
export const helpRace = (id: string): string => helpAttr({ kind: "race", id });

/** The `data-help` value of a wizardTrait record. */
export const helpWizardTrait = (id: string): string => helpAttr({ kind: "wizardTrait", id });

export interface MountedHelp {
  /** Opens the help window on a topic. */
  open(topic: HelpTopic): void;
  /** Closes it. */
  close(): void;
  /** The topic on show, if any. */
  current(): HelpTopic | undefined;
  dispose(): void;
}

/** How long a pointer must rest over a `[data-help]` control before its tooltip shows (T-884). */
export const TOOLTIP_DELAY_MS = 400;
/** How often a visible tooltip checks that its control is still there and not covered. */
const SIGHT_CHECK_MS = 120;
/** The space between a control and its tooltip, and between the tooltip and the page's edge, in px. */
const TIP_GAP = 4;
const EDGE_GAP = 8;

/** The class of the one tooltip element the page shows for `[data-help]` controls (T-884). */
export const TOOLTIP_CLASS = classes.tooltip;

/** The `data-help` value of a term, for markup. */
export const helpTerm = (id: string): string => helpAttr({ kind: "term", id });

/** The small "i" icon shown wherever an explanation exists (T-884); it replaces the text "Explain" buttons. */
export function InfoIcon({ topic, className, ariaLabel, onClick }: { topic: Pick<HelpTopic, "kind" | "id">; className?: string; ariaLabel?: string; onClick?(event: React.MouseEvent): void }) {
  return (
    <button
      type="button"
      className={className ? `${classes.infoIcon} ${className}` : classes.infoIcon}
      data-help={helpAttr(topic)}
      aria-label={ariaLabel ?? english.t("ui/button/info")}
      onClick={onClick}
    />
  );
}

export interface MountedTooltips {
  /** Hides the tooltip. */
  hide(): void;
  /** Stops listening and removes the tooltip element. */
  dispose(): void;
}

/**
 * The hover and focus tooltip (T-884, UI-03): after `TOOLTIP_DELAY_MS` on a `[data-help]` control, or
 * at once on keyboard focus, a short tooltip shows the topic's name and its first line of text.
 * One tooltip element per page.
 *
 * A tooltip must never stand in the way: a click or a key takes it away, focus that only follows a
 * click or Escape (a window opens or gives focus back) raises none, and it goes when its control is
 * removed or covered by a window. It always stays inside the page's visible part.
 */
export function mountTooltips(target: Pick<Document, "addEventListener" | "removeEventListener"> = document): MountedTooltips {
  const tip = document.createElement("div");
  tip.className = TOOLTIP_CLASS;
  tip.setAttribute("role", classes.role);
  tip.hidden = true;
  document.body.appendChild(tip);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watch: ReturnType<typeof setInterval> | undefined;
  let shownFor: Element | null = null;
  // The control the player just used: no tooltip for it until the pointer has left it.
  let used: Element | null = null;
  // True after a click or a key that acts; Tab and the arrows walk, so focus after them is a request.
  let acted = false;
  const place = (el: Element): void => {
    const rect = el.getBoundingClientRect();
    const right = document.documentElement.clientWidth - tip.offsetWidth - EDGE_GAP;
    const left = Math.max(EDGE_GAP, Math.min(rect.left, right));
    const below = rect.bottom + TIP_GAP;
    const above = rect.top - TIP_GAP - tip.offsetHeight;
    const fits = below + tip.offsetHeight <= document.documentElement.clientHeight || above < EDGE_GAP;
    tip.style.left = `${left + window.scrollX}${classes.lengthUnit}`;
    tip.style.top = `${(fits ? below : above) + window.scrollY}${classes.lengthUnit}`;
  };
  const inSight = (el: Element): boolean => {
    if (!el.isConnected) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || !document.elementFromPoint) return true; // no layout to ask
    const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return top !== null && (el.contains(top) || top.contains(el));
  };
  const show = (el: Element): void => {
    const found = parseHelp(el.getAttribute(stems.attribute));
    if (!found) return;
    const text = topicText(found);
    const line = text.split(". ")[0]!.replace(/\.$/, "");
    tip.innerHTML = "";
    const name = document.createElement("strong");
    name.textContent = topicTitle(found);
    const body = document.createElement("span");
    body.textContent = `${line}.`;
    tip.append(name, body);
    tip.hidden = false;
    place(el);
    shownFor = el;
    watch = setInterval(() => {
      if (!inSight(el)) hide();
    }, SIGHT_CHECK_MS);
  };
  const hide = (): void => {
    if (timer) clearTimeout(timer);
    timer = undefined;
    if (watch) clearInterval(watch);
    watch = undefined;
    tip.hidden = true;
    shownFor = null;
  };
  // `mouseenter`/`mouseleave` do not bubble, so they are delegated: a bubbling `mouseover`/`mouseout`
  // is treated as entering or leaving the `[data-help]` control only when the pointer crossed the
  // control's own border (the related target is outside it). Moving between the control's children
  // never hides the tooltip.
  const onOver = (event: Event): void => {
    const from = event.target as Element | null;
    const el = from?.closest?.(stems.selector) ?? null;
    if (!el) return;
    const rel = (event as MouseEvent).relatedTarget as Element | null;
    if (rel && el.contains(rel)) return; // still inside the control
    if (el === shownFor || el === used) return;
    used = null;
    hide();
    timer = setTimeout(() => show(el), TOOLTIP_DELAY_MS);
  };
  const onOut = (event: Event): void => {
    const from = event.target as Element | null;
    const el = from?.closest?.(stems.selector) ?? null;
    if (!el) return;
    const rel = (event as MouseEvent).relatedTarget as Element | null;
    if (rel && el.contains(rel)) return; // still inside the control
    if (el === used) used = null;
    hide(); // also stops one that was about to show
  };
  const onFocus = (event: Event): void => {
    // The tap support raises this event itself (untrusted): that one always shows.
    if (acted && event.isTrusted) return;
    const el = (event.target as Element | null)?.closest?.(stems.selector);
    if (el) {
      hide();
      show(el);
    }
  };
  const onBlur = (event: Event): void => {
    const from = event.target as Element | null;
    if (from?.closest?.(stems.selector) === shownFor) hide();
  };
  const onContext = (): void => hide();
  const onPress = (event: Event): void => {
    acted = true;
    used = (event.target as Element | null)?.closest?.(stems.selector) ?? null;
    hide();
  };
  const onKey = (event: Event): void => {
    acted = !stems.walkKeys.includes((event as KeyboardEvent).key);
    if (acted) hide();
  };
  target.addEventListener("mouseover", onOver);
  target.addEventListener("mouseout", onOut);
  target.addEventListener("focusin", onFocus);
  target.addEventListener("focusout", onBlur);
  target.addEventListener("contextmenu", onContext);
  target.addEventListener("pointerdown", onPress, true);
  target.addEventListener("keydown", onKey, true);
  return {
    hide,
    dispose() {
      hide();
      target.removeEventListener("mouseover", onOver);
      target.removeEventListener("mouseout", onOut);
      target.removeEventListener("focusin", onFocus);
      target.removeEventListener("focusout", onBlur);
      target.removeEventListener("contextmenu", onContext);
      target.removeEventListener("pointerdown", onPress, true);
      target.removeEventListener("keydown", onKey, true);
      tip.remove();
    },
  };
}

/** Mounts the help window in `host`. */
export function mountHelp(host: HTMLElement, expanded: () => boolean = () => true): MountedHelp {
  const root = createRoot(host);
  let topic: HelpTopic | undefined;
  const draw = (): void => {
    host.hidden = !topic;
    root.render(<HelpView topic={topic} onClose={close} expanded={expanded()} />);
  };
  const open = (next: HelpTopic): void => {
    topic = next;
    draw();
  };
  function close(): void {
    topic = undefined;
    draw();
  }
  const onKey = (event: Event): void => {
    if (topic && (event as KeyboardEvent).key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);
  draw();
  return {
    open,
    close,
    current: () => topic,
    dispose: () => document.removeEventListener("keydown", onKey),
  };
}
