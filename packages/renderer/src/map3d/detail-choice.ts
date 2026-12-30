// Which of the two sets of 3D models the game shows (docs/art/high-detail.md). No three.js here: the page sets it at any time.
import { isSoftware } from "../start3d/probe";

/** `auto` takes the high set on a real graphics card with a mouse, and the low one on phones and software renderers. */
export type ModelDetail = "auto" | "very-high" | "high" | "low";
export type ActiveDetail = "low" | "high" | "very-high";

let chosen: ModelDetail = "auto";
const listeners = new Set<() => void>();

/** Sets the detail of all 3D views, also of those that are open. */
export function setModelDetail(detail: ModelDetail): void {
  if (detail === chosen) return;
  chosen = detail;
  for (const tell of [...listeners]) tell();
}

/** Calls `tell` when the choice changes; returns how to stop that. */
export function onModelDetail(tell: () => void): () => void {
  listeners.add(tell);
  return () => void listeners.delete(tell);
}

/** Which detail tier a view that draws with `gl` uses. */
export function detailLevel(gl: WebGLRenderingContext | WebGL2RenderingContext): ActiveDetail {
  if (typeof Worker === "undefined") return "low";
  if (chosen === "very-high") return "very-high";
  if (chosen !== "auto") return chosen === "high" ? "high" : "low";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const fine = !(info && isSoftware(String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))) && !window.matchMedia("(pointer: coarse)").matches;
  return fine ? "high" : "low";
}

/** Whether a view that draws with `gl` shows the high (or very-high) set. */
export function wantsHigh(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  return detailLevel(gl) !== "low";
}

/** Whether a view that draws with `gl` shows the very-high set. */
export function wantsVeryHigh(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  return detailLevel(gl) === "very-high";
}
