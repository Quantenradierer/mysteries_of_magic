// Helpers for terrain sources. Art is authored in a 48 x 48 viewBox, using only `var(--name)` colours.

export const wrapDoc = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" shape-rendering="geometricPrecision">${body}</svg>`;

/**
 * Draw `body` nine times, shifted by -48, 0 and +48 on each axis. The viewBox clips the copies, so anything
 * that crosses an edge reappears on the opposite side: the tile is seamless by construction.
 */
export function tileWrap(body: string): string {
  const copies: string[] = [];
  for (const dy of [-48, 0, 48]) {
    for (const dx of [-48, 0, 48]) {
      copies.push(dx === 0 && dy === 0 ? body : `<g transform="translate(${dx} ${dy})">${body}</g>`);
    }
  }
  return copies.join("");
}

/** Small deterministic generator for scattering marks (not the simulation RNG; art only). */
export function lcg(seed: number): () => number {
  let s = (seed * 2654435761) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A filled axis-aligned rectangle in a palette colour (whole 2-unit pixels at 1x are 2 units wide). */
export const rect = (x: number, y: number, w: number, h: number, colour: string): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="var(--${colour})"/>`;

const f = (n: number): string => (Math.round(n * 100) / 100).toString();

/** A seamless gradient (from, to, from: the edges match so the tile wraps) in userSpaceOnUse units; id must be unique in the document. */
export function gradient(id: string, from: string, to: string, x1 = 0, y1 = 0, x2 = 0, y2 = 48): string {
  return (
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
    `<stop offset="0" stop-color="var(--${from})"/><stop offset="0.5" stop-color="var(--${to})"/><stop offset="1" stop-color="var(--${from})"/></linearGradient>`
  );
}

/**
 * Soft blobs: `count` ellipses in one colour, blurred, drawn with wrap-around so the tile stays seamless.
 * The blur runs over all nine copies, so the result is seamless too.
 */
export function softBlobs(
  id: string,
  r: () => number,
  count: number,
  colour: string,
  size: [number, number],
  opacity: number,
  blur: number,
  stretch = 1,
): string {
  let body = "";
  for (let i = 0; i < count; i++) {
    const rx = size[0] + r() * (size[1] - size[0]);
    const ry = (rx * (0.55 + r() * 0.45)) / stretch;
    const rot = Math.floor(r() * 180);
    const x = r() * 48;
    const y = r() * 48;
    body += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${rot} ${f(x)} ${f(y)})"/>`;
  }
  const wrapped = tileWrap(body);
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-14" y="-14" width="76" height="76">` +
    `<feGaussianBlur stdDeviation="${blur}"/></filter>` +
    `<g filter="url(#${id})" fill="var(--${colour})" opacity="${opacity}">${wrapped}</g>`
  );
}

/** Soft wave/caustic streaks: thin curved strokes, lightly blurred, wrapped. */
export function softStreaks(
  id: string,
  r: () => number,
  count: number,
  colour: string,
  len: [number, number],
  width: number,
  opacity: number,
  blur: number,
): string {
  let body = "";
  for (let i = 0; i < count; i++) {
    const l = len[0] + r() * (len[1] - len[0]);
    const x = r() * 48;
    const y = r() * 48;
    const bend = (r() - 0.5) * 4;
    body += `<path d="M${f(x)} ${f(y)} q${f(l / 2)} ${f(bend)} ${f(l)} ${f(bend * 0.4)}"/>`;
  }
  const wrapped = tileWrap(body);
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-14" y="-14" width="76" height="76">` +
    `<feGaussianBlur stdDeviation="${blur}"/></filter>` +
    `<g filter="url(#${id})" fill="none" stroke="var(--${colour})" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}">${wrapped}</g>`
  );
}

/**
 * Balanced soft blobs: one ellipse per cell of a `grid` x `grid` lattice (jittered, wrapped), all of nearly the same size.
 * Every variant has the same coverage and the same number of marks near each edge, so variants join without a grid.
 */
