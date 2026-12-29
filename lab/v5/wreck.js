// ============================================================
// Lost things on the ocean floor: an old ship, and a treasure
// chest that opens when the fish comes by. Tap it for gold.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, rng, lerp, clamp, smooth } from "./kit.js";
import { Shape, V } from "./reef.js";
import { ball } from "./sculpt.js";
import { material, join, mesh, solid, round } from "./octopus.js";

const Obj = Object.getPrototypeOf(T.Mesh);
// ---------- the ship: planks over ribs, lying on its side with holes in it ----------
const L = 15, beam = (u) => 2.5 * Math.pow(Math.sin(Math.min(1, 0.02 + u * 1.25) * 1.5708), 0.75) * (1 - 0.25 * smooth(0.7, 1, u)), rail = (u) => 1.5 + 1.9 * Math.pow(1 - u, 2.4) + 1.3 * smooth(0.55, 1, u), keel = (u) => -2.1 + 2.6 * Math.pow(1 - u, 5);
const skin = (u, v, inset = 0) => { const a = v * 1.5708, b = (beam(u) - inset) * Math.sign(v) * Math.pow(Math.abs(Math.sin(a)), 0.72), k = 1 - Math.pow(Math.max(Math.cos(a), 0), 1.3); return V((u - 0.5) * L - (1 - u) ** 3 * 1.6 * k, lerp(keel(u) + inset, rail(u), k), b); };
function hull(n = 64, m = 40) {
  const s = new Shape(); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = i / n, v = (j / m) * 2 - 1, p = skin(u, v); s.p.push(p.x, p.y, p.z); s.a.push(0); s.uv.push(u, v); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; s.i.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } return s;
}
function buildShip() {
  const g = new Obj(), old = (kind) => new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { ...shared }, defines: { WHAT: kind },
    vertexShader: `uniform float uT; attribute float aA; varying vec3 vP, vN, vO; varying vec2 vU; void main() { vU = uv; vO = position; vec3 q = position;
      #if WHAT == 2
        q += normal * sin(uT * .8 + q.y * 1.7 + q.z * 2.) * .16 * (1. - uv.y);
      #endif
      vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP, vN, vO; varying vec2 vU; void main() {
      vec3 n = normalize(vN), v = normalize(cameraPosition - vP); if (!gl_FrontFacing) n = -n; vec3 alb; float ao = 1.; vec4 t = texture2D(uNoise, vO.xy * .13 + vO.z * .07), f = texture2D(uNoise, vO.xy * .5 + vO.z * .3);
      #if WHAT == 0 // hull
        float row = vU.y * 13., id = floor(row), e = abs(fract(row) - .5), h = fract(sin(id * 91.7) * 437.5), len = vU.x * 7. + h * 5.; float gap = smoothstep(.40, .47, e), butt = smoothstep(.035, .015, abs(fract(len) - .5));
        vec4 hole = texture2D(uNoise, vec2(vU.x * 1.15 + .13, vU.y * .42 + .2)); float torn = hole.r + (h - .5) * .20 + (fract(sin((id + floor(len) * 7.) * 12.9) * 43758.) - .5) * .16; if (torn > .73 || (vU.x > .80 + h * .16)) discard;
        vec4 gr = texture2D(uNoise, vec2(vU.x * 2.2 + h, vU.y * 9.)); alb = mix(vec3(.10, .065, .045), vec3(.30, .20, .13), gr.r * .8 + h * .3) * (1. - .75 * gap) * (1. - .6 * butt); ao = gl_FrontFacing ? 1. : .55;
      #elif WHAT == 1 // ribs, masts, beams
        alb = mix(vec3(.10, .07, .05), vec3(.27, .19, .13), f.r);
      #else // what is left of the sails
        float a = texture2D(uNoise, vU * vec2(.55, .4) + .33).r + (1. - vU.y) * .16; if (a > .60 || abs(vU.x - .5) > .47 + .05 * f.r) discard; alb = mix(vec3(.30, .31, .27), vec3(.55, .54, .46), f.r) * (.75 + .35 * abs(sin(vU.x * 16.)));
      #endif
      alb = mix(alb, vec3(.08, .17, .09), smoothstep(.46, .62, t.r) * .65 * clamp(n.y + .6, 0., 1.)); alb = mix(alb, vec3(.42, .20, .30), smoothstep(.58, .70, t.g) * .5);
      float c = caustics(vP, .8); vec3 col = alb * (mix(vec3(.07, .12, .15), vec3(.22, .40, .50), n.y * .5 + .5) * ao + vec3(1., .95, .8) * max(dot(n, uSun), 0.) * (.6 + c * 1.7) * ao) * max(down(vP), .55) * 2.1 * mix(vec3(.45, .85, 1.3), vec3(1.), smoothstep(.3, .95, uDeep.x));
      col += vec3(.03, .55, .7) * smoothstep(.52, .66, t.g) * alive(vP) * .45; col += waterColor(vec3(0., .6, 0.), cameraPosition.y) * pow(1. - max(dot(n, v), 0.), 3.) * .15;
      float d = length(vP - cameraPosition); gl_FragColor = vec4(mix(waterColor(-v, cameraPosition.y), inWater(col, vP), .80 * exp(-d * .006)), 1.); }` });
  const put = (s, kind, smoothN = true) => { const geo = s.geometry(smoothN); if (!s.uv.length) geo.setAttribute("uv", new T.BufferAttribute(new Float32Array(s.a.length * 2), 2)); const m = new T.Mesh(geo, old(kind)); m.frustumCulled = false; g.add(m); };
  put(hull(), 0); const wood = new Shape(), r = rng(12), line = (pts, rad, sides = 8) => wood.tube(pts.map((p, i) => [p, Array.isArray(rad) ? lerp(rad[0], rad[1], i / (pts.length - 1)) : rad, 0]), sides, true);
  for (let i = 1; i < 15; i++) { const u = i / 15 + 0.02; for (const e of [-1, 1]) { const top = u > 0.75 ? 0.45 + r() * 0.5 : 1.03; line(Array.from({ length: 9 }, (_, k) => skin(u, e * (k / 8) * top, 0.10)), 0.085, 5); } }
  line(Array.from({ length: 14 }, (_, k) => skin(k / 13, 0).add(V(0, -0.08, 0))), 0.17); for (const e of [-1, 1]) line(Array.from({ length: 14 }, (_, k) => skin((k / 13) * 0.82, e).add(V(0, 0.05, 0))), 0.13);     // keel and rails
  for (let i = 1; i < 6; i++) { const u = i / 7 + 0.05, p = skin(u, 0.86), q = skin(u, -0.86); line([p, q], 0.10, 5); }
  const bow = skin(0, 1); line([bow.clone().add(V(0.8, -0.3, 0)), bow.clone().add(V(-3.4, 1.5, 0))], [0.18, 0.07]);
  line([V(-1.6, -1.6, 0), V(-1.9, 3, 0), V(-2.3, 9.2, 0.2)], [0.27, 0.13]); line([V(-2.0, 6.4, -3.1), V(-2.15, 6.7, 0), V(-2.2, 6.9, 3.2)], [0.10, 0.09]); line([V(-1.9, 3.3, -2.6), V(-1.95, 3.4, 2.7)], 0.09);
  line([V(3.2, -1.6, 0), V(3.3, 3.6, 0)], [0.25, 0.2]); line([V(3.3, 3.5, 0.1), V(5.4, 1.9, 2.6), V(7.2, 0.4, 4.9)], [0.19, 0.08]);           // the second mast has snapped
  for (const e of [-1, 1]) for (const k of [0.25, 0.42]) line([V(-2.2, 7.6, 0.1), skin(k, e).add(V(0, 0.1, 0))], 0.028, 4); put(wood, 1, false);
  const sail = new Shape(), n = 14; for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const u = i / n, v = j / n, belly = Math.sin(u * 3.14) * Math.sin(v * 3.14) * 0.7; sail.p.push(lerp(-1.95, -2.12, v) - belly, lerp(3.5, 6.7, v), lerp(-2.6, 2.7, u) * (1 + v * 0.13)); sail.a.push(0); sail.uv.push(u, v); }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j; sail.i.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); } put(sail, 2);
  return g;
}

