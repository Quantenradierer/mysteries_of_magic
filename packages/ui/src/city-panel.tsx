// The city panel (T-044a, design; the scroll window since 2026-12-27): the one window of a town. `CityPanelView` puts the
// small scroll (`town-scroll.tsx`) into the main screen's side scroll and the building list (`town-book.tsx`) beside it, with
// the small windows over both; `mountCityPanel` sends the commands and fetches what the core knows of the town.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { freshRoot } from "./fresh-root";
import { builders, type CityBuildInfo, type CityView, type Command, type Explanation, type SessionReply } from "client-sdk";
import { english, labelText } from "i18n";
import { cityLabel, rememberCityName } from "./city-names";
import { CITY_NAME_MAX } from "./city-naming";
import { cityBuild, cityBuy, cityCancelBuild, cityFarmers, cityQueue, citySell, citySwapBuild, enchantmentCancel } from "./city-orders";
import { ConfirmDialog } from "./confirm-dialog";
import { nameOf } from "./content-names";
import { ExplainTable, formatFixed, stepLabel } from "./explain-table";
import { bindHotkeys } from "./hotkeys";
import { replyText } from "./reasons";
import screenKeys from "./screen-hotkeys.json";
import { SubDialog, SubLayer } from "./sub-dialog";
import { TownBook } from "./town-book";
import { TownLand, type Project } from "./town-land";
import { townPlan } from "./town-plan";
import { TownScroll, type TownNumber, type TownOrders } from "./town-scroll";
import { useLocale } from "./use-locale";
import { ensureWizardName, wizardRace } from "./wizard-names";

export { formatFixed };

/** The stats the panel explains (mysteries-rules-core: city 203 to 205, economy 206 and 208, rebels 209, magic 244 and 245). */
export const CITY_STATS = { limit: 204, food: 203, growth: 205, production: 206, gold: 208, rebels: 209, power: 244, research: 245 } as const;

const TONE_TOKENS = ["bad"] as const;
const KIND_TOKENS = { food: "food", production: "production", gold: "gold", power: "power", research: "research", rebels: "unrest" } as const;
const SUB_TOKENS = ["city-explain"] as const;

/** What the population does, in words (UX-08), with whether it is good news. */
export function growthLine(city: CityView): { text?: string; tone?: (typeof TONE_TOKENS)[number] } {
  const turns = city.growth_turns;
  switch (city.growth_state) {
    case "grows":
      return { text: turns === undefined || turns <= 1 ? english.t("ui/city/grows-next") : english.t("ui/city/grows-in", { count: turns }) };
    case "full":
      // "16 of 16 citizens" says it already.
      return {};
    case "starves":
      return {
        text: turns === undefined || turns <= 1 ? english.t("ui/city/grow-starves-next") : english.t("ui/city/grow-starves", { count: turns }),
        tone: TONE_TOKENS[0],
      };
    default:
      return { text: english.t("ui/city/grow-still") };
  }
}

/** Why the rebels rebel: the parts of the core's sum, largest first ("Tax unrest +2, Garrison relief -1"). */
export function unrestReasons(explanation: Explanation | undefined): string | undefined {
  if (!explanation) return undefined;
  const parts = explanation.steps
    .filter((step) => step.op === "Add" && Number(step.operand) !== 0)
    .sort((x, y) => Math.abs(Number(y.operand)) - Math.abs(Number(x.operand)))
    .map((step) => {
      const amount = formatFixed(step.operand, explanation.scale);
      return english.t("ui/city/unrest-reason", { label: stepLabel(step), amount: Number(step.operand) > 0 ? `+${amount}` : amount });
    });
  return parts.length > 0 ? parts.join(", ") : undefined;
}

/** The popover: the explanation of one stat, or why it could not be given. */
export interface Popover {
  label: string;
  explanation?: Explanation;
  error?: string;
}

/** What the window shows: the town and what later answers of the core fill in. */
interface CityPanelState {
  city: CityView;
  /** What each building, unit and project does and needs. */
  builds?: readonly CityBuildInfo[];
  /** Why the city's rebels rebel. */
  unrest?: Explanation;
  /** The reply to the last command, already a message. */
  message?: string;
  popover?: Popover;
  /** Incremented when a caller asks to open the build list (`TownBook`) alongside the town. */
  openBook?: number;
}

