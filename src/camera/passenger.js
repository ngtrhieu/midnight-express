// You: walking the aisle, choosing a seat, looking around.
import { clamp, mix, smooth, noise1 } from '../geo/rng.js';
import { BAYS } from '../carriage/plan.js';
const EYE = 1.56, SIT = 1.2, AISLE = 0.33, END = 5.95, NONE = new Set();
export const SEATS = BAYS.flatMap((z) => [-1, 1].flatMap((s) => [-1, 1].map((f) => ({ x: s * 1.12, z: z + f * 0.70, s, f, bay: z }))));

export class Passenger {
  constructor(canvas, onWake) {
    this.p = [0, EYE, 3]; this.v = [0, 0]; this.yaw = 0; this.pitch = 0; this.ty = 0; this.tp = 0; this.keys = new Set(); this.seat = null; this.go = null; this.bob = 0; this.lean = [0, 0]; this.fov = 58; this.tf = 58; this.focus = 3; this.on = false; let drag = null, two = null; const pts = new Map();
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); this.pair = false; two = pts.size === 2 ? { far: 0, at: performance.now() } : pts.size > 2 ? null : two; if (pts.size === 1) two = null; drag = { x: e.clientX, y: e.clientY, far: 0, at: performance.now() }; });
    canvas.addEventListener('pointermove', (e) => { const was = pts.get(e.pointerId); if (!was) { this.hover = [e.clientX, e.clientY]; return; } if (pts.size === 2) { if (two) two.far += Math.hypot(e.clientX - was.clientX, e.clientY - was.clientY); const o = [...pts.values()].find((q) => q.pointerId !== e.pointerId), d = (q) => Math.hypot(q.clientX - o.clientX, q.clientY - o.clientY); this.zoom(d(was) - d(e)); pts.set(e.pointerId, e); return; } const dx = e.clientX - was.clientX, dy = e.clientY - was.clientY; pts.set(e.pointerId, e); drag.far += Math.hypot(dx, dy); if (drag.far > 5) { if (!this.on) onWake(); if (this.turning?.(dx, dy)) return; const k = (this.fov / 58) * (e.pointerType === 'touch' ? 0.0042 : 0.0030); this.ty += dx * k; this.tp = clamp(this.tp + dy * k, -1.35, 1.35); } });
    const up = (e) => { const held = pts.delete(e.pointerId), tap = (this.tapped = !!(held && drag && !two && drag.far <= 5 && !pts.size && performance.now() - drag.at < 500)); this.pair = !!(held && two && !pts.size && e.type === 'pointerup' && two.far < 24 && performance.now() - two.at < 500); if (tap && e.type === 'pointerup') { if (!this.on) onWake(); this.tap = [e.clientX, e.clientY]; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!this.on) onWake(); this.zoom(e.deltaY * 0.25); }, { passive: false });
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.code; if (/^(Key[WASDQE]|Arrow)/.test(k)) { if (!this.on) onWake(); this.keys.add(k); if (k === 'KeyE' && !e.repeat && !this.putDown?.()) this.seat ? this.stand() : this.sit(this.nearest()); e.preventDefault(); } }); addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  zoom(d) { if (this.zooming?.(d)) return; this.tf = clamp(this.tf + d * 0.08, 24, 72); }
  /** Take over from wherever the film's camera happened to be. */
  take(pose, view) { this.on = true; this.p = [...pose.p]; const d = [pose.q[0] - pose.p[0], pose.q[1] - pose.p[1], pose.q[2] - pose.p[2]], l = Math.hypot(...d); this.yaw = this.ty = Math.atan2(-d[0], -d[2]); this.pitch = this.tp = Math.asin(d[1] / l); this.fov = pose.fov; this.tf = 58; this.seat = null; this.v = [0, 0]; this.go = null; const near = this.nearest(); if (Math.abs(this.p[0]) > 0.75 && near) this.sit(near, true); void view; }
  nearest() { let b = null, m = 9; for (const s of SEATS) { if (this.taken?.(s)) continue; const dx = s.x - this.p[0], dz = s.z - this.p[2], look = -(dx * Math.sin(this.ty) + dz * Math.cos(this.ty)), d = Math.hypot(dx, dz) - look * 0.5; if (d < m) { m = d; b = s; } } return b; }
  sit(s, keep) { if (!s) return; this.seat = s; this.lean = [0, 0]; this.go = null; if (!keep) { const want = Math.atan2(-(s.s * 1.7 - s.x), s.f * 0.75); this.ty = this.ty + ((((want - this.ty + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI; this.tp = -0.05; } }
  stand() { this.seat = null; }
  /** What lies under a screen point: a seat, or a place on the carpet. */
  pick(ray) {
    const { o, d } = ray; let t = 9, hit = null; for (const s of SEATS) { const lo = [s.s > 0 ? 0.56 : -1.56, 0.05, Math.min(s.bay + s.f * 0.42, s.bay + s.f * 1.06)], hi = [s.s > 0 ? 1.56 : -0.56, 1.22, Math.max(s.bay + s.f * 0.42, s.bay + s.f * 1.06)]; let a = 0.05, b = t; for (let i = 0; i < 3; i++) { const q0 = (lo[i] - o[i]) / d[i], q1 = (hi[i] - o[i]) / d[i]; a = Math.max(a, Math.min(q0, q1)); b = Math.min(b, Math.max(q0, q1)); } if (a < b && s !== this.seat && !this.taken?.(s)) { t = a; hit = { seat: s }; } }
    if (d[1] < 0) { const k = -o[1] / d[1], x = o[0] + d[0] * k, z = o[2] + d[2] * k; if (k < t && Math.abs(x) < 0.58 && Math.abs(z) < 6.4) hit = { floor: clamp(z, -END, END) }; } return hit;
  }
  update(dt, calm) {
    const K = this.still ? NONE : this.keys, s = Math.sin(this.ty), c = Math.cos(this.ty); let f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), r = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0); this.ty -= ((K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0)) * dt * 1.5; const ease = (a, b, k) => a + (b - a) * (1 - Math.exp(-dt * k));
    if (this.seat) { const S = this.seat; this.lean[0] = clamp(this.lean[0] + (-s * f + c * r) * dt * 0.5, S.s > 0 ? -0.35 : -0.33, S.s > 0 ? 0.33 : 0.35); this.lean[1] = clamp(this.lean[1] + (-c * f - s * r) * dt * 0.5, S.f > 0 ? -0.34 : -0.12, S.f > 0 ? 0.12 : 0.34); const k = 2.6; this.p[0] = ease(this.p[0], S.x + this.lean[0], k); this.p[2] = ease(this.p[2], S.z + this.lean[1], k); this.p[1] = ease(this.p[1], SIT, 2.8); this.v = [0, 0]; }
    else {
      const sp = 1.15; let vx = (-s * f + c * r) * sp, vz = (-c * f - s * r) * sp; if (f || r) this.go = null; if (this.go != null) { const d = this.go - this.p[2]; if (Math.abs(d) < 0.03) this.go = null; else vz = clamp(d * 2.2, -sp, sp); } this.v[0] = ease(this.v[0], vx, 6); this.v[1] = ease(this.v[1], vz, 6); const inAisle = Math.abs(this.p[0]) <= AISLE + 0.02; this.p[0] += this.v[0] * dt; if (inAisle) this.p[2] = clamp(this.p[2] + this.v[1] * dt, -END, END); if (Math.abs(this.p[0]) > AISLE) this.p[0] = ease(this.p[0], Math.sign(this.p[0]) * AISLE, 4); this.bob += Math.hypot(...this.v) * dt * 5.6; this.p[1] = ease(this.p[1], EYE, 3); }
    this.yaw = ease(this.yaw, this.ty, 11); this.pitch = ease(this.pitch, this.tp, 11); this.fov = ease(this.fov, this.tf, 6); const walk = clamp(Math.hypot(...this.v) / 1.1), n = calm ? 0 : 1, t = performance.now() / 1000;
    const p = [this.p[0] + (Math.sin(this.bob) * 0.008 * walk + noise1(t * 0.5, 1) * 0.004) * n, this.p[1] + (Math.sin(this.bob * 2) * 0.010 * walk + noise1(t * 0.6, 2) * 0.004) * n, this.p[2]], cp = Math.cos(this.pitch); return { p, q: [p[0] - Math.sin(this.yaw) * cp, p[1] + Math.sin(this.pitch), p[2] - Math.cos(this.yaw) * cp], fov: this.fov, focus: this.focus, aperture: 0.0014, roll: noise1(t * 0.35, 5) * 0.003 * n };
  }
}
void mix; void smooth;
