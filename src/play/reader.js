// Reading the novel: one loose leaf, and four sides of print that change places under it.
import { PAGE, SPREADS, leaf, printed } from '../carriage/novel.js';
import { paperUV } from '../carriage/plan.js';
import { clamp, smooth } from '../geo/rng.js';

export class Reader {
  constructor(interior) {
    this.I = interior; const it = (this.it = interior.car.items.find((q) => q.name === 'novel')), m = interior.opaque.children.find((q) => q.name === 'paper' && q.chunk === it.chunk); this.g = m.geometry; this.n = 0; this.t = PAGE.rest; this.go = null; this.open = false;
    const M = it.M.elements; this.M = M; this.uv = {}; // where on its own page each corner of paper lies, kept so that other pages can be printed there
    const old = printed(0), un = (cell) => { const f = paperUV(cell), a = f(0, 0), b = f(1, 1); return (u, v) => [(u - a[0]) / (b[0] - a[0]), (v - a[1]) / (b[1] - a[1])]; }, U = this.g.getAttribute('uv').array; ['left', 'recto', 'verso', 'under'].forEach((s, k) => { const [a, b] = it.sheets[s], f = un(old[k]), o = []; for (let i = a; i < b; i++) o.push(...f(U[i * 2], U[i * 2 + 1])); this.uv[s] = o; });
  }
  /** Print spread n on the open book. */
  print(n) { this.n = n; const at = this.g.getAttribute('uv'); printed(n).forEach((cell, k) => { const s = ['left', 'recto', 'verso', 'under'][k], [a, b] = this.it.sheets[s], f = paperUV(cell), o = this.uv[s]; for (let i = a; i < b; i++) { const [u, v] = f(o[(i - a) * 2], o[(i - a) * 2 + 1]); at.array[i * 2] = u; at.array[i * 2 + 1] = v; } at.addUpdateRange(a * 2, (b - a) * 2); }); at.needsUpdate = true; }
  /** Bend the leaf to where it is, t of the way over. */
  bend(t) {
    this.t = t; const L = leaf(t), N = PAGE.nu, P = this.g.getAttribute('position'), R = this.g.getAttribute('normal'), M = this.M; for (const [s, side] of [['recto', 1], ['verso', -1]]) { const [a, b] = this.it.sheets[s]; for (let i = a; i < b; i++) { const k = i - a, c = k % (N + 1), v = Math.floor(k / (N + 1)) / PAGE.nv, p = L[Math.max(0, c - 1)], q = L[Math.min(N, c + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (p[1] - q[1]) / l, ny = (q[0] - p[0]) / l, o = side > 0 ? 0.0001 : -0.0001, x = L[c][0] + nx * o, y = L[c][1] + ny * o, z = (v - 0.5) * PAGE.H * 0.998; for (let j = 0; j < 3; j++) { P.array[i * 3 + j] = M[j] * x + M[j + 4] * y + M[j + 8] * z + M[j + 12]; R.array[i * 4 + j] = Math.round((M[j] * nx + M[j + 4] * ny) * side * 32767); } } P.addUpdateRange(a * 3, (b - a) * 3); R.addUpdateRange(a * 4, (b - a) * 4); } P.needsUpdate = R.needsUpdate = true;
  }
  /** Turn a page on (1) or back (-1). Says no at the covers. */
  turn(d) { if (this.go) { if (this.go.d === d) this.go.more = d; return true; } if (d > 0 ? this.n >= SPREADS - 1 : this.n <= 0) return false; if (d < 0) { this.print(this.n - 1); this.bend(1); } else if (this.t > 0.001) this.bend(this.t); this.go = { d, from: d > 0 ? this.t : 1, k: 0 }; return true; }
  /** Held: the leaf lies flat to be read. Put down: it lifts a little again, as it was found. */
  update(dt, held) {
    const g = this.go; if (g) { g.k = Math.min(1, g.k + dt / 0.72); const e = smooth(0, 1, g.k); this.bend(g.d > 0 ? g.from + (1 - g.from) * e : 1 - e); if (g.k < 1) return; this.go = null; if (g.d > 0) { this.print(this.n + 1); this.bend(0); } if (g.more) this.turn(g.more); return; }
    const to = held ? 0 : PAGE.rest; if (Math.abs(to - this.t) < 1e-4) return; const d = clamp(to - this.t, -dt * 0.5, dt * 0.5); this.bend(this.t + d);
  }
}
