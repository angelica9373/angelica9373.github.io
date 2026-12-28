// ============================================================
// The reef market: six stalls grown into a reef wall, one per
// project plus one for the tools. The goods are shells, pearls
// and jars of glowing plankton; light comes from lantern
// jellyfish. The whole street slides past the fish (uMk.x).
// ============================================================
import * as T from "./vendor/three.js";
import { SAND, LAMP, BAKED, BAKED_VERT, BAKED_FRAG, baked, shared, WATER, rng, vnoise, lerp, smooth } from "./kit.js";
import { Shape, V, PALETTE } from "./reef.js";

export const GAP = 17;              // distance between two stalls (two lanterns each, see LAMP in kit.js)
const FRONT = -3.4, WIDE = 14.4;    // where the shelves start, and how wide a stall is
export const PERCH = [-3.4, -0.4, -4.4, -1.7, -3.0, -0.7]; // the rock in front of each stall where the crab stops
const LEDGE = [2.0, 4.1, 6.05];     // shelf heights above the sand

// one entry per stall: the sign, the two awning colours, and how its shelves are filled
export const STALLS = [
  { sign: "Reef Market", awning: [[0.95, 0.30, 0.20], [0.98, 0.86, 0.68]], fill: "mixed" },
  { sign: "Quality", awning: [[0.10, 0.55, 0.62], [0.94, 0.90, 0.80]], fill: "pearls" },
  { sign: "Assortment", awning: [[0.98, 0.62, 0.10], [0.96, 0.88, 0.70]], fill: "sorted" },
  { sign: "Lookout", awning: [[0.42, 0.20, 0.66], [0.94, 0.80, 0.84]], fill: "map" },
  { sign: "Briefs", awning: [[0.92, 0.26, 0.42], [0.98, 0.84, 0.72]], fill: "brief" },
  { sign: "Tools", awning: [[0.12, 0.46, 0.30], [0.95, 0.88, 0.66]], fill: "tools" },
];

const VERT = /* glsl */`
  ${WATER} ${BAKED_VERT} attribute vec4 aSeed; uniform vec3 uPick; uniform float uShow; varying vec3 vP, vN, vO, vC; varying vec4 vS; varying vec2 vUv; varying float vHot;
  void main() {
    readLight(); vUv = uv; vO = position; vC = instanceColor; vS = aSeed; vHot = 0.; vec3 root = instanceMatrix[3].xyz, q = position;
    if (aSeed.x > 4.5 && aSeed.x < 5.5) { float b = uT * 1.7 + aSeed.y * 6.28, s = sin(b); q.xz *= 1. + s * .07 * step(-.1, q.y); if (q.y < 0.) q.xz += vec2(sin(b * .7 + q.y * 2.4), cos(b * .6 + q.y * 2.)) * q.y * -.10; }   // lanterns breathe, their arms drift
    vec3 p = mat3(instanceMatrix) * q;
    #ifdef TRAIL      // the drifting lights that lead to the market
      root.x = mod(root.x + uOff, 46.) - 30.; root.y += root.x * .13 + sin(uT * .6 + aSeed.y * 6.) * .35; p *= uShow * smoothstep(-30., -24., root.x) * smoothstep(16., 12., root.x);
    #else
      root.x += uMk[0]; vec3 k = root + vec3(0., .4, 0.) - uPick; if (aSeed.x < 4.5 && aSeed.w > .5) { vHot = exp(-dot(k, k) * .45); root.z += vHot * .55; root.y += vHot * .22 * abs(sin(uT * 5. + aSeed.y * 9.)); }   // goods lean out toward the cursor
    #endif
    vP = root + p; vN = mat3(instanceMatrix) * (normal / max(vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)), vec3(1e-4))); vN /= max(length(vN), 1e-4);
    gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
  }`;
