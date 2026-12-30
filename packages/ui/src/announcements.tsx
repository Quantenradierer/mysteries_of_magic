// Full-screen announcements (T-114; UI-09, SYS-03, MAG-17) and skippable story/ending sequences
// with project-owned placeholder SVG art (T-114a; UI-10, WIN-04, design).
import { freshRoot } from "./fresh-root";
import { english } from "i18n";
import { useLocale } from "./use-locale";
import data from "./announcements-data.json";
import type { HistoryView, ScoreBreakdownView } from "client-sdk";
import type { AnnouncementItem, PresentationItem, SequenceItem } from "./presentation";
import { cityLabel } from "./city-names";
import { PortraitFrame } from "./portrait";
import { SkinImage, sceneKeys, skinUrl, wizardFaceKeys, wizardPortraitKey } from "./skin-image";
import { nameOf } from "./unit-window";
import { ensureWizardName } from "./wizard-names";
import { PowerGraph } from "./wizards-screen";

/** What the last page of a game tells beside the score (UX-25). */
export interface EndSummary {
  turn: number;
  cities: number;
  breakdown?: ScoreBreakdownView | null;
  history?: HistoryView | null;
}

/** Whether to animate: the `spell_animations` toggle is on and the OS does not ask for reduced motion (T-830c, LP-08). */
export function motionAllowed(spells: boolean | undefined): boolean {
  if (spells === false) return false;
  const query = typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(data.reducedMotionQuery) : undefined;
  return !query?.matches;
}

const motionAttr = (motion: boolean): string => (motion ? data.motion.on : data.motion.off);

const ART_W = 200;
const ART_H = 100;
const PORTRAIT_SIZE = 72;
const ANNOUNCE_UI_TOKENS = ["art art-portrait", "img", "art-portrait-img", "art-portrait-ring", "0 0 72 72", "0 0 200 100"] as const;

function wizardColour(wizard: number): string {
  const palette = data.art.wizardPalette;
  return palette[Math.abs(wizard) % palette.length]!;
}

/** Wizard portrait for full-screen announcements: SkinImage sprite with PortraitFrame fallback (`T-941`). */
export function WizardPortrait({ wizard, portraitKey, ring }: { wizard: number; portraitKey: string; ring?: boolean }) {
  const label = ensureWizardName(wizard);
  return (
    <span
      className={ANNOUNCE_UI_TOKENS[0]}
      role={ANNOUNCE_UI_TOKENS[1]}
      aria-label={english.t("ui/announce/portrait", { wizard: label })}
      data-portrait={portraitKey}
    >
      <SkinImage
        className={ANNOUNCE_UI_TOKENS[2]}
        size={PORTRAIT_SIZE}
        keys={[...wizardFaceKeys(wizard, label), wizardPortraitKey(portraitKey)]}
        fallback={<PortraitFrame index={Math.abs(wizard)} size={PORTRAIT_SIZE} />}
      />
      {ring ? (
        <svg className={ANNOUNCE_UI_TOKENS[3]} viewBox={ANNOUNCE_UI_TOKENS[4]} width={PORTRAIT_SIZE} height={PORTRAIT_SIZE} aria-hidden="true" focusable="false">
          <circle className="anim-vortex" cx={36} cy={36} r={33} fill={data.art.noFill} stroke={data.art.cityGlow} strokeWidth={2.5} strokeDasharray="10 6" />
        </svg>
      ) : null}
    </span>
  );
}

/** Scene id (manifest key `scene/<id>/art`) for one sequence beat. */
const INTRO_SCENE_TOKENS = ["intro-0", "intro-1"] as const;
const SCENE_ID_TOKENS: Record<string, string> = { masteryWin: "mastery-win", masteryLoss: "mastery-loss", gameWin: "game-win", gameLoss: "game-loss" };
function sequenceSceneId(item: SequenceItem, beat: number): string {
  if (item.kind === "intro") return beat === 0 ? INTRO_SCENE_TOKENS[0] : INTRO_SCENE_TOKENS[1];
  return SCENE_ID_TOKENS[item.kind] ?? item.kind;
}

