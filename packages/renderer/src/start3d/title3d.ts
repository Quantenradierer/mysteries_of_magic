// The title cut out of gold: the shapes of `letters.ts` with depth and a chiselled edge, lit by the magic of the scene.
import { type BufferGeometry, ExtrudeGeometry, Path, Shape, ShaderMaterial, Vector2 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Lettering, Point } from "./letters";

const DEPTH = 0.045;
const EDGE = 0.0042;

const points = (p: readonly Point[]): Vector2[] => p.map(([x, y]) => new Vector2(x, y));

/** The letters round their own middle, 1 wide, their front at z = 0. */
export function titleGeometry(l: Lettering): BufferGeometry {
  const parts = l.shapes.map(({ outline, holes }) => {
    const s = new Shape(points(outline));
    s.holes = holes.map((h) => new Path(points(h)));
    return new ExtrudeGeometry(s, { depth: DEPTH, bevelEnabled: true, bevelSize: EDGE, bevelOffset: -EDGE, bevelThickness: EDGE * 1.5, bevelSegments: 2, curveSegments: 1 });
  });
  const whole = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  whole.deleteAttribute("uv");
  return whole.translate(-0.5, -l.height / 2, -DEPTH - EDGE * 1.5);
}

/** Gold that mirrors a made-up evening: bright sky, a dark line of hills, warm ground. `uSeen` fades it in. */
export function titleMaterial(uniforms: { uTime: { value: number }; uPower: { value: number }; uSeen: { value: number }; uLean: { value: Vector2 }; uTall: { value: number } }): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: "varying vec3 vN; varying vec3 vAt; varying vec3 vEye; void main(){ vN = normalize(normalMatrix * normal); vAt = position; vec4 p = modelViewMatrix * vec4(position, 1.); vEye = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: `uniform float uTime; uniform float uPower; uniform float uSeen; uniform vec2 uLean; uniform float uTall; varying vec3 vN; varying vec3 vAt; varying vec3 vEye;
vec3 evening(float y){
  vec3 low = mix(vec3(.30, .11, .035), vec3(.80, .40, .10), smoothstep(-1., -.06, y));
  vec3 high = mix(vec3(1., .74, .30), vec3(1., .95, .78), smoothstep(.02, .75, y));
  return mix(low, high, smoothstep(-.06, .05, y));
}
void main(){
  vec3 n = normalize(vN);
  float row = vAt.y / uTall;
  // Front faces are slightly hollow, so that the evening moves over them when the title or the eye does.
  vec3 m = normalize(n + vec3(vAt.x * .35 - uLean.x * .5, 0., 0.) * step(.9, n.z));
  vec3 r = reflect(-vEye, m);
  float front = smoothstep(.9, .99, n.z);
  vec3 face = mix(vec3(.86, .50, .15), vec3(1., .90, .62), smoothstep(-.5, .5, row + sin(vAt.x * 5. + uLean.x * 3.) * .06));
  vec3 c = mix(evening(r.y + uLean.y * .3), face, front);
  float side = smoothstep(.3, .0, n.z);
  c = mix(c, evening(n.y) * vec3(.34, .24, .28), side);
  // The light of the towers falls on the edges that look to it.
  c += max(0., n.x) * (1. - front) * mix(vec3(1., .55, .2), vec3(.45, .6, 1.), smoothstep(-.2, .5, row)) * .55 * uPower;
  // Now and then a gleam runs over the letters.
  float gleam = fract(uTime * .085) * 3.4 - .9;
  c += vec3(1., .93, .75) * exp(-pow((vAt.x + .5 + row * .12 - gleam) * 13., 2.)) * (.16 + .3 * (1. - side));
  gl_FragColor = vec4(c, uSeen);
}`,
  });
}