export interface CityPanelProps extends CityPanelState, TownOrders {
  /** Where a tile of the live map is on the page; the town's land is drawn there. */
  project?: Project;
  onRename(name: string): void;
  /** Sells one building. */
  onSell(building: string): void;
  /** Ends one of the seat's own enchantments on the city. */
  onCancel(enchantment: number): void;
  /** Closes the explanation. */
  onCloseExplain(): void;
  onClose(): void;
}

/** The same beside the number of citizens, short: "(+1 in 20 turns)". A full town needs no word. */
export function changeText(city: CityView): string | undefined {
  if (city.growth_state === "full") return undefined;
  if (city.growth_state !== "grows" && city.growth_state !== "starves") return english.t("ui/town/change-none");
  const change = signed(city.growth_state === "grows" ? 1 : -1);
  const turns = city.growth_turns;
  return turns === undefined || turns <= 1 ? english.t("ui/town/change-next", { change }) : english.t("ui/town/change-in", { change, count: turns });
}

const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));

/** The town's numbers: population and growth, then the six of the grid. */
function numbersOf(city: CityView, unrest: Explanation | undefined): TownNumber[] {
  const growth = growthLine(city);
  const number = (stat: number, key: string, value: string, more: Partial<TownNumber> = {}): TownNumber => ({ stat, key, label: labelText(key), value, ...more });
  const max = city.max_pop ?? city.population;
  const rebels = city.rebels === 0 ? english.t("ui/city/unrest-none") : (unrestReasons(unrest) ?? (city.rebels === 1 ? english.t("ui/city/unrest-one") : english.t("ui/city/unrest-some", { count: city.rebels })));
  return [
    number(CITY_STATS.limit, LABELS.population, english.t("ui/town/citizens", { now: city.population, max }), { note: max > city.population ? english.t("ui/city/pop-room", { count: max - city.population }) : undefined }),
    number(CITY_STATS.growth, LABELS.growth, signed(city.growth), { note: growth.text, bad: growth.tone !== undefined }),
    number(CITY_STATS.food, LABELS.food, signed(city.food), { kind: KIND_TOKENS.food, bad: city.food < 0 }),
    number(CITY_STATS.production, LABELS.production, signed(city.production), { kind: KIND_TOKENS.production }),
    number(CITY_STATS.gold, LABELS.gold, signed(city.gold), { kind: KIND_TOKENS.gold, bad: city.gold < 0 }),
    number(CITY_STATS.power, LABELS.power, signed(city.power ?? 0), { kind: KIND_TOKENS.power }),
    number(CITY_STATS.research, LABELS.research, signed(city.research ?? 0), { kind: KIND_TOKENS.research }),
    number(CITY_STATS.rebels, LABELS.unrest, String(city.rebels), { kind: KIND_TOKENS.rebels, note: rebels, bad: city.rebels > 0 }),
  ];
}
const LABELS = {
  population: "ui/city/pop-label",
  growth: "ui/city/growth",
  food: "ui/city/food",
  production: "ui/city/production",
  gold: "ui/city/gold",
  power: "ui/city/power",
  research: "ui/city/research",
  unrest: "ui/city/unrest",
} as const;

/** The town's name; a press on the seat's own renames it. */
function Name({ name, onRename, onEditing }: { name: string; onRename?(name: string): void; onEditing(on: boolean): void }) {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const edit = (next: string | undefined): void => {
    setDraft(next);
    onEditing(next !== undefined);
  };
  if (!onRename) return <h2>{name}</h2>;
  if (draft === undefined) {
    return (
      <h2>
        <button type="button" className="town-rename" aria-label={english.t("ui/town/rename", { name })} title={english.t("ui/city/rename")} onClick={() => edit(name)}>
          {name}
        </button>
      </h2>
    );
  }
  return (
    <form
      className="town-rename-form"
      onSubmit={(e) => {
        e.preventDefault();
        const next = draft.trim().slice(0, CITY_NAME_MAX);
        edit(undefined);
        if (next && next !== name) onRename(next);
      }}
    >
      <input
        type="text"
        aria-label={english.t("ui/city/rename")}
        value={draft}
        maxLength={CITY_NAME_MAX}
        autoFocus
        onChange={(e) => setDraft(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key !== screenKeys.esc) return;
          e.stopPropagation();
          edit(undefined);
        }}
      />
      <button type="submit">{english.t("ui/city/rename-save")}</button>
    </form>
  );
}

