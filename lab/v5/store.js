// ============================================================
// The grocery store: one long aisle with full shelves on both
// sides, five departments, and the seafood counter at the end.
// All products are made up. Light comes from lamps down the
// middle; shadows are worked out once, when the store opens.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, rng, lerp } from "./kit.js";
import { Shape, V, grass } from "./reef.js";

export const AISLE = 18;            // distance between two departments
export const COUNTER_X = -92;       // where the seafood counter stands
export const SHELF_Z = 6.0;         // shelf fronts, on both sides of the aisle
const DEEP = 2.0;                   // shelf depth
const X0 = -108, X1 = 50;           // the two ends of the store

const VERT = /* glsl */`
  #ifdef USE_INSTANCING
    attribute vec3 aSeed; uniform vec3 uPick;
  #endif
  attribute vec3 aCol; uniform float uFlip, uT; varying vec3 vP, vN, vC, vS, vO; varying vec2 vUv; varying float vHot;
  void main() {
    vUv = uv; vC = aCol; vS = vec3(0.); vO = position; vHot = 0.; mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix; vC = instanceColor; vS = aSeed;
    #endif
    vec4 p = m * vec4(position, 1.); vN = mat3(m) * normal; vN /= max(length(vN), 1e-4);
    #if defined(USE_INSTANCING) && KIND == 1
      vec3 k = m[3].xyz + vec3(0., .5, 0.) - uPick; vHot = exp(-dot(k, k) * .5);            // goods lean out toward the cursor
      p.z -= sign(p.z) * vHot * .55; p.y += vHot * .16 * abs(sin(uT * 5. + aSeed.y * 9.));
    #endif
    vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, p.y * uFlip, p.zw);
  }`;
