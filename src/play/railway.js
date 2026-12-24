// The toy train's branch line: once round the snow globe and the cocoa, then home.
import * as THREE from 'three';
import { mix, smooth } from '../geo/rng.js';
const LOOP = [[-0.2, 0.2], [0, 0.15], [0.1, 0.04], [0.135, -0.08], [0.1, -0.2], [0, -0.275], [-0.15, -0.29], [-0.3, -0.285], [-0.375, -0.2], [-0.385, -0.05], [-0.385, 0.08], [-0.35, 0.235]], UP = new THREE.Vector3(0, 1, 0);

export class Railway {
  constructor(interior, cars) {
    this.I = interior; this.cars = cars.map((i) => ({ i, it: interior.car.items[i - 1], a: 0 })); const o = this.cars.find((c) => c.it.along === 0).it.p, home = [o[0] + 0.2, o[2] - 0.2], y = o[1]; // the table's own middle
    const curve = new THREE.CatmullRomCurve3(LOOP.map(([x, z]) => new THREE.Vector3(home[0] + x, y, home[1] + z)), true, 'centripetal'); curve.arcLengthDivisions = 600; this.L = curve.getLength(); const N = 480; this.path = Array.from({ length: N }, (_, k) => curve.getPointAt(k / N)); this.s = 0; this.v = 0; this.on = false; this.puffed = 0;
    for (const c of this.cars) { const M = c.it.M.elements; c.yaw = Math.atan2(-M[2], M[0]); c.wheels = interior.car.items.flatMap((p, k) => (p.name === 'wheel' && p.parent === c.i ? [k + 1] : [])); }
  }
  /** Start off, or whistle and stop where you are asked to: at home. */
  go() { this.on = true; if (this.s >= this.L) this.s = 0; }
  at(s) { const N = this.path.length, q = ((((s / this.L) % 1) + 1) % 1) * N, i = Math.floor(q), f = q - i; return this.path[i].clone().lerp(this.path[(i + 1) % N], f); }
  update(dt, puff, sound) {
    if (!this.on) return; const left = this.L - this.s, want = Math.min(0.17, 0.02 + Math.sqrt(2 * 0.09 * Math.max(0, left))); this.v += Math.max(-0.4 * dt, Math.min(0.10 * dt, want - this.v)); this.s += this.v * dt; let done = false; if (this.s >= this.L - 0.0005) { this.s = this.L; this.v = 0; done = true; }
    const near = Math.min(this.s, this.L - this.s), w = smooth(0, 0.10, near); // ease between where it was set down and the line itself
    for (const c of this.cars) { const s = this.s + c.it.along, p = this.at(s), a = this.at(s + 0.022), b = this.at(s - 0.022); let yaw = Math.atan2(-(a.z - b.z), a.x - b.x) - c.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)) * w; const q = new THREE.Quaternion().setFromAxisAngle(UP, done ? 0 : yaw), rest = new THREE.Vector3(...c.it.p), P = done ? rest.clone() : new THREE.Vector3(mix(rest.x, p.x, w), rest.y, mix(rest.z, p.z, w)); this.I.place(c.i, q, P.clone().sub(rest.clone().applyQuaternion(q)), 0); for (const k of c.wheels) this.I.turn(k, (-this.s / this.I.car.items[k - 1].radius) % (2 * Math.PI)); }
    if ((this.puffed += this.v * dt) > 0.05) { this.puffed = 0; const f = this.I.car.anchors.funnel, p = this.I.whereIs(f.p, f.item); puff(p); sound('chuff', p, 0.16); }
    if (done) { this.on = false; this.s = 0; }
  }
}
