// Through the telescope: up to the eye, a blink of dark, and then only the country outside the window.
import { clamp, smooth, noise1 } from '../geo/rng.js';
import { BAYS } from '../carriage/plan.js';
const LIFT = 0.55, SHUT = 0.8, OPEN = 1.3;

export class Scope {
  /** `side` and `z`: which window. */
  constructor(p, calm) { this.side = Math.sign(p[0]) || 1; const z = BAYS.reduce((a, b) => (Math.abs(b - p[2]) < Math.abs(a - p[2]) ? b : a)); this.p = [this.side * 1.47, 1.40, z]; this.t = 0; this.on = true; this.calm = calm; this.yaw = this.ty = 0; this.pitch = this.tp = 0.045; this.fov = this.tf = 13; this.clock = 0; }
  get through() { return this.t > SHUT; }
  get done() { return !this.on && this.t <= LIFT; }
  /** How wide the round picture is: 9 means there is none. */
  get iris() { const t = this.t; return t < LIFT ? 9 : t < SHUT ? 1.25 * (1 - smooth(LIFT, SHUT, t)) : 0.47 * smooth(SHUT, OPEN, t); }
  drag(dx, dy) { const k = (0.0030 * this.fov) / 58; this.ty += dx * k; this.tp += dy * k; this.hold(); }
  zoom(d) { this.tf = clamp(this.tf * Math.exp(d * 0.006), 7, 24); }
  hold() { this.ty = clamp(this.ty, -1.0, 1.0); this.tp = clamp(this.tp, -0.42, 0.8); }
  update(dt, keys) {
    this.t = this.on ? Math.min(OPEN, this.t + dt) : Math.max(0, this.t - dt * 1.5); this.clock += dt; const has = (...k) => (k.some((q) => keys.has(q)) ? 1 : 0), v = (dt * this.fov) / 26; this.ty -= (has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft')) * v; this.tp += (has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown')) * v; this.hold();
    const e = 1 - Math.exp(-dt * 9); this.yaw += (this.ty - this.yaw) * e; this.pitch += (this.tp - this.pitch) * e; this.fov += (this.tf - this.fov) * (1 - Math.exp(-dt * 6));
  }
  /** The eye, for as long as it is at the glass. */
  pose() { const s = this.calm ? 0 : (this.fov / 13) * 0.0016, a = -this.side * Math.PI / 2 + this.yaw + s * noise1(this.clock * 0.7, 21), b = this.pitch + s * noise1(this.clock * 0.9, 22), c = Math.cos(b), p = this.p; return { p: [...p], q: [p[0] - Math.sin(a) * c, p[1] + Math.sin(b), p[2] - Math.cos(a) * c], fov: this.fov, focus: 900, aperture: 0, roll: 0 }; }
}
