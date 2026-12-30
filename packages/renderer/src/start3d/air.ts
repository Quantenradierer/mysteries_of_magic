// Light and air of the start screen (docs/ui-visual-guide.md §2): the sky between the two worlds, the seas of cloud below and
// above, haze on everything far away, and the magic where the two towers meet. Shaders only, no images.
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, type Material, PlaneGeometry, RepeatWrapping, RGBAFormat, ShaderMaterial, SphereGeometry, Vector3, BackSide } from "three";
import { hash } from "./world";

/** How far the clouds of each world are from the point where the towers meet. */
export const LEVEL = 8.6;

export interface Air {
  uTime: { value: number };
  uNoise: { value: DataTexture };
  /** How bright the magic is, 1 when calm. */
  uPower: { value: number };
}

/** Cloudy noise that repeats, one kind in each channel; made once instead of computed for every pixel. */
export function noiseTexture(size = 256): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const soft = (t: number): number => t * t * (3 - 2 * t);
  const grid = (x: number, y: number, n: number, seed: number): number => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [soft(x - i), soft(y - j)];
    const at = (a: number, b: number): number => hash((i + a) % n, (j + b) % n, seed);
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = (from: number, octaves: number, seed: number, billow: boolean): number => {
        let [v, all, w] = [0, 0, 1];
        for (let o = 0; o < octaves; o++) {
          const n = from * 2 ** o;
          const s = grid((x / size) * n, (y / size) * n, n, seed + o);
          v += (billow ? 1 - Math.abs(s * 2 - 1) : s) * w;
          all += w;
          w *= 0.52;
        }
        return v / all;
      };
      data.set([sum(4, 6, 1, false) * 255, sum(4, 6, 20, true) * 255, sum(8, 4, 40, false) * 255, hash(x, y, 5) * 255], (y * size + x) * 4);
    }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const glsl = (hex: number): string => { const { r, g, b } = new Color(hex); return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`; };

/** The colour of the sky in a direction, also the colour things fade to with distance: dusk below, the other world's night above. */
const SKY = `
vec3 skyAt(vec3 d){
  float near = pow(max(dot(normalize(d.xz + 1e-5), normalize(vec2(.12, -1.))), 0.), 5.);
  float e = d.y;
  vec3 band = mix(${glsl(0x6c3f80)}, ${glsl(0xe88a62)}, near);
  vec3 above = mix(band, mix(${glsl(0x2e2768)}, ${glsl(0x5e3f8c)}, near), smoothstep(.0, .16, e));
  above = mix(above, ${glsl(0x0f1134)}, smoothstep(.1, .42, e));
  vec3 below = mix(band, mix(${glsl(0x46284f)}, ${glsl(0x8f4a68)}, near), smoothstep(.0, .16, -e));
  below = mix(below, ${glsl(0x2a1a3e)}, smoothstep(.1, .5, -e));
  vec3 c = e > 0. ? above : below;
  return c + near * near * exp(-abs(e - .01) * 30.) * ${glsl(0xffb878)} * .62;
}
`;

/** Haze with distance, and mist where things rise out of the clouds. */
const HAZE = `
${SKY}
vec3 hazed(vec3 c, vec3 at){
  vec3 way = at - cameraPosition;
  float far = 1. - exp(-pow(max(0., length(way) - 22.) * .0072, 1.35));
  vec3 mist = at.y > 0. ? ${glsl(0x2e428c)} : ${glsl(0xb87082)};
  c = mix(c, mist * .85, smoothstep(2.4, -.4, ${LEVEL.toFixed(1)} - abs(at.y)) * .55);
  return mix(c, skyAt(normalize(way)), min(far, .82));
}
`;

/** Adds haze to a material of the game, after whatever it already does to its shader. */
export function airy<M extends Material>(m: M): M {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vAir;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvec4 airAt = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nairAt = instanceMatrix * airAt;\n#endif\nvAir = (modelMatrix * airAt).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vAir;\n${HAZE}`)
      .replace("#include <opaque_fragment>", "outgoingLight = hazed(outgoingLight, vAir);\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => `${key}-airy`;
  return m;
}

