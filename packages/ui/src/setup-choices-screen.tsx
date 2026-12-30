// The starting spells, race and banner screen (T-105a1, T-906). `SetupChoicesView` is pure markup; the rules
// are in `setup-choices.ts`. The screen never starts a game: `done` hands the page the choice.
import { bannerColour } from "./palette";
import type { DisplaySettings } from "client-sdk";
import { freshRoot } from "./fresh-root";
import { english, labelText } from "i18n";
import { useLocale } from "./use-locale";
import { helpRace, helpSpell } from "./help";
import { StepHeader } from "./new-game-screen";
import { castingCostText, categoryLabel } from "./research-cards";
import { SkinImage, raceEmblemKeys, spellIconKeys } from "./skin-image";
import {
  RARITY_TOKENS,
  Trait,
  playerBanners,
  raceProfile,
  racesFor,
  setupDone,
  spellRealms,
  spellsDone,
  spellsLeft,
  spellsOf,
  startPicks,
  toggleSpell,
  type Rarity,
  type SpellChoice,
  type SetupChoice,
  type RaceChoice,
  type SetupLists,
} from "./setup-choices";

export interface SetupChoicesHandlers {
  /** The player has chosen every starting spell, a race and a banner. */
  done(choice: SetupChoice): void;
  back(): void;
  /** The banner palette the settings chose (LP-08); read on every draw. */
  palette?(): DisplaySettings["palette"];
  /** A hotseat seat's turn (T-861): the heading says which seat is choosing. */
  seat?: { number: number; of: number };
  /** The banners and races earlier seats took; their buttons are disabled (SET-14, LP-09). Read on every draw. */
  taken?(): { banners: readonly string[]; races: readonly string[] };
  /** Optional initial choice for restoring an in-progress draft. */
  initialChoice?: SetupChoice;
  /** Called whenever the setup choice changes. */
  onChange?(choice: SetupChoice): void;
}

/** The rarity's catalogue name; literal keys, so the UI string lint can read them. */
function rarityName(rarity: Rarity): string {
  switch (rarity) {
    case "common":
      return english.t("ui/setup/rarity/common");
    case "uncommon":
      return english.t("ui/setup/rarity/uncommon");
    case "rare":
      return english.t("ui/setup/rarity/rare");
  }
}

/** A trait's catalogue text; literal keys, so the UI string lint can read them. */
function traitText(trait: Trait): string {
  switch (trait) {
    case Trait.FastGrowth:
      return english.t("ui/setup/trait/fast-growth");
    case Trait.Mana:
      return english.t("ui/setup/trait/mana");
    case Trait.Production:
      return english.t("ui/setup/trait/production");
    case Trait.Trade:
      return english.t("ui/setup/trait/trade");
    case Trait.Gold:
      return english.t("ui/setup/trait/gold");
    case Trait.Farmers:
      return english.t("ui/setup/trait/farmers");
    case Trait.Abilities:
      return english.t("ui/setup/trait/abilities");
    case Trait.Melee:
      return english.t("ui/setup/trait/melee");
    case Trait.Hits:
      return english.t("ui/setup/trait/hits");
    case Trait.Aim:
      return english.t("ui/setup/trait/aim");
    case Trait.Defence:
      return english.t("ui/setup/trait/defence");
    case Trait.Resistance:
      return english.t("ui/setup/trait/resistance");
    case Trait.FastOutposts:
      return english.t("ui/setup/trait/fast-outposts");
    case Trait.FewLimits:
      return english.t("ui/setup/trait/few-limits");
    case Trait.SlowGrowth:
      return english.t("ui/setup/trait/slow-growth");
    case Trait.ManyLimits:
      return english.t("ui/setup/trait/many-limits");
    case Trait.NoBonuses:
      return english.t("ui/setup/trait/no-bonuses");
  }
}

const META_SEP = " · ";
const REASON_SEP = " ";
const PLANE_TOKENS = ["solarius", "lunarius"] as const;
const LUNARIUS_TOKEN = PLANE_TOKENS[1];

