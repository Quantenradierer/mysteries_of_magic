// The small scroll of the town window: the town itself, in the main screen's side scroll below the small map. Name, growth, the
// six numbers, farmers and workers, what is in work and the spells on the town. The units in it are the selected units, which the
// side scroll shows below. An outpost and another owner's town show the parts there are. `town-book.tsx` is the building
// list beside it, with the queue.
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { CityView } from "client-sdk";
import { english } from "i18n";
import { BuildIcon } from "./build-picker";
import { isUnitBuild } from "./build-reasons";
import { nameOf } from "./content-names";
import { HELP_IDS as H, helpButton, helpSpell, helpTerm } from "./help";
import keys from "./screen-hotkeys.json";
import { SkinImage, resourceIconKeys, spellIconKeys } from "./skin-image";

/** One number of the town: its name, how much, and the stat that explains it. */
export interface TownNumber {
  stat: number;
  /** The resource picture, for the six numbers in the grid. */
  kind?: string;
  /** The catalogue's key of its name. */
  key: string;
  label: string;
  value: string;
  note?: string;
  bad?: boolean;
}

/** The orders of the town window; what is missing is not offered. */
export interface TownOrders {
  onPrev?(): void;
  onNext?(): void;
  onBuild(item: string): void;
  onCancelBuild(): void;
  onSwapBuild(): void;
  onQueue(items: string[]): void;
  /** Sets the farmers to `count` (the core refuses fewer than its minimum). */
  onFarmers(count: number): void;
  onBuy(): void;
  onExplain(stat: number, label: string): void;
}

interface TownScrollProps extends TownOrders {
  city: CityView;
  /** The town's name as a heading, with its way to rename it. */
  heading: ReactNode;
  subline?: string;
  /** How the population changes; nothing to say of a full town. */
  growth?: string;
  /** The population first, then growth, then the numbers of the grid. */
  numbers: readonly TownNumber[];
  /** Whether this scroll's own keys are free, and whether its way out is. */
  keysFree: boolean;
  closeKey: boolean;
  bookOpen: boolean;
  /** In the side scroll a click on the map closes the town; on a phone, which it fills, it needs a button. */
  docked: boolean;
  onOpenBook(): void;
  onCancelSpell(enchantment: number, record: string): void;
  onClose(): void;
}

const NO_REALM_TOKENS = ["arcane"] as const;
const GOLD_TOKENS = ["gold"] as const;
const TERM_TOKENS = { farmer: "farmer", rebel: "rebel", outpost: "outpost" } as const;
export const GLYPHS = { prev: "\u2039", next: "\u203a", close: "\u00d7", add: "+", less: "\u2212", none: "\u2013" } as const;

/** A number of turns: the figure large, the word small. */
function Turns({ count }: { count: number | null | undefined }) {
  if (count === null || count === undefined) return <small>{english.t("ui/city/turn-never")}</small>;
  return (
    <>
      {count}
      <small>{english.t(count === 1 ? "ui/town/turn" : "ui/town/turns")}</small>
    </>
  );
}

function Explain({ n, className, onExplain, children }: { n: TownNumber; className?: string; onExplain: TownOrders["onExplain"]; children: ReactNode }) {
  return (
    <button
      type="button"
      className={className}
      data-stat={n.stat}
      data-bad={n.bad ? "" : undefined}
      aria-label={english.t("ui/city/how", { label: n.label, value: n.note ? `${n.value}, ${n.note}` : n.value })}
      title={n.note ? `${n.label}: ${n.note}` : n.label}
      onClick={() => onExplain(n.stat, n.key)}
    >
      {children}
    </button>
  );
}