/** Adds wind-driven cloth ripple to a glowing material whose geometry carries `aFlag`. */
export function flutter<M extends Material>(m: M, air: Air): M {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, gl) => {
    before.call(m, s, gl);
    s.uniforms.uTime = air.uTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aFlag;\nuniform float uTime;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
if (aFlag.x > 0.) {
  float u = aFlag.x, ph = aFlag.y, amp = aFlag.z;
  float w1 = sin(u * 5.2 - uTime * 3.8 + ph);
  float w2 = sin(u * 9.5 - uTime * 6.4 + ph * 1.7) * .35;
  float gust = .85 + .25 * sin(uTime * .7 + ph);
  float env = smoothstep(0., .22, u) * u;
  transformed.z += (w1 + w2) * amp * env * gust;
  transformed.y += sin(u * 4. - uTime * 3.1 + ph) * amp * .28 * env;
  transformed.x -= (1. - cos(w1 * .45)) * amp * .35 * u;
}`,
      );
  };
  m.customProgramCacheKey = () => `${key}-flutter`;
  return m;
}

const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";

export function skyDome(air: Air): { geometry: BufferGeometry; material: ShaderMaterial } {
  return {
    geometry: new SphereGeometry(300, 32, 24),
    material: new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { ...air },
      vertexShader: "varying vec3 vWay; void main(){ vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime; varying vec3 vWay;
${SKY}
void main(){
  vec3 d = normalize(vWay);
  vec3 c = skyAt(d);
  vec2 p = vec2(atan(d.x, -d.z), d.y);
  // Two veils of light drift through the night.
  float a = texture2D(uNoise, p * vec2(.32, .8) + vec2(uTime * .0012, 0.)).r, b = texture2D(uNoise, p * vec2(.55, 1.3) - vec2(uTime * .0009, .3)).g;
  float veil = smoothstep(.46, .8, a) * smoothstep(.03, .28, abs(d.y));
  c += veil * b * mix(${glsl(0x9a4ab0)}, ${glsl(0x2f8fd0)}, smoothstep(.35, .75, b)) * .55;
  // Streaks of high cloud over the light of the horizon.
  float streak = texture2D(uNoise, vec2(p.x * .35 + uTime * .0008, d.y * 3.2)).g;
  c = mix(c, c * 1.5 + ${glsl(0xff9a70)} * .1, smoothstep(.5, .8, streak) * exp(-abs(d.y) * 9.) * smoothstep(.02, .12, abs(d.y)) * .8);
  // Stars: one in some cells of a fine grid, larger ones rarer.
  vec2 cell = p * 95.; vec2 id = floor(cell);
  vec4 r = texture2D(uNoise, (id + .5) / 256.);
  float size = .05 + .16 * pow(r.a, 9.);
  vec2 off = fract(cell) - .5 - (vec2(texture2D(uNoise, (id + 40.5) / 256.).a, texture2D(uNoise, (id + 90.5) / 256.).a) - .5) * .6;
  float star = smoothstep(size, 0., length(off)) * step(.62, r.a);
  c += star * smoothstep(.1, .32, abs(d.y)) * (.75 + .25 * sin(uTime * (.6 + r.a) + r.a * 60.)) * mix(vec3(1.), ${glsl(0xbfd8ff)}, r.b) * 1.3;
  gl_FragColor = vec4(c, 1.);
  ${END}
}`,
    }),
  };
}