// ---------- the chest ----------
function buildChest() {
  const g = new Obj(), lid = new Obj(), u = { ...shared, uFace: { value: null } }, W = 0.92, D = 0.58, H = 0.58, wood = (x, y, z) => [[0.40, 0.21, 0.10], 0, 0.8], gold = [0.98, 0.70, 0.20], strap = (x) => Math.abs(Math.abs(x) - 0.52) < 0.085 || Math.abs(x) > W - 0.075;
  const grain = `if (vK.x < .5) { alb *= .55 + .8 * texture2D(uNoise, vec2(vO.x * .35, vO.y * 1.9 + vO.z * 1.4)).r; alb *= 1. - .6 * smoothstep(.06, .02, abs(fract(vO.y * 4.6 + .1) - .5)); } else if (vK.x < 1.5) alb *= .7 + .5 * texture2D(uNoise, vO.xy * .9).r;`, m = material(u, grain);
  const base = solid((x, y, z) => Math.max(round(x, y - H / 2, z, W, H / 2, D, 0.05), -round(x, y - H / 2 - 0.12, z, W - 0.09, H / 2, D - 0.09, 0.03)) - (strap(x) ? 0.022 : 0), [-1.02, -0.06, -0.68], [1.02, 0.68, 0.68], 0.036, (x, y, z) => (strap(x) || y > H - 0.07 || y < 0.05 ? [gold, 1, 1] : wood()));
  const top = solid((x, y, z) => { const q = Math.hypot(y, z - D), d = Math.max(q - D, Math.abs(x) - W); return Math.max(d, -Math.max(q - D + 0.09, Math.abs(x) - W + 0.09), -y) - (strap(x) ? 0.022 : 0); }, [-1.02, -0.06, -0.1], [1.02, 0.68, 1.24], 0.036, (x, y, z) => (strap(x) || y < 0.05 ? [gold, 1, 1] : wood()));
  const lock = solid((x, y, z) => round(x, y - 0.02, z - 2 * D - 0.03, 0.13, 0.13, 0.05, 0.03), [-0.2, -0.2, 2 * D - 0.1], [0.2, 0.2, 2 * D + 0.14], 0.03, (x, y, z) => [Math.hypot(x, y) < 0.04 ? [0.05, 0.03, 0.02] : gold, 1, 1]);
  const heap = solid((x, y, z) => (Math.hypot(x / 0.8, z / 0.46) - 1) * 0.3 + Math.max(0, y - 0.40 - 0.26 * Math.max(0, 1 - Math.hypot(x / 0.8, z / 0.46)) - 0.028 * Math.sin(x * 31) * Math.sin(z * 29 + x * 9)) * 0.9 - 0.02, [-0.86, 0.3, -0.5], [0.86, 0.78, 0.5], 0.034, () => [[1.0, 0.76, 0.22], 1, 1]);
  const rock = solid((x, y, z) => ball(x, y, z, 0, -1.35, -0.05, 1.75, 1.42, 1.25) + 0.12 * Math.sin(x * 3.1 + 1) * Math.sin(z * 3.7) * Math.sin(y * 3.3 + 2) + 0.045 * Math.sin(x * 8 + y * 5) * Math.sin(z * 9 + y * 4), [-2.1, -2.7, -1.6], [2.1, 0.25, 1.6], 0.085, (x, y, z) => [[0.36, 0.42, 0.42], 0, 0.45 + 0.55 * smooth(-1.4, -0.1, y)]);
  const shine = { value: 0 }, glowing = material({ ...u, uShine: shine }, `alb *= .8; glow = vec3(1., .62, .16) * uShine * (.5 + .7 * pow(max(sin(vO.x * 23. + uT * 1.7) * sin(vO.z * 27. - uT * 1.3), 0.), 6.));`.replace("glow =", "glow ="), {}); glowing.fragmentShader = glowing.fragmentShader.replace("void main() {", "uniform float uShine; void main() {");
  const stone = material(u, `vec4 t = texture2D(uNoise, vO.xy * .24 + vO.z * vec2(.17, .11)), f = texture2D(uNoise, vO.xy * 1.1 + vO.z); alb *= .45 + .9 * f.r; alb = mix(alb, vec3(.10, .24, .12), smoothstep(.45, .62, t.r) * smoothstep(-.2, .7, n.y) * .8); alb = mix(alb, vec3(.50, .22, .32), smoothstep(.55, .68, t.g) * .6); rough = .8; spec = .02;`);
  const box = new Obj(); box.add(mesh(join([base]), m), mesh(join([heap]), glowing), lid); lid.add(mesh(join([top, lock]), m)); lid.position.set(0, H + 0.02, -D); box.rotation.set(0.05, -0.32, -0.06); box.position.y = 0.02; g.add(box, mesh(join([rock]), stone));
  // light rising out of it
  const rays = mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uT: shared.uT, uShine: shine }, vertexShader: `varying vec2 vU; void main() { vU = uv; vec3 q = position; q.x *= mix(1.5, 2.5, uv.y); q.y = uv.y * 1.7; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(q, 1.); }`, fragmentShader: `precision highp float; uniform float uT, uShine; varying vec2 vU; void main() { float x = vU.x - .5, a = .55 + .45 * sin(x * 26. + uT * .7) * sin(x * 11. - uT * .4); gl_FragColor = vec4(vec3(1., .66, .22) * a * smoothstep(.5, .15, abs(x)) * pow(1. - vU.y, 1.6) * uShine * .55, 1.); }` })); rays.position.set(0, 0.5, 0); rays.renderOrder = 4; box.add(rays);
  // coins that jump out
  const coin = join([solid((x, y, z) => Math.max(Math.hypot(x, y) - 0.10, Math.abs(z) - 0.022) - (Math.hypot(x, y) > 0.075 ? 0.008 : 0), [-0.14, -0.14, -0.05], [0.14, 0.14, 0.05], 0.018, () => [[1.0, 0.74, 0.20], 1, 1])]), coins = Array.from({ length: 16 }, () => { const o = mesh(coin, m); o.visible = false; box.add(o); return { o, life: 0, v: [0, 0, 0], w: 0 }; });
  let open = 0, vel = 0, was = false, bounce = 0;
  const burst = () => { bounce = 1; coins.forEach((c) => { const a = Math.random() * 6.28, q = 0.4 + Math.random() * 1.1; c.life = 1; c.o.position.set((Math.random() - 0.5) * 0.9, 0.6, (Math.random() - 0.5) * 0.4); c.v = [Math.cos(a) * q, 2.2 + Math.random() * 1.6, Math.abs(Math.sin(a)) * q + 0.3]; c.w = Math.random() * 6; }); };
  return { g, burst, update(dt, want) {
    if (want && !was) burst(); was = want; vel += (((want ? 1 : 0) - open) * 46 - vel * 6.5) * dt; open += vel * dt; bounce = Math.max(0, bounce - dt * 1.4); lid.rotation.x = -clamp(open, 0, 1.2) * 1.75 - bounce * Math.sin(bounce * 14) * 0.12; shine.value = clamp(open) * (0.75 + 0.2 * Math.sin(shared.uT.value * 1.6) + bounce * 0.9);
    coins.forEach((c) => { c.o.visible = c.life > 0; if (!c.o.visible) return; c.life -= dt * 0.42; c.v[1] -= 3.1 * dt; c.v[0] *= 1 - dt * 0.7; c.v[2] *= 1 - dt * 0.7; const p = c.o.position; p.set(p.x + c.v[0] * dt, p.y + c.v[1] * dt, p.z + c.v[2] * dt); c.o.rotation.set(c.w + c.life * 9, c.w * 2 + c.life * 13, 0); c.o.scale.setScalar(clamp(c.life * 4)); if (p.y < -0.9) c.life = 0; });
  } };
}

export function buildWreck() { const ship = buildShip(), chest = buildChest(), group = new Obj(); group.add(ship, chest.g); group.visible = false; return { group, ship, chest }; }