export function latticeBlobs(
  id: string,
  r: () => number,
  grid: number,
  colour: string,
  size: number,
  opacity: number,
  blur: number,
  stretch = 1,
  phase = 0,
): string {
  const cell = 48 / grid;
  let body = "";
  for (let gy = 0; gy < grid; gy++)
    for (let gx = 0; gx < grid; gx++) {
      const x = (gx + 0.5 + phase + (r() - 0.5) * 0.7) * cell;
      const y = (gy + 0.5 + phase + (r() - 0.5) * 0.7) * cell;
      const rx = size * (0.85 + r() * 0.3);
      const ry = (rx * (0.6 + r() * 0.3)) / stretch;
      const rot = Math.floor(r() * 180);
      body += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" transform="rotate(${rot} ${f(x)} ${f(y)})"/>`;
    }
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-14" y="-14" width="76" height="76">` +
    `<feGaussianBlur stdDeviation="${blur}"/></filter>` +
    `<g filter="url(#${id})" fill="var(--${colour})" opacity="${opacity}">${tileWrap(body)}</g>`
  );
}

/** Balanced streaks: one short curved stroke per lattice cell (jittered, wrapped). */
export function latticeStreaks(
  id: string,
  r: () => number,
  grid: number,
  colour: string,
  len: number,
  width: number,
  opacity: number,
  blur: number,
): string {
  const cell = 48 / grid;
  let body = "";
  for (let gy = 0; gy < grid; gy++)
    for (let gx = 0; gx < grid; gx++) {
      const x = (gx + 0.2 + r() * 0.5) * cell;
      const y = (gy + 0.2 + r() * 0.6) * cell;
      const l = len * (0.8 + r() * 0.4);
      const bend = (r() - 0.5) * 4;
      body += `<path d="M${f(x)} ${f(y)} q${f(l / 2)} ${f(bend)} ${f(l)} ${f(bend * 0.4)}"/>`;
    }
  return (
    `<filter id="${id}" filterUnits="userSpaceOnUse" x="-14" y="-14" width="76" height="76">` +
    `<feGaussianBlur stdDeviation="${blur}"/></filter>` +
    `<g filter="url(#${id})" fill="none" stroke="var(--${colour})" stroke-width="${width}" stroke-linecap="round" opacity="${opacity}">${tileWrap(body)}</g>`
  );
}

/** A flat, full-tile fill: no gradient, so tiles of one terrain meet without a seam. */
export const flat = (colour: string): string => `<rect width="48" height="48" fill="var(--${colour})"/>`;

const n2 = (n: number): string => (Math.round(n * 100) / 100).toString();

/** A transparent 48 x 48 feature sprite (tall features: crowns, peaks). Defines the blur filter `fb` used by the shape helpers. */
export const featureDoc = (body: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" shape-rendering="geometricPrecision">` +
  `<filter id="fb" x="-0.4" y="-0.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="1.3"/></filter>${body}</svg>`;

/**
 * A transparent feature sprite on a canvas larger than the tile: `w` x `h`, side margin m = (w - 48) / 2. The body is
 * drawn in tile coordinates (0..48), so it may reach m px past the left, right and lower edges and (h - m - 48) px above.
 */
export const bigDoc = (w: number, h: number, body: string): string => {
  const m = (w - 48) / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="geometricPrecision">` +
    `<filter id="fb" x="-0.4" y="-0.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="1.3"/></filter>` +
    `<g transform="translate(${m} ${h - m - 48})">${body}</g></svg>`
  );
};

/** A ground shadow made of stacked translucent ellipses (a blur would leave near-transparent pixels with noisy colour). */
export function groundShadow(cx: number, cy: number, rx: number, ry: number, colour: string): string {
  let s = "";
  for (const k of [1, 0.78, 0.56]) {
    s += `<ellipse cx="${n2(cx)}" cy="${n2(cy)}" rx="${n2(rx * k)}" ry="${n2(ry * k)}" fill="var(--${colour})" opacity="0.18"/>`;
  }
  return s;
}

/** A round tree crown: soft ground shadow, a dark rim, the body, and a soft highlight on the top left. */
export function crown(cx: number, cy: number, r: number, dark: string, mid: string, light: string): string {
  return (
    groundShadow(cx + r * 0.3, cy + r * 0.85, r * 0.95, r * 0.38, dark) +
    `<circle cx="${n2(cx)}" cy="${n2(cy)}" r="${n2(r)}" fill="var(--${dark})"/>` +
    `<circle cx="${n2(cx - r * 0.06)}" cy="${n2(cy - r * 0.08)}" r="${n2(r * 0.88)}" fill="var(--${mid})"/>` +
    `<circle cx="${n2(cx - r * 0.3)}" cy="${n2(cy - r * 0.32)}" r="${n2(r * 0.45)}" fill="var(--${light})" opacity="0.75" filter="url(#fb)"/>`
  );
}

