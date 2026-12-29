// ============================================================
// The colour of the water on each page, and the small glowing
// jellyfish that drift through the darker ones.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, rng, lerp } from "./kit.js";
import { Shape, V } from "./reef.js";

// One world per page: the water looking [down, ahead, up], then sunlight, glow of living things, sunbeams (1 = a sunny shallow)
const SHALLOWS = [[0.002, 0.075, 0.150], [0.012, 0.300, 0.370], [0.130, 0.760, 0.700], 1.12, 0.0, 1.0];
const REEF = [[0.002, 0.038, 0.125], [0.006, 0.165, 0.330], [0.045, 0.450, 0.640], 1.0, 0.35, 0.9];
const KELP = [[0.004, 0.050, 0.030], [0.024, 0.165, 0.085], [0.230, 0.480, 0.170], 0.92, 0.6, 1.1];
const MARKET = [[0.055, 0.020, 0.150], [0.120, 0.120, 0.420], [0.060, 0.700, 0.800], 0.95, 0.9, 0.8];
const ABYSS = [[0.001, 0.006, 0.026], [0.002, 0.034, 0.088], [0.010, 0.120, 0.250], 0.34, 2.1, 0.35];
const LURE = [[0.001, 0.009, 0.036], [0.003, 0.052, 0.120], [0.014, 0.170, 0.300], 0.38, 1.9, 0.5];
const WORLDS = [SHALLOWS, SHALLOWS, REEF, REEF, KELP, MARKET, MARKET, MARKET, MARKET, MARKET, MARKET, ABYSS, LURE];

// c: which page, with a fraction in between. ride: 0 to 1 on the way back up to the sun
export function setWorld(c, ride = 0) {
  const i = Math.min(WORLDS.length - 2, Math.floor(c)), t = c - i, k = t * t * (3 - 2 * t), at = (q, j) => { const f = (w) => (q < 3 ? w[q][j] : w[q]), v = lerp(f(WORLDS[i]), f(WORLDS[i + 1]), k); return lerp(v, f(SHALLOWS), ride); };
  shared.uSea.value.forEach((v, q) => v.set(at(q, 0), at(q, 1), at(q, 2))); shared.uDeep.value.set(at(3), at(4), at(5));
}

export function buildJellies(light) {
  const s = new Shape(), rings = 10, seg = light ? 16 : 24, row = seg + 1, bell = (v) => { const b = v * 1.75; return [Math.sin(b) * 0.5, Math.cos(b) * 0.42]; };
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const [r, y] = bell(i / rings), a = (j / seg) * Math.PI * 2; s.p.push(Math.sin(a) * r, y, Math.cos(a) * r); s.a.push(i / rings); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const q = i * row + j; s.i.push(q, q + row, q + 1, q + 1, q + row, q + row + 1); }
  // aA runs 0 to 1 over the bell, and 1 to 2 down the tentacles
  for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.283, r = k % 3 ? 0.40 : 0.14, l = k % 3 ? 1.5 : 1.0, w = k % 3 ? 0.014 : 0.05; s.tube(Array.from({ length: 9 }, (_, i) => [V(Math.sin(a) * r, -0.02 - (i / 8) * l, Math.cos(a) * r), w * (1 - i / 9), 1 + i / 8]), 4, false); }
  const n = light ? 16 : 28, r = rng(91), mesh = new T.InstancedMesh(s.geometry(true), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...shared, uShow: { value: 0 } },
    vertexShader: `${WATER} attribute float aA; attribute vec4 aSeed; varying vec3 vP, vN; varying float vA, vS, vL; void main() {
      float t = uT * (1.1 + aSeed.w * .7) + aSeed.w * 40., beat = sin(t), s = mix(.28, .85, aSeed.w * aSeed.w); vA = aA; vS = fract(aSeed.w * 7.3);
      vec3 b = vec3(38., 0., 0.), c = vec3(mod(aSeed.x * b.x + uOff * .8 + uT * .10, b.x) - b.x * .5, -21.2 + aSeed.y * 9. + sin(t * .5) * .35 + beat * .06, -15. + aSeed.z * 15.);
      vec3 v = c - cameraPosition; float along = dot(v, uTouch.xyz); vec3 side = v - uTouch.xyz * along; float near = exp(-dot(side, side) / (1. + along * .16)) * uTouch.w; c += side / (length(side) + .2) * near * .7; vL = alive(c) + near;
      vec3 q = position; float bell = min(aA, 1.); q.xz *= 1. + beat * .16 * bell; q.y -= beat * .07 * bell; if (aA > 1.) { float k = aA - 1.; q.x += sin(t * .9 - k * 4. + position.z * 6.) * .16 * k; q.z += cos(t * .7 - k * 3.5 + position.x * 6.) * .14 * k; }
      vP = q * s + c; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragmentShader: `precision highp float; ${WATER} uniform float uShow; varying vec3 vP, vN; varying float vA, vS, vL; void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float rim = pow(1. - abs(dot(n, v)), 1.6), arm = step(1., vA);
      vec3 hue = vS < .45 ? vec3(.10, .85, 1.) : vS < .75 ? vec3(1., .28, .72) : vec3(.55, .36, 1.);
      float a = mix(.16 + .75 * rim + .5 * smoothstep(.86, 1., vA), .55 * (2. - vA), arm); vec3 c = hue * (.45 + .9 * rim + .9 * exp(-vA * vA * 9.)) * (.7 + vL * 1.1);
      float d = length(vP - cameraPosition); gl_FragColor = vec4(mix(waterColor(-v, cameraPosition.y), c, exp(-pow(d * .036, 1.6))), a * uShow * smoothstep(1.5, 3.5, d)); }`,
  }), n);
  const seed = new Float32Array(n * 4).map(() => r()); mesh.geometry.setAttribute("aSeed", new T.InstancedBufferAttribute(seed, 4)); mesh.frustumCulled = false; mesh.renderOrder = 3;
  return { mesh, show(v) { mesh.material.uniforms.uShow.value = v; mesh.visible = v > 0.01; } };
}
