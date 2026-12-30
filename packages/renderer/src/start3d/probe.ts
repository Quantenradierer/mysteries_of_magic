// What draws WebGL here, found out before three.js is fetched. A software renderer would hold up the menu for seconds to draw
// what the page's picture of the scene shows already, so the start screen treats it like no WebGL at all.
export const WEBGL = { none: 0, software: 1, hardware: 2 } as const;
export type WebGLKind = (typeof WEBGL)[keyof typeof WEBGL];

/** Names of renderers that draw on the processor. */
export const isSoftware = (name: string): boolean => /swiftshader|llvmpipe|software|basic render/i.test(name);

export function webglKind(): WebGLKind {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return WEBGL.none;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return isSoftware(name) ? WEBGL.software : WEBGL.hardware;
}
