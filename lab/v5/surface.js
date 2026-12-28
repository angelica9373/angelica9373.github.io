// ============================================================
// Above the water: golden sky, open sea, and the sea otter that
// peeks up to say hello. The fur is many thin shells of hair.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, clamp, smooth } from "./kit.js";
import { sculpt, geometry, ball, limb, blend } from "./sculpt.js";
import { Shape, V } from "./reef.js";

// [direction x, direction z, wavelength, height, speed]
const WAVES = [[0.9, 0.4, 9, 0.13, 1.1], [-0.5, 0.85, 5.6, 0.075, 1.35], [0.2, -1, 3.4, 0.042, 1.7], [1, -0.25, 2.1, 0.02, 2.2]];
export const swell = (x, z, t) => WAVES.reduce((y, [a, b, l, h, s]) => y + h * Math.sin(((x * a + z * b) * 6.283) / l + t * s), 0);
const swellGLSL = `vec3 swell(vec2 p, float t) { vec3 r = vec3(0.); float a; ${WAVES.map(([a, b, l, h, s]) => { const k = (6.283 / l).toFixed(4); return `a = dot(p, vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${k} + t * ${s.toFixed(3)}; r += vec3(sin(a), cos(a) * ${k} * vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${h.toFixed(4)};`; }).join(" ")} return r; }`;

export function buildSurface(light) {
  const group = [], uRip = { value: Array.from({ length: 8 }, () => new T.Vector3(0, 0, -99)) }, uOtter = { value: new T.Vector3() };

  // ---------- sea: fine grid nearby, stretched out to the horizon ----------
  const n = light ? 130 : 200, p = [], idx = [], warp = (u) => Math.sign(u) * (Math.abs(u) * 14 + Math.pow(Math.abs(u), 5) * 500);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) p.push(warp((i / n) * 2 - 1), 0, warp((j / n) * 2 - 1));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
  const sea = new T.Mesh(g, new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...shared, uRip, uOtter },
    vertexShader: `uniform float uT; varying vec3 vP; ${swellGLSL} void main() { vec3 q = position; q.y = swell(q.xz, uT).x * smoothstep(60., 20., length(q.xz)); vP = q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    fragmentShader: `precision highp float; ${WATER} uniform sampler2D uSlope; uniform vec3 uRip[8], uOtter; varying vec3 vP; ${swellGLSL}
      void main() {
        vec3 v = vP - cameraPosition; float d = length(v), far = smoothstep(4., 70., d); v /= d;
        vec3 w = swell(vP.xz, uT); vec2 s = w.yz * (1. - far * .8);
        vec2 q = vP.xz; s += (texture2D(uSlope, q * .045 + uT * vec2(.012, .007)).rg - .5) * .42 + (texture2D(uSlope, q.yx * .13 - uT * vec2(.016, .021)).rg - .5) * mix(.30, .10, far) + (texture2D(uSlope, q * .41 + uT * vec2(.03, -.02)).rg - .5) * .13 * (1. - far);
        // rings from the otter and from your cursor
        vec2 o = vP.xz - uOtter.xz; float r = length(o), ring = 0.; s += o / max(r, .1) * cos(r * 8.5 - uT * 3.2) * .30 * exp(-max(r - .5, 0.) * .95);
        for (int i = 0; i < 8; i++) { vec2 k = vP.xz - uRip[i].xy; float a = uT - uRip[i].z, l = length(k), e = l - a * 1.5; if (a > 0. && a < 3.) { float m = exp(-e * e * 9.) * (1. - a / 3.); s += k / max(l, .05) * sin(e * 11.) * m * .95; ring += m; } }
        vec3 n = normalize(vec3(-s.x, 1., -s.y)); float fr = .03 + .97 * pow(1. - max(dot(n, -v), 0.), 5.);
        vec3 rf = reflect(v, n); rf.y = abs(rf.y); vec3 body = mix(vec3(.003, .085, .120), vec3(.010, .22, .24), clamp(w.x * 2.2 + .5, 0., 1.));
        body += vec3(.03, .42, .36) * pow(max(dot(v, normalize(uSun + n * .4)), 0.), 3.) * clamp(w.x * 3. + .5, 0., 1.);
        vec3 c = mix(body, min(skyColor(rf), vec3(3.)), min(fr, .85)); c += vec3(3., 1.9, 1.) * pow(max(dot(rf, uSun), 0.), 420.) * 2.2;
        float foam = smoothstep(.78, .60, r + texture2D(uNoise, q * .5 + uT * .02).r * .28) + ring * .10; c = mix(c, vec3(1., .93, .86), clamp(foam, 0., .75) * (.4 + .6 * texture2D(uNoise, q * .9 - uT * .03).b));
        gl_FragColor = vec4(mix(c, skyColor(normalize(vec3(v.x, .012, v.z))), smoothstep(40., 330., d)), 1.);
      }`,
  })); sea.frustumCulled = false; group.push(sea);

  // ---------- otter ----------
  const sdf = (x, y, z) => {
    const a = Math.abs(x); let d = ball(x, y, z, 0, 0.02, 0, 0.47, 0.41, 0.47);
    d = blend(d, ball(a, y, z, 0.24, -0.09, 0.2, 0.26, 0.24, 0.26), 0.16);      // cheeks
    d = blend(d, ball(a, y, z, 0.115, -0.115, 0.43, 0.165, 0.135, 0.15), 0.1);  // muzzle pads
    d = blend(d, ball(x, y, z, 0, -0.235, 0.36, 0.13, 0.08, 0.12), 0.07);       // chin
    d = blend(d, ball(x, y, z, 0, 0.03, 0.46, 0.085, 0.075, 0.1), 0.09);        // bridge
    d = blend(d, ball(a, y, z, 0.415, 0.2, -0.06, 0.085, 0.1, 0.05), 0.05);     // ears
    d = blend(d, limb(x, y, z, [0, -0.25, -0.12], [0, -1.15, -0.2], 0.39, 0.52), 0.22);
    const arm = blend(limb(a, y, z, [0.4, -0.95, 0.1], [0.2, -0.5, 0.5], 0.15, 0.115), ball(a, y, z, 0.15, -0.43, 0.55, 0.125, 0.12, 0.1), 0.06);
    d = blend(d, arm, 0.05);
    return d;
  };
  const m = sculpt(sdf, [-0.75, -1.05, -0.75], [0.75, 0.6, 0.8], light ? 0.034 : 0.026, (x, y, z) => {
    const a = Math.abs(x), face = smooth(0.40, 0.17, Math.hypot(a * 0.8, (y + 0.17) * 1.15, (z - 0.42) * 0.8)), paw = smooth(0.17, 0.1, Math.hypot(a - 0.15, y + 0.43, z - 0.55)), pads = smooth(0.2, 0.08, Math.hypot(a - 0.11, y + 0.12, z - 0.5)), socket = smooth(0.15, 0.085, Math.hypot(a - 0.197, y - 0.09, z - 0.42)), nose = smooth(0.14, 0.09, Math.hypot(x, y + 0.01, z - 0.56));
    return [clamp(face * 0.75 + pads * 0.35, 0, 1), Math.max(socket, paw * 0.8), (1 - 0.72 * smooth(0.62, 0.2, Math.hypot(a * 0.9, (y + 0.1) * 1.1, z - 0.42))) * (1 - paw * 0.75) * (1 - socket) * (1 - nose)];
  });
  const shells = light ? 12 : 22, fur = new T.InstancedMesh(geometry(m, { aFur: [m.col, 3] }), new T.ShaderMaterial({
    uniforms: { ...shared, uShells: { value: shells } },
    vertexShader: `attribute vec3 aFur; uniform float uShells, uT; varying vec3 vP, vN, vO, vF; varying float vH; void main() {
      float h = float(gl_InstanceID) / (uShells - 1.), len = .012 + .075 * aFur.z; vec3 comb = vec3(position.x * .5, -.55, -.75); comb -= normal * dot(comb, normal);
      vec3 q = position + normal * h * len + comb * h * h * len * .95; q.x += sin(uT * 1.7 + position.y * 7.) * h * h * .004; vO = position; vF = aFur; vH = h;
      vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = normalize(mat3(modelMatrix) * (normal + comb * h * .55)); gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} varying vec3 vP, vN, vO, vF; varying float vH;
      void main() {
        vec3 w = pow(abs(normalize(vN)), vec3(4.)); w /= w.x + w.y + w.z; vec3 o = vO * vec3(1., .72, 1.);
        #define TRI(s, c) (texture2D(uNoise, o.zy * s).c * w.x + texture2D(uNoise, o.xz * s).c * w.y + texture2D(uNoise, o.xy * s).c * w.z)
        float hair = TRI(1.9, a), clump = TRI(.62, b), tone = TRI(.5, r);
        if (vH > 0. && hair * .75 + (1. - clump) * .42 < vH * .92 + .10) discard;     // each shell keeps fewer hairs, wet hair sticks together
        vec3 dark = mix(vec3(.060, .027, .012), vec3(.175, .085, .038), tone), pale = mix(vec3(.30, .19, .105), vec3(.56, .41, .26), tone);
        vec3 alb = mix(dark, pale, vF.x); alb = mix(alb, vec3(.03, .018, .012), vF.y); alb *= .32 + .85 * vH * (.6 + hair * .6);
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float wet = smoothstep(.28, -.12, vP.y);
        alb *= mix(1., .55, wet);
        float rim = pow(1. - max(dot(n, v), 0.), 2.2), back = max(dot(-v, uSun), 0.);
        vec3 c = alb * (mix(vec3(.24, .36, .40), vec3(.85, .92, 1.), n.y * .5 + .5) * 1.15 + vec3(1.2, .72, .42) * max(dot(n, normalize(uSun + vec3(.3, .5, 1.6))), 0.) * 1.1);
        c += vec3(1.7, .95, .45) * rim * (.25 + back) * (.25 + vH) * .62 * smoothstep(-.35, .3, n.y + n.x * uSun.x);
        c += surround(reflect(-v, n)) * wet * .10 * vH;
        gl_FragColor = vec4(inWater(c, vP), 1.);
      }`,
  }), shells); fur.frustumCulled = false; { const I = new T.Matrix4(); for (let i = 0; i < shells; i++) fur.setMatrixAt(i, I); }

  // eyes, nose, whiskers: smooth and glossy
  const bits = { pos: [], nor: [], idx: [], col: [] };
  const bead = (cx, cy, cz, rx, ry, rz, c) => { const base = bits.pos.length / 3; for (let i = 0; i <= 14; i++) for (let j = 0; j <= 20; j++) { const a = (i / 14) * Math.PI, b = (j / 20) * Math.PI * 2, x = Math.sin(a) * Math.cos(b), y = Math.cos(a), z = Math.sin(a) * Math.sin(b); bits.pos.push(cx + x * rx, cy + y * ry, cz + z * rz); bits.nor.push(x / rx * 0.05, y / ry * 0.05, z / rz * 0.05); bits.col.push(c); if (i < 14 && j < 20) { const q = base + i * 21 + j; bits.idx.push(q, q + 1, q + 21, q + 1, q + 22, q + 21); } } };
  for (const s of [-1, 1]) bead(s * 0.195, 0.09, 0.452, 0.066, 0.07, 0.05, 0);
  bead(0, 0.005, 0.578, 0.088, 0.058, 0.05, 1); bead(0.036, -0.022, 0.595, 0.042, 0.035, 0.035, 1); bead(-0.036, -0.022, 0.595, 0.042, 0.035, 0.035, 1);
  const wh = new Shape(); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = -0.55 + (i % 5) * 0.24, y = -0.09 - (i % 3) * 0.04, l = 0.34 + ((i * 7) % 5) * 0.05, P = (t) => V(s * (0.15 + l * t), y + Math.sin(a) * l * t * 0.7 - t * t * 0.1, 0.52 + 0.05 * t - (i % 4) * 0.02 * t); wh.tube([0, 0.33, 0.66, 1].map((t) => [P(t), 0.0042 * (1 - t * 0.8), 2]), 4, false); }
  const wb = bits.pos.length / 3; bits.pos.push(...wh.p); bits.nor.push(...wh.n); bits.col.push(...wh.a); bits.idx.push(...wh.i.map((i) => i + wb));
  const uBlink = { value: 0 }, face = new T.Mesh(geometry(bits, { aK: [bits.col, 1] }), new T.ShaderMaterial({
    side: T.DoubleSide, uniforms: { ...shared, uBlink },
    vertexShader: `attribute float aK; uniform float uBlink; varying vec3 vP, vN; varying float vK; void main() { vK = aK; vec3 q = position; if (aK < .5) { q.y = mix(q.y, .09, uBlink * .92); q.z -= uBlink * .02; } vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `precision highp float; ${WATER} uniform float uBlink; varying vec3 vP, vN; varying float vK; void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP);
      if (vK > 1.5) { gl_FragColor = vec4(vec3(1.1, .95, .80), 1.); return; }
      vec3 h = normalize(v + normalize(vec3(-.35, .7, .8))); float fr = .05 + .5 * pow(1. - max(dot(n, v), 0.), 4.);
      vec3 c = (vK < .5 ? vec3(.012, .007, .005) : vec3(.030, .020, .020)) * (.6 + n.y) + surround(reflect(-v, n)) * fr * (vK < .5 ? 1. : .45) + vec3(1.5) * pow(max(dot(n, h), 0.), vK < .5 ? 220. : 40.) * (vK < .5 ? 1.3 : .16);
      gl_FragColor = vec4(c, 1.); }`,
  })); face.frustumCulled = false;
  const otter = new T.Mesh(new T.BufferGeometry(), face.material); otter.visible = true; otter.add(fur, face); group.push(otter);

  let yaw = 0, pitch = 0, up = 0, nextRip = 0, dip = 0, blink = 2;
  return {
    group, otter,
    ripple(x, z) { const r = uRip.value[nextRip = (nextRip + 1) % 8]; r.set(x, z, shared.uT.value); },
    startle() { dip = 1; },
    // lookX, lookY: where the cursor is; rise: 0 hidden under water, 1 peeking
    update(dt, t, lookX, lookY, rise) {
      const e = (r) => 1 - Math.exp(-dt * r);
      dip = Math.max(0, dip - dt * 0.8); const show = rise * (1 - smooth(0, 0.35, dip) * 0.85) * smooth(0.5, 1.6, t);
      up += (show - up) * e(3.2); yaw += (clamp(lookX, -1, 1) * 0.6 + Math.sin(t * 0.5) * 0.1 - yaw) * e(4.5); pitch += (clamp(-lookY, -1, 1) * 0.26 + Math.sin(t * 0.8) * 0.04 - pitch) * e(4.5);
      const s = 1.42, y = swell(0, 0, t); otter.scale.set(s, s, s); otter.rotation.set(pitch + 0.03, yaw, Math.sin(t * 0.62) * 0.05 + yaw * 0.08); otter.position.set(0, y * 0.9 + 0.66 - (1 - up) * 1.95, 0);
      uOtter.value.set(0, 0, up > 0.25 ? 0 : 60); blink -= dt; if (blink < 0) blink = 2 + Math.random() * 3; uBlink.value = smooth(0.16, 0.08, Math.abs(blink - 0.16));
    },
  };
}
