// Palette handling: named colours per plane, `var(--name)` substitution and literal checks (T-865).

export type Plane = "solarius" | "lunarius";
export const PLANES: readonly Plane[] = ["solarius", "lunarius"];

/** Colour name to `#rrggbb`, for each plane. Both planes define exactly the same names. */
export type PaletteFile = Record<Plane, Record<string, string>>;

export type Rgb = readonly [number, number, number];

export function parsePalette(json: string): PaletteFile {
  const raw = JSON.parse(json) as Partial<PaletteFile>;
  for (const plane of PLANES) {
    const table = raw[plane];
    if (!table) throw new Error(`palette.json: missing plane "${plane}"`);
    for (const [name, value] of Object.entries(table)) {
      if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`palette.json: bad colour name "${name}"`);
      if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`palette.json: ${plane}/${name} is not #rrggbb: ${value}`);
    }
  }
  const a = Object.keys(raw.solarius!).sort().join(",");
  const m = Object.keys(raw.lunarius!).sort().join(",");
  if (a !== m) throw new Error("palette.json: solarius and lunarius must define the same colour names");
  return raw as PaletteFile;
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const VAR = /var\(\s*--([a-z0-9-]+)\s*\)/g;

/** The colour literals that are not allowed in a source: hex, rgb(), hsl() and named colours. */
function findLiteral(svg: string): string | undefined {
  const hex = /#[0-9a-fA-F]{3,8}\b/.exec(svg);
  if (hex) return hex[0];
  const fn = /\b(rgba?|hsla?)\(/.exec(svg);
  if (fn) return fn[0];
  const named = /\b(?:fill|stroke|stop-color|flood-color)\s*[=:]\s*["']?\s*([a-zA-Z]+)\b/g;
  for (let m = named.exec(svg); m; m = named.exec(svg)) {
    const v = m[1]!.toLowerCase();
    if (v !== "none" && v !== "var" && v !== "url" && v !== "inherit") return m[1];
  }
  return undefined;
}

/**
 * Replace every `var(--name)` with the plane's colour. Throws (naming `file`) on an unknown name or
 * on a colour literal, because art may only use the palette.
 */
export function substitute(svg: string, palette: PaletteFile, plane: Plane, file: string): string {
  const literal = findLiteral(svg);
  if (literal) throw new Error(`${file}: colour literal "${literal}" is outside the palette; use var(--name)`);
  const table = palette[plane];
  return svg.replace(VAR, (_all, name: string) => {
    const hex = table[name];
    if (hex === undefined) throw new Error(`${file}: unknown palette colour --${name}`);
    return hex;
  });
}

/** The names a source uses, for reports. */
export function usedNames(svg: string): string[] {
  const out = new Set<string>();
  for (const m of svg.matchAll(VAR)) out.add(m[1]!);
  return [...out].sort();
}

/** Packed `0xrrggbb` for a palette plane, for pixel checks. */
export function paletteRgb(palette: PaletteFile, plane: Plane): Map<number, string> {
  const out = new Map<number, string>();
  for (const [name, hex] of Object.entries(palette[plane])) {
    const key = parseInt(hex.slice(1), 16);
    if (!out.has(key)) out.set(key, name);
  }
  return out;
}