const FRAG = /* glsl */`
  precision highp float; ${WATER}
  varying vec3 vP, vN, vC, vS, vO; varying vec2 vUv; varying float vHot;
  uniform sampler2D uShA, uShB; uniform mat4 uLA, uLB;
  #if KIND == 1 || KIND == 4
    uniform sampler2D uArt;
  #endif
  #if KIND == 2
    uniform sampler2D uMirror; uniform vec2 uRes; uniform vec4 uDrop;
  #endif
  // how much lamp light reaches a point (soft edges)
  float reach(sampler2D m, mat4 l, vec3 p) {
    vec3 q = (l * vec4(p, 1.)).xyz * .5 + .5; if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return 1.;
    float a = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.28, s = 0.; mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
    for (int i = 0; i < 10; i++) { float t = (float(i) + .5) / 10., b = float(i) * 2.4; vec2 o = r * vec2(cos(b), sin(b)) * sqrt(t) * vec2(.0050, .0011); s += step(q.z - .0016 - t * .0016, texture2D(m, q.xy + o).r); }
    return s / 10.; }
  vec3 lit(vec3 alb, vec3 n, float gloss, float shine, float ao) {
    vec3 v = normalize(cameraPosition - vP); float far = vP.z > 3.4 && vP.x > -82. ? -1. : 1.;
    vec3 l = normalize(vec3(-.30, .80, .62 * far)), h = normalize(v + l), p = vP + n * .05;
    float sh = far > 0. ? reach(uShA, uLA, p) : reach(uShB, uLB, p), dl = max(dot(n, l), 0.);
    vec3 amb = mix(vec3(.15, .085, .065), vec3(.22, .205, .215), n.y * .5 + .5) + vec3(.13, .10, .07) * max(n.z * far, 0.);
    vec3 c = alb * (amb * ao + vec3(1.10, .84, .54) * dl * sh);
    float fr = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
    return c + (storeColor(reflect(-v, n)) * fr * ao * .8 + vec3(1., .93, .8) * pow(max(dot(n, h), 0.), gloss) * sh * .6) * shine; }
  void main() {
    vec3 n = length(vN) > .01 ? normalize(vN) : vec3(0., 1., 0.); if (gl_FrontFacing == (uFlip < 0.)) n = -n; vec3 c;
    #if KIND == 0          // painted wood, metal (colour + 2) and oiled timber (colour + 4)
      float timber = step(3.5, vC.r), metal = step(1.5, vC.r) - timber; vec3 a = vC - 2. * metal - 4. * timber;
      if (timber > .5) { vec3 w = abs(n); vec2 q = w.y > .6 ? vP.xz : w.z > .6 ? vP.xy : vP.zy; float g = texture2D(uNoise, q * vec2(.09, 1.1)).r, k = texture2D(uNoise, q * vec2(.35, 6.)).a; a *= .62 + .62 * g + .16 * (k - .5); n = normalize(n + (k - .5) * .05); }
      c = lit(a, n, metal > .5 ? 120. : 36., metal > .5 ? 1.4 : .35, 1.); if (metal > .5) c += a * storeColor(reflect(normalize(vP - cameraPosition), n)) * .8;
    #elif KIND == 1        // packaged goods with printed art
      vec3 a = vC; float s = floor(vS.x), k = vS.z; vec2 u = vUv, cell = vec2(mod(s, 4.), 3. - floor(s / 4.)); float art = 0.;
      if (k < .5) { art = step(s > 5.5 ? .05 : .6, vN.z * sign(-vP.z) * (gl_FrontFacing == (uFlip < 0.) ? -1. : 1.)); }                               // boxes and bags: front
      else if (k < 1.5) { a = mix(vec3(.60, .60, .58), vC, step(.09, u.y) * step(u.y, .90)); u = vec2(fract(u.x * 2.), (u.y - .09) / .81); art = step(0., u.y) * step(u.y, 1.); }     // cans
      else { a = mix(vC * .55, mix(vC, vec3(.95, .9, .8), .15), step(.92, u.y)); u = vec2(fract(u.x * 2.), (u.y - .10) / .42); art = step(0., u.y) * step(u.y, 1.); if (art > .5) a = vec3(.93, .88, .76); }  // bottles, jars
      vec4 t = texture2D(uArt, (cell + clamp(u, .006, .994)) / 4., -.4); a = mix(a, t.rgb, t.a * art); a = a * a * (1. + .35 * a);
      float inside = smoothstep(${(SHELF_Z + DEEP * 0.95).toFixed(2)}, ${(SHELF_Z + 0.1).toFixed(2)}, abs(vP.z));
      c = lit(a, n, k > 1.5 ? 150. : k > .5 ? 60. : 44., k > 1.5 ? 1.7 : .7, mix(.25, 1., inside)) * (1. + vHot * .5);
      if (k > 1.5 && art < .5) c += vC * vC * storeColor(refract(normalize(vP - cameraPosition), n, .72)) * .35;
    #elif KIND == 2        // polished terrazzo
      vec3 a = vec3(.60, .54, .46) * (.9 + .2 * texture2D(uNoise, vP.xz * .06).r); vec4 t = texture2D(uNoise, vP.xz * .125), t2 = texture2D(uNoise, vP.zx * .21 + .37);
      vec3 chip = t.r > .56 ? vec3(.62, .25, .16) : t.g > .54 ? vec3(.08, .34, .36) : t.g > .46 ? vec3(.78, .56, .22) : vec3(.86, .82, .74);
      a = mix(a, chip, smoothstep(.25, .19, t.b) * .85); a = mix(a, vec3(.32, .28, .25), smoothstep(.20, .14, t2.b) * .7);
      float seam = smoothstep(.488, .497, abs(fract(vP.x / 9.) - .5)); a *= 1. - .4 * seam;
      vec2 s = gl_FragCoord.xy / uRes; vec3 v = normalize(cameraPosition - vP); float rough = 1. + texture2D(uNoise, vP.xz * .3).a; vec2 e = vec2(.004, .011) * rough; vec3 m = vec3(0.); for (int i = 0; i < 9; i++) m += min(texture2D(uMirror, s + (vec2(float(i % 3), float(i / 3)) - 1.) * e).rgb, vec3(3.)); m /= 9.;
      float fr = .10 + .8 * pow(1. - max(v.y, 0.), 3.), la = reach(uShA, uLA, vP + vec3(0., .03, 0.)), lb = reach(uShB, uLB, vP + vec3(0., .03, 0.));
      // the ball of water bends lamp light into bright lines on the floor
      vec2 z = (vP.xz - uDrop.xz) / 3.0; float k = exp(-dot(z, z) * 1.3) * uDrop.w, web = textureLod(uCaus, vP.xz / 5. + vec2(.05, .03) * uT, .5).r * textureLod(uCaus, vP.zx / 6.3 - vec2(.04, .05) * uT, .5).r;
      c = a * a * (vec3(.17, .14, .13) + vec3(1.0, .78, .52) * .50 * (la + lb) * (1. - k * .75)) + a * vec3(.35, .95, 1.) * k * web * 3.4 + m * fr * (1. - seam * .5);
    #elif KIND == 3        // ice
      vec3 v = normalize(cameraPosition - vP); vec4 t = texture2D(uNoise, vO.xy * .9 + vS.xy + vO.z * .5); n = normalize(n + (t.rgb - .5) * .28); float fr = pow(1. - max(dot(n, v), 0.), 3.), sh = reach(uShA, uLA, vP + n * .08);
      vec3 l = normalize(vec3(-.30, .80, .62)), r = refract(-v, n, .76); float in2 = max(dot(r, -l), 0.);
      c = mix(vec3(.10, .27, .36), vec3(.62, .80, .87), clamp(n.y * .45 + .45 + (t.g - .5) * .5, 0., 1.)) * (.34 + .50 * sh * max(dot(n, l) * .6 + .4, 0.)); c += vec3(.30, .52, .58) * pow(in2, 3.) * sh * .5 + storeColor(reflect(-v, n)) * (.05 + fr * .7) + vec3(1.) * pow(max(dot(n, normalize(v + l)), 0.), 160.) * 1.6 * sh;
    #elif KIND == 4        // signs, softly lit from inside
      vec4 t = texture2D(uArt, vUv); c = t.rgb * t.rgb * .92 + storeColor(reflect(normalize(vP - cameraPosition), n)) * .03;
    #elif KIND == 5        // timber ceiling
      vec2 q = vP.zx; float plank = abs(fract(q.x / 1.1) - .5), g = texture2D(uNoise, vec2(q.y * .05, q.x * .9 + floor(q.x / 1.1) * .37)).r; c = vec3(.34, .19, .10) * (.35 + .55 * g) * (1. - .7 * smoothstep(.46, .49, plank)) * .55;
    #elif KIND == 6        // glazed tiles shaped like fish scales
      vec2 q = vP.xy * vec2(1.15, .92), g = vec2(0.), id = g; float d = 9.;
      for (int i = 1; i >= 0; i--) { float row = floor(q.y * 2.) + float(i); vec2 k = vec2(floor(q.x + .5 * mod(row, 2.)) + .5 - .5 * mod(row, 2.), row * .5); float e = length(q - k); if (e < .5) { d = e; id = vec2(k.x * 2., row); g = q - k; break; } }
      float r = texture2D(uNoise, id * .173 + .1).a, r2 = texture2D(uNoise, id * .211).r, rim = smoothstep(.42, .49, d);
      vec3 a = mix(mix(vec3(.01, .20, .27), vec3(.04, .42, .44), r), vec3(.10, .55, .50), smoothstep(.55, .7, r2)); a = mix(a, vec3(.75, .52, .18), step(.93, r) * .75);
      n = normalize(n + vec3(g.x * .9, g.y * .9 + .2, 0.) * (.22 + rim) + vec3(r - .5, r2 - .5, 0.) * .14); c = lit(a, n, 90., 1.9, 1.) * (1. - rim * .55);
    #elif KIND == 7        // fruit, lemons, herbs, leaves
      vec3 a = vC; vec4 t = texture2D(uNoise, vO.xy * .8 + vS.xy + vO.z * .3), f = texture2D(uNoise, vO.xy * 2.4 + vO.z);
      a *= .74 + .5 * t.r; a = mix(a, a * vec3(1.2, .72, .35), smoothstep(.52, .70, t.g) * .5 * step(.5, vS.z)); if (vS.z > 1.5) a = mix(a, vec3(.04, .16, .05), smoothstep(.48, .60, texture2D(uNoise, vec2(atan(vO.z, vO.x) * .95, vO.y * .35)).r)); // melon stripes
      n = normalize(n + (f.a - .5) * .10); vec3 v = normalize(cameraPosition - vP); c = lit(a * a * 1.1 + a * .06, n, 34., .75, 1.) + a * a * pow(1. - max(dot(n, v), 0.), 2.5) * .22;
    #elif KIND == 8        // bulbs
      c = vC;
    #endif
    gl_FragColor = vec4(inWater(c, vP), 1.);
  }`;

