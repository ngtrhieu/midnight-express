// The line: a closed loop of about ten kilometres around a frozen lake, crossing three ravines.
import { clamp, mix, smooth, noise1, TAU } from '../geo/rng.js';
export const WORLD = 8192, LAKE = 62, BASE = 126;
export const RAVINES = [{ a: 1.13, w: 62 }, { a: 3.5, w: 80 }, { a: 5.95, w: 68 }];

export class Track {
  constructor(n = 4096) {
    const R = (p) => 1500 + 250 * Math.cos(2 * p + 0.6) + 165 * Math.cos(3 * p + 2.1) + 132 * Math.cos(5 * p + 1.0), P = [];
    for (let i = 0; i < n * 2; i++) { const p = (i / (n * 2)) * TAU; P.push([R(p) * Math.cos(p), R(p) * Math.sin(p), p]); }
    const L = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } this.length = L[P.length]; this.n = n; this.step = this.length / n; this.x = new Float64Array(n); this.z = new Float64Array(n); this.y = new Float64Array(n); this.phi = new Float64Array(n);
    let k = 0; for (let i = 0; i < n; i++) { const s = i * this.step; while (L[k + 1] < s) k++; const t = (s - L[k]) / (L[k + 1] - L[k]), a = P[k], b = P[(k + 1) % P.length]; this.x[i] = mix(a[0], b[0], t); this.z[i] = mix(a[1], b[1], t); const p = a[2] + t * ((b[2] - a[2] + TAU) % TAU); this.phi[i] = p; this.y[i] = BASE + 38 * Math.sin(p + 2.36) + 5 * Math.sin(2 * p + 2) + 1.6 * Math.sin(5 * p); }
    // Where each ravine meets the line, in metres along it.
    this.bridges = RAVINES.map(({ a, w }) => { let best = 0, bd = 9; for (let i = 0; i < n; i++) { const d = Math.abs(this.phi[i] - a); if (d < bd) { bd = d; best = i; } } return { s: best * this.step, half: w + 26, a, w }; });
  }
  wrap(s) { return ((s % this.length) + this.length) % this.length; }
  at(s) { // Catmull-Rom through the samples
    const q = this.wrap(s) / this.step, i = Math.floor(q), t = q - i, n = this.n, g = (A) => { const a = A[(i - 1 + n) % n], b = A[i % n], c = A[(i + 1) % n], d = A[(i + 2) % n]; return [0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), (0.5 * (c - a + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (3 * b - a - 3 * c + d) * t * t)) / this.step]; };
    const [x, tx] = g(this.x), [y, ty] = g(this.y), [z, tz] = g(this.z), l = Math.hypot(tx, tz); return { x, y, z, tx: tx / l, tz: tz / l, slope: ty };
  }
  curvature(s) { const a = this.at(s - 8), b = this.at(s + 8); return (a.tx * b.tz - a.tz * b.tx) / 16; }
  /** Signed distance (+ towards the lake), nearest s, and line height, for a square grid. */
  field(N) {
    const d = new Float32Array(N * N * 4), n = this.n, coarse = 32; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = ((i + 0.5) / N - 0.5) * WORLD, z = ((j + 0.5) / N - 0.5) * WORLD; let b = 1e18, k = 0; for (let q = 0; q < n; q += coarse) { const e = (this.x[q] - x) ** 2 + (this.z[q] - z) ** 2; if (e < b) { b = e; k = q; } } const k0 = k; for (let q = k0 - coarse; q <= k0 + coarse; q++) { const w = (q + n) % n, e = (this.x[w] - x) ** 2 + (this.z[w] - z) ** 2; if (e < b) { b = e; k = w; } }
      const s0 = this.at(k * this.step), dx = x - s0.x, dz = z - s0.z, along = dx * s0.tx + dz * s0.tz, s1 = this.at(k * this.step + along), side = (x - s1.x) * -s1.tz + (z - s1.z) * s1.tx, o = (j * N + i) * 4; d[o] = Math.sign(side) * Math.hypot(x - s1.x, z - s1.z); d[o + 1] = s1.y; d[o + 2] = this.wrap(k * this.step + along); d[o + 3] = this.bridge(d[o + 2]); }
    return d;
  }
  bridge(s) { let w = 0; for (const b of this.bridges) { let e = Math.abs(this.wrap(s) - b.s); e = Math.min(e, this.length - e); w = Math.max(w, smooth(b.half + 14, b.half - 10, e)); } return w; }
  /** How open the view is on a side: 0 deep forest, 1 vista. side +1 lake, -1 mountains. */
  open(s, side) {
    const f = this.wrap(s) / this.length, spans = side > 0 ? [[0.02, 0.095], [0.135, 0.24], [0.305, 0.42], [0.50, 0.59], [0.725, 0.80], [0.90, 0.985]] : [[0.065, 0.145], [0.245, 0.31], [0.43, 0.505], [0.65, 0.725], [0.80, 0.89], [0.93, 0.965]];
    let o = 0; for (const [a, b] of spans) o = Math.max(o, smooth(a - 0.006, a + 0.008, f) * smooth(b + 0.006, b - 0.008, f)); return Math.max(o, this.bridge(s)) * (0.92 + 0.08 * noise1(f * 90, side + 5));
  }
}
void clamp;