/** One sheet of a sea of cloud; several over each other make it deep. `night` is the other world's. */
export function cloudSheet(air: Air, layer: number, layers: number, night: boolean): ShaderMaterial {
  const [dark, light, glow] = night ? [0x141c4e, 0x4a6cc4, 0x5fd8ff] : [0x4a2c58, 0xf0a08c, 0xffa858];
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { ...air, uLayer: { value: layer / Math.max(1, layers - 1) } },
    vertexShader: "varying vec3 vAt; varying vec2 vOwn; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vOwn = position.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform float uLayer; uniform float uPower; varying vec3 vAt; varying vec2 vOwn;
${SKY}
float cloud(vec2 p){
  // The clouds turn about the axis of the two towers, faster near it.
  float r = length(p), a = 2.6 / (1. + r * .09) + uTime * .012 / (1. + r * .05);
  vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
  return texture2D(uNoise, q * .0105 + uTime * .0006).g * .6 + texture2D(uNoise, q * .037 - uTime * .0013).g * .28 + texture2D(uNoise, q * .11 + uTime * .002).r * .12;
}
void main(){
  float d = cloud(vOwn);
  float gate = mix(.3, .62, uLayer);
  float a = smoothstep(gate, gate + .16, d);
  vec3 way = vAt - cameraPosition;
  float lit = clamp((d - cloud(vOwn + vec2(${night ? "-1.6, -2.4" : "1.4, -2.6"}))) * 4.2 + .42 + uLayer * .25, 0., 1.);
  vec3 c = mix(${glsl(dark)}, ${glsl(light)}, lit * lit);
  // The magic lights the clouds from within, round the towers.
  float r = length(vOwn);
  c += ${glsl(glow)} * exp(-r * .16) * (.25 + d * .5) * uPower * .7;
  float far = length(way);
  c = mix(c, skyAt(normalize(way)), 1. - exp(-pow(max(0., far - 20.) * .0125, 1.5)));
  a *= smoothstep(4., 16., far) * mix(1., .8, uLayer);
  gl_FragColor = vec4(c, a);
  ${END}
}`,
  });
}

export const cloudGeometry = (): BufferGeometry => new PlaneGeometry(900, 460, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -200);

/** Sparks of magic that wind up from one tower and down from the other to the point between them. */
export function motes(count: number): BufferGeometry {
  const g = new BufferGeometry();
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) seeds.set([hash(i, 1), hash(i, 2), hash(i, 3), hash(i, 4)], i * 4);
  g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  return g;
}

export function motesMaterial(air: Air, scale: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...air, uScale: scale },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform float uScale; varying vec3 vTint; varying float vOn;
void main(){
  float side = aSeed.w < .5 ? -1. : 1.;
  float t = fract(aSeed.x + uTime * (.018 + aSeed.y * .026));
  // From wide and far to the middle, on a winding way.
  float y = side * mix(7.5, .35, pow(t, .8));
  float r = mix(3.4, .22, pow(t, .65)) * (.35 + aSeed.z);
  float a = aSeed.y * 6.283 + side * (t * 7. + uTime * .05);
  vec4 at = viewMatrix * modelMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.);
  gl_Position = projectionMatrix * at;
  vOn = smoothstep(0., .12, t) * smoothstep(.98, .8, t) * (.5 + .5 * sin(uTime * (1.5 + aSeed.z * 2.) + aSeed.x * 40.));
  vTint = side < 0. ? mix(${glsl(0xffb040)}, ${glsl(0xffe6b0)}, aSeed.z) : mix(${glsl(0x40d0ff)}, ${glsl(0xc0a0ff)}, aSeed.z);
  gl_PointSize = uScale * (.035 + .075 * aSeed.z * aSeed.z) / -at.z;
}`,
    fragmentShader: `varying vec3 vTint; varying float vOn;
void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint * (exp(-r * r * 5.) * 1.1 + smoothstep(.35, 0., r)) * vOn, 1.); ${END} }`,
  });
}

export function staffMotesMaterial(air: Air, scale: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...air, uScale: scale },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform float uScale; varying vec3 vTint; varying float vOn;
void main(){
  float t = fract(aSeed.x + uTime * (.2 + aSeed.y * .24));
  float r = mix(.12, .035, t) * (.5 + aSeed.z * .75);
  float y = mix(-.04, .34, t * (.4 + .6 * t));
  float a = aSeed.y * 6.283 + uTime * (1.35 + aSeed.z * 1.2) + t * 3.4;
  vec4 at = viewMatrix * modelMatrix * vec4(cos(a) * r, y, sin(a) * r, 1.);
  gl_Position = projectionMatrix * at;
  vOn = smoothstep(0., .18, t) * smoothstep(1., .42, t) * (.6 + .4 * sin(uTime * 3.2 + aSeed.x * 30.));
  vTint = mix(${glsl(0xb060ff)}, ${glsl(0xffe8ff)}, aSeed.z);
  gl_PointSize = uScale * (.011 + .018 * aSeed.z * aSeed.z) / -at.z;
}`,
    fragmentShader: `varying vec3 vTint; varying float vOn; uniform float uPower;
void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint * (exp(-r * r * 5.5) * 1.15 + smoothstep(.35, 0., r)) * vOn * uPower, 1.); ${END} }`,
  });
}

/** A soft round light that always faces the camera. `rays` lets beams stand out of it. */
export function glowMaterial(air: Air, inner: number, outer: number, strength: number, rays = false): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...air },
    vertexShader: `varying vec2 vUv2; void main(){ vUv2 = position.xy * 2.; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz)); c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform float uPower; varying vec2 vUv2;
