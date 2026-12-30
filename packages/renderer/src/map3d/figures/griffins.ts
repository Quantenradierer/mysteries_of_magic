// Griffins (docs/art/models-3d.md, D): eagle in front, lion behind, with a steppefolk spearman in the saddle.
import { type Kit, shape } from "../kit";
import { type Ring, smooth, sweep, type V3 } from "../shapes";
import { ragged } from "./body";
import type { Finished } from "./finished";
import { STEPPEFOLK } from "./steppefolk";
import { flesh, hide, pelt } from "./pelt";
import { CAVALRY } from "./sets";
import { both, type EquipmentSet, shade, soldier } from "./soldier";
import { blanket, chestStrap, riderSpear, saddle, swoop, talons } from "./special-riding";
import { featherWing } from "./special-wings";

const LION = 0xdba452;
const LION_BACK = 0xb87c38;
const PLUME = 0xa9713a;
const WHITE = 0xf7f1e2;
const BEAK = 0xf6bb34;
const CLAW = 0x4a3c34;
const TUFT = 0x7a4626;

const SET: EquipmentSet = {
  ...CAVALRY,
  gait: { walk: "fly", strike: "bite", own: { strike: swoop } },
  dress: (banner) => ({ tunic: banner, sleeve: 0xf0dcae }),
  covers: "hair",
  shoulders: false,
  head: STEPPEFOLK.own!.spearmen!.head!,
  chest(k, f) {
    const { chest, shoulder } = f.m;
    k.add(sweep([{ at: [0, chest.y - 0.02, 0], w: chest.w * 1.1, h: chest.h * 1.12 }, { at: [0, shoulder.y + 0.006, 0], w: chest.w * 1.06, h: chest.h }, { at: [0, shoulder.y + 0.036, 0], w: 0.046, h: 0.042 }], { sides: 10, ends: ["open", "open"], square: 2.3 }), (x, _y, z) => (z > 0 && Math.abs(x) < 0.03 ? f.banner : 0xb07a46), { crisp: true });
  },
  weapon: (k, f) => riderSpear(k, f.m, { wood: 0xa8743c, flag: f.banner, blade: 1.15 }),
};

function frontLeg(k: Kit, s: 1 | -1): void {
  const top: V3 = [s * 0.075, 0.37, 0.14];
  const knee: V3 = [s * 0.092, 0.19, 0.115];
  const foot: V3 = [s * 0.094, 0.012, 0.16];
  k.part(s > 0 ? "legL" : "legR", top, () => {
    // Feathered to the knee, bare and yellow below.
    k.add(ragged(sweep([{ at: [knee[0], knee[1] - 0.012, knee[2]], w: 0.042, h: 0.046 }, { at: [s * 0.09, 0.27, 0.115], w: 0.056, h: 0.066 }, { at: top, w: 0.05, h: 0.07 }], { sides: 8, ends: ["open", 0.01] }), 8, 0.02), PLUME);
    k.part(s > 0 ? "shinL" : "shinR", knee, () => {
      k.add(sweep([{ at: [knee[0], knee[1] + 0.02, knee[2]], w: 0.025 }, { at: [s * 0.093, 0.1, 0.132], w: 0.02 }, { at: [foot[0], foot[1] + 0.02, foot[2]], w: 0.024 }], { sides: 6, ends: ["open", "open"] }), BEAK);
      talons(k, foot, s, BEAK, CLAW, 0.95);
    });
  });
}

