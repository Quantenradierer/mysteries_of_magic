// Chaos and Nature creature figures (48x48, facing right, feet at y=42).
import { INK, glow, mix, n, shadow, type Doc } from "./figure-kit.ts";
import { MET, RACES, type Race } from "./unit-parts.ts";
import { sword } from "./unit-gear.ts";
import { person } from "./unit-person.ts";
import { dragon, quad, wing, rockman } from "./unit-beasts.ts";
import { aura, big, claws, eyes } from "./unit-fx.ts";
import { genie } from "./unit-creatures.ts";

const HM = RACES["human"]!;

function flame(d: Doc, x: number, y: number, h: number, w: number, c1 = "#ff6a1c", c2 = "#ffd050"): void {
  d.add(`<path d="M${n(x - w)} ${n(y)} Q${n(x - w * 1.1)} ${n(y - h * 0.5)} ${n(x - w * 0.2)} ${n(y - h * 0.7)} Q${n(x - w * 0.1)} ${n(y - h * 0.9)} ${n(x + w * 0.1)} ${n(y - h)} Q${n(x + w * 0.5)} ${n(y - h * 0.6)} ${n(x + w * 0.9)} ${n(y - h * 0.5)} Q${n(x + w * 1.1)} ${n(y - h * 0.1)} ${n(x + w * 0.2)} ${n(y + 0.4)} Z" fill="${c1}"/>`);
  d.add(`<path d="M${n(x - w * 0.5)} ${n(y)} Q${n(x - w * 0.5)} ${n(y - h * 0.35)} ${n(x)} ${n(y - h * 0.55)} Q${n(x + w * 0.6)} ${n(y - h * 0.3)} ${n(x + w * 0.4)} ${n(y)} Z" fill="${c2}"/>`);
}

