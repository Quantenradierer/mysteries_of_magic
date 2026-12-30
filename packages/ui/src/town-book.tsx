// The building list of a town, one slim scroll in the middle of the map: on top what the town makes and what follows
// (`town-queue.tsx`), below it everything it can build now, the quickest first. A press on + puts an item into the queue, with
// the steps it still needs; a press on the item itself unfolds what it is, in its place.
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { CityBuildInfo, CityView } from "client-sdk";
import { english, getLocale } from "i18n";
import data from "./build-effects-data.json";
import { BuildEffects, BuildUpkeep, Fact } from "./build-effects";
import { BuildIcon } from "./build-picker";
import { isUnitBuild } from "./build-reasons";
import { nameOf } from "./content-names";
import { HELP_IDS as H, helpBuilding, helpButton, helpUnit } from "./help";
import { Icon } from "./icon";
import keys from "./screen-hotkeys.json";
import { SkinImage, resourceIconKeys } from "./skin-image";
import { terrainLabel } from "./terrain-labels";
import { GROUP_TOKENS as G, STATE_TOKENS as S, type Obstacle, type TownPlan } from "./town-plan";
import { ARROW_TOKENS, Time, TownHead } from "./town-queue";
import { GLYPHS, type TownOrders } from "./town-scroll";
import { UnitAbilities, UnitNumbers } from "./unit-numbers";

export const PART_TOKENS = { buildings: "buildings", units: "units", ongoing: "ongoing", later: "later", built: "built", never: "never" } as const;
type Part = (typeof PART_TOKENS)[keyof typeof PART_TOKENS];
const PARTS: readonly Part[] = Object.values(PART_TOKENS);
const PART_LABELS = {
  buildings: "ui/city/filter-buildings",
  units: "ui/city/filter-units",
  ongoing: "ui/city/filter-ongoing",
  later: "ui/town/later",
  built: "ui/town/group-built",
  never: "ui/town/group-never",
} as const;
/** What cannot be ordered at once is folded up until somebody asks. */
const FOLDED: readonly Part[] = [PART_TOKENS.later, PART_TOKENS.built, PART_TOKENS.never];
const ORDER_TOKENS = { queue: "queue", build: "build", earlier: "earlier", cancel: "cancel", sell: "sell" } as const;
const LIST_TOKENS = { and: "conjunction", or: "disjunction" } as const;
const RACE_BAR_TOKENS = ["Race"] as const;
const PRODUCTION_TOKENS = ["production"] as const;
const INCOME: readonly string[] = data.income;
const PRIORITY_INCOME: readonly string[] = data.priorityIncome;
const TICK = "\u2713";
const ARROW = "\u2192";
const DETAIL_TOKENS = ["town-detail"] as const;

const listed = (names: readonly string[], type: (typeof LIST_TOKENS)[keyof typeof LIST_TOKENS]): string => new Intl.ListFormat(getLocale().id, { type }).format(names);

/** The part of the list an item stands in. It follows what stands in the town, not what is ordered, so an order moves no row. */
export function partOf(plan: TownPlan, info: CityBuildInfo): Part {
  switch (plan.group(info.id)) {
    case G.built:
      return PART_TOKENS.built;
    case G.never:
      return PART_TOKENS.never;
    case G.blocked:
      return PART_TOKENS.later;
    default:
      return info.unit ? PART_TOKENS.units : info.ongoing ? PART_TOKENS.ongoing : PART_TOKENS.buildings;
  }
}

/** The items of a part, the quickest first, with all the steps an item still needs; units after buildings. */
export function itemsOf(plan: TownPlan, part: Part): string[] {
  const all = (id: string): number => plan.chain(id).reduce((sum, step) => sum + (plan.info(step)?.cost ?? 0), 0);
  return plan.infos
    .filter((info) => partOf(plan, info) === part)
    .sort((a, b) => Number(a.unit !== null) - Number(b.unit !== null) || all(a.id) - all(b.id))
    .map((info) => info.id);
}

