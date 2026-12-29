// ============================================================
// The crabs. Three hold up a card with a question (words in CARDS)
// and pull the answer out from behind it. A fourth, the red crab's
// earlier self, travels with the fish.
// ============================================================
import * as T from "./vendor/three.js";
import { shared, WATER, clamp } from "./kit.js";
import { sculpt, geometry, ball, limb, blend } from "./sculpt.js";
import { Shape, V } from "./reef.js";

function crabGeometry() {
  const shell = (x, y, z) => {
    const a = Math.abs(x); let d = ball(x, y, z, 0, 0.4, 0, 0.62, 0.25, 0.42);
    d = blend(d, ball(a, y, z, 0.25, 0.47, -0.02, 0.24, 0.16, 0.24), 0.12); d = blend(d, ball(a, y, z, 0.56, 0.4, 0.08, 0.13, 0.07, 0.09), 0.08);
    return Math.max(d, 0.23 - y) + 0;
  };
  const claw = (x, y, z) => {
    const a = Math.abs(x); let d = ball(a, y, z, 0.78, 0.5, 0.72, 0.16, 0.15, 0.17);
    d = blend(d, limb(a, y, z, [0.82, 0.54, 0.84], [0.62, 0.62, 1.16], 0.1, 0.028), 0.07);   // upper finger
    d = blend(d, limb(a, y, z, [0.72, 0.42, 0.84], [0.56, 0.45, 1.1], 0.075, 0.024), 0.03);  // lower finger
    d = blend(d, limb(a, y, z, [0.5, 0.36, 0.26], [0.86, 0.42, 0.5], 0.075, 0.085), 0.03); return blend(d, limb(a, y, z, [0.86, 0.42, 0.5], [0.8, 0.48, 0.66], 0.085, 0.09), 0.05);
  };
  const out = { pos: [], nor: [], idx: [], k: [] };
  // k = [kind, along, side or leg number]
  const add = (m, tag) => { const b = out.pos.length / 3; out.pos.push(...m.pos); out.nor.push(...m.nor); out.idx.push(...m.idx.map((i) => i + b)); for (let i = 0; i < m.pos.length / 3; i++) out.k.push(...tag(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2], i)); };
  add(sculpt(shell, [-0.8, 0.1, -0.6], [0.8, 0.8, 0.6], 0.032), () => [0, 0, 0]);
  add(sculpt(claw, [-1.1, 0.2, 0.05], [1.1, 0.85, 1.3], 0.03), (x, y, z) => [1, clamp((z - 0.3) / 0.6), Math.sign(x)]);
  for (const s of [-1, 1]) for (let l = 0; l < 4; l++) {
    const z = 0.2 - l * 0.17, legs = new Shape(), P = [[0.46, 0.33, z], [0.8, 0.56, z * 1.5 - 0.02], [0.98, 0.5, z * 1.9 - 0.04], [1.18, 0.2, z * 2.3 - 0.05], [1.26, 0, z * 2.5 - 0.05]], R = [0.062, 0.058, 0.05, 0.034, 0.01];
    legs.tube(P.map((p, i) => [V(p[0] * s, p[1], p[2]), R[i], i / 4]), 8, true); const a = legs.a; add({ pos: legs.p, nor: legs.n, idx: legs.i }, (x, y, zz, i) => [2, a[i], s * (l + 1)]);
  }
  for (const s of [-1, 1]) {
    const st = new Shape(); st.tube([[V(s * 0.15, 0.5, 0.32), 0.03, 0], [V(s * 0.17, 0.68, 0.37), 0.026, 1]], 8, false); add({ pos: st.p, nor: st.n, idx: st.i }, () => [3, 0, s]);
    add(sculpt((x, y, z) => ball(x, y, z, s * 0.17, 0.73, 0.38, 0.068), [s * 0.17 - 0.12, 0.6, 0.25], [s * 0.17 + 0.12, 0.86, 0.5], 0.022), () => [4, 0, s]);
  }
  return geometry(out, { aK: [out.k, 3] });
}

const CARDS = [["My proudest", "achievement"], ["How I learn", "new tools"], ["A challenge", "I overcame"]], INK = ["#a81d10", "#b34a00", "#5a1f96"];
export const CARD = { w: 1.72, h: 1.2, y: 0.98 };   // card size, and how high its lower edge is held

