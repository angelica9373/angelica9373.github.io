// ============================================================
// The grocery store: five aisles, a rolling cart full of ice and
// the seafood counter at the end. All products are made up.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, rng, lerp, clamp } from "./kit.js";
import { Shape, V, grass } from "./reef.js";

export const AISLE = 18;            // distance between two aisles
export const COUNTER_X = -92;       // where the seafood counter stands
const SHELF_Z = -3.4;

const VERT = /* glsl */`
  #ifdef USE_INSTANCING
    attribute vec3 aSeed;
    uniform vec3 uPick;
  #endif
  attribute vec3 aCol; uniform float uFlip, uT; varying vec3 vP, vN, vC, vS, vO; varying vec2 vUv; varying float vHot;
  void main() {
    vUv = uv; vC = aCol; vS = vec3(0.); vO = position; vHot = 0.; mat4 m = modelMatrix;
    #ifdef USE_INSTANCING
      m = m * instanceMatrix; vC = instanceColor; vS = aSeed;
    #endif
    vec4 p = m * vec4(position, 1.); vN = normalize(mat3(m) * normal);
    #if defined(USE_INSTANCING) && KIND == 1
      vec3 root = m[3].xyz; vec2 k = root.xy + vec2(0., .4) - uPick.xy; vHot = exp(-dot(k, k) * .55) * uPick.z;   // goods lean out toward the cursor
      p.z += vHot * .75; p.y += vHot * .14 * abs(sin(uT * 5. + aSeed.x * 9.)); 
    #endif
    vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, p.y * uFlip, p.zw);
  }`;
