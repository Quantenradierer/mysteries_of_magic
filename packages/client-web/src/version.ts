/** Build-time client git SHA injected by Vite (`__CLIENT_VERSION__`). */
export const CLIENT_VERSION: string =
  typeof __CLIENT_VERSION__ !== "undefined" ? __CLIENT_VERSION__ : "dev";
