// The film: a list of composed moves, chosen to suit whatever is outside the window just now.
import { clamp, mix, smooth, noise1, rng } from '../geo/rng.js';

const V = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const move = (a, b, o = {}) => (t) => ({ p: V(a.p, b.p, t), q: V(a.q, b.q, t), fov: mix(a.fov ?? 40, b.fov ?? a.fov ?? 40, t), focus: mix(a.focus, b.focus ?? a.focus, o.pull ? smooth(o.pull[0], o.pull[1], t) : t), aperture: o.ap ?? 0.0035, lamps: o.lamps ?? 1 });
const day = (v) => clamp(v.moon), R = (v) => v.right, L = (v) => v.left;
/** want(view) is how much this shot suits the scenery: view = {right, left, bridge, moon, moonSide, curve}. */
export const SHOTS = [
  { name: 'arrival', kind: 'wide', secs: 15, want: () => 0.55, at: move({ p: [0, 1.52, 5.7], q: [0, 1.36, -4], fov: 50, focus: 4.2 }, { p: [0, 1.40, 3.0], q: [0, 1.30, -5], fov: 47, focus: 4.4 }, { ap: 0.002 }) },
  { name: 'reading', kind: 'table', secs: 15, want: () => 0.7, at: move({ p: [0.30, 1.30, 0.86], q: [1.36, 0.92, -0.22], fov: 40, focus: 1.05 }, { p: [0.44, 1.16, 0.62], q: [1.32, 0.93, -0.20], fov: 38, focus: 0.86 }) },
  { name: 'window-right', kind: 'view', secs: 18, want: (v) => R(v) * 1.5 - 0.2, at: move({ p: [0.72, 1.20, 0.62], q: [1.75, 1.20, -0.42], fov: 46, focus: 0.9 }, { p: [1.02, 1.25, 0.34], q: [1.90, 1.30, -0.55], fov: 48, focus: 40 }, { pull: [0.18, 0.5], ap: 0.0045 }) },
  { name: 'curve-right', kind: 'curve', secs: 16, want: (v) => (v.curve > 0.0014 ? 2.0 * R(v) : 0), at: move({ p: [1.555, 1.40, 0.60], q: [2.15, 1.40, -1.60], fov: 46, focus: 60 }, { p: [1.585, 1.37, 0.655], q: [2.06, 1.39, -1.70], fov: 40, focus: 80 }, { ap: 0.0012, lamps: 0.16 }) },
  { name: 'curve-left', kind: 'curve', secs: 14, want: (v) => (v.curve < -0.0014 ? 2.0 * L(v) : 0), at: move({ p: [-1.555, 1.40, 2.80], q: [-2.15, 1.40, 0.60], fov: 46, focus: 60 }, { p: [-1.585, 1.37, 2.855], q: [-2.06, 1.39, 0.50], fov: 40, focus: 80 }, { ap: 0.0012, lamps: 0.16 }) },
  { name: 'toys', kind: 'table', secs: 13, want: () => 0.6, at: move({ p: [0.50, 1.10, -1.60], q: [1.16, 0.82, -2.30], fov: 38, focus: 0.82 }, { p: [0.60, 1.02, -1.80], q: [1.16, 0.83, -2.28], fov: 36, focus: 0.66 }) },
  { name: 'chess', kind: 'table', secs: 13, want: () => 0.6, at: move({ p: [-0.40, 1.12, -1.66], q: [-1.12, 0.80, -2.24], fov: 38, focus: 0.84 }, { p: [-0.52, 0.98, -1.76], q: [-1.12, 0.80, -2.22], fov: 36, focus: 0.66 }) },
  { name: 'stars', kind: 'wide', secs: 13, want: () => 0.55, at: move({ p: [0.10, 1.22, 2.7], q: [0, 2.72, 0.75], fov: 50, focus: 1.9 }, { p: [-0.05, 1.28, 1.6], q: [0, 2.72, -0.35], fov: 50, focus: 1.9 }, { ap: 0.002 }) },
  { name: 'chart', kind: 'table', secs: 13, want: () => 0.6, at: move({ p: [0.44, 1.26, 2.86], q: [1.02, 0.78, 2.16], fov: 40, focus: 0.9 }, { p: [0.62, 1.12, 2.72], q: [1.05, 0.79, 2.18], fov: 37, focus: 0.72 }) },
  { name: 'letters', kind: 'table', secs: 13, want: () => 0.6, at: move({ p: [-0.40, 1.22, 2.84], q: [-1.10, 0.80, 2.14], fov: 40, focus: 0.96 }, { p: [-0.56, 1.08, 2.70], q: [-1.12, 0.81, 2.14], fov: 37, focus: 0.76 }) },
  { name: 'window-left', kind: 'view', secs: 16, want: (v) => L(v) * 1.35 - 0.15, at: move({ p: [-0.55, 1.22, 0.70], q: [-1.75, 1.22, -0.30], fov: 47, focus: 0.95 }, { p: [-0.92, 1.26, 0.42], q: [-1.90, 1.34, -0.50], fov: 48, focus: 40 }, { pull: [0.18, 0.5], ap: 0.0045 }) },
  { name: 'moonlit-right', kind: 'moon', secs: 20, want: (v) => (v.moonSide > 0.6 ? day(v) * 1.45 * (0.6 + 0.4 * R(v)) : 0), at: move({ p: [-0.42, 1.38, 1.45], q: [1.2, 1.02, -0.85], fov: 52, focus: 2.2 }, { p: [-0.20, 1.34, 1.0], q: [1.2, 1.03, -1.05], fov: 50, focus: 1.9 }, { ap: 0.0022, lamps: 0.10 }) },
  { name: 'moonlit-left', kind: 'moon', secs: 20, want: (v) => (v.moonSide < -0.6 ? day(v) * 1.45 * (0.6 + 0.4 * L(v)) : 0), at: move({ p: [0.42, 1.40, 1.45], q: [-1.2, 1.00, -0.85], fov: 52, focus: 2.2 }, { p: [0.20, 1.36, 1.0], q: [-1.2, 1.02, -1.05], fov: 50, focus: 1.9 }, { ap: 0.0022, lamps: 0.10 }) },
  { name: 'moonbeams', kind: 'moon', secs: 16, want: (v) => (Math.abs(v.moonSide) > 0.6 ? day(v) * 1.15 : 0), at: move({ p: [0, 1.50, 4.4], q: [0, 1.10, -2], fov: 50, focus: 3.4 }, { p: [0, 1.42, 2.6], q: [0, 1.12, -4], fov: 48, focus: 3.4 }, { ap: 0.002, lamps: 0.10 }) },
  { name: 'dinner', kind: 'table', secs: 13, want: () => 0.55, at: move({ p: [0.42, 1.24, 5.08], q: [1.12, 0.86, 4.34], fov: 40, focus: 0.95 }, { p: [0.52, 1.10, 4.92], q: [1.12, 0.87, 4.34], fov: 37, focus: 0.78 }) },
  { name: 'champagne', kind: 'table', secs: 12, want: () => 0.55, at: move({ p: [-0.38, 1.18, 0.66], q: [-1.12, 0.86, -0.02], fov: 40, focus: 0.98 }, { p: [-0.50, 1.06, 0.52], q: [-1.14, 0.87, -0.04], fov: 37, focus: 0.8 }) },
  { name: 'roses', kind: 'table', secs: 12, want: () => 0.55, at: move({ p: [-0.38, 1.20, -3.70], q: [-1.12, 0.87, -4.42], fov: 40, focus: 1.0 }, { p: [-0.50, 1.06, -3.86], q: [-1.12, 0.88, -4.42], fov: 37, focus: 0.8 }) },
  { name: 'carpet', kind: 'wide', secs: 13, want: () => 0.45, at: move({ p: [0.12, 0.42, 4.6], q: [0, 0.86, -3], fov: 44, focus: 2.6 }, { p: [0.04, 0.62, 2.6], q: [0, 1.0, -5], fov: 44, focus: 2.8 }, { ap: 0.0035 }) },
  { name: 'door', kind: 'wide', secs: 12, want: () => 0.4, at: move({ p: [0.12, 1.45, -3.0], q: [0, 1.42, -6.5], fov: 40, focus: 3.4 }, { p: [0, 1.45, -4.5], q: [0, 1.46, -6.5], fov: 38, focus: 2.0 }, { ap: 0.0025 }) },
  { name: 'gramophone', kind: 'table', secs: 13, want: () => 0.6, at: move({ p: [0.16, 1.56, -5.62], q: [1.28, 1.22, -6.0], fov: 46, focus: 1.25 }, { p: [0.42, 1.44, -5.72], q: [1.28, 1.16, -6.0], fov: 42, focus: 0.98 }) },
  { name: 'seat', kind: 'view', secs: 20, want: (v) => R(v) * 1.2 + 0.1, at: move({ p: [0.98, 1.20, 0.72], q: [1.62, 1.06, -0.75], fov: 54, focus: 1.3 }, { p: [1.10, 1.21, 0.70], q: [1.80, 1.14, -0.55], fov: 54, focus: 1.2 }, { ap: 0.0025 }) },
];

