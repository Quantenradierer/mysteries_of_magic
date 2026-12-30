// The materials of the 3D map. The ground and the water share one fog of war: `aFog` is 0 for never seen, 0.5 for
// remembered and 1 for seen now, and the shaders fade between the three.
import { AdditiveBlending, BackSide, Color, CustomBlending, DataTexture, DoubleSide, type Material, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, NormalBlending, OneFactor, RepeatWrapping, RGBAFormat, ShaderMaterial, SRGBColorSpace, type Texture, type IUniform, Vector2, Vector3, ZeroFactor } from "three";
import type { PlaneName } from "../terrain-art";
import { PLANE_LOOKS } from "./plane-look";

/** The colour of unexplored country, also the background behind the map. */
export const UNEXPLORED_COLOUR = 0x0b0e14;

const NOISE = `
float hash3d(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise3d(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash3d(i), hash3d(i+vec2(1.,0.)), f.x), mix(hash3d(i+vec2(0.,1.)), hash3d(i+vec2(1.,1.)), f.x), f.y); }
`;
const FOG = `
uniform sampler2D uChart;
uniform sampler2D uStamps;
uniform vec2 uWorld;
vec3 fogOfWar(vec3 lit, float fog, vec2 at){
  if (fog > 0.99) return lit;
  float grey = dot(lit, vec3(.3, .59, .11));
  vec3 remembered = mix(vec3(grey), lit, .45) * .42;
  vec3 c = mix(remembered, lit, smoothstep(.55, .95, fog));
  float cloud = noise3d(at * .7) * .6 + noise3d(at * 1.9) * .4;
  vec3 chart = texture2D(uChart, vec2(at.x, -at.y) * .05).rgb;
  vec2 worldUv = vec2(at.x / uWorld.x, 1.0 - at.y / uWorld.y);
  float inY = step(0.0, worldUv.y) * step(worldUv.y, 1.0);
  vec4 stamp = texture2D(uStamps, vec2(worldUv.x, clamp(worldUv.y, 0.0, 1.0)));
  chart = mix(chart, stamp.rgb, stamp.a * inY);
  float edge = smoothstep(.04, .4, fog * (1. + (cloud - .5) * .85));
  float ink = smoothstep(.08, .22, fog) * (1. - smoothstep(.22, .42, fog));
  vec3 outCol = mix(chart, c, edge);
  return mix(outCol, chart * .35, ink * .5);
}
`;

/** The colours of the ground and sea shaders that change with the plane; one set is shared by the materials of a map. */
export interface PlaneUniforms {
  uNear: IUniform<Color>;
  uFar: IUniform<Color>;
  uFoam: IUniform<Color>;
  /** These two are sRGB as they are, like the ground tints. */
  uBeach: IUniform<Vector3>;
  uSnow: IUniform<Vector3>;
  uChart: IUniform<Texture>;
  uStamps: IUniform<Texture>;
  uWorld: IUniform<Vector2>;
}
function defaultTexture(r: number, g: number, b: number, a: number): DataTexture {
  const tex = new DataTexture(new Uint8Array([r, g, b, a]), 1, 1, RGBAFormat);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
export function planeUniforms(): PlaneUniforms {
  const u: PlaneUniforms = {
    uNear: { value: new Color() },
    uFar: { value: new Color() },
    uFoam: { value: new Color() },
    uBeach: { value: new Vector3() },
    uSnow: { value: new Vector3() },
    uChart: { value: defaultTexture(0xa4, 0x8b, 0x5a, 255) },
    uStamps: { value: defaultTexture(0, 0, 0, 0) },
    uWorld: { value: new Vector2(60, 40) },
  };
  setPlane(u, "solarius");
  return u;
}
export function setPlane(u: PlaneUniforms, plane: PlaneName): void {
  const look = PLANE_LOOKS[plane];
  u.uNear.value.set(look.near);
  u.uFar.value.set(look.far);
  u.uFoam.value.set(look.foam);
  u.uBeach.value.set(...look.beach);
  u.uSnow.value.set(...look.snow);
}

/** The ground and, with `ways`, the roads and rivers on it. */
export function groundMaterial(ways: boolean, plane: PlaneUniforms, time?: IUniform<number>): MeshLambertMaterial {
  const m = new MeshLambertMaterial(ways ? { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 } : {});
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time ?? { value: 0 }, uBeach: plane.uBeach, uSnow: plane.uSnow, uChart: plane.uChart, uStamps: plane.uStamps, uWorld: plane.uWorld });
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aTint; attribute float aFog; varying vec3 vTint; varying float vFog; varying vec3 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTint = aTint; vFog = aFog; vAt = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vTint; varying float vFog; varying vec3 vAt;\nuniform float uTime; uniform vec3 uBeach; uniform vec3 uSnow;\n${NOISE}${FOG}`)
      .replace(
        "#include <color_fragment>",
        ways
          ? "vec3 tint = vTint * (.92 + .16 * noise3d(vAt.xz * 14.));\ndiffuseColor.rgb = pow(tint, vec3(2.2));"
          : `vec3 tint = vTint;