const FRAG = /* glsl */`
  precision highp float; ${WATER} ${BAKED_FRAG} varying vec3 vP, vN, vO, vC; varying vec4 vS; varying vec2 vUv; varying float vHot;
  #ifdef ART
    uniform sampler2D uArt;
  #endif
  void main() {
    vec3 n = length(vN) > .01 ? normalize(vN) : vec3(0., 1., 0.), v = normalize(cameraPosition - vP), a = vC, glow = vec3(0.); if (!gl_FrontFacing) n = -n; vec3 n0 = n; float gloss = 40., spec = .5, thin = 0., ao = 1., k = vS.x;
    vec4 t = texture2D(uNoise, vO.xy * .7 + vS.yz + vO.z * .4), f = texture2D(uNoise, vO.xy * 2.6 + vS.zy + vO.z);
    #ifdef ART
      vec4 art = texture2D(uArt, vUv, -.5); if (art.a < .5) discard; a = art.rgb * art.rgb * (.55 + .5 * t.r); n = normalize(n + (f.rgb - .5) * .35); spec = .2; glow = a * .22;
    #else
    if (k < .5) {          // scallop shells: ribs, growth rings and a pale rim
      float rib = cos(vUv.x * 34.56), ring = texture2D(uNoise, vec2(vS.y, vUv.y * .8 + rib * .012)).r; a *= .72 + .34 * smoothstep(-.7, .4, rib); a = mix(a, vec3(.98, .92, .82), smoothstep(.50, .66, ring) * .34 + smoothstep(.94, 1., vUv.y) * .35); a *= mix(.55, 1., smoothstep(0., .3, vUv.y)); if (!gl_FrontFacing) a = mix(a, vec3(.95, .74, .66), .3); gloss = 70.; spec = .8; thin = vS.w > .5 ? .15 : .55;
    } else if (k < 1.5) {  // pearls
      float e = pow(1. - max(dot(n, v), 0.), 2.); a = mix(a, a * vec3(.8, 1.05, 1.1) + vec3(.16, .02, .10), e + .3 * t.r); gloss = 220.; spec = 1.9;
    } else if (k < 2.5) {  // glass jars of glowing plankton
      float cork = step(.87, vUv.y), lit = smoothstep(.02, .12, vUv.y) * smoothstep(.76, .62, vUv.y), face = max(dot(n, v), 0.), s = texture2D(uNoise, vec2(vUv.x * 2. + uT * .012, vUv.y * .8 - uT * .02) + vS.yz).b, s2 = texture2D(uNoise, vec2(vUv.x * 3. - uT * .017, vUv.y * 1.3 - uT * .011) + vS.zy).b;
      a = mix(vC * .10 + .02, vec3(.42, .27, .14) * (.6 + .6 * f.r), cork); glow = (1. - cork) * lit * vC * (.22 + .5 * face * face + 2.4 * smoothstep(.22, .05, s) + 1.6 * smoothstep(.18, .04, s2)) + (1. - cork) * waterColor(refract(-v, n, .75), cameraPosition.y) * .5; gloss = 240.; spec = 2.2 - cork * 2.;
    } else if (k < 3.5) {  // starfish, urchins, ropes and posts
      a *= .6 + .6 * f.r; a = mix(a, vec3(1., .9, .74), smoothstep(.24, .12, texture2D(uNoise, vO.xy * 1.7 + vS.y).b) * .45); n = normalize(n + (f.a - .5) * .4); spec = .25;
    } else if (k < 4.5) {  // woven baskets
      vec2 q = vec2(vUv.x * 40., vUv.y * 9.); float w = sin(q.x * 3.14) * (mod(floor(q.y), 2.) * 2. - 1.), g = abs(fract(q.y) - .5) * 2.; a *= (.55 + .5 * smoothstep(-.6, .7, w)) * (1. - .5 * smoothstep(.7, 1., g)); n = normalize(n + vec3(0., (fract(q.y) - .5) * .9, 0.)); spec = .12;
    } else {               // lantern jellyfish
      float bell = step(-.05, vO.y), face = max(dot(n, v), 0.), rib = .5 + .5 * cos(vUv.x * 100.5); glow = vC * mix(.55 * smoothstep(-2.6, 0., vO.y) , .55 + 1.7 * face * face + .28 * rib, bell); a = vC * .1; thin = 1.; spec = .6; }
    #endif
    a = max(mix(vec3(dot(a, vec3(.3, .5, .2))), a, k > .5 && k < 1.5 ? 1. : 1.38), 0.);
    float dl = dot(n, uSun), c = caustics(vP, .8), d = down(vP), sun = max(dl, 0.) * (1. - thin * .4) + thin * (.2 + .5 * max(-dl, 0.)); vec3 h = normalize(v + uSun), lit; float clear = 1.;
    #ifndef TRAIL
      if (uBaked > .5) { ao = min(vOpen.x * 1.25, 1.) * bumps(n, n0, vec3(0., .5, .87)); sun = vOpen.y * bumps(n, n0, uSun) * 1.15 + thin * .12 * vOpen.x; lit = vGlow / (1. + .5 * max(vGlow.r, vGlow.g)) * GAIN * uMk.z * bumps(n, n0, vec3(0., .5, .87)); clear = clamp(dot(vGlow, vec3(.9)), 0., 1.); }
      else
    #endif
    lit = lamps(vP, n, thin);
    vec3 col = a * (mix(vec3(.06, .10, .12), vec3(.20, .36, .42), n.y * .5 + .5) * ao + vec3(1., .94, .78) * sun * (.40 + c * 1.7)) * d * 1.2 + a * lit;
    col += (surround(reflect(-v, n)) * (.05 + .75 * pow(1. - max(dot(n, v), 0.), 4.)) + vec3(1., .92, .8) * pow(max(dot(n, h), 0.), gloss) * (.3 + c) * d + lampShine(vP, reflect(-v, n), gloss) * clear) * spec * mix(.35, 1., min(ao, 1.)) + glow; col *= 1. + vHot * .5;
    gl_FragColor = vec4(inWater(col, vP), 1.);
  }`;

