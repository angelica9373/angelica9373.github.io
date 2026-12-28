// Writes the market's shapes to a folder, so bake.py can light them in Blender.
// Run from the repository root, with a local web server on port 8125:
//   python3 -m http.server 8125 &  then  node lab/v5/blender/export.js /tmp/market
const { chromium } = require("playwright"), fs = require("fs"), out = process.argv[2];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log(e.message));
  await p.goto("http://localhost:8125/lab/");
  const data = await p.evaluate(async () => {
    const { buildReef } = await import("/lab/v5/reef.js"), { buildMarket } = await import("/lab/v5/market.js"), T = await import("/lab/v5/vendor/three.js");
    const market = buildMarket(false, buildReef(false)), pos = [], nor = [], idx = [], col = [], glow = [], v = new T.Vector3(), m = new T.Matrix4(), lamps = [];
    for (const o of market.lit) {
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, S = g.attributes.aSeed, C = o.instanceColor, flat = !!g.attributes.aA ? [5, 6].includes(o.material.defines.KIND) : o.userData.kind === 0 || o.material.defines.ART;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, m); const base = pos.length / 3, e = m.elements, l = [0, 4, 8].map((k) => e[k] ** 2 + e[k + 1] ** 2 + e[k + 2] ** 2 || 1e-9), kind = S ? S.array[i * 4] : -1, c = [C.array[i * 3], C.array[i * 3 + 1], C.array[i * 3 + 2]];
        for (let j = 0; j < P.count; j++) {
          v.fromBufferAttribute(P, j).applyMatrix4(m); pos.push(v.x, v.y, v.z); const a = N.getX(j) / l[0], b = N.getY(j) / l[1], d = N.getZ(j) / l[2]; let n = [e[0] * a + e[4] * b + e[8] * d, e[1] * a + e[5] * b + e[9] * d, e[2] * a + e[6] * b + e[10] * d]; const q = Math.hypot(...n) || 1;
          n = n.map((x) => x / q); if (flat && n[1] * 0.25 + n[2] < 0) n = n.map((x) => -x); nor.push(...n); col.push(...c);      // thin sheets: light the side you see
          glow.push(kind === 2 ? 1 : 0);
        }
        for (let j = 0; j < g.index.count; j++) idx.push(g.index.array[j] + base);
      }
    }
    for (const [x, y, z, s, , c] of market.lamps) lamps.push([x, y, z, s, ...c]);
    const pack = (A) => { const u = new Uint8Array(A.buffer); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
    return { pos: pack(new Float32Array(pos)), nor: pack(new Float32Array(nor)), col: pack(new Float32Array(col)), glow: pack(new Float32Array(glow)), idx: pack(new Uint32Array(idx)), lamps };
  });
  for (const k of ["pos", "nor", "col", "glow", "idx"]) fs.writeFileSync(`${out}/${k}.bin`, Buffer.from(data[k], "base64")); fs.writeFileSync(`${out}/lamps.json`, JSON.stringify(data.lamps));
  console.log("points", Buffer.from(data.pos, "base64").length / 12, "triangles", Buffer.from(data.idx, "base64").length / 12); await b.close();
})();