const SIDE_TOKENS = { side: ".sidebar", body: ".sidebar .scroll-body", foot: ".sidebar .turn-foot", townDock: "#town-dock" } as const;
const UNITS_TOKENS = { sheet: ".phone-stack-sheet" } as const;
const DOCK_TOKENS = { below: "below" } as const;

/**
 * Where the main screen's side scroll docks the town: inside `#town-dock` in `.sidebar .scroll-body`,
 * so the town and the unit list share one scroll. On a phone (no side scroll), returns sheet height only.
 */
function useDock(): { place?: string; dockHost?: HTMLElement; style: CSSProperties } | undefined {
  const [dock, setDock] = useState<{ place?: string; style: Record<string, string> } | undefined>(undefined);
  const [dockHost, setDockHost] = useState<HTMLElement | undefined>(undefined);
  useLayoutEffect(() => {
    const measure = (): void => {
      const [side, body, foot] = [SIDE_TOKENS.side, SIDE_TOKENS.body, SIDE_TOKENS.foot].map((s) => document.querySelector(s)?.getBoundingClientRect());
      if (!side || !body || !foot || side.width === 0) {
        setDockHost(undefined);
        const sheet = document.querySelector(UNITS_TOKENS.sheet)?.getBoundingClientRect();
        const next = sheet && sheet.height > 0 ? { style: { "--sheet": Math.round(innerHeight - sheet.top) + UNIT_TOKENS[0] } } : undefined;
        return setDock((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
      }
      const host = document.querySelector<HTMLElement>(SIDE_TOKENS.townDock) ?? undefined;
      setDockHost(host);
      // The page's scale (settings) applies to what is set here once more.
      const scale = Number(getComputedStyle(document.body).zoom) || 1;
      const px = (n: number): string => Math.round(n / scale) + UNIT_TOKENS[0];
      const next = {
        place: DOCK_TOKENS.below,
        style: { "--dock-side": px(side.left), "--dock-top": px(side.top), "--dock-bottom": px(side.bottom) },
      };
      setDock((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    measure();
    if (typeof ResizeObserver === UNDEFINED_TOKENS[0]) return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(document.body);
    for (const selector of [SIDE_TOKENS.side, SIDE_TOKENS.body, SIDE_TOKENS.foot]) {
      const el = document.querySelector(selector);
      if (el) watch.observe(el);
    }
    const screen = document.querySelector(SIDE_TOKENS.body) ?? document.querySelector(UNITS_TOKENS.sheet)?.parentElement;
    const changes = new MutationObserver(() => {
      const sheet = document.querySelector(UNITS_TOKENS.sheet);
      if (sheet) watch.observe(sheet);
      measure();
    });
    if (screen) changes.observe(screen, { childList: true });
    const sheet = document.querySelector(UNITS_TOKENS.sheet);
    if (sheet) watch.observe(sheet);
    return () => {
      watch.disconnect();
      changes.disconnect();
    };
  }, []);
  if (!dock) return undefined;
  return { place: dock.place, dockHost, style: dock.style as CSSProperties };
}
const UNDEFINED_TOKENS = ["undefined"] as const;
const UNIT_TOKENS = ["px"] as const;

const OPENER_SELECTOR = ".town-work-item, .town-go";
const SCROLL_SELECTOR = ".town-scroll";
const KEYBOARD_SELECTOR = ":focus-visible";

type Question = { sell: string } | { spell: number; record: string };

/** The window of a town as markup. Pure but for its open page: props in, elements out. */
export function CityPanelView(p: CityPanelProps) {
  useLocale();
  const { city } = p;
  const [question, setQuestion] = useState<Question | undefined>(undefined);
  const [book, setBook] = useState<{ pick?: string } | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const dock = useDock();
  const plan = useMemo(() => townPlan(city, p.builds ?? []), [city, p.builds]);
  // The next town keeps the list open, not the item in it.
  useEffect(() => {
    setQuestion(undefined);
    setBook((open) => (open ? {} : undefined));
  }, [city.id]);
  useEffect(() => {
    if (p.openBook) setBook((open) => open ?? {});
  }, [p.openBook]);
  rememberCityName(city.id, city.name);
  const name = cityLabel(city.id);
  const race = city.race ?? (city.owner !== null ? wizardRace(city.owner) : undefined);
  const raceName = race ? nameOf(race) : "";
  const builds = city.mine && !city.outpost;
  // Who opened the book by keyboard goes on where it was opened. A pointer leaves the keys to the map, where Space ends the turn.
  const root = useRef<HTMLElement>(null);
  const byKeys = useRef(false);
  useEffect(() => {
    if (book || !byKeys.current) return;
    byKeys.current = false;
    root.current?.querySelector<HTMLElement>(OPENER_SELECTOR)?.focus({ preventScroll: true });
  }, [book]);
  const free = !question && !p.popover && !editing;
  const owner = city.mine ? undefined : ownerText(city);
  const scrollView = (
    <TownScroll
      {...p}
      heading={<Name key={city.id} name={name} onRename={city.mine ? p.onRename : undefined} onEditing={setEditing} />}
      subline={owner ?? raceName}
      growth={changeText(city)}
      numbers={builds ? numbersOf(city, p.unrest) : []}
      keysFree={free}
      closeKey={free && !book}
      bookOpen={book !== undefined}
      docked={dock?.place !== undefined}
      onOpenBook={() => {
        byKeys.current = document.querySelector(SCROLL_SELECTOR)?.querySelector(KEYBOARD_SELECTOR) != null;
        setBook({});
      }}
      onCancelSpell={(spell, record) => setQuestion({ spell, record })}
    />
  );
  return (
    <section ref={root} role="dialog" aria-label={english.t("ui/heading/city")} id={screenKeys.tokens.cityModal} className="town" data-panel="" data-docked={dock?.place} style={dock?.style}>
      {p.project && dock?.place && city.mine && !book ? <TownLand x={city.x} y={city.y} squares={city.catchment} project={p.project} /> : null}
      {dock?.dockHost ? createPortal(scrollView, dock.dockHost) : scrollView}
      {builds && book ? (
        <TownBook
          {...p}
          name={name}
          race={raceName}
          plan={p.builds ? plan : undefined}
          pick={book.pick}
          onPick={(item) => setBook({ pick: item })}
          closeKey={free}
          onSell={(building) => setQuestion({ sell: building })}
          onClose={() => setBook(undefined)}
        />
      ) : null}
      {p.message ? (
        <p id="city-message" role="status">
          {p.message}
        </p>
      ) : null}
      {question ? (
        <SubLayer>
          <ConfirmDialog
            kind={"sell" in question ? screenKeys.tokens.sell : screenKeys.tokens.cancelEnchantment}
            prompt={"sell" in question ? english.t("ui/confirm/sell", { name: nameOf(question.sell) }) : english.t("ui/confirm/cancel-enchantment", { name: nameOf(question.record) })}
            onConfirm={() => {
              setQuestion(undefined);
              if ("sell" in question) p.onSell(question.sell);
              else p.onCancel(question.spell);
            }}
            onCancel={() => setQuestion(undefined)}
          />
        </SubLayer>
      ) : null}
      {p.popover ? <Explained popover={p.popover} onClose={p.onCloseExplain} /> : null}
    </section>
  );
}

/** Who owns the city, in words, where it is not the seat. */
function ownerText(city: CityView): string {
  if (city.owner === null) return english.t("ui/city/owner-neutral");
  return english.t("ui/city/owner-wizard", { wizard: ensureWizardName(city.owner) });
}

/** How one number of the city adds up: its table, or why there is none. */
function Explained({ popover, onClose }: { popover: Popover; onClose(): void }) {
  return (
    <SubDialog kind={SUB_TOKENS[0]} title={labelText(popover.label)} onClose={onClose}>
      {popover.explanation ? <ExplainTable explanation={popover.explanation} /> : <p>{english.t("ui/explain/unavailable", { reason: popover.error ?? "" })}</p>}
    </SubDialog>
  );
}

/** What the page lets the panel ask and open; each is optional, and the panel shows less without it. */
export interface CityPanelHooks extends Pick<TownOrders, "onPrev" | "onNext">, Pick<CityPanelProps, "project"> {
  /** What each building, unit and project does and needs (UX-08). */
  builds?(city: number): Promise<CityBuildInfo[] | null>;
  /** The window opened on a town of the seat: bring it to the middle of the map. */
  onLand?(city: CityView): void;
  /** The player closed the window directly (with × or Escape). */
  onClose?(city: CityView): void;
}

export interface MountedCityPanel {
  /** Takes the city the page has now, or none. `open` opens the window; without it, it stays as it is. */
  update(city: CityView | null, open?: boolean): void;
  /** Opens the window for the current city. */
  open(): void;
  /** Opens the build list ("TownBook") for the current city when the window is open. */
  openBook(): void;
  close(): void;
  isOpen(): boolean;
  /** Stops listening for hotkeys. */
  dispose(): void;
}

/**
 * Mounts the panel in `host`. `send` submits a command for the seat; `explain` gives the explanation
 * of one stat of the panel's city, or rejects with the reason.
 */
export function mountCityPanel(
  host: HTMLElement,
  send: (cmd: Command) => Promise<SessionReply>,
  explain: (stat: number) => Promise<Explanation>,
  hooks?: CityPanelHooks,
): MountedCityPanel {
  const root = freshRoot(host);
  const unbind = bindHotkeys(host);
  let state: CityPanelState | undefined;
  let open = false;
  let openBookSeq = 0;
  // Brings the town into view once per opening, not on every refresh: the player may scroll away.
  let landed: number | undefined;

  const draw = (): void => {
    if (!open || !state) {
      landed = undefined;
      root.render(null);
      return;
    }
    const { city } = state;
    if (city.mine && landed !== city.id) {
      landed = city.id;
      hooks?.onLand?.(city);
    }
    root.render(
      <CityPanelView
        {...state}
        project={hooks?.project}
        onRename={(name) => {
          rememberCityName(city.id, name);
          void run((id) => builders.CityRename({ city: id, name }));
        }}
        onPrev={hooks?.onPrev}
        onNext={hooks?.onNext}
        onBuild={(item) => void run((id) => cityBuild(id, item))}
        onCancelBuild={() => void run(cityCancelBuild)}
        onSwapBuild={() => void run(citySwapBuild)}
        onQueue={(items) => void run((id) => cityQueue(id, items))}
        onFarmers={(count) => void run((id) => cityFarmers(id, count))}
        onSell={(building) => void run((id) => citySell(id, building), english.t("ui/city/sold", { item: nameOf(building) }))}
        onCancel={(id) => void run(() => enchantmentCancel(id))}
        onBuy={() => void run(cityBuy)}
        onExplain={(stat, label) => void show(stat, label)}
        onCloseExplain={() => patch({ popover: undefined })}
        onClose={() => {
          close();
          hooks?.onClose?.(city);
        }}
      />,
    );
  };
  const patch = (more: Partial<CityPanelState>): void => {
    if (!state) return;
    state = { ...state, ...more };
    draw();
  };
  const close = (): void => {
    open = false;
    patch({ popover: undefined, message: undefined, openBook: undefined });
    draw();
  };

  // Sends one of the city's commands. What it did shows in the window itself; only what it cannot show, or a refusal, needs
  // words (B-12).
  const run = async (make: (city: number) => Command, done?: string): Promise<void> => {
    const at = state?.city.id;
    if (at === undefined) return;
    let message: string | undefined;
    try {
      const reply = await send(make(at));
      message = reply.t === "Ok" ? done : replyText(reply, { min: state?.city.farmers_min ?? 0 });
    } catch (err) {
      message = english.t("ui/status/refused", { reason: String(err) });
    }
    if (state?.city.id === at) patch({ message });
  };

  // The reasons come after the city itself: the window opens at once and fills in.
  let asked = 0;
  const load = (): void => {
    const city = state?.city;
    if (!open || !city?.mine) return;
    const token = (asked += 1);
    const fill = <T,>(answer: Promise<T | null> | undefined, put: (value: T | undefined) => Partial<CityPanelState>): void => {
      void answer?.then(
        (value) => {
          if (token === asked && state?.city.id === city.id) patch(put(value ?? undefined));
        },
        () => undefined,
      );
    };
    if (city.outpost) return;
    fill(hooks?.builds?.(city.id), (builds) => ({ builds }));
    if (city.rebels > 0) fill(explain(CITY_STATS.rebels), (unrest) => ({ unrest }));
  };

  const show = async (stat: number, label: string): Promise<void> => {
    let popover: Popover;
    try {
      popover = { label, explanation: await explain(stat) };
    } catch (err) {
      popover = { label, error: String(err) };
    }
    patch({ popover });
  };

  return {
    update(city, opens) {
      open = city !== null && (opens ?? open);
      // Another city starts clean; the same one keeps what it shows until the new answers are in.
      state = city === null ? undefined : city.id === state?.city.id ? { ...state, city, popover: undefined } : { city };
      draw();
      load();
    },
    open() {
      open = state !== undefined;
      draw();
      load();
    },
    openBook() {
      if (!open || !state) return;
      openBookSeq += 1;
      patch({ openBook: openBookSeq });
    },
    close,
    isOpen: () => open,
    dispose: unbind,
  };
}
