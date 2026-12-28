// ============================================================
// The floating ball of seawater the fish rides in through the
// store, with a few loose drops around it. It bends whatever is
// behind it, using the picture that was just drawn.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER } from "./kit.js";

export function buildDrop(main) {
  const scene = new T.Scene(), nu = 72, nv = 96, p = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const a = (i / nu) * Math.PI, b = (j / nv) * Math.PI * 2; p.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * (nv + 1) + j; idx.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); g.setIndex(idx);
  const uniforms = { ...shared, tScene: { value: main.texture }, uRes: { value: new T.Vector2(1, 1) }, uPull: { value: new T.Vector3() }, uJolt: { value: 0 } };
  const N = 7, mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
    uniforms, side: T.DoubleSide,
    vertexShader: `uniform float uT, uJolt; uniform vec3 uPull; varying vec3 vP, vN, vO; varying float vBig;
      float wob(vec3 d, float k) { return 1. + (.030 + uJolt * .05) * sin(d.y * 4.2 + uT * 1.9 + k) + .026 * sin(d.x * 5.1 - uT * 1.5 + d.z * 3. + k) + (.018 + uJolt * .05) * sin(d.z * 7.3 + uT * 2.6 + d.y * 4. + k * 2.); }
      vec3 shape(vec3 d, float k) { vec3 q = d * wob(d, k); float along = dot(d, uPull); return q + uPull * along * .5 * step(k, .5) - uPull * (1. - along * along) * .12; }
      void main() { float k = float(gl_InstanceID); vec3 d = position, a = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), b = cross(d, a); float e = .03; vec3 q = shape(d, k), n = cross(shape(normalize(d + a * e), k) - q, shape(normalize(d + b * e), k) - q); if (dot(n, d) < 0.) n = -n;
        mat3 m = mat3(instanceMatrix); vec4 w = instanceMatrix * vec4(q, 1.); vP = w.xyz; vO = q; vBig = step(k, .5); vN = normalize(m * (n / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])))); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `precision highp float; ${WATER} uniform sampler2D tScene; uniform vec2 uRes; uniform float uJolt; varying vec3 vP, vN, vO; varying float vBig;
      void main() {
        vec3 v = normalize(cameraPosition - vP), n = normalize(vN); float nv = dot(n, v); if (nv < 0.) discard;
        vec2 sl = texture2D(uNoise, vO.xy * .16 + uT * vec2(.02, .013)).rg - .5; n = normalize(n + vec3(sl, 0.) * .10); nv = clamp(dot(n, v), 0., 1.);
        float rim = 1. - nv; vec3 s = (viewMatrix * vec4(n, 0.)).xyz; vec2 u = gl_FragCoord.xy / uRes, o = s.xy * mix(pow(rim, 1.6) * .20, .10, 1. - vBig) * vec2(uRes.y / uRes.x, 1.);
        vec3 c = vec3(texture2D(tScene, u - o * .985).r, texture2D(tScene, u - o).g, texture2D(tScene, u - o * 1.02).b);
        float thick = nv * vBig; c = mix(c, c * vec3(.50, .90, .96) + vec3(.002, .035, .055), .45 + .35 * thick);                    // seawater tint, deeper in the middle
        float w1 = textureLod(uCaus, vO.xy * .19 + uT * vec2(.017, .011), 1.).r, w2 = textureLod(uCaus, vO.yx * .23 - uT * vec2(.013, .019), 1.).r; c += vec3(.35, .85, .90) * min(w1, w2) * .42 * vBig * smoothstep(-.6, .8, n.y);
        float fr = .03 + .97 * pow(rim, 4.); vec3 r = reflect(-v, n); c = mix(c, storeColor(r) * .8 + vec3(.01, .20, .28), min(fr, .8));
        c += vec3(.06, .52, .70) * pow(rim, 2.6) * .55 * smoothstep(-1., .4, n.y + .3);                                                // glowing edge
        vec3 h = normalize(v + normalize(vec3(-.45, .75, .25))), h2 = normalize(v + normalize(vec3(.25, .85, -.3))); c += vec3(3.4, 3., 2.4) * pow(max(dot(n, h), 0.), 900.) + vec3(1.2, 1.1, .9) * pow(max(dot(n, h2), 0.), 160.) + vec3(.25, .6, .65) * pow(max(dot(n, normalize(v - vec3(-.2, .9, .2))), 0.), 14.) * .5;
        gl_FragColor = vec4(c, smoothstep(0., .13, nv)); }`,
  }), N); mesh.frustumCulled = false; scene.add(mesh);
  const m = new T.Matrix4(), spin = new T.Matrix4(), loose = [[2.9, 1.7, 0.6, 0.20], [3.4, -0.4, -0.5, 0.13], [-2.3, 2.3, 0.4, 0.11], [2.2, -2.0, 1.0, 0.16], [3.9, 0.9, 0.9, 0.08], [-3.3, -1.4, 0.8, 0.09]];
  return {
    scene, uniforms,
    update(t, at, vel, size, jolt, turn) {
      uniforms.uJolt.value = jolt; uniforms.uPull.value.copy(vel).multiplyScalar(0.10); const l = uniforms.uPull.value.length(); if (l > 0.28) uniforms.uPull.value.multiplyScalar(0.28 / l);
      m.makeScale(3.05 * size, 2.0 * size, 2.15 * size).premultiply(spin.makeRotationY(turn)).setPosition(at.x, at.y + 0.04, at.z); mesh.setMatrixAt(0, m);
      loose.forEach(([x, y, z, s], i) => { const w = t * (0.5 + i * 0.07) + i * 2; m.makeScale(s * size, s * size, s * size).setPosition(at.x + x + Math.sin(w) * 0.25 - vel.x * 0.25, at.y + y + Math.cos(w * 1.3) * 0.22 - vel.y * 0.25, at.z + z + Math.sin(w * 0.8) * 0.3); mesh.setMatrixAt(i + 1, m); });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
