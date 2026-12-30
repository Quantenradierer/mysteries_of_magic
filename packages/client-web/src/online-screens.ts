// The online seat's empire screens and city panel (T-850, design): Magic, Spells, Armies, Cities,
// Wizards, Treasury, the map tools, Diplomacy and the City panel, drawn from the seat's own answers to server queries. The
// replica has no UI content, so every number comes from `ClientMsg::Query`, and the server answers a
// seat only about its own empire.
import { builders, type CityView, type Command, Explanation, ExplainReply, MagicView, SeatQuery, SessionReply } from "client-sdk";
import type { ArmiesView, AstroRow, CitiesOverviewView, CityBuildInfo, DesignerView, HistoryView, QuoteView, SpellsView, TaxView, TileInfoView } from "client-sdk";
import { english } from "i18n";
import {
  mountArmiesScreen,
  mountAtlas,
  mountCitiesScreen,
  mountCityPanel,
  mountDiplomacy,
  mountMagicScreen,
  mountSpellsScreen,
  mountSurvey,
  mountTreasury,
  mountWizardsScreen,
  TopScreen,
  type NewsPlace,
  type ScreenPart,
  type WorldPlane,
} from "ui";

/** The part of the seat's connection the screens use. */
export interface ScreenSocket {
  query<T>(query: SeatQuery): Promise<T | null>;
}

export interface OnlineScreensDeps {
  /** The container the screens' hosts are added to. */
  container: HTMLElement;
  socket(): ScreenSocket | undefined;
  send(cmd: Command): Promise<SessionReply>;
  /** Closes the open top screen (the top bar's state follows). */
  close(): void;
  /** Opens the Armies screen from the spellbook's way to the item designer. */
  openArmies(): void;
  /** The plane on show, and whether the player may switch to the other one. */
  planes(): { plane: number; other: boolean };
  /** How many wizards the world has. */
  seats(): number;
  /** Chooses the units on the square of this one, which stands in the town that opens. */
  selectUnit(unit: number): void;
  /** Centres the map on a square. */
  showPlace(at: NewsPlace): void;
  /** The map's known tiles of a plane, for the large map. */
  world(plane: number): Promise<WorldPlane>;
}

export interface OnlineScreens {
  /** Opens the screen of a top bar entry (or none) and loads its data. */
  open(screen: TopScreen | undefined, part?: ScreenPart): void;
  /** Opens a city of the seat; with `book`, also opens its build list. */
  city(id: number, book?: boolean): void;
  /** The square under the pointer or the tap while surveying; false when the mode is off. */
  inspect(at: NewsPlace): boolean;
  /** Closes an open city dialog on a map click; returns true if one was open and closed. */
  dismissCity(): boolean;
  /** Reloads the screen that is open (after a frame). */
  refresh(): void;
  /** Closes any open screen and the city panel (e.g. when entering a battle). */
  closeAll(): void;
  dispose(): void;
}

const WIZARD_RULE_SUFFIX = "wizard";
const HOST_PREFIX_TOKENS = ["join-screen-", "overlay-host"] as const;
const HOST_TOKENS = ["magic", "spells", "armies", "cities", "wizards", "atlas", "surveyor", "treasury", "diplomacy", "city"] as const;

