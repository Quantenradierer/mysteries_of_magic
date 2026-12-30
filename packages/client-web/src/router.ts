// The screen router (T-827, architecture §10): the page shows one route at a time. Each route is a
// `<section data-screen="...">` of the app shell; going to a route hides every other section, so only
// the active route is on screen and in the tab order. Modal overlays (the Game menu, Settings,
// confirmations, help, empire, city and battle windows) are not routes: they layer over `Playing`.

/** The routes of the shell, as the `data-screen` names the markup uses (numeric tags would hide them from the markup). */
const ROUTE_TOKENS = {
  MainMenu: "main-menu",
  Setup: "setup",
  Lobby: "lobby",
  Playing: "playing",
  Settings: "settings",
  Hall: "hall",
  Farewell: "farewell",
  Dev: "dev",
} as const;
export const Route = ROUTE_TOKENS;
export type Route = (typeof Route)[keyof typeof Route];

/** The screens each route shows: `Dev` (the replay harness, `?dev=replays`) shows the menu and the game shell too, as the old page did. */
const SCREENS: Record<Route, Route[]> = {
  [Route.MainMenu]: [Route.MainMenu],
  [Route.Setup]: [Route.Setup],
  [Route.Lobby]: [Route.Lobby],
  [Route.Playing]: [Route.Playing],
  [Route.Settings]: [Route.Settings],
  [Route.Hall]: [Route.Hall],
  [Route.Farewell]: [Route.Farewell],
  [Route.Dev]: [Route.Dev, Route.MainMenu, Route.Lobby, Route.Playing],
};

export interface Router {
  /** Shows `route` and hides every other screen. */
  go(route: Route): void;
  /** The route on show. */
  current(): Route;
  /** Runs `listener` after every change of route; returns its unsubscribe. */
  onChange(listener: (route: Route, from: Route) => void): () => void;
}

/** Mounts the router over the `[data-screen]` sections of `root`; the first route shows at once. */
export function mountRouter(root: HTMLElement, first: Route = Route.MainMenu): Router {
  const screens = Array.from(root.querySelectorAll<HTMLElement>("[data-screen]"));
  const listeners = new Set<(route: Route, from: Route) => void>();
  let route: Route = first;
  const show = (next: Route): void => {
    const shown = new Set<string>(SCREENS[next]);
    for (const el of screens) el.hidden = !shown.has(el.dataset.screen ?? "");
    root.dataset.route = next;
  };
  show(route);
  return {
    go(next) {
      const from = route;
      route = next;
      show(next);
      for (const listener of listeners) listener(next, from);
    },
    current: () => route,
    onChange(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
