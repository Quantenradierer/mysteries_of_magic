// Life, Death, Arcane and Sorcery creature figures (48x48, facing right, feet at y=42).
import { INK, glow, mix, n, shadow, type Doc } from "./figure-kit.ts";
import { MET, RACES, type Race } from "./unit-parts.ts";
import { shield, staff, sword, spear } from "./unit-gear.ts";
import { person } from "./unit-person.ts";
import { eyeGlow, dragon, nightmare, quad, wing } from "./unit-beasts.ts";
import { REALM, aura, big, claws, eyes, ghostly } from "./unit-fx.ts";

const HM = RACES["human"]!;

// ---- genies (shared with the chaos set) ----
export function genie(d: Doc, o: { skin: string; hair: string; tail: string; tail2: string; hat: string; glowc: string; weapon: "none" | "scimitar" }): void {
  shadow(d, 24, 42.4, 8, 1.8, 0.14);
  // swirling lower body
  d.shape("path", `d="M16 31 Q12 36 15 40 Q20 43.4 27 41 Q35 39 31.6 34 Q30 31.6 30 30 Z"`, o.tail, { dir: [0, 0, 0.6, 1], op: 0.92 });
  d.shape("path", `d="M18 35 Q22 38.4 28.4 36.4 Q26 40.4 21 40.4 Q17 39 18 35 Z"`, o.tail2, { sw: 0.3, op: 0.8 });
  d.add(`<path d="M13.4 38 Q9 38 8.6 41 Q12 40 15 41.6" fill="${o.tail}" opacity="0.8"/>`);
  // torso
  d.shape("path", `d="M17 30 Q16 22.6 19.4 21 L29 21 Q32.6 22.6 31 30 Q24 33.4 17 30 Z"`, o.skin, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M19.4 28.4 L29 28.4 L29.6 30.4 Q24 32.6 18.8 30.4 Z"`, MET.gold, { sw: 0.4 });
  // arms crossed / one raised
  d.line(`M18.6 23 Q14 27 18 30`, o.skin, 3.2);
  d.shape("circle", `cx="18.4" cy="30.2" r="1.5"`, o.skin, { sw: 0.4 });
  d.line(`M29.6 23 Q34.6 22 35.4 17.4`, o.skin, 3.2);
  d.shape("circle", `cx="35.4" cy="16.8" r="1.5"`, o.skin, { sw: 0.4 });
  d.shape("path", `d="M17.4 23.6 L20.4 23.6 L20.4 25.4 L17.4 25.4 Z M28 23.6 L31 23.6 L31 25.4 L28 25.4 Z"`, MET.gold, { sw: 0.3 });
  if (o.weapon === "scimitar") {
    d.line(`M35.6 16.4 Q41 10 37 5.4`, "#e8eef8", 1.4);
    d.line(`M35.4 16.8 L35.8 18.4`, MET.gold, 1.2);
  }
  // head and turban
  d.shape("circle", `cx="24.4" cy="15.4" r="4.5"`, o.skin, { dir: [0, 0, 1, 1] });
  d.add(`<circle cx="26.6" cy="15" r="0.7" fill="${INK}"/><path d="M26 18 Q27.6 18.6 28.6 17.6" stroke="${INK}" stroke-width="0.5" fill="none"/>`);
  d.shape("path", `d="M19.4 14 Q19.6 8 24.6 7.6 Q29.6 8 29.4 14 Q24.4 11.2 19.4 14 Z"`, o.hat, { sw: 0.6 });
  d.shape("path", `d="M20.2 11 Q24.4 9.4 28.8 11.2"`, o.hat, { sw: 0 });
  glow(d, 24.4, 8.6, 1, o.glowc);
  // hair tail
  d.line(`M19.6 16 Q16.4 18 17 22`, o.hair, 1.2, { outline: false });
}

// ---- Life ----
function guardianSpirit(d: Doc): void {
  aura(d, "life", 24, 24, 20, 0.5);
  wing(d, 22, 22, 13, "#fff8e0", "feather", -1, -14);
  wing(d, 24, 22, 11, "#fff3cc", "feather", 1, 12);
  d.shape("path", `d="M20 28 Q14 35 8 40.4 Q17 41.6 25 37 Q29.6 33.6 29 27 Z"`, "#fff0c0", { dir: [0, 0, 0.5, 1], op: 0.82 });
  d.shape("path", `d="M18.4 22 Q18 19.4 22 19 L28 19.4 Q30.4 21 29.4 28 Q24 31 19 28.4 Z"`, "#fff8e4", { sw: 0.6 });
  d.shape("circle", `cx="24.6" cy="14.2" r="4.2"`, "#fff4d0", { sw: 0.6 });
  d.add(`<circle cx="26.4" cy="14" r="0.6" fill="#8a6a20"/><ellipse cx="24.8" cy="8.2" rx="4.2" ry="1.2" fill="none" stroke="${MET.gold}" stroke-width="0.9"/>`);
  d.line(`M28.4 22 Q32 24 34 22.6`, "#fff4d0", 2.4);
  spear(d, 34.4, 7, 38, MET.gold, "#ffe9a0");
  glow(d, 34.4, 5.6, 0.9, "#fff6c0");
}

function unicorn(d: Doc): void {
  aura(d, "life", 26, 26, 21, 0.4);
  shadow(d, 24, 42.4, 16, 2.4);
  quad(d, { head: "horse", body: "#f6f2f4", mane: "#d8b4ec", tail: "#d8b4ec", hoof: "#b8a8c0" });
  d.shape("path", `d="M39.4 17.6 L44.6 5.8 L41.8 18.4 Z"`, "#fff6c8", { sw: 0.45 });
  d.add(`<path d="M40.6 14 L42.8 13.4 M41.4 11.4 L43.4 10.8 M42.2 8.8 L43.8 8.4" stroke="#d8a838" stroke-width="0.4"/>`);
  glow(d, 44.6, 5.8, 0.7, "#fff6c0");
  d.add(`<path d="M12 22 L13.4 20.2 M9 26 L10.6 24.8 M29 12 l1.2 -1.4" stroke="#fff" stroke-width="0.6" opacity="0.8"/>`);
}

function angelBody(d: Doc, o: { robe: string; trim: string; wing: string; plate: boolean; flame: boolean }): void {
  wing(d, 21, 23, 20, o.wing, "feather", -1, -8);
  wing(d, 22, 23, 17, mix(o.wing, "#c8d8f0", 0.3), "feather", 1, -2);
  d.add(`<ellipse cx="24.8" cy="6.2" rx="4.6" ry="1.4" fill="none" stroke="${MET.gold}" stroke-width="1"/>`);
  person(d, HM, {
    torso: o.plate ? "plate" : "robe",
    hat: "none",
    cloth: o.robe,
    cloth2: o.trim,
    metal: o.plate ? "#e8d28a" : undefined,
    hb: [17, 29],
    hf: [34, 23],
    front: (dd) => {
      sword(dd, 34, 24, o.flame ? 21 : 17, 0.08, o.flame ? "#ffd070" : "#e8f0ff", MET.gold);
      if (o.flame) {
        dd.add(`<path d="M35 5 Q37.4 8.6 35.6 10.6 Q34.6 8.6 33.4 10.4 Q32.6 7.6 35 5 Z" fill="#ff8a30" opacity="0.9"/>`);
        glow(dd, 35, 9, 1, "#ffd070");
      }
    },
  });
}
function angel(d: Doc): void {
  aura(d, "life", 24, 22, 21, 0.5);
  shadow(d, 24.5, 42.4, 9, 2);
  angelBody(d, { robe: "#f6f0e4", trim: MET.gold, wing: "#fbf7ec", plate: false, flame: false });
}
function seraph(d: Doc): void {
  aura(d, "life", 24, 22, 23, 0.6);
  shadow(d, 24.5, 42.4, 11, 2.2);
  big(d, 1.1, () => angelBody(d, { robe: "#f6e6a8", trim: "#c88a20", wing: "#fff2c0", plate: true, flame: true }));
}

// ---- Death ----
const BONE: Race = { ...HM, skin: "#e6dcc0", hair: "#e6dcc0", cloth: "#4e4434", cloth2: "#2e281c" };
function skull(d: Doc, x: number, y: number): void {
  d.add(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="1.1" ry="1.3" fill="#1a1410"/><ellipse cx="${n(x + 2.8)}" cy="${n(y + 0.2)}" rx="1" ry="1.2" fill="#1a1410"/>`);
  eyes(d, [[x, y], [x + 2.8, y + 0.2]], "#7aff9a", 0.4);
}
function ribs(d: Doc): void {
  d.add(`<path d="M24.2 21 L24.2 31" stroke="#8a7a58" stroke-width="0.9"/>`);
  for (let i = 0; i < 4; i++) d.add(`<path d="M20.6 ${n(23 + i * 2.1)} Q24 ${n(24.4 + i * 2.1)} 28.4 ${n(23 + i * 2.1)}" stroke="#6a5a3c" stroke-width="0.9" fill="none"/>`);
}
function skeletons(d: Doc): void {
  aura(d, "death", 24, 26, 18, 0.28);
  shadow(d, 24.5, 42.4, 8.4, 2.1);
  person(d, BONE, {
    torso: "bare",
    hat: "none",
    noHair: true,
    cloth: "#4e4434",
    hb: [16, 30],
    hf: [33, 23],
    back: (dd) => shield(dd, 15, 28, 6, "#6a5a40", "#8a7a58", "round"),
    front: (dd) => sword(dd, 33, 23.6, 15, 0.12, "#a8b0b8", "#6a5a40"),
  });
  ribs(d);
  skull(d, 24.6, 14.2);
  d.add(`<path d="M23.4 17.4 L27.6 17.6" stroke="#3a3020" stroke-width="0.5" stroke-dasharray="0.6 0.5"/>`);
}
function zombies(d: Doc): void {
  aura(d, "death", 24, 26, 17, 0.25);
  shadow(d, 24.5, 42.4, 9, 2.1);
  big(d, 1, () =>
    person(d, { ...HM, skin: "#7e9a68", hair: "#3a3a2a", cloth: "#5a4e3a", cloth2: "#3a3226" }, {
      torso: "tunic",
      hat: "none",
      cloth: "#5a4e3a",
      hb: [32, 23.4],
      hf: [35.4, 25.6],
    }), 5);
  eyes(d, [[27.2, 14]], "#e8e070", 0.5);
  d.add(`<path d="M16 28 l1.6 2 M30 30 l1.4 2.4" stroke="#6a3a2a" stroke-width="0.8"/>`);
  d.add(`<path d="M20 30 l2 3 l1.6 -2.6 l2 3.4 l1.6 -2.8 M18 24 l2 2.6" stroke="#2a3a22" stroke-width="0.9" fill="none"/><ellipse cx="22.6" cy="19.4" rx="1.3" ry="1" fill="#4a5a3a" opacity="0.7"/>`);
}
function ghouls(d: Doc): void {
  aura(d, "death", 24, 26, 18, 0.3);
  shadow(d, 24.5, 42.4, 9, 2.1);
  big(d, 0.96, () =>
    person(d, { ...RACES.gnashers!, skin: "#6e8a72", hair: "#2a3a30", cloth: "#4a4a3c", cloth2: "#2e2e24" }, {
      torso: "bare",
      hat: "none",
      cloth: "#4a4a3c",
      hb: [33, 26],
      hf: [37, 28.6],
    }), 9);
  claws(d, 38, 28.6, 1, "#d8d0b0");
  claws(d, 34.4, 26.4, 1, "#d8d0b0");
  eyes(d, [[28, 17]], "#d8ff70", 0.5);
}
function werewolves(d: Doc): void {
  aura(d, "death", 24, 26, 18, 0.3);
  shadow(d, 24.5, 42.4, 9.4, 2.2);
  big(d, 1.02, () =>
    person(d, { ...RACES.gnashers!, skin: "#6a584a", hair: "#2c241e", cloth: "#4a3a2e", cloth2: "#2c241e", tail: true }, {
      torso: "bare",
      hat: "none",
      cloth: "#4a3a2e",
      hb: [30, 27],
      hf: [35, 23.4],
    }), 6);
  claws(d, 36, 23, 1, "#e8e0c8");
  claws(d, 31, 27.6, 1, "#e8e0c8");
  eyes(d, [[28.2, 12.6]], "#ff4a28", 0.55);
}
function shadowStalker(d: Doc): void {
  aura(d, "death", 24, 26, 20, 0.35);
  shadow(d, 24, 42.4, 12, 2.4);
  const dk = "#1c1a2a";
  d.shape("path", `d="M9 40 Q6 28 14 20 Q18 14 26 15 Q34 16 36 26 L38 40 L30 41 L26 33 L20 33 L16 41 Z"`, dk, { dir: [0, 0, 1, 1], line: "#0a0a14" });
  // long arms dragging claws forward
  d.shape("path", `d="M32 20 Q40 24 43 34 L45 40 L41 40 L38.4 33 Q34 30 30 28 Z"`, "#26233a", { sw: 0.6, line: "#0a0a14" });
  d.shape("path", `d="M14 22 Q8 28 6.4 36 L5 41 L9 41 L11 35 Q14 30 17 28 Z"`, "#26233a", { sw: 0.6, line: "#0a0a14" });
  claws(d, 45.6, 40.4, 1, "#c8c0e0");
  claws(d, 4.8, 41, -1, "#c8c0e0");
  // hunched head with horns
  d.shape("path", `d="M22 16 Q23 9 29.6 10 Q35 11 34.4 17 Q31 20.6 26 20 Z"`, "#2a2640", { sw: 0.6, line: "#0a0a14" });
  d.shape("path", `d="M24 11 L21.4 4.6 L27 9.4 Z M31 10.4 L34.6 4.6 L33.6 11.6 Z"`, "#3a3450", { sw: 0.5, line: "#0a0a14" });
  eyes(d, [[28, 14.4], [32, 14.6]], "#ff3a50", 0.8);
  d.add(`<path d="M27 18.4 L28.4 19.8 L29.6 18.4 L31 19.8 L32 18.4" stroke="#e8e0f0" stroke-width="0.5" fill="none"/>`);
  d.add(`<circle cx="20" cy="26" r="0.5" fill="${REALM.death}" opacity="0.7"/><circle cx="26" cy="30" r="0.4" fill="${REALM.death}" opacity="0.7"/>`);
}
function shadowDemons(d: Doc): void {
  aura(d, "death", 24, 25, 19, 0.4);
  shadow(d, 24, 42.4, 8, 1.8, 0.12);
  ghostly(d, 0.9, () => {
    d.shape("path", `d="M24 41 Q20 40 17 41.6 Q18 36 16 31 Q14.6 24 18.4 21 L30 21 Q34 24 32 31 Q30.4 36 31 41.6 Q28 40 24 41 Z"`, "#2a1a3e", { dir: [0, 0, 0.4, 1], line: "#10081a" });
    d.shape("path", `d="M18.4 22 Q12 24 8.6 33 Q12 30 14.6 31 Q13 35 14 38 Q17 32 19 29 Z"`, "#3a2652", { sw: 0.5, line: "#10081a" });
    d.shape("path", `d="M30 22 Q36.6 20 41 12 Q40 20 37 24 Q40.6 24 42.6 28 Q37 27.6 34 30 Z"`, "#3a2652", { sw: 0.5, line: "#10081a" });
    d.shape("circle", `cx="25" cy="14.4" r="4.6"`, "#34224a", { sw: 0.6, line: "#10081a" });
    d.shape("path", `d="M21.6 11.4 L19.4 4.4 L24.6 9.6 Z M28.4 10 L32 4.4 L31.6 11.4 Z"`, "#4a3466", { sw: 0.5, line: "#10081a" });
  });
  eyes(d, [[26.6, 14], [29.4, 14.6]], "#ffd040", 0.8);
  claws(d, 8, 33, -1, "#b898e0");
  claws(d, 42.6, 28, 1, "#b898e0");
}
function wraiths(d: Doc): void {
  aura(d, "death", 24, 24, 19, 0.4);
  ghostly(d, 0.88, () => {
    d.shape("path", `d="M24 6.4 Q31 6.6 32 14.6 Q34.6 22 33 30 Q36 34 40 41.4 Q34 38.4 31 40 Q28 36.6 24 41 Q20 36.4 17 40 Q13 38 8 41 Q13 34 15 30 Q13 22 16 14.6 Q17 6.8 24 6.4 Z"`, "#4a4a6a", { dir: [0, 0, 0.5, 1], line: "#16162a" });
    d.shape("path", `d="M24 8.6 Q29 9 29.4 15 Q29 19.4 24 20 Q19.4 19 18.8 15 Q19 9.4 24 8.6 Z"`, "#0e0e1c", { sw: 0.4, flat: true });
    d.add(`<path d="M30 24 Q36 26 38.6 24.6 L40 28 Q34 28.6 29 27.6 Z" fill="#5a5a80" opacity="0.9"/>`);
  });
  eyes(d, [[22.4, 14.2], [26.6, 14.4]], "#8affd0", 0.8);
  claws(d, 40.6, 26.6, 1, "#b8d8e8");
  d.add(`<path d="M11 36 Q14 34 15 37 M33 38 Q37 35 38 38" stroke="${REALM.death}" stroke-width="0.6" fill="none" opacity="0.6"/>`);
}
function deathKnights(d: Doc): void {
  aura(d, "death", 24, 24, 21, 0.4);
  shadow(d, 24.5, 42.4, 10, 2.2);
  const dark: Race = { ...HM, skin: "#9a9aa8", hair: "#1c1a24", cloth: "#2c2a38", cloth2: "#6a2a8a" };
  big(d, 1.06, () =>
    person(d, dark, {
      torso: "plate",
      hat: "helm",
      metal: "#3a3a48",
      cloth: "#2c2a38",
      cloth2: "#7a2a9a",
      cloak: "#3a1a4a",
      hb: [16, 29],
      hf: [34, 24],
      back: (dd) => shield(dd, 14.6, 27.6, 6.6, "#2a2a36", "#7a2a9a", "kite"),
      front: (dd) => {
        sword(dd, 34, 24.6, 20, 0.1, "#9a8ac8", "#7a2a9a");
        glow(dd, 35.8, 6, 0.8, "#c080ff");
      },
    }));
  eyes(d, [[28.2, 14.4]], "#d070ff", 0.6);
}
function demonBody(d: Doc, o: { skin: string; dark: string; wing: string; eye: string; flame: boolean }): void {
  wing(d, 20, 22, 20, o.wing, "bat", -1, -6);
  wing(d, 28, 22, 18, o.wing, "bat", 1, 6);
  // tail
  d.line(`M18 36 Q8 36 7 29 Q6.4 25 9.6 24.4`, o.dark, 1.8);
  d.shape("path", `d="M8 24 L11.6 22.4 L10.6 26 Z"`, o.dark, { sw: 0.4 });
  // legs (digitigrade)
  d.shape("path", `d="M17 31 L23 31 L22 36 L24 41 L20 41.8 L17.4 37 Z M25 31 L31 31 L30.6 37 L33 41.2 L28.4 41.8 L26.6 36 Z"`, o.skin, { sw: 0.6, dir: [0, 0, 1, 1] });
  d.shape("path", `d="M17 21 L31.4 21 Q34.4 26 31 32 L17.4 32 Q14 26 17 21 Z"`, o.skin, { dir: [0, 0, 1, 1] });
  d.add(`<path d="M20 25 Q24 27 28 25 M20.4 28.4 Q24 30 27.6 28.4" stroke="${o.dark}" stroke-width="0.6" fill="none"/>`);
  d.line(`M17.6 22.4 Q12 27 14.4 31`, o.skin, 3.6);
  d.line(`M30.6 22.4 Q36 24 38 20`, o.skin, 3.6);
  claws(d, 38.6, 19.4, 1);
  claws(d, 14.4, 32, -1);
  // head
  d.shape("circle", `cx="25" cy="14.4" r="4.8"`, o.skin, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M20.8 11.6 Q16 10.4 15 4.4 Q20.4 6.6 23.4 9.6 Z M28 9.6 Q31 5 36 4.6 Q34.4 9.6 30 12.4 Z"`, MET.bone, { sw: 0.5 });
  d.add(`<path d="M25.6 18.4 L26.6 20 L27.6 18.4 L28.8 19.6" stroke="#fff" stroke-width="0.5" fill="none"/>`);
  eyes(d, [[27, 13.4], [24, 13.8]], o.eye, 0.6);
  if (o.flame) {
    d.shape("path", `d="M36 19 Q35 14 38.6 11 Q38.4 14 40.6 13.4 Q39.4 17 41.4 19 Q38.6 22.4 36 19 Z"`, "#ff8a1c", { sw: 0.3, op: 0.95 });
    glow(d, 38.8, 18, 0.9, "#ffe070");
  }
}
function demon(d: Doc): void {
  aura(d, "death", 24, 24, 20, 0.34);
  shadow(d, 24, 42.4, 11, 2.2);
  demonBody(d, { skin: "#b83a2a", dark: "#6a1a14", wing: "#6a2a30", eye: "#ffd040", flame: false });
}
function demonLord(d: Doc): void {
  aura(d, "death", 24, 22, 23, 0.5);
  shadow(d, 24, 42.4, 13, 2.4);
  big(d, 1.12, () => demonBody(d, { skin: "#7a1a2e", dark: "#3a0a14", wing: "#3a1a40", eye: "#ff5a30", flame: true }));
}

// ---- Arcane ----
function magicSpirit(d: Doc): void {
  aura(d, "arcane", 24, 24, 21, 0.55);
  shadow(d, 24, 42.4, 6, 1.4, 0.12);
  d.line(`M22 30 Q10 32 9 40 Q18 36 24 31`, "#c890f0", 2.4, { outline: false });
  d.line(`M28 31 Q38 34 38 41 Q32 36 26 32`, "#a070e0", 2.2, { outline: false });
  d.line(`M16 24 Q8 18 12 10`, "#e8b8ff", 1.8, { outline: false });
  d.add(`<circle cx="24" cy="23" r="10.4" fill="${d.rad([[0, "#ffffff"], [0.35, "#f0d0ff"], [0.75, "#a060e0"], [1, "#7a3ac0", 0.2]], 0.4, 0.35, 0.6)}"/>`);
  d.add(`<path d="M16 22 Q24 14 32 22 M17 27 Q24 33 31 27" stroke="#fff" stroke-width="0.6" fill="none" opacity="0.7"/>`);
  eyes(d, [[22, 22.4], [27.6, 22.4]], "#4a1a8a", 0.8);
  for (const [x, y] of [[36, 12], [11, 14], [38, 30]] as const) d.add(`<path d="M${x} ${y - 1.6} L${x + 0.5} ${y - 0.5} L${x + 1.6} ${y} L${x + 0.5} ${y + 0.5} L${x} ${y + 1.6} L${x - 0.5} ${y + 0.5} L${x - 1.6} ${y} L${x - 0.5} ${y - 0.5} Z" fill="#fff" opacity="0.85"/>`);
}

// ---- Sorcery ----
function nagas(d: Doc): void {
  aura(d, "sorcery", 24, 26, 19, 0.3);
  shadow(d, 22, 42.4, 15, 2.4);
  const sk = "#4aa0a0";
  const sc = "#2e7f86";
  // coiled tail
  d.line(`M24 31 Q36 33 34 38 Q30 42 18 40 Q8 40 9 35 Q11 31 17 33`, sc, 6.4);
  d.add(`<path d="M12 38 Q9 38 6.6 41" stroke="${sc}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`);
  d.add(`<path d="M28 34 l1 1.6 M22.6 39.6 l0.8 -1.6 M16 38.6 l0.4 -1.8 M33 36 l-0.4 1.8" stroke="#7ad8c8" stroke-width="0.6"/>`);
  // torso
  d.shape("path", `d="M18.4 31.4 Q17 24 20 21.4 L28.6 21.4 Q31.6 24 30 31.4 Q24 33.4 18.4 31.4 Z"`, sk, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M20 23 L28.4 23 L28 26 Q24 27.6 20.4 26 Z"`, "#e0b840", { sw: 0.4 });
  d.line(`M19.4 23 Q15 27 19 30`, sk, 3);
  d.line(`M29 23 Q34 23.4 35.6 19`, sk, 3);
  spear(d, 36, 4.6, 36, "#d8e8f0", "#2e7f86");
  d.shape("path", `d="M32.6 5.4 Q36 3 39.4 5.4 L38.6 7 Q36 5.6 33.4 7 Z"`, "#d8e8f0", { sw: 0.4 });
  d.shape("circle", `cx="24.6" cy="14.6" r="4.4"`, sk, { dir: [0, 0, 1, 1] });
  d.add(`<circle cx="26.6" cy="14.2" r="0.7" fill="#102020"/><path d="M26 17.4 Q27.4 18 28.4 17.2" stroke="#102020" stroke-width="0.5" fill="none"/>`);
  d.shape("path", `d="M20 15 Q19 8.6 24.6 8.6 Q30 9 29 13 Q26 10.8 22 12.6 Q21 15 22 20 Q19.4 19 20 15 Z"`, "#1c5a62", { sw: 0.5 });
  d.add(`<path d="M21 9 L19 5.6 L23.4 8.4 Z M25 8.4 L24.4 4.6 L27.6 8.6 Z" fill="#7ad8c8" stroke="#1c5a62" stroke-width="0.3"/>`);
}
function skyIsle(d: Doc): void {
  aura(d, "sorcery", 24, 22, 21, 0.4);
  shadow(d, 24, 43.2, 11, 1.6, 0.14);
  // underside rock
  d.shape("path", `d="M7 26 Q24 29 41 26 Q39 33 33 36.6 Q29.6 40 25 41 Q22 38 18 36 Q10 33 7 26 Z"`, "#7a6a58", { dir: [0, 0, 0.4, 1] });
  d.add(`<path d="M14 30 Q18 32 17 35 M24 31 Q26 35 24.6 39 M32 30 Q30 33 31 35" stroke="#4a3e32" stroke-width="0.6" fill="none"/>`);
  // grass top
  d.shape("path", `d="M6 26 Q8 20.6 16 20.4 Q24 19 33 20.4 Q40 21 42 26 Q24 30.6 6 26 Z"`, "#6aaa4a", { dir: [0, 0, 0.6, 1] });
  // tree
  d.shape("rect", `x="14.4" y="15" width="1.6" height="6"`, "#6a4a2a", { sw: 0.3 });
  d.shape("circle", `cx="15.2" cy="13.2" r="4.4"`, "#3e8a3a", { dir: [0, 0, 1, 1] });
  // small tower
  d.shape("rect", `x="26" y="12" width="6.4" height="9.4"`, "#d8d0c0", { sw: 0.5 });
  d.shape("path", `d="M25 12.4 L29.2 6 L33.4 12.4 Z"`, "#b0402e", { sw: 0.5 });
  d.add(`<rect x="28.2" y="15" width="2" height="3" fill="#2b2218"/>`);
  d.add(`<path d="M29.2 6 L29.2 3 L32 4 L29.2 5" fill="#4a7ac8" stroke="#2b2218" stroke-width="0.3"/>`);
  // wisps
  d.add(`<path d="M3 20 Q6 18.6 8 20 M40 14 Q43 12.6 45 14" stroke="#ffffff" stroke-width="1" fill="none" opacity="0.8" stroke-linecap="round"/>`);
}
function phantomWarriors(d: Doc): void {
  aura(d, "sorcery", 24, 25, 19, 0.45);
  shadow(d, 24.5, 42.4, 8, 1.8, 0.1);
  ghostly(d, 0.78, () =>
    person(d, { ...HM, skin: "#c8e4ff", hair: "#e8f4ff", cloth: "#6a9ad8", cloth2: "#c8e4ff" }, {
      torso: "mail",
      hat: "helm",
      metal: "#a8c8ee",
      cloth: "#6a9ad8",
      hb: [16, 30],
      hf: [33, 23],
      back: (dd) => shield(dd, 14.6, 28, 6.4, "#7aa8e0", "#e8f4ff", "kite"),
      front: (dd) => sword(dd, 33, 23.6, 16, 0.1, "#e8f4ff", "#a8c8ee"),
    }));
  eyes(d, [[27.4, 14.4]], "#ffffff", 0.5);
  d.add(`<path d="M16 41 Q20 43 24 41 Q28 43 32 41" stroke="#c8e4ff" stroke-width="0.8" fill="none" opacity="0.7"/>`);
}
function phantomBeast(d: Doc): void {
  aura(d, "sorcery", 24, 26, 21, 0.45);
  shadow(d, 24, 42.4, 15, 2.2, 0.1);
  ghostly(d, 0.76, () => quad(d, { head: "wolf", body: "#8ac4f2", eye: "#ffffff", hoof: "#c8e4ff" }));
  d.add(`<path d="M8 36 Q10 34 12 36 M30 40 Q33 38 35 40" stroke="#e8f4ff" stroke-width="0.8" fill="none" opacity="0.7"/>`);
}
function airElemental(d: Doc): void {
  aura(d, "sorcery", 24, 24, 21, 0.4);
  shadow(d, 24, 42.4, 9, 1.8, 0.1);
  const cols = ["#dbeaf8", "#bcd6f0", "#9cc0e4", "#7aa8d8", "#5a8ec8"];
  const rows: Array<[number, number, number]> = [[8, 21, 8], [15, 19, 10], [22, 16.4, 12], [29, 13, 14], [36, 9, 15.6]];
  rows.forEach(([y, rx, _], i) => {
    d.shape("ellipse", `cx="${n(24 + (i % 2 === 0 ? 1.4 : -1.4))}" cy="${n(y)}" rx="${n(rx * 0.55)}" ry="${n(3.4)}"`, cols[4 - i]!, { sw: 0.5, op: 0.92 });
  });
  d.add(`<path d="M10 36 Q18 40 30 36 M13 29 Q22 33 33 28 M17 22 Q24 25 31 21 M19 15 Q24 18 29 14" stroke="#fff" stroke-width="0.8" fill="none" opacity="0.8"/>`);
  d.add(`<path d="M30 10 Q36 8 38 12 Q34 11 33 14 M6 28 Q2 30 4 34" stroke="#cfe4f8" stroke-width="1.4" fill="none" stroke-linecap="round"/>`);
  eyes(d, [[21, 13], [27, 13]], "#ffffff", 0.9);
  d.add(`<path d="M21 16.6 Q24 18.6 27 16.6" stroke="#4a6a98" stroke-width="0.6" fill="none"/>`);
}
function stormGiant(d: Doc): void {
  aura(d, "sorcery", 24, 22, 23, 0.4);
  shadow(d, 24.5, 42.4, 12, 2.4);
  const g: Race = { ...HM, skin: "#9db8dc", hair: "#eef4ff", cloth: "#34508c", cloth2: "#c8d8f0", beard: "#eef4ff", w: 1, h: 1 };
  big(d, 1.2, () =>
    person(d, g, {
      torso: "bare",
      hat: "none",
      cloth: "#34508c",
      cloak: "#2a3a68",
      hb: [30, 26],
      hf: [34, 21],
      front: (dd) => {
        dd.add(`<path d="M36 8 L33 13 L36 13.4 L33.6 19" stroke="#fff6a0" stroke-width="1.6" fill="none" stroke-linejoin="round"/>`);
        dd.add(`<path d="M36 8 L33 13 L36 13.4 L33.6 19" stroke="#ffe040" stroke-width="0.7" fill="none"/>`);
      },
    }));
  d.add(`<ellipse cx="17" cy="4" rx="6" ry="2.6" fill="#5a6a88" opacity="0.85"/><ellipse cx="23" cy="3.4" rx="6.6" ry="2.8" fill="#6a7a98" opacity="0.9"/>`);
  glow(d, 33.6, 19, 0.8, "#fff6a0");
}
function djinn(d: Doc): void {
  aura(d, "sorcery", 24, 24, 20, 0.45);
  genie(d, { skin: "#5aa0e0", hair: "#1a3a6a", tail: "#7ab8f0", tail2: "#c8e4ff", hat: "#e8f0ff", glowc: "#ffffff", weapon: "none" });
}
function stormDrake(d: Doc): void {
  aura(d, "sorcery", 24, 24, 22, 0.5);
  shadow(d, 24, 42.4, 12, 2, 0.14);
  dragon(d, "#4a78c4", "#d8ecff", "#8ab8f0", false);
  d.add(`<path d="M40 24 L38 28.4 L41 28 L38.6 32.6" stroke="#fff6a0" stroke-width="0.9" fill="none"/>`);
  glow(d, 45.4, 18.4, 0.8, "#c8e8ff");
}

export const CREATURES_A: Record<string, (d: Doc) => void> = {
  "guardian-spirit": guardianSpirit,
  unicorns: unicorn,
  angel,
  "seraph": seraph,
  skeletons,
  zombies,
  ghouls,
  werewolves,
  "shadow-stalker": shadowStalker,
  "shadow-demons": shadowDemons,
  wraiths,
  "death-knights": deathKnights,
  demon,
  "demon-lord": demonLord,
  "magic-spirit": magicSpirit,
  nagas,
  "sky-isle": skyIsle,
  "phantom-warriors": phantomWarriors,
  "phantom-beast": phantomBeast,
  "air-elemental": airElemental,
  "storm-giant": stormGiant,
  djinn,
  "storm-drake": stormDrake,
};
void eyeGlow; void nightmare; void staff;
