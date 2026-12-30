// The land of a town, drawn over the live map: the border of its squares and what each one gives. It follows the map
// while the player scrolls, turns or zooms it, and the pointer goes through it to the map. The same grid shows what a
// town would get at a place the player's settlers could found it.
import { useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { CatchmentSquare, TileInfoView } from "client-sdk";
import { english } from "i18n";
import { reasonText } from "./reasons";
import { SkinImage, resourceIconKeys } from "./skin-image";
import { specialLabel } from "./terrain-labels";
import { useLocale } from "./use-locale";

/** A place on the map in tiles, whole numbers being the centres, to a point of the page; nothing when it is out of view. */
export type Project = (x: number, y: number) => { x: number; y: number } | undefined;
const RESOURCE_TOKENS = ["food", "production", "gold", "power"] as const;
const POINT_TOKENS = ["points", "none", "", "px"] as const;
const HALF = 0.5;
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** The border follows hills: this many points on each side of a square. */
const STEPS = 4;

const keyOf = (dx: number, dy: number): string => `${dx},${dy}`;

/** The sides of the squares as lines: the ones on the outside, and the ones between two squares. */
export function borders(squares: readonly CatchmentSquare[]): { outer: number[][]; inner: number[][] } {
  const at = new Set(squares.map((s) => keyOf(s.dx, s.dy)));
  const out = { outer: [] as number[][], inner: [] as number[][] };
  for (const s of squares) {
    SIDES.forEach(([x, y], i) => {
      const other = at.has(keyOf(s.dx + x, s.dy + y));
      if (other && i > 1) return;
      const [mx, my] = [s.dx + x * HALF, s.dy + y * HALF];
      (other ? out.inner : out.outer).push([mx - Math.abs(y) * HALF, my - Math.abs(x) * HALF, mx + Math.abs(y) * HALF, my + Math.abs(x) * HALF]);
    });
  }
  return out;
}

function amounts(square: CatchmentSquare): { kind: string; text: string }[] {
  if (square.excluded) return [];
  return [square.food_tenths / 10, square.production_pct, square.gold_pct, square.power].flatMap((n, i) =>
    n > 0 ? [{ kind: RESOURCE_TOKENS[i]!, text: i === 1 || i === 2 ? `${n}%` : String(n) }] : [],
  );
}

interface Land {
  x: number;
  y: number;
  squares: readonly CatchmentSquare[];
  project: Project;
  /** A label for the whole land: under its squares, or on the middle one when there are none. */
  children?: ReactNode;
}

export function TownLand({ x, y, squares, project, children }: Land) {
  const root = useRef<HTMLDivElement>(null);
  const { outer, inner } = borders(squares);
  useEffect(() => {
    let frame = 0;
    const follow = (): void => {
      const host = root.current;
      if (!host) return;
      for (const line of Array.from(host.querySelectorAll<SVGPolylineElement>("polyline"))) {
        const [ax, ay, bx, by] = line.dataset.line!.split(",").map(Number) as [number, number, number, number];
        const points: string[] = [];
        for (let i = 0; i <= STEPS; i++) {
          const p = project(x + ax + ((bx - ax) * i) / STEPS, y + ay + ((by - ay) * i) / STEPS);
          if (p) points.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        }
        line.setAttribute(POINT_TOKENS[0], points.join(" "));
      }
      for (const pill of Array.from(host.querySelectorAll<HTMLElement>("[data-square]"))) {
        const [dx, dy] = pill.dataset.square!.split(",").map(Number) as [number, number];
        const p = project(x + dx, y + dy + 0.22);
        pill.style.display = p ? POINT_TOKENS[2] : POINT_TOKENS[1];
        if (p) {
          pill.style.left = p.x.toFixed(1) + POINT_TOKENS[3];
          pill.style.top = p.y.toFixed(1) + POINT_TOKENS[3];
        }
      }
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, [x, y, squares, project]);
  return (
    <div className="town-land" ref={root}>
      <svg aria-hidden="true">
        {inner.map((l) => (
          <polyline key={l.join()} data-line={l.join()} className="town-land-inner" />
        ))}
        {outer.map((l) => (
          <polyline key={l.join()} data-line={l.join()} className="town-land-outer" />
        ))}
      </svg>
      {squares.map((s) => {
        const key = keyOf(s.dx, s.dy);
        const gives = amounts(s);
        const centre = s.dx === 0 && s.dy === 0;
        if (centre || (gives.length === 0 && s.special === 0)) return null;
        return (
          <div key={key} className="town-land-square" data-square={key}>
            <span className="town-land-pill">
              {gives.map((g) => (
                <span key={g.kind}>
                  <SkinImage size={16} keys={resourceIconKeys(g.kind)} />
                  {g.text}
                </span>
              ))}
              {s.special !== 0 ? <b>{specialLabel(s.special)}</b> : null}
            </span>
          </div>
        );
      })}
      {children ? (
        <div className="town-land-square town-land-label" data-square={keyOf(0, Math.max(0, ...squares.map((s) => s.dy + HALF)))}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** What a town founded on a square would get, or why none can stand there. */
function SiteLand({ site, project }: { site: TileInfoView; project: Project }) {
  useLocale();
  const gains = [
    { kind: RESOURCE_TOKENS[1], pct: site.production_pct },
    { kind: RESOURCE_TOKENS[2], pct: site.gold_pct },
  ].filter((g) => g.pct > 0);
  return (
    <TownLand x={site.x} y={site.y} squares={site.land} project={project}>
      <span className="town-land-pill" data-site={site.can_found}>
        {site.can_found
          ? english.t("ui/hover/can-found", { size: site.max_size ?? 0 })
          : english.t("ui/surveyor/cannot-found", { reason: reasonText(site.blocker as unknown) ?? english.t("ui/surveyor/no-reason") })}
        {gains.map((g) => (
          <span key={g.kind}>
            <SkinImage size={16} keys={resourceIconKeys(g.kind)} />
            {english.t("ui/site/percent", { count: g.pct })}
          </span>
        ))}
      </span>
    </TownLand>
  );
}

interface MountedSiteLand {
  show(site: TileInfoView | null): void;
  dispose(): void;
}

export function mountSiteLand(host: HTMLElement, project: Project): MountedSiteLand {
  const root = createRoot(host);
  return {
    show: (site) => root.render(site ? <SiteLand site={site} project={project} /> : null),
    dispose: () => root.unmount(),
  };
}