/**
 * What the adviser marks: the quickest building that raises food or gold (or another income if none does),
 * and the cheapest fighter while nobody guards the town and none is ordered.
 */
export function adviceOf(plan: TownPlan, city: CityView): string[] {
  const free = (part: Part): CityBuildInfo[] => itemsOf(plan, part).filter((id) => plan.state(id) === S.now).map((id) => plan.info(id)!);
  const buildings = free(PART_TOKENS.buildings);
  const raises = (kinds: readonly string[]) => (info: CityBuildInfo): boolean => info.effects.some((e) => e.amount > 0 && kinds.includes(e.kind));
  const building = buildings.find(raises(PRIORITY_INCOME)) ?? buildings.find(raises(INCOME));
  const guarded = city.garrison.length > 0 || [city.build ?? "", ...(city.queue ?? []).map((q) => q.id)].some(isUnitBuild);
  const fighter = guarded ? undefined : free(PART_TOKENS.units).find((info) => info.citizens === 0 && (info.unit!.melee > 0 || info.unit!.ranged > 0));
  return [building, fighter].flatMap((info) => (info ? [info.id] : []));
}

/** Why an item can never be built here, in words. */
function obstacleText(obstacle: Obstacle, race: string): string {
  const { bar, via } = obstacle;
  const why = bar === RACE_BAR_TOKENS[0] ? english.t("ui/town/never-race", { race }) : english.t("ui/town/never-land", { land: listed([...new Set(bar.Land.map(terrainLabel))], LIST_TOKENS.or) });
  return via ? english.t("ui/town/never-for", { why, item: nameOf(via) }) : why;
}

interface TownBookProps extends Pick<TownOrders, "onBuild" | "onCancelBuild" | "onSwapBuild" | "onQueue" | "onBuy"> {
  city: CityView;
  name: string;
  race: string;
  /** No plan until the core has answered. */
  plan?: TownPlan;
  /** The item that is unfolded. */
  pick?: string;
  onPick(item: string | undefined): void;
  closeKey: boolean;
  onSell(building: string): void;
  onClose(): void;
}

interface ItemProps {
  p: TownBookProps;
  plan: TownPlan;
  id: string;
}

/** A step on the way to an item, with what became of it. */
function Step({ plan, id, race, turns, goal }: { plan: TownPlan; id: string; race: string; turns?: number; goal?: boolean }) {
  const state = plan.state(id);
  const word = state === S.built ? english.t("ui/town/built") : state === S.work ? english.t("ui/town/in-work-now") : state === S.queued ? english.t("ui/town/in-queue") : undefined;
  return (
    <li data-step={id} data-goal={goal ? "" : undefined} data-state={state} title={word}>
      <span className="town-step-picture">
        <BuildIcon id={id} unit={Boolean(plan.info(id)?.unit)} size={40} />
        {state === S.built && !goal ? <i aria-hidden="true">{TICK}</i> : null}
      </span>
      <span>{withoutRace(nameOf(id), race)}</span>
      {word && !goal ? <span className="visually-hidden">{word}</span> : null}
      {turns === undefined ? null : <Time turns={turns} />}
    </li>
  );
}

/** What stands before the item, the item, and what it leads to. */
function Way({ plan, id, race }: { plan: TownPlan; id: string; race: string }) {
  const state = plan.state(id);
  const fresh = plan.fresh(id);
  const missing = state === S.built || state === S.never ? [] : plan.chain(id).slice(0, -1);
  const far = missing.length > 0;
  const due = (step: string): number | undefined => (fresh.includes(step) ? plan.after(fresh.slice(0, fresh.indexOf(step) + 1)) : plan.due(step));
  const before = far ? [...missing].sort((a, b) => Number(fresh.includes(a)) - Number(fresh.includes(b)) || (due(a) ?? 0) - (due(b) ?? 0)) : plan.info(id)!.needs;
  const leads = state === S.never ? [] : plan.opens(id);
  if (before.length + leads.length === 0) return null;
  return (
    <div className="town-way">
      {before.length > 0 ? (
        <>
          <ol aria-label={english.t("ui/town/needs")}>{before.map((step) => <Step key={step} plan={plan} race={race} id={step} turns={far ? due(step) : undefined} />)}</ol>
          <b aria-hidden="true">{ARROW}</b>
        </>
      ) : null}
      <ol>
        <Step plan={plan} race={race} id={id} turns={far ? due(id) : undefined} goal />
      </ol>
      {leads.length > 0 ? (
        <>
          <b aria-hidden="true">{ARROW}</b>
          <ol aria-label={english.t("ui/town/leads-to")}>{leads.map((next) => <Step key={next} plan={plan} race={race} id={next} />)}</ol>
        </>
      ) : null}
    </div>
  );
}