function spellMetaPreview(spell: SpellChoice): string {
  const category = categoryLabel({
    category: spell.category ?? "",
    combat_cost: spell.combatCost ?? null,
    overland_cost: spell.overlandCost ?? null,
  });
  if (spell.combatCost != null || spell.overlandCost != null) {
    const cost = castingCostText({
      combat_cost: spell.combatCost ?? null,
      overland_cost: spell.overlandCost ?? null,
    });
    return `${category}${META_SEP}${cost}`;
  }
  return category;
}

/** Geometric SVG crest overlaid on a banner swatch so banners remain distinguishable without colour (LP-08). */
function BannerCrest({ index }: { index: number }) {
  const shape = ((index % 5) + 5) % 5;
  return (
    <svg className="banner-crest-svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {shape === 0 && <circle cx="8" cy="8" r="4.5" fill="none" stroke="#fff6dd" strokeWidth="1.8" />}
      {shape === 1 && <polygon points="8,2.5 13.5,8 8,13.5 2.5,8" fill="none" stroke="#fff6dd" strokeWidth="1.8" />}
      {shape === 2 && <polygon points="8,2.5 13.5,13 2.5,13" fill="none" stroke="#fff6dd" strokeWidth="1.8" />}
      {shape === 3 && <rect x="3.5" y="3.5" width="9" height="9" fill="none" stroke="#fff6dd" strokeWidth="1.8" />}
      {shape === 4 && <polygon points="8,2 9.8,6 14,6.4 10.8,9.2 11.8,13.5 8,11.2 4.2,13.5 5.2,9.2 2,6.4 6.2,6" fill="none" stroke="#fff6dd" strokeWidth="1.5" />}
    </svg>
  );
}

/** A race's strengths, weakness and special unit (UX-12), from the content numbers. */
function RaceTraitsView({ race }: { race: RaceChoice }) {
  const profile = raceProfile(race);
  return (
    <span className="race-card-traits">
      <span className="race-trait" data-kind="good">
        <span className="race-trait-label">{english.t("ui/setup/trait/good")}</span>
        {profile.strengths.map((t) => traitText(t)).join(META_SEP)}
      </span>
      <span className="race-trait" data-kind="bad">
        <span className="race-trait-label">{english.t("ui/setup/trait/bad")}</span>
        {traitText(profile.weakness)}
      </span>
      {profile.specialUnit ? (
        <span className="race-trait" data-kind="unit">
          <span className="race-trait-label">{english.t("ui/setup/trait/special")}</span>
          {labelText(profile.specialUnit)}
        </span>
      ) : null}
    </span>
  );
}

interface ViewProps {
  lists: SetupLists;
  /** The wizard's book count per realm (from the wizard choice). */
  books: Record<string, number>;
  /** The content flags the player has, such as `has.lunarias`. */
  flags: ReadonlySet<string>;
  choice: SetupChoice;
  /** The banner palette (LP-08, T-115b); the content's colours when absent. */
  palette?: DisplaySettings["palette"];
  /** The hotseat seat choosing, when more than one wizard is set up (T-861). */
  seat?: { number: number; of: number };
  /** Banner and race IDs a previous seat took; they cannot be picked again. */
  taken?: { banners: readonly string[]; races: readonly string[] };
  onSpell(id: string): void;
  onRace(id: string): void;
  onBanner(id: string): void;
  onConfirm(): void;
  onBack(): void;
}