function backLeg(k: Kit, s: 1 | -1): void {
  const top: V3 = [s * 0.06, 0.38, -0.17];
  const knee: V3 = [s * 0.082, 0.165, -0.225];
  const paw: V3 = [s * 0.084, 0.03, -0.185];
  k.part(s > 0 ? "legBL" : "legBR", top, () => {
    k.add(flesh([{ at: top, w: 0.05, h: 0.085 }, { at: [s * 0.084, 0.29, -0.145], w: 0.052, h: 0.075 }, { at: [s * 0.084, 0.215, -0.185], w: 0.034, h: 0.042 }, { at: knee, w: 0.026, h: 0.03 }], 5, { sides: 7, ends: ["open", 0.012] }), LION);
    k.part(s > 0 ? "shinBL" : "shinBR", knee, () => {
      k.add(sweep([{ at: knee, w: 0.026, h: 0.029 }, { at: [s * 0.084, 0.09, -0.21], w: 0.024 }, { at: [paw[0], 0.045, paw[2]], w: 0.03 }], { sides: 6, ends: ["open", "open"] }), LION);
      k.add(sweep([{ at: [paw[0], 0.03, -0.215], w: 0.03, h: 0.026 }, { at: [paw[0], 0.034, -0.175], w: 0.042, h: 0.033 }, { at: [paw[0], 0.024, -0.125], w: 0.038, h: 0.022 }], { sides: 7, ends: [0.008, 0.014], square: 2.5 }), shade(LION, 1.08));
      for (const i of [-1, 0, 1]) k.add(shape.cone(0.008, 0.026, 3), CLAW, { x: paw[0] + i * 0.022, y: 0.016, z: -0.108 - Math.abs(i) * 0.006, rx: 1.75 });
    });
  });
}

const NECK: readonly Ring[] = [{ at: [0, 0.4, 0.14], w: 0.112, h: 0.124 }, { at: [0, 0.52, 0.21], w: 0.092, h: 0.1 }, { at: [0, 0.62, 0.26], w: 0.07, h: 0.074 }, { at: [0, 0.69, 0.285], w: 0.062, h: 0.064 }];

function head(k: Kit): void {
  k.part("head", [0, 0.66, 0.27], () => {
    k.group({ y: 0.7, z: 0.3, rx: 0.1, s: 1.3 }, () => {
      k.add(sweep([{ at: [0, -0.02, -0.062], w: 0.045, h: 0.05 }, { at: [0, 0.006, -0.02], w: 0.064, h: 0.062 }, { at: [0, 0.008, 0.026], w: 0.057, h: 0.054 }, { at: [0, 0, 0.06], w: 0.038, h: 0.04 }], { sides: 9, ends: [0.012, 0.01] }), WHITE);
      // The beak: a high bridge and a sharp hook.
      k.add(sweep([{ at: [0, 0.004, 0.044], w: 0.039, h: 0.038 }, { at: [0, 0.004, 0.094], w: 0.029, h: 0.033 }, { at: [0, -0.016, 0.134], w: 0.017, h: 0.023 }, { at: [0, -0.05, 0.146], w: 0.007, h: 0.01 }, { at: [0, -0.074, 0.138], w: 0.001 }], { sides: 7, ends: ["open", "open"] }), (_x, _y, z) => (z < 0.058 ? shade(BEAK, 0.86) : BEAK), { shine: 0.25 });
      k.part("jaw", [0, -0.024, 0.02], () => k.add(sweep([{ at: [0, -0.034, 0.02], w: 0.032, h: 0.014 }, { at: [0, -0.034, 0.08], w: 0.022, h: 0.012 }, { at: [0, -0.03, 0.118], w: 0.006, h: 0.006 }], { sides: 6, ends: [0.006, 0.004] }), shade(BEAK, 0.84)));
      both((s) => {
        k.add(shape.ball(0.0165, 7), 0xffb21e, { x: s * 0.048, y: 0.016, z: 0.036, s: [0.6, 1, 1] });
        k.add(shape.gem(0.011), 0x1d1410, { x: s * 0.0565, y: 0.016, z: 0.041, s: [0.5, 1, 1] });
        // A stern brow, and tufts like ears.
        k.add(sweep([{ at: [s * 0.022, 0.034, 0.074], w: 0.009 }, { at: [s * 0.05, 0.042, 0.036], w: 0.013 }, { at: [s * 0.062, 0.042, -0.012], w: 0.006 }], { sides: 5, ends: [0.003, 0.004] }), shade(WHITE, 0.9));
        k.add(sweep([{ at: [s * 0.04, 0.045, -0.022], w: 0.021, h: 0.012 }, { at: [s * 0.058, 0.09, -0.05], w: 0.019, h: 0.009 }, { at: [s * 0.068, 0.145, -0.092], w: 0.001 }], { sides: 5, ends: ["open", "open"] }), PLUME);
      });
    });
  });
}