void main(){
  float r = length(vUv2);
  float edge = smoothstep(1., .0, r);
  float g = edge * edge * exp(-r * 3.4);
  ${rays ? `float a = atan(vUv2.y, vUv2.x);
  float beam = texture2D(uNoise, vec2(a * .8 / 6.283 * 2., uTime * .008)).g * texture2D(uNoise, vec2(a * 1.6 / 6.283 * 2.5 + .3, -uTime * .011)).r;
  g = edge * edge * smoothstep(.22, .62, beam) * exp(-r * 1.9) * smoothstep(.02, .3, r) * .8;` : ""}
  vec3 c = mix(${glsl(outer)}, ${glsl(inner)}, smoothstep(.45, .0, r));
  gl_FragColor = vec4(c * g * ${strength.toFixed(2)} * uPower, 1.);
  ${END}
}`,
  });
}

/** The beam between the points of the towers, and the pale column round it. */
export function beamMaterial(air: Air): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    uniforms: { ...air },
    vertexShader: "varying vec2 vUv2; varying vec3 vN; varying vec3 vV; void main(){ vUv2 = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform float uPower; varying vec2 vUv2; varying vec3 vN; varying vec3 vV;
void main(){
  float face = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
  float to = abs(vUv2.y - .5) * 2.;
  float flow = texture2D(uNoise, vec2(vUv2.x * 2., vUv2.y * 1.2 + (vUv2.y > .5 ? 1. : -1.) * uTime * .16)).g;
  vec3 c = mix(vec3(1., .97, 1.), vUv2.y > .5 ? ${glsl(0x58c8ff)} : ${glsl(0xffb858)}, smoothstep(.0, .9, to));
  gl_FragColor = vec4(c * face * (.2 + flow * .8) * smoothstep(1., .35, to) * uPower, 1.);
  ${END}
}`,
  });
}

/** Lightning from the point between the towers to their roofs: `ends` holds where each flash goes. */
export function flashes(ends: readonly Vector3[], steps = 22): BufferGeometry {
  const g = new BufferGeometry();
  const [position, info, index] = [[] as number[], [] as number[], [] as number[]];
  ends.forEach((end, n) => {
    for (let i = 0; i <= steps; i++)
      for (const s of [-1, 1]) {
        position.push(end.x, end.y, end.z);
        info.push(i / steps, s, n);
      }
    const at = n * (steps + 1) * 2;
    for (let i = 0; i < steps; i++) { const a = at + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("aInfo", new BufferAttribute(new Float32Array(info), 3));
  g.setIndex(index);
  return g;
}

export function flashMaterial(air: Air): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { ...air },
    vertexShader: `attribute vec3 aInfo; uniform float uTime; uniform sampler2D uNoise; varying vec3 vInfo; varying float vOn;
void main(){
  float t = aInfo.x, beat = floor(uTime * 9. + aInfo.z * .37), turn = floor(uTime * .9 + aInfo.z * .61);
  vec4 r = texture2D(uNoise, vec2(fract(aInfo.z * .173 + beat * .061), t * .33 + fract(beat * .417)));
  vec4 q = texture2D(uNoise, vec2(t * .9 + fract(beat * .23), fract(aInfo.z * .31 + beat * .137)));
  float bow = sin(t * 3.1416);
  vec3 out3 = normalize(vec3(position.x, 0., position.z));
  vec3 p = position * t + out3 * bow * .28 + ((r.rgb - .5) * .55 + (q.gbr - .5) * .22) * bow;
  vec4 v = viewMatrix * modelMatrix * vec4(p, 1.);
  v.x += aInfo.y * mix(.022, .006, t);
  gl_Position = projectionMatrix * v;
  vOn = step(.6, fract(sin(turn * 12.9 + aInfo.z * 78.2) * 43758.5)) * (.55 + .45 * fract(beat * .618));
  vInfo = aInfo;
}`,
    fragmentShader: `varying vec3 vInfo; varying float vOn; uniform float uPower;
void main(){ float w = 1. - abs(vInfo.y); gl_FragColor = vec4(mix(${glsl(0xb060ff)}, vec3(1.), w * w) * (w * 1.4 + .2) * vOn * smoothstep(1., .7, vInfo.x) * uPower, 1.); ${END} }`,
  });
}

