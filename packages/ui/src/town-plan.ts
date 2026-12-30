// What a town can build and how it gets there: the state of every item, the steps that are still missing, and when each would
// be done. The core says what an item needs and what keeps it out of the town for good (`CityBuildInfo`); this only follows it.
import type { BuildBar, CityBuildInfo, CityView } from "client-sdk";

export const STATE_TOKENS = { built: "built", work: "work", queued: "queued", now: "now", later: "later", far: "far", never: "never" } as const;
export const GROUP_TOKENS = { ready: "ready", blocked: "blocked", built: "built", never: "never" } as const;
type BuildGroup = (typeof GROUP_TOKENS)[keyof typeof GROUP_TOKENS];
type BuildState = (typeof STATE_TOKENS)[keyof typeof STATE_TOKENS];

/** Why an item can never stand here, and the building it needs that is the reason, if it is not the item itself. */
export interface Obstacle {
  bar: BuildBar;
  via?: string;
}

export interface TownPlan {
  infos: readonly CityBuildInfo[];
  /** Nothing is in work, or an endless project that gives way: what is ordered next starts at once. */
  idle: boolean;
  info(id: string): CityBuildInfo | undefined;
  state(id: string): BuildState;
  obstacle(id: string): Obstacle | undefined;
  /** Every step to the item that does not stand yet, in building order, the item last. */
  chain(id: string): string[];
  /** The steps of `chain` that nobody ordered yet. */
  fresh(id: string): string[];
  /** How far an item is by what stands in the town, whatever is ordered. */
  group(id: string): BuildGroup;
  /** What needs the item and can stand here. */
  opens(id: string): string[];
  /** Turns for `items` alone; none without production. */
  span(items: readonly string[]): number | undefined;
  /** Turns until all of `items` are done when they follow the queue; none without production. */
  after(items: readonly string[]): number | undefined;
  /** Turns until an item that is in work or in the queue is done. */
  due(id: string): number | undefined;
  /** The whole queue with `items` at its end. An endless project stays last. */
  queueWith(items: readonly string[]): string[];
  /** The queue without the item at `at`, and without what cannot follow any more. */
  without(ids: readonly string[], at: number): string[];
}

export function townPlan(city: CityView, infos: readonly CityBuildInfo[]): TownPlan {
  const byId = new Map(infos.map((i) => [i.id, i]));
  const built = new Set(city.buildings.map((b) => b.id));
  const queue = city.queue ?? [];
  const once = (id: string): boolean => !byId.get(id)?.unit;
  const inWork = (id: string): boolean => city.build === id && once(id);
  const place = (id: string): boolean => once(id) && queue.some((q) => q.id === id);
  const ordered = (id: string): boolean => inWork(id) || place(id);
  const needs = (id: string): readonly string[] => byId.get(id)?.needs ?? [];
  const cost = (id: string): number => byId.get(id)?.cost ?? 0;
  const idle = city.build === null || Boolean(city.ongoing);
  const finite = queue.filter((q) => !q.ongoing).map((q) => q.id);
  const open = (idle ? 0 : city.build_cost) - city.reserve + finite.reduce((sum, id) => sum + cost(id), 0);
  const turnsFor = (amount: number): number | undefined => (city.production > 0 ? Math.max(1, Math.ceil(amount / city.production)) : undefined);

  const obstacle = (id: string): Obstacle | undefined => {
    if (built.has(id) || ordered(id)) return undefined;
    const bar = byId.get(id)?.barred;
    if (bar) return { bar };
    for (const need of needs(id)) {
      const behind = obstacle(need);
      if (behind) return { bar: behind.bar, via: behind.via ?? need };
    }
    return undefined;
  };
  const chain = (id: string, out: string[] = []): string[] => {
    for (const need of needs(id)) if (!built.has(need)) chain(need, out);
    if (!out.includes(id)) out.push(id);
    return out;
  };
  /** Whether what `id` needs stands when its turn comes, after `before`. */
  const follows = (id: string, before: readonly string[]): boolean => needs(id).every((need) => built.has(need) || inWork(need) || before.includes(need));
  return {
    infos,
    idle,
    info: (id) => byId.get(id),
    obstacle,
    chain,
    group(id) {
      if (built.has(id)) return GROUP_TOKENS.built;
      if (obstacle(id)) return GROUP_TOKENS.never;
      return needs(id).every((need) => built.has(need)) ? GROUP_TOKENS.ready : GROUP_TOKENS.blocked;
    },
    state(id) {
      if (built.has(id)) return STATE_TOKENS.built;
      if (inWork(id)) return STATE_TOKENS.work;
      if (place(id)) return STATE_TOKENS.queued;
      if (obstacle(id)) return STATE_TOKENS.never;
      if (byId.get(id)?.now) return STATE_TOKENS.now;
      return needs(id).every((need) => built.has(need) || ordered(need)) ? STATE_TOKENS.later : STATE_TOKENS.far;
    },
    fresh: (id) => chain(id).filter((step) => !ordered(step) && !built.has(step)),
    opens: (id) => infos.filter((i) => i.needs.includes(id) && !obstacle(i.id)).map((i) => i.id),
    span: (items) => turnsFor(items.reduce((sum, id) => sum + cost(id), 0)),
    after: (items) => turnsFor(open + items.reduce((sum, id) => sum + cost(id), 0)),
    due: (id) => (inWork(id) ? city.turns : queue.find((q) => q.id === id)?.turns) ?? undefined,
    queueWith(items) {
      const last = items[items.length - 1];
      const endless = last !== undefined && byId.get(last)?.ongoing;
      return [...finite, ...items, ...(endless ? [] : queue.filter((q) => q.ongoing).map((q) => q.id))];
    },
    without(ids, at) {
      const kept: string[] = [];
      for (const [i, id] of ids.entries()) if (i !== at && follows(id, kept)) kept.push(id);
      return kept;
    },
  };
}