const FRAG = /* glsl */`
  precision highp float; ${WATER}
  varying vec3 vP, vN, vC, vS, vO; varying vec2 vUv; varying float vHot;
  #if KIND == 2
    uniform sampler2D uMirror; uniform vec2 uRes; uniform vec3 uCart;
  #endif
  #if KIND == 4
    uniform sampler2D uSign;
  #endif
  vec3 lit(vec3 alb, vec3 n, float gloss, float shine, float ao) {
    vec3 v = normalize(cameraPosition - vP), l = normalize(vec3(-.25, .8, .62)), h = normalize(v + l);
    vec3 c = alb * (mix(vec3(.13, .10, .08), vec3(.36, .34, .31), n.y * .5 + .5) + vec3(.80, .70, .54) * max(dot(n, l), 0.)) * ao;
    float fr = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
    return c + (storeColor(reflect(-v, n)) * fr * .8 + vec3(1., .95, .85) * pow(max(dot(n, h), 0.), gloss) * .5) * shine * ao;
  }
  vec3 hue(vec3 c, float a) { const vec3 k = vec3(.577); float s = sin(a), q = cos(a); return clamp(c * q + cross(k, c) * s + k * dot(k, c) * (1. - q), 0., 1.); }
  void main() {
    vec3 n = normalize(vN); if (gl_FrontFacing == (uFlip < 0.)) n = -n; vec3 c;
    #if KIND == 0          // painted wood and metal
      float metal = step(1.5, vC.r); vec3 a = metal > .5 ? vC - 2. : vC;
      c = lit(a, n, metal > .5 ? 120. : 30., metal > .5 ? 1.4 : .25, 1.);
      if (metal > .5) c += a * storeColor(reflect(normalize(vP - cameraPosition), n)) * .8;
    #elif KIND == 1        // packaged goods: a label pattern per product
      vec2 u = vUv; vec3 a = vC, b = hue(vC, 1.9 + vS.y * 2.6), w = vec3(.95, .92, .85); float s = vS.x, k = vS.z;
      if (k < .5) {        // boxes
        float side = step(abs(n.z), .5); vec2 q = u - vec2(.5, mix(.42, .60, s));
        a = mix(a, a * .62, smoothstep(.0, 1., 1. - u.y)); float disc = smoothstep(.30, .285, length(q * vec2(1., 1.45))); a = mix(a, mix(b, w, step(.5, vS.y)), disc);
        a = mix(a, vC * .5, smoothstep(.17, .155, length((q + vec2(.0, .02)) * vec2(1., 1.5))) * disc); a = mix(a, w, step(.80, u.y) * step(u.y, .90) * step(.14, u.x) * step(u.x, .86) * step(.12, fract(u.x * 7. + s)));
        a = mix(a, b, step(u.y, .13)); if (side > .5) a = vC * .55;
      } else if (k < 1.5) { // cans and jars
        float band = step(.13, u.y) * step(u.y, .87); a = mix(vec3(.62, .63, .62), mix(vC, w, step(.62, u.y) * step(.4, s)), band);
        a = mix(a, b, band * smoothstep(.13, .115, length((vec2(fract(u.x * 2. + .5), u.y) - vec2(.5, .42)) * vec2(1.1, .8)))); a = mix(a, vC * .45, band * step(.68, u.y) * step(u.y, .76) * step(.2, fract(u.x * 14.)));
      } else if (k < 2.5) { // bottles
        float lab = step(.20, u.y) * step(u.y, .50); a = mix(vC * .75, w, lab); a = mix(a, b, lab * step(.27, u.y) * step(u.y, .37)); a = mix(a, b * .8, step(.93, u.y));
      } else {              // fruit
        vec4 t = texture2D(uNoise, vO.xy * 1.3 + vS.xy); a *= mix(.72, 1.2, t.r); a = mix(a, a * vec3(1.15, .8, .4), smoothstep(.55, .7, t.g) * .5); n = normalize(n + (t.a - .5) * .12); }
      float ao = mix(.30, 1., smoothstep(${(SHELF_Z - 1.5).toFixed(2)}, ${(SHELF_Z + 0.05).toFixed(2)}, vP.z));
      c = lit(a * a * 1.15, n, k > 2.5 ? 28. : 70., k > 1.5 && k < 2.5 ? 1.3 : .6, ao) * (1. + vHot * .45);
    #elif KIND == 2        // polished floor
      vec2 q = vP.xz / 2.4, g = abs(fract(q) - .5); float line = smoothstep(.488, .497, max(g.x, g.y)); vec2 id = floor(q); float r = texture2D(uNoise, id * .137).a;
      vec3 a = mix(vec3(.46, .40, .32), vec3(.58, .52, .43), r) * (.9 + .2 * texture2D(uNoise, vP.xz * .06).r); a = mix(a, a * .5, line);
      vec2 s = gl_FragCoord.xy / uRes, e = vec2(.004, .010) * (1. + texture2D(uNoise, vP.xz * .3).a); vec3 m = vec3(0.); for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.); m += texture2D(uMirror, s + o * e).rgb; } m /= 9.;
      vec3 v = normalize(cameraPosition - vP); float fr = .10 + .75 * pow(1. - max(v.y, 0.), 3.);
      vec2 z = (vP.xz - uCart.xz) / vec2(3.1, 1.5); float sh = mix(1., .42, exp(-dot(z, z) * 1.1)) * mix(.45, 1., smoothstep(${(SHELF_Z - 0.4).toFixed(2)}, ${(SHELF_Z + 1.4).toFixed(2)}, vP.z));
      c = a * a * 1.35 * sh * .85 + m * fr * (1. - line * .5);
    #elif KIND == 3        // ice
      vec3 v = normalize(cameraPosition - vP); vec4 t = texture2D(uNoise, vO.xy * 1.4 + vS.xy + vO.z); n = normalize(n + (t.rgb - .5) * .55); float fr = pow(1. - max(dot(n, v), 0.), 3.);
      c = mix(vec3(.16, .36, .46), vec3(.66, .80, .86), clamp(n.y * .5 + .42 + (t.g - .5) * .6, 0., 1.)) * .78; c += storeColor(reflect(-v, n)) * (.10 + fr * .6) + storeColor(refract(-v, n, .76)) * .12 + pow(max(dot(n, normalize(v + vec3(-.25, .8, .62))), 0.), 90.) * .9;
    #elif KIND == 4        // signs, lit from inside
      vec4 t = texture2D(uSign, vUv); c = t.rgb * t.rgb * .85;
    #elif KIND == 5        // ceiling and light strips
      float k = smoothstep(.62, .55, abs(mod(vP.z + 3.2, 6.4) - 3.2)) * step(.06, abs(fract(vP.x / 5.) - .5)); vec2 g = abs(fract(vP.xz / 3.2) - .5); c = vec3(.17, .16, .14) * (1. - .3 * smoothstep(.47, .49, max(g.x, g.y))) + vec3(2.6, 2.3, 1.8) * k;
    #elif KIND == 6        // glazed wall tiles
      vec2 q = vP.xy * vec2(1.25, 2.5); q.x += .5 * mod(floor(q.y), 2.); vec2 id = floor(q), g = abs(fract(q) - .5); float line = smoothstep(.465, .488, max(g.x + .008, g.y * .985)), r = texture2D(uNoise, id * .173 + .1).a, r2 = texture2D(uNoise, id * .211).r;
      vec3 a = mix(vC * .55, vC * 1.3, r); n = normalize(n + vec3((r - .5) * .16, (r2 - .5) * .16, 0.)); c = mix(lit(a, n, 60., 1.5, 1.), vec3(.55, .56, .52) * .4, line);
    #elif KIND == 7        // lemons, herbs
      vec3 a = vC; vec4 t = texture2D(uNoise, vO.xz * 2. + vO.y); a *= .75 + .5 * t.r; c = lit(a, normalize(n + (t.a - .5) * .15), 30., .4, 1.);
    #endif
    gl_FragColor = vec4(inWater(c, vP), 1.);
  }`;