export class Director {
  constructor(world, pipe, calm) { this.w = world; this.pipe = pipe; this.calm = calm; this.r = rng(Date.now() & 0xffff); this.recent = []; this.age = 0; this.shot = null; }
  choose() {
    const v = this.w.view(this.w.s), late = this.w.view(this.w.s + this.w.speed * 14); for (const k of ['right', 'left']) v[k] = Math.min(v[k], late[k]); v.curve = Math.abs(late.curve) < Math.abs(v.curve) ? late.curve : v.curve; const last = this.shot; let best = null, top = -9; for (const s of SHOTS) { const ago = this.recent.lastIndexOf(s.name), since = ago < 0 ? 99 : this.recent.length - ago; let q = s.want(v) + this.r() * 0.55 - (since < SHOTS.length * 0.55 ? 3 * (1 - since / (SHOTS.length * 0.6)) : 0); if (last && last.kind === s.kind) q -= 0.7; if (q > top) { top = q; best = s; } } return best;
  }
  cut(shot = this.recent.length ? this.choose() : SHOTS[0]) { if (this.shot) { this.pipe.hold(); this.fade = 1; } else this.fade = 0; this.shot = shot; this.age = 0; this.seed = this.r() * 99; this.recent.push(shot.name); if (this.recent.length > 40) this.recent.shift(); }
  /** Returns the pose for this frame. */
  update(dt, S) {
    if (!this.shot || this.age > this.shot.secs) this.cut(); this.age += dt; const k = clamp(this.age / this.shot.secs), e = mix(k, smooth(0, 1, k), 0.35), o = this.shot.at(e), t = this.age, n = this.calm ? 0 : 1, a = (f, q) => noise1(t * f + this.seed, q) * n; // the operator is standing on a moving train
    o.p = [o.p[0] + a(0.5, 1) * 0.006, o.p[1] + a(0.6, 2) * 0.005 + a(2.3, 3) * 0.0010, o.p[2] + a(0.4, 4) * 0.006]; o.q = [o.q[0] + a(0.45, 5) * 0.009, o.q[1] + a(0.55, 6) * 0.008 + a(2.7, 8) * 0.0018, o.q[2] + a(0.35, 7) * 0.009]; o.roll = a(0.3, 9) * 0.0035;
    this.fade = Math.max(0, this.fade - dt / 1.7); S.fade = smooth(0, 1, this.fade); return o;
  }
}
