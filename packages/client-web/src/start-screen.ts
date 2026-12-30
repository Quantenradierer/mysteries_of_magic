// The start screen (docs/ui-visual-guide.md §2): the main menu over a live 3D scene. The menu and a picture of the scene are
// there at once; the scene itself loads when the page is idle and fades in over the picture. It runs only while the main menu
// is on screen: leaving stops it and gives its WebGL context back before the game needs one. Without a graphics card for WebGL 2, with
// `?map=2d` (map-canvas.ts) or when the scene fails, the picture stays and the menu works as before.
import { createStartScene, lettering, letteringPath, WEBGL, webglKind, type Lettering, type StartScene, type StartSceneOptions } from "renderer";
import tokens from "./start-screen-tokens.json";
import "./start-screen.css";

/** What `data-scene` of the menu screen says: only the picture, the scene on its way, on show, or given up. */
export const SceneState = tokens.scene;

type Create = (host: HTMLElement, options: StartSceneOptions, signal: AbortSignal) => Promise<StartScene | undefined>;

export interface StartScreenParts {
  /** The menu's screen: it carries `data-scene`. */
  screen: HTMLElement;
  /** Where the canvas goes, behind the menu. */
  stage: HTMLElement;
  /** The heading; its text stays for screen readers, the lettering is drawn over it. */
  title: HTMLElement;
  /** The menu itself. */
  menu: HTMLElement;
  /** The layer the first-run intro plays in. */
  intro: HTMLElement;
}

export interface StartScreenHandle {
  /** Starts the scene when the menu comes on screen, and frees it when the menu leaves. */
  setActive(on: boolean): void;
  /** Holds the picture while a game loads: the map then has the graphics card to itself. */
  hold(on: boolean): void;
  /** The camera rises out of the clouds to its place (the first visit's arrival); waits for the scene when it is not up yet. */
  arrive(): void;
  /** The running scene, for tests and the picture script. */
  scene(): StartScene | undefined;
}

/** Draws the title's lettering as a picture. The heading keeps its plain text when a letter has no shape. */
function drawTitle(title: HTMLElement): { letters: Lettering; art: SVGSVGElement } | undefined {
  const letters = lettering(title.textContent ?? "");
  if (!letters) return undefined;
  const art = document.createElementNS(tokens.svg, tokens.tag.svg) as SVGSVGElement;
  const path = document.createElementNS(tokens.svg, tokens.tag.path);
  art.setAttribute("viewBox", `0 0 1000 ${Math.round(letters.height * 1000)}`);
  art.setAttribute("class", tokens.class);
  art.setAttribute("aria-hidden", String(true));
  path.setAttribute("d", letteringPath(letters));
  // Gold from light to dark on each of the two lines; the colours are in the style sheet.
  const gold = document.createElementNS(tokens.svg, tokens.tag.gradient);
  for (const [name, value] of Object.entries(tokens.gold)) gold.setAttribute(name, value);
  for (const offset of tokens.stops) {
    const stop = document.createElementNS(tokens.svg, tokens.tag.stop);
    stop.setAttribute("offset", offset);
    gold.append(stop);
  }
  art.append(gold, path);
  title.append(art);
  return { letters, art };
}

/** When the page has shown itself and has nothing better to do. */
const whenIdle = (run: () => void): void => {
  const idle = (): void => void (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 200));
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
};

export function mountStartScreen({ screen, stage, title, menu, intro }: StartScreenParts, create: Create = createStartScene, probe = webglKind): StartScreenHandle {
  const drawn = drawTitle(title);
  const will3d = (): boolean => probe() === WEBGL.hardware;
  let running: AbortController | undefined;
  let scene: StartScene | undefined;
  let held = false;
  let arrivalDue = false;
  const arriveNow = (made: StartScene): void => {
    arrivalDue = false;
    made.wait();
    made.arrive();
  };
  const show = (state: string): void => {
    screen.dataset.scene = state;
  };
  show(will3d() ? SceneState.loading : SceneState.backdrop);

  const box = (): { left: number; top: number; width: number; height: number } | undefined => {
    if (!drawn) return undefined;
    const [at, from] = [drawn.art.getBoundingClientRect(), stage.getBoundingClientRect()];
    return { left: at.left - from.left, top: at.top - from.top, width: at.width, height: at.height };
  };
  const gap = (): { top: number; bottom: number } => {
    const from = stage.getBoundingClientRect().top;
    return { top: (title.parentElement ?? title).getBoundingClientRect().bottom - from, bottom: menu.getBoundingClientRect().top - from };
  };
  // On the first visit the intro plays over the scene; the camera sets out for the towers when it ends.
  const introOn = (): boolean => intro.querySelector(tokens.intro) !== null;
  let waiting = false;
  const watch = new MutationObserver(() => {
    if (!scene) return;
    if (introOn()) {
      waiting = true;
      scene.wait();
    } else if (waiting) {
      waiting = false;
      scene.arrive();
    }
  });

  const start = async (signal: AbortSignal): Promise<void> => {
    // Without a graphics card the picture stays; three.js is not even fetched.
    if (probe() !== WEBGL.hardware) return;
    show(SceneState.loading);
    try {
      const made = await create(
        stage,
        {
          ...(drawn ? { title: { letters: drawn.letters, box } } : {}),
          gap,
          still: window.matchMedia(tokens.motion).matches,
          wait: introOn() || arrivalDue,
          onLost: () => {
            scene = undefined;
            if (!signal.aborted) show(SceneState.failed);
          },
        },
        signal,
      );
      if (!made) return;
      if (signal.aborted) return made.destroy();
      scene = made;
      waiting = introOn();
      if (waiting) scene.wait();
      if (arrivalDue && !waiting) arriveNow(made);
      scene.pause(held);
      show(SceneState.live);
    } catch (err) {
      if (signal.aborted) return;
      console.warn(err);
      show(SceneState.failed);
    }
  };

  return {
    setActive: (on) => {
      if (on === (running !== undefined)) return;
      if (on) {
        const mine = (running = new AbortController());
        held = false;
        if (probe() === WEBGL.hardware) show(SceneState.loading);
        watch.observe(intro, { childList: true, subtree: true });
        whenIdle(() => {
          if (!mine.signal.aborted) void start(mine.signal);
        });
        return;
      }
      running?.abort();
      running = undefined;
      watch.disconnect();
      scene?.destroy();
      scene = undefined;
      show(will3d() ? SceneState.loading : SceneState.backdrop);
    },
    hold: (on) => {
      held = on;
      scene?.pause(on);
    },
    arrive: () => {
      if (scene && !introOn()) arriveNow(scene);
      else arrivalDue = true;
    },
    scene: () => scene,
  };
}