function griffin(k: Kit, banner: number): void {
  const lion = hide(LION_BACK, LION, shade(LION, 1.14));
  const plume = hide(shade(PLUME, 0.84), PLUME, shade(PLUME, 1.14));
  k.add(sweep([{ at: [0, 0.39, -0.25], w: 0.055, h: 0.055 }, { at: [0, 0.39, -0.2], w: 0.1, h: 0.098 }, { at: [0, 0.375, -0.1], w: 0.1, h: 0.092 }, { at: [0, 0.378, 0.01], w: 0.112, h: 0.106 }, { at: [0, 0.4, 0.12], w: 0.124, h: 0.128 }, { at: [0, 0.43, 0.2], w: 0.1, h: 0.105 }], { sides: 10, ends: [0.02, 0.035] }), (x, y, z, n) => (z > 0.02 ? plume : lion)(x, y, z, n));
  both((s) => {
    frontLeg(k, s);
    backLeg(k, s);
    featherWing(k, s, {
      root: [0.085, 0.45, -0.08], elbow: [0.23, 0.62, -0.13], wrist: [0.37, 0.85, -0.09], hand: [0.45, 0.97, -0.13],
      first: [0.55, 0.8, -0.45], middle: [0.45, 0.02, -1], last: [0.2, -0.45, -0.9], long: [0.32, 0.36, 0.25],
      arm: PLUME, covert: 0xc98f4c, quill: 0xecd3a0, tips: TUFT, thick: 1.15,
    });
  });
  k.part("neck", [0, 0.46, 0.15], () => {
    k.soft((_x, y) => (y - 0.4) / 0.14, () => {
      k.add(sweep(NECK, { sides: 10, ends: ["open", 0.01] }), WHITE);
      // A ruff of feathers that lap over each other, cream where it meets the brown breast.
      pelt(k, NECK, [{ t: 0.24, from: -3.4, to: 0.3, n: 10 }, { t: 0.46, from: -3.5, to: 0.4, n: 9 }, { t: 0.7, from: -3.6, to: 0.5, n: 8 }], (t) => ({ long: 0.105 - t * 0.03, w: 0.032 - t * 0.008, flow: [0, -1, -0.12], lift: 0.16, ridge: 0.3, colour: t < 0.3 ? 0xe9d2a2 : WHITE, tip: t < 0.3 ? 0xc99a5a : 0xe4dccb, flat: true }));
    });
    head(k);
  });
  k.part("tail", [0, 0.41, -0.25], () => {
    k.soft((_x, _y, z) => (-0.24 - z) / 0.06, () => k.add(sweep(smooth([{ at: [0, 0.41, -0.235], w: 0.026 }, { at: [0, 0.38, -0.33], w: 0.02 }, { at: [0, 0.385, -0.42], w: 0.0175 }], 5), { sides: 6, ends: ["open", "open"] }), LION));
    k.part("tailEnd", [0, 0.385, -0.42], () => {
      k.add(sweep(smooth([{ at: [0, 0.385, -0.42], w: 0.0175 }, { at: [0, 0.42, -0.475], w: 0.0165 }, { at: [0, 0.48, -0.503], w: 0.016 }, { at: [0, 0.53, -0.5], w: 0.015 }], 5), { sides: 6, ends: ["open", "open"] }), LION);
      k.add(sweep([{ at: [0, 0.515, -0.502], w: 0.018 }, { at: [0, 0.57, -0.495], w: 0.042 }, { at: [0, 0.655, -0.455], w: 0.002 }], { sides: 6, ends: ["open", "open"] }), TUFT, { facet: true });
    });
  });
  blanket(k, { y: 0.385, z: -0.02, half: 0.118, high: 0.11, drop: 0.115, long: 0.19, colour: banner, trim: 0xf0dcae, points: true });
  saddle(k, 0.494, -0.02, 0xa8693a);
  chestStrap(k, { y: 0.375, z: 0.12, w: 0.128, h: 0.142, colour: 0x8a4e2c });
}

export const griffins: Finished = {
  gait: SET.gait,
  wide: true,
  build(k, banner) {
    griffin(k, banner);
    soldier(k, STEPPEFOLK, SET, banner, { y: 0.508, z: -0.03, spread: 0.142 });
  },
};