/**
 * A sharp peak with its base at (cx, by), width w and height h: lit left face, shaded right face (a hard split down the
 * ridge), an optional snow cap, and a soft ground shadow. Colours are palette names.
 */
export function peak(
  cx: number,
  by: number,
  w: number,
  h: number,
  c: { dark: string; mid: string; light: string; snowLight?: string; snowDark?: string },
): string {
  const top = by - h;
  const l = cx - w / 2;
  const rr = cx + w / 2;
  const rx = cx + w * 0.06; // the ridge leans a little to the right
  const P = (x: number, y: number): string => `${n2(x)} ${n2(y)}`;
  let s = groundShadow(cx + w * 0.2, by + 0.5, w * 0.6, h * 0.12, c.dark);
  // Silhouette with a shoulder on each side, so it reads as a rugged peak and not a triangle.
  s += `<path d="M${P(l, by)} L${P(l + w * 0.16, by - h * 0.34)} L${P(rx - w * 0.07, by - h * 0.62)} L${P(rx, top)} L${P(rx + w * 0.1, by - h * 0.6)} L${P(rr - w * 0.14, by - h * 0.3)} L${P(rr, by)} Z" fill="var(--${c.dark})"/>`;
  // Lit left face.
  s += `<path d="M${P(l + 0.8, by - 0.4)} L${P(l + w * 0.17, by - h * 0.33)} L${P(rx - w * 0.07, by - h * 0.61)} L${P(rx - 0.2, top + 1.2)} L${P(cx - w * 0.04, by - h * 0.3)} L${P(cx + w * 0.02, by - 0.4)} Z" fill="var(--${c.light})"/>`;
  // Shaded right face, with a darker lower facet for depth.
  s += `<path d="M${P(cx + w * 0.02, by - 0.4)} L${P(cx - w * 0.04, by - h * 0.3)} L${P(rx - 0.2, top + 1.2)} L${P(rx + w * 0.1, by - h * 0.59)} L${P(rr - w * 0.15, by - h * 0.3)} L${P(rr - 0.8, by - 0.4)} Z" fill="var(--${c.mid})"/>`;
  s += `<path d="M${P(cx + w * 0.02, by - 0.4)} L${P(cx + w * 0.12, by - h * 0.42)} L${P(rr - w * 0.15, by - h * 0.3)} L${P(rr - 0.8, by - 0.4)} Z" fill="var(--${c.dark})" opacity="0.7"/>`;
  // A crease down the ridge.
  s += `<path d="M${P(rx - 0.2, top + 1.2)} L${P(cx - w * 0.04, by - h * 0.3)} L${P(cx + w * 0.02, by - 0.4)}" fill="none" stroke="var(--${c.dark})" stroke-width="0.8" stroke-linejoin="round" opacity="0.8"/>`;
  if (c.snowLight) {
    const ty = top + h * 0.44;
    const lw = w * 0.2;
    const rw = w * 0.2;
    // Zigzag lower edge across both faces; shaded half first, lit half over it.
    s +=
      `<path d="M${P(rx - 0.2, top)} L${P(rx + rw, ty - h * 0.05)} L${P(rx + rw * 0.55, ty + h * 0.03)} L${P(rx + rw * 0.2, ty - h * 0.02)} L${P(rx, ty + h * 0.07)} Z" fill="var(--${c.snowDark ?? c.snowLight})"/>` +
      `<path d="M${P(rx, top)} L${P(rx - lw, ty - h * 0.04)} L${P(rx - lw * 0.55, ty + h * 0.03)} L${P(rx - lw * 0.2, ty - h * 0.01)} L${P(rx, ty + h * 0.07)} Z" fill="var(--${c.snowLight})"/>`;
  }
  return s;
}