float fine = noise3d(vAt.xz * 24.), mid = noise3d(vAt.xz * 8.), broad = noise3d(vAt.xz * .8);
// Snow lies on bright stone; the red of lava, also where it fades into the ash around it, counts as dark.
float hot = max(0., tint.r - max(tint.g, tint.b) - .14);
float stone = smoothstep(.3, .36, dot(tint, vec3(.333)) - hot * .8);
tint = mix(tint, uSnow, smoothstep(.72, .92, vAt.y - mid * .22) * stone);
float beach = 1. - smoothstep(.03, .1, abs(vAt.y - .025) + (mid - .5) * .03);
tint = mix(tint, uBeach, beach * .9);
tint *= .84 + fine * .12 + mid * .14 + (broad - .5) * .16;
diffuseColor.rgb = pow(tint, vec3(2.2));`,
      )
      .replace(
        "#include <opaque_fragment>",
        `vec2 cloudAt = vAt.xz * .11 + vec2(uTime * .045, uTime * .022);
float cloudPatch = noise3d(cloudAt) * .65 + noise3d(cloudAt * 2.1 - vec2(uTime * .02, 0.)) * .35;
outgoingLight *= 1. - smoothstep(.54, .86, cloudPatch) * .11;
outgoingLight = fogOfWar(outgoingLight, vFog, vAt.xz);
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => (ways ? "mysteries-ways" : "mysteries-ground");
  return m;
}

/** Noise carried along `flow`. It is taken from where the water is and drifts a short way, twice in turn, so it stays whole where the river bends. */
const DRIFT = `
float drift3d(vec2 at, vec2 flow, float t){
  float a = fract(t), b = fract(t + .5);
  return mix(noise3d(at - flow * a * 1.6), noise3d(at - flow * b * 1.6 + 17.), abs(1. - 2. * a));
}
`;

/** Animated river water: flows along `aFlow`, harmonizes with the sea, and fades seamlessly at river mouths. */
export function riverMaterial(time: IUniform<number>, plane: PlaneUniforms): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: time, uNear: plane.uNear, uFar: plane.uFar, uFoam: plane.uFoam, uChart: plane.uChart, uStamps: plane.uStamps, uWorld: plane.uWorld });
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec3 aTint; attribute float aFog; attribute vec2 aFlow; attribute float aBank; attribute float aCap;\nvarying vec3 vTint; varying float vFog; varying vec3 vAt; varying vec2 vFlow; varying float vBank; varying float vCap;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvTint = aTint; vFog = aFog; vAt = (modelMatrix * vec4(position, 1.)).xyz; vFlow = aFlow; vBank = aBank; vCap = aCap;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vTint; varying float vFog; varying vec3 vAt; varying vec2 vFlow; varying float vBank; varying float vCap;\nuniform float uTime; uniform vec3 uNear; uniform vec3 uFar; uniform vec3 uFoam;\n${NOISE}${DRIFT}${FOG}`,
      )
      .replace(
        "#include <color_fragment>",
        `vec2 flow = length(vFlow) > .01 ? normalize(vFlow) : vec2(1., 0.);