/** Farmers and workers: a slider and two buttons that move citizens between the fields and the workshops. */
function People({ city, onFarmers }: { city: CityView; onFarmers(count: number): void }) {
  const free = Math.max(0, city.population - city.rebels);
  const [draft, setDraft] = useState<number | undefined>(undefined);
  useEffect(() => {
    setDraft(undefined);
  }, [city]);
  const farmers = draft ?? city.farmers;
  const commit = (): void => {
    if (draft !== undefined && draft !== city.farmers) onFarmers(draft);
  };
  const least = english.t("ui/town/farmer-share", { min: city.farmers_min });
  return (
    <section id="city-citizens" className="town-people">
      <div className="town-share">
        <button type="button" className="town-square" disabled={farmers <= city.farmers_min} aria-label={english.t("ui/button/farmers-less")} title={farmers <= city.farmers_min ? least : english.t("ui/button/farmers-less")} data-help={helpButton(H.farmersLess)} onClick={() => onFarmers(city.farmers - 1)}>
          {GLYPHS.less}
        </button>
        <input
          type="range"
          min={0}
          max={free}
          value={farmers}
          aria-label={least}
          title={least}
          style={{ "--fill": `${free > 0 ? (farmers / free) * 100 : 0}%` } as CSSProperties}
          onChange={(e) => setDraft(Math.max(city.farmers_min, Number(e.currentTarget.value)))}
          onPointerUp={(e) => {
            commit();
            // A field in focus would keep the window's keys and Space for itself.
            e.currentTarget.blur();
          }}
          onKeyUp={commit}
          onBlur={commit}
        />
        <button type="button" className="town-square" disabled={farmers >= free} aria-label={english.t("ui/button/farmers-more")} title={english.t("ui/button/farmers-more")} data-help={helpButton(H.farmersMore)} onClick={() => onFarmers(city.farmers + 1)}>
          {GLYPHS.add}
        </button>
      </div>
      <p>
        <span id="city-farmers" data-help={helpTerm(TERM_TOKENS.farmer)}>{english.t("ui/city/farmers", { count: farmers })}</span>
        <span id="city-workers">{english.t("ui/city/workers", { count: Math.max(0, free - farmers) })}</span>
        {city.rebels > 0 ? (
          <span id="city-rebels" data-help={helpTerm(TERM_TOKENS.rebel)} data-bad="">
            {english.t("ui/city/rebels", { count: city.rebels })}
          </span>
        ) : null}
      </p>
    </section>
  );
}

/** What is in work, how long it takes, and the way to buy it. */
function Work({ p }: { p: TownScrollProps }) {
  const { city } = p;
  if (!city.build) {
    if (p.bookOpen) return null;
    return (
      <section id="city-work" className="town-work" data-idle="">
        <button type="button" className="town-go" aria-keyshortcuts={p.keysFree ? keys.city.change : undefined} onClick={() => p.onOpenBook()}>
          {english.t("ui/town/choose")}
        </button>
      </section>
    );
  }
  const item = city.build;
  const paid = !city.ongoing && city.build_cost > 0 && city.reserve >= city.build_cost;
  const short = city.buy !== null && city.treasury !== undefined ? city.buy - city.treasury : 0;
  return (
    <section
      id="city-work"
      className="town-work"
      onClick={(e) => {
        if (!(e.target as Element).closest("button")) p.onOpenBook();
      }}
    >
      <button type="button" className="town-work-item" data-work={item} title={english.t("ui/town/choose")} aria-keyshortcuts={p.keysFree && !p.bookOpen ? keys.city.change : undefined} onClick={() => p.onOpenBook()}>
        <BuildIcon id={item} unit={isUnitBuild(item)} size={38} />
        <span>
          <strong>{nameOf(item)}</strong>
        </span>
      </button>
      <em id="city-turns">{city.ongoing ? <small>{english.t("ui/city/ongoing")}</small> : <Turns count={paid ? 1 : city.turns} />}</em>
      {city.ongoing ? null : (
        <div className="town-progress">
          <span
            className="town-bar"
            role="progressbar"
            aria-label={english.t("ui/city/progress", { item: nameOf(item), reserve: city.reserve, cost: city.build_cost })}
            title={english.t("ui/city/progress", { item: nameOf(item), reserve: city.reserve, cost: city.build_cost })}
            aria-valuenow={city.reserve}
            aria-valuemin={0}
            aria-valuemax={city.build_cost}
          >
            <i style={{ width: `${city.build_cost > 0 ? Math.min(100, (city.reserve / city.build_cost) * 100) : 0}%` }} />
          </span>
          {paid ? null : <small>{english.t("ui/town/stored", { reserve: city.reserve, cost: city.build_cost })}</small>}
        </div>
      )}
      {paid ? <small className="town-paid">{english.t("ui/town/paid")}</small> : null}
      {city.buy !== null && !paid && !city.ongoing ? (
        <button
          type="button"
          className="town-buy"
          disabled={short > 0}
          title={short > 0 ? english.t("ui/city/buy-insufficient", { need: city.buy, have: city.treasury! }) : undefined}
          data-help={helpButton(H.buy)}
          aria-keyshortcuts={p.keysFree ? keys.city.buy : undefined}
          onClick={p.onBuy}
        >
          <SkinImage size={16} keys={resourceIconKeys(GOLD_TOKENS[0])} />
          <span>
            {english.t("ui/city/buy", { price: city.buy })}
          </span>
        </button>
      ) : null}
    </section>
  );
}

