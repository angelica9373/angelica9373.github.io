// ============================================================
// The journey: puts the fish in each place, moves the camera and
// adds the lens effects. main.js tells it which page you are on
// (a number, 0 = first page) and where the cursor is.
// ============================================================
import * as T from "./vendor/three.js";
import { PERIOD, SUN, SKY_SUN, WATERISH, SKY, SAND, shared, WATER, RIPPLES, causticTexture, noiseTexture, slopeTexture, rippleTexture, clamp, lerp, smooth, rng } from "./kit.js";
import { heroGeometry, smallGeometry, fishMaterial } from "./fish.js";
import { buildReef, height, mound, Shape, V } from "./reef.js";
import { buildSurface, swell, ISLES } from "./surface.js";
import { buildCrabs, CARD } from "./crab.js";
import { buildMarket, GAP, PERCH } from "./market.js";
import { buildOctopus } from "./octopus.js";
import { setWorld, buildJellies } from "./glow.js";
import { buildWhale } from "./whale.js";
import { buildWreck } from "./wreck.js";

// ---------- camera shots: one per page, blended by scroll ----------
// y: how deep. dist / around / lift: camera distance, angle around the fish
// (negative = in front, positive = behind) and height. at / tall: where the
// fish rests on wide and tall screens (-1 to 1). T: changes for tall screens.
const MKT = { y: -20.7, dist: 16.4, lift: 0.10 };      // the market on tall screens: the stalls sit above the words
const SHOTS = [
  { y: 0.5, dist: 9.4, around: 0.12, lift: 0.13, at: [0.42, -0.16], tall: [0.0, 0.18], blur: 0, T: { dist: 12, around: -0.10 } },          // 0 surface
  { y: -8.0, dist: 8.8, around: -0.36, lift: -0.06, at: [0.38, 0.04], tall: [-0.05, 0.46], blur: 0.3 },                       // 1 open ocean, About
  { y: -17.0, dist: 8.8, around: 0.24, lift: 0.15, at: [0.38, 0.12], tall: [-0.10, 0.52], blur: 0.35 },                       // 2 reef, experience
  { y: -16.4, dist: 9.4, around: -0.40, lift: 0.20, at: [0.40, 0.10], tall: [-0.02, 0.52], blur: 0.35 },                      // 3 reef, earlier roles
  { y: -8.5, dist: 10.6, around: 0.22, lift: 0.04, at: [0.40, 0.10], tall: [0.10, 0.48], blur: 0.35 },                        // 4 kelp forest, how I work
  { y: -16.7, dist: 12.8, around: -0.42, lift: 0.05, at: [0.42, -0.06], tall: [0.0, 0.44], blur: 0.4, T: MKT },                       // 5 to 9 the reef market, one stall per project
  { y: -16.9, dist: 12.0, around: 0.16, lift: 0.07, at: [0.44, -0.06], tall: [0.0, 0.46], blur: 0.4, T: MKT },
  { y: -16.7, dist: 12.6, around: -0.55, lift: 0.04, at: [0.42, -0.06], tall: [0.0, 0.44], blur: 0.4, T: MKT },
  { y: -16.7, dist: 12.8, around: -0.12, lift: 0.08, at: [0.46, 0.10], tall: [0.0, 0.50], blur: 0.4, T: MKT },
  { y: -16.7, dist: 12.8, around: -0.36, lift: 0.07, at: [0.44, 0.10], tall: [0.0, 0.48], blur: 0.4, T: MKT },
  { y: -16.9, dist: 12.6, around: 0.10, lift: 0.05, at: [0.52, 0.40], tall: [0.05, 0.76], blur: 0.4, T: MKT },                        // 10 the tool stall
  { y: -21.0, dist: 9.6, around: 0.0, lift: 0.17, at: [0.40, 0.46], tall: [-0.05, 0.70], blur: 0.3, T: { y: -24.0, lift: 0.42, dist: 10.5 } }, // 11 ocean floor, crabs
  { y: -19.3, dist: 10.2, around: 0.24, lift: 0.03, at: [0.46, -0.02], tall: [0.12, 0.46], blur: 0.35 },                       // 12 still on the ocean floor: the hook drops in
];
const LAST = SHOTS.length - 1, KELP = 4, SHOP = 5, STALL = 10, FLOOR = 11;
const LENS = 0.6;                   // how far above and below the surface the camera shows both worlds at once
const FAR = 46;                     // how far the market waits outside its pages, out of sight
const street = (c) => (c < SHOP ? (c - SHOP) * FAR : c < STALL ? (c - SHOP) * GAP : (STALL - SHOP) * GAP + (c - STALL) * FAR);