// ---------- simple shapes with one colour per point ----------
class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  box(x0, y0, z0, x1, y1, z1, col) {
    for (const [a, b, s] of [[0, 1, 1], [0, 1, 0], [1, 2, 1], [1, 2, 0], [2, 0, 1], [2, 0, 0]]) {
      const w = 3 - a - b, lo = [x0, y0, z0], hi = [x1, y1, z1], base = this.p.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = [0, 0, 0], n = [0, 0, 0]; q[a] = u ? hi[a] : lo[a]; q[b] = v ? hi[b] : lo[b]; q[w] = s ? hi[w] : lo[w]; n[w] = s ? 1 : -1; this.p.push(...q); this.n.push(...n); this.uv.push(u, v); this.c.push(...col); }
      if (s) this.i.push(base, base + 1, base + 2, base, base + 2, base + 3); else this.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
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
  add(shape, col) { const b = this.p.length / 3; this.p.push(...shape.p); this.n.push(...shape.n); for (let i = 0; i < shape.p.length / 3; i++) { this.uv.push(0, 0); this.c.push(...col); } this.i.push(...shape.i.map((i) => i + b)); return this; }
  done() { const g = new T.BufferGeometry(), A = (n, a, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(a), k)); A("position", this.p, 3); A("normal", this.n, 3); A("uv", this.uv, 2); A("aCol", this.c, 3); g.setIndex(this.i); return g; }
}
const metal = (r, g, b) => [r + 2, g + 2, b + 2];

function sign(draw, w = 512, h = 256) { const c = document.createElement("canvas"); c.width = w; c.height = h; const t = new T.CanvasTexture(c), paint = () => { draw(c.getContext("2d"), w, h); t.needsUpdate = true; }; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {}); return t; }