/** The spells on the town; the seat's own can be ended. */
function Spells({ p }: { p: TownScrollProps }) {
  if (p.city.enchantments.length === 0) return null;
  return (
    <section id="city-enchantments" className="town-spells">
      <h3>{english.t("ui/city/enchantments")}</h3>
      <ul>
        {p.city.enchantments.map((e) => {
          const text = english.t("ui/enchantment/row", { name: nameOf(e.record), upkeep: e.upkeep });
          return (
            <li key={e.id} data-help={helpSpell(e.record)}>
              <button type="button" disabled={!e.cancel} aria-label={e.cancel ? english.t("ui/town/end-spell", { spell: text }) : text} title={e.cancel ? english.t("ui/town/end-spell", { spell: text }) : text} onClick={() => p.onCancelSpell(e.id, e.record)}>
                <SkinImage size={24} keys={spellIconKeys(e.record, NO_REALM_TOKENS[0])} />
                <span>{nameOf(e.record)}</span>
                {e.cancel ? <b aria-hidden="true">{GLYPHS.close}</b> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function TownScroll(p: TownScrollProps) {
  const { city } = p;
  const [people, growth, ...grid] = p.numbers;
  return (
    <div className="town-scroll town-fade">
      <header>
        <button type="button" className="town-square" hidden={!p.onPrev} aria-label={english.t("ui/city/prev")} title={english.t("ui/city/prev")} aria-keyshortcuts={p.keysFree ? keys.city.prev : undefined} onClick={p.onPrev}>
          {GLYPHS.prev}
        </button>
        <button type="button" className="town-square" hidden={!p.onNext} aria-label={english.t("ui/city/next")} title={english.t("ui/city/next")} aria-keyshortcuts={p.keysFree ? keys.city.next : undefined} onClick={p.onNext}>
          {GLYPHS.next}
        </button>
        <div>
          {p.heading}
          {p.subline ? <small id="city-owner">{p.subline}</small> : null}
        </div>
        <button type="button" className="town-square" hidden={p.docked} aria-label={english.t("ui/button/close")} aria-keyshortcuts={p.closeKey ? keys.city.ok : undefined} onClick={p.onClose}>
          {GLYPHS.close}
        </button>
      </header>
      {city.outpost ? (
        <p id="city-outpost" data-help={helpTerm(TERM_TOKENS.outpost)}>
          {english.t("ui/city/outpost", { houses: city.houses })}
        </p>
      ) : null}
      {city.mine ? null : (
        <>
          <p id="city-size">{english.t("ui/city/size", { count: city.population })}</p>
          <p>{english.t("ui/city/scouted")}</p>
        </>
      )}
      {city.mine && !city.outpost ? (
        <>
          <div className="town-growth" id="city-population">
            <Explain n={people!} onExplain={p.onExplain}>
              <strong>{people!.value}</strong>
            </Explain>
            {p.growth ? (
              <Explain n={growth!} onExplain={p.onExplain}>
                {p.growth}
              </Explain>
            ) : null}
          </div>
          <ul className="town-numbers">
            {grid.map((n) => (
              <li key={n.stat}>
                <Explain n={n} onExplain={p.onExplain}>
                  <SkinImage size={20} keys={resourceIconKeys(n.kind!)} />
                  <strong>{n.value}</strong>
                </Explain>
              </li>
            ))}
          </ul>
          <People city={city} onFarmers={p.onFarmers} />
          <Work p={p} />
        </>
      ) : null}
      <Spells p={p} />
    </div>
  );
}
