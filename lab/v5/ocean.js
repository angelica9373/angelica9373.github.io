// ============================================================
// The ocean scene: water, light, the fish, its neighbours, the
// camera, and the lens effects. main.js tells it where you are
// in the page (chapter) and where the cursor is.
// ============================================================
import * as T from "./vendor/three.js";
import { PERIOD, SUN, shared, WATER, causticTexture, noiseTexture, slopeTexture, clamp, lerp, smooth, rng } from "./kit.js";
import { heroGeometry, smallGeometry, fishMaterial } from "./fish.js";
import { buildReef } from "./reef.js";

// ---------- camera shots: one per chapter, blended by scroll ----------
// y: how deep the fish swims. dist/around/lift: camera distance, angle around
// the fish (negative = in front, positive = behind) and height.
// at / tall: where the fish rests on wide and tall screens (-1 to 1).
const SHOTS = [
  { y: -5.2, dist: 7.4, around: -0.42, lift: -0.10, at: [0.40, 0.02], tall: [-0.04, 0.36], blur: 0.6 },
  { y: -10.5, dist: 8.6, around: 0.55, lift: 0.12, at: [0.36, 0.08], tall: [-0.10, 0.54], blur: 0.8 },
  { y: -17.2, dist: 8.8, around: 0.24, lift: 0.15, at: [0.32, 0.12], tall: [-0.10, 0.42], blur: 0.3 },
];

const QUAD = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