export function mountOnlineScreens(deps: OnlineScreensDeps): OnlineScreens {
  let open: TopScreen | undefined;
  let part: ScreenPart | undefined;
  let tile: NewsPlace | undefined;
  let talking: number | undefined;
  let city: number | undefined;
  let tick = 0;
  let gone = false;

  const ask = <T>(query: SeatQuery): Promise<T | null> => deps.socket()?.query<T>(query) ?? Promise.resolve(null);
  const host = (id: string): HTMLElement => {
    const el = document.createElement("div");
    el.id = [HOST_PREFIX_TOKENS[0], id].join("");
    el.className = HOST_PREFIX_TOKENS[1];
    el.hidden = true;
    deps.container.append(el);
    return el;
  };
  const hosts = Object.fromEntries(HOST_TOKENS.map((id) => [id, host(id)])) as Record<(typeof HOST_TOKENS)[number], HTMLElement>;

  // Mounted before the screens: it lies over the Wizards screen, so Escape is its own first.
  const diplomacy = mountDiplomacy(
    hosts.diplomacy,
    deps.send,
    () => {
      talking = undefined;
      void load();
    },
    () => void load(),
  );
  const magic = mountMagicScreen(hosts.magic, deps.send, deps.close);
  const spells = mountSpellsScreen(hosts.spells, deps.send, deps.close, () => true, {
    onForge: () => {
      armies.openForge();
      deps.openArmies();
    },
  });
  const armies = mountArmiesScreen(hosts.armies, deps.send, (design) => ask<QuoteView>({ q: "Quote", design }), deps.close);
  // The rows on show, with their places for "Map".
  let located: CitiesOverviewView["cities"] = [];
  const cities = mountCitiesScreen(
    hosts.cities,
    (id) => {
      deps.close();
      void openCity(id);
    },
    deps.close,
    {
      send: deps.send,
      city: (id) => ask<CityView>({ q: "CityView", city: id }),
      builds: (id) => ask<CityBuildInfo[]>({ q: "CityBuilds", city: id }),
      onLocate: (id) => {
        const city = located.find((c) => c.id === id);
        deps.close();
        if (city) deps.showPlace(city);
      },
    },
  );
  const wizards = mountWizardsScreen(hosts.wizards, deps.send, { onTalk: (rival) => void talk(rival), onClose: deps.close });
  const atlas = mountAtlas(hosts.atlas, {
    world: (plane) => deps.world(plane),
    onCentre: (at) => {
      deps.close();
      deps.showPlace(at);
    },
    onClose: deps.close,
  });
  const survey = mountSurvey(hosts.surveyor, { tile: (plane, x, y) => ask<TileInfoView>({ q: "Tile", plane, x, y }), onClose: deps.close });
  const treasury = mountTreasury(hosts.treasury, deps.send, { onClose: deps.close, explain: (id, stat) => explain(id, stat) });
  const explain = async (id: number, stat: number): Promise<Explanation> => {
    const reply = await ask<ExplainReply>({ q: "Explain", query: { stat, subject: { kind: "City", id } } });
    if (!reply || reply.t !== "Ok") throw new Error(english.t("map/refused", { reply: JSON.stringify(reply) }));
    return reply.explanation;
  };
  const openCity = async (id: number, book?: boolean): Promise<void> => {
    const view = await ask<CityView>({ q: "CityView", city: id });
    if (gone || !view) return;
    city = id;
    hosts.city.hidden = false;
    if (view.mine && view.garrison[0]) deps.selectUnit(view.garrison[0].id);
    panel.update(view, true);
    if (book) panel.openBook();
  };
  const cycleCity = async (delta: -1 | 1): Promise<void> => {
    const overview = await ask<CitiesOverviewView>({ q: "CitiesOverview" });
    if (gone || !overview) return;
    const own = overview.cities.filter((c) => c.mine).sort((a, b) => a.id - b.id);
    if (own.length === 0) return;
    const idx = city === undefined ? 0 : Math.max(0, own.findIndex((c) => c.id === city));
    const next = own[(idx + delta + own.length) % own.length]!;
    await openCity(next.id);
  };
  const panel = mountCityPanel(
    hosts.city,
    deps.send,
    (stat) => (city === undefined ? Promise.reject(new Error(english.t("ui/status/not-ready"))) : explain(city, stat)),
    {
      onPrev: () => void cycleCity(-1),
      onNext: () => void cycleCity(1),
      builds: (id) => ask<CityBuildInfo[]>({ q: "CityBuilds", city: id }),
    },
  );
  // The panel's own OK and Esc close it: the host hides with it.
  const watch = new MutationObserver(() => {
    if (!panel.isOpen() && !hosts.city.hidden) {
      hosts.city.hidden = true;
      city = undefined;
    }
  });
  watch.observe(hosts.city, { childList: true, subtree: true });

  const talk = async (rival: number): Promise<void> => {
    const reply = await deps.send(builders.Parley({ wizard: rival }));
    if (reply.t !== "Ok") return wizards.say(english.t("map/refused", { reply: JSON.stringify(reply) }));
    talking = rival;
    await load();
  };

  // Loads what the open screen shows; each screen's host hides unless it is the open one.
  const load = async (): Promise<void> => {
    hosts.magic.hidden = open !== TopScreen.Magic;
    hosts.spells.hidden = open !== TopScreen.Spells;
    hosts.armies.hidden = open !== TopScreen.Armies;
    hosts.cities.hidden = open !== TopScreen.Cities;
    hosts.wizards.hidden = open !== TopScreen.Wizards;
    hosts.atlas.hidden = open !== TopScreen.Atlas;
    hosts.surveyor.hidden = open !== TopScreen.Survey;
    hosts.treasury.hidden = open !== TopScreen.Treasury;
    tick += 1;
    const wantTax = open === TopScreen.Cities || open === TopScreen.Treasury;
    const inWizards = open === TopScreen.Wizards;
    const wantSheet = open === TopScreen.Magic || inWizards || open === TopScreen.Treasury || talking !== undefined;
    const [sheet, book, army, designer, overview, tax, strengths, history] = await Promise.all([
      wantSheet ? ask<MagicView>({ q: "Magic" }) : null,
      open === TopScreen.Spells || inWizards ? ask<SpellsView>({ q: "Spells" }) : null,
      open === TopScreen.Armies || inWizards ? ask<ArmiesView>({ q: "Armies" }) : null,
      open === TopScreen.Armies ? ask<DesignerView>({ q: "Designer" }) : null,
      open === TopScreen.Cities ? ask<CitiesOverviewView>({ q: "CitiesOverview" }) : null,
      wantTax ? ask<TaxView>({ q: "Tax" }) : null,
      inWizards ? ask<AstroRow[]>({ q: "Astrologer" }) : null,
      inWizards ? ask<HistoryView>({ q: "History" }) : null,
    ]);
    if (gone) return;
    magic.show(open === TopScreen.Magic ? sheet : null);
    const rival = talking === undefined ? undefined : sheet?.rivals.find((r) => r.id === talking);
    diplomacy.show(sheet && rival ? { rival, wizard: sheet.wizard, gold: sheet.gold, mana: sheet.mana } : null);
    spells.show(open === TopScreen.Spells ? book : null);
    armies.show(army && designer ? { armies: army, designer } : null);
    located = overview?.cities ?? located;
    cities.show(overview ? { ...overview, tax: tax ?? undefined } : null);
    treasury.show(open === TopScreen.Treasury && sheet && tax ? { magic: sheet, tax } : null);
    const aim = book?.target?.rule.endsWith(WIZARD_RULE_SUFFIX) ? { decision: book.target.decision, spell: book.target.spell } : undefined;
    wizards.show(
      inWizards && sheet
        ? { magic: sheet, strengths: strengths ?? [], history, heroes: army?.heroes.flatMap((h) => h.record ?? []) ?? [], unmet: Math.max(0, deps.seats() - 1 - sheet.rivals.length), section: part, target: aim }
        : null,
    );
    const planes = deps.planes();
    atlas.show(open === TopScreen.Atlas ? { plane: planes.plane, otherPlane: planes.other, tick } : null);
    survey.show(open === TopScreen.Survey ? { tile, tick } : null);
    if (city !== undefined && panel.isOpen()) {
      const view = await ask<CityView>({ q: "CityView", city });
      if (!gone && view && panel.isOpen()) panel.update(view, true);
    }
  };

  return {
    open(next, nextPart) {
      talking = undefined;
      open = next;
      part = nextPart;
      if (next !== TopScreen.Survey) tile = undefined;
      void load();
    },
    city: (id, book) => void openCity(id, book),
    inspect(at) {
      if (open !== TopScreen.Survey) return false;
      tile = at;
      survey.show({ tile, tick });
      return true;
    },
    dismissCity() {
      if (!panel.isOpen()) return false;
      panel.close();
      return true;
    },
    refresh: () => void load(),
    closeAll() {
      talking = undefined;
      open = undefined;
      tile = undefined;
      city = undefined;
      hosts.city.hidden = true;
      panel.close();
      void load();
    },
    dispose() {
      gone = true;
      watch.disconnect();
      magic.dispose();
      spells.dispose();
      wizards.dispose();
      atlas.dispose();
      survey.dispose();
      treasury.dispose();
      diplomacy.dispose();
      panel.dispose();
      for (const el of Object.values(hosts)) el.remove();
    },
  };
}