/** The orders for an item besides the + of its row and the cross in the queue. */
function Orders({ p, plan, id }: ItemProps) {
  const { city } = p;
  const info = plan.info(id)!;
  const state = plan.state(id);
  const queue = (city.queue ?? []).map((q) => q.id);
  const at = queue.lastIndexOf(id);
  const order = (key: string, label: string, run: () => void, note?: string, help?: string): ReactNode => (
    <button key={key} type="button" data-order={key} data-help={help} title={note} onClick={run}>
      {label}
    </button>
  );
  const out: ReactNode[] = [];
  if (city.build === id) out.push(order(ORDER_TOKENS.cancel, english.t("ui/city/build-cancel", { item: nameOf(id) }), p.onCancelBuild));
  else if (info.now && city.build && state !== S.built) {
    if (at === 0) out.push(order(ORDER_TOKENS.build, english.t("ui/town/build-now"), p.onSwapBuild, english.t("ui/town/before", { item: nameOf(city.build) })));
    else if (at < 0 && !startsAtOnce(plan, city)) out.push(order(ORDER_TOKENS.build, english.t("ui/town/build-now"), () => p.onBuild(id), english.t("ui/town/in-place-of", { item: nameOf(city.build) })));
  }
  if (at > 0) {
    const next = [...queue];
    next.splice(at - 1, 0, next.splice(at, 1)[0]!);
    out.push(order(ORDER_TOKENS.earlier, english.t("ui/town/forward"), () => p.onQueue(next)));
  }
  if (state === S.built) {
    const gold = city.buildings.find((b) => b.id === id)?.sell ?? null;
    if (gold === null) return <p>{english.t("ui/city/sell-not")}</p>;
    out.push(order(ORDER_TOKENS.sell, english.t("ui/city/sell-button", { gold }), () => p.onSell(id), english.t("ui/town/sell-once"), helpButton(H.sell)));
  }
  return out.length > 0 ? <div className="town-orders">{out}</div> : null;
}

/** Nothing is in work, or an endless project that gives way, and nothing waits: an order starts at once. */
const startsAtOnce = (plan: TownPlan, city: CityView): boolean => plan.idle && (city.queue ?? []).length === 0;

/** What the row of an item does not say. */
function Detail({ p, plan, id }: ItemProps) {
  const info = plan.info(id)!;
  const why = plan.obstacle(id);
  return (
    <div className="town-detail" id={DETAIL_TOKENS[0]}>
      {why ? <p className="town-why">{obstacleText(why, p.race)}</p> : null}
      {info.ongoing ? null : (
        <p className="town-facts">
          <BuildEffects info={info} rest />
          <Fact text={english.t("ui/town/cost-title", { cost: info.cost })}>
            <b>{info.cost}</b>
            <SkinImage size={17} keys={resourceIconKeys(PRODUCTION_TOKENS[0])} />
          </Fact>
          <BuildUpkeep info={info} />
        </p>
      )}
      {info.unit ? <UnitNumbers card={info.unit} /> : null}
      {info.unit ? <UnitAbilities card={info.unit} /> : null}
      <Way plan={plan} id={id} race={p.race} />
      <Orders p={p} plan={plan} id={id} />
    </div>
  );
}