// ---------- simple shapes ----------
class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  // spin a [radius, height] outline around the y axis
  lathe(line, seg) {
    const base = this.p.length / 3, H = line[line.length - 1][1];
    line.forEach(([r, y], k) => { const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let j = 0; j <= seg; j++) { const t = (j / seg) * Math.PI * 2; this.p.push(Math.cos(t) * r, y, Math.sin(t) * r); this.n.push((Math.cos(t) * dy) / l, -dx / l, (Math.sin(t) * dy) / l); this.uv.push(1 - j / seg, y / H); } });
    for (let k = 0; k < line.length - 1; k++) for (let j = 0; j < seg; j++) { const q = base + k * (seg + 1) + j; this.i.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); }
    return this;
  }
  // a grid from a function: f(u, v) returns a point
  sheet(nu, nv, f) { const b = this.p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, e = 0.002, p = f(u, v), a = f(u + e, Math.max(v, 0.01)), o = f(u, Math.max(v, 0.01)), d = f(u, v + e), x = a.map((q, k) => q - o[k]), y = d.map((q, k) => q - p[k]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push(...n.map((q) => q / l)); this.uv.push(u, v); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = b + j * (nu + 1) + i; this.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); } return this; }
  tube(pts, rad, sides = 7) { const s = new Shape(), b = this.p.length / 3; s.tube(pts.map((p, i) => [V(...p), Array.isArray(rad) ? rad[i] : rad, 0]), sides, true); for (const v of s.p) this.p.push(v); for (const v of s.n) this.n.push(v); for (let i = 0; i < s.p.length / 3; i++) this.uv.push(0, 0); for (const i of s.i) this.i.push(i + b); return this; }
  done() { const g = new T.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), k)); A("position", this.p, 3); A("normal", this.n, 3); A("uv", this.uv, 2); g.setIndex(this.i); return g; }
}
const RIBS = 11, arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
// a scallop: hinge at the bottom, ribs fanning up, bulging toward the front
const scallop = (nu, nv) => new Kit().sheet(nu, nv, (u, v) => { const a = (u - 0.5) * 2.5, w = Math.cos((u - 0.5) * 2 * Math.PI * RIBS), r = v * (1 + 0.035 * w * v) * (1 - 0.12 * Math.abs(u - 0.5) * 2); return [Math.sin(a) * r * 0.86, Math.cos(a) * r, 0.42 * Math.sin(Math.min(1, v) * 2.5) * (1 - Math.pow(Math.abs(u - 0.5) * 2, 3)) + 0.024 * w * v]; }).done();
const star = () => new Kit().sheet(60, 8, (u, v) => { const t = u * 6.2832, q = Math.pow(0.5 + 0.5 * Math.cos(t * 5), 1.6), r = v * (0.30 + 0.70 * q); return [Math.sin(t) * r, Math.cos(t) * r, 0.22 * (1 - v * v) * (0.55 + 0.45 * q) + 0.02]; }).done();
const conch = () => new Kit().sheet(84, 10, (u, v) => { const t = u * 6.2832 * 5.2, g = Math.pow(Math.max(0, 1 - u), 1.25), R = 0.34 * g + 0.01, y = 1.15 * Math.pow(u, 0.75), a = v * 6.2832, r = 0.27 * g + 0.012; return [Math.cos(t) * (R + Math.cos(a) * r) * 0.9, 0.2 + y + Math.sin(a) * r * 1.15, Math.sin(t) * (R + Math.cos(a) * r) * 0.9]; }).done();
const urchin = () => { const k = new Kit().lathe(arc(8, (t) => [Math.sin(t * Math.PI) * 0.34, 0.36 - Math.cos(t * Math.PI) * 0.30]), 14); for (let i = 0; i < 52; i++) { const y = 1 - (i / 52) * 1.5, r = Math.sqrt(1 - y * y), t = i * 2.4; k.tube([[Math.cos(t) * r * 0.3, 0.36 + y * 0.28, Math.sin(t) * r * 0.3], [Math.cos(t) * r * 0.62, 0.36 + y * 0.58, Math.sin(t) * r * 0.62]], [0.034, 0.006], 4); } return k.done(); };
const ball = (s) => new Kit().lathe(arc(Math.round(s * 0.7), (t) => [Math.sin(t * Math.PI), -Math.cos(t * Math.PI)]), s).done();
const jar = () => new Kit().lathe([[0, 0], [0.80, 0], [0.96, 0.05], [1, 0.12], [1, 0.60], [0.93, 0.70], [0.70, 0.79], [0.62, 0.83], [0.70, 0.85], [0.70, 0.88], [0.56, 0.885], [0.60, 0.99], [0.54, 1.02], [0, 1.02]], 20).done();
const basket = () => new Kit().lathe([[0, 0], [0.62, 0], [0.74, 0.15], [0.94, 0.62], [1, 0.8], [1.06, 0.84], [1.04, 0.92], [0.94, 0.9], [0.86, 0.72], [0, 0.66]], 28).done();
const jelly = () => { const k = new Kit().lathe([...arc(9, (t) => [Math.cos(t * 1.5) * 1.0 + 0.02, Math.sin(t * 1.5) * 0.86]).slice(0), [0, 0.88]], 26).lathe([[0.94, 0.03], [0.55, 0.22], [0, 0.26]], 20); for (let i = 0; i < 7; i++) { const t = i * 0.9, r = i ? 0.62 : 0.05; k.tube(arc(8, (s) => [Math.cos(t + s * 0.8) * r * (1 - s * 0.4), 0.05 - s * (1.5 + (i % 3) * 0.4), Math.sin(t + s * 0.8) * r * (1 - s * 0.4)]), arc(8, (s) => 0.075 * (1 - s * 0.85)), 5); } return k.done(); };