// ---- Chaos ----
function hellHounds(d: Doc): void {
  aura(d, "chaos", 24, 26, 21, 0.4);
  shadow(d, 24, 42.4, 15, 2.2);
  quad(d, { head: "wolf", body: "#5a2018", belly: "#8a3a20", eye: "#ffb030", hoof: "#2a1210", mane: "#ff7a30" });
  flame(d, 12, 28, 8, 2.2);
  flame(d, 20, 25.4, 6, 1.8);
  flame(d, 28, 25.4, 6.4, 1.8);
  d.add(`<path d="M41 22 l1 2 l1 -2 l1 2" stroke="#fff" stroke-width="0.5" fill="none"/>`);
}
function fireElemental(d: Doc): void {
  aura(d, "chaos", 24, 24, 22, 0.55);
  shadow(d, 24, 42.4, 9, 1.8, 0.14);
  flame(d, 24, 42, 36, 13, "#c8280c", "#ff8a20");
  flame(d, 15, 36, 18, 4.4, "#e8480e", "#ffb030");
  flame(d, 34, 34, 22, 4.6, "#e8480e", "#ffb030");
  flame(d, 24, 36, 26, 8.6, "#ff7a1a", "#ffe070");
  d.add(`<circle cx="24" cy="26" r="6.6" fill="${d.rad([[0, "#ffffff"], [0.5, "#fff0a0"], [1, "#ffb030", 0]])}"/>`);
  eyes(d, [[21.4, 24.6], [26.8, 24.6]], "#8a1a00", 1.1);
  d.add(`<path d="M21 29 Q24 31 27 29" stroke="#8a1a00" stroke-width="0.8" fill="none"/>`);
}
function fireGiant(d: Doc): void {
  aura(d, "chaos", 24, 22, 23, 0.45);
  shadow(d, 24.5, 42.4, 12, 2.4);
  const g: Race = { ...HM, skin: "#d86a3a", hair: "#ffb030", cloth: "#4a1a10", cloth2: "#ff8a30", beard: "#ffb030", w: 1, h: 1 };
  big(d, 1.2, () =>
    person(d, g, {
      torso: "bare",
      hat: "none",
      cloth: "#4a1a10",
      hb: [16, 29],
      hf: [34, 22],
      front: (dd) => {
        sword(dd, 34, 22.6, 19, 0.1, "#ff9a30", "#4a1a10");
        flame(dd, 35, 8, 7, 1.8);
        glow(dd, 35.4, 10, 1, "#ffd070");
      },
    }));
  d.add(`<path d="M8 12 Q10 6 13 10 Q14 5 17 9" stroke="#ff8a20" stroke-width="1" fill="none"/>`);
}
function gargoyles(d: Doc): void {
  aura(d, "chaos", 24, 26, 19, 0.28);
  shadow(d, 24, 42.4, 11, 2.2);
  const st = "#808896";
  wing(d, 18, 25, 19, "#6a7280", "bat", -1, -4);
  wing(d, 28, 24, 17, "#6a7280", "bat", 1, 8);
  d.line(`M16 38 Q7 40 6 33`, st, 1.8);
  d.shape("path", `d="M16 32 L22 32 L21 38 L24 41.6 L17 41.8 Z M26 32 L32 32 L33 38 L36 41.4 L29 41.8 Z"`, st, { sw: 0.6 });
  d.shape("path", `d="M16 24 Q18 20 24 20 Q31 20 32 26 L32 33 L16 34 Z"`, st, { dir: [0, 0, 1, 1] });
  d.add(`<path d="M19 26 L23 28 M26 25 L29 28 M20 31 L27 32" stroke="#4a5262" stroke-width="0.6" fill="none"/>`);
  d.line(`M31 24 Q37 26 38 31`, st, 3.4);
  d.line(`M17 25 Q12 28 14 33`, st, 3.4);
  claws(d, 38.4, 31.6, 1, "#3a4252");
  d.shape("circle", `cx="26" cy="16" r="4.8"`, st, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M22 12.6 L19.4 6.6 L25 10.4 Z M29.6 11.6 L33 6 L33 13 Z"`, "#656e7c", { sw: 0.5 });
  d.shape("path", `d="M28.6 17 L36 18.8 L30 20.6 Z"`, st, { sw: 0.5 });
  eyes(d, [[27.6, 15.4], [24.6, 15.6]], "#ff6a30", 0.7);
}
function dreadBat(d: Doc): void {
  aura(d, "chaos", 24, 24, 22, 0.4);
  shadow(d, 24, 42.4, 8, 1.6, 0.12);
  const bc = "#4a2a3a";
  wing(d, 23, 22, 22, "#6a2a3a", "bat", -1, -22);
  wing(d, 25, 22, 22, "#8a3040", "bat", 1, 22);
  d.shape("ellipse", `cx="24.4" cy="26" rx="6.6" ry="8.4"`, bc, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M21 33.6 L19.4 40.4 L24 37.6 L28.6 40.4 L27.6 33.6 Z"`, "#3a1c2a", { sw: 0.5 });
  d.shape("circle", `cx="25.6" cy="16.4" r="5.4"`, "#5a3446", { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M21 13.4 L18.4 4.4 L24.6 11 Z M28.6 11.4 L32 4 L31.6 13 Z"`, "#5a3446", { sw: 0.5 });
  d.shape("path", `d="M27 18 Q32 18.6 33.4 21 Q30 20 27 21 Z"`, "#7a4a5c", { sw: 0.4 });
  d.add(`<path d="M27.4 20.6 l0.8 2 l0.8 -2 M30 20.6 l0.8 1.8 l0.7 -1.8" fill="#fff" stroke="${INK}" stroke-width="0.25"/>`);
  eyes(d, [[27.4, 15.4], [24, 15.8]], "#ff3030", 0.9);
  claws(d, 22, 34, -1, "#e8d8d8");
}
function chimeras(d: Doc): void {
  aura(d, "chaos", 24, 26, 22, 0.4);
  shadow(d, 24, 42.4, 16, 2.4);
  wing(d, 20, 26, 18, "#7a2a30", "bat", 1, -4);
  d.line(`M12 29 Q4 30 5 22 Q6 17 10 19`, "#6a8a3a", 2);
  d.add(`<path d="M10 19 L8 16.6 L12.6 17.6 Z" fill="#6a8a3a" stroke="${INK}" stroke-width="0.3"/>`);
  quad(d, { head: "cat", body: "#c89038", belly: "#e8c070", mane: "#8a4a1c", hoof: "#6a4a20" });
  // goat head on the shoulder
  d.shape("path", `d="M27 21 Q27 14 31 12.4 Q36 11.6 36 15.4 L33.4 20 Q30 22.6 27 21 Z"`, "#d8d0c0", { sw: 0.55 });
  d.shape("path", `d="M29.4 12.4 Q27 7.6 30 5.6 Q29.4 9 31.6 10.6 Z"`, MET.bone, { sw: 0.4 });
  d.add(`<circle cx="33.6" cy="14.4" r="0.6" fill="#c02020"/>`);
}
function riftFiend(d: Doc): void {
  aura(d, "chaos", 24, 26, 21, 0.45);
  shadow(d, 24, 42.4, 13, 2.2);
  const c = "#8a3a8a";
  for (const [x1, y1, x2, y2] of [[14, 30, 4, 22], [18, 34, 6, 38], [32, 30, 43, 24], [30, 35, 42, 39], [24, 22, 24, 6]] as const)
    d.line(`M${x1} ${y1} Q${n((x1 + x2) / 2 + 3)} ${n((y1 + y2) / 2 - 4)} ${x2} ${y2}`, "#a24aa0", 3.6);
  d.shape("path", `d="M10 36 Q8 24 18 21 Q24 17 31 21 Q40 25 38 36 Q36 42 24 42 Q12 42 10 36 Z"`, c, { dir: [0, 0, 0.7, 1] });
  d.add(`<path d="M12 33 Q16 28 22 31 M28 29 Q33 27 36 32" stroke="#6a2a6a" stroke-width="0.7" fill="none"/>`);
  for (const [x, y, r] of [[19, 28, 3.2], [28, 26, 2.6], [24, 35, 2.2], [14, 35, 1.6]] as const) {
    d.add(`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${INK}" stroke-width="0.4"/><circle cx="${n(x + 0.5)}" cy="${y}" r="${n(r * 0.5)}" fill="#c01818"/>`);
  }
  d.add(`<path d="M20 38 L21 40 L22 38 L23 40 L24 38 L25 40 L26 38 L27 40 L28 38" stroke="#fff" stroke-width="0.5" fill="none"/>`);
  eyes(d, [[24, 8], [24, 5.4]], "#ffe040", 0.5);
}
function efreet(d: Doc): void {
  aura(d, "chaos", 24, 24, 21, 0.5);
  genie(d, { skin: "#d84a2a", hair: "#4a1008", tail: "#ff7a20", tail2: "#ffd050", hat: "#a01e10", glowc: "#ffd050", weapon: "scimitar" });
  flame(d, 12, 38, 8, 2);
  flame(d, 34, 38, 7, 2);
}
function hydra(d: Doc): void {
  aura(d, "chaos", 24, 24, 22, 0.3);
  shadow(d, 24, 42.4, 15, 2.4);
  const g = "#4a8a4a";
  d.shape("path", `d="M6 41 Q4 32 13 29 Q24 25 36 29 Q44 33 42 41 Q36 43 24 43 Q12 43 6 41 Z"`, g, { dir: [0, 0, 0.7, 1] });
  d.shape("path", `d="M12 38 Q24 41.6 38 38 L38.6 40.6 Q24 43.2 11.6 40.6 Z"`, "#c8d890", { sw: 0.3 });
  d.line(`M6 38 Q0 36 2.6 30`, g, 2.4);
  const necks: Array<[number, number, number, number, number]> = [
    [14, 30, 7, 14, 6.6],
    [19, 28, 15, 10, 12],
    [24, 27, 25, 8, 22],
    [30, 28, 33, 11, 30],
    [35, 30, 42, 16, 40],
  ];
  necks.forEach(([x, y, hx, hy, cx], i) => {
    d.line(`M${x} ${y} Q${cx} ${n((y + hy) / 2 + (i % 2 ? 2 : -2))} ${hx} ${hy}`, mix(g, "#ffffff", i % 2 ? 0.08 : 0), 3.4);
    d.shape("path", `d="M${n(hx - 3)} ${n(hy - 1.6)} Q${n(hx + 1)} ${n(hy - 3.6)} ${n(hx + 4.4)} ${n(hy - 0.4)} L${n(hx + 5.4)} ${n(hy + 1.4)} L${n(hx + 1)} ${n(hy + 2.4)} Q${n(hx - 3)} ${n(hy + 2)} ${n(hx - 3)} ${n(hy - 1.6)} Z"`, mix(g, "#ffffff", 0.1), { sw: 0.5 });
    eyes(d, [[hx + 1.2, hy - 0.8]], "#ffe040", 0.55);
  });
  d.add(`<path d="M10 33 l1.2 -2 l1.2 2 M18 31 l1.2 -2 l1.2 2 M26 30 l1.2 -2 l1.2 2 M33 31 l1.2 -2 l1.2 2" fill="#2a5a2a"/>`);
}
function elderWyrm(d: Doc): void {
  aura(d, "chaos", 24, 24, 23, 0.5);
  shadow(d, 24, 42.4, 13, 2.2, 0.16);
  big(d, 0.97, () => dragon(d, "#9a2a1c", "#f0b060", "#5a1a14", true), 0, 22);
  d.add(`<path d="M13 34 l-3 -3 l4 0 M16 28 l-1 -3 l3 1" fill="#3a0e0a"/>`);
}

// ---- Nature ----
function battleBears(d: Doc): void {
  aura(d, "nature", 24, 26, 20, 0.35);
  shadow(d, 24, 42.4, 13, 2.4);
  const b = "#7a5238";
  d.shape("path", `d="M10 41 L10 32 L17 32 L17.6 41.6 Z M25 41.4 L25 32 L33 32 L33.4 41.6 Z"`, mix(b, INK, 0.25), { sw: 0.6 });
  d.shape("path", `d="M8 34 Q6 22 16 18 Q26 14 34 22 Q38 30 34 36 Q24 40 12 38 Q8 37 8 34 Z"`, b, { dir: [0, 0, 0.6, 1] });
  d.shape("path", `d="M12 38 L12 41.8 L19 41.8 L19.4 38 Z M28 38 L28 41.8 L36 41.8 L35 38 Z"`, b, { sw: 0.6 });
  d.add(`<path d="M17 36 L16.6 38 M19 36 L18.6 38 M30 37 L29.6 38.6 M32 37 L31.6 38.6" stroke="#f0e8d0" stroke-width="0.6"/>`);
  d.shape("circle", `cx="35" cy="22.4" r="6"`, mix(b, "#ffffff", 0.06), { dir: [0, 0, 1, 1] });
  d.shape("circle", `cx="31.6" cy="17.4" r="2.2"`, b, { sw: 0.5 });
  d.shape("circle", `cx="38.4" cy="17" r="2"`, b, { sw: 0.5 });
  d.shape("ellipse", `cx="39.6" cy="25" rx="3.6" ry="2.8"`, "#c8a070", { sw: 0.5 });
  d.add(`<circle cx="41.6" cy="24" r="1" fill="${INK}"/><circle cx="36.4" cy="20.6" r="0.8" fill="${INK}"/><path d="M38 27.4 l0.6 1.6 l0.8 -1.6" fill="#fff"/>`);
  d.shape("path", `d="M14 21 Q22 18 30 22 L30 28 Q22 25 14 28 Z"`, "#6a6e78", { sw: 0.6 });
  claws(d, 33.6, 41, 1, "#f0e8d0");
}
function sprites(d: Doc): void {
  aura(d, "nature", 24, 24, 21, 0.45);
  const one = (x: number, y: number, s: number, flip: number): void => {
    d.group(`translate(${x} ${y}) scale(${s})`, () => {
      d.add(`<ellipse cx="${-3.6 * flip}" cy="-5.6" rx="3.4" ry="5.6" fill="#d8f8ff" stroke="#7ab8c0" stroke-width="0.4" opacity="0.8" transform="rotate(${-28 * flip} ${-2 * flip} -2)"/>`);
      d.add(`<ellipse cx="${-2 * flip}" cy="-3" rx="2.4" ry="3.8" fill="#bff0d8" stroke="#7ab8c0" stroke-width="0.4" opacity="0.8" transform="rotate(${-62 * flip} ${-1 * flip} -1)"/>`);
      d.shape("path", `d="M-2.4 0 Q-2.8 6 0 8 Q3 6 2.4 0 Z"`, "#5ab84a", { sw: 0.5 });
      d.shape("circle", `cx="0" cy="-2.6" r="3.2"`, "#f8e0c0", { sw: 0.5 });
      d.add(`<circle cx="${1 * flip}" cy="-2.8" r="0.5" fill="${INK}"/><path d="M-2.4 -4 L-1.6 -7 L0 -5 L1.6 -7 L2.4 -4 Z" fill="#ff90c0" stroke="#a04a70" stroke-width="0.3"/>`);
      d.line(`M-1.6 3 Q-3 5 -1.6 6.4`, "#f8e0c0", 0.9, { outline: false });
      d.line(`M2 2 Q4 1 5 -1`, "#f8e0c0", 0.9, { outline: false });
    });
  };
  glow(d, 14, 33, 1.6, "#c8ffa0");
  one(17, 30, 1.5, 1);
  glow(d, 32, 20, 1.6, "#c8ffa0");
  one(33, 22, 1.7, -1);
  d.add(`<path d="M24 12 l0.6 1.2 l1.2 0.6 l-1.2 0.6 l-0.6 1.2 l-0.6 -1.2 l-1.2 -0.6 l1.2 -0.6 Z M10 22 l0.5 1 l1 0.5 l-1 0.5 l-0.5 1 l-0.5 -1 l-1 -0.5 l1 -0.5 Z" fill="#fff" opacity="0.9"/>`);
  shadow(d, 24, 42.4, 8, 1.6, 0.1);
}
function giantSpiders(d: Doc): void {
  aura(d, "nature", 24, 28, 20, 0.3);
  shadow(d, 24, 42.4, 15, 2.2);
  const c = "#2e2a38";
  const leg = (x: number, y: number, kx: number, ky: number, fx: number, fy: number): void => {
    d.line(`M${x} ${y} L${kx} ${ky} L${fx} ${fy}`, "#3e384a", 1.5);
  };
  leg(21, 28, 14, 18, 6, 36); leg(22, 30, 11, 26, 3, 40); leg(23, 32, 12, 34, 7, 42); leg(24, 33, 16, 38, 13, 42.4);
  leg(28, 28, 34, 17, 43, 34); leg(28, 30, 38, 24, 46, 40); leg(27, 32, 37, 34, 42, 42); leg(26, 33, 31, 38, 34, 42.4);
  d.shape("ellipse", `cx="16" cy="31" rx="8.4" ry="7"`, c, { dir: [0, 0, 1, 1] });
  d.add(`<path d="M16 25 L16 33 M12.6 28 L19.4 28 M12 32 L20 32" stroke="#c8281e" stroke-width="1" stroke-linecap="round" opacity="0.9"/>`);
  d.shape("ellipse", `cx="28" cy="30" rx="5.6" ry="4.6"`, "#3a3446", { dir: [0, 0, 1, 1] });
  d.add(`<path d="M32 33 l1.6 3.4 M34 31.6 l2 3" stroke="#e8e0d0" stroke-width="0.9"/>`);
  eyes(d, [[30, 28], [31.6, 29.2], [28.4, 27.4], [32.2, 27]], "#ff3030", 0.65);
}
function cockatrice(d: Doc): void {
  aura(d, "nature", 24, 26, 19, 0.32);
  shadow(d, 24, 42.4, 10, 2.1);
  wing(d, 21, 28, 14, "#4a9a6a", "bat", 1, -10);
  d.line(`M14 34 Q6 33 4 26 Q3 22 6 20`, "#4a8a5a", 2.6);
  d.add(`<path d="M5 19 L3 16 M7 18 L7 14.6" stroke="#c83a2a" stroke-width="1.2"/>`);
  d.shape("path", `d="M16 41 L17 34 L20 34 L20.6 41.4 Z M25 41.4 L26 34 L29 34 L29.4 41 Z"`, "#c89a30", { sw: 0.5 });
  d.add(`<path d="M14 42 l-2 -0.4 M20.4 42.2 l2 0.2 M23 42 l-2 -0.4 M29.4 42.2 l2 0.2" stroke="#c89a30" stroke-width="0.8"/>`);
  d.shape("ellipse", `cx="22" cy="30" rx="9.4" ry="7"`, "#5aaa6a", { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M26 26 Q27 17 30 14 L35 14 Q34 22 32.4 28 Z"`, "#5aaa6a", { sw: 0.55 });
  d.shape("circle", `cx="33" cy="13" r="4.2"`, "#6aba7a", { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M30 10 Q31 4.6 34 6.4 Q33 8 35 8.4 Q34.4 10 33 10 Z"`, "#d83a2a", { sw: 0.4 });
  d.shape("path", `d="M36.4 12.4 L42 14.6 L36.6 16 Z"`, "#e8b830", { sw: 0.4 });
  d.shape("path", `d="M32.6 16.4 Q33.4 20.6 34.6 17 Z"`, "#d83a2a", { sw: 0.3 });
  eyes(d, [[34.6, 12.4]], "#ffe040", 0.55);
  d.add(`<path d="M16 28 l3 2 M18 32 l3 1 M22 27 l2 3" stroke="#3a7a4a" stroke-width="0.6"/>`);
}
function basilisk(d: Doc): void {
  aura(d, "nature", 24, 30, 20, 0.35);
  shadow(d, 24, 42.4, 16, 2.2);
  const g = "#6a8a4a";
  d.line(`M10 33 Q3 34 2 28`, g, 2.8);
  d.shape("path", `d="M8 40 L10 34 L14 34 L14.6 40.6 Z M17 41 L18 35 L22 35 L22.4 41.2 Z M28 41 L29 35 L33 35 L33.4 41.2 Z M35.4 40 L36.6 34 L40 34 L40 40.6 Z"`, mix(g, INK, 0.2), { sw: 0.55 });
  d.shape("path", `d="M6 36 Q6 28 16 26.6 Q30 25 38 29 L42 30 Q44.6 31.4 42.6 34 Q36 37.4 26 37.4 Q12 38.6 6 36 Z"`, g, { dir: [0, 0, 0.5, 1] });
  d.shape("path", `d="M14 35 Q26 38.4 40 34 L40 35.6 Q26 40 14 37 Z"`, "#d8d090", { sw: 0.3 });
  for (let i = 0; i < 6; i++) d.add(`<path d="M${12 + i * 4.6} ${n(27.4 - Math.sin(i / 2) * 0.4)} l1.4 -3.6 l1.4 3.6" fill="#c8402a" stroke="#6a2218" stroke-width="0.3"/>`);
  d.add(`<path d="M12 31 l2 3 M20 30 l2 3.4 M28 30 l2 3" stroke="#44603a" stroke-width="0.7"/>`);
  d.shape("path", `d="M38 27 L47 29.6 L47 33 L38 33 Z"`, mix(g, "#ffffff", 0.08), { sw: 0.55 });
  d.shape("path", `d="M37 27 Q38 23 41 23.6 L41 27 Z"`, "#c8402a", { sw: 0.4 });
  eyes(d, [[42, 28.6]], "#ffe840", 0.9);
  d.add(`<path d="M40 33 l0.6 1.6 l0.7 -1.6 M43 33 l0.6 1.4 l0.6 -1.4" fill="#fff"/>`);
}
function earthElemental(d: Doc): void {
  shadow(d, 24, 42.6, 15, 2.2);
  rockman(d, "#86684a", "#c8ff70", { moss: "#6f8f42" });
}
function stoneGiant(d: Doc): void {
  aura(d, "nature", 24, 22, 23, 0.35);
  shadow(d, 24.5, 42.4, 12, 2.4);
  const g: Race = { ...HM, skin: "#a09a8c", hair: "#6a6458", cloth: "#6a5a44", cloth2: "#8a7a5c", beard: "#6a6458", w: 1, h: 1 };
  big(d, 1.2, () =>
    person(d, g, {
      torso: "apron",
      hat: "none",
      cloth: "#6a5a44",
      hb: [16, 29],
      hf: [34, 24],
      front: (dd) => {
        dd.shape("path", `d="M33 25 L34.6 14 Q34 9.6 37.4 9.2 Q41 9.6 40.4 14 L36 25 Z"`, "#7a5a34", { sw: 0.6 });
        dd.add(`<path d="M36 12 l2 -1 M35.6 16 l2.4 -1" stroke="#4a3418" stroke-width="0.5"/>`);
      },
    }));
  d.add(`<path d="M12 36 q3 -1.6 6 0 M32 38 q3 -1.4 6 0" stroke="#5aa044" stroke-width="1.2" fill="none" stroke-linecap="round"/>`);
}
function gorgons(d: Doc): void {
  aura(d, "nature", 24, 26, 20, 0.35);
  shadow(d, 24, 42.4, 13, 2.2);
  const sk = "#6aa07a";
  d.line(`M22 34 Q34 36 36 40 Q38 43 30 42`, "#3e7a58", 6);
  d.line(`M18 34 Q8 36 7 41 Q5 43 12 42`, "#3e7a58", 5);
  d.add(`<path d="M12 40 l1 1.6 M30 41 l1 -1.8 M36 38 l1.4 1.4" stroke="#8ad8a0" stroke-width="0.6"/>`);
  d.shape("path", `d="M18 34 Q16 24 20 21.4 L29 21.4 Q32.6 24 30 34 Q24 36 18 34 Z"`, sk, { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M20 24 L28.6 24 L28 27 Q24 28.6 20.4 27 Z"`, "#c8a840", { sw: 0.4 });
  d.line(`M19.6 23.4 Q14 27 17 31`, sk, 3);
  d.line(`M29.6 23.4 Q35 25 35.6 29`, sk, 3);
  // snake hair
  for (const [x, c1, tx, ty] of [[19, 17, 12, 9], [21, 14, 16, 4], [24, 14, 24, 2], [27, 15, 32, 4], [29, 17, 36, 9]] as const)
    d.line(`M${x} 13 Q${c1} ${n((13 + ty) / 2)} ${tx} ${ty}`, "#2e6a44", 1.5);
  for (const [x, y] of [[12, 9], [16, 4], [24, 2], [32, 4], [36, 9]] as const) d.add(`<circle cx="${x}" cy="${y}" r="1.2" fill="#3e8a54" stroke="${INK}" stroke-width="0.3"/><circle cx="${x + 0.4}" cy="${y - 0.2}" r="0.3" fill="#ffe040"/>`);
  d.shape("circle", `cx="24.6" cy="15.6" r="4.6"`, sk, { dir: [0, 0, 1, 1] });
  eyes(d, [[26.8, 15], [23, 15.2]], "#ffe840", 0.7);
  d.add(`<path d="M24 18.6 Q26 19.6 27.4 18.4" stroke="${INK}" stroke-width="0.5" fill="none"/>`);
}
function behemoth(d: Doc): void {
  aura(d, "nature", 24, 26, 23, 0.4);
  shadow(d, 24, 42.6, 18, 2.8);
  const b = "#7a6a4a";
  d.line(`M8 32 Q2 34 3 40`, mix(b, INK, 0.2), 2.4);
  d.shape("path", `d="M9 41.6 L9.6 31 L17 31 L17.6 41.6 Z M27 41.6 L27 31 L35 31 L35.6 41.6 Z"`, mix(b, INK, 0.25), { sw: 0.7 });
  d.shape("path", `d="M5 30 Q4 16 15 13 Q26 9 36 15 Q42 22 40 32 Q36 38 24 38 Q8 38 5 30 Z"`, b, { dir: [0, 0, 0.6, 1] });
  d.shape("path", `d="M12 38 L12 42 L20 42 L20.4 36 Z M30 36 L30 42 L38 42 L37 36 Z"`, b, { sw: 0.7 });
  // armour plates along back
  for (let i = 0; i < 5; i++) d.shape("path", `d="M${10 + i * 5.6} ${n(19 - Math.sin(i / 1.6) * 3)} l3 -4.6 l3 4.6 Z"`, "#a8a090", { sw: 0.5 });
  d.shape("path", `d="M33 18 Q38 12 44 16 L46.4 22 Q46 28 40 30 Q34 30 33 24 Z"`, mix(b, "#ffffff", 0.06), { sw: 0.7 });
  d.shape("path", `d="M36 15 Q35 7 40 4 Q38.6 10 40.6 13 Z M42 15.6 Q45.6 9 47.6 8.4 Q46 13 45 17.6 Z"`, MET.bone, { sw: 0.5 });
  d.add(`<path d="M41 28 L45 28.6 L42.6 31 Z" fill="#fff" stroke="${INK}" stroke-width="0.3"/>`);
  eyes(d, [[41.4, 20.6]], "#ff9a30", 0.8);
  d.add(`<path d="M12 22 q4 3 2 8 M20 20 q3 4 1 10" stroke="${mix(b, INK, 0.5)}" stroke-width="0.6" fill="none"/>`);
}
function colossus(d: Doc): void {
  shadow(d, 24, 43, 15, 2.2);
  d.group("translate(24 43) scale(1.1 1.12) translate(-24 -43)", () => rockman(d, "#b0a898", "#9aff60", { moss: "#6a9a48" }));
}
function earthWyrm(d: Doc): void {
  aura(d, "nature", 24, 26, 22, 0.45);
  shadow(d, 24, 42.4, 15, 2.2, 0.16);
  const g = "#3e8a46";
  d.line(`M4 38 Q8 28 18 32 Q28 36 36 30 Q40 26 37 21`, g, 8);
  d.line(`M4 38 Q8 28 18 32 Q28 36 36 30 Q40 26 37 21`, "#5aaa5a", 5, { outline: false });
  d.add(`<path d="M8 36 Q18 40 30 36 Q36 33 39 28" stroke="#d8e8a0" stroke-width="1.6" fill="none" opacity="0.7"/>`);
  for (let i = 0; i < 6; i++) d.add(`<path d="M${9 + i * 4.6} ${n(30 - Math.sin(i) * 0.6)} l1.4 -3.6 l1.4 3.6" fill="#2a5a30" stroke="${INK}" stroke-width="0.25"/>`);
  d.shape("path", `d="M31 22 Q33 10 41 11 L46 14 Q47 17 44 18 L40 18.6 Q38 24 35 26 Z"`, "#4a9a50", { dir: [0, 0, 1, 1] });
  d.shape("path", `d="M36 12 Q34 5 31 4 Q33 9 33 13 Z M40 11 Q41 5.6 44.6 4 Q43 9 43 12 Z"`, MET.bone, { sw: 0.45 });
  d.add(`<path d="M41 18 l0.6 1.6 l0.8 -1.6 M43.6 17.6 l0.5 1.4 l0.6 -1.4" fill="#fff"/><path d="M4 40 l-2 2" stroke="${g}" stroke-width="2"/>`);
  eyes(d, [[40.8, 13.8]], "#ffd040", 0.8);
  d.add(`<path d="M21 20 L26 18 M19 16 L24 14" stroke="#d8f0a0" stroke-width="0.8" opacity="0.7"/>`);
}

export const CREATURES_B: Record<string, (d: Doc) => void> = {
  "hell-hounds": hellHounds,
  "fire-elemental": fireElemental,
  "fire-giant": fireGiant,
  gargoyles,
  "dread-bat": dreadBat,
  chimeras,
  "rift-fiend": riftFiend,
  efreet,
  hydra,
  "elder-wyrm": elderWyrm,
  "battle-bears": battleBears,
  sprites,
  "giant-spiders": giantSpiders,
  cockatrices: cockatrice,
  basilisk,
  "earth-elemental": earthElemental,
  "stone-giant": stoneGiant,
  gorgons,
  behemoth,
  colossus,
  "earth-wyrm": earthWyrm,
};