float n1 = drift3d(vAt.xz * 4.2, flow, uTime * .35);
float n2 = drift3d(vAt.xz * 8.6 + 4.3, flow, uTime * .55);
float ripple = n1 * .6 + n2 * .4;
float center = 1. - smoothstep(.18, .96, vBank);
float mouth = 1. - smoothstep(.004, .035, vAt.y);
vec3 riverCol = mix(pow(vTint, vec3(2.2)), uNear, .45);
riverCol = mix(riverCol, mix(riverCol, uFar, .22), center * .45);
riverCol = mix(riverCol, uNear, mouth * .85) * (.91 + .18 * ripple);
float crest = smoothstep(.72, .94, ripple) * (.18 + .35 * center) * (1. - mouth * .6);
float bankEdge = smoothstep(.62, .92, vBank) * (1. - smoothstep(.92, 1., vBank));
float bankFoam = bankEdge * smoothstep(.52, .86, ripple) * (1. - mouth);
float shimmer = smoothstep(.76, .95, n2) * (.15 + .35 * center) * (1. - mouth * .7);
diffuseColor.rgb = mix(riverCol, uFoam, clamp(crest * .16 + bankFoam * .28 + shimmer * .14, 0., .38));
diffuseColor.a = smoothstep(.0025, .015, vAt.y) * vCap;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `vec2 swell = vAt.xz * 5.5;
float rx = drift3d(swell + vec2(.5, 0.), flow, uTime * .45) - drift3d(swell - vec2(.5, 0.), flow, uTime * .45);
float rz = drift3d(swell + vec2(0., .5), flow, uTime * .45) - drift3d(swell - vec2(0., .5), flow, uTime * .45);
vec3 wPerturb = vec3(rx, 0., rz) * .8;
vec3 rNormal = normalize(normal + (viewMatrix * vec4(wPerturb, 0.)).xyz);
vec3 eye = normalize(vViewPosition);
vec3 refl = reflect(-eye, rNormal);
vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
float fresnel = pow(1. - max(0., dot(rNormal, eye)), 3.);
outgoingLight += mix(uNear, uFoam, .4) * .28 * fresnel * smoothstep(-.2, .6, dot(refl, up)) * (1. - mouth * .7);
outgoingLight += uFoam * shimmer * .08 * (1. - mouth * .7);
#if NUM_DIR_LIGHTS > 0
float glint = pow(max(0., dot(refl, directionalLights[0].direction)), 44.);
outgoingLight += directionalLights[0].color * glint * (.35 + .25 * (1. - vBank)) * (1. - mouth * .8);
#endif
outgoingLight = mix(outgoingLight, uNear * (.93 + .14 * ripple), mouth * .75);
outgoingLight = fogOfWar(outgoingLight, vFog, vAt.xz);
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => "mysteries-river";
  return m;
}

/** The sea: its colour follows the depth, foam runs along the coast. `uTime` moves it. */
export function waterMaterial(time: IUniform<number>, plane: PlaneUniforms): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    uniforms: { uTime: time, uChart: plane.uChart, uStamps: plane.uStamps, uWorld: plane.uWorld, uNear: plane.uNear, uFar: plane.uFar, uFoam: plane.uFoam },
    vertexShader: `attribute float aDepth; attribute float aFog; varying float vDepth; varying float vFog; varying vec2 vAt;