const SCENE_FX_TOKENS: Record<string, string> = {
  "intro-0": "anim-pulse",
  "intro-1": "anim-flash",
  conquest: "anim-flash",
  return: "anim-pulse",
  "mastery-win": "anim-pulse",
  "mastery-loss": "anim-pulse",
  "city-enchant": "anim-glow",
};

const SCENE_CLASS_TOKENS = ["art-scene", "scene-fx"] as const;

/** The authored skin scene as a wide picture, with the wizard tint and the motion effect layered on top; `undefined` when the skin has none. */
function SceneArt({ id, className, tint }: { id: string; className: string; tint?: string }) {
  const url = skinUrl(...sceneKeys(id));
  if (!url) return undefined;
  return (
    <div aria-hidden="true" className={`${className} ${SCENE_CLASS_TOKENS[0]}`} data-scene={id}>
      <img src={url} alt="" draggable={false} />
      {tint ? <span className="scene-tint" style={{ background: tint }} /> : null}
      {SCENE_FX_TOKENS[id] ? <span className={`${SCENE_CLASS_TOKENS[1]} ${SCENE_FX_TOKENS[id]}`} /> : null}
    </div>
  );
}

/** Layered clean-room fantasy citadel overlay for city enchantment announcements (`T-941`). */
function CityOverlayArtwork() {
  const scene = SceneArt({ id: "city-enchant", className: "art art-city" });
  if (scene) return scene;
  return (
    <svg aria-hidden="true" className="art art-city" viewBox={ANNOUNCE_UI_TOKENS[5]} width={ART_W} height={ART_H}>
      <defs>
        <linearGradient id="ann-city-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#121c36" />
          <stop offset="0.7" stopColor="#283d68" />
          <stop offset="1" stopColor="#4f6c8f" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={ART_W} height={ART_H} fill="url(#ann-city-sky)" rx={4} />
      <circle cx={34} cy={22} r={1.2} fill="#e8eefc" opacity={0.8} />
      <circle cx={158} cy={18} r={1.4} fill="#ffe9a0" opacity={0.85} />
      <circle cx={176} cy={30} r={1} fill="#e8eefc" opacity={0.7} />
      <path d="M0 78 Q55 58 110 74 T200 70 L200 100 L0 100 Z" fill="#25382e" />
      <rect x={54} y={56} width={18} height={32} fill="#5e6878" stroke="#1e2430" strokeWidth={1.2} />
      <polygon points="52,56 63,40 74,56" fill="#8c4438" stroke="#1e2430" strokeWidth={1.1} />
      <rect x={128} y={56} width={18} height={32} fill="#5e6878" stroke="#1e2430" strokeWidth={1.2} />
      <polygon points="126,56 137,40 148,56" fill="#8c4438" stroke="#1e2430" strokeWidth={1.1} />
      <rect x={76} y={40} width={48} height={48} fill={data.art.tower} stroke="#1e2430" strokeWidth={1.4} />
      <polygon points="72,40 100,18 128,40" fill="#a8553e" stroke="#1e2430" strokeWidth={1.2} />
      <rect x={93} y={66} width={14} height={22} rx={7} fill="#1d1816" />
      <rect x={85} y={48} width={6} height={8} fill="#ffe066" />
      <rect x={109} y={48} width={6} height={8} fill="#ffe066" />
      <circle className="anim-glow" cx={100} cy={52} r={39} fill={data.art.noFill} stroke={data.art.cityGlow} strokeWidth={2.5} strokeDasharray="8 5" />
    </svg>
  );
}