/** Darkens the picture under the menu and at the edges. `uSide` is where the menu is: x of its middle, and how wide the shade is. */
export function shadeMaterial(side: { value: Vector3 }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uSide: side },
    vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy * 2., 0., 1.); }",
    fragmentShader: `uniform vec3 uSide; varying vec2 vP;
void main(){
  vec2 p = vP + .5;
  float left = uSide.z < .5 ? smoothstep(uSide.x + uSide.y, uSide.x - uSide.y * .4, p.x) * .74 : max(smoothstep(.6, .25, p.y) * .62, smoothstep(.68, .92, p.y) * .78);
  float rim = smoothstep(.5, .95, length(vP * vec2(1.1, 1.25))) * .55;
  gl_FragColor = vec4(.03, .014, .085, 1. - (1. - left) * (1. - rim));
}`,
  });
}

/** Camera-facing quad particles for a volumetric, turbulent dragon breath plume. */
export function breathPlumeGeometry(count = 72): BufferGeometry {
  const g = new BufferGeometry();
  const pos = new Float32Array(count * 4 * 3);
  const seeds = new Float32Array(count * 4 * 4);
  const index: number[] = [];
  const corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
  for (let i = 0; i < count; i++) {
    const s = [hash(i, 11), hash(i, 23), hash(i, 37), hash(i, 53)] as const;
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c;
      pos.set([corners[c]![0], corners[c]![1], 0], v * 3);
      seeds.set(s, v * 4);
    }
    const b = i * 4;
    index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new BufferAttribute(seeds, 4));
  g.setIndex(index);
  return g;
}

/** Volumetric billowing dragonfire / storm-breath shader with temperature ramp and trailing smoke. */
export function breathPlumeMaterial(air: Air, blue: boolean, fire: { value: number }, phase: { value: number }, scale: number): ShaderMaterial {
  const [hot, mid, cool, smoke] = blue
    ? ["vec3(2.4, 3.0, 3.6)", "vec3(.35, 1.5, 2.8)", "vec3(.32, .24, 1.4)", "vec3(.06, .08, .2)"]
    : ["vec3(3.2, 2.7, 1.6)", "vec3(2.4, .88, .12)", "vec3(1.15, .2, .03)", "vec3(.13, .05, .04)"];
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: { ...air, uFire: fire, uPhase: phase, uScale: { value: scale } },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform float uFire; uniform float uPhase; uniform float uScale;
varying vec2 vUv; varying float vT; varying vec4 vSeed;
void main(){
  vUv = position.xy;
  vSeed = aSeed;
  float t = fract(aSeed.x + uTime * (1.25 + aSeed.w * .45));
  vT = t;
  float reach = smoothstep(0., .24, uPhase);
  float tail = smoothstep(.68, 1., uPhase);
  float alive = step(t, reach) * step(tail, t) * step(.005, uFire);
  float dist = t * 2.35;
  float spread = .03 + pow(t, .85) * .38;
  float ang = aSeed.y * 6.28318 + t * 2.6 + uTime * 1.5;
  vec2 swirl = vec2(cos(ang), sin(ang)) * spread * (.2 + .8 * aSeed.z);
  vec4 mv = modelViewMatrix * vec4(swirl.x, swirl.y + t * t * .32, dist, 1.);
  float rot = aSeed.y * 6.28318 + uTime * (aSeed.w - .5) * 2.8;
  float cs = cos(rot), sn = sin(rot);
  vec2 corner = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);
  float sz = mix(.14, .58, pow(t, .7)) * (.7 + .6 * aSeed.z) * uScale * alive;
  mv.xy += corner * sz;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime; uniform float uFire; uniform float uPower;
varying vec2 vUv; varying float vT; varying vec4 vSeed;
void main(){
  float r = length(vUv) * 2.;
  if (r > 1.05) discard;
  float f1 = texture2D(uNoise, vUv * 1.25 + vec2(vSeed.x * 3.7, vSeed.y * 2.9 - uTime * .85)).g;
  float f2 = texture2D(uNoise, vUv * 2.6 - vec2(vSeed.z * 2.3, uTime * 1.35 + vSeed.w * 4.1)).r;
  float n = f1 * .65 + f2 * .35;
  float shape = smoothstep(1., .16, r + (n - .45) * .78);
  if (shape < .01) discard;
  float temp = clamp(1. - vT * .92 + (n - .5) * .38 - r * .22, 0., 1.);
  vec3 col = temp > .72 ? mix(${mid}, ${hot}, (temp - .72) / .28)
           : temp > .42 ? mix(${cool}, ${mid}, (temp - .42) / .3)
           : mix(${smoke}, ${cool}, smoothstep(.12, .42, temp));
  float env = smoothstep(0., .07, vT) * smoothstep(1., .68, vT);
  gl_FragColor = vec4(col, shape * env * .74 * uFire * uPower);
  ${END}
}`,
  });
}

/** Glowing cinders / electric sparks carried along a dragon's breath. */
export function breathSparksMaterial(air: Air, scale: { value: number }, blue: boolean, fire: { value: number }, phase: { value: number }): ShaderMaterial {
  const [c1, c2] = blue ? [0x60d8ff, 0xffffff] : [0xff6010, 0xffe880];
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { ...air, uScale: scale, uFire: fire, uPhase: phase },
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform float uScale; uniform float uFire; uniform float uPhase;
varying vec3 vTint; varying float vOn;
void main(){
  float t = fract(aSeed.x + uTime * (1.6 + aSeed.y * .9));
  float reach = smoothstep(0., .24, uPhase);
  float tail = smoothstep(.68, 1., uPhase);
  float alive = step(t, reach) * step(tail, t) * step(.005, uFire);
  float ang = aSeed.y * 6.28318 + t * 5. + uTime * 2.2;
  float r = (.04 + t * .48) * (.4 + aSeed.z);
  vec4 at = viewMatrix * modelMatrix * vec4(cos(ang) * r, sin(ang) * r + t * t * .42, t * 2.65, 1.);
  gl_Position = projectionMatrix * at;
  vOn = alive * smoothstep(0., .1, t) * smoothstep(1., .6, t) * (.55 + .45 * sin(uTime * 12. + aSeed.x * 50.)) * uFire;
  vTint = mix(${glsl(c1)}, ${glsl(c2)}, aSeed.z);
  gl_PointSize = uScale * (.022 + .042 * aSeed.z * aSeed.z) * alive / -at.z;
}`,
    fragmentShader: `varying vec3 vTint; varying float vOn; uniform float uPower;
void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vTint * (exp(-r * r * 5.) * 1.3 + smoothstep(.35, 0., r)) * vOn * uPower, 1.); ${END} }`,
  });
}

