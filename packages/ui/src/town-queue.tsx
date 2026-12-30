// The head of the building list: what the town makes, with Buy, and in one strip what follows it. Drag an item to another place,
// or move it with the arrow keys; the cross takes it out, together with what cannot follow without it.
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import type { CityView } from "client-sdk";
import { english } from "i18n";
import { BuildIcon } from "./build-picker";
import { isUnitBuild, turnsText } from "./build-reasons";
import { nameOf } from "./content-names";
import { HELP_IDS as H, helpBuilding, helpButton, helpUnit } from "./help";
import { Icon, TURN_ICON } from "./icon";
import { SkinImage, resourceIconKeys } from "./skin-image";
import type { TownPlan } from "./town-plan";
import { GLYPHS, type TownOrders } from "./town-scroll";

export const ARROW_TOKENS = { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" } as const;
const DROP_TOKENS = { before: "before", after: "after" } as const;
const GOLD_TOKENS = ["gold"] as const;
const MIME_TOKENS = ["text"] as const;
const LAST_SELECTOR = "li:last-child";
const CHIP_SELECTOR = ".town-chip";

/** "done in 8 turns", or that nothing is produced. */
export const doneText = (turns: number | null | undefined): string =>
  turns === undefined || turns === null ? english.t("ui/city/turn-never") : turns === 1 ? english.t("ui/town/done-one") : english.t("ui/town/done", { count: turns });

/** A number of turns with the hourglass: until it is done, or what it takes `alone`. A project has no end. */
export function Time({ turns, endless = false, alone = false }: { turns: number | null | undefined; endless?: boolean; alone?: boolean }) {
  const text = endless ? english.t("ui/town/never-ends") : alone ? turnsText({ turns: turns ?? null, ongoing: false }) : doneText(turns);
  return (
    <em className="town-time" title={text}>
      <span aria-hidden="true">{endless ? ENDLESS : (turns ?? GLYPHS.none)}</span>
      {endless ? null : <Icon name={TURN_ICON} />}
      <span className="visually-hidden">{text}</span>
    </em>
  );
}
const ENDLESS = "\u221e";

interface HeadProps extends Pick<TownOrders, "onQueue" | "onBuy" | "onCancelBuild"> {
  city: CityView;
  plan: TownPlan;
  /** What an order for the item that is open would add. */
  added: readonly string[];
  /** Shows an item in the list. */
  onOpen(item: string): void;
  children?: ReactNode;
}

function Making({ p }: { p: HeadProps }) {
  const { city } = p;
  const item = city.build;
  if (!item) return <div className="town-now" data-idle="" />;
  const paid = !city.ongoing && city.build_cost > 0 && city.reserve >= city.build_cost;
  const poor = city.buy !== null && city.treasury !== undefined && city.treasury < city.buy;
  return (
    <div className="town-now">
      <button type="button" className="town-now-item" data-making={item} title={english.t("ui/city/build-info", { item: nameOf(item) })} onClick={() => p.onOpen(item)}>
        <BuildIcon id={item} unit={isUnitBuild(item)} size={56} />
        <strong>{nameOf(item)}</strong>
        {city.ongoing ? null : (
          <span className="town-bar" title={english.t("ui/city/progress", { item: nameOf(item), reserve: city.reserve, cost: city.build_cost })}>
            <i style={{ width: `${city.build_cost > 0 ? Math.min(100, (city.reserve / city.build_cost) * 100) : 0}%` }} />
          </span>
        )}
        <Time turns={paid ? 1 : city.turns} endless={city.ongoing} />
      </button>
      <button
        type="button"
        className="town-remove"
        aria-label={english.t("ui/city/build-cancel", { item: nameOf(item) })}
        title={english.t("ui/city/build-cancel", { item: nameOf(item) })}
        onClick={p.onCancelBuild}
      >
        {GLYPHS.close}
      </button>
      {city.buy !== null && !paid && !city.ongoing ? (
        <button
          type="button"
          className="town-pay"
          disabled={poor}
          title={poor ? english.t("ui/city/buy-insufficient", { need: city.buy, have: city.treasury! }) : english.t("ui/city/buy", { price: city.buy })}
          aria-label={english.t("ui/city/buy", { price: city.buy })}
          data-help={helpButton(H.buy)}
          onClick={p.onBuy}
        >
          <SkinImage size={18} keys={resourceIconKeys(GOLD_TOKENS[0])} />
          {city.buy}
        </button>
      ) : null}
    </div>
  );
}

function Queue({ p }: { p: HeadProps }) {
  const { city, plan } = p;
  const queue = city.queue ?? [];
  const ids = queue.map((q) => q.id);
  const [from, setFrom] = useState<number | undefined>(undefined);
  const [over, setOver] = useState<number | undefined>(undefined);
  const list = useRef<HTMLOListElement>(null);
  const added = p.added.join();
  // What is new stands at the end; it comes into view.
  const count = useRef(ids.length);
  useEffect(() => {
    const more = ids.length > count.current;
    count.current = ids.length;
    if (more || added) list.current?.querySelector(LAST_SELECTOR)?.scrollIntoView?.({ block: SCROLL_TOKENS.near, inline: SCROLL_TOKENS.near });
  }, [ids.length, added]);
  // The keyboard goes on with what took the place of the item that is gone.
  const gone = useRef<number>(undefined);
  useEffect(() => {
    const at = gone.current;
    gone.current = undefined;
    if (at === undefined || (document.activeElement && document.activeElement !== document.body)) return;
    const chips = list.current?.querySelectorAll<HTMLElement>(CHIP_SELECTOR);
    chips?.[Math.min(at, chips.length - 1)]?.focus();
  }, [ids.join()]);
  const dropped = (): void => {
    setFrom(undefined);
    setOver(undefined);
  };
  const move = (a: number, b: number): void => {
    if (b < 0 || b >= ids.length) return;
    const next = [...ids];
    next.splice(b, 0, next.splice(a, 1)[0]!);
    p.onQueue(next);
  };
  // The new steps go before an endless project, which is always the last.
  const tail = queue.length > 0 && queue[queue.length - 1]!.ongoing && !plan.info(p.added[p.added.length - 1] ?? "")?.ongoing ? 1 : 0;
  const rows = queue.map((q, i) => {
    const text = english.t("ui/town/due", { item: nameOf(q.id), done: q.ongoing ? english.t("ui/town/never-ends") : doneText(q.turns) });
    // The key follows the item, not its place, so the keyboard stays on what it moves.
    const nth = ids.slice(0, i).filter((id) => id === q.id).length;
    return (
      <li
        key={`${q.id}#${nth}`}
        data-queued={q.id}
        data-help={isUnitBuild(q.id) ? helpUnit(q.id) : helpBuilding(q.id)}
        draggable
        data-dragged={from === i ? "" : undefined}
        data-drop={from !== undefined && from !== i && over === i ? (from < i ? DROP_TOKENS.after : DROP_TOKENS.before) : undefined}
        onDragStart={(e: DragEvent) => {
          // Firefox drags nothing without data.
          e.dataTransfer?.setData(MIME_TOKENS[0], nameOf(q.id));
          setFrom(i);
        }}
        onDragEnd={dropped}
        onDragOver={(e: DragEvent) => {
          e.preventDefault();
          setOver(i);
        }}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          if (from !== undefined && from !== i) move(from, i);
          dropped();
        }}
      >
        <button
          type="button"
          className="town-chip"
          title={text}
          aria-label={text}
          onClick={() => p.onOpen(q.id)}
          onKeyDown={(e: KeyboardEvent) => {
            const step = e.key === ARROW_TOKENS.left ? -1 : e.key === ARROW_TOKENS.right ? 1 : 0;
            if (step === 0) return;
            e.preventDefault();
            e.stopPropagation();
            move(i, i + step);
          }}
        >
          <BuildIcon id={q.id} unit={isUnitBuild(q.id)} size={38} />
          <Time turns={q.turns} endless={q.ongoing} />
        </button>
        <button
          type="button"
          className="town-remove"
          aria-label={english.t("ui/city/queue-remove", { item: nameOf(q.id) })}
          title={english.t("ui/city/queue-remove", { item: nameOf(q.id) })}
          onClick={() => {
            gone.current = i;
            p.onQueue(plan.without(ids, i));
          }}
        >
          {GLYPHS.close}
        </button>
      </li>
    );
  });
  const news = p.added.map((id, i) => (
    <li key={`+${id}`} data-new={id} title={nameOf(id)}>
      <BuildIcon id={id} unit={isUnitBuild(id)} size={38} />
      <Time turns={plan.after(p.added.slice(0, i + 1))} endless={plan.info(id)?.ongoing} />
    </li>
  ));
  return (
    <ol
      id="city-queue"
      className="town-strip"
      ref={list}
      aria-label={english.t("ui/city/queue")}
      onWheel={(e) => {
        if (e.deltaX === 0) e.currentTarget.scrollLeft += e.deltaY;
      }}
    >
      {rows.slice(0, rows.length - tail)}
      {news}
      {rows.slice(rows.length - tail)}
    </ol>
  );
}
const SCROLL_TOKENS = { near: "nearest" } as const;

/** Both parts keep their height when they are empty, so that an order moves no row of the list below. */
export function TownHead(p: HeadProps) {
  return (
    <header className="town-head">
      <Making p={p} />
      {p.children}
      <Queue p={p} />
    </header>
  );
}