/** Layered clean-room fantasy SVG scenes for each UI-10 story/ending sequence (`T-941`). */
function SequenceArtwork({ item, beat }: { item: SequenceItem; beat: number }) {
  const tint = item.kind === "conquest" ? wizardColour(item.conqueror) : item.kind === "return" ? wizardColour(item.wizard) : undefined;
  const scene = SceneArt({ id: sequenceSceneId(item, beat), className: `${data.artClass}${item.kind}`, tint });
  if (scene) return scene;
  return (
    <svg aria-hidden="true" className={`${data.artClass}${item.kind}`} viewBox={ANNOUNCE_UI_TOKENS[5]} width={ART_W} height={ART_H}>
      <defs>
        <linearGradient id="seq-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0d1124" />
          <stop offset="0.65" stopColor="#1c2444" />
          <stop offset="1" stopColor="#2f2740" />
        </linearGradient>
        <radialGradient id="seq-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffd166" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ffd166" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x={0} y={0} width={ART_W} height={ART_H} fill="url(#seq-sky)" stroke={data.art.frame} strokeWidth={2} />
      <circle cx={24} cy={18} r={1.2} fill="#fff5d6" opacity={0.8} />
      <circle cx={48} cy={28} r={1} fill="#cde2ff" opacity={0.7} />
      <circle cx={154} cy={20} r={1.3} fill="#fff5d6" opacity={0.85} />
      <circle cx={178} cy={32} r={1} fill="#cde2ff" opacity={0.7} />
      {item.kind === "intro" && beat === 0 ? (
        <>
          <circle cx={100} cy={52} r={42} fill="url(#seq-halo)" />
          <circle className="anim-pulse" cx={100} cy={52} r={34} fill={data.art.noFill} stroke={data.art.frame} strokeWidth={2} strokeDasharray="6 4" />
          <circle cx={100} cy={52} r={26} fill={data.art.noFill} stroke={data.art.portal} strokeWidth={1.5} opacity={0.75} />
          <path className="anim-rise" d={data.art.paths.crown} fill={data.art.crown} stroke="#6d4c10" strokeWidth={1.5} />
          <circle cx={100} cy={46} r={3} fill="#fff8dc" />
        </>
      ) : null}
      {item.kind === "intro" && beat > 0 ? (
        <>
          <path d="M0 78 L36 62 L68 74 L100 66 L134 74 L168 58 L200 78 L200 100 L0 100 Z" fill="#182038" />
          <g className="anim-rise">
            <rect x={44} y={36} width={22} height={46} fill="#395c8c" stroke={data.art.frame} strokeWidth={1.2} />
            <polygon points="41,36 55,18 69,36" fill="#5e8cd6" stroke={data.art.frame} strokeWidth={1.2} />
            <circle cx={55} cy={30} r={4} fill={data.art.crown} />
          </g>
          <g className="anim-fade">
            <rect x={134} y={36} width={22} height={46} fill="#4d2c5e" stroke={data.art.shadow} strokeWidth={1.2} />
            <polygon points="131,36 145,18 159,36" fill="#7c3e96" stroke={data.art.shadow} strokeWidth={1.2} />
            <circle cx={145} cy={30} r={4} fill="#d67cff" />
          </g>
          <path className="anim-flash" d="M68 38 L100 48 L132 38" fill={data.art.noFill} stroke={data.art.lightning} strokeWidth={2.2} />
        </>
      ) : null}
      {item.kind === "conquest" ? (
        <>
          <path d="M0 76 L200 76 L200 100 L0 100 Z" fill="#231c24" />
          <g className="anim-fade">
            <rect x={136} y={28} width={34} height={54} fill={data.art.tower} stroke="#2a2d36" strokeWidth={1.4} />
            <rect x={136} y={22} width={8} height={6} fill={data.art.tower} />
            <rect x={149} y={22} width={8} height={6} fill={data.art.tower} />
            <rect x={162} y={22} width={8} height={6} fill={data.art.tower} />
          </g>
          <circle cx={38} cy={54} r={14} fill={wizardColour(item.conqueror)} stroke={data.art.frame} strokeWidth={2} />
          <path className="anim-flash" d={data.art.paths.zap} fill={data.art.noFill} stroke={data.art.lightning} strokeWidth={3.5} />
        </>
      ) : null}
      {item.kind === "return" ? (
        <>
          <rect x={54} y={26} width={10} height={62} fill="#4d5266" stroke="#222533" />
          <rect x={136} y={26} width={10} height={62} fill="#4d5266" stroke="#222533" />
          <path d="M50 26 L100 12 L150 26" fill={data.art.noFill} stroke={data.art.frame} strokeWidth={3} />
          <circle className="anim-vortex" cx={100} cy={54} r={28} fill={data.art.noFill} stroke={data.art.portal} strokeWidth={4} strokeDasharray="14 8" />
          <circle cx={100} cy={54} r={16} fill={wizardColour(item.wizard)} stroke={data.art.frame} strokeWidth={1.8} />
        </>
      ) : null}
      {item.kind === "masteryWin" || item.kind === "masteryLoss" ? (
        <>
          <circle cx={100} cy={52} r={40} fill="url(#seq-halo)" />
          <circle className="anim-pulse" cx={100} cy={52} r={34} fill={data.art.noFill} stroke={item.kind === "masteryWin" ? data.art.crown : data.art.shadow} strokeWidth={3.5} />
          <circle cx={100} cy={52} r={24} fill={data.art.noFill} stroke={data.art.frame} strokeWidth={1.5} strokeDasharray="5 5" />
          <path d={data.art.paths.crown} fill={item.kind === "masteryWin" ? data.art.crown : data.art.shadow} stroke={data.art.frame} strokeWidth={1.4} />
        </>
      ) : null}
      {item.kind === "gameWin" || item.kind === "gameLoss" ? (
        <>
          <path d="M0 80 L200 80 L200 100 L0 100 Z" fill="#1e2432" />
          <line x1={100} y1={14} x2={100} y2={88} stroke={data.art.frame} strokeWidth={3} />
          <path className="anim-rise" d={data.art.paths.banner} fill={item.kind === "gameWin" ? data.art.crown : data.art.tower} stroke={data.art.frame} strokeWidth={2} />
          <circle cx={100} cy={14} r={4} fill={data.art.frame} />
        </>
      ) : null}
    </svg>
  );
}

/** Pure markup for one T-114 announcement (full-screen with caster portrait, or city overlay). */
export function AnnouncementOverlayView({ item, onSkip, motion = true }: { item: AnnouncementItem; onSkip(): void; motion?: boolean }) {
  const spell = nameOf(item.spell);
  if (item.kind === "city") {
    return (
      <section
        role="dialog"
        aria-label={english.t("ui/announce/title/city")}
        className="presentation-city-overlay"
        data-presentation="city-overlay"
        data-announcement="city"
        data-motion={motionAttr(motion)}
        data-city={item.city}
      >
        <h2>{english.t("ui/announce/title/city")}</h2>
        <div className="presentation-art">
          <CityOverlayArtwork />
        </div>
        <p className="presentation-caption">{english.t("ui/announce/body/city", { wizard: ensureWizardName(item.wizard), spell, city: cityLabel(item.city) })}</p>
        <div className="presentation-actions" role="group">
          <button type="button" className="primary" onClick={onSkip}>
            {english.t("ui/game/continue")}
          </button>
        </div>
      </section>
    );
  }
  let title = "";
  let body = "";
  switch (item.kind) {
    case "global":
      title = english.t("ui/announce/title/global");
      body = english.t("ui/announce/body/global", { wizard: ensureWizardName(item.wizard), spell });
      break;
    case "ultimate":
      title = english.t("ui/announce/title/ultimate");
      body = english.t("ui/announce/body/ultimate", { wizard: ensureWizardName(item.wizard), spell });
      break;
    case "summon":
      title = english.t("ui/announce/title/summon");
      body = english.t("ui/announce/body/summon", { wizard: ensureWizardName(item.wizard), spell });
      break;
    case "newSpell":
      title = english.t("ui/announce/title/new-spell");
      body = english.t("ui/announce/body/new-spell", { wizard: ensureWizardName(item.wizard), spell });
      break;
  }
  return (
    <section
      role="dialog"
      aria-modal={true}
      aria-label={title}
      className="presentation-fullscreen"
      data-presentation="fullscreen"
      data-announcement={item.kind}
      data-motion={motionAttr(motion)}
      data-portrait={item.portraitKey}
    >
      <h2>{title}</h2>
      <div className="presentation-art">
        <WizardPortrait wizard={item.wizard} portraitKey={item.portraitKey} ring={item.kind === "summon"} />
      </div>
      <p className="presentation-caption">{body}</p>
      <div className="presentation-actions" role="group">
        <button type="button" className="primary" onClick={onSkip}>
          {english.t("ui/game/continue")}
        </button>
      </div>
    </section>
  );
}

/** The score's terms as a parchment table (WIN-05, T-829): count and points per term, then the totals. */
export function ScoreTable({ b }: { b: ScoreBreakdownView }) {
  return (
    <table className="score-breakdown" data-score="breakdown">
      <thead>
        <tr>
          <th scope="col">{english.t("ui/score/col-category")}</th>
          <th scope="col">{english.t("ui/score/col-count")}</th>
          <th scope="col">{english.t("ui/score/col-points")}</th>
        </tr>
      </thead>
      <tbody>
        <tr data-term="spells">
          <th>{english.t("ui/score/spells")}</th>
          <td>{b.spells_known}</td>
          <td>{b.spells_points}</td>
        </tr>
        <tr data-term="population">
          <th>{english.t("ui/score/population")}</th>
          <td>{b.population}</td>
          <td>{b.population_points}</td>
        </tr>
        <tr data-term="defeated">
          <th>{english.t("ui/score/defeated")}</th>
          <td>{b.wizards_defeated}</td>
          <td>{b.defeated_points}</td>
        </tr>
        <tr data-term="fame">
          <th>{english.t("ui/score/fame")}</th>
          <td>{b.fame}</td>
          <td>{b.fame_points}</td>
        </tr>
        <tr data-term="turn">
          <th>{english.t("ui/score/turn")}</th>
          <td>{b.turn}</td>
          <td>{b.turn_points}</td>
        </tr>
        <tr data-term="mastery">
          <th>{english.t("ui/score/mastery")}</th>
          <td></td>
          <td>{b.mastery_points}</td>
        </tr>
        <tr data-term="raw">
          <th>{english.t("ui/score/raw")}</th>
          <td></td>
          <td>{b.raw}</td>
        </tr>
        <tr data-term="difficulty">
          <th>{english.t("ui/score/difficulty")}</th>
          <td>{b.difficulty}</td>
          <td>{b.difficulty_pct}%</td>
        </tr>
        <tr data-term="total" className="score-total-row">
          <th>{english.t("ui/score/total")}</th>
          <td>{b.percent}%</td>
          <td>{b.score}</td>
        </tr>
      </tbody>
    </table>
  );
}

/** The figures of the finished game, one beside the other. */
function EndFacts({ summary, breakdown }: { summary: EndSummary; breakdown?: ScoreBreakdownView | null }) {
  const fact = (key: string, value: number) => (
    <div key={key}>
      <dt>{english.t(key)}</dt>
      <dd className="stat-num">{value}</dd>
    </div>
  );
  return (
    <dl className="end-facts">
      {fact("ui/ending/turns", summary.turn)}
      {fact("ui/ending/cities", summary.cities)}
      {breakdown ? fact("ui/score/defeated", breakdown.wizards_defeated) : null}
      {breakdown ? fact("ui/score/fame", breakdown.fame) : null}
    </dl>
  );
}

/** Pure markup for one T-114a story/ending sequence or the final Score screen. */
export function SequenceOverlayView({
  item,
  beat = 0,
  onNext,
  onSkip,
  onHallOfFame,
  onNewGame,
  summary,
  motion = true,
}: {
  item: SequenceItem;
  beat?: number;
  onNext?(): void;
  onSkip(): void;
  onHallOfFame?(): void;
  onNewGame?(): void;
  /** The finished game's figures, once the page has them. */
  summary?: EndSummary;
  motion?: boolean;
}) {
  if (item.kind === "score") {
    const title = english.t(item.victory ? "ui/ending/victory" : "ui/ending/defeat");
    const breakdown = item.breakdown ?? summary?.breakdown;
    const leave = (then?: () => void) => () => {
      onSkip();
      then?.();
    };
    return (
      <section
        role="dialog"
        aria-modal={true}
        aria-label={title}
        className="presentation-sequence"
        data-presentation="sequence"
        data-sequence="score"
        data-motion={motionAttr(motion)}
      >
        <h2>{title}</h2>
        <p className="presentation-caption">
          {item.victory
            ? english.t("ui/sequence/score/won", { score: item.score, percent: item.percent })
            : english.t("ui/sequence/score/lost", { score: item.score, percent: item.percent })}
        </p>
        {summary ? <EndFacts summary={summary} breakdown={breakdown} /> : null}
        {summary?.history?.series.some((s) => s.points.length > 0) ? <PowerGraph history={summary.history} /> : null}
        {breakdown ? (
          <details className="end-score">
            <summary>{english.t("ui/ending/score")}</summary>
            <ScoreTable b={breakdown} />
          </details>
        ) : null}
        <div className="presentation-actions" role="group">
          {onNewGame ? (
            <button type="button" className="primary" onClick={leave(onNewGame)}>
              {english.t("ui/ending/new-game")}
            </button>
          ) : null}
          <button type="button" onClick={leave(onHallOfFame)}>
            {english.t("ui/sequence/score/hall")}
          </button>
          <button type="button" onClick={leave()}>
            {english.t("ui/ending/look")}
          </button>
        </div>
      </section>
    );
  }
  let title = "";
  let caption = "";
  let hasNext = false;
  switch (item.kind) {
    case "intro":
      if (beat === 0) {
        title = english.t("ui/sequence/intro/logo/title");
        caption = english.t("ui/sequence/intro/logo/caption");
        hasNext = true;
      } else {
        title = english.t("ui/sequence/intro/scene/title");
        caption = english.t("ui/sequence/intro/scene/caption");
      }
      break;
    case "conquest":
      title = english.t("ui/sequence/conquest/title");
      caption = english.t("ui/sequence/conquest/caption", { conqueror: ensureWizardName(item.conqueror), victim: ensureWizardName(item.victim) });
      break;
    case "return":
      title = english.t("ui/sequence/return/title");
      caption = english.t("ui/sequence/return/caption", { wizard: ensureWizardName(item.wizard) });
      break;
    case "masteryWin":
      title = english.t("ui/sequence/mastery-win/title");
      caption = english.t("ui/sequence/mastery-win/caption", { wizard: ensureWizardName(item.wizard) });
      break;
    case "masteryLoss":
      title = english.t("ui/sequence/mastery-loss/title");
      caption = english.t("ui/sequence/mastery-loss/caption", { winner: ensureWizardName(item.winner) });
      break;
    case "gameWin":
      title = english.t("ui/sequence/game-win/title");
      caption = english.t("ui/sequence/game-win/caption");
      break;
    case "gameLoss":
      title = english.t("ui/sequence/game-loss/title");
      caption = english.t("ui/sequence/game-loss/caption");
      break;
  }
  return (
    <section
      role="dialog"
      aria-modal={true}
      aria-label={title}
      className="presentation-sequence"
      data-presentation="sequence"
      data-sequence={item.kind}
      data-motion={motionAttr(motion)}
      data-beat={beat}
    >
      <h2>{title}</h2>
      <div className="presentation-art">
        <SequenceArtwork item={item} beat={beat} />
      </div>
      <p className="presentation-caption">{caption}</p>
      <div className="presentation-actions" role="group">
        {hasNext && onNext ? (
          <button type="button" className="primary" onClick={onNext}>
            {english.t("ui/sequence/next")}
          </button>
        ) : null}{" "}
        <button type="button" className={hasNext && onNext ? undefined : data.primaryClass} onClick={onSkip}>
          {english.t(hasNext ? "ui/sequence/skip" : "ui/game/continue")}
        </button>
      </div>
    </section>
  );
}

/** Pure markup for whichever announcement or sequence is at the front of the presentation queue. */
export function PresentationView({
  item,
  beat = 0,
  onNext,
  onSkip,
  onHallOfFame,
  onNewGame,
  summary,
  motion = true,
}: {
  item: PresentationItem | undefined;
  beat?: number;
  onNext?(): void;
  onSkip(): void;
  onHallOfFame?(): void;
  onNewGame?(): void;
  summary?: EndSummary;
  motion?: boolean;
}) {
  useLocale();
  if (!item) return null;
  if (item.t === "announcement") return <AnnouncementOverlayView item={item} onSkip={onSkip} motion={motion} />;
  return <SequenceOverlayView item={item} beat={beat} onNext={onNext} onSkip={onSkip} onHallOfFame={onHallOfFame} onNewGame={onNewGame} summary={summary} motion={motion} />;
}

export interface MountedPresentation {
  update(item: PresentationItem | undefined): void;
  dispose(): void;
}

const SCORE_TOKENS = { sequence: "sequence", score: "score" } as const;
const SKIP_KEYS: readonly string[] = data.skipKeys;

/** Mounts the presentation overlay in `host` with Escape/Enter/Space skip support (SYS-03, UI-10).
 * T-888: any key or a tap on the layer skips the intro. */
export function mountPresentation(
  host: HTMLElement,
  handlers: { onSkip(): void; onHallOfFame?(): void; onNewGame?(): void; summary?(): Promise<EndSummary>; spellAnimations?(): boolean },
): MountedPresentation {
  const root = freshRoot(host);
  host.hidden = true;
  let current: PresentationItem | undefined;
  let beat = 0;
  let summary: EndSummary | undefined;
  // The last page of a game is read, not skipped: only its buttons and Escape leave it.
  const lastPage = (): boolean => current?.t === SCORE_TOKENS.sequence && current.kind === SCORE_TOKENS.score;

  // T-888: any key or a tap skips the intro. The score screen's Hall of Fame button already calls
  // onHallOfFame itself, so this only advances the queue (the button's own onClick handles the rest).
  const skip = (): void => {
    handlers.onSkip();
  };

  const draw = (): void => {
    host.hidden = !current;
    root.render(
      <PresentationView
        item={current}
        beat={beat}
        onNext={() => {
          beat += 1;
          draw();
        }}
        onSkip={skip}
        onHallOfFame={handlers.onHallOfFame}
        onNewGame={handlers.onNewGame}
        summary={summary}
        motion={motionAllowed(handlers.spellAnimations?.())}
      />,
    );
  };

  // T-888: any key skips the intro (not just Escape/Enter/Space).
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!current || e.key === "Tab" || (lastPage() && e.key !== "Escape")) return;
    e.preventDefault();
    skip();
  };

  document.addEventListener("keydown", onKeyDown);

  // T-888: a tap on the layer skips the intro, unless the click landed on an interactive element
  // inside it (the Skip/Next/Hall of Fame buttons handle themselves; skipping again would advance twice).
  const onTap = (e: MouseEvent): void => {
    if (!current || lastPage()) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a")) return;
    skip();
  };
  host.addEventListener("click", onTap);

  return {
    update(item) {
      if (item !== current) {
        beat = 0;
        summary = undefined;
      }
      current = item;
      draw();
      if (lastPage()) {
        void handlers.summary?.().then(
          (facts) => {
            if (current !== item) return;
            summary = facts;
            draw();
          },
          () => undefined,
        );
      }
    },
    dispose() {
      document.removeEventListener("keydown", onKeyDown);
      host.removeEventListener("click", onTap);
      root.unmount();
    },
  };
}