// ---------- simple shapes with one colour per point ----------
class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  // a box with rounded edges
  box(x0, y0, z0, x1, y1, z1, col, round = 0.03) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], r = Math.min(round, (x1 - x0) / 2.01, (y1 - y0) / 2.01, (z1 - z0) / 2.01);
    for (const [a, b, s] of [[0, 1, 1], [0, 1, 0], [1, 2, 1], [1, 2, 0], [2, 0, 1], [2, 0, 0]]) {
      const w = 3 - a - b, base = this.p.length / 3, S = (k) => [lo[k], lo[k] + r, hi[k] - r, hi[k]], A = S(a), B = S(b);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const q = [0, 0, 0]; q[a] = A[i]; q[b] = B[j]; q[w] = s ? hi[w] : lo[w]; const m = q.map((v, k) => Math.min(hi[k] - r, Math.max(lo[k] + r, v))), d = q.map((v, k) => v - m[k]), l = Math.hypot(...d) || 1;
        this.p.push(...m.map((v, k) => v + (d[k] / l) * r)); this.n.push(...d.map((v) => v / l)); const u = (q[a] - lo[a]) / (hi[a] - lo[a]), v = (q[b] - lo[b]) / (hi[b] - lo[b]); this.uv.push(w === 2 && !s ? 1 - u : u, v); this.c.push(...col);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const e = base + j * 4 + i; if (s) this.i.push(e, e + 1, e + 5, e, e + 5, e + 4); else this.i.push(e, e + 5, e + 1, e, e + 4, e + 5); }
    }
    return this;
  }
  // spin a [radius, height] outline around the y axis
  lathe(line, seg, col) {
    const base = this.p.length / 3, H = line[line.length - 1][1];
    line.forEach(([r, y], k) => { const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2; this.p.push(Math.cos(t) * r, y, Math.sin(t) * r); this.n.push((Math.cos(t) * dy) / l, -dx / l, (Math.sin(t) * dy) / l); this.uv.push(1 - j / seg, y / H); this.c.push(...col); } });
    for (let k = 0; k < line.length - 1; k++) for (let j = 0; j < seg; j++) { const q = base + k * (seg + 1) + j; this.i.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); }
    return this;
  }
  // a grid from a function: f(u, v) returns a point
  sheet(nu, nv, f, col) { const b = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, e = 0.002, p = f(u, v), a = f(u + e, Math.max(v, 0.01)), d = f(u, v + e), x = a.map((q, k) => q - p[k]), y = d.map((q, k) => q - p[k]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(...n.map((q) => q / l)); this.uv.push(u, v); this.c.push(...(typeof col === "function" ? col(u, v) : col)); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i; this.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } return this; }
  tube(pts, rad, col, sides = 8) { const s = new Shape(); s.tube(pts.map((p) => [V(...p), rad, 0]), sides, false); return this.add(s, col); }
  add(shape, col) { const b = this.p.length / 3; for (const v of shape.p) this.p.push(v); for (const v of shape.n) this.n.push(v); for (let i = 0; i < shape.p.length / 3; i++) { this.uv.push(0, 0); this.c.push(...col); } for (const i of shape.i) this.i.push(i + b); return this; }
  done() { const g = new T.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), k)); A("position", this.p, 3); A("normal", this.n, 3); A("uv", this.uv, 2); A("aCol", this.c, 3); g.setIndex(this.i); return g; }
}
const metal = (r, g, b) => [r + 2, g + 2, b + 2], timber = (r, g, b) => [r + 4, g + 4, b + 4];

function picture(draw, w = 512, h = 256) { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new T.CanvasTexture(c), paint = () => { draw(c.getContext("2d"), w, h); t.needsUpdate = true; }; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {}); return t; }