/** A 48 x 48 ground texture document: like `wrapDoc`, and it defines the blur filter `fb` the shape helpers use. */
export const texDoc = (body: string): string =>
  wrapDoc(`<filter id="fb" x="-0.4" y="-0.4" width="1.8" height="1.8"><feGaussianBlur stdDeviation="1.3"/></filter>${body}`);

/**
 * One shape per cell of a `grid` x `grid` lattice (jittered, wrapped on all sides). `fn` draws a shape centred at (x, y)
 * with a random source `r` and the cell size. Use a fixed seed for every variant: the shared layer then crosses tile
 * edges identically, so variants join cleanly.
 */
export function lattice(seed: number, grid: number, fn: (x: number, y: number, r: () => number, cell: number) => string, phase = 0, jitter = 0.7): string {
  const r = lcg(seed);
  const cell = 48 / grid;
  let body = "";
  for (let gy = 0; gy < grid; gy++)
    for (let gx = 0; gx < grid; gx++) {
      const x = (gx + 0.5 + phase + (r() - 0.5) * jitter) * cell;
      const y = (gy + 0.5 + phase + (r() - 0.5) * jitter) * cell;
      body += fn(x, y, r, cell);
    }
  return tileWrap(body);
}

/**
 * A `lattice` whose inner marks change with the variant: a cell whose mark stays clear of the tile edge in both drawings
 * (`reach` px around its centre) is drawn anew for every variant, the others are shared, so the tiles still join.
 * Variant 0 is the plain lattice.
 */
export function latticeInner(seed: number, variant: number, grid: number, reach: number, fn: (x: number, y: number, r: () => number, cell: number) => string, phase = 0, jitter = 0.7): string {
  const shared = lcg(seed);
  const own = lcg(seed * 31 + variant * 977);
  const cell = 48 / grid;
  const clear = (x: number, y: number): boolean => Math.min(x, y) - reach > 0.5 && Math.max(x, y) + reach < 47.5;
  const at = (g: number, r: () => number): number => (((g + 0.5 + phase + (r() - 0.5) * jitter) * cell) % 48 + 48) % 48;
  let body = "";
  for (let gy = 0; gy < grid; gy++)
    for (let gx = 0; gx < grid; gx++) {
      const x = at(gx, shared), y = at(gy, shared);
      const mark = fn(x, y, shared, cell);
      const ox = at(gx, own), oy = at(gy, own);
      body += variant > 0 && clear(x, y) && clear(ox, oy) ? fn(ox, oy, own, cell) : mark;
    }
  return tileWrap(body);
}

/** `count` shapes placed inside the tile interior (10..38), never touching an edge: the part that differs per variant. */
export function interior(r: () => number, count: number, fn: (x: number, y: number, r: () => number) => string): string {
  let body = "";
  for (let i = 0; i < count; i++) body += fn(10 + r() * 28, 10 + r() * 28, r);
  return body;
}

/** Shorthand: an ellipse in a palette colour, optional opacity, rotation (degrees) and blur filter. */
export function oval(x: number, y: number, rx: number, ry: number, colour: string, opacity = 1, rot = 0, blur = false): string {
  return (
    `<ellipse cx="${n2(x)}" cy="${n2(y)}" rx="${n2(rx)}" ry="${n2(ry)}" fill="var(--${colour})" opacity="${opacity}"` +
    `${rot ? ` transform="rotate(${rot} ${n2(x)} ${n2(y)})"` : ""}${blur ? ' filter="url(#fb)"' : ""}/>`
  );
}

/** A corner of a relief mesh: ground position and height. */
export type V3 = [number, number, number];

/** One facet: the shade between two neighbouring palette colours is a translucent layer of the lighter one. */
export function facet(points: string, ramp: readonly string[], light: number): string {
  const at = Math.max(0, Math.min(ramp.length - 1.001, light * (ramp.length - 1)));
  const low = Math.floor(at);
  const mix = Math.round((at - low) * 8) / 8;
  const path = (colour: string, opacity: number): string =>
    `<path d="M${points} Z" fill="var(--${colour})" stroke="var(--${colour})" stroke-width="0.35" stroke-linejoin="round"${opacity < 1 ? ` opacity="${opacity}"` : ""}/>`;
  return path(ramp[low]!, 1) + (mix > 0 ? path(ramp[low + 1]!, mix) : "");
}