const QUAD = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export function createOcean(canvas, { light, reduced, answers }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.autoClear = false; renderer.setClearColor(0x000000, 0);
  shared.uCaus.value = causticTexture(); shared.uNoise.value = noiseTexture(); shared.uSlope.value = slopeTexture(shared.uNoise.value); shared.uRipple.value = rippleTexture(light ? 256 : 512);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 0.15, 700);
  const add = (geo, mat, opts = {}) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; Object.assign(m, opts); scene.add(m); return m; };
  const mat = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...shared, ...o.uniforms } });

  // ---------- open water behind everything ----------
  add(new T.PlaneGeometry(2, 2), mat({
    depthWrite: false, depthTest: false, uniforms: { uInv: { value: new T.Matrix4() } },
    vertexShader: `varying vec3 vD; uniform mat4 uInv; void main() { vec4 p = uInv * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; ${WATER} ${ISLES} varying vec3 vD; void main() { vec3 d = normalize(vD); gl_FragColor = vec4(uAir < .5 ? surround(d) : isles(d, skyColor(d)), 1.); }`,
  }), { renderOrder: -10, onBeforeRender(r, s, c) { this.material.uniforms.uInv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); } });

  // ---------- the surface, seen from below ----------
  const surface = add(new T.PlaneGeometry(260, 260).rotateX(Math.PI / 2), mat({
    side: T.DoubleSide,
    vertexShader: `varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} ${RIPPLES} varying vec3 vP;
      void main() {
        vec2 q = vP.xz - vec2(uOff, 0.), s = vec2(0.), rough = vec2(.0015); vec3 v = vP - cameraPosition; float d = length(v); v /= d;
        ripples(q, 19., .2, vec2(.4, 1.1), .75, s, rough); ripples(q, 6.5, -.3, vec2(-.35, .7), .60, s, rough); ripples(q, 2.3, .5, vec2(.15, .4), .35, s, rough);
        vec3 n = normalize(vec3(-s.x, 1., -s.y)); float c = dot(v, n), k = sqrt(rough.y);
        // looking up through the bright window, or seeing the deep reflected
        float win = smoothstep(.56 - k, .74 + k, c); vec3 r = reflect(v, -n);
        vec3 b = normalize(v + (n - vec3(0., 1., 0.)) * .8), sky = mix(vec3(.30, .74, .78), vec3(.95, .86, .60), smoothstep(.2, .95, dot(b, uSun))) + vec3(2.6, 2.1, 1.2) * pow(max(dot(b, uSun), 0.), 40.);
        vec3 col = mix(waterColor(normalize(vec3(r.x, -abs(r.y), r.z)), cameraPosition.y) * 1.3 + vec3(.10, .26, .24) * max(-s.y - .1, 0.), sky, win);
        gl_FragColor = vec4(mix(waterColor(v, cameraPosition.y), col, exp(-pow(d * .026, 1.4))), 1.);
      }`,
  }), { renderOrder: -5 });

  // ---------- above the water ----------
  const above = buildSurface(light); above.group.forEach((o) => scene.add(o));

  // ---------- reef ----------
  const reef = buildReef(light); reef.objs.forEach((o) => scene.add(o));

  // ---------- the hero ----------
  const heroMat = fishMaterial(false), hero = add(heroGeometry(), heroMat); hero.matrixAutoUpdate = false;
  const pos = new T.Vector3(0, -5, 0), vel = new T.Vector3(), head = new T.Vector3(-1, 0, 0);
  let phase = 0, turn = 0, roll = 0, dart = 0;

  // ---------- the lure: a shiny spoon with a hook, on a long line ----------
  const lure = (() => {
    const s = new Shape(), k = (pts, r, a) => s.tube(pts.map((p, i) => [V(...p), Array.isArray(r) ? r[i] : r, a]), 10, true);
    k([[0, 40, 0], [0, 0.42, 0]], 0.008, 0); k([[0, 0.44, 0], [0, 0.34, 0], [0, 0.18, 0], [0, 0, 0], [0, -0.16, 0], [0, -0.24, 0]], [0.02, 0.06, 0.115, 0.13, 0.08, 0.02], 1);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.28 + 0.5, c = Math.cos(a), d = Math.sin(a); k(Array.from({ length: 9 }, (_, j) => { const t = (j / 8) * 3.7, q = 0.1 - Math.cos(t) * 0.1; return j === 0 ? [0, -0.24, 0] : [c * q, -0.40 - Math.sin(t) * 0.1, d * q]; }), [0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.016, 0.012, 0.004], 2); }
    const g = s.geometry(), m = add(g, mat({
      side: T.DoubleSide, vertexShader: `attribute float aA; varying vec3 vP, vN, vO; varying float vA; void main() { vA = aA; vO = position; vec3 q = position; if (aA > .5 && aA < 1.5) q.z *= .32; vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `precision highp float; ${WATER} varying vec3 vP, vN, vO; varying float vA; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP), r = reflect(-v, n);
        vec3 a = vA < .5 ? vec3(.8, .95, 1.) : vA < 1.5 ? mix(vec3(1., .20, .05), vec3(1., .72, .10), smoothstep(-.1, .25, vO.y)) : vec3(.75, .8, .82); float s = pow(max(dot(r, uSun), 0.), 14.);
        vec3 c = a * (.35 + .8 * max(dot(n, uSun), 0.) * (.6 + caustics(vP, 1.)) + surround(r) * 1.4 + s * 3.); if (vA < .5) c = a * .75; gl_FragColor = vec4(inWater(c, vP), 1.); }`,
    })); return m;
  })();
  const crabs = buildCrabs(answers), pal = crabs.pop(); crabs.forEach((c) => scene.add(c.mesh)); scene.add(pal.mesh); // pal: the crab that comes along for the ride
  const palAt = new T.Vector3();
  // a sandy clearing in the reef for the crabs
  let clearing = 0; { let best = 1e9; for (let o = 0; o < PERIOD; o += 2) { let v = 0; for (let x = -2; x <= 8; x += 2) for (let z = -1; z <= 4; z += 1.5) v += mound(x - o + PERIOD * 4, z); if (v < best) { best = v; clearing = o; } } }
  // a flat stretch further along, where the hook drops in
  let SWIM = 15; { let best = 1e9; for (let o = 13; o < 26; o += 1) { let v = 0; for (let x = -7; x <= 7; x += 1.5) for (let z = -3; z <= 11; z += 1.5) v = Math.max(v, mound(x - clearing - o + PERIOD * 4, z)); if (v < best) { best = v; SWIM = o; } } }
  // ---------- the reef market ----------
  const market = buildMarket(light, reef); market.objs.forEach((o) => scene.add(o));

  // ---------- the octopus at the tool stall, next to the AI skills ----------
  const OCTO = { wide: { x: -0.7, y: 3.8, z: 1.6, size: 1.2 }, tall: { x: 0.64, y: 3.8, z: 2.0, size: 1.46 } }, helper = buildOctopus(3.4), eyes = { x: 0, y: 0 }, octoAt = new T.Vector3(); let onOcto = false;   // where its counter stands (from the middle of the stall), how high, and its size
  helper.group.visible = false; scene.add(helper.group);

  // ---------- small fish: three schools that keep formation and scatter from you ----------
  const SCHOOLS = [
    { n: 54, warm: 0, at: [-9, 1.6, -9], size: [2.6, 0.9, 1.6], scale: 1 },
    { n: 44, warm: 1, at: [3, -15.8, -4.6], size: [3.2, 0.9, 1.5], scale: 0.62, fixed: true },
    { n: 60, warm: 0, at: [9, -12, -17], size: [5, 1.4, 3], scale: 1.05, fixed: true },
  ];
  const small = [], sr = rng(5);
  SCHOOLS.forEach((s, k) => { const n = light ? Math.round(s.n * 0.6) : s.n; for (let i = 0; i < n; i++) small.push({ s, k, o: new T.Vector3((sr() + sr() - 1) * s.size[0], (sr() + sr() - 1) * s.size[1], (sr() + sr() - 1) * s.size[2]), p: null, v: new T.Vector3(-1, 0, 0), ph: sr() * 6, f: 0.8 + sr() * 0.5, z: s.scale * (0.8 + sr() * 0.45) }); });
  const swim = new T.InstancedBufferAttribute(new Float32Array(small.length * 3), 3); swim.setUsage(T.DynamicDrawUsage);
  const smallGeo = smallGeometry(); smallGeo.setAttribute("aSwim", swim);
  const smallMat = fishMaterial(true), shoal = new T.InstancedMesh(smallGeo, smallMat, small.length); shoal.frustumCulled = false; shoal.instanceMatrix.setUsage(T.DynamicDrawUsage); scene.add(shoal);
  small.forEach((f, i) => { swim.array[i * 3 + 1] = f.s.warm * 0.5 + sr() * 0.49; });

  // ---------- small glowing jellyfish in the darker water ----------
  const jellies = buildJellies(light); scene.add(jellies.mesh);

  // ---------- far away: a whale. On the ocean floor by the hook: a shipwreck and a treasure chest ----------
  const whale = buildWhale(light), wreck = buildWreck(), chestAt = new T.Vector3(); scene.add(whale.mesh); scene.add(wreck.group); let onChest = false;
  const LOST = { wide: { ship: [0.6, -12.5, 0.95], chest: [1.7, -1.9, 0.95] }, tall: { ship: [-1.4, -11, 0.72], chest: [1.15, -2.2, 0.92] } };   // where they lie on the last page: across, back, size

  // ---------- drifting specks ----------
  const specks = new T.BufferGeometry(), nS = light ? 500 : 1100, sp = new Float32Array(nS * 3); for (let i = 0; i < nS * 3; i++) sp[i] = sr();
  specks.setAttribute("position", new T.BufferAttribute(sp, 3));
  const speckMat = mat({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { uPx: { value: 1 } },
    vertexShader: `uniform float uT, uOff, uPx; varying float vA; void main() {
      vec3 b = vec3(26., 16., 26.), p = position * b + vec3(uOff + sin(uT * .3 + position.z * 40.) * .3, uT * .07, cos(uT * .23 + position.x * 40.) * .3);
      p = mod(p - cameraPosition + b * .5, b) - b * .5 + cameraPosition; vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z;
      float near = smoothstep(4.5, .8, d); gl_PointSize = uPx * (1.1 + position.y * 1.3 + near * 13.) * 7. / max(d, 1.2) ; vA = (.16 + .5 * position.x * position.x) * smoothstep(13., 5., d) * mix(1., .10, near) * step(.4, d) * step(p.y, -.2);
      gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; varying float vA; void main() { float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.55, .95, .95) * vA * smoothstep(.5, .28, r), 1.); }`,
  });
  const dust = new T.Points(specks, speckMat); dust.frustumCulled = false; dust.renderOrder = 5; scene.add(dust);

  // ---------- bubbles: a trail behind the cursor, a burst on click ----------
  const NB = 220, bub = Array.from({ length: NB }, () => ({ p: new T.Vector3(0, 99, 0), v: new T.Vector3(), r: 0, t: 9, life: 1 })); let nextB = 0;
  const bGeo = new T.BufferGeometry(), bP = new T.BufferAttribute(new Float32Array(NB * 4), 4); bP.setUsage(T.DynamicDrawUsage);
  bGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(NB * 3), 3)); bGeo.setAttribute("aB", bP);
  const bubMat = mat({
    transparent: true, // writes depth on purpose, so the lens blur keeps bubbles sharp
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute vec4 aB; uniform float uPx; varying vec3 vP; varying float vR; void main() { vec4 v = viewMatrix * vec4(aB.xyz, 1.); vP = aB.xyz; vR = aB.w; gl_PointSize = uPx * aB.w * 2. / max(-v.z, .5); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP; varying float vR; void main() {
      if (vR < .001) discard; vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard;
      float rim = smoothstep(.55, .98, r), hi = smoothstep(.24, .10, length(q - vec2(-.38, -.42))), lo = smoothstep(.30, .05, length(q - vec2(.36, .46))) * .5;
      if (uAir > .5) { vec3 n = vec3(q.x, -q.y, sqrt(max(1. - r * r, 0.))); float k = pow(max(dot(n, normalize(vec3(-.4, .6, .6))), 0.), 24.), e = pow(r, 3.); gl_FragColor = vec4(inWater(mix(vec3(.30, .62, .70), vec3(.95, .92, .86), e * .7) + k * 2.2, vP), (.40 + .5 * e + k) * smoothstep(1., .85, r)); return; }
      vec3 c = mix(vec3(.30, .80, .88), vec3(.85, 1., 1.), rim) + hi * 1.6; float a = (rim * .62 + hi + lo * .5 + .07) * smoothstep(1., .93, r);
      gl_FragColor = vec4(inWater(c, vP), min(a, 1.)); }`,
  });
  const bubbles = new T.Points(bGeo, bubMat); bubbles.frustumCulled = false; bubbles.renderOrder = 6; scene.add(bubbles);
  const blow = (p, r, push, drop = false) => { const b = bub[nextB = (nextB + 1) % NB]; b.p.copy(p); b.v.set((Math.random() - 0.5) * push, Math.random() * push * (drop ? 1.5 : 0.6), (Math.random() - 0.5) * push); b.drop = drop; b.r = r; b.t = 0; b.life = 1.6 + Math.random() * 2.2; };

  // ---------- lens: light shafts, soft focus, glow, colour ----------
  const cam2 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(); quad.frustumCulled = false; qs.add(quad);
  const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: light ? 2 : 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const far1 = rt(), far2 = rt(), glow1 = rt(), glow2 = rt(), shafts = rt(), shade1 = rt(), shade2 = rt();
  const air = rt({ depthBuffer: true, samples: light ? 2 : 4 }), both = rt({ depthBuffer: true }); for (const t of [air, both]) t.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  // where the waterline runs across the lens while the camera breaks the surface
  const LINE = `uniform float uLine; float above(vec2 u, float asp, float t) { return u.y - uLine - .030 * sin(u.x * asp * 3.1 + t * 2.6) - .014 * sin(u.x * asp * 8.3 - t * 4.1) - .006 * sin(u.x * asp * 21. + t * 6.); }`, uLine = { value: -9 };
  const post = (frag, uniforms) => new T.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `precision highp float; varying vec2 vUv; ${frag}`, uniforms, depthTest: false, depthWrite: false });
  const lens = { uFocus: { value: 8 }, uBlur: { value: 1 } }, tex = (t) => ({ value: t.texture });
  const DEPTH = `uniform sampler2D tD; uniform float uFocus, uBlur; float dist(vec2 u) { float z = texture2D(tD, u).r * 2. - 1.; return 2. * .15 * 700. / (700.15 - z * 699.85); }
    float coc(float d) { return clamp(max(smoothstep(uFocus + 3., uFocus + 24., d), smoothstep(uFocus - 2.2, uFocus * .25, d)), 0., 1.) * uBlur; }`;
  const pBoth = post(`uniform sampler2D tA, tAD, tB, tBD; uniform float uT, uAsp; ${LINE}
    void main() {
      float a = above(vUv, uAsp, uT); vec2 u = vUv; vec3 c;
      if (a > 0.) { u.y += .05 * exp(-a * 55.); c = texture2D(tA, u).rgb; gl_FragDepth = texture2D(tAD, u).r; }
      else { u.y -= .10 * exp(a * 38.); c = texture2D(tB, u).rgb * mix(1., .55, exp(a * 60.)); gl_FragDepth = texture2D(tBD, u).r; }
      c += vec3(.75, .95, .95) * exp(-pow((a - .004) * 260., 2.)) * .38; gl_FragColor = vec4(c, 1.);
    }`, { tA: tex(air), tAD: { value: air.depthTexture }, tB: tex(main), tBD: { value: main.depthTexture }, uT: shared.uT, uAsp: { value: 1 }, uLine });
  pBoth.depthTest = pBoth.depthWrite = true; pBoth.depthFunc = 1;   // (always)
  const pFar = post(`uniform sampler2D tA; uniform vec2 uTx; ${DEPTH} void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 u = vUv + uTx * (vec2(i & 1, i >> 1) * 2. - 1.); float w = coc(dist(u)) + .002; s += vec4(min(texture2D(tA, u).rgb, vec3(6.)) * w, w); } gl_FragColor = s * .25; }`, { tA: tex(main), tD: { value: main.depthTexture }, uTx: { value: new T.Vector2() }, ...lens });
  const pBlur = post(`uniform sampler2D tA; uniform vec2 uTx; void main() { vec4 s = texture2D(tA, vUv) * .204; s += (texture2D(tA, vUv + uTx * 1.4) + texture2D(tA, vUv - uTx * 1.4)) * .304; s += (texture2D(tA, vUv + uTx * 3.3) + texture2D(tA, vUv - uTx * 3.3)) * .094; gl_FragColor = s; }`, { tA: { value: null }, uTx: { value: new T.Vector2() } });
  const pGlow = post(`uniform sampler2D tA; void main() { vec3 c = min(texture2D(tA, vUv).rgb, vec3(4.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 1.7, l), 1.); }`, { tA: tex(main) });
  // soft contact shadows: how boxed in each point is by what is around it
  const pShade = post(`uniform vec2 uLens; uniform float uSeed; ${DEPTH} vec3 at(vec2 u) { float z = dist(u); return vec3((u * 2. - 1.) * uLens * z, z); }
    void main() {
      vec3 p = at(vUv); if (p.z > 60.) { gl_FragColor = vec4(1., p.z, 0., 1.); return; }
      vec2 e = vec2(1.5) / vec2(textureSize(tD, 0)); vec3 a = at(vUv + vec2(e.x, 0.)) - p, b = p - at(vUv - vec2(e.x, 0.)), c = at(vUv + vec2(0., e.y)) - p, d = p - at(vUv - vec2(0., e.y));
      vec3 n = normalize(cross(abs(c.z) < abs(d.z) ? c : d, abs(a.z) < abs(b.z) ? a : b)); if (dot(n, p) > 0.) n = -n;
      float r = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))) * 6.283, s = 0.;
      for (int i = 0; i < TAPS; i++) { float t = (float(i) + .6) / float(TAPS), g = r + float(i) * 2.4; vec2 o = vec2(cos(g), sin(g)) * t * 1.15 / (p.z * uLens) * .5; vec3 q = at(vUv + o) - p; float l = length(q); s += max(dot(n, q) / (l + .001) - .10, 0.) * smoothstep(1.9, .3, l); }
      gl_FragColor = vec4(clamp(1. - s * 2.1 / float(TAPS), 0., 1.), p.z, 0., 1.);
    }`.replaceAll("TAPS", light ? "8" : "14"), { ...lens, tD: { value: main.depthTexture }, uLens: { value: new T.Vector2() } });
  const pSoft = post(`uniform sampler2D tA; uniform vec2 uTx; void main() { vec4 m = texture2D(tA, vUv); float s = 0., w = 0.; for (int i = 0; i < 16; i++) { vec2 q = texture2D(tA, vUv + uTx * (vec2(i & 3, i >> 2) - 1.5)).rg; float k = exp(-abs(q.g - m.g) * 3. / (.4 + m.g * .06)) + .001; s += q.r * k; w += k; } gl_FragColor = vec4(s / w, m.g, 0., 1.); }`, { tA: tex(shade1), uTx: { value: new T.Vector2() } });
  const pShaft = post(`${WATER} ${DEPTH} uniform mat4 uInv; uniform vec3 uEye; uniform float uSeed;
    void main() {
      vec4 p = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(p.xyz / p.w - uEye); vec4 f = uInv * vec4(0., 0., 1., 1.); float len = min(dist(vUv) / max(dot(d, normalize(f.xyz / f.w - uEye)), .2), 34.);
      if (d.y > .001) len = min(len, -uEye.y / d.y);
      float j = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)) + uSeed)), s = 0.;
      for (int i = 0; i < 16; i++) { float t = (float(i) + j) / 16.; t *= t; float r = len * t; vec3 q = uEye + d * r;
        vec2 g = q.xz + uSun.xz / uSun.y * -q.y; g.x -= uOff;
        float a = textureLod(uCaus, g / 21. + vec2(.006, .003) * uT, 3.2).r, b = textureLod(uCaus, g.yx / 33. - vec2(.004, .007) * uT, 3.).r;
        s += smoothstep(.075, .30, a * b * 2.4) * exp(-r * .052) * smoothstep(1.5, 9., r) * exp(q.y * .055) * (2. * t + .06) * len / 16.; }
      float ph = .75 + .8 * smoothstep(-.3, .6, d.y);
      gl_FragColor = vec4(vec3(.42, .86, .84) * s * ph * .075, 1.);
    }`, { ...shared, ...lens, tD: { value: main.depthTexture }, uInv: { value: new T.Matrix4() }, uEye: { value: camera.position }, uSeed: { value: 0 } });
  const pOut = post(`uniform sampler2D tA, tF, tG, tS, tO; uniform float uT, uAsp, uShaft, uWipe, uDry, uOcc, uRun; uniform vec2 uCur; uniform sampler2D uNoise; ${DEPTH} ${LINE}
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      float dry = uLine > -5. ? smoothstep(-.004, .004, above(vUv, uAsp, uT)) : uDry; vec2 u = vUv;
      if (uRun > .001) { vec2 w = vec2(vUv.x * uAsp * 1.5, vUv.y * .42 + uT * .22); float r = smoothstep(.52, .80, texture2D(uNoise, w).r * .7 + texture2D(uNoise, w * 2.7).g * .3 + uRun * .16); u += (vec2(texture2D(uNoise, w * 1.7).g, texture2D(uNoise, w * 1.3 + .4).r) - .5) * r * uRun * dry * .06; }   // water running off the lens
      vec3 c = texture2D(tA, u).rgb; vec4 f = texture2D(tF, u); c = mix(c, f.rgb / max(f.a, 1e-4), smoothstep(.02, .75, coc(dist(u))));
      vec2 oc = texture2D(tO, u).rg; c *= mix(1., mix(oc.r, 1., clamp(dot(c, vec3(.33)) * .35, 0., .7)), uOcc * (1. - dry) * exp(-oc.g * .028));
      c += texture2D(tS, u).rgb * uShaft * (1. - dry) + texture2D(tG, u).rgb * .55;
      vec2 q = (vUv - uCur) * vec2(uAsp, 1.); c *= 1. + .22 * exp(-dot(q, q) * 26.) * (1. - dry * .6);        // the water brightens around your cursor
      if (uWipe > .001) { // a rush of foam between places
        vec2 w = vec2(vUv.x * uAsp, vUv.y); float a = texture2D(uNoise, w * .55 + vec2(0., -uT * .35)).r, b = texture2D(uNoise, w * .9 + vec2(uT * .05, -uT * .6)).b, k = texture2D(uNoise, w * 2.1 - vec2(0., uT * .9)).b;
        float m = smoothstep(1.08 - uWipe * 1.4, 1.36 - uWipe * 1.4, a * .75 + (1. - b) * .25 + .15 * (.5 - abs(vUv.y - .5)));
        c = mix(c, mix(vec3(.02, .26, .36), vec3(.55, .86, .88), clamp(a * 1.5 - .45 + (1. - k) * .30 - b * .35, 0., 1.)), m); }
      c = film(c * mix(1.2, 1., dry)); float l = dot(c, vec3(.2, .7, .1)); c = mix(vec3(l), c, 1.08);
      c = mix(c, c * c * (3. - 2. * c), .26);
      vec2 v = vUv - .5; c *= 1. - dot(v, v) * .55;
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)) + uT)) - .5) / 160.;
      gl_FragColor = vec4(c, 1.);
    }`, { tA: tex(main), tF: tex(far1), tG: tex(glow1), tS: tex(shafts), tO: tex(shade2), uOcc: { value: 1 }, tD: { value: main.depthTexture }, uT: shared.uT, uAsp: { value: 1 }, uShaft: { value: 1 }, uWipe: { value: 0 }, uDry: { value: 0 }, uRun: { value: 0 }, uLine, uNoise: shared.uNoise, uCur: { value: new T.Vector2(-9, -9) }, ...lens });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam2); };
  const blur = (a, b, k) => { for (const [s, d, x, y] of [[a, b, k, 0], [b, a, 0, k]]) { pBlur.uniforms.tA.value = s.texture; pBlur.uniforms.uTx.value.set(x / s.width, y / s.height); pass(pBlur, d); } };

  // ---------- size and quality ----------
  let W = 0, H = 0, quality = 1, tall = false, last = "", before = 0, settled = false;
  try { quality = clamp(+sessionStorage.getItem("v5-quality") || 1, 0.5, 1); } catch { /* private mode */ }
  const cap = light ? 1.5 : 1.75;
  function resize() {
    W = innerWidth; H = canvas.clientHeight || innerHeight; tall = W / H < 0.85;
    const pr = Math.min(devicePixelRatio || 1, cap) * quality, now = [W, H, pr].join(); if (now === last) return; last = now; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    const w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr)), q = (t, k) => t.setSize(Math.ceil(w / k), Math.ceil(h / k));
    main.setSize(w, h); air.setSize(w, h); both.setSize(w, h); q(far1, 3); q(far2, 3); q(glow1, 6); q(glow2, 6); q(shafts, light ? 4 : 3); q(shade1, 2); q(shade2, 2); pSoft.uniforms.uTx.value.set(2 / w, 2 / h);
    pFar.uniforms.uTx.value.set(0.9 / w, 0.9 / h); pOut.uniforms.uAsp.value = pBoth.uniforms.uAsp.value = W / H;
    camera.aspect = W / H; camera.fov = tall ? 52 : 42; camera.updateProjectionMatrix(); { const t = Math.tan((camera.fov * Math.PI) / 360); pShade.uniforms.uLens.value.set(t * camera.aspect, t); }
    speckMat.uniforms.uPx.value = pr * H / 900; bubMat.uniforms.uPx.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  // ---------- state ----------
  const cursor = { x: 0, y: 0, on: 0, sx: 0, sy: 0 }, look = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), M = new T.Matrix4(), aim = new T.Vector3(), soft = new T.Vector3(), lastAim = new T.Vector3(), prev = new T.Vector3(), right = new T.Vector3(), top = new T.Vector3();
  let reel = -1, hop = -1, freed = -1, slid = 0, ashore = false, drop = 0, swum = 0, split = false, stale = true, run = 0, onTop = null, onFree = null;   // the ride up on the line: seconds since the bite, since it slipped off, and what the page does then
  const lineAt = new T.Vector3(), lastLook = new T.Vector3(), hopV = new T.Vector3();
  let chapter = 0, time = 0, off = 0, lastChapter = 0, frames = 0, slow = 0, wag = 0, step = 1 / 60, place = -1, fresh = true, wipe = 0, veil = 0, veilTo = 0, waterline = 0, leapT = 3, wet = false, picked = -1, hover = -1, ripT = 0;
  const shot = {}, KEYS = ["y", "dist", "around", "lift", "blur", "ax", "ay"];
  const read = (i, more = {}) => { const s = { ...SHOTS[i], ...(tall ? { dist: SHOTS[i].dist * 1.35, ...SHOTS[i].T } : 0), ...more }, p = tall ? s.tall : s.at; s.ax = p[0]; s.ay = p[1]; return s; };
  function frameShot(c) {
    const i = Math.min(LAST - 1, Math.floor(c)), t = c - i; const a = read(i), b = read(i + 1), k = smooth(0, 1, t);
    for (const n of KEYS) shot[n] = lerp(a[n], b[n], k);
  }
  // half the height of the view at a given distance
  const half = (d) => Math.tan((camera.fov * Math.PI) / 360) * d;
  // the point under a screen position, on a plane through the look point that faces the camera
  const onPlane = (x, y, out) => { const h = half(shot.dist); return out.copy(look).addScaledVector(right, x * h * camera.aspect).addScaledVector(top, y * h); };
  const setFish = () => { tmp.copy(head).negate(); up.set(0, 1, 0); if (Math.abs(head.y) > 0.98) up.set(1, 0, 0); side.crossVectors(tmp, up).normalize(); up.crossVectors(side, tmp); tmp2.copy(up).multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)); side.crossVectors(tmp, tmp2); M.makeBasis(tmp, tmp2, side).setPosition(pos); hero.matrix.copy(M); hero.matrixWorld.copy(M); };
  const ease = (r) => 1 - Math.exp(-step * r);

  // rings and drops when the fish crosses the surface
  function splash(big) { const isWet = pos.y < 0.05; if (isWet !== wet && !fresh && big) { above.ripple(pos.x, pos.z); setTimeout(() => above.ripple(pos.x - 0.3, pos.z), 160); for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 1.6; blow(tmp.set(pos.x + (Math.random() - 0.5) * 1.6, 0.1, pos.z + (Math.random() - 0.5) * 0.5), 0.012 + Math.random() ** 3 * 0.085, 1, true); bub[nextB].v.set(Math.cos(a) * v - 0.5, 2.2 + Math.random() * 3.6, Math.sin(a) * v); } } wet = isWet; }

  // switches the scene between the two places
  const show = (now) => { shared.uAir.value = now; shared.uSun.value.copy(now === SKY ? SKY_SUN : SUN); above.group.forEach((o) => { o.visible = now === SKY; }); surface.visible = shoal.visible = dust.visible = now === WATERISH; reef.objs.forEach((o) => { o.visible = now === WATERISH; }); };

  function update(dt, target) {
    if (reel >= 0) {
      if (Math.abs(target - (ashore ? 0 : LAST)) > 0.05) { reel = hop = -1; leapT = 2.31; soft.set(pos.x, 0, pos.z); }              // someone scrolled away in the middle of it
      else if (!ashore && place === SKY) { ashore = true; onTop(); chapter = lastChapter = target = 0; }                         // out of the water: this is the first page now
    }
    step += (dt - step) * 0.25; dt = step;                            // even out uneven frames, so motion stays smooth
    time += dt; chapter += (target - chapter) * ease(8); if (Math.abs(target - chapter) < 1e-4) chapter = target;
    const c = clamp(chapter, 0, LAST), dive = clamp((c - lastChapter) / dt, -3, 3); lastChapter = c; frameShot(c);
    // the ride up: one unbroken shot from the last page to the first
    let ride = 0; if (reel >= 0) {
      reel += dt; const a = read(LAST), b = read(0), t = clamp((reel - 0.45) / 3.35); ride = smooth(0.5, 3.8, reel); for (const n of KEYS) shot[n] = lerp(a[n], b[n], ride); shot.y = lerp(a.y, b.y, t * t * (3 - 2 * t)); shot.blur = 0.35;
    }
    veil += (veilTo - veil) * ease(9); cursor.on = Math.max(0, cursor.on - dt / 5); const k = smooth(0, 0.35, cursor.on), calm = reduced ? 0 : 1;
    cursor.sx += (cursor.x * k - cursor.sx) * ease(5); cursor.sy += (cursor.y * k - cursor.sy) * ease(5);

    // ---------- camera ----------
    const az = shot.around + calm * (Math.sin(time * 0.17) * 0.05 + cursor.sx * 0.07), el = shot.lift + calm * (Math.sin(time * 0.13) * 0.02 - cursor.sy * 0.04);
    tmp.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    right.set(Math.cos(az), 0, -Math.sin(az)); top.crossVectors(tmp, right);
    const offset = reel >= 0 ? ride : 1 - smooth(0, 0.8, c); look.set(0, shot.y, 0);           // under water the fish moves within the view; above it the view is placed around the fish
    look.addScaledVector(right, -shot.ax * half(shot.dist) * camera.aspect * offset).addScaledVector(top, -shot.ay * half(shot.dist) * offset);
    camera.position.copy(tmp).multiplyScalar(shot.dist).add(look); camera.lookAt(look); camera.updateMatrixWorld();

    const now = camera.position.y > 0 ? SKY : WATERISH; run = Math.max(0, run - dt / 1.3);
    if (now !== place) {
      if (place < 0) fresh = true; else if (!fresh) { // the fish carries on through the surface with you
        if (now === SKY) run = calm; if (reel < 0) { leapT = 4.2; if (now === SKY) { soft.set(pos.x, 0, pos.z); wet = true; } else { soft.copy(pos); vel.set(0, -1, 0); } } }
      place = now; show(now);
    }
    split = Math.abs(camera.position.y) < LENS && !fresh; uLine.value = split ? 0.5 - (camera.position.y / LENS) * 0.6 : -9;
    wipe = veil;

    // ---------- the water moves past; it holds still in the market and on the ocean floor ----------
    const still = smooth(FLOOR - 0.75, FLOOR - 0.25, c), here = smooth(KELP + 0.05, KELP + 0.5, c) * (1 - smooth(STALL + 0.4, STALL + 0.8, c)), speed = ((reduced ? 0.5 : 1.8) + Math.min(Math.abs(dive) * 2.2, 5) + dart * 2.5 + (reel >= 0 ? 3 : 0)) * (1 - still);
    const at = street(c) + ((tall ? 0 : 3) - 4.5 * Math.sin(shot.around)) / Math.cos(shot.around), open = place === WATERISH && c > KELP + 0.04 && c < FLOOR - 0.06; if (open && !fresh) off += (at - slid) * smooth(0, 0.25, Math.min(c - KELP, FLOOR - c)); slid = at;
    const swim2 = SWIM * smooth(FLOOR + 0.05, LAST - 0.03, c); crabs.forEach((b) => { b.x += swim2 - swum; }); swum = swim2;      // from the crabs the fish swims on along the sand, to where the hook drops in
    if (c > STALL + 0.3 && still > 0) { const want = clearing + swum + PERIOD * Math.round((off - clearing - swum) / PERIOD); if (fresh || still === 1) off = want; else off += (want - off) * ease(3); } else off += speed * (1 - here) * dt;
    { const m = shared.uMk.value; m[0] = at; m[1] = open ? 1 : 0; m[2] = open ? smooth(KELP + 0.15, SHOP - 0.1, c) * (1 - smooth(STALL + 0.1, STALL + 0.8, c)) : 0; market.show(open, place === WATERISH ? smooth(KELP - 0.75, KELP - 0.15, c) * (1 - smooth(SHOP - 0.5, SHOP - 0.05, c)) : 0); }
    setWorld(c, reel >= 0 && !ashore ? smooth(0.15, 0.9, ride) : 0); jellies.show(place === WATERISH || split ? smooth(FLOOR - 0.6, FLOOR - 0.1, c) + 0.85 * smooth(1.6, 2, c) * (1 - smooth(KELP + 0.1, KELP + 0.5, c)) : 0);
    { const t = shared.uTouch.value; tmp.set(cursor.x, cursor.y, 0.5).unproject(camera).sub(camera.position).normalize(); t[0] = tmp.x; t[1] = tmp.y; t[2] = tmp.z; t[3] = k; shared.uSwim.value.copy(pos); }
    shared.uT.value = time % 3600; shared.uOff.value = off % (PERIOD * 40);
    const o = ((off % PERIOD) + PERIOD) % PERIOD; reef.ground.forEach((g, i) => { g.position.x = o + (i - 2) * PERIOD; g.updateMatrixWorld(); });

    // ---------- the fish ----------
    dart = Math.max(0, dart - dt * 1.5); let effort = 0.7, flow = 1;
    prev.copy(pos); drop = clamp(drop + (c > LAST - 0.45 && !fresh ? dt / 1.7 : -dt / 0.5));
    if (reel >= 0) {
      // on the hook the whole way up, held at one spot of the picture; out in the air it slips off and hops back in
      side.copy(head); lure.visible = true; const wiggle = Math.sin(reel * 13);
      if (hop < 0) {
        pos.add(look).sub(lastLook); onPlane(shot.ax + (tall ? 0.08 : -0.04), lerp(shot.ay, SHOTS[0][tall ? "tall" : "at"][1] + 1.55 / half(shot.dist), ride), aim); pos.lerp(aim, ease(lerp(2, 9, smooth(0, 0.8, reel))));
        tmp.set(-0.44 + wiggle * 0.16, 1, 0.12 + Math.cos(reel * 11) * 0.16).normalize(); head.lerp(tmp, ease(7)).normalize(); effort = 1.35; flow = 1.25; roll *= Math.exp(-dt * 3);
        lure.position.lerp(tmp2.copy(pos).addScaledVector(head, 2.16), smooth(0, 0.3, reel)); lure.rotation.set(0, reel * 0.8, wiggle * 0.05);
        if (place === WATERISH) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { onPlane(shot.ax + (Math.random() - 0.5) * 1.5, 0.3 + Math.random() * 0.9, tmp); blow(tmp, 0.012 + Math.random() ** 2 * 0.06, 0.4); bub[nextB].v.y = -5 - Math.random() * 4; }     // bubbles rush past
        if (ashore && reel > 3.95) { hop = 0; freed = 0; hopV.set(tall ? -0.25 : -1.5, 3.1, 0.25); onFree(); }
      } else {
        hop += dt; hopV.y -= 7.2 * dt; pos.addScaledVector(hopV, dt); tmp.set(-3, hopV.y * 0.75, 0.3).normalize(); head.lerp(tmp, ease(5)).normalize(); effort = 1.1; flow = 1;
        if (pos.y < -1.2 && hopV.y < 0) { reel = hop = -1; leapT = 2.31; soft.set(pos.x, 0, pos.z); }
      }
      if (place === SKY) { splash(true); if (pos.y > 0.4 && Math.random() < dt * 90) { tmp.copy(pos).addScaledVector(head, -2.2 + Math.random() * 2.6); blow(tmp, 0.01 + Math.random() * 0.035, 0.7, true); } above.uFish.value = [pos.x, pos.z, 0, 0]; }
    } else if (place === WATERISH) {
      // resting path: a slow S from side to side, or your cursor
      const weave = calm * Math.sin(time * 0.85), wx = shot.ax + calm * (Math.sin(time * 0.29) * 0.09), wy = shot.ay + calm * Math.sin(time * 0.41 + 1) * 0.07;
      const minX = tall ? -0.6 : 0.02, cx = clamp(cursor.x, minX, 0.86), cy = clamp(cursor.y, tall ? 0.05 : -0.72, 0.8), follow = k * (still > 0.5 && c < FLOOR + 0.5 ? 0.35 : 1);
      onPlane(lerp(wx, cx, follow), lerp(wy, cy, follow), aim); aim.addScaledVector(tmp.set(0, 0, 1), Math.sin(time * 0.85 - 0.9) * 0.55 * calm);
      // the hook sinks in from above, bobs on its line, then hangs where your cursor is; the fish comes to look
      lure.visible = drop > 0; if (lure.visible) {
        const y = lerp(shot.ay + 0.04, cy, k), fall = 1 - drop, h = Math.pow(fall, 1.7) * ((1.25 - y) * half(shot.dist) + 0.6) - Math.sin(drop * 9.4) * 0.35 * fall;
        onPlane(lerp(tall ? -0.45 : 0.1, clamp(cursor.x, tall ? -0.8 : -0.05, 0.6), k), y, tmp); tmp.x += Math.sin(time * 1.1) * 0.08; tmp.y += Math.sin(time * 1.7) * 0.06;
        if (drop < 0.03) lineAt.copy(tmp); lineAt.lerp(tmp, ease(6)); lure.position.copy(lineAt); lure.position.y += h; lure.rotation.set(Math.sin(time * 1.3) * 0.12, time * (1.9 + fall * 6), Math.sin(time * 1.1) * 0.16);
        if (fall > 0.15 && Math.random() < dt * 50) blow(tmp2.copy(lure.position), 0.012 + Math.random() ** 2 * 0.05, 0.5);
        aim.lerp(tmp.copy(lineAt).add(tmp2.set(2.75 + Math.sin(time * 1.4) * 0.3, -0.1, 0)), smooth(0.5, 1, drop));
      }
      if (!fresh && c < 1.05) { tmp.copy(look).sub(lastLook).multiplyScalar(0.85); pos.add(tmp); soft.add(tmp); }      // diving in: it leads the way down, never out of the picture
      if (fresh) { pos.copy(aim); vel.set(0, 0, 0); soft.copy(aim); }
      soft.lerp(aim, ease(7 + dart * 14)); vel.addScaledVector(tmp.copy(soft).sub(pos), (6 + dart * 16) * dt).multiplyScalar(Math.exp(-dt * (3.6 + dart * 2))); pos.addScaledVector(vel, dt);
      // always swimming forward, bending toward where it is going
      tmp.set(-2.6, 0, weave * 1.05).addScaledVector(vel, 1.05); tmp.y -= dive * 0.8; tmp.y *= 0.8;
      if (vel.x > 0.6) tmp.addScaledVector(tmp2.copy(camera.position).sub(pos).normalize(), Math.min(vel.x, 3) * 0.9);   // turn around facing you
      tmp.normalize();
      side.copy(head); if (fresh) head.copy(tmp); head.lerp(tmp, ease(3.8)).normalize(); effort = 0.78 + vel.length() * 0.11 + Math.abs(dive) * 0.25 + dart * 0.6;
    } else if (place === SKY) {
      // cruising with its back out of the water, then a big slow leap against the sun; click to make it jump
      if (fresh) { leapT = reduced ? 9 : 0.12; soft.set(0, 0, 0); head.set(-1, 0, 0); wet = false; } leapT += dt; const rest = smooth(0.42, 0.1, c); if (leapT > (reduced ? 1e9 : 8.5)) leapT = 0;
      const span = 2.3, u = leapT / span, flying = u < 1, wander = calm * Math.sin(time * 0.45), wantX = flying ? soft.x : lerp(wander * 1.1, (cursor.sx - shot.ax) * half(shot.dist) * camera.aspect * 0.8, k * (tall ? 0.3 : 1)), wantZ = flying ? 0 : calm * Math.sin(time * 0.7) * 0.9;
      soft.x += clamp(wantX - soft.x, -2.4, 2.4) * ease(1.6); soft.z += (wantZ - soft.z) * ease(1.6); side.copy(head);
      if (flying) { // time slows down near the top of the arc
        const q = clamp(u + 0.085 * Math.sin(u * Math.PI * 2)), X = tall ? 2.1 : 2.9, at = (t, out) => out.set(soft.x + X - t * 2 * X, -1.7 + (tall ? 11.4 : 12.6) * t * (1 - t), soft.z + (t - 0.5) * 0.9); at(q, pos); at(q + 0.02, tmp); tmp.sub(pos).normalize(); head.lerp(tmp, u < 0.05 ? 1 : ease(12)).normalize(); roll += Math.sin(u * Math.PI) * dt * 1.2;
      } else { tmp.set(soft.x - 0.2 * smooth(1, 1.6, u), -0.16 + swell(soft.x, soft.z, time) * 0.8 - (1 - smooth(1, 1.7, u)) * 1.5 - smooth(7.2, 8.4, leapT) * 1.2, soft.z); pos.lerp(tmp, ease(u < 1.05 ? 40 : 5)); tmp.set(-1, Math.sin(time * 1.5) * 0.05 + 0.03, Math.cos(time * 0.7) * 0.28 * calm).normalize(); head.lerp(tmp, ease(3)).normalize(); }
      splash(leapT < span + 0.4);
      if (flying && pos.y > 0.4 && Math.random() < dt * 60) { tmp.copy(pos).addScaledVector(head, -2.4 + Math.random() * 2.4); blow(tmp, 0.01 + Math.random() * 0.03, 0.7, true); }   // water streaming off
      if (!flying && Math.random() < dt * 16) { tmp.copy(pos).addScaledVector(head, 1.7); tmp.y = 0.12; blow(tmp, 0.01 + Math.random() * 0.022, 1.3, true); }
      above.uFish.value = [pos.x, pos.z, smooth(0.7, -0.1, pos.y) * smooth(-1.6, -0.5, pos.y) * rest, Math.atan2(-head.z, -head.x)]; effort = flying ? 1.05 : 0.95; flow = flying ? 0.75 : 1;
      lure.visible = false;
    }
    if (freed >= 0) { freed += dt; lure.visible = place === SKY && freed < 1.8; lure.position.y += dt * (2.5 + freed * 11); lure.position.x += Math.sin(freed * 7) * dt * 0.8; lure.rotation.z = Math.sin(freed * 9) * 0.25; if (freed > 1.8) freed = -1; }   // the empty hook swings away
    lastLook.copy(look); surface.material.depthWrite = reel < 0 && !split;      // on the line, the fish stays visible even as it pokes through the surface
    heroMat.uniforms.uAir.value = reel >= 0 || split ? 2 : place;
    const yaw = clamp((side.z * head.x - side.x * head.z) / dt, -4, 4);
    turn += (clamp(yaw * 0.40, -0.9, 0.9) - turn) * ease(4.5); roll += (clamp(yaw * 0.17, -0.45, 0.45) - roll) * ease(3.5);
    wag += (clamp(effort, 0.3, 1.8) - wag) * ease(4); phase += dt * (1.7 + wag * 3.9) * flow * (reduced ? 0.5 : 1);
    heroMat.uniforms.uPhase.value = phase; heroMat.uniforms.uAmp.value = wag; heroMat.uniforms.uTurn.value = turn; setFish();

    // ---------- neighbours ----------
    if (place === SKY) {
      tmp.set(cursor.x, cursor.y, 0.5).unproject(camera).sub(camera.position).normalize(); const d = -camera.position.y / tmp.y; ripT -= dt;
      if (cursor.on > 0.95 && d > 0 && d < 40 && ripT < 0) { tmp.multiplyScalar(d).add(camera.position); if (tmp.distanceTo(lastAim) > 0.25) { above.ripple(tmp.x, tmp.z); lastAim.copy(tmp); ripT = 0.13; } }
    }
    const below = place === WATERISH || split; stale ||= fresh; if (below) {
      onPlane(cursor.x, cursor.y, tmp2); const touch = cursor.on > 0.6;
      small.forEach((f, i) => {
        const s = f.s, w = time * 0.35 + f.ph; aim.set(s.at[0] + Math.sin(time * 0.16 + f.k * 2) * 2.4, (s.fixed ? 0 : shot.y) + s.at[1] + Math.sin(time * 0.21 + f.k) * 0.5, s.at[2] + Math.cos(time * 0.13 + f.k) * 1.2).add(f.o);
        if (f.k === 1) { aim.y += here * 4.2; aim.z -= here * 5.5; aim.x += here * 4; }      // the pink ones come along and circle above the stalls
        aim.x += Math.sin(w * f.f) * 0.5; aim.y += Math.sin(w * 1.3) * 0.18; aim.z += Math.cos(w * f.f) * 0.4;
        if (!f.p || stale) f.p = aim.clone();
        tmp.copy(aim).sub(f.p).multiplyScalar(1.5); f.v.addScaledVector(tmp, dt).multiplyScalar(Math.exp(-dt * 1.3));
        const flee = (q, r, p) => { tmp.copy(f.p).sub(q); const d = tmp.length(); if (d < r) f.v.addScaledVector(tmp, (p * (1 - d / r) * dt) / Math.max(d, 0.2)); };
        flee(pos, 2.6, 26 + dart * 40);
        if (touch) { // scatter from the cursor's line of sight, near or far
          tmp.copy(tmp2).sub(camera.position).normalize(); const t = aim.copy(f.p).sub(camera.position).dot(tmp); aim.copy(camera.position).addScaledVector(tmp, t); flee(aim, 0.17 * t, 34);
        }
        f.p.addScaledVector(f.v, dt); if (f.p.y > -0.6) f.p.y = -0.6;
        tmp.set(1.6, 0, 0).addScaledVector(f.v, -1).normalize(); const q = f.v.length(); f.ph2 = (f.ph2 || f.ph) + dt * (7 + q * 3.5);
        up.set(0, 1, 0); side.crossVectors(tmp, up).normalize(); up.crossVectors(side, tmp);
        M.makeBasis(tmp.multiplyScalar(f.z), up.multiplyScalar(f.z), side.multiplyScalar(f.z)).setPosition(f.p); shoal.setMatrixAt(i, M); swim.array[i * 3] = f.ph2;
      });
      shoal.instanceMatrix.needsUpdate = true; swim.needsUpdate = true;
    } stale = !below;

    // ---------- two crabs are waiting with their cards, the third walks in ----------
    const crabby = place === WATERISH && c > STALL + 0.55, blobs = shared.uBlob.value; hover = -1;
    crabs.forEach((b, i) => {
      const z = tall ? [1.5, 0.1, 1.7][i] : [1.9, -0.5, 2.2][i], wide = half(shot.dist - z) * camera.aspect, home = look.x + (tall ? [-0.60, 0.02, 0.60] : [0.02, 0.36, 0.71])[i] * wide + Math.sin(time * 0.35 + i * 2) * 0.08, away = look.x + wide + 1.8;
      b.mesh.visible = crabby; if (!crabby) { b.x = i < 2 ? home : away; blobs[i * 4 + 3] = 0; return; }
      const goal = (i === 2 && c < FLOOR - 0.12 ? away : home) + swum; if (fresh) b.x = (i < 2 ? home : away) + swum; if (i === 2 && b.x > away + swum + 2) b.x = away + swum;
      const d = goal - b.x, v = clamp(d * 1.5, -2.3, 2.3); b.x += v * dt;
      const s = tall ? 0.62 : 1.0, y = height(b.x - off, z), busy = clamp(Math.abs(v), 0, 1); b.mesh.position.set(b.x, y, z); b.mesh.scale.set(s, s, s); b.mesh.rotation.set(0, clamp((camera.position.x - b.x) * 0.07, -0.4, 0.4) + Math.sin(time * 0.5 + i) * 0.05, (height(b.x + 0.5 - off, z) - height(b.x - 0.5 - off, z)) * 0.8);
      blobs.set([b.x, z, 1.05 * s, 0.75], i * 4);
      // the answer rises from behind the question, comes around to the front, and the page takes over from there
      b.pull = clamp(b.pull + (picked === i ? dt : -dt) / (reduced ? 0.01 : 0.62)); const q = b.pull, rise = smooth(0, 0.55, q) - smooth(0.62, 1, q), front = smooth(0.5, 0.68, q); b.answer.visible = q > 0 && q < 1; b.answer.position.set(Math.sin(q * Math.PI) * 0.12, CARD.y + rise * CARD.h * 0.98, 0.30 + front * 0.2); b.answer.rotation.z = Math.sin(q * Math.PI) * -0.10; b.u.uPull.value = Math.sin(clamp(q / 0.7) * Math.PI);
      b.paper.rotation.z = Math.sin(time * 1.4 + i * 2) * 0.025 + busy * Math.sin(b.u.uStep.value) * 0.05; b.paper.position.y = CARD.y + Math.sin(b.u.uStep.value * 2) * 0.025 * busy;
      tmp.set(b.x, y + 1.15 * s, z + 0.37 * s); const far = tmp.distanceTo(camera.position), hy = s / half(far); tmp.project(camera); b.sx = tmp.x; b.sy = tmp.y; tmp.set(b.x, y + (CARD.y + 0.05) * s, z + 0.37 * s).project(camera); b.lx = tmp.x; b.ly = tmp.y; b.wide = (CARD.w * hy) / camera.aspect;
      const near = cursor.on > 0.2 && Math.abs(cursor.x - b.sx) * camera.aspect < hy * 0.9 && Math.abs(cursor.y - b.sy) < hy * 1.08; if (near) hover = i;
      b.u.uStep.value += Math.abs(v) * dt * 7 + dt * 0.3; b.u.uWalk.value += (busy - b.u.uWalk.value) * ease(6); b.wave += ((near || picked === i ? 1 : 0) - b.wave) * ease(8); b.u.uWave.value = b.wave; b.u.uGlow.value = b.wave;
    });
    // ---------- the red crab: meets the fish on the reef, then walks along the market with it ----------
    { const m = pal.mesh, shop = c > KELP + 0.5, ps = tall ? (shop ? 0.6 : 0.45) : shop ? 0.85 : 1.15, z = shop ? -1.5 : tall ? -10.5 : -5, d = shot.dist - z, wide = half(d) * camera.aspect, wave = 0.5 + 0.5 * Math.sin(time * 0.8); let walk = 0; m.visible = false;
      if (place === WATERISH && ((c > 2.25 && c < KELP - 0.3) || (open && c > SHOP - 0.5))) {
        const q = clamp(c, SHOP, STALL) - SHOP, i = Math.min(q | 0, 4), t = smooth(0.15, 0.85, q - i), perch = lerp(PERCH[i] - i * GAP, PERCH[i + 1] - (i + 1) * GAP, t), up2 = smooth(0.12, 0, t) + smooth(0.88, 1, t), x = shop ? at + perch : look.x + lerp(1.5, 0.42, smooth(2.35, 2.95, c)) * wide, y = shop ? SAND + 0.92 * up2 : height(x - off, z);
        palAt.set(x, y, z); if (tall && !shop) palAt.copy(pos).add(tmp2.set(0.1 + (1 - smooth(2.35, 2.95, c)) * 7, 0.62, 0.32));   // on phones the words cover the sand, so it rides on the fish's back
        m.position.copy(palAt); m.visible = true; walk = shop ? clamp(1 - up2) : tall ? 0.2 : 1; m.rotation.set(0, az * 0.8 + 0.25 * walk, shop ? 0 : (height(x + 0.4 - off, z) - height(x - 0.4 - off, z)) * 0.8); if (shop || !tall) blobs.set([x, z, 1.05 * ps, 0.75], 0);
      }
      m.scale.set(ps, ps, ps); pal.wave += (wave - pal.wave) * ease(5); pal.u.uWave.value = pal.wave; pal.u.uWalk.value += (walk - pal.u.uWalk.value) * ease(6); pal.u.uStep.value += dt * (0.4 + walk * 9); }
    // ---------- the octopus: watches your cursor, or the fish when you are away ----------
    { const g = helper.group, P = tall ? OCTO.tall : OCTO.wide; g.visible = open && c > STALL - 0.95 && c < FLOOR - 0.06; onOcto = false;
      if (g.visible) {
        g.position.set(at - (STALL - SHOP) * GAP + P.x, SAND + P.y, P.z); g.scale.setScalar(P.size); octoAt.copy(g.position); octoAt.y += 1.25 * P.size; const h = P.size * 1.25; tmp.copy(octoAt).project(camera); const far = camera.position.distanceTo(octoAt), sx = tmp.x, sy = tmp.y;
        const wide = h / (half(far) * camera.aspect), high = h / half(far); onOcto = Math.abs(cursor.x - sx) < wide && Math.abs(cursor.y - sy) < high && Math.abs(c - STALL) < 0.3;
        tmp.copy(pos).sub(octoAt); eyes.x = clamp(lerp(tmp.x / 5, (cursor.x - sx) / (wide * 2), k), -1, 1); eyes.y = clamp(lerp(tmp.y / 4, (cursor.y - sy) / (high * 1.6), k), -1, 1);
        helper.inkSize.value = (renderer.domElement.height * P.size) / Math.tan((camera.fov * Math.PI) / 360); helper.update(time, reduced ? dt * 0.5 : dt, eyes);
      } }
    // ---------- the whale, the ship and the chest ----------
    whale.update(dt * (reduced ? 0.5 : 1), place === WATERISH || split ? smooth(0.55, 0.95, c) * (1 - smooth(1.5, 2, c)) * (reel >= 0 ? 0 : 1) : 0, camera);
    { const near = place === WATERISH && c > FLOOR - 0.35, P = tall ? LOST.tall : LOST.wide; wreck.group.visible = near || (reel >= 0 && place === WATERISH); onChest = false;
      if (wreck.group.visible) {
        const put = (g, [x, z, s], sink) => { const r = x - SWIM - clearing; let wx = r + off; wx -= PERIOD * Math.round(wx / PERIOD); g.position.set(wx, height(((r % PERIOD) + PERIOD) % PERIOD, z) + sink, z); g.scale.setScalar(s); };
        put(wreck.ship, P.ship, 1.0); wreck.ship.rotation.set(0.24, -0.62, 0.10); put(wreck.chest.g, P.chest, 0); wreck.chest.g.position.y = tall ? -19.55 : -20.75; chestAt.copy(wreck.chest.g.position); chestAt.y += 0.5; wreck.chest.update(dt, c > LAST - 0.25 || reel >= 0);
        tmp.copy(chestAt).project(camera); const h = 1.0 / half(camera.position.distanceTo(chestAt)); onChest = c > LAST - 0.3 && reel < 0 && Math.abs(cursor.y - tmp.y) < h && Math.abs(cursor.x - tmp.x) < h * 1.2 / camera.aspect;
      } }
    // goods lean out toward the cursor
    if (open) { tmp.set(cursor.sx, cursor.sy, 0.5).unproject(camera).sub(camera.position).normalize(); const d = (market.shelf - camera.position.z) / tmp.z; market.uPick.value.copy(tmp.multiplyScalar(d).add(camera.position)); if (!(k * calm > 0.3)) market.uPick.value.y = -99; }
    { const y = lerp(height(pos.x - off, pos.z), SAND, here), up2 = pos.y - y; blobs.set([pos.x + 0.54 * up2, pos.z - 0.41 * up2, 1.5 + up2 * 0.12, place === WATERISH ? 0.6 * smooth(9, 2, up2) : 0], 12); }

    // ---------- bubbles under water, drops above it ----------
    if (place === WATERISH) {
      onPlane(cursor.x, cursor.y, aim); const moved = aim.distanceTo(lastAim);
      if (cursor.on > 0.9 && moved > 0.12 && !fresh) { const n = Math.min(3, Math.ceil(moved * 2)); for (let i = 0; i < n; i++) blow(tmp.copy(lastAim).lerp(aim, Math.random()), 0.012 + Math.random() ** 2 * 0.05, 0.5); }
      lastAim.copy(aim);
      if (Math.random() < dt * (0.5 + dart * 26)) { tmp.copy(pos).addScaledVector(head, 2.0); tmp.y -= 0.15; blow(tmp, 0.012 + Math.random() * 0.04, 0.6); }
    }
    bub.forEach((b, i) => {
      b.t += dt; const live = b.t < b.life && (b.drop ? b.p.y > -0.2 : b.p.y < -0.1);
      if (live && b.drop) { b.v.y -= 7 * dt; b.p.addScaledVector(b.v, dt); }
      else if (live) { b.v.y += (1.5 - b.v.y) * dt * 1.6; b.v.x += (speed * 0.35 - b.v.x) * dt; b.v.z *= Math.exp(-dt * 2); b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.t * 7 + i) * dt * 0.18; }
      const g = live && b.drop === (place !== WATERISH) ? b.r * smooth(0, 0.12, b.t) * smooth(b.life, b.life - 0.25, b.t) : 0; bP.array.set([b.p.x, b.p.y, b.p.z, g], i * 4);
    });
    bP.needsUpdate = true;

    lens.uFocus.value = place === SKY ? shot.dist : camera.position.distanceTo(pos); if (Math.abs(c - STALL) < 0.5) lens.uFocus.value = camera.position.distanceTo(octoAt); if (c > FLOOR - 0.5 && c < FLOOR + 0.5) lens.uFocus.value = shot.dist - 0.8; lens.uBlur.value = shot.blur;
    const O = pOut.uniforms; O.uCur.value.set(cursor.on > 0.1 ? cursor.x * 0.5 + 0.5 : -9, cursor.y * 0.5 + 0.5); O.uRun.value = run * run; O.uShaft.value = below ? 1 - 0.55 * shared.uMk.value[2] : 0; O.uDry.value = place === WATERISH ? 0 : 1; O.uOcc.value = below ? 1 : 0; O.uWipe.value = clamp((wipe - 0.08) / 0.92); fresh = false;
  }

  // one view of one place. y: how high the camera looks from; the fish and the hook move with it, so they line up in both worlds
  function view(now, y, target) {
    const d = y - camera.position.y, e = hero.matrix.elements, w = hero.matrixWorld.elements, lift = (d) => { camera.position.y += d; e[13] += d; w[13] += d; lure.position.y += d; camera.updateMatrixWorld(); };
    lift(d); if (now === WATERISH) reef.cull(camera, shared.uOff.value, shared.uMk.value[1] ? shared.uMk.value[0] : null);
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
    if (now === WATERISH) { pShaft.uniforms.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); pShaft.uniforms.uSeed.value = (time * 7.13) % 1; pass(pShaft, shafts); blur(shafts, far2, 0.8); }
    lift(-d);
  }
  let from = main; const source = (t) => { if (t === from) return; from = t; for (const m of [pFar, pGlow, pOut]) m.uniforms.tA.value = t.texture; for (const m of [pFar, pShade, pOut]) m.uniforms.tD.value = t.depthTexture; };
  function draw() {
    const y = camera.position.y;
    if (split) { // half in, half out: draw both worlds and join them at the waterline
      show(SKY); view(SKY, Math.max(y, 0.45), air); show(WATERISH); view(WATERISH, Math.min(y, -0.3), main); show(place); pass(pBoth, both);
    } else view(place, y, main);
    source(split ? both : main);
    if (place !== SKY || split) { pass(pShade, shade1); pass(pSoft, shade2); }
    pass(pFar, far1); blur(far1, far2, 1.5); blur(far1, far2, 1);
    pass(pGlow, glow1); blur(glow1, glow2, 1); blur(glow1, glow2, 2);
    pass(pOut, null);
  }

  resize();
  // get everything onto the graphics card before the page shows, so no place stutters the first time you reach it
  { const was = []; scene.traverse((o) => { was.push([o, o.visible]); o.visible = true; }); camera.updateMatrixWorld(); renderer.setRenderTarget(main); renderer.render(scene, camera); was.forEach(([o, v]) => { o.visible = v; }); for (const [m, t] of [[pBoth, both], [pShade, shade1], [pSoft, shade2], [pFar, far1], [pGlow, glow1], [pShaft, shafts]]) pass(m, t); blur(far1, far2, 1); }
  return {
    resize,
    frame(dt, target) {
      // if the device can't keep up, lower the resolution a step, but only while the page rests (changing it takes a moment). If that doesn't help, stop trying.
      if (++frames > 40 && dt > 0 && dt < 0.2) {
        slow = slow ? slow * 0.95 + dt * 0.05 : dt; const rest = Math.abs(target - chapter) < 0.001 && reel < 0;
        if (!settled && frames > 90 && rest && slow > (light ? 1 / 46 : 1 / 40) && quality > 0.5) { if (before && slow > before * 0.93) settled = true; else { before = slow; quality = Math.max(0.5, quality * 0.82); frames = 41; try { sessionStorage.setItem("v5-quality", quality.toFixed(2)); } catch { /* fine */ } resize(); } }
      }
      update(Math.min(dt, 0.05), target); draw();
    },
    point(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; },
    burst(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; dart = 1; if (place === SKY && leapT > 2.6 && !reduced) leapT = 0; if (place === WATERISH) { onPlane(x, y, aim); for (let i = 0; i < 26; i++) blow(aim, 0.015 + Math.random() ** 2 * 0.1, 3.2); } },
    // the octopus: is the cursor on it, and what it does when tapped
    octoAt: () => onOcto,
    chestAt: () => onChest,
    pokeChest() { wreck.chest.burst(); },
    skill(i, info) { helper.show(i, info); },
    skillNow: () => helper.now(),
    pokeOcto() { helper.poke(); for (let i = 0; i < 14; i++) blow(aim.copy(octoAt).add(tmp.set((Math.random() - 0.5) * 2, 1, 1.4)), 0.02 + Math.random() ** 2 * 0.1, 1.6); },
    // foam covers the screen while the page jumps far away
    veil(on) { veilTo = on ? 1 : 0; },
    jump(to) { chapter = lastChapter = to; fresh = true; reel = hop = freed = -1; },
    // the fish bites and the line pulls it up. top() runs as it leaves the water, free() when it slips off the hook
    ride(top, free) { reel = 0; hop = freed = -1; ashore = false; onTop = top; onFree = free; lastLook.copy(look); },
    // the crabs: where they hold their cards, which one is under the cursor, which story is open
    crabs: () => (place === WATERISH && chapter > FLOOR - 0.4 && chapter < FLOOR + 0.3 ? crabs.map((b) => [b.lx, b.ly, b.wide]) : null),
    crabAt: () => hover,
    pick(i) { picked = i; },
  };
}
