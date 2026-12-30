// The map tools (UX-03, UX-32): the large map, which opens by enlarging the minimap, and the survey
// mode, whose card follows the pointer. They were the Info window's Cartographer and Surveyor.
import { useEffect, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import type { DisplaySettings, TileInfoView } from "client-sdk";
import { useLocale } from "./use-locale";
import { english } from "i18n";
import data from "./advisors-data.json";
import { bindHotkeys } from "./hotkeys";
import { Marker } from "./chart-marks";
import { drawMinimap, type Minimap } from "./minimap";
import { bannerColour } from "./palette";
import { Panel } from "./panel-frame";
import { reasonText } from "./reasons";
import screenKeys from "./screen-hotkeys.json";
import { specialLabel, terrainLabel } from "./terrain-labels";
import { useLoad } from "./use-load";
import type { NewsPlace } from "./turn-log";

/** One plane of the world: the explored terrain in colour and the cities on it. */
export interface WorldPlane {
  minimap: Minimap;
  cities: { x: number; y: number; mine: boolean }[];
}

const MARKER_TOKENS = ["square", "circle"] as const;
const planeLabel = (plane: number): string => english.t(data.planes[plane] ?? data.planes[0]!);

export interface AtlasState {
  /** The plane the map shows: the large map opens on it. */
  plane: number;
  /** Whether the other plane is known, so it may be looked at (UX-32). */
  otherPlane: boolean;
  /** Counts the refreshes, so the picture follows the game. */
  tick: number;
}

export interface AtlasHooks {
  world(plane: number): Promise<WorldPlane>;
  /** A click on the map: go there. */
  onCentre(at: NewsPlace): void;
  onClose(): void;
  palette?(): DisplaySettings["palette"] | undefined;
}

/** The large map (WLD-05): a whole plane with the cities marked; a click takes the map there. */
export function AtlasView({ state, hooks }: { state: AtlasState; hooks: AtlasHooks }): ReactElement {
  useLocale();
  const [plane, setPlane] = useState(state.plane);
  useEffect(() => setPlane(state.plane), [state.plane]);
  const world = useLoad(() => hooks.world(plane), [plane, state.tick]);
  const colour = (i: number): string => bannerColour({ index: i, colour: data.colours[i]! }, hooks.palette?.());
  const at = (city: { x: number; y: number }) => ({ x: ((city.x + 0.5) / world!.minimap.width) * 100, y: ((city.y + 0.5) / world!.minimap.height) * 100 });
  return (
    <Panel role="region" id="atlas-screen" className="atlas-panel" size="l" title={english.t("ui/atlas/title", { plane: planeLabel(plane) })} onClose={hooks.onClose}>
      {state.otherPlane ? (
        <div className="segmented-control atlas-planes" role="group" aria-label={english.t("ui/atlas/planes")}>
          {data.planes.map((label, i) => (
            <button key={label} type="button" aria-pressed={plane === i} onClick={() => setPlane(i)}>
              {english.t(label)}
            </button>
          ))}
        </div>
      ) : null}
      {world ? (
        <>
          <div className="atlas-map" style={{ aspectRatio: `${world.minimap.width} / ${world.minimap.height}` }}>
            <canvas
              className="cartographer-canvas"
              role="img"
              aria-label={english.t("ui/cartographer/label", { plane: planeLabel(plane) })}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                if (rect.width === 0 || rect.height === 0) return;
                const along = (from: number, size: number, tiles: number): number => Math.max(0, Math.min(tiles - 1, Math.floor((from / size) * tiles)));
                hooks.onCentre({ plane, x: along(e.clientX - rect.left, rect.width, world.minimap.width), y: along(e.clientY - rect.top, rect.height, world.minimap.height) });
              }}
              ref={(canvas) => {
                if (canvas) drawMinimap(canvas, world.minimap);
              }}
            />
            {world.cities.map((c) => (
              <svg key={`${c.x},${c.y}`} className="atlas-city" aria-hidden="true" width={12} height={12} viewBox="0 0 12 12" style={{ left: `${at(c).x}%`, top: `${at(c).y}%` }}>
                <Marker kind={c.mine ? MARKER_TOKENS[0] : MARKER_TOKENS[1]} x={6} y={6} r={4.5} colour={colour(c.mine ? 0 : 1)} />
              </svg>
            ))}
          </div>
          <ul id="atlas-legend" className="advisor-legend">
            <li data-legend="mine">
              <svg aria-hidden="true" width={12} height={12}>
                <Marker kind={MARKER_TOKENS[0]} x={6} y={6} colour={colour(0)} />
              </svg>{" "}
              {english.t("ui/cartographer/legend/mine")}
            </li>
            <li data-legend="other">
              <svg aria-hidden="true" width={12} height={12}>
                <Marker kind={MARKER_TOKENS[1]} x={6} y={6} colour={colour(1)} />
              </svg>{" "}
              {english.t("ui/cartographer/legend/other")}
            </li>
            <li className="atlas-hint">{english.t("ui/atlas/hint")}</li>
          </ul>
        </>
      ) : null}
    </Panel>
  );
}