function picture(draw, w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new T.CanvasTexture(c), paint = () => { const g = c.getContext("2d"); g.clearRect(0, 0, w, h); g.save(); draw(g, w, h); g.restore(); t.needsUpdate = true; }; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {}); return t; }
const css = (c, k = 1) => `rgb(${c.map((v) => Math.round(Math.sqrt(Math.min(1, v * k)) * 255)).join(",")})`;
// a driftwood board with uneven edges
function board(g, w, h, fill, seed, rough = 0.8) { const r = rng(seed), m = Math.min(w, h) * 0.07, P = []; for (let i = 0; i <= 24; i++) P.push([m + ((w - 2 * m) * i) / 24, m + r() * m * rough]); for (let i = 1; i < 6; i++) P.push([w - m * (1 + (r() - 0.5) * rough), m + ((h - 2 * m) * i) / 6]); for (let i = 24; i >= 0; i--) P.push([m + ((w - 2 * m) * i) / 24, h - m - r() * m * rough]); for (let i = 5; i > 0; i--) P.push([m * (1 + (r() - 0.5) * rough), m + ((h - 2 * m) * i) / 6]); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = fill; g.fill(); g.clip(); g.strokeStyle = "#4a2c1a"; g.lineWidth = m * 1.1; g.stroke(); g.strokeStyle = "rgb(255 240 210 / .10)"; for (let i = 0; i < 26; i++) { const y = r() * h; g.lineWidth = 1 + r() * 4; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + (r() - 0.5) * 40, w * 0.6, y + (r() - 0.5) * 40, w, y + (r() - 0.5) * 20); g.stroke(); } }
const words = (g, str, x, y, size, max, fill = "#fff2d6") => { g.font = `800 ${size}px Archivo, sans-serif`; const k = Math.min(1, max / g.measureText(str).width); g.font = `800 ${size * k}px Archivo, sans-serif`; g.fillStyle = fill; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(str, x, y); };

