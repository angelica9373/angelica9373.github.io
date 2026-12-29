// ============================================================
// Above the water: blue sky and open sea. The fish cuts a wake
// through it, and the rings spread from where it lands.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, RIPPLES } from "./kit.js";

// [direction x, direction z, wavelength, height, speed]
const WAVES = [[0.9, 0.4, 9, 0.13, 1.1], [-0.5, 0.85, 5.6, 0.075, 1.35], [0.2, -1, 3.4, 0.042, 1.7], [1, -0.25, 2.1, 0.02, 2.2]];
export const swell = (x, z, t) => WAVES.reduce((y, [a, b, l, h, s]) => y + h * Math.sin(((x * a + z * b) * 6.283) / l + t * s), 0);
const swellGLSL = `vec3 swell(vec2 p, float t) { vec3 r = vec3(0.); float a; ${WAVES.map(([a, b, l, h, s]) => { const k = (6.283 / l).toFixed(4); return `a = dot(p, vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${k} + t * ${s.toFixed(3)}; r += vec3(sin(a), cos(a) * ${k} * vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${h.toFixed(4)};`; }).join(" ")} return r; }`;

// Far islands in the haze: [direction (radians from straight ahead), half width, height, how hazy]
const LAND = [[-0.60, 0.13, 0.062, 0.30], [-0.27, 0.055, 0.026, 0.55], [0.02, 0.05, 0.010, 0.80], [0.335, 0.045, 0.030, 0.62], [0.53, 0.12, 0.074, 0.25]];
export const ISLES = /* glsl */`
  vec3 isles(vec3 d, vec3 sky) {
    if (d.y > .10 || d.z > 0.) return sky; float a = atan(d.x, -d.z), n = texture2D(uNoise, vec2(a * 1.9, .37)).r - .5, f = texture2D(uNoise, vec2(a * 11., .71)).r - .5, l = texture2D(uNoise, vec2(a * 41., d.y * 30.)).g - .5; vec3 c = sky; float u, y;
    ${LAND.map(([a, w, h, z]) => `u = (a - (${a.toFixed(3)})) / ${w.toFixed(3)}; y = ${h.toFixed(3)} * (pow(max(1. - u * u, 0.), .7) * (1. + n * 1.5 + f * .55 + l * .22)); c = mix(c, mix(mix(vec3(.035, .10, .055), vec3(.12, .20, .08), l + .5), sky * vec3(.60, .78, .88), ${z.toFixed(2)} + .25 * smoothstep(.02, .0, d.y)), smoothstep(-.0008, .0008, y - d.y));`).join("\n    ")}
    return c; }`;

export function buildSurface(light) {
  const group = [], uRip = { value: Array.from({ length: 8 }, () => new T.Vector3(0, 0, -99)) }, uFish = { value: [0, 0, 0, 0] };

  // ---------- sea: fine grid nearby, stretched out to the horizon ----------
  const n = light ? 130 : 200, p = [], idx = [], warp = (u) => Math.sign(u) * (Math.abs(u) * 14 + Math.pow(Math.abs(u), 5) * 500);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(warp((i / n) * 2 - 1), 0, warp((j / n) * 2 - 1));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
  const sea = new T.Mesh(g, new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...shared, uRip, uFish },
    vertexShader: `uniform float uT; varying vec3 vP; ${swellGLSL} void main() { vec3 q = position; q.y = swell(q.xz, uT).x * smoothstep(60., 20., length(q.xz)); vP = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `precision highp float; ${WATER} ${RIPPLES} ${ISLES} uniform vec3 uRip[8]; uniform vec4 uFish; varying vec3 vP; ${swellGLSL}
      void main() {
        vec3 v = vP - cameraPosition; float d = length(v), far = smoothstep(4., 70., d); v /= d;
        vec3 w = swell(vP.xz, uT); vec2 s = w.yz * (1. - far * .8);
        // three sizes of wind ripples drifting across each other
        vec2 q = vP.xz, rough = vec2(.0028); ripples(q, 13., .16, vec2(.20, .58), .62, s, rough); ripples(q, 4.7, -.22, vec2(-.16, .34), .60, s, rough); ripples(q, 1.9, .42, vec2(.06, .17), .40 * smoothstep(34., 6., d), s, rough);
        // the wake: a V behind the fish (uFish: x, z, how much of it is in the water, heading), and rings from splashes and your cursor
        vec2 o = vP.xz - uFish.xy; float ca = cos(uFish.w), sa = sin(uFish.w); o = vec2(o.x * ca + o.y * sa, o.y * ca - o.x * sa); float back = max(o.x + 1.7, 0.), arm = abs(o.y) - .16 - back * .24, ring = 0.;
        float wake = exp(-arm * arm * 9. / (.3 + back * .25)) * smoothstep(.0, .6, back) * exp(-back * .20) * uFish.z, hug = exp(-pow(max(length(o * vec2(.42, 1.7)) - .62, 0.), 2.) * 22.) * uFish.z, trail = exp(-o.y * o.y * 5. / (.4 + back * .3)) * smoothstep(.9, 2.2, back) * exp(-back * .28) * uFish.z;
        s += vec2(-.25, o.y / (abs(o.y) + .25)) * sin(arm * 7. - uT * 3.) * wake * .34;      // rolls outward with the rest of the water
        for (int i = 0; i < 8; i++) { vec2 k = vP.xz - uRip[i].xy; float a = uT - uRip[i].z, l = length(k), e = l - a * 1.5; if (a > 0. && a < 3.) { float m = exp(-e * e * 9.) * (1. - a / 3.); s += k / max(l, .05) * sin(e * 11.) * m * .95; ring += m; } }
        vec3 n = normalize(vec3(-s.x, 1., -s.y)); float soft = sqrt(rough.y), fr = .02 + .98 * pow(1. - clamp(dot(n, -v), 0., 1.), 5.) / (1. + soft * 7.);
        vec3 rf = reflect(v, n); rf.y = abs(rf.y) + soft * .35; rf = normalize(rf);
        // dark water, and light glowing through the crests that stand against the sun
        vec3 body = mix(vec3(.004, .075, .125), vec3(.012, .22, .26), clamp(w.x * 2.4 + .5, 0., 1.)) + vec3(.05, .46, .42) * pow(max(dot(v, normalize(uSun + n * .35)), 0.), 5.) * clamp(w.x * 2. + .35 - s.y * .8, 0., 1.) * .45;
        vec3 c = mix(body, skySoft(rf), min(fr, .92));
        // the sun on every ripple that tilts the right way: close up you see each one, far away they melt into a road of gold
        vec3 h = normalize(uSun - v); vec2 e = -h.xz / h.y - s; float g = exp(-.5 * (e.x * e.x / rough.x + e.y * e.y / rough.y)) / (6.283 * sqrt(rough.x * rough.y));
        c += vec3(1.45, 1.50, 1.36) * min(g * (.02 + .98 * pow(1. - max(dot(h, uSun), 0.), 5.)) / max(-v.y, .07) * .036, mix(3.2, 1.5, smoothstep(12., 70., d)));
        float foam = (wake * .75 + hug * .9 + trail * .8) * smoothstep(.34, .62, texture2D(uNoise, vec2(o.x * .28 - uT * .55, o.y * .5)).r + .16 * hug) + ring * .07; c = mix(c, vec3(.95, 1., 1.), clamp(foam, 0., .75) * (.3 + .5 * texture2D(uNoise, q * .35 - uT * .03).r));
        gl_FragColor = vec4(mix(c, skyColor(normalize(vec3(v.x, .008, v.z))) * vec3(.84, .92, .96), (1. - exp(-pow(d / 300., 2.))) * .9), 1.);
      }`,
  })); sea.frustumCulled = false; group.push(sea);

  let next = 0;
  return {
    group, uFish,
    ripple(x, z) { const r = uRip.value[next = (next + 1) % 8]; r.set(x, z, shared.uT.value); },
  };
}