export interface SurveyState {
  tile?: NewsPlace;
  tick: number;
}

export interface SurveyHooks {
  tile(plane: number, x: number, y: number): Promise<TileInfoView | null>;
  onClose(): void;
}

/** The survey card (WLD-05, T-891): what the square under the pointer is worth. Esc and C leave the mode. */
export function SurveyView({ state, hooks }: { state: SurveyState; hooks: SurveyHooks }): ReactElement {
  useLocale();
  const { tile } = state;
  const info = useLoad(() => (tile ? hooks.tile(tile.plane, tile.x, tile.y) : Promise.resolve(null)), [tile?.plane, tile?.x, tile?.y, state.tick]);
  return (
    <section id="surveyor-overlay" className="survey-card" role="region" aria-label={english.t("ui/map/surveyor")}>
      <header>
        <h2>{english.t("ui/map/surveyor")}</h2>
        <button type="button" id="surveyor-leave" className="panel-close" aria-label={english.t("ui/surveyor/exit")} aria-keyshortcuts={screenKeys.surveyor.cancel} onClick={hooks.onClose}>
          {"\u00d7"}
        </button>
      </header>
      <div role="status">
        {!tile || !info ? (
          <p id="surveyor-pick">{english.t("ui/surveyor/pick")}</p>
        ) : !info.explored ? (
          <p id="surveyor-tile">{english.t("ui/surveyor/unexplored")}</p>
        ) : (
          <div id="surveyor-tile">
            <p className="survey-land">
              <strong>{terrainLabel(info.terrain)}</strong>
              {info.special !== 0 ? ` · ${specialLabel(info.special)}` : ""}
            </p>
            <p id="surveyor-city" data-can-found={info.can_found}>
              {info.can_found ? english.t("ui/surveyor/can-found", { size: info.max_size ?? 0 }) : english.t("ui/surveyor/cannot-found", { reason: reasonText(info.blocker as unknown) ?? english.t("ui/surveyor/no-reason") })}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export interface Mounted<S> {
  show(state: S | null): void;
  dispose(): void;
}

function mountView<S>(host: HTMLElement, render: (state: S) => ReactElement): Mounted<S> {
  const root = createRoot(host);
  const unbind = bindHotkeys(host);
  return {
    show: (state) => root.render(state ? render(state) : <></>),
    dispose: unbind,
  };
}

export const mountAtlas = (host: HTMLElement, hooks: AtlasHooks): Mounted<AtlasState> => mountView(host, (state) => <AtlasView state={state} hooks={hooks} />);
export const mountSurvey = (host: HTMLElement, hooks: SurveyHooks): Mounted<SurveyState> => mountView(host, (state) => <SurveyView state={state} hooks={hooks} />);
