// ============================================================
// Digital clay. Describe a shape as blended blobs, and this
// turns it into a smooth mesh (surface nets).
// ============================================================
import * as T from "./vendor/three.js";

export const ball = (x, y, z, cx, cy, cz, rx, ry = rx, rz = rx) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k = Math.sqrt(a * a + b * b + c * c); return (k - 1) * Math.min(rx, ry, rz); };
export const limb = (x, y, z, a, b, r0, r1) => { const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / (vx * vx + vy * vy + vz * vz))); return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t, z - a[2] - vz * t) - (r0 + (r1 - r0) * t); };
export const blend = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// sdf(x, y, z): below zero inside. paint(x, y, z): extra numbers stored per point.
export function sculpt(sdf, min, max, step, paint) {
  const n = [0, 1, 2].map((i) => Math.ceil((max[i] - min[i]) / step) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i, j, k) => i + nx * (j + ny * k), pos = [], nor = [], col = [], idx = [], eps = step * 0.5;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[at(i, j, k)] = sdf(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; const d = []; for (let c = 0; c < 8; c++) { const v = D[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; d.push(v); if (v < 0) mask |= 1 << c; }
    if (!mask || mask === 255) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) if (d[a] < 0 !== d[b] < 0) { const t = d[a] / (d[a] - d[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); m++; }
    x = min[0] + (i + x / m) * step; y = min[1] + (j + y / m) * step; z = min[2] + (k + z / m) * step;
    const gx = sdf(x + eps, y, z) - sdf(x - eps, y, z), gy = sdf(x, y + eps, z) - sdf(x, y - eps, z), gz = sdf(x, y, z + eps) - sdf(x, y, z - eps), l = Math.hypot(gx, gy, gz) || 1;
    id[at(i, j, k)] = pos.length / 3; pos.push(x, y, z); nor.push(gx / l, gy / l, gz / l); if (paint) col.push(...paint(x, y, z));
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = D[at(i, j, k)] < 0;
    if (s !== D[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== D[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== D[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  return { pos, nor, col, idx };
}

export function geometry({ pos, nor, idx }, extra = {}) {
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute("normal", new T.BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx);
  for (const k in extra) g.setAttribute(k, new T.BufferAttribute(new Float32Array(extra[k][0]), extra[k][1]));
  return g;
}