/** + puts the item and its missing steps into the queue. The button stays when it has done so, and the keyboard on it. */
function Add({ p, plan, id }: ItemProps) {
  const { city } = p;
  const state = plan.state(id);
  if (state === S.built || state === S.never) return null;
  const info = plan.info(id)!;
  const queue = (city.queue ?? []).map((q) => q.id);
  const ordered = state === S.work || state === S.queued || (info.ongoing && (city.build === id || queue.includes(id)));
  const fresh = plan.fresh(id);
  const label = ordered
    ? english.t("ui/town/due", { item: nameOf(id), done: english.t(state === S.work ? "ui/town/in-work-now" : "ui/town/in-queue") })
    : english.t("ui/town/add-label", { names: listed(fresh.map(nameOf), LIST_TOKENS.and) });
  const add = (): void => {
    if (fresh.length === 1 && info.now && startsAtOnce(plan, city)) p.onBuild(id);
    else p.onQueue(plan.queueWith(fresh));
  };
  return (
    <button type="button" className="town-add" data-order={ordered ? undefined : ORDER_TOKENS.queue} data-ordered={ordered ? "" : undefined} aria-disabled={ordered ? true : undefined} aria-label={label} title={label} onClick={ordered ? undefined : add}>
      {ordered ? (state === S.queued ? queue.indexOf(id) + 1 : TICK) : fresh.length > 1 ? `${GLYPHS.add}${fresh.length}` : GLYPHS.add}
    </button>
  );
}

/** "Clansfolk Spearmen" in a town of Clansfolk: the race stands on every unit there, and the town names it once. */
export function withoutRace(name: string, race: string): string {
  if (race && name.startsWith(`${race}-`)) return name.slice(race.length + 1);
  const words = name.split(" ");
  const at = words.findIndex((_, i) => i > 0 && race.startsWith(words.slice(0, i).join(" ")) && race.length - words.slice(0, i).join(" ").length <= 1);
  return at > 0 ? words.slice(at).join(" ") : name;
}

function Item({ p, plan, id, advised }: ItemProps & { advised: boolean }) {
  const info = plan.info(id)!;
  const open = p.pick === id;
  const state = plan.state(id);
  const name = nameOf(id);
  const short = info.unit ? withoutRace(name, p.race) : name;
  return (
    <li className="town-item" data-item={id} data-state={state} data-open={open ? "" : undefined}>
      <button type="button" className="town-row" data-build={id} data-help={info.unit ? helpUnit(id) : helpBuilding(id)} aria-expanded={open} aria-controls={open ? DETAIL_TOKENS[0] : undefined} onClick={() => p.onPick(open ? undefined : id)}>
        <BuildIcon id={id} unit={Boolean(info.unit)} size={38} />
        <strong>
          {short}
          {advised ? (
            <span className="town-advice" role="img" aria-label={english.t("ui/town/advice")} title={english.t("ui/town/advice")}>
              <Icon name="game" />
            </span>
          ) : null}
        </strong>
        <span className="town-effects">
          <BuildEffects info={info} />
        </span>
        {state === S.built || state === S.never ? null : <Time turns={plan.span(plan.fresh(id).length > 0 ? plan.fresh(id) : [id])} endless={info.ongoing} alone />}
      </button>
      <Add p={p} plan={plan} id={id} />
      {open ? <Detail p={p} plan={plan} id={id} /> : null}
    </li>
  );
}

/** Up and Down go through the list and stay in their column: on the items, or on their +. */
function walk(e: KeyboardEvent<HTMLElement>): void {
  const by = e.key === ARROW_TOKENS.down ? 1 : e.key === ARROW_TOKENS.up ? -1 : 0;
  if (by === 0) return;
  e.preventDefault();
  e.stopPropagation();
  const here = document.activeElement;
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(ITEM_SELECTOR));
  const at = items.findIndex((el) => el.contains(here));
  const next = items[at < 0 ? 0 : at + by];
  if (!next) return;
  const column = here?.closest(ADD_SELECTOR) ? next.querySelector<HTMLElement>(ADD_SELECTOR) : null;
  (column ?? next.querySelector<HTMLElement>(ROW_SELECTOR))?.focus();
}

