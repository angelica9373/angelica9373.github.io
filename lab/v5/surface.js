// ============================================================
// Above the water: golden sky and open sea. The fish cuts a wake
// through it, and the rings spread from where it lands.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER } from "./kit.js";

// [direction x, direction z, wavelength, height, speed]
const WAVES = [[0.9, 0.4, 9, 0.13, 1.1], [-0.5, 0.85, 5.6, 0.075, 1.35], [0.2, -1, 3.4, 0.042, 1.7], [1, -0.25, 2.1, 0.02, 2.2]];
export const swell = (x, z, t) => WAVES.reduce((y, [a, b, l, h, s]) => y + h * Math.sin(((x * a + z * b) * 6.283) / l + t * s), 0);
const swellGLSL = `vec3 swell(vec2 p, float t) { vec3 r = vec3(0.); float a; ${WAVES.map(([a, b, l, h, s]) => { const k = (6.283 / l).toFixed(4); return `a = dot(p, vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${k} + t * ${s.toFixed(3)}; r += vec3(sin(a), cos(a) * ${k} * vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${h.toFixed(4)};`; }).join(" ")} return r; }`;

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
    fragmentShader: `precision highp float; ${WATER} uniform sampler2D uSlope; uniform vec3 uRip[8]; uniform vec4 uFish; varying vec3 vP; ${swellGLSL}
      void main() {
        vec3 v = vP - cameraPosition; float d = length(v), far = smoothstep(4., 70., d); v /= d;
        vec3 w = swell(vP.xz, uT); vec2 s = w.yz * (1. - far * .8);
        vec2 q = vP.xz; s += (texture2D(uSlope, q * .045 + uT * vec2(.012, .007)).rg - .5) * .42 + (texture2D(uSlope, q.yx * .13 - uT * vec2(.016, .021)).rg - .5) * mix(.30, .10, far) + (texture2D(uSlope, q * .41 + uT * vec2(.03, -.02)).rg - .5) * .13 * (1. - far);
        // the wake: a V behind the fish (uFish: x, z, how much of it is in the water, heading), and rings from splashes and your cursor
        vec2 o = vP.xz - uFish.xy; float ca = cos(uFish.w), sa = sin(uFish.w); o = vec2(o.x * ca + o.y * sa, o.y * ca - o.x * sa); float back = max(o.x + 1.7, 0.), arm = abs(o.y) - .16 - back * .24, ring = 0.;
        float wake = exp(-arm * arm * 9. / (.3 + back * .25)) * step(.001, back) * exp(-back * .20) * uFish.z, hug = exp(-pow(max(length(o * vec2(.42, 1.7)) - .62, 0.), 2.) * 22.) * uFish.z, trail = exp(-o.y * o.y * 5. / (.4 + back * .3)) * step(1.2, back) * exp(-back * .28) * uFish.z;
        s += vec2(-.25, sign(o.y)) * sin(arm * 9.) * wake * .55;
        for (int i = 0; i < 8; i++) { vec2 k = vP.xz - uRip[i].xy; float a = uT - uRip[i].z, l = length(k), e = l - a * 1.5; if (a > 0. && a < 3.) { float m = exp(-e * e * 9.) * (1. - a / 3.); s += k / max(l, .05) * sin(e * 11.) * m * .95; ring += m; } }
        vec3 n = normalize(vec3(-s.x, 1., -s.y)); float fr = .03 + .97 * pow(1. - max(dot(n, -v), 0.), 5.);
        vec3 rf = reflect(v, n); rf.y = abs(rf.y); vec3 body = mix(vec3(.003, .085, .120), vec3(.010, .22, .24), clamp(w.x * 2.2 + .5, 0., 1.));
        body += vec3(.03, .42, .36) * pow(max(dot(v, normalize(uSun + n * .4)), 0.), 3.) * clamp(w.x * 3. + .5, 0., 1.);
        vec3 c = mix(body, min(skyColor(rf), vec3(3.)), min(fr, .85)); c += vec3(3., 1.9, 1.) * pow(max(dot(rf, uSun), 0.), 420.) * 2.2;
        vec2 lazy = w.yz * .9 + s * .25; vec3 rb = reflect(v, normalize(vec3(-lazy.x, 1., -lazy.y))); rb.y = abs(rb.y); float path = max(dot(rb, uSun), 0.);      // a wide, glittering road of light toward the sun
        c += vec3(1.25, .80, .42) * pow(path, 26.) * .34 + vec3(3.4, 2.7, 1.9) * glitter(q, d, 5.2) * (pow(path, 7.) * 2.6 + .10 + .25 * clamp(w.x * 3. + .3, 0., 1.)) * smoothstep(160., 40., d);
        float foam = (wake * .75 + hug * .9 + trail * .8) * smoothstep(.34, .62, texture2D(uNoise, vec2(o.x * .28 - uT * .55, o.y * .5)).r + .16 * hug) + ring * .07; c = mix(c, vec3(1., .93, .86), clamp(foam, 0., .75) * (.4 + .6 * texture2D(uNoise, q * .9 - uT * .03).b));
        gl_FragColor = vec4(mix(c, skyColor(normalize(vec3(v.x, .012, v.z))), smoothstep(40., 330., d)), 1.);
      }`,
  })); sea.frustumCulled = false; group.push(sea);

  let next = 0;
  return {
    group, uFish,
    ripple(x, z) { const r = uRip.value[next = (next + 1) % 8]; r.set(x, z, shared.uT.value); },
  };
}