function cardArt(i) {
  const c = document.createElement("canvas"), w = (c.width = 1024), h = (c.height = 714), t = new T.CanvasTexture(c);
  const paint = () => {
    const g = c.getContext("2d"); g.fillStyle = "#fff6e2"; g.fillRect(0, 0, w, h); g.strokeStyle = INK[i]; g.lineWidth = 14; g.beginPath(); g.roundRect(34, 34, w - 68, h - 68, 44); g.stroke();
    g.fillStyle = INK[i]; g.textAlign = "center"; g.textBaseline = "middle"; CARDS[i].forEach((line, k) => { g.font = "800 132px Archivo, sans-serif"; g.font = `800 ${132 * Math.min(1, 860 / g.measureText(line).width)}px Archivo, sans-serif`; g.fillText(line, w / 2, 210 + k * 146); });
    g.fillStyle = "#3a2b22"; g.font = "650 62px Archivo, sans-serif"; g.fillText("Tap to read", w / 2, 520); t.needsUpdate = true;
  };
  t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {}); return t;
}
// the answer, printed small; the page shows the same words full size once the card is out
function answerArt(i, title, text) {
  const c = document.createElement("canvas"), w = (c.width = 1024), h = (c.height = 714), t = new T.CanvasTexture(c);
  const paint = () => {
    const g = c.getContext("2d"); g.fillStyle = "#fff6e2"; g.fillRect(0, 0, w, h); g.strokeStyle = INK[i]; g.lineWidth = 14; g.beginPath(); g.roundRect(34, 34, w - 68, h - 68, 44); g.stroke(); g.textBaseline = "top";
    const lines = (str, font, size, x, y, max) => { g.font = font; let line = ""; for (const word of str.split(/\s+/)) { if (g.measureText(`${line} ${word}`).width > max) { g.fillText(line, x, y); y += size; line = word; } else line = line ? `${line} ${word}` : word; if (y > h - 90) return y; } g.fillText(line, x, y); return y + size; };
    g.fillStyle = INK[i]; const y = lines(title, "750 58px Archivo, sans-serif", 62, 84, 78, 850); g.fillStyle = "#2c1f18"; lines(text, "500 33px Archivo, sans-serif", 43, 84, y + 16, 850); t.needsUpdate = true;
  };
  t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 8; paint(); document.fonts?.load('800 100px "Archivo"').then(paint, () => {}); return t;
}
function cardGeometry() { // a slightly curved sheet with round corners
  const p = [], uv = [], idx = [], n = 20, m = 14;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / m, x = (u - 0.5) * CARD.w; p.push(x, v * CARD.h, 0.05 * Math.cos(x * 1.8) - v * v * 0.10); uv.push(u, v); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(p), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function buildCrabs(answers) {
  const geo = crabGeometry(), sheet = cardGeometry();
  return [[0.86, 0.07, 0.03], [0.95, 0.34, 0.02], [0.36, 0.07, 0.62], [0.86, 0.07, 0.03]].map((c, i) => {
    const uniforms = { ...shared, uCol: { value: new T.Vector3(...c) }, uStep: { value: 0 }, uWalk: { value: 0 }, uWave: { value: 0 }, uPull: { value: 0 }, uGlow: { value: 0 } };
    const mesh = new T.Mesh(geo, new T.ShaderMaterial({
      uniforms, side: T.DoubleSide,
      vertexShader: `attribute vec3 aK; uniform float uStep, uWalk, uWave, uPull, uT; varying vec3 vP, vN, vO, vK; void main() {
        vec3 q = position; vK = aK; vO = position;
        if (aK.x > 1.5 && aK.x < 2.5) { float ph = uStep + abs(aK.z) * 1.9 + step(0., aK.z) * 3.14; q.y += max(sin(ph), 0.) * .20 * aK.y * uWalk; q.x += cos(ph) * .15 * aK.y * uWalk; }
        else { q.y += (sin(uStep * 2.) * .025 * uWalk + sin(uT * 1.6 + uStep) * .012); }
        vec3 nn = normal; if (aK.x > .5 && aK.x < 1.5) { // both arms reach up and hold the card
          float a = (1.28 + (aK.z > 0. ? .55 : .12) * uPull) * smoothstep(-.05, .45, aK.y), s = sin(a), c = cos(a); vec2 r = q.yz - vec2(.36, .26); q.yz = vec2(.36, .26) + vec2(r.x * c + r.y * s, r.y * c - r.x * s); nn.yz = vec2(nn.y * c + nn.z * s, nn.z * c - nn.y * s);
          q.y += aK.y * (uWave * .10 * abs(sin(uT * 6.)) + (aK.z > 0. ? .22 : 0.) * uPull); }
        if (aK.x > 2.5) q.x += sin(uT * 1.3 + aK.z) * .02;
        vec4 p = modelMatrix * vec4(q, 1.); vP = p.xyz; vN = mat3(modelMatrix) * nn; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `precision highp float; ${WATER} uniform vec3 uCol; uniform float uGlow; uniform sampler2D uSlope; varying vec3 vP, vN, vO, vK; void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP), alb; float gloss = 60., spec = .8;
        vec4 t = texture2D(uNoise, vO.xz * .8 + vO.y * .3), f = texture2D(uNoise, vO.xz * 2.2 + vO.y); vec2 b = texture2D(uSlope, vO.xz * 1.6 + vO.y).ba - .5;
        if (vK.x > 3.5) { alb = vec3(.01); gloss = 260.; spec = 1.6; }
        else { // shell: chalky and mottled, with darker patches, pale pits and fine bumps
          vec3 base = mix(vec3(dot(uCol, vec3(.3, .5, .2))), uCol, .72) * .82; vec4 g = texture2D(uNoise, vO.xz * 4.1 + vO.y * 1.7); vec2 b2 = texture2D(uSlope, vO.xz * 4.1 + vO.y * 1.7).ba - .5;
          alb = base * mix(.35, 1.15, t.r) * (.72 + .5 * f.g); alb = mix(alb, base * vec3(.42, .34, .34), smoothstep(.50, .68, f.r) * .65); alb = mix(alb, vec3(.70, .56, .40), smoothstep(.26, .10, g.b) * .34 * step(vK.x, 2.5)); alb *= .80 + .4 * g.a;
          n = normalize(n + vec3(b.x, 0., b.y) * .26 + vec3(b2.x, 0., b2.y) * .30); gloss = 26.; spec = .42;
          alb = mix(alb, vec3(1., .86, .66), smoothstep(.36, .24, vO.y) * step(vK.x, .5) * .7);
          if (vK.x > .5 && vK.x < 1.5) alb = mix(alb, vec3(.10, .05, .05), smoothstep(1.02, 1.14, vO.z));
          if (vK.x > 1.5 && vK.x < 2.5) alb = mix(alb, uCol * .35, smoothstep(.55, 1., vK.y)); }
        float c = caustics(vP, .8), ao = mix(.35, 1., smoothstep(0., .45, vO.y)); vec3 h = normalize(v + uSun);
        vec3 col = alb * (mix(vec3(.10, .15, .16), vec3(.34, .54, .60), n.y * .5 + .5) * ao + vec3(1., .94, .78) * max(dot(n, uSun), 0.) * (.6 + c * 1.6)) * max(down(vP), .40) * .95;
        col += alb * lamps(vP, n, 0.) * ao;
        col += (surround(reflect(-v, n)) * (.05 + .5 * pow(1. - max(dot(n, v), 0.), 4.)) + vec3(1.) * pow(max(dot(n, h), 0.), gloss) * (.5 + c)) * spec * ao + uCol * uGlow * .35 * step(vK.x, 3.5);
        gl_FragColor = vec4(inWater(col, vP), 1.); }`,
    })); mesh.frustumCulled = false; mesh.visible = false;
    if (i > 2) return { mesh, u: uniforms, wave: 0 };
    const card = (art, z) => { const paper = new T.Mesh(sheet, new T.ShaderMaterial({
      uniforms: { ...shared, uArt: { value: art }, uGlow: uniforms.uGlow }, side: T.DoubleSide,
      vertexShader: `varying vec3 vP, vN; varying vec2 vUv; void main() { vUv = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: `precision highp float; ${WATER} uniform sampler2D uArt; uniform float uGlow; varying vec3 vP, vN; varying vec2 vUv; void main() {
        vec2 q = abs(vUv - .5) * vec2(${CARD.w.toFixed(2)}, ${CARD.h.toFixed(2)}) - vec2(${(CARD.w / 2 - 0.1).toFixed(2)}, ${(CARD.h / 2 - 0.1).toFixed(2)}); if (length(max(q, 0.)) > .1) discard;
        vec3 a = gl_FrontFacing ? texture2D(uArt, vUv, -.5).rgb : vec3(.8, .74, .62); a *= a; a *= .97 + .06 * texture2D(uNoise, vUv * 3.).a; float c = caustics(vP, 1.6);
        vec3 col = a * (vec3(.50, .56, .55) + vec3(.62, .55, .44) * (.35 + c * .75)) * (1. + uGlow * .18); gl_FragColor = vec4(mix(col, inWater(col, vP), .55), 1.); }`,
    })); paper.frustumCulled = false; paper.position.set(0, CARD.y, z); mesh.add(paper); return paper; };
    const paper = card(cardArt(i), 0.37), answer = card(answerArt(i, ...answers[i]), 0.3); answer.visible = false;
    return { mesh, paper, answer, pull: 0, u: uniforms, x: 14, wave: 0, i };
  });
}