/** Crackling lightning ribbons shooting along +z from the Storm Drake's mouth. */
export function breathArcsMaterial(air: Air, fire: { value: number }, phase: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { ...air, uFire: fire, uPhase: phase },
    vertexShader: `attribute vec3 aInfo; uniform float uTime; uniform sampler2D uNoise; uniform float uFire; uniform float uPhase;
varying vec3 vInfo; varying float vOn;
void main(){
  float t = aInfo.x, beat = floor(uTime * 16. + aInfo.z * .43);
  vec4 r = texture2D(uNoise, vec2(fract(aInfo.z * .173 + beat * .071), t * .37 + fract(beat * .417)));
  vec4 q = texture2D(uNoise, vec2(t * .95 + fract(beat * .23), fract(aInfo.z * .31 + beat * .137)));
  float reach = smoothstep(0., .22, uPhase);
  float tail = smoothstep(.7, 1., uPhase);
  float span = max(0., reach - tail);
  float z = mix(tail, reach, t);
  float bow = sin(t * 3.1416);
  vec3 p = position * z + ((r.rgb - .5) * .42 + (q.gbr - .5) * .18) * bow * (0.3 + z * 0.9);
  vec4 v = viewMatrix * modelMatrix * vec4(p, 1.);
  v.xy += vec2(aInfo.y, aInfo.y * .4) * mix(.018, .005, t);
  gl_Position = projectionMatrix * v;
  vOn = step(.01, span) * uFire * (.6 + .4 * fract(beat * .618));
  vInfo = aInfo;
}`,
    fragmentShader: `varying vec3 vInfo; varying float vOn; uniform float uPower;
void main(){ float w = 1. - abs(vInfo.y); gl_FragColor = vec4(mix(${glsl(0x48c8ff)}, vec3(1.4), w * w) * (w * 1.6 + .25) * vOn * smoothstep(1., .65, vInfo.x) * uPower, 1.); ${END} }`,
  });
}