// ---------- package art: 16 made-up brands. Clear parts show the package colour ----------
const BRANDS = ["Coral Crunch", "Sunny Oats", "Tide Pops", "Reef Rings", "Honey Wave", "Moon Flakes", "Kelp Crisps", "Sandy Chips", "Tomato", "Sweet Corn", "Black Beans", "Peaches", "Mango", "Berry", "Lime", "Salsa"];
function packageArt(g, W) {
  const S = W / 4, r = rng(9), cream = "#fff4dc", ink = "#2a1a14"; g.clearRect(0, 0, W, W);
  BRANDS.forEach((name, i) => {
    g.save(); g.translate((i % 4) * S, Math.floor(i / 4) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.scale(S / 512, S / 512);
    const hot = ["#ff7a2f", "#ffc52e", "#ff5d73", "#38c6c0", "#ffb01f", "#8f7bff", "#8ecf3c", "#ffd34d", "#e5372c", "#ffd23a", "#4b2a3d", "#ff9d5c", "#ff9a1f", "#c2305f", "#7cc038", "#d8391f"][i], words = name.split(" "), disc = (x, y, q, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); };
    const title = (y, size, c) => { g.fillStyle = c; g.textAlign = "center"; g.textBaseline = "middle"; words.forEach((w, k) => { g.font = `800 ${size}px Archivo, sans-serif`; const s = Math.min(1, 400 / g.measureText(w).width); g.font = `800 ${size * s}px Archivo, sans-serif`; g.fillText(w, 256, y + k * size * 0.92); }); };
    if (i < 8) { // boxes and bags: sunburst, big name, a bowl or a pile
      g.globalAlpha = 0.28; g.fillStyle = cream; for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; g.beginPath(); g.moveTo(256, 330); g.arc(256, 330, 560, a, a + 0.22); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = cream; g.beginPath(); g.roundRect(34, 34, 444, 196, 44); g.fill(); title(88, 96, ink);
      if (i < 6) { for (let k = 0; k < 26; k++) { const x = 256 + (r() - 0.5) * 230, y = 330 - r() * 62; disc(x, y, 24, hot); if (i % 2 === 1) disc(x, y, 10, cream); else disc(x - 6, y - 7, 8, "#ffffffaa"); } g.fillStyle = "#17566e"; g.beginPath(); g.ellipse(256, 346, 166, 30, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(90, 346); g.bezierCurveTo(100, 480, 412, 480, 422, 346); g.fill(); g.fillStyle = cream; g.beginPath(); g.ellipse(256, 342, 146, 19, 0, 0, 7); g.fill(); for (let k = 0; k < 9; k++) disc(150 + k * 26, 338 + (k % 2) * 8, 17, hot); }
      else for (let k = 0; k < 13; k++) { g.save(); g.translate(256 + (r() - 0.5) * 260, 385 + (r() - 0.5) * 130); g.rotate(r() * 6); g.fillStyle = k % 3 ? hot : "#e0862a"; g.beginPath(); if (i === 6) g.ellipse(0, 0, 58, 38, 0, 0, 7); else { g.moveTo(-54, 38); g.lineTo(54, 38); g.lineTo(0, -52); g.closePath(); } g.fill(); g.restore(); }
    } else if (i < 12) { // cans: name on a band, round picture
      g.fillStyle = cream; g.fillRect(0, 180, 512, 168); g.fillStyle = hot; g.fillRect(0, 168, 512, 12); g.fillRect(0, 348, 512, 12); title(words.length > 1 ? 226 : 266, words.length > 1 ? 82 : 100, ink); for (const x of [120, 256, 392]) { disc(x, 86, 52, hot); disc(x - 15, 70, 13, "#ffffff88"); g.fillStyle = "#3c7a34"; g.beginPath(); g.ellipse(x + 10, 30, 24, 10, -0.5, 0, 7); g.fill(); } for (let k = 0; k < 9; k++) disc(30 + k * 57, 430, 15, cream);
    } else { // bottles and jars: a cream label
      g.fillStyle = cream; g.fillRect(0, 0, 512, 512); g.fillStyle = hot; g.fillRect(0, 0, 512, 60); g.fillRect(0, 452, 512, 60); disc(256, 190, 92, hot); disc(228, 160, 22, "#ffffff99"); g.fillStyle = "#3c7a34"; g.beginPath(); g.ellipse(296, 92, 46, 18, -0.5, 0, 7); g.fill(); title(366, 104, ink);
    }
    g.restore();
  });
}

export function buildStore(light, renderer) {
  const scene = new T.Scene(), r = rng(77), uPick = { value: new T.Vector3(0, -99, 0) }, uDrop = { value: [0, 0, 0, 0] }, uMirror = { value: null }, uRes = { value: new T.Vector2(1, 1) };
  const uShA = { value: null }, uShB = { value: null }, uLA = { value: new T.Matrix4() }, uLB = { value: new T.Matrix4() }, uArt = { value: picture(packageArt, light ? 1024 : 2048, light ? 1024 : 2048) };
  const mat = (KIND, extra = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: { KIND }, side: T.DoubleSide, uniforms: { ...shared, uPick, uShA, uShB, uLA, uLB, uArt, ...extra } });
  const put = (g, m, parent = scene) => { const o = new T.Mesh(g, m); o.frustumCulled = false; parent.add(o); return o; };
  const solid = mat(0), goods = mat(1), natural = mat(7), bulb = mat(8), noShade = [];

  // floor, ceiling with beams, end walls
  const floor = put(new Kit().box(X0, -0.1, -34, X1, 0, 24, [0, 0, 0]).done(), mat(2, { uMirror, uRes, uDrop }));
  noShade.push(put(new Kit().box(X0, 12.4, -34, X1, 12.6, 24, [0, 0, 0]).done(), mat(5)));
  const beams = new Kit(); for (let x = X0 + 4; x < X1; x += 6) beams.box(x - 0.24, 11.5, -12, x + 0.24, 12.4, 12, timber(0.30, 0.16, 0.08), 0.06); for (const z of [-3.4, 3.4]) beams.box(X0, 11.0, z - 0.2, X1, 11.5, z + 0.2, timber(0.30, 0.16, 0.08), 0.06); noShade.push(put(beams.done(), solid));
  put(new Kit().box(X1 - 0.3, 0, -12, X1, 12.4, 12, [0.10, 0.34, 0.36]).box(X0, 0, -14, X0 + 0.3, 12.4, 14, [0.10, 0.34, 0.36]).box(-83, 0, SHELF_Z + DEEP + 0.4, X1, 12.4, SHELF_Z + DEEP + 0.6, [0.62, 0.50, 0.36]).box(-83, 0, -SHELF_Z - DEEP - 0.6, X1, 12.4, -SHELF_Z - DEEP - 0.4, [0.62, 0.50, 0.36]).done(), solid);

  // ---------- goods ----------
  const lots = { box: [], bag: [], can: [], jar: [], bottle: [] }, fruit = { round: [], melon: [], banana: [], leaf: [] };
  // departments: [frame colour, top panel colour, product colours, products and their art numbers]
  const DEPT = [
    { frame: [0.40, 0.22, 0.11], top: [0.10, 0.42, 0.20], name: "Fresh produce" },
    { frame: [0.86, 0.80, 0.68], top: [0.70, 0.10, 0.07], name: "Pantry", pal: [[0.86, 0.16, 0.10], [0.98, 0.72, 0.12], [0.10, 0.44, 0.36], [0.92, 0.42, 0.10], [0.16, 0.36, 0.60]], mix: [["can", [8, 9, 10, 11]], ["jar", [12, 13, 15]], ["can", [8, 11, 10, 9]]] },
    { frame: [0.88, 0.82, 0.70], top: [0.90, 0.52, 0.04], name: "Breakfast", pal: [[0.98, 0.70, 0.10], [0.12, 0.50, 0.70], [0.92, 0.26, 0.22], [0.36, 0.68, 0.36], [0.56, 0.30, 0.70], [0.98, 0.50, 0.14]], mix: [["box", [0, 1, 2, 3, 4, 5]], ["box", [5, 3, 1, 0]], ["jar", [13, 12]]] },
    { frame: [0.80, 0.84, 0.80], top: [0.02, 0.38, 0.48], name: "Drinks", pal: [[0.98, 0.56, 0.08], [0.72, 0.10, 0.26], [0.36, 0.66, 0.16], [0.10, 0.52, 0.66], [0.92, 0.30, 0.16]], mix: [["bottle", [12, 13, 14]], ["bottle", [14, 12, 13]], ["can", [11, 9]]] },
    { frame: [0.88, 0.80, 0.66], top: [0.46, 0.18, 0.40], name: "Snacks", pal: [[0.94, 0.30, 0.16], [0.98, 0.76, 0.14], [0.10, 0.50, 0.54], [0.44, 0.70, 0.22], [0.92, 0.40, 0.56]], mix: [["bag", [6, 7]], ["bag", [7, 6]], ["box", [2, 4, 0]]] },
  ];
  const SIZE = { box: [1.02, 1.42, 0.40], bag: [1.10, 1.36, 0.46], can: [0.74, 0.78, 0.37], jar: [0.76, 1.0, 0.38], bottle: [0.58, 1.55, 0.29] }, KINDS = { box: 0, bag: 0, can: 1, jar: 2, bottle: 2 };
  const frame = new Kit(), W = 15.6, LEVELS = [0.55, 2.42, 4.24, 6.02], TOPY = 8.0, strip = new Kit();
  const fruits = [[0.96, 0.42, 0.03], [0.80, 0.07, 0.06], [0.42, 0.70, 0.10], [0.98, 0.76, 0.08], [0.55, 0.78, 0.16], [0.90, 0.24, 0.10], [0.50, 0.10, 0.26]];
  for (let a = -2; a < 5; a++) for (const sd of [-1, 1]) {
    const cx = -a * AISLE, L = cx - W / 2, R = cx + W / 2, d = DEPT[(a + 5) % 5], zf = sd * SHELF_Z, Z = (q) => zf + sd * q;       // q: how far into the shelf
    const bx = (x0, y0, q0, x1, y1, q1, col, round) => frame.box(x0, y0, Math.min(Z(q0), Z(q1)), x1, y1, Math.max(Z(q0), Z(q1)), col, round);
    if (d.name === "Fresh produce") { // a market stand: tilted crates under a striped awning
      const wood = timber(0.52, 0.31, 0.15), dark = timber(0.36, 0.20, 0.10); bx(L, 0, 0.35, R, 0.5, DEEP, dark, 0.05); bx(L, 0, DEEP - 0.12, R, 8.6, DEEP, dark, 0.03);
      for (let q = 0; q <= 4; q++) { const x = lerp(L + 0.15, R - 0.15, q / 4); bx(x - 0.13, 0, 0.22, x + 0.13, q % 2 ? 0.6 : 7.0, 0.48, wood, 0.06); }
      [[0.62, 0.0], [2.35, 0.55], [4.05, 1.0]].forEach(([y, q], tier) => { const bins = 5, bw = W / bins;
        for (let b = 0; b < bins; b++) {
          const x0 = L + b * bw + 0.12, x1 = x0 + bw - 0.24, tilt = 0.42, col = fruits[(b * 3 + tier * 2 + (sd > 0 ? 1 : 0)) % 7], special = tier === 0 && b === 1 ? "melon" : tier === 2 && b === 3 ? "banana" : tier === 1 && b === 4 ? "leaf" : "round";
          bx(x0, y, q - 0.12, x1, y + 0.62, q - 0.02, wood, 0.04); bx(x0, y, q - 0.1, x0 + 0.09, y + 1.0, q + 0.9, wood, 0.03); bx(x1 - 0.09, y, q - 0.1, x1, y + 1.0, q + 0.9, wood, 0.03); bx(x0, y, q - 0.05, x1, y + 0.08, q + 1, dark, 0.02);
          const rad = special === "melon" ? 0.52 : special === "leaf" ? 0.42 : 0.27 + 0.05 * ((b + tier) % 3), nx = Math.max(1, Math.floor((x1 - x0 - 0.2) / (rad * 1.9))), rows = special === "melon" ? 2 : special === "banana" ? 2 : special === "leaf" ? 2 : 4;
          for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) { const off = (j % 2) * 0.5; if (i + off > nx - 0.5 && j % 2) continue; const x = x0 + 0.1 + rad + (i + off) * ((x1 - x0 - 0.2) / nx) + (r() - 0.5) * 0.06, u = 0.08 + rad + j * rad * (special === "melon" ? 1.3 : 1.25), s = rad * (0.93 + r() * 0.14); fruit[special].push([x, y + 0.42 + u * tilt + rad * 0.45 + r() * 0.06, Z(q + u * 0.8), s, s * (special === "round" ? 0.94 : special === "melon" ? 0.86 : 1), s, r() * 6.28, special === "melon" ? [0.26, 0.62, 0.16] : special === "banana" ? [0.98, 0.78, 0.08] : special === "leaf" ? [0.30, 0.66, 0.14] : col, special === "melon" ? 2 : special === "round" ? 1 : 0, null, (r() - 0.5) * 0.7]); }
          if (special === "round") for (let e = 0; e < 5; e++) fruit.round.push([lerp(x0 + 0.4, x1 - 0.4, r()), y + 0.42 + 0.95 * tilt + rad * 1.7, Z(q + 0.45 + r() * 0.35), rad, rad * 0.94, rad, r() * 6, col, 1, null, r()]);
        } });
      // awning: striped cloth with a scalloped edge
      frame.sheet(110, 14, (u, v) => { const q = v * 2.5 - 0.9, x = lerp(L - 0.2, R + 0.2, u), drop = Math.max(0, (v < 0.001 ? 1 : 0)); return [x, 6.75 + v * 1.5 - 0.16 * Math.sin(v * 3.14) + 0.035 * Math.sin(u * 60) * (1 - v) - drop * 0, Z(q)]; }, (u) => (Math.floor(u * 22) % 2 ? [0.95, 0.90, 0.78] : [0.08, 0.40, 0.20]));
      frame.sheet(220, 4, (u, v) => { const x = lerp(L - 0.2, R + 0.2, u), s = Math.abs(Math.sin(u * 22 * Math.PI)); return [x, 6.75 - v * (0.28 + 0.34 * Math.pow(s, 0.6)) + 0.035 * Math.sin(u * 60), Z(-0.9 - 0.05 * v)]; }, (u) => (Math.floor(u * 22) % 2 ? [0.95, 0.90, 0.78] : [0.08, 0.40, 0.20]));
      continue;
    }
    bx(L, 0, 0.12, R, 0.46, DEEP, d.top.map((v) => v * 0.45), 0.08); bx(L, 0, DEEP - 0.1, R, TOPY, DEEP, d.frame.map((v) => v * 0.62), 0.02);
    for (const x of [L, cx, R]) bx(x - 0.13, 0, -0.02, x + 0.13, TOPY + 0.1, DEEP, d.frame, 0.11);
    // curved top panel in the department colour
    frame.sheet(2, 14, (u, v) => { const t = v * 1.5; return [lerp(L - 0.05, R + 0.05, u), TOPY - 0.42 + Math.sin(t) * 1.05, Z(-0.42 + (1 - Math.cos(t)) * 1.35)]; }, d.top); bx(L - 0.05, TOPY - 0.5, -0.46, R + 0.05, TOPY - 0.34, -0.3, metal(0.75, 0.52, 0.2), 0.07);
    LEVELS.forEach((y, l) => {
      bx(L + 0.1, y - 0.14, 0, R - 0.1, y, DEEP, d.frame, 0.05); bx(L + 0.1, y - 0.24, -0.06, R - 0.1, y + 0.04, 0.02, d.top, 0.035);
      strip.box(L + 0.3, y + 1.56, Math.min(Z(0.10), Z(0.18)), R - 0.3, y + 1.60, Math.max(Z(0.10), Z(0.18)), [1.9, 1.45, 0.9], 0.015);
      for (let t = 0; t < 6; t++) { const x = L + 0.9 + t * 2.7 + r() * 0.6; bx(x, y - 0.22, -0.09, x + 0.42, y + 0.02, -0.05, [0.96, 0.92, 0.80], 0.02); }
      let x = L + 0.24, run = 0, col, art, lot; const [first, arts] = d.mix[(l + (sd > 0 ? 1 : 0) + a + 9) % d.mix.length];
      while (true) {
        if (run-- <= 0) { run = 2 + ((r() * 3) | 0); lot = first; const n = (r() * arts.length) | 0; art = arts[n]; col = d.pal[(r() * d.pal.length) | 0]; if (r() < 0.12) x += 0.25; }
        const [w, h, half] = SIZE[lot], grow = 0.97 + r() * 0.06; if (x + w > R - 0.2) break;
        const mid = Math.abs(x + w / 2 - cx) < w / 2 + 0.14; if (mid) { x = cx + 0.16; continue; }
        for (let q = 0; q < (light ? 1 : 2); q++) for (let k = 0; k < (lot === "can" ? (r() < 0.8 ? 2 : 1) : 1); k++) {
          if (q === 0 && r() < 0.05) continue; const turn = (r() - 0.5) * (KINDS[lot] ? 6 : 0.22) + (sd > 0 && !KINDS[lot] ? Math.PI : 0);
          lots[lot].push([x + w / 2 + (r() - 0.5) * 0.03, y + k * h, Z(0.42 + q * 0.80 + r() * 0.08), KINDS[lot] ? half : w * 0.95, h * grow, half, turn, col, KINDS[lot], [art + 0.5, r()], lot === "box" && r() < 0.06 ? 0.08 : 0]);
        }
        x += w + 0.03;
      }
    });
  }
  // barrels of fruit and potted palms in the gaps, to break up the straight lines
  const lump = new Kit(), leaves = new Kit();
  for (let a = -2; a < 5; a++) for (const sd of [-1, 1]) {
    const x = -a * AISLE - AISLE / 2, z = sd * (SHELF_Z - 0.1); if (x < -80) continue;
    if ((a + (sd > 0 ? 1 : 0)) % 2 === 0) { const s = new Kit().lathe([[0, 0], [0.92, 0], [1.02, 0.5], [1.08, 1.0], [1.02, 1.6], [0.95, 2.0], [0.85, 2.0], [0.85, 1.7], [0, 1.7]], 30, timber(0.48, 0.28, 0.13)); for (const y of [0.3, 1.62]) s.lathe([[1.0, y], [1.09, y], [1.09, y + 0.14], [1.0, y + 0.14]], 30, metal(0.3, 0.27, 0.24)); s.p = s.p.map((v, i) => v + [x, 0, z][i % 3]); lump.add(s, [0, 0, 0]); lump.c.splice(-s.c.length, s.c.length, ...s.c);
      const col = fruits[(a + 9) % 7]; for (let i = 0; i < 34; i++) { const t = i * 2.4, q = Math.sqrt(i / 34) * 0.82; fruit.round.push([x + Math.cos(t) * q, 1.95 + (1 - q) * 0.62 + r() * 0.08, z + Math.sin(t) * q, 0.27, 0.25, 0.27, r() * 6, col, 1, null, r()]); }
    } else { const s = new Kit().lathe([[0, 0], [0.55, 0], [0.62, 0.08], [0.80, 1.1], [0.88, 1.2], [0.88, 1.36], [0.76, 1.36], [0.72, 1.2], [0, 1.2]], 30, [0.72, 0.30, 0.16]); s.p = s.p.map((v, i) => v + [x, 0, z][i % 3]); lump.add(s, [0.72, 0.30, 0.16]);
      for (let i = 0; i < 17; i++) { const t = i * 2.4, up = 1 - i / 17, l = 1.7 + r() * 0.9, reachOut = 0.55 + (1 - up) * 0.75; leaves.sheet(4, 12, (u, v) => { const q = v * l * reachOut, wd = 0.34 * Math.sin(Math.min(1, v * 1.02) * 3.1) ** 0.7 * (u - 0.5), y = 1.2 + v * l * (0.75 + up * 0.9) - v * v * l * (0.55 + (1 - up) * 0.75) - Math.abs(u - 0.5) * 0.14; return [x + Math.cos(t) * q - Math.sin(t) * wd * 2, y, z + Math.sin(t) * q + Math.cos(t) * wd * 2]; }, (u, v) => [0.12 + v * 0.12, 0.44 + v * 0.18, 0.14]); }
    }
  }
  put(lump.done(), solid); put(leaves.done(), natural); put(frame.done(), solid); noShade.push(put(strip.done(), bulb));

  const orb = (f, seg = 14) => new Kit().lathe(Array.from({ length: 11 }, (_, i) => f((i / 10) * Math.PI)), seg, [1, 1, 1]).done();
  const banana = new Kit(); for (let k = 0; k < 5; k++) { const s = new Shape(), A = (k - 2) * 0.27; s.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = -0.9 + t * 1.8; return [V(q * Math.cos(A) + Math.sin(A) * 0.8, 0.55 * q * q - 0.2, q * Math.sin(A) * 0.5 + (k - 2) * 0.3), 0.21 * Math.pow(Math.sin(0.25 + t * 2.65), 0.6), 0]; }), 9, true); banana.add(s, [1, 1, 1]); }
  const lettuce = new Kit(); for (let k = 0; k < 9; k++) { const t = k * 2.4, o = 0.35 + (k / 9) * 0.65; lettuce.sheet(9, 7, (u, v) => { const a = t + (u - 0.5) * 2.1, q = o * Math.sin(v * 1.7), f = 1 + 0.12 * Math.sin(u * 26 + k) * v; return [Math.cos(a) * q * f, v * (1.25 - o * 0.55) - 0.4 + 0.07 * Math.sin(u * 21) * v, Math.sin(a) * q * f]; }, [1, 1, 1]); }
  const GEO = {
    box: new Kit().box(-0.5, 0, -1, 0.5, 1, 1, [1, 1, 1], 0.045).done(),
    bag: (() => { const k = new Kit(); for (const s of [1, -1]) k.sheet(14, 16, (u, v) => { const e = Math.pow(Math.max(0, Math.sin(Math.min(1, Math.max(0, v)) * Math.PI)), 0.45) * Math.pow(Math.max(0, Math.sin(Math.min(1, Math.max(0, u)) * Math.PI)), 0.5); return [(u - 0.5) * s * (0.94 + 0.06 * Math.cos(v * 6.28)), v, s * e * (0.92 + 0.08 * Math.sin(u * 17 + v * 9))]; }, [1, 1, 1]); return k.done(); })(),
    can: new Kit().lathe([[0, 0], [0.92, 0], [1, 0.02], [1, 0.05], [0.96, 0.08], [0.96, 0.92], [1, 0.95], [1, 0.98], [0.92, 1], [0.88, 0.96], [0, 0.96], [0, 1]], 18, [1, 1, 1]).done(),
    jar: new Kit().lathe([[0, 0], [0.86, 0], [0.97, 0.03], [1, 0.08], [1, 0.62], [0.96, 0.72], [0.82, 0.80], [0.80, 0.83], [0.88, 0.84], [0.88, 0.97], [0.84, 1], [0, 1]], 18, [1, 1, 1]).done(),
    bottle: new Kit().lathe([[0, 0], [0.86, 0], [0.97, 0.02], [1, 0.06], [1, 0.52], [0.95, 0.60], [0.74, 0.69], [0.46, 0.78], [0.36, 0.86], [0.36, 0.91], [0.44, 0.92], [0.44, 0.99], [0.40, 1], [0, 1]], 18, [1, 1, 1]).done(),
    round: orb((a) => [Math.sin(a) * (1 + 0.05 * Math.cos(a)), -Math.cos(a) * (1 - 0.22 * Math.exp(-Math.pow(Math.PI - a, 2) * 7))]), melon: orb((a) => [Math.sin(a), -Math.cos(a) * 1.18], 26), banana: banana.done(), leaf: lettuce.done(),
  };
  const m4 = new T.Matrix4(), rot = new T.Matrix4();
  // goods are grouped by department, so the ones out of sight are skipped (see cull below)
  const zones = [], instances = (geo, material, list) => {
    const group = {}; for (const o of list) (group[Math.round(o[0] / AISLE)] ||= []).push(o);
    return Object.keys(group).map((key) => {
      const part = group[key], n = part.length, g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
      const mesh = new T.InstancedMesh(g, material, n), seed = new Float32Array(n * 3), col = new Float32Array(n * 3); mesh.frustumCulled = false;
      part.forEach(([x, y, z, sx, sy, sz, turn, c, k, s, tilt], i) => { rot.makeRotationY(turn); m4.makeScale(sx, sy, sz).premultiply(rot); if (tilt) { rot.makeRotationX(tilt); m4.premultiply(rot); } m4.setPosition(x, y, z); mesh.setMatrixAt(i, m4); s = s || [r(), r()]; seed.set([s[0], s[1], k], i * 3); col.set(c, i * 3); });
      g.setAttribute("aSeed", new T.InstancedBufferAttribute(seed, 3)); mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); scene.add(mesh); zones.push([mesh, key * AISLE]); return mesh;
    });
  };
  for (const k in lots) instances(GEO[k], goods, lots[k]); for (const k in fruit) instances(GEO[k], natural, fruit[k]);

  // ---------- hanging department signs: they face you as you travel down the aisle ----------
  const plate = (w, h, x, y, z, tex, side) => put(new Kit().sheet(1, 1, side ? (u, v) => [x, y + (v - 0.5) * h, z + (u - 0.5) * w] : (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z], [1, 1, 1]).done(), mat(4, { uArt: { value: tex } }));
  const rgb = (c) => `rgb(${c.map((v) => Math.round(Math.sqrt(v) * 235)).join(",")})`, hang = new Kit();
  for (let a = 0; a < 5; a++) {
    const x = -a * AISLE + 7.4, z = 0.2, d = DEPT[a], w = 5.4, h = 1.9, y = 8.7;
    hang.box(x - 0.09, y - h / 2 - 0.12, z - w / 2 - 0.12, x + 0.09, y + h / 2 + 0.12, z + w / 2 + 0.12, timber(0.46, 0.26, 0.12), 0.08); for (const s of [-1, 1]) hang.tube([[x, y + h / 2, z + s * 2], [x, 12, z + s * 2]], 0.03, metal(0.3, 0.25, 0.2));
    plate(w, h, x - 0.1, y, z, picture((g, cw, ch) => { g.fillStyle = rgb(d.top); g.fillRect(0, 0, cw, ch); g.fillStyle = "#fff4dc"; g.textBaseline = "middle"; g.beginPath(); g.arc(ch * 0.5, ch * 0.5, ch * 0.34, 0, 7); g.fill(); g.textAlign = "left"; g.font = `750 ${ch * 0.36}px Archivo, sans-serif`; const k = Math.min(1, (cw - ch * 1.25) / g.measureText(d.name).width); g.font = `750 ${ch * 0.36 * k}px Archivo, sans-serif`; g.fillText(d.name, ch * 0.98, ch * 0.53); g.fillStyle = rgb(d.top); g.textAlign = "center"; g.font = `800 ${ch * 0.46}px Archivo, sans-serif`; g.fillText(String(a + 1), ch * 0.5, ch * 0.53); }, 1024, 360), true);
  }

  // ---------- lamps down the middle, string lights across ----------
  const dome = Array.from({ length: 12 }, (_, i) => { const t = (i / 11) * 1.5; return [Math.cos(t) * 0.95 + 0.06, Math.sin(t) * 0.72]; }), shade = (x, y, z, col) => { const s = new Kit().lathe([...dome, [0.09, 0.95]], 34, col); s.p = s.p.map((v, i) => v + [x, y, z][i % 3]); hang.add(s, col); hang.tube([[x, y + 0.9, z], [x, 12, z]], 0.025, [0.05, 0.05, 0.05]); };
  const globes = [], wires = [], warm = [2.6, 1.6, 0.7];
  for (let x = 36; x > -80; x -= AISLE / 2) for (const z of [-2.7, 2.7]) { shade(x, 9.3, z, [0.05, 0.30, 0.32]); globes.push([x, 9.3, z, 0.34, 0.34, 0.34, 0, [3.0, 2.1, 1.2], 0]); }
  for (let x = 40, k = 0; x > -81; x -= 3.6, k++) { const a = k % 2 ? 1 : -1, n = 11, P = (t) => [x - t * 3.6, 8.9 - Math.sin(t * Math.PI) * 1.0, a * lerp(-SHELF_Z + 0.3, SHELF_Z - 0.3, t)]; wires.push(P); for (let i = 1; i < n; i++) { const [q, y, z] = P(i / n); globes.push([q, y - 0.12, z, 0.085, 0.115, 0.085, 0, warm, 0]); } }
  const wire = new Kit(); for (const P of wires) wire.tube(Array.from({ length: 13 }, (_, i) => P(i / 12)), 0.012, [0.04, 0.035, 0.03], 4);
  noShade.push(put(wire.done(), solid), put(hang.done(), solid), ...instances(orb((a) => [Math.sin(a), -Math.cos(a)], 12), bulb, globes));

  // ---------- seafood counter ----------
  const K = new Kit(), cx = COUNTER_X, steel = metal(0.55, 0.56, 0.57), brass = metal(0.62, 0.42, 0.14);
  K.box(cx - 8.4, 2.7, -1.95, cx + 8.4, 3.02, 2.0, [0.80, 0.78, 0.74], 0.14).box(cx - 8.1, 2.95, 1.55, cx + 8.1, 3.30, 1.78, steel, 0.1).box(cx - 8.1, 2.95, -1.8, cx + 8.1, 4.0, -1.55, steel, 0.1).box(cx - 8, 0, -1.6, cx + 8, 0.4, 1.4, [0.10, 0.08, 0.08], 0.06);
  for (const s of [-8.0, 8.0]) K.box(cx + s - 0.14, 2.95, -1.75, cx + s + 0.14, 3.5, 1.75, steel, 0.1);
  for (let i = 0; i <= 32; i++) { const x = cx - 7.9 + i * 0.494; K.tube([[x, 0.4, 1.62], [x, 2.7, 1.62]], 0.247, [0.03, 0.27, 0.31], 14); } K.tube([[cx - 8.3, 2.35, 1.98], [cx + 8.3, 2.35, 1.98]], 0.07, brass, 12); K.tube([[cx - 8.3, 0.62, 2.0], [cx + 8.3, 0.62, 2.0]], 0.07, brass, 12);
  K.box(cx - 13, 9.0, -6.0, cx + 11, 9.25, -5.6, brass, 0.08); put(K.done(), solid);
  put(new Kit().box(cx - 14, 0, -6.3, cx + 11, 9.1, -6, [0.05, 0.34, 0.40]).done(), mat(6)); put(new Kit().box(cx - 14, 9.1, -6.4, cx + 11, 12.4, -6.05, [0.72, 0.62, 0.46]).done(), solid);
  const iceMat = mat(3), bed = (z) => 3.2 + ((1.6 - z) / 3.2) * 0.75, mound = (x, z) => bed(z) + 0.16 * Math.sin(x * 0.9 + z) + 0.10 * Math.sin(x * 2.3 - z * 2);
  put(new Kit().sheet(90, 12, (u, v) => { const x = cx - 7.9 + u * 15.8, z = 1.6 - v * 3.2; return [x, mound(x, z) + 0.02, z]; }, [1, 1, 1]).done(), iceMat);
  instances(new Kit().box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1], 0.2).done(), iceMat, Array.from({ length: light ? 900 : 2100 }, () => { const x = cx + (r() - 0.5) * 15.5, z = -1.5 + r() * 3.0, s = 0.10 + Math.pow(r(), 3) * 0.22; return [x, mound(x, z) + r() * 0.10, z, s * (0.8 + r() * 0.5), s * (0.7 + r() * 0.4), s, r() * 6, [1, 1, 1], 0, null, r() * 3]; }));
  K.p = []; const sx = cx + 2.2, sign = new Kit().box(sx - 4.3, 5.75, -6.0, sx + 4.3, 8.35, -5.62, timber(0.42, 0.23, 0.10), 0.16); put(sign.done(), solid);
  plate(8.0, 2.05, sx, 7.05, -5.60, picture((g, w, h) => { g.fillStyle = "#04354a"; g.fillRect(0, 0, w, h); g.fillStyle = "#fff4dc"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `800 ${h * 0.62}px Archivo, sans-serif`; g.fillText("Seafood", w / 2, h * 0.54); }, 1024, 262));
  const dots = []; for (let i = 0; i < 34; i++) { const t = i / 34, per = t * 21.6, w = 8.3, h = 2.5; const [x, y] = per < w ? [-w / 2 + per, h / 2] : per < w + h ? [w / 2, h / 2 - (per - w)] : per < 2 * w + h ? [w / 2 - (per - w - h), -h / 2] : [-w / 2, -h / 2 + (per - 2 * w - h)]; dots.push([sx + x, 7.05 + y, -5.56, 0.075, 0.075, 0.075, 0, warm, 0]); }
  // lemons, whole and cut, and herbs on the ice
  const lemonGeo = () => orb((a) => [Math.pow(Math.sin(a), 0.85), -Math.cos(a) * 1.25 * (1 + 0.12 * Math.pow(Math.abs(Math.cos(a)), 8))], 22);
  instances(lemonGeo(), natural, [[-6.6, 0.7], [-6.0, 0.4], [-6.4, 0.0], [4.3, 1.0], [4.9, 0.8], [4.6, 0.35], [-3.6, 1.1], [-3.0, 1.2], [6.6, 0.9], [7.0, 0.4], [0.5, 1.25]].map(([x, z], i) => [cx + x, mound(cx + x, z) + 0.24, z, 0.27, 0.27, 0.27, i * 2.1, [0.98, 0.76, 0.06], 0, null, 1.3]));
  const slice = new Kit(); for (const [x, z, t] of [[-2.4, 1.2, 0.5], [3.7, 1.15, -0.4], [1.0, 1.2, 0.2], [5.5, 0.9, 0.3], [-5.2, 1.0, -0.2]]) { const q = [cx + x, mound(cx + x, z) + 0.2, z], wheel = (rad, dz, c0, c1) => slice.sheet(28, 5, (u, v) => { const a = u * 6.283, k = rad * v; return [q[0] + Math.cos(a) * k, q[1] + Math.sin(a) * k * 0.86 + 0.1, q[2] + Math.sin(a) * k * -0.5 + dz + t * Math.cos(a) * k * 0.4]; }, (u, v) => (v > 0.88 ? c1 : (Math.abs(((u * 8) % 1) - 0.5) > 0.42 && v > 0.1 ? [0.98, 0.93, 0.7] : c0))); wheel(0.31, 0, [0.98, 0.84, 0.22], [0.98, 0.96, 0.80]); wheel(0.33, -0.04, [0.98, 0.76, 0.06], [0.98, 0.72, 0.05]); }
  put(slice.done(), natural);
  const herb = grass(21, 60, 0.03, 0.42), hn = herb.attributes.position.count; herb.setAttribute("aCol", new T.BufferAttribute(new Float32Array(hn * 3).map((_, i) => [0.22, 0.58, 0.14][i % 3]), 3)); herb.setAttribute("uv", new T.BufferAttribute(new Float32Array(hn * 2), 2));
  for (const [x, z, s] of [[-5.3, 0.4, 0.8], [6.0, 0.2, 0.85], [3.6, 0.4, 0.7], [-7.2, 0.4, 0.8], [-3.9, 0.7, 0.6]]) { const h = put(herb, natural); h.position.set(cx + x, mound(cx + x, z) - 0.05, z); h.scale.set(s * 1.2, s * 0.7, s * 1.2); }
  hang.p = []; const pend = new Kit(); for (const x of [-10.2, -4.6, 7.4]) { const s = new Kit().lathe([...dome, [0.09, 0.95]], 34, brass); s.p = s.p.map((v, i) => v + [cx + x, 6.9, 0.4][i % 3]); pend.add(s, brass); pend.tube([[cx + x, 7.8, 0.4], [cx + x, 12, 0.4]], 0.025, [0.05, 0.05, 0.05]); dots.push([cx + x, 6.95, 0.4, 0.34, 0.34, 0.34, 0, [3.0, 2.1, 1.2], 0]); }
  noShade.push(put(pend.done(), solid), ...instances(orb((a) => [Math.sin(a), -Math.cos(a)], 14), bulb, dots));

  // ---------- shadows: two views from the lamps, one for each side of the aisle, drawn once ----------
  const depthOnly = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: `void main() { mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix;
    #endif
    gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.); }`, fragmentShader: `void main() { gl_FragColor = vec4(1.); }` });
  const shadow = (side, tex, mtx) => {
    const w = light ? 2048 : 4096, t = new T.WebGLRenderTarget(w / 4, w, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: true }); t.depthTexture = new T.DepthTexture(w / 4, w, T.UnsignedIntType);
    const mid = (X0 + X1) / 2, half = (X1 - X0) / 2 + 2, cam = new T.OrthographicCamera(-10.5, 10.5, half, -half, 1, 70); cam.up.set(1, 0, 0); cam.position.set(mid - 0.30 * 36, 4 + 0.80 * 36, side * 0.62 * 36); cam.lookAt(new T.Vector3(mid, 4, 0)); cam.updateMatrixWorld();
    renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); tex.value = t.depthTexture; mtx.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  };
  const hide = [floor, ...noShade]; hide.forEach((o) => { o.visible = false; }); scene.overrideMaterial = depthOnly; shadow(1, uShA, uLA); shadow(-1, uShB, uLB); scene.overrideMaterial = null; hide.forEach((o) => { o.visible = true; });

  // show only the departments near the camera
  const cull = (x, reach) => { for (const [mesh, at] of zones) mesh.visible = at > x - 14 && at < x + reach; };
  return { cull, scene, floor, uPick, uDrop, uMirror, uRes, bed: (z) => mound(COUNTER_X, z) };
}