export function TownBook(p: TownBookProps) {
  const { plan, pick } = p;
  const list = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState<readonly Part[]>(FOLDED);
  const info = pick === undefined ? undefined : plan?.info(pick);
  const part = plan && info ? partOf(plan, info) : undefined;
  // An item that is opened from the queue may stand in a part that is folded up.
  useLayoutEffect(() => {
    if (part) setFolded((old) => old.filter((each) => each !== part));
  }, [pick]);
  const row = (id: string): HTMLElement | null | undefined => list.current?.querySelector<HTMLElement>(`[data-item="${id}"]`);
  // What was pressed stays under the pointer when another item closes above it; then the open one comes into view as a whole.
  const held = useRef<{ id: string; top: number }>(undefined);
  const hidden = part !== undefined && folded.includes(part);
  useLayoutEffect(() => {
    if (hidden) return;
    const was = held.current;
    held.current = undefined;
    if (was && list.current) list.current.scrollTop += (row(was.id)?.getBoundingClientRect().top ?? was.top) - was.top;
    if (pick) row(pick)?.scrollIntoView?.({ block: SCROLL_TOKENS.near });
  }, [pick, hidden]);
  const show = (id: string | undefined): void => {
    const pressed = id ?? pick;
    const top = pressed === undefined ? undefined : row(pressed)?.getBoundingClientRect().top;
    if (pressed !== undefined && top !== undefined) held.current = { id: pressed, top };
    p.onPick(id);
  };
  // The keyboard goes on in the list.
  const ready = plan !== undefined;
  useEffect(() => {
    const el = (pick && row(pick)?.querySelector<HTMLElement>(ROW_SELECTOR)) || list.current?.querySelector<HTMLElement>(ROW_SELECTOR);
    el?.focus({ preventScroll: true });
  }, [ready]);
  const advice = plan ? adviceOf(plan, p.city) : [];
  const added = pick && plan && info && plan.state(pick) !== S.never ? plan.fresh(pick) : [];
  const inner = { ...p, onPick: show };
  return (
    <section className="town-book" id="town-book" aria-label={english.t("ui/town/book", { town: p.name })}>
      <div className="town-roller" aria-hidden="true" />
      <div className="town-sheet">
        <button type="button" className="town-square town-close" aria-label={english.t("ui/button/close")} title={english.t("ui/button/close")} aria-keyshortcuts={p.closeKey ? keys.city.ok : undefined} onClick={p.onClose}>
          {GLYPHS.close}
        </button>
        {plan ? (
          <>
            <TownHead city={p.city} plan={plan} added={added} onQueue={p.onQueue} onBuy={p.onBuy} onCancelBuild={p.onCancelBuild} onOpen={p.onPick} />
            <div className="town-list town-fade" id={keys.tokens.cityBuilds} ref={list} onKeyDown={walk}>
              {PARTS.map((each) => {
                const ids = itemsOf(plan, each);
                if (ids.length === 0) return null;
                const shut = folded.includes(each);
                return (
                  <Fragment key={each}>
                    <h3>
                      <button type="button" className="town-part" data-part={each} aria-expanded={!shut} onClick={() => setFolded(shut ? folded.filter((other) => other !== each) : [...folded, each])}>
                        {english.t(PART_LABELS[each])}
                        {shut ? <span aria-hidden="true">{ids.map((id) => <BuildIcon key={id} id={id} unit={Boolean(plan.info(id)?.unit)} size={26} />)}</span> : null}
                      </button>
                    </h3>
                    {shut ? null : <ul>{ids.map((id) => <Item key={id} p={inner} plan={plan} id={id} advised={advice.includes(id)} />)}</ul>}
                  </Fragment>
                );
              })}
            </div>
          </>
        ) : (
          <p>{english.t("ui/cities/loading")}</p>
        )}
      </div>
      <div className="town-roller town-roller-foot" aria-hidden="true" />
    </section>
  );
}
const SCROLL_TOKENS = { near: "nearest" } as const;
const ITEM_SELECTOR = ".town-item";
const ROW_SELECTOR = ".town-row";
const ADD_SELECTOR = ".town-add";