export function createOcean(canvas, { light, reduced }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.autoClear = false;
  shared.uCaus.value = causticTexture(); shared.uNoise.value = noiseTexture(); shared.uSlope.value = slopeTexture(shared.uNoise.value);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, 0.1, 160);
  const add = (geo, mat, opts = {}) => { const m = new T.Mesh(geo, mat); m.frustumCulled = false; Object.assign(m, opts); scene.add(m); return m; };
  const mat = (o) => new T.ShaderMaterial({ ...o, uniforms: { ...shared, ...o.uniforms } });

  // ---------- open water behind everything ----------
  add(new T.PlaneGeometry(2, 2), mat({
    depthWrite: false, depthTest: false, uniforms: { uInv: { value: new T.Matrix4() } },
    vertexShader: `varying vec3 vD; uniform mat4 uInv; void main() { vec4 p = uInv * vec4(position.xy, 1., 1.); vD = p.xyz / p.w - cameraPosition; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vD; void main() { gl_FragColor = vec4(waterColor(normalize(vD), cameraPosition.y), 1.); }`,
  }), { renderOrder: -10, onBeforeRender(r, s, c) { this.material.uniforms.uInv.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); } });

  // ---------- the surface, seen from below ----------
  const surface = add(new T.PlaneGeometry(260, 260).rotateX(Math.PI / 2), mat({
    side: T.DoubleSide,
    vertexShader: `varying vec3 vP; void main() { vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP;
      float h(vec2 p) { return texture2D(uNoise, p * .013 + uT * vec2(.010, .006)).r * 1.6 + texture2D(uNoise, p.yx * .031 - uT * vec2(.013, .017)).g * .8 + texture2D(uNoise, p * .085 + uT * vec2(-.02, .024)).r * .28; }
      void main() {
        vec2 q = vP.xz - vec2(uOff, 0.); float e = .22, a = h(q);
        vec3 n = normalize(vec3((a - h(q + vec2(e, 0.))) / e, 1.4, (a - h(q + vec2(0., e))) / e));
        vec3 v = normalize(vP - cameraPosition); float c = dot(v, n);
        // looking up through the bright window, or seeing the deep reflected
        float win = smoothstep(.52, .74, c); vec3 r = reflect(v, -n);
        vec3 sky = vec3(.42, .86, .92) + vec3(1.6, 1.5, 1.1) * pow(max(dot(normalize(v + (n - vec3(0., 1., 0.)) * .55), uSun), 0.), 60.);
        vec3 col = mix(waterColor(normalize(vec3(r.x, -abs(r.y), r.z)), cameraPosition.y) * 1.25, sky, win);
        col += vec3(.5, .9, .85) * pow(clamp(a - 1.28, 0., 1.), 2.) * 3.;
        float d = length(vP - cameraPosition);
        gl_FragColor = vec4(mix(waterColor(v, cameraPosition.y), col, exp(-pow(d * .026, 1.4))), 1.);
      }`,
  }), { renderOrder: -5 });

  // ---------- reef ----------
  const reef = buildReef(light); reef.objs.forEach((o) => scene.add(o));

  // ---------- the hero ----------
  const heroMat = fishMaterial(false), hero = add(heroGeometry(), heroMat); hero.matrixAutoUpdate = false;
  const pos = new T.Vector3(0, -5, 0), vel = new T.Vector3(), head = new T.Vector3(-1, 0, 0);
  let phase = 0, turn = 0, roll = 0, dart = 0;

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
      vec3 c = mix(vec3(.30, .80, .88), vec3(.85, 1., 1.), rim) + hi * 1.6; float a = (rim * .62 + hi + lo * .5 + .07) * smoothstep(1., .93, r);
      gl_FragColor = vec4(inWater(c, vP), min(a, 1.)); }`,
  });
  const bubbles = new T.Points(bGeo, bubMat); bubbles.frustumCulled = false; bubbles.renderOrder = 6; scene.add(bubbles);
  const blow = (p, r, push) => { const b = bub[nextB = (nextB + 1) % NB]; b.p.copy(p); b.v.set((Math.random() - 0.5) * push, Math.random() * push * 0.6, (Math.random() - 0.5) * push); b.r = r; b.t = 0; b.life = 1.6 + Math.random() * 2.2; };

  // ---------- lens: light shafts, soft focus, glow, colour ----------
  const cam2 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(); quad.frustumCulled = false; qs.add(quad);
  const rt = (o = {}) => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, ...o });
  const main = rt({ depthBuffer: true, samples: light ? 2 : 4 }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
  const far1 = rt(), far2 = rt(), glow1 = rt(), glow2 = rt(), shafts = rt();
  const post = (frag, uniforms) => new T.ShaderMaterial({ vertexShader: QUAD, fragmentShader: `precision highp float; varying vec2 vUv; ${frag}`, uniforms, depthTest: false, depthWrite: false });
  const lens = { uFocus: { value: 8 }, uBlur: { value: 1 } }, tex = (t) => ({ value: t.texture });
  const DEPTH = `uniform sampler2D tD; uniform float uFocus, uBlur; float dist(vec2 u) { float z = texture2D(tD, u).r * 2. - 1.; return 2. * .1 * 160. / (160.1 - z * 159.9); }
    float coc(float d) { return clamp(max(smoothstep(uFocus + 3., uFocus + 24., d), smoothstep(uFocus - 2.2, uFocus * .25, d)), 0., 1.) * uBlur; }`;
  const pFar = post(`uniform sampler2D tA; uniform vec2 uTx; ${DEPTH} void main() { vec4 s = vec4(0.); for (int i = 0; i < 4; i++) { vec2 u = vUv + uTx * (vec2(i & 1, i >> 1) * 2. - 1.); float w = coc(dist(u)) + .002; s += vec4(min(texture2D(tA, u).rgb, vec3(6.)) * w, w); } gl_FragColor = s * .25; }`, { tA: tex(main), tD: { value: main.depthTexture }, uTx: { value: new T.Vector2() }, ...lens });
  const pBlur = post(`uniform sampler2D tA; uniform vec2 uTx; void main() { vec4 s = texture2D(tA, vUv) * .204; s += (texture2D(tA, vUv + uTx * 1.4) + texture2D(tA, vUv - uTx * 1.4)) * .304; s += (texture2D(tA, vUv + uTx * 3.3) + texture2D(tA, vUv - uTx * 3.3)) * .094; gl_FragColor = s; }`, { tA: { value: null }, uTx: { value: new T.Vector2() } });
  const pGlow = post(`uniform sampler2D tA; void main() { vec3 c = min(texture2D(tA, vUv).rgb, vec3(4.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.75, 1.7, l), 1.); }`, { tA: tex(main) });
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
  const pOut = post(`uniform sampler2D tA, tF, tG, tS; uniform float uT, uAsp; uniform vec2 uCur; ${DEPTH}
    vec3 film(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
    void main() {
      vec3 c = texture2D(tA, vUv).rgb; vec4 f = texture2D(tF, vUv); c = mix(c, f.rgb / max(f.a, 1e-4), smoothstep(.02, .75, coc(dist(vUv))));
      c += texture2D(tS, vUv).rgb + texture2D(tG, vUv).rgb * .55;
      vec2 q = (vUv - uCur) * vec2(uAsp, 1.); c *= 1. + .22 * exp(-dot(q, q) * 26.);        // the water brightens around your cursor
      c = film(c * 1.2); float l = dot(c, vec3(.2, .7, .1)); c = mix(vec3(l), c, 1.16);
      vec2 v = vUv - .5; c *= 1. - dot(v, v) * .55;
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)) + uT)) - .5) / 160.;
      gl_FragColor = vec4(c, 1.);
    }`, { tA: tex(main), tF: tex(far1), tG: tex(glow1), tS: tex(shafts), tD: { value: main.depthTexture }, uT: shared.uT, uAsp: { value: 1 }, uCur: { value: new T.Vector2(-9, -9) }, ...lens });
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, cam2); };
  const blur = (a, b, k) => { for (const [s, d, x, y] of [[a, b, k, 0], [b, a, 0, k]]) { pBlur.uniforms.tA.value = s.texture; pBlur.uniforms.uTx.value.set(x / s.width, y / s.height); pass(pBlur, d); } };

  // ---------- size and quality ----------
  let W = 1, H = 1, quality = 1, tall = false;
  const cap = light ? 1.5 : 1.75;
  function resize() {
    W = innerWidth; H = canvas.clientHeight || innerHeight; tall = W / H < 0.85;
    const pr = Math.min(devicePixelRatio || 1, cap) * quality; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    const w = Math.max(2, Math.round(W * pr)), h = Math.max(2, Math.round(H * pr)), q = (t, k) => t.setSize(Math.ceil(w / k), Math.ceil(h / k));
    main.setSize(w, h); q(far1, 3); q(far2, 3); q(glow1, 6); q(glow2, 6); q(shafts, light ? 4 : 3);
    pFar.uniforms.uTx.value.set(0.9 / w, 0.9 / h); pOut.uniforms.uAsp.value = W / H;
    camera.aspect = W / H; camera.fov = tall ? 52 : 42; camera.updateProjectionMatrix();
    speckMat.uniforms.uPx.value = pr * H / 900; bubMat.uniforms.uPx.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  // ---------- state ----------
  const cursor = { x: 0, y: 0, on: 0, seen: false }, look = new T.Vector3(), tmp = new T.Vector3(), tmp2 = new T.Vector3(), side = new T.Vector3(), up = new T.Vector3(), M = new T.Matrix4(), aim = new T.Vector3(), lastAim = new T.Vector3();
  let chapter = 0, time = 0, off = 0, lastChapter = 0, frames = 0, slow = 0, wag = 0;
  const shot = {};
  const blend = (c) => { const i = Math.min(SHOTS.length - 2, Math.floor(c)), t = smooth(0, 1, c - i), a = SHOTS[i], b = SHOTS[i + 1]; for (const k of ["y", "dist", "around", "lift", "blur"]) shot[k] = lerp(a[k], b[k], t); const A = tall ? a.tall : a.at, B = tall ? b.tall : b.at; shot.ax = lerp(A[0], B[0], t); shot.ay = lerp(A[1], B[1], t); if (tall) shot.dist *= 1.4; };
  // the point under a screen position, on a plane through the fish that faces the camera
  const onPlane = (x, y, out) => { const h = Math.tan((camera.fov * Math.PI) / 360) * shot.dist, e = camera.matrixWorld.elements; out.set(e[0], e[1], e[2]).multiplyScalar(x * h * camera.aspect); tmp2.set(e[4], e[5], e[6]).multiplyScalar(y * h); return out.add(tmp2).add(look); };

  function update(dt, target) {
    time += dt; chapter += (target - chapter) * (1 - Math.exp(-dt * 4)); blend(clamp(chapter, 0, SHOTS.length - 1));
    const dive = (chapter - lastChapter) / Math.max(dt, 1e-3); lastChapter = chapter;
    const speed = (reduced ? 0.5 : 1.7) + Math.min(Math.abs(dive) * 5, 6) + dart * 2.5; off += speed * dt;
    shared.uT.value = time % 3600; shared.uOff.value = off % (PERIOD * 40);
    const o = off % PERIOD; reef.ground.forEach((g, i) => { g.position.x = o + (i - 2) * PERIOD; g.updateMatrixWorld(); });

    // camera orbits the resting point; the cursor nudges it for depth
    cursor.on = Math.max(0, cursor.on - dt / 5);
    const calm = reduced ? 0 : 1, az = shot.around + calm * (Math.sin(time * 0.17) * 0.05 + cursor.x * 0.07 * Math.min(1, cursor.on * 2)), el = shot.lift + calm * (Math.sin(time * 0.13) * 0.02 - cursor.y * 0.04 * Math.min(1, cursor.on * 2));
    look.set(0, shot.y, 0);
    tmp.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(shot.dist).add(look);
    if (time <= dt) camera.position.copy(tmp); else camera.position.lerp(tmp, 1 - Math.exp(-dt * 6));
    camera.lookAt(look); camera.updateMatrixWorld();

    // where the fish wants to be: its resting spot, or your cursor
    const wx = shot.ax + calm * (Math.sin(time * 0.31) * 0.07 + Math.sin(time * 0.73) * 0.02), wy = shot.ay + calm * (Math.sin(time * 0.43 + 1) * 0.06);
    const k = smooth(0, 0.35, cursor.on), minX = tall ? -0.6 : -0.02, cx = clamp(cursor.x, minX, 0.86), cy = clamp(cursor.y, tall ? 0.0 : -0.72, 0.8);
    onPlane(lerp(wx, cx, k), lerp(wy, cy, k), aim);
    if (time <= dt) { pos.copy(aim); vel.set(0, 0, 0); }
    const stiff = 5 + dart * 14;
    vel.addScaledVector(tmp.copy(aim).sub(pos), stiff * dt).multiplyScalar(Math.exp(-dt * (3.4 + dart * 2))); pos.addScaledVector(vel, dt);
    // heading: always swimming forward, bending toward where it is going
    tmp.set(-2.5, 0, 0).addScaledVector(vel, 1.15); tmp.y -= dive * 1.1; tmp.y *= 0.8;
    if (vel.x > 0.6) tmp.addScaledVector(tmp2.copy(camera.position).sub(pos).normalize(), Math.min(vel.x, 3) * 0.9); // turn around facing you
    tmp.normalize(); side.copy(head); head.lerp(tmp, 1 - Math.exp(-dt * 4.2)).normalize();
    const yaw = (side.z * head.x - side.x * head.z) / Math.max(dt, 1e-3);
    turn += (clamp(yaw * 0.42, -0.9, 0.9) - turn) * (1 - Math.exp(-dt * 5)); roll += (clamp(yaw * 0.16, -0.45, 0.45) - roll) * (1 - Math.exp(-dt * 4));
    dart = Math.max(0, dart - dt * 1.5);
    const effort = clamp(0.62 + vel.length() * 0.13 + Math.abs(dive) * 0.8 + dart * 0.6, 0.6, 1.7); wag += (effort - wag) * (1 - Math.exp(-dt * 5)); phase += dt * (2.2 + wag * 4.6) * (reduced ? 0.5 : 1);
    heroMat.uniforms.uPhase.value = phase; heroMat.uniforms.uAmp.value = wag; heroMat.uniforms.uTurn.value = turn;
    tmp.copy(head).negate(); up.set(0, 1, 0); side.crossVectors(tmp, up).normalize(); up.crossVectors(side, tmp);
    tmp2.copy(up).multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)); side.crossVectors(tmp, tmp2);
    M.makeBasis(tmp, tmp2, side).setPosition(pos); hero.matrix.copy(M); hero.matrixWorld.copy(M);

    // small fish
    onPlane(cursor.x, cursor.y, tmp2); const touch = cursor.on > 0.6;
    small.forEach((f, i) => {
      const s = f.s, w = time * 0.35 + f.ph; aim.set(s.at[0] + Math.sin(time * 0.16 + f.k * 2) * 2.4, (s.fixed ? 0 : shot.y) + s.at[1] + Math.sin(time * 0.21 + f.k) * 0.5, s.at[2] + Math.cos(time * 0.13 + f.k) * 1.2).add(f.o);
      aim.x += Math.sin(w * f.f) * 0.5; aim.y += Math.sin(w * 1.3) * 0.18; aim.z += Math.cos(w * f.f) * 0.4;
      if (!f.p) f.p = aim.clone();
      tmp.copy(aim).sub(f.p).multiplyScalar(1.5); f.v.addScaledVector(tmp, dt).multiplyScalar(Math.exp(-dt * 1.3));
      const flee = (c, r, p) => { tmp.copy(f.p).sub(c); const d = tmp.length(); if (d < r) f.v.addScaledVector(tmp, (p * (1 - d / r) * dt) / Math.max(d, 0.2)); };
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

    // bubbles
    onPlane(cursor.x, cursor.y, aim); const moved = aim.distanceTo(lastAim);
    if (cursor.on > 0.9 && moved > 0.12 && time > 0.2) { const n = Math.min(3, Math.ceil(moved * 2)); for (let i = 0; i < n; i++) blow(tmp.copy(lastAim).lerp(aim, Math.random()), 0.012 + Math.random() ** 2 * 0.05, 0.5); }
    lastAim.copy(aim);
    if (Math.random() < dt * (0.5 + dart * 26)) { tmp.copy(pos).addScaledVector(head, 2.0); tmp.y -= 0.15; blow(tmp, 0.012 + Math.random() * 0.03, 0.4); }
    bub.forEach((b, i) => {
      b.t += dt; const live = b.t < b.life && b.p.y < -0.1;
      if (live) { b.v.y += (1.5 - b.v.y) * dt * 1.6; b.v.x += (speed * 0.35 - b.v.x) * dt; b.v.z *= Math.exp(-dt * 2); b.p.addScaledVector(b.v, dt); b.p.x += Math.sin(b.t * 7 + i) * dt * 0.18; }
      const g = live ? b.r * smooth(0, 0.12, b.t) * smooth(b.life, b.life - 0.25, b.t) : 0; bP.array.set([b.p.x, b.p.y, b.p.z, g], i * 4);
    });
    bP.needsUpdate = true;

    lens.uFocus.value = camera.position.distanceTo(pos); lens.uBlur.value = shot.blur;
    pOut.uniforms.uCur.value.set(cursor.on > 0.1 ? cursor.x * 0.5 + 0.5 : -9, cursor.y * 0.5 + 0.5);
  }

  function draw() {
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    pShaft.uniforms.uInv.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); pShaft.uniforms.uSeed.value = (time * 7.13) % 1;
    pass(pFar, far1); blur(far1, far2, 1.5); blur(far1, far2, 1);
    pass(pGlow, glow1); blur(glow1, glow2, 1); blur(glow1, glow2, 2);
    pass(pShaft, shafts); blur(shafts, far2, 0.8);
    pass(pOut, null);
  }

  resize();
  return {
    resize,
    frame(dt, target) {
      // if the device can't keep up, lower the resolution a step
      if (++frames > 40 && dt > 0) { slow = slow * 0.95 + dt * 0.05; if (frames % 60 === 0 && slow > 1 / 38 && quality > 0.5) { quality *= 0.82; resize(); } }
      update(Math.min(dt, 0.05), target); draw();
    },
    point(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; },
    burst(x, y) { cursor.x = x; cursor.y = y; cursor.on = 1; dart = 1; onPlane(x, y, aim); for (let i = 0; i < 26; i++) blow(aim, 0.015 + Math.random() ** 2 * 0.1, 3.2); },
  };
}