export function buildStore(light) {
  const scene = new T.Scene(), r = rng(77), uPick = { value: new T.Vector3(0, -99, 0) }, uCart = { value: new T.Vector3() }, uMirror = { value: null }, uRes = { value: new T.Vector2(1, 1) };
  const mat = (KIND, extra = {}) => new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, defines: { KIND }, side: T.DoubleSide, uniforms: { ...shared, uPick, ...extra } });
  const put = (g, m, parent = scene) => { const o = new T.Mesh(g, m); o.frustumCulled = false; parent.add(o); return o; };
  const solid = mat(0), goods = mat(1);

  // floor, ceiling, far wall
  const x0 = -125, x1 = 40, floor = put(new Kit().box(x0, -0.1, -34, x1, 0, 24, [0, 0, 0]).done(), mat(2, { uMirror, uRes, uCart }));
  put(new Kit().box(x0, 11, -34, x1, 11.2, 24, [0, 0, 0]).done(), mat(5));
  put(new Kit().box(x0, 0, -34.2, x1, 11, -34, [0.62, 0.58, 0.5]).box(x0, 0, -34, x0 + 0.2, 11, 24, [0.62, 0.58, 0.5]).done(), solid);

  // ---------- goods ----------
  const lots = { box: [], can: [], jar: [], bottle: [], fruit: [] };
  const PAL = [
    [[0.98, 0.5, 0.05], [0.42, 0.72, 0.12], [0.86, 0.1, 0.1], [0.98, 0.82, 0.12], [0.62, 0.8, 0.2], [0.55, 0.12, 0.32]],
    [[0.82, 0.12, 0.1], [0.12, 0.42, 0.28], [0.95, 0.62, 0.1], [0.1, 0.32, 0.58], [0.9, 0.86, 0.72]],
    [[0.96, 0.72, 0.1], [0.12, 0.4, 0.72], [0.9, 0.24, 0.2], [0.3, 0.62, 0.34], [0.52, 0.26, 0.62], [0.95, 0.5, 0.14]],
    [[0.1, 0.5, 0.62], [0.72, 0.1, 0.18], [0.3, 0.6, 0.2], [0.95, 0.66, 0.16], [0.86, 0.36, 0.5]],
    [[0.62, 0.3, 0.12], [0.94, 0.74, 0.36], [0.2, 0.46, 0.5], [0.8, 0.2, 0.24], [0.94, 0.9, 0.8]],
  ];
  const place = (lot, x, y, z, sx, sy, sz, col, k, turn = 0) => lots[lot].push([x, y, z, sx, sy, sz, turn, col, k]);
  const frame = new Kit(), W = 15.2, wood = [0.42, 0.26, 0.13], steel = [0.72, 0.71, 0.67], LEVELS = [0.42, 1.78, 3.08, 4.38, 5.68];
  for (let a = -1; a < 5; a++) {
    const cx = -a * AISLE, L = cx - W / 2, R = cx + W / 2, zb = SHELF_Z - 1.7, kind = (a + 5) % 5, pal = PAL[kind];
    frame.box(L, 0, zb - 0.1, R, 7.1, zb, [0.44, 0.42, 0.38]); for (const x of [L, R]) frame.box(x - 0.09, 0, zb, x + 0.09, 7.1, SHELF_Z + 0.02, wood);
    frame.box(L, 6.86, zb, R, 7.1, SHELF_Z + 0.05, wood).box(L, 0, zb, R, 0.28, SHELF_Z - 0.04, [0.2, 0.19, 0.18]);
    if (kind === 0) { // produce: slanted bins of fruit
      [0.9, 2.3, 3.7].forEach((y, tier) => {
        const z = SHELF_Z - 0.1 - tier * 0.12; frame.box(L + 0.1, y - 0.5, zb, R - 0.1, y - 0.3, z + 0.1, wood).box(L + 0.1, y - 0.5, z + 0.05, R - 0.1, y + 0.02, z + 0.16, wood);
        const bins = 6, bw = (W - 0.4) / bins;
        for (let b = 0; b < bins; b++) { const col = pal[(b * 2 + tier * 3 + (b > 2 ? 1 : 0)) % 6], rad = [0.24, 0.2, 0.27][(b + tier) % 3], nx = Math.floor((bw - 0.15) / (rad * 1.92)); frame.box(L + 0.2 + b * bw - 0.04, y - 0.45, zb, L + 0.2 + b * bw + 0.04, y + 0.2, z, wood);
          for (let j = 0; j < 4; j++) for (let i = 0; i < nx - (j % 2 ? 1 : 0); i++) place("fruit", L + 0.3 + b * bw + rad + (i + (j % 2) * 0.5) * rad * 1.92, y - 0.12 + j * rad * 0.95 + r() * 0.03, z - rad - 0.02 - j * rad * 1.15, rad * (0.94 + r() * 0.1), rad * (0.9 + r() * 0.12), rad, col, 3, r() * 6); }
      });
      frame.box(L + 0.1, 5.2, zb, R - 0.1, 5.32, SHELF_Z - 0.2, wood); for (let i = 0; i < 20; i++) place("jar", L + 0.6 + i * 0.74, 5.32, SHELF_Z - 0.55, 0.24, 0.62, 0.24, pal[i % 6], 1);
      continue;
    }
    LEVELS.forEach((y, l) => {
      frame.box(L + 0.09, y - 0.09, zb, R - 0.09, y, SHELF_Z, steel).box(L + 0.09, y - 0.15, SHELF_Z, R - 0.09, y + 0.03, SHELF_Z + 0.035, [0.9, 0.88, 0.8]);
      let x = L + 0.24, run = 0, col, s, lot; const rows = light ? 1 : 2;
      while (true) {
        if (run-- <= 0) { run = 2 + ((r() * 4) | 0); col = pal[(r() * pal.length) | 0]; s = [r(), r()]; lot = kind === 1 ? "can" : kind === 2 ? "box" : kind === 3 ? "bottle" : r() < 0.55 ? "jar" : "box"; if (kind === 3 && r() < 0.25) lot = "can"; }
        const w = { can: 0.4, box: 0.6 + s[0] * 0.16, bottle: 0.36, jar: 0.46 }[lot], h = { can: 0.5, box: 0.86 + s[1] * 0.22, bottle: 1.1, jar: 0.6 + s[1] * 0.25 }[lot]; if (x + w > R - 0.2) break;
        for (let q = 0; q < rows; q++) for (let k = 0; k < (lot === "can" ? 2 : 1); k++) { if (q === 0 && r() < 0.025) continue; const rad = w / 2; place(lot, x + rad, y + k * h, SHELF_Z - 0.32 - q * 0.62, lot === "box" ? w * 0.94 : rad * 0.95, h, lot === "box" ? 0.3 : rad * 0.95, col, { box: 0, can: 1, jar: 1, bottle: 2 }[lot], (r() - 0.5) * 0.12); lots[lot][lots[lot].length - 1].push(s); }
        x += w + 0.015;
      }
    });
  }
  put(frame.done(), solid);
  const GEO = {
    box: new Kit().box(-0.5, 0, -0.5, 0.5, 1, 0.5, [1, 1, 1]).done(), can: new Kit().lathe([[0, 0], [1, 0], [1, 0.02], [0.96, 0.05], [0.96, 0.94], [1, 0.97], [1, 0.99], [0.9, 0.99], [0.88, 0.96], [0, 0.96], [0, 1]], 18, [1, 1, 1]).done(),
    jar: new Kit().lathe([[0, 0], [0.92, 0], [1, 0.05], [1, 0.72], [0.8, 0.82], [0.8, 0.84], [0.88, 0.85], [0.88, 0.98], [0, 1]], 18, [1, 1, 1]).done(), bottle: new Kit().lathe([[0, 0], [0.94, 0], [1, 0.04], [1, 0.56], [0.86, 0.68], [0.42, 0.8], [0.36, 0.9], [0.42, 0.91], [0.42, 0.99], [0, 1]], 16, [1, 1, 1]).done(),
    fruit: new Kit().lathe(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI; return [Math.sin(a), 1 - Math.cos(a) - 1]; }), 14, [1, 1, 1]).done(),
  };
  const m4 = new T.Matrix4(), rot = new T.Matrix4();
  const instances = (geo, material, list, parent = scene) => {
    const n = list.length, mesh = new T.InstancedMesh(geo, material, n), seed = new Float32Array(n * 3), col = new Float32Array(n * 3); mesh.frustumCulled = false;
    list.forEach(([x, y, z, sx, sy, sz, turn, c, k, s, tilt], i) => { rot.makeRotationY(turn); m4.makeScale(sx, sy, sz).premultiply(rot); if (tilt) { rot.makeRotationX(tilt); m4.premultiply(rot); } m4.setPosition(x, y, z); mesh.setMatrixAt(i, m4); s = s || [r(), r()]; seed.set([s[0], s[1], k], i * 3); col.set(c, i * 3); });
    geo.setAttribute("aSeed", new T.InstancedBufferAttribute(seed, 3)); mesh.instanceColor = new T.InstancedBufferAttribute(col, 3); parent.add(mesh); return mesh;
  };
  for (const k in lots) instances(GEO[k], goods, lots[k]);

  // ---------- hanging aisle signs ----------
  const COLORS = ["#2f7d3b", "#b3261e", "#c98a00", "#0b6e8c", "#7a4a1f"];
  for (let a = 0; a < 5; a++) {
    const cx = -a * AISLE + 1.7, tex = sign((g, w, h) => { g.fillStyle = COLORS[a]; g.fillRect(0, 0, w, h); g.fillStyle = "#fff8e6"; g.textBaseline = "middle"; g.textAlign = "center"; g.font = '700 64px Archivo, sans-serif'; g.fillText("Aisle", w * 0.36, h * 0.53); g.font = '800 170px Archivo, sans-serif'; g.fillText(String(a + 1), w * 0.72, h * 0.54); });
    put(new Kit().box(cx - 1.5, 7.55, SHELF_Z + 0.95, cx + 1.5, 9.05, SHELF_Z + 1.05, [1, 1, 1]).done(), mat(4, { uSign: { value: tex } })); const rods = new Kit(); for (const s of [-1.2, 1.2]) rods.box(cx + s - 0.02, 9.05, SHELF_Z + 0.98, cx + s + 0.02, 11, SHELF_Z + 1.02, metal(0.5, 0.5, 0.5)); put(rods.done(), solid);
  }

  // ---------- ice cubes ----------
  const cube = () => new Kit().box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [1, 1, 1]).done(), iceMat = mat(3);
  const ice = (n, at, parent) => instances(cube(), iceMat, Array.from({ length: n }, () => { const [x, y, z] = at(), s = 0.16 + r() * 0.17; return [x, y, z, s, s * (0.7 + r() * 0.4), s, r() * 6, [1, 1, 1], 0, null, r() * 3]; }), parent);

  // ---------- cart ----------
  const cart = new T.Mesh(new T.BufferGeometry(), solid); cart.frustumCulled = false; scene.add(cart);
  const c = new Kit(), chrome = metal(0.30, 0.31, 0.33), tube = (pts, rad, col = chrome) => { const s = new Shape(); s.tube(pts.map((p) => [V(...p), rad, 0]), 6, false); c.add(s, col); };
  const top = 3.75, bot = 2.05, X = (u, y) => lerp(-2.55 + (top - y) * 0.16, 2.6 - (top - y) * 0.1, u), Z = (y) => 1.12 - (top - y) * 0.1;
  for (const y of [bot, 2.45, 2.88, 3.3, top]) { const t = y === top ? 0.05 : 0.02, z = Z(y); tube([[X(0, y), y, -z], [X(1, y), y, -z]], t); tube([[X(0, y), y, z], [X(1, y), y, z]], t); tube([[X(0, y), y, -z], [X(0, y), y, z]], t); tube([[X(1, y), y, -z], [X(1, y), y, z]], t); }
  for (let i = 0; i <= 22; i++) { const u = i / 22; for (const s of [-1, 1]) tube([[X(u, bot), bot, s * Z(bot)], [X(u, top), top, s * Z(top)]], 0.017); tube([[X(u, bot), bot, -Z(bot)], [X(u, bot), bot, Z(bot)]], 0.017); }
  for (let i = 0; i <= 8; i++) { const v = i / 4 - 1; for (const u of [0, 1]) tube([[X(u, bot), bot, v * Z(bot)], [X(u, top), top, v * Z(top)]], 0.017); }
  for (const s of [-1, 1]) { tube([[2.55, top, s * 1.1], [3.15, top + 0.32, s * 1.1]], 0.05); tube([[2.3, bot, s * 0.95], [2.45, 0.75, s * 0.98], [-2.0, 0.6, s * 0.72]], 0.055); tube([[-2.0, 0.6, s * 0.72], [-1.9, bot, s * 0.9]], 0.045); }
  tube([[3.15, top + 0.32, -1.18], [3.15, top + 0.32, 1.18]], 0.09, [1, 0.56, 0.03]); tube([[2.45, 0.75, -0.98], [2.45, 0.75, 0.98]], 0.045); tube([[-2, 0.6, -0.72], [-2, 0.6, 0.72]], 0.045);
  for (const [x, z] of [[2.4, 0.98], [2.4, -0.98], [-1.95, 0.72], [-1.95, -0.72]]) { const s = new Shape(); s.tube([[V(x, 0.27, z - 0.08), 0.27, 0], [V(x, 0.27, z + 0.08), 0.27, 0]], 16, true); c.add(s, [0.06, 0.06, 0.07]); c.box(x - 0.05, 0.3, z - 0.13, x + 0.05, 0.75, z - 0.1, chrome); }
  put(c.done(), solid, cart);
  put(new Kit().box(X(0, 2.6) + 0.06, bot + 0.05, -Z(2.6) + 0.05, X(1, 2.6) - 0.06, 3.2, Z(2.6) - 0.05, [1, 1, 1]).done(), iceMat, cart);
  ice(light ? 190 : 330, () => { const x = -2.35 + r() * 4.75, z = (r() - 0.5) * 2, edge = 1 - Math.pow(Math.abs(z), 2) * 0.25; return [x, 3.2 + r() * 0.36 * edge, z]; }, cart);

  // ---------- seafood counter ----------
  const K = new Kit(), cx = COUNTER_X; K.box(cx - 8, 2.75, -1.75, cx + 8, 2.95, 1.75, metal(0.62, 0.63, 0.64)).box(cx - 8, 2.95, 1.6, cx + 8, 3.25, 1.75, metal(0.62, 0.63, 0.64)).box(cx - 8, 2.95, -1.75, cx + 8, 4.0, -1.6, metal(0.62, 0.63, 0.64)).box(cx - 8, 0, -1.6, cx + 8, 0.35, 1.5, [0.12, 0.12, 0.13]);
  for (const s of [-8, 8]) K.box(cx + s - 0.08, 2.75, -1.75, cx + s + 0.08, 3.4, 1.75, metal(0.62, 0.63, 0.64)); put(K.done(), solid);
  put(new Kit().box(cx - 7.95, 0.35, -1.6, cx + 7.95, 2.75, 1.6, [0.02, 0.24, 0.30]).box(cx - 13, 0, -6.2, cx + 10.5, 11, -6, [0.05, 0.34, 0.40]).done(), mat(6));
  put(new Kit().box(cx - 7.9, 2.9, -1.6, cx + 7.9, 3.12, 1.6, [1, 1, 1]).done(), iceMat);
  const bed = (z) => 3.2 + ((1.6 - z) / 3.2) * 0.75; ice(light ? 620 : 1150, () => { const x = cx + (r() - 0.5) * 15.6, z = -1.5 + r() * 3.05; return [x, bed(z) + r() * 0.14, z]; }, scene);
  put(new Kit().box(cx - 2.6, 5.7, -5.98, cx + 6.2, 8.24, -5.8, [1, 1, 1]).done(), mat(4, { uSign: { value: sign((g, w, h) => { g.fillStyle = "#032b45"; g.fillRect(0, 0, w, h); g.strokeStyle = "#ffc52e"; g.lineWidth = 8; g.strokeRect(18, 18, w - 36, h - 36); g.fillStyle = "#fff8e6"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '800 150px Archivo, sans-serif'; g.fillText("Seafood", w / 2, h * 0.53); }, 1024, 296) } }));
  // lemons and herbs on the ice
  const extras = new Kit(); instances(new Kit().lathe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.pow(Math.sin(a), 0.85), -Math.cos(a) * 1.25 * (1 + 0.12 * Math.pow(Math.abs(Math.cos(a)), 8))]; }), 18, [1, 1, 1]).done(), mat(7), Array.from({ length: 13 }, (_, i) => { const x = cx + [-6.6, -6.1, -6.4, 4.4, 4.9, 4.6, 5.3, -3.6, -3.2, 6.6, 6.9, 0.4, 0.9][i], z = [0.7, 0.4, 0.1, 0.9, 0.7, 0.3, 0.5, 1.1, 1.25, 0.9, 0.5, 1.25, 1.2][i]; return [x, bed(z) + 0.26, z, 0.23, 0.23, 0.23, i * 2.1, [0.98, 0.74, 0.06], 0, null, 1.3]; }));
  const herb = grass(21, 60, 0.03, 0.42); { const n = herb.attributes.position.count, w = new Float32Array(n * 3), uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) w.set([0.13, 0.42, 0.08], i * 3); herb.setAttribute("aCol", new T.BufferAttribute(w, 3)); herb.setAttribute("uv", new T.BufferAttribute(uv, 2)); }
  const herbMat = mat(7); for (const [x, z, s] of [[-5.3, 0.4, 0.8], [5.9, 0.2, 0.85], [3.8, 0.5, 0.7], [-7.2, 0.4, 0.8]]) { const h = put(herb, herbMat); h.position.set(cx + x, bed(z), z); h.scale.set(s, s * 0.75, s); }
  // pendant lamps
  const lamp = new Kit().lathe([[0.9, 0], [0.86, 0.12], [0.5, 0.5], [0.16, 0.66], [0.1, 0.8]], 26, [0.9, 0.5, 0.03]).done(), glow = new Kit().lathe([[0, -0.12], [0.26, -0.02], [0.32, 0.16], [0, 0.3]], 16, [1, 1, 1]).done(), bulb = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: `uniform float uFlip; void main() { vec4 p = modelMatrix * vec4(position, 1.); p.y *= uFlip; gl_Position = projectionMatrix * viewMatrix * p; }`, fragmentShader: `void main() { gl_FragColor = vec4(3.6, 2.9, 1.9, 1.); }`, uniforms: { ...shared } });
  for (const x of [-10.5, -4.6, 8.4]) { for (const [g, m] of [[lamp, solid], [glow, bulb]]) { const o = put(g, m); o.position.set(cx + x, 7.2, 0.2); } put(new Kit().box(cx + x - 0.02, 8, 0.18, cx + x + 0.02, 11, 0.22, [0.1, 0.1, 0.1]).done(), solid); }

  return { scene, cart, floor, uPick, uCart, uMirror, uRes, bed, SHELF_Z };
}