export function buildMarket(light, reef) {
  const objs = [], r = rng(31), uPick = { value: new T.Vector3(0, -99, 0) }, uShow = { value: 0 }, m4 = new T.Matrix4(), rot = new T.Matrix4();
  // size, then turn around z, y and x, then move
  const pose = (x, y, z, [sx, sy, sz], [rx, ry, rz]) => m4.makeScale(sx, sy, sz).premultiply(rot.makeRotationZ(rz)).premultiply(rot.makeRotationY(ry)).premultiply(rot.makeRotationX(rx)).setPosition(x, y, z);
  const mat = (defines = {}, extra = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide, defines: { GAIN: "1.", ...defines }, uniforms: { ...shared, ...baked, uPick, uShow, ...extra } }), goods = mat();
  // item: [x, height above the sand, z, scale or [sx, sy, sz], [turn x, y, z], colour, kind, reacts to the cursor]
  const spread = (geo, material, list, more = {}) => {
    const n = list.length, seed = new Float32Array(n * 4), col = new Float32Array(n * 3), g = new T.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
    const mesh = new T.InstancedMesh(g, material, n); mesh.frustumCulled = false;
    list.forEach(([x, y, z, s, turn, c, kind, live = 1], i) => { mesh.setMatrixAt(i, pose(x, SAND + y, z, Array.isArray(s) ? s : [s, s, s], turn)); seed.set([kind, r(), r(), live], i * 4); col.set(c, i * 3); });
    g.setAttribute("aSeed", new T.InstancedBufferAttribute(seed, 4)); mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); Object.assign(mesh, more); mesh.userData.kind = list[0][6]; mesh.userData.sheet = geo.userData?.sheet; objs.push(mesh); return mesh;
  };
  const lot = { shell: [], awning: [], conch: [], pearl: [], jar: [], star: [], urchin: [], basket: [], lamp: [] }, one = [[0, -SAND, 0, 1, [0, 0, 0], [1, 1, 1], 3, 0]];
  const clam = (x, y, z, s, col, pearl, big = 0.24) => { lot.shell.push([x, y + 0.10 * s, z - 0.12 * s, [s, s, s], [-0.42, 0, 0], col, 0], [x, y + 0.13 * s, z - 0.10 * s, [s, s, -s], [1.32, 0, 0], col, 0]); if (pearl) lot.pearl.push([x, y + (0.20 + big) * s, z + 0.40 * s, big * s, [0, 0, 0], pearl, 1]); };
  const WARES = [[0.98, 0.42, 0.24], [0.98, 0.70, 0.26], [0.94, 0.40, 0.56], [0.40, 0.74, 0.70], [0.60, 0.42, 0.84], [0.96, 0.84, 0.66], [0.30, 0.56, 0.88]], hue = (t) => { const k = t * (WARES.length - 1.001), i = k | 0, order = [2, 0, 1, 5, 3, 6, 4], a = WARES[order[i]], b = WARES[order[i + 1]]; return a.map((v, j) => lerp(v, b[j], k - i)); }, any = () => WARES[(r() * WARES.length) | 0];

  // ---------- the rock: shelves worn into the reef, open at the front ----------
  const wall = new Shape(), LINE = [[-0.6, -0.5], [0.5, -0.35], [1.5, -0.25], [1.86, -0.12], [2.0, 0.08], [2.0, 0.9], [2.02, 1.7], [2.9, 1.95], [3.5, 1.6], [3.66, 0.5], [3.78, -0.05], [3.98, -0.06], [4.1, 0.12], [4.1, 0.9], [4.12, 1.7], [5.0, 1.95], [5.55, 1.6], [5.70, 0.5], [5.80, 0.0], [5.96, 0.0], [6.05, 0.18], [6.05, 0.9], [6.07, 1.7], [6.8, 1.95], [7.3, 1.6], [7.42, 0.6], [7.65, 0.2], [8.0, 0.35], [8.35, 1.2], [8.3, 2.4], [7.6, 3.6], [5.0, 4.4], [-0.6, 5.0]];
  const nv = (LINE.length - 1) * 3, nu = 76, noise = (x, y, s, f) => vnoise(x * f + 300, y * f + 300, 4096, 4096, s) - 0.5;
  STALLS.forEach((s, k) => {
    const cx = -k * GAP, base = wall.p.length / 3;
    for (let j = 0; j <= nv; j++) { const q = (j / nv) * (LINE.length - 1), a = Math.min(q | 0, LINE.length - 2), t = q - a, hy = lerp(LINE[a][0], LINE[a + 1][0], t), dz = lerp(LINE[a][1], LINE[a + 1][1], t), shelf = LEDGE.some((y) => Math.abs(hy - y) < 0.03) && dz > 0.05 ? 0.12 : 1;
      for (let i = 0; i <= nu; i++) { const u = i / nu, e = Math.abs(u - 0.5) * 2, end = smooth(0.90, 1, e), x = cx + (u - 0.5) * WIDE * (1 + 0.05 * Math.sin(hy * 1.7 + k)), n1 = noise(x, hy + dz * 0.7, 3, 0.55) * 0.75 + noise(x, hy * 1.3 + dz, 8, 1.7) * 0.34 + noise(x, hy * 1.2 - dz, 12, 4.5) * 0.10, y = hy + n1 * 0.5 * shelf - end * Math.max(0, hy - 3.6) * 0.45, d = dz + n1 * 0.9 * shelf + end * (2.3 - Math.min(dz, 2.3)) + Math.pow(e, 5) * 0.5;
        wall.p.push(x, SAND + y, FRONT - d); wall.a.push(lerp(1, 0.10, smooth(0.35, 1.9, dz) * (hy < 7.5 ? 1 : 0))); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = base + j * (nu + 1) + i; wall.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
  });
  const fixed = (kind, sway = 0, extra) => reef.material(kind, sway, extra, { FIXED: 1, GAIN: "1." });
  { const m = new T.InstancedMesh(wall.geometry(true), fixed(8), 1); m.setMatrixAt(0, pose(0, 0, 0, [1, 1, 1], [0, 0, 0])); m.instanceColor = new T.InstancedBufferAttribute(new Float32Array([0.8, 0.5, 0.4]), 3); m.frustumCulled = false; objs.push(m); }

  // ---------- living coral on, between and around the stalls ----------
  const bed = {}, grow = (kind, x, y, z, s, c, lean = 0) => { (bed[kind] ||= []).push([x, y, z, s, c, lean]); }, { warm, cool, moss } = PALETTE, pick = (o) => o[(r() * o.length) | 0];
  for (let k = 0; k <= STALLS.length; k++) {
    const x0 = -k * GAP + GAP / 2, cx = -k * GAP;      // the gap before this stall
    grow("sponge", x0 + 0.3, 0, FRONT - 0.7, 3.6 + r(), pick([cool[2], cool[0], warm[2]])); grow("sponge", x0 - 0.9, 0, FRONT - 2.2, 4.8, pick([warm[3], cool[2]])); grow("brain", x0 - 0.3, 0, FRONT + 0.7, 1.0 + r() * 0.3, pick(moss)); grow("staghorn", x0 + 1.0, 0.1, FRONT + 0.4, 1.5, pick(warm)); grow("fan", x0 - 1.2, 0.2, FRONT - 0.3, 2.2, pick([cool[0], warm[2], cool[2]])); grow("grass", x0 + 1.2, 0, FRONT + 1.2, 1.4, moss[0]); grow("grass", x0 - 1.1, 0, FRONT + 1.4, 1.2, cool[2]);
    if (k === STALLS.length) break;
    grow("rock", cx + PERCH[k], -0.25, -1.4, 1.35, moss[2]); grow("brain", cx + PERCH[k] - 1.5, 0, -1.2, 0.6, warm[k % 4]); grow("soft", cx + PERCH[k] + 1.5, 0, -1.3, 0.9, cool[k % 4]);
    for (let i = 0; i < 9; i++) { const u = (i + 0.2 + r() * 0.6) / 9, x = cx + (u - 0.5) * (WIDE - 2.4), z = FRONT - 1.3 - r() * 1.3; grow(["staghorn", "fan", "sponge", "table", "antler", "soft", "brain"][(i * 3 + k) % 7], x, 7.95, z, 1.2 + r() * 0.8, pick(i % 2 ? warm : [...cool, moss[1]])); }
    for (let i = 0; i < 5; i++) { const x = cx + (r() - 0.5) * WIDE; grow(["brain", "grass", "antler", "soft", "brain"][i], x, 0, FRONT + 0.5 + r() * 0.35, 0.5 + r() * 0.45, pick([...moss, ...warm])); }
    for (let i = 0; i < 4; i++) grow(["grass", "antler", "soft", "brain"][i], cx + (r() - 0.5) * GAP, 0, 3.6 + r() * 2.2, 0.5 + r() * 0.4, pick([...moss, ...warm, ...cool]));
  }
  for (const kind in bed) { const [geo, id, sway, extra] = reef.flora[kind], list = bed[kind], mesh = new T.InstancedMesh(geo, fixed(id, sway, extra), list.length), col = new Float32Array(list.length * 3); mesh.frustumCulled = false; list.forEach(([x, y, z, s, c], i) => { mesh.setMatrixAt(i, pose(x, SAND + y - 0.05, z, [s, s * (0.9 + r() * 0.25), s], [0, kind === "fan" ? (r() - 0.5) * 0.9 : r() * 6.28, 0])); col.set(c, i * 3); }); mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); objs.push(mesh); }

  // ---------- what each stall sells ----------
  const plates = [], plate = (geo, tex) => { const m = spread(geo, mat({ ART: 1 }, { uArt: { value: tex } }), one); plates.push(m); return m; };
  const FILL = {
    mixed(cx) { LEDGE.forEach((y, l) => { for (let x = cx - 6.0; x < cx + 6.2;) { const what = ["shell", "basket", "conch", "jar", "clam", "star", "urchin"][(r() * 7) | 0], c = any(), z = FRONT - 0.55; if (what === "shell") { for (let i = 0; i < 3; i++) lot.shell.push([x + i * 0.62, y + 0.05, z - 0.1 - i * 0.16, 1.0 + r() * 0.15, [-0.28, 0.2 - r() * 0.4, 0.12 - r() * 0.24], c, 0]); x += 2.5; } else if (what === "basket") { lot.basket.push([x + 0.3, y + 0.03, z - 0.2, [0.78, 0.85, 0.72], [0, r() * 6, 0], [0.86, 0.60, 0.28], 4]); const m = r() < 0.5 ? 1 : 0; for (let i = 0; i < 22; i++) { const t = i * 2.4, q = Math.sqrt(i / 22) * 0.56; lot.pearl.push([x + 0.3 + Math.cos(t) * q, y + 0.68 + (0.56 - q) * 0.5, z - 0.2 + Math.sin(t) * q * 0.9, 0.15, [0, 0, 0], m ? [0.92, 0.88, 0.84] : [0.45, 0.72, 0.22], 1]); } x += 2.0; } else if (what === "conch") { for (let i = 0; i < 2; i++) lot.conch.push([x + i * 0.95, y - 0.05, z - 0.1, 0.92, [0, r() * 6, 0.15 - r() * 0.3], c, 0]); x += 2.1; } else if (what === "jar") { for (let i = 0; i < 2; i++) lot.jar.push([x + i * 0.95 - 0.1, y + 0.03, z - 0.05 - r() * 0.2, [0.40, 1.15 + r() * 0.2, 0.40], [0, r() * 6, 0], c, 2]); x += 2.0; } else if (what === "clam") { clam(x + 0.4, y, z - 0.2, 0.95, c, [0.95, 0.90, 0.86]); x += 2.1; } else if (what === "star") { lot.star.push([x + 0.3, y + 0.72, z - 0.35, 0.74, [-0.3, 0, r()], c, 3]); x += 1.75; } else { lot.urchin.push([x + 0.3, y, z - 0.2, 1.1, [0, r() * 6, 0], c.map((v) => v * 0.7), 3]); x += 1.6; } } }); },
    // rows of matching pearls, and one that is off
    pearls(cx) { LEDGE.forEach((y, l) => { for (let i = 0; i < 8; i++) { const odd = l === 1 && i === 5; clam(cx - 5.6 + i * 1.6, y, FRONT - 0.6 + (odd ? 0.45 : 0), odd ? 1.02 : 0.92, odd ? [0.98, 0.70, 0.20] : [0.66, 0.84, 0.84], odd ? [0.05, 0.05, 0.08] : [0.96, 0.92, 0.88], odd ? 0.30 : 0.25); } }); },
    // one kind per shelf, every colour in order
    sorted(cx) { for (let i = 0; i < 13; i++) { const x = cx - 6.0 + i * 1.0, c = hue(i / 12), z = FRONT - 0.55; lot.star.push([x, LEDGE[0] + 0.52, z - 0.2, 0.54, [-0.25, 0, 0.1], c, 3]); lot.shell.push([x, LEDGE[1] + 0.05, z, 1.08, [-0.25, 0, 0], c, 0], [x + 0.1, LEDGE[1] + 0.05, z - 0.5, 1.08, [-0.25, 0, 0], c, 0]); lot.conch.push([x, LEDGE[2] - 0.05, z, 0.82, [0, i, 0], c, 0]); } },
    // a big map of the coast, with a light on every place worth watching
    map(cx) {
      const mw = 9.6, mh = 3.9, P = (u, v) => [cx + 0.6 + (u - 0.5) * mw, 1.25 + v * mh, FRONT + 1.0 - v * 0.95 + 0.10 * Math.sin(u * 3.14)], roads = rng(4);
      plate(new Kit().sheet(24, 10, (u, v) => { const q = P(u, v); q[1] += SAND; return q; }).done(), picture((g, w, h) => { board(g, w, h, "#e8d2a4", 6, 0.3); g.fillStyle = "#2f8f9b"; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.42); g.bezierCurveTo(w * 0.12, h * 0.5, w * 0.16, h * 0.72, w * 0.28, h * 0.76); g.bezierCurveTo(w * 0.4, h * 0.8, w * 0.42, h * 0.92, w * 0.55, h); g.fill(); g.strokeStyle = "#fff6e0"; g.lineWidth = 10; g.stroke(); g.lineCap = "round"; g.save(); g.translate(w * 0.62, h * 0.4); g.rotate(-0.16); for (let i = -7; i < 8; i++) for (let k = -5; k < 6; k++) { const x = i * 78 + (roads() - 0.5) * 10, y = k * 62; if (x < -330 + k * 46 || roads() < 0.12) continue; g.fillStyle = ["#d9b983", "#cfa871", "#e0c795", "#9fb878"][(roads() * 4) | 0]; g.beginPath(); g.roundRect(x, y, 64, 48, 9); g.fill(); } g.strokeStyle = "#c2542c"; g.lineWidth = 13; g.beginPath(); g.moveTo(-420, -90); g.bezierCurveTo(-120, -150, 60, 60, 620, -10); g.moveTo(120, -300); g.bezierCurveTo(150, -60, 40, 80, 130, 360); g.stroke(); g.restore(); }, 1024, 416));
      [[0.36, 0.72], [0.47, 0.50], [0.60, 0.80], [0.66, 0.34], [0.78, 0.60], [0.88, 0.82], [0.90, 0.26], [0.55, 0.62]].forEach(([u, v], i) => { const [x, y, z] = P(u, v); lot.lamp.push([x, y + 0.42, z + 0.3, i === 4 ? 0.30 : 0.17, [0, 0, 0], i === 4 ? [2.6, 0.30, 0.16] : [2.3, 1.05, 0.25], 5]); });
      for (let i = 0; i < 9; i++) { const x = cx - 5.8 + i * 1.45; lot.conch.push([x, LEDGE[2] - 0.05, FRONT - 0.6, 0.86, [0, i * 2, 0], any(), 0]); } for (const x of [cx - 6.0, cx - 5.0, cx + 6.3]) for (const y of [LEDGE[0], LEDGE[1]]) lot.urchin.push([x, y, FRONT - 0.6, 1.05, [0, r() * 6, 0], [0.45, 0.20, 0.60], 3]);
    },
    // two stone pages side by side, with the same number of pearls under each
    brief(cx) {
      [0, 1].forEach((page) => { const X = cx - 1.35 + page * 3.6; plate(new Kit().sheet(10, 10, (u, v) => [X + (u - 0.5) * 3.2, SAND + 1.7 + v * 4.15, FRONT + 0.62 - v * 0.5 + 0.06 * Math.sin(u * 3.14)]).done(), picture((g, w, h) => {
        board(g, w, h, "#f2e4c4", 11 + page, 0.25); g.fillStyle = "#a82a3c"; g.beginPath(); g.roundRect(w * 0.1, h * 0.09, w * 0.62, h * 0.06, 14); g.fill(); g.fillStyle = "#3a2a22";
        if (page) { g.lineWidth = 14; g.strokeStyle = "#1a7a86"; g.lineJoin = "round"; g.beginPath(); [0.42, 0.36, 0.38, 0.29, 0.31, 0.22].forEach((y, i) => (i ? g.lineTo(w * (0.12 + i * 0.15), h * y) : g.moveTo(w * 0.12, h * y))); g.stroke(); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#cdb68c" : "#b99f72"; g.fillRect(w * 0.1, h * (0.50 + i * 0.065), w * 0.8, h * 0.035); } }
        else { [0.5, 0.72, 0.6, 0.95, 0.82].forEach((v, i) => { g.fillStyle = i === 3 ? "#e0592f" : "#1a7a86"; g.fillRect(w * (0.12 + i * 0.16), h * (0.50 - v * 0.27), w * 0.11, h * v * 0.27); }); for (let i = 0; i < 4; i++) { g.fillStyle = "#c4ab7d"; g.fillRect(w * 0.1, h * (0.57 + i * 0.06), w * (0.8 - (i % 3) * 0.12), h * 0.028); } }
        g.strokeStyle = "#2f7a3a"; g.lineWidth = 20; g.lineCap = "round"; g.beginPath(); g.moveTo(w * 0.70, h * 0.89); g.lineTo(w * 0.77, h * 0.93); g.lineTo(w * 0.89, h * 0.85); g.stroke(); g.fillStyle = "#3a2a22"; g.fillRect(w * 0.1, h * 0.875, w * 0.42, h * 0.03);
      }, 512, 664)); for (let i = 0; i < 6; i++) lot.pearl.push([X - 1.25 + i * 0.5, 1.98, FRONT + 0.92, 0.19, [0, 0, 0], [0.96, 0.90, 0.86], 1]); });
      for (let i = 0; i < 9; i++) lot.shell.push([cx - 5.8 + i * 1.45, LEDGE[2] + 0.05, FRONT - 0.6, 1.12, [-0.25, 0, 0], i % 2 ? [0.96, 0.60, 0.62] : [0.98, 0.84, 0.66], 0]); for (const x of [cx - 5.9, cx - 4.4, cx + 4.9, cx + 6.2]) { lot.jar.push([x, LEDGE[0] + 0.03, FRONT - 0.6, [0.46, 1.3, 0.46], [0, 0, 0], [0.98, 0.42, 0.40], 2]); clam(x, LEDGE[1], FRONT - 0.7, 0.9, [0.96, 0.66, 0.62], [0.95, 0.9, 0.86]); }
    },
    // one glowing jar per tool: 7 Microsoft, 3 AI, 4 independent
    tools(cx) {
      [[2, 7, [0.10, 0.75, 0.95], "Microsoft"], [1, 3, [0.66, 0.34, 1.0], "AI"], [0, 4, [1.0, 0.62, 0.12], "Independent"]].forEach(([l, n, c, name]) => { const y = LEDGE[l], step = n > 5 ? 1.62 : 2.1; for (let i = 0; i < n; i++) lot.jar.push([cx + 0.6 + (i - (n - 1) / 2) * step, y + 0.03, FRONT - 0.55, [0.56, 1.34 - (i % 2) * 0.16, 0.56], [0, i, 0], c, 2]);
        const w = name.length > 3 ? 2.7 : 1.3; plate(new Kit().sheet(4, 2, (u, v) => [cx + 0.6 + (u - 0.5) * w, SAND + y - 0.50 + v * 0.54, FRONT + 0.36]).done(), picture((g, cw, ch) => { board(g, cw, ch, "#5a3520", 3 + l); words(g, name, cw / 2, ch * 0.54, ch * 0.58, cw * 0.84); }, name.length > 3 ? 512 : 256, 104)); });
      for (const [l, xs] of [[1, [-5.4, -3.6, 4.6, 6.2]], [0, [-5.6, 6.0]]]) for (const x of xs) lot.star.push([cx + x, LEDGE[l] + 0.66, FRONT - 0.8, 0.68, [-0.3, 0, r()], pick([[0.95, 0.45, 0.2], [0.94, 0.7, 0.3]]), 3]);
    },
  };
  const ropes = new Kit();
  STALLS.forEach((s, k) => {
    const cx = -k * GAP; FILL[s.fill](cx);
    for (let i = 0; i < 6; i++) lot.awning.push([cx + (i - 2.5) * 2.35, 8.12 + (i % 2) * 0.10, FRONT - 0.35, [1.62, 2.55, 1.5], [1.86, 0, (i - 2.5) * -0.03], s.awning[i % 2], 0, 0]);   // big shells for an awning
    const w = k ? 5.0 : 7.6, h = 1.55, sx = cx + (k ? 1.4 : 0.8), sy = 9.35, face = (u, v, d) => [sx + (u - 0.5) * w, SAND + sy + (v - 0.5) * h, FRONT + 0.75 - d + 0.12 * Math.sin(u * 3.14)], art = picture((g, cw, ch) => { board(g, cw, ch, "#4a2a18", 20 + k); g.strokeStyle = css(s.awning[0]); g.lineWidth = 12; g.beginPath(); g.roundRect(34, 34, cw - 68, ch - 68, 40); g.stroke(); words(g, s.sign, cw / 2, ch * 0.54, ch * 0.56, cw * 0.80); }, k ? 896 : 1360, 278);
    plate(new Kit().sheet(12, 2, (u, v) => face(u, v, 0)).done(), art); plate(new Kit().sheet(12, 2, (u, v) => face(u, v, 0.09)).done(), art); for (const e of [-1, 1]) ropes.tube([[sx + e * w * 0.36, 7.8, FRONT - 0.3], [sx + e * w * 0.37, 8.7, FRONT + 0.35], [sx + e * w * 0.38, 10.0, FRONT + 0.52]].map((p) => [p[0], p[1] + SAND, p[2]]), [0.16, 0.12, 0.07], 8);
  });
  // lantern jellyfish on a strand of kelp along the street
  const n = STALLS.length * 2 + 1, lx = (i) => GAP * 0.75 - i * LAMP.every; for (let i = 0; i < n; i++) { lot.lamp.push([lx(i), LAMP.y - SAND, LAMP.z, 0.52, [0, i, 0], [2.4, 1.05, 0.28], 5, 0]); ropes.tube([[lx(i), LAMP.y + 0.42, LAMP.z], [lx(i), LAMP.y + 0.75, LAMP.z]], 0.02, 4); if (i < n - 1) ropes.tube(arc(10, (t) => [lerp(lx(i), lx(i + 1), t), LAMP.y + 0.75 - Math.sin(t * 3.1416) * 0.55, LAMP.z]), 0.035, 5); }
  spread(ropes.done(), goods, [[0, -SAND, 0, 1, [0, 0, 0], [0.34, 0.30, 0.10], 3, 0]]);
  const GEO = { shell: scallop(44, 6), awning: scallop(88, 14), conch: conch(), pearl: ball(14), jar: jar(), star: star(), urchin: urchin(), basket: basket(), lamp: jelly() };
  for (const k in lot) if (lot[k].length) spread(GEO[k], goods, lot[k]);

  // the drifting lights that lead here from open water
  const street = [...objs]; street.forEach((o) => { o.visible = false; });
  const trail = spread(GEO.lamp, mat({ TRAIL: 1 }), Array.from({ length: 15 }, (_, i) => [i * 3.07, -SAND - 7.6 + (r() - 0.5) * 2.6, -2.6 - r() * 6.5, 0.20 + r() * 0.24, [0, r() * 6, 0], i % 3 ? [2.4, 1.10, 0.32] : [0.35, 1.7, 1.6], 5, 0]), { visible: false });
  // where each shape's points start in the baked light
  let points = 0; for (const o of street) { if (o.userData.kind === 5) continue; const n = o.geometry.attributes.position.count, at = new Float32Array(o.count); for (let i = 0; i < o.count; i++, points += n) at[i] = points; const g = new T.BufferGeometry(); for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]); g.setIndex(o.geometry.index); g.setAttribute("aBase", new T.InstancedBufferAttribute(at, 1)); o.geometry = g; }
  if (points !== BAKED.points) console.warn(`The market changed (${points} points), so its Blender light is skipped. Run blender/bake.py again and update BAKED in kit.js.`);
  else Promise.all(["market", "floor"].map((n) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = new URL(`./bake/${n}.webp`, import.meta.url); }))).then(([a, b]) => {
    const tex = (im, f) => { const t = new T.CanvasTexture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = f; return t; };
    baked.uLit.value = tex(a, T.NearestFilter); baked.uFloor.value = tex(b, T.LinearFilter); baked.uBaked.value = 1;
  }, () => {});
  return { objs, lit: street.filter((o) => o.userData.kind !== 5), lamps: lot.lamp, uPick, shelf: FRONT, show(on, lights) { street.forEach((o) => { o.visible = on; }); uShow.value = lights; trail.visible = lights > 0.01; } };
}