/** The starting spells, race and banner as markup. Pure: props in, elements out. */
export function SetupChoicesView(props: ViewProps) {
  useLocale();
  const { lists, books, flags, choice } = props;
  const realms = spellRealms(lists, books);
  const availableRaces = racesFor(lists, flags);
  const availableBanners = playerBanners(lists);
  const missingReasons: string[] = [];

  for (const realm of realms) {
    const need = startPicks(lists, books[realm] ?? 0);
    const realmName = labelText(lists.realms.find((r) => r.id === realm)?.nameKey ?? realm);
    for (const rarity of RARITY_TOKENS) {
      if (need[rarity] <= 0) continue;
      const left = spellsLeft(lists, books, choice.spells, realm, rarity);
      if (left > 0) {
        missingReasons.push(
          english.t("ui/setup/need-realm-spells", {
            count: left,
            realm: realmName,
            rarity: rarityName(rarity),
          }),
        );
      }
    }
  }
  if (!availableRaces.some((r) => r.id === choice.race)) missingReasons.push(english.t("ui/setup/need-race"));
  if (!availableBanners.some((b) => b.id === choice.banner)) missingReasons.push(english.t("ui/setup/need-banner"));

  const done = setupDone(lists, books, choice, flags);
  const spellsAllDone = spellsDone(lists, books, choice.spells);
  const chosenCount = Object.values(choice.spells).reduce((n, ids) => n + ids.length, 0);

  return (
    <section className="setup" role="region" aria-label={english.t("ui/setup/heading")}>
      <StepHeader step={2} />
      <h2>{english.t("ui/setup/heading")}</h2>
      {props.seat ? <p className="seat-heading">{english.t("ui/setup/seat", { seat: props.seat.number, count: props.seat.of })}</p> : null}
      <div className="setup-section">
        <label className="form-control-label">{english.t("ui/setup/race")}</label>
        <div className="race-grid" role="radiogroup" aria-label={english.t("ui/setup/race")}>
          {availableRaces.map((race) => {
            const selected = choice.race === race.id;
            const disabled = Boolean(props.taken?.races.includes(race.id));
            return (
              <button
                key={race.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                className="race-card"
                data-selected={selected}
                data-help={helpRace(race.id)}
                data-lunarias={race.plane === LUNARIUS_TOKEN || undefined}
                onClick={() => props.onRace(race.id)}
              >
                <span className="race-card-head">
                  <SkinImage className="race-card-emblem" size={34} keys={raceEmblemKeys(race.id)} />
                  <span className="race-card-name">{labelText(race.nameKey)}</span>
                  {race.plane === LUNARIUS_TOKEN ? (
                    <span className="race-plane-badge">
                      {english.t("ui/setup/plane/lunarius")}
                    </span>
                  ) : null}
                </span>
                <RaceTraitsView race={race} />
              </button>
            );
          })}
        </div>
      </div>
      <details className="setup-spells-details" open>
        <summary>
          {spellsAllDone ? english.t("ui/setup/spells-done", { count: chosenCount }) : english.t("ui/setup/spells")}
          {spellsAllDone ? <span className="link-hint">{english.t("ui/setup/spells-change")}</span> : null}
        </summary>
      <fieldset className="setup-spells-fieldset">
        <legend className="visually-hidden">{english.t("ui/setup/spells")}</legend>
        {realms.map((realm) => {
          const need = startPicks(lists, books[realm] ?? 0);
          const realmName = labelText(lists.realms.find((r) => r.id === realm)?.nameKey ?? realm);
          return (
            <div key={realm} className="spell-realm-section" data-realm={realm}>
              <h3>{realmName}</h3>
              {RARITY_TOKENS.filter((rarity) => need[rarity] > 0).map((rarity) => {
                const total = need[rarity];
                const left = spellsLeft(lists, books, choice.spells, realm, rarity);
                return (
                  <div key={rarity} className="rarity-group" data-rarity={rarity}>
                    <div className="rarity-header">
                      <h4>{rarityName(rarity)}</h4>
                      <span className="rarity-counter" data-left={left}>
                        {left > 0 ? english.t("ui/setup/rarity-left", { count: left }) : english.t("ui/setup/rarity-done", { total })}
                      </span>
                    </div>
                    <div className="option-grid spell-pick-grid">
                      {spellsOf(lists, realm, rarity).map((spell) => {
                        const taken = (choice.spells[realm] ?? []).includes(spell.id);
                        const open = taken || toggleSpell(lists, books, choice.spells, spell.id) !== choice.spells;
                        return (
                          <label
                            key={spell.id}
                            className="option-card spell-pick-card"
                            data-help={helpSpell(spell.id)}
                            data-selected={taken}
                            data-locked={!open}
                          >
                            <input
                              type="checkbox"
                              checked={taken}
                              disabled={!open}
                              onChange={() => props.onSpell(spell.id)}
                            />
                            <SkinImage
                              className="spell-pick-icon"
                              size={28}
                              keys={spellIconKeys(spell.id, spell.realm)}
                              fallback={<span className="spell-pick-dot" data-realm={spell.realm} aria-hidden="true" />}
                            />
                            <span className="spell-pick-body">
                              <strong className="spell-pick-name">{labelText(spell.nameKey)}</strong>
                              <span className="spell-pick-meta">{spellMetaPreview(spell)}</span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </fieldset>
      </details>
      <div className="setup-section">
        <label className="form-control-label">{english.t("ui/setup/banner")}</label>
        <div className="banner-grid segmented-control" role="radiogroup" aria-label={english.t("ui/setup/banner")}>
          {availableBanners.map((banner) => {
            const selected = choice.banner === banner.id;
            const disabled = Boolean(props.taken?.banners.includes(banner.id));
            return (
              <button
                key={banner.id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                className="banner-card"
                data-selected={selected}
                onClick={() => props.onBanner(banner.id)}
              >
                <span className="banner-swatch" style={{ backgroundColor: bannerColour(banner, props.palette) }} aria-hidden="true">
                  <BannerCrest index={banner.index} />
                </span>
                <span className="banner-name">{labelText(banner.nameKey)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <footer className="setup-actions">
        <button type="button" onClick={props.onBack}>
          {english.t("ui/game/back")}
        </button>
        <div className="setup-actions-end">
          {missingReasons.length > 0 && (
            <span className="action-hint" role="status">{missingReasons.join(REASON_SEP)}</span>
          )}
          <button type="button" className="primary" onClick={props.onConfirm} disabled={!done}>
            {english.t("ui/setup/ok")}
          </button>
        </div>
      </footer>
    </section>
  );
}

export interface MountedSetupChoices {
  /** Shows the screen again with no choices made. */
  reset(): void;
}

/** Mounts the starting spells, race and banner screen in `host`. */
export function mountSetupChoices(
  host: HTMLElement,
  lists: SetupLists,
  books: Record<string, number>,
  flags: ReadonlySet<string>,
  handlers: SetupChoicesHandlers,
): MountedSetupChoices {
  const root = freshRoot(host);
  const empty = (): SetupChoice => ({ spells: {}, race: "", banner: "" });
  let choice: SetupChoice = handlers.initialChoice
    ? {
        spells: { ...handlers.initialChoice.spells },
        race: handlers.initialChoice.race ?? "",
        banner: handlers.initialChoice.banner ?? "",
      }
    : empty();

  const updateChoice = (next: SetupChoice): void => {
    choice = next;
    handlers.onChange?.(choice);
    draw();
  };

  const draw = (): void => {
    root.render(
      <SetupChoicesView
        lists={lists}
        books={books}
        flags={flags}
        choice={choice}
        palette={handlers.palette?.()}
        seat={handlers.seat}
        taken={handlers.taken?.()}
        onSpell={(id) => updateChoice({ ...choice, spells: toggleSpell(lists, books, choice.spells, id) })}
        onRace={(id) => updateChoice({ ...choice, race: id })}
        onBanner={(id) => updateChoice({ ...choice, banner: id })}
        onConfirm={() => {
          if (setupDone(lists, books, choice, flags)) handlers.done(choice);
        }}
        onBack={handlers.back}
      />,
    );
  };

  draw();
  return {
    reset() {
      choice = empty();
      draw();
    },
  };
}