void main(){ vDepth = aDepth; vFog = aFog; vAt = (modelMatrix * vec4(position, 1.)).xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uNear; uniform vec3 uFar; uniform vec3 uFoam; varying float vDepth; varying float vFog; varying vec2 vAt;
${NOISE}${FOG}
void main(){
  if (vDepth < -.03) discard;
  float a = noise3d(vAt * vec2(1.6, 4.) + uTime * .22), b = noise3d(vAt * vec2(3.6, 11.) - uTime * .3 + 9.);
  float s = noise3d(vAt * vec2(5.2, 14.) + vec2(uTime * .38, -uTime * .26));
  float deep = smoothstep(.02, .5, vDepth);
  float shimmer = smoothstep(.62, .96, a * b * 1.45 + s * .25);
  vec3 c = mix(uNear, uFar, deep) * (.93 + .14 * a) + shimmer * .05 * uFoam;
  float shoreNoise = noise3d(vAt * 3.2 + uTime * .15);
  float swell = smoothstep(.7, .95, sin(vDepth * 42. + uTime * 1.15 + shoreNoise * 3.2)) * smoothstep(.24, .025, vDepth);
  float edgeFoam = 1. - smoothstep(0., .038 + shoreNoise * .018, vDepth);
  float shoreHighlight = smoothstep(.12, .01, vDepth) * (.25 + .75 * shoreNoise) * .18;
  float capWave = noise3d(vAt * vec2(3.2, 7.5) + vec2(uTime * .28, -uTime * .18));
  float capFleck = noise3d(vAt * vec2(9., 15.) - vec2(uTime * .34, uTime * .24));
  float whitecaps = smoothstep(.86, .97, capWave * capFleck * 1.35) * smoothstep(.16, .42, vDepth);
  float foam = max(max(swell, edgeFoam), whitecaps * .3);
  c = mix(c, uFoam, clamp(foam * .72 + shoreHighlight, 0., .85));
  float known = smoothstep(.04, .4, vFog);
  gl_FragColor = vec4(fogOfWar(c, vFog, vAt), mix(1., clamp(mix(.55, .97, deep) + foam * .25, 0., 1.), known));
  #include <colorspace_fragment>
}`,
  });
}

/** Soft drifting atmospheric motes / fireflies for forests, swamps, and magic sites. */
export function moteMaterial(time: IUniform<number>): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: time },
    vertexShader: `attribute vec3 aColor; attribute vec4 aPhase; uniform float uTime; varying vec3 vColor; varying float vAlpha;
void main(){
  vColor = aColor;
  float t = uTime * aPhase.z + aPhase.x;
  vec3 pos = position + vec3(sin(t * .9) * aPhase.y, sin(t * 1.35 + 1.7) * aPhase.y * .45, cos(t * .75 + .8) * aPhase.y);
  vAlpha = (.4 + .6 * (.5 + .5 * sin(t * 1.7 + aPhase.x * 3.1))) * aPhase.w;
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.);
  gl_PointSize = clamp(28. / max(.5, -mvPosition.z), 2., 9.);
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha;
void main(){
  float d = length(gl_PointCoord - vec2(.5)) * 2.;
  if (d > 1.) discard;
  float glow = pow(1. - d, 2.);
  gl_FragColor = vec4(vColor, glow * vAlpha * .75);
  #include <colorspace_fragment>
}`,
  });
}

/** Alpha-blended atmospheric particles: valley mist, volcano ash/smoke, city hearth wisps, and gliding sea-birds. */
export function atmosphereMaterial(time: IUniform<number>): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: NormalBlending,
    uniforms: { uTime: time },
    vertexShader: `attribute vec3 aColor; attribute vec4 aPhase; attribute vec3 aStyle; uniform float uTime; varying vec3 vColor; varying float vAlpha; varying float vSharpness;
void main(){
  vColor = aColor;
  vSharpness = aStyle.z;
  float t = uTime * aPhase.z + aPhase.x;
  vec3 pos = position;
  if (aStyle.y > 0.) {
    float cycle = fract(t * .28);
    pos += vec3(sin(t * 1.1) * aPhase.y + cycle * .08, cycle * aStyle.y, cos(t * .85 + 1.2) * aPhase.y);
    vAlpha = sin(cycle * 3.14159265) * aPhase.w;
  } else {
    pos += vec3(sin(t * .75) * aPhase.y, sin(t * 1.1 + 1.3) * aPhase.y * .14, cos(t * .65 + .9) * aPhase.y);
    vAlpha = (.65 + .35 * sin(t * 1.2 + aPhase.x * 2.3)) * aPhase.w;
  }
  vec4 mvPosition = modelViewMatrix * vec4(pos, 1.);
  gl_PointSize = clamp((26. * aStyle.x) / max(.5, -mvPosition.z), 1.5, 36.);
  gl_Position = projectionMatrix * mvPosition;
}`,
    fragmentShader: `varying vec3 vColor; varying float vAlpha; varying float vSharpness;
void main(){
  float d = length(gl_PointCoord - vec2(.5)) * 2.;
  if (d > 1.) discard;
  float soft = pow(1. - d, 1.7);
  float crisp = 1. - smoothstep(.35, .95, d);
  float shape = mix(soft, crisp, vSharpness);
  gl_FragColor = vec4(vColor, shape * vAlpha);
  #include <colorspace_fragment>
}`,
  });
}

export interface ModelMaterials {
  lit: MeshLambertMaterial;
  glow: MeshBasicMaterial;
  /** The same two for things on remembered ground. */
  litDim: MeshLambertMaterial;
  glowDim: MeshBasicMaterial;
}

export function modelMaterials(): ModelMaterials {
  const dim = 0x5e6268;
  return {
    lit: new MeshLambertMaterial({ vertexColors: true }),
    glow: new MeshBasicMaterial({ vertexColors: true }),
    litDim: new MeshLambertMaterial({ vertexColors: true, color: dim }),
    glowDim: new MeshBasicMaterial({ vertexColors: true, color: dim }),
  };
}

export interface FigureMaterials {
  lit: MeshLambertMaterial;
  glow: MeshBasicMaterial;
  /** Draws the shadow of a posed figure in its pose, and the lighter one of a ghost. */
  depth?: MeshDepthMaterial;
}

/**
 * The materials of finished models: steel and scales reflect sky and sun, thin things (a shine below 0) let the sun through
 * to their shaded side, and edges catch a little light. With `poses` (a
 * `PoseTable`) the figures are instances whose colour attribute holds their row in the table and their own tint.
 *
 * With `ghost` they are see-through: a pixel's samples are covered in part, as at the smooth edge of a solid thing
 * (alpha to coverage). Ghosts write depth and are drawn with the solid models, so nothing has to be sorted: what is nearer
 * hides the same samples of what is behind it, of its own back as of the next figure, and the sea fills in the rest.
 */
export function figureMaterials(poses?: IUniform<DataTexture>, ghost = false): FigureMaterials {
  const fit = <M extends Material>(m: M, kind: string): M => {
    const veil = ghost && kind !== "glow";
    m.onBeforeCompile = (s, gl) => {
      if (poses) s.uniforms.uPoses = poses;
      s.vertexShader = s.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
attribute vec4 aRig; varying float vShine;
${poses ? `uniform highp sampler2D uPoses;
mat4 jointAt(float part){ int c = int(part + .5) * 3, r = int(instanceColor.x + .5);
  return transpose(mat4(texelFetch(uPoses, ivec2(c, r), 0), texelFetch(uPoses, ivec2(c + 1, r), 0), texelFetch(uPoses, ivec2(c + 2, r), 0), vec4(0., 0., 0., 1.))); }` : ""}`,
        )
        .replace("void main() {", `void main() {\nvShine = aRig.w;${poses ? "\nmat4 joint = jointAt(aRig.y) * (1. - aRig.z) + jointAt(aRig.x) * aRig.z;" : ""}`);
      if (poses)
        s.vertexShader = s.vertexShader
          .replace("#include <color_vertex>", veil ? "vColor = vec4(color.rgb * instanceColor.y, color.a);" : "vColor = vec4(color * instanceColor.y, 1.);")
          .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nobjectNormal = mat3(joint) * objectNormal;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = (joint * vec4(transformed, 1.)).xyz;");
      if (kind === "lit")
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShine;").replace(
          "#include <opaque_fragment>",
          `vec3 eye = normalize(vViewPosition), bounce = reflect(-eye, normal), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz;
vec3 around = mix(vec3(.12, .1, .08), vec3(.62, .74, .92), smoothstep(-.3, .6, dot(bounce, up)));
float glint = pow(max(0., dot(bounce, directionalLights[0].direction)), 22.);
float shine = max(0., vShine), through = max(0., -vShine) * max(0., -dot(normal, directionalLights[0].direction));
outgoingLight = outgoingLight * (1. - shine * .35) + shine * (around * (diffuseColor.rgb + .06) + vec3(1., .92, .78) * glint * .75) + through * RECIPROCAL_PI * directionalLights[0].color * diffuseColor.rgb;
outgoingLight += pow(1. - max(0., dot(normal, eye)), 3.) * (.35 + .65 * max(0., dot(normal, up))) * vec3(.13, .15, .18) * (.25 + diffuseColor.rgb * 1.6);
#include <opaque_fragment>`,
        );
      if (!veil) return;
      const grain = "float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));";
      // Every second point of the shadow map is left open: the soft edge of the shadows makes that half a shadow.
      if (kind === "depth") s.fragmentShader = s.fragmentShader.replace("void main() {", "void main() {\nif (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) > .5) discard;");
      // It shines faintly by itself, so its shaded side is no dark hole, and is more solid where the surface turns away: the
      // outline stays. The grain hides the few steps the samples allow; without samples it does all the work.
      else
        s.fragmentShader = s.fragmentShader.replace(
          "#include <opaque_fragment>",
          `outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25, .45);
float turned = 1. - abs(dot(normal, normalize(vViewPosition)));
outgoingLight += turned * turned * turned * vec3(.2, .26, .34) * (1. - vColor.a * .5);
diffuseColor.a = clamp(vColor.a + turned * turned * .5, 0., 1.);
${grain}
${Number(gl.getContext().getParameter(gl.getContext().SAMPLES)) > 1 ? "if (diffuseColor.a < .97) diffuseColor.a += (grain - .5) * .16;" : "if (diffuseColor.a < grain) discard;"}
#include <opaque_fragment>`,
        );
    };
    // Cloth is one surface seen from both sides, and an open end of a limb shows its inside instead of a hole.
    m.side = DoubleSide;
    m.shadowSide = BackSide;
    m.customProgramCacheKey = () => `mysteries-figure-${kind}-${poses ? "posed" : "still"}${veil ? "-ghost" : ""}`;
    // The canvas keeps its own alpha: only the colour is written.
    if (veil && kind === "lit") Object.assign(m, { alphaToCoverage: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    return m;
  };
  return {
    lit: fit(new MeshLambertMaterial({ vertexColors: true }), "lit"),
    glow: fit(new MeshBasicMaterial({ vertexColors: true }), "glow"),
    ...(poses || ghost ? { depth: fit(new MeshDepthMaterial(), "depth") } : {}),
  };
}
