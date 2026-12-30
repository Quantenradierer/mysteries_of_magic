// Minimal deterministic PNG encoder (RGBA, 8 bit, no filters) and a nearest-neighbour scaler.
import { deflateSync } from "node:zlib";

export interface Image {
  width: number;
  height: number;
  /** RGBA, row-major, width * height * 4 bytes. */
  rgba: Uint8Array;
}

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE[(c ^ b) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

export function encodePng(img: Image): Buffer {
  const { width, height, rgba } = img;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    raw.set(rgba.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head[8] = 8;
  head[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

export function blank(width: number, height: number): Image {
  return { width, height, rgba: new Uint8Array(width * height * 4) };
}

/** Copy `src` into `dst` at (x, y), replacing pixels (no blending); clipped to `dst`. */
export function blit(dst: Image, src: Image, x: number, y: number): void {
  for (let sy = 0; sy < src.height; sy++) {
    const dy = y + sy;
    if (dy < 0 || dy >= dst.height) continue;
    for (let sx = 0; sx < src.width; sx++) {
      const dx = x + sx;
      if (dx < 0 || dx >= dst.width) continue;
      const s = (sy * src.width + sx) * 4;
      const d = (dy * dst.width + dx) * 4;
      dst.rgba.set(src.rgba.subarray(s, s + 4), d);
    }
  }
}

/** Source-over of `src` onto `dst` at (x, y) with straight alpha; opaque pixels stay palette-exact. */
export function overlay(dst: Image, src: Image, x: number, y: number): void {
  for (let sy = 0; sy < src.height; sy++) {
    for (let sx = 0; sx < src.width; sx++) {
      const s = (sy * src.width + sx) * 4;
      if (src.rgba[s + 3] === 0) continue;
      const dx = x + sx;
      const dy = y + sy;
      if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue;
      const d = (dy * dst.width + dx) * 4;
      const sa = src.rgba[s + 3]!;
      if (sa === 255 || dst.rgba[d + 3] === 0) {
        dst.rgba.set(src.rgba.subarray(s, s + 4), d);
        continue;
      }
      const da = dst.rgba[d + 3]!;
      const oa = sa + Math.floor((da * (255 - sa) + 127) / 255);
      for (let c = 0; c < 3; c++) {
        const sc = src.rgba[s + c]!;
        const dc = dst.rgba[d + c]!;
        dst.rgba[d + c] = Math.round((sc * sa * 255 + dc * da * (255 - sa)) / (oa * 255));
      }
      dst.rgba[d + 3] = oa;
    }
  }
}

export function scaleNearest(img: Image, k: number): Image {
  const out = blank(img.width * k, img.height * k);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const s = ((Math.floor(y / k) * img.width) + Math.floor(x / k)) * 4;
      out.rgba.set(img.rgba.subarray(s, s + 4), (y * out.width + x) * 4);
    }
  }
  return out;
}

export function fill(img: Image, r: number, g: number, b: number, a = 255): void {
  for (let i = 0; i < img.rgba.length; i += 4) {
    img.rgba[i] = r;
    img.rgba[i + 1] = g;
    img.rgba[i + 2] = b;
    img.rgba[i + 3] = a;
  }
}

/** Luma 0..255 of an RGB pixel (integer Rec. 601). */
export function luma(r: number, g: number, b: number): number {
  return (r * 299 + g * 587 + b * 114) / 1000;
}
