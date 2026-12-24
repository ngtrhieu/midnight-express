// How the carriage rides. Every wheel finds every rail joint, and now and then a worse place in the line.
// The picture, the tea and the sound all listen to the same blows, so they always agree.
import { mix, noise1 } from '../geo/rng.js';
export const RAIL = 18.29, AXLES = [-5.95, -3.55, 3.55, 5.95]; // sixty-foot rails; metres from the middle of the carriage, front first
const ROUGH = 47, G = 9.81;

const spring = (hz, zeta) => ({ x: 0, v: 0, w: hz * Math.PI * 2, z: zeta });
const step = (s, h) => { s.v += (-s.w * s.w * s.x - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; };

export class Ride {
  constructor() {
    this.far = 0; this.k = 1; this.t = 0; this.kick = { x: 0, y: 0, z: 0 }; this.hit = 0;
    this.heave = spring(1.7, 0.24); this.side = spring(1.35, 0.22); this.roll = spring(1.15, 0.2); this.pitch = spring(1.9, 0.24); // the body on its long springs
    this.buzz = spring(8.5, 0.15); this.shiver = spring(6.4, 0.16); // the floor itself
    this.head = { x: 0, y: 0, pitch: 0, roll: 0 };
  }
  /** Everything one axle will strike between two distances: calls back with where, and how hard. */
  marks(from, to, z, fn) {
    for (let n = Math.ceil((from - z) / RAIL); n * RAIL + z < to; n++) fn(n * RAIL + z, 0.72 + 0.28 * noise1(n * 3.7, 77), n);
    for (let n = Math.floor((from - z) / ROUGH); n * ROUGH + z < to; n++) { if (noise1(n, 78) < 0.35) continue; const d = (n + 0.5 + 0.4 * noise1(n, 79)) * ROUGH + z; if (d >= from && d < to) fn(d, 1.8 + 0.5 * noise1(n, 80), n + 7919); }
  }
  /** `k` scales what you see and feel; people who ask for less motion get very little. */
  update(dt, speed, k = 1) {
    const was = this.far, v = speed / 20; this.far += speed * dt; this.t += dt; this.k = k; this.hit = 0; const kick = this.kick; kick.x = kick.y = kick.z = 0;
    if (dt > 0) AXLES.forEach((z, i) => this.marks(was, this.far, z, (d, s, n) => {
      const e = s * s * v, a = noise1(n, 83 + i), side = Math.sign(a) * (0.45 + 0.55 * Math.abs(a)); this.hit = Math.max(this.hit, s);
      this.buzz.v += 0.05 * e; this.heave.v += 0.021 * e; this.pitch.v += (z < 0 ? 1 : -1) * 0.0085 * e; this.roll.v += side * 0.0075 * e; this.side.v += side * 0.015 * e; this.shiver.v += side * 0.030 * e;
      kick.x += side * 0.017 * e; kick.y += 0.05 * e; kick.z += noise1(n, 91 + i) * 0.012 * e;
    }));
    const n = Math.max(1, Math.ceil(dt * 240)); for (let i = 0; i < n; i++) for (const s of [this.heave, this.side, this.roll, this.pitch, this.buzz, this.shiver]) step(s, dt / n);
    // The steady grain of the rail under everything.
    const rough = v * (0.6 + 0.4 * noise1(this.far * 0.013, 85)), fine = rough * (noise1(this.t * 13.1, 86) + 0.6 * noise1(this.t * 21.7, 87)); this.grain = rough;
    const y = this.buzz.x + fine * 0.00028, x = this.shiver.x + rough * noise1(this.t * 9.3, 88) * 0.0002;
    this.out = { x: (this.side.x + x) * k, y: (this.heave.x + y) * k, roll: this.roll.x * k, pitch: this.pitch.x * k }; // the carriage, against the ground
    this.head.x = -(this.side.x * 0.6 + x * 0.5) * k; this.head.y = -(this.heave.x * 0.6 + y * 0.5) * k; this.head.pitch = -y * 0.85 * k; this.head.roll = -(this.roll.x * 0.5 + x * 0.5) * k; // you, against the carriage: heads are heavy, and lag
  }
}

export const ITEM_ROWS = 5; // rest and size | rattle | glow, nod | turn | shift, held
/** Everything loose on the tables: glasses that rock, flowers that nod, drinks that slop. */
export class Rattle {
  constructor(items) {
    if (items.length > 255) throw new Error('Too many loose things.'); this.data = new Float32Array(256 * ITEM_ROWS * 4); this.items = items;
    items.forEach((q, i) => { const o = (i + 1) * 4, h = (n) => noise1(i * 7.3 + 0.5, n) * 0.5 + 0.5; this.data.set([...q.p, q.R], o); this.data[(768 + i + 1) * 4 + 3] = 1; q.still = 1; q.h = h; q.f = q.liquid ? 0 : mix(6.5, 10.5, h(3)); q.a = [spring(q.f, 0.10), spring(q.f * 1.07, 0.10), spring(q.f * 0.8, 0.16)]; q.b = [spring(mix(1.9, 3.1, h(4)), 0.11), spring(mix(1.9, 3.1, h(5)), 0.11)]; if (q.liquid) { const w = Math.sqrt((1.84 * G / q.R) * Math.tanh((1.84 * q.deep) / q.R)); q.a = [0, 1].map((j) => ({ x: 0, v: 0, w: w * (1 + j * 0.02), z: 0.045 })); q.ring = 0; } q.n = 0; });
  }
  /** `ax`, `az`: the steady push of curves and sway, in m/s². */
  update(dt, ride, ax, az) {
    if (!(dt > 0)) return; const D = this.data, K = ride.kick, E = K.y / 0.05, soft = (x, m) => m * Math.tanh(x / m), n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, k = 0.3 + 0.7 * ride.k;
    this.items.forEach((q, i) => {
      if (q.part || q.name === 'card') return; const o1 = (256 + i + 1) * 4, o2 = (512 + i + 1) * 4;
      if (q.liquid) {
        const [a, b] = q.a, g = (a.w * a.w) / G; a.v -= g * K.x; b.v -= g * K.z; const ta = -ax / G, tb = -az / G; for (let j = 0; j < n; j++) { a.x -= ta; b.x -= tb; step(a, h); step(b, h); a.x += ta; b.x += tb; }
        q.ring = Math.min(1.6, q.ring * Math.exp(-dt * 2.3) + 0.5 * E); D[o1] = soft(a.x, 0.12) * k; D[o1 + 1] = soft(b.x, 0.12) * k; D[o1 + 2] = (q.ring + 0.10 * ride.grain) * k; D[o1 + 3] = ride.t * 31 + i * 2.1; return;
      }
      if (E > 0) { q.n++; const r = (s) => noise1(q.n * 1.37 + i * 11.1, s), take = 0.35 + 0.65 * Math.abs(r(5)); const A = 0.012 * q.amt * E * take; q.a[0].v += q.a[0].w * A * r(1) * 1.5; q.a[1].v += q.a[1].w * A * r(2) * 1.5; q.a[2].v += q.a[2].w * A * r(3) * 0.8; }
      q.b[0].v -= K.x * 2.2 + ax * 0.10 * dt * 9; q.b[1].v -= K.z * 2.2 + az * 0.10 * dt * 9; for (let j = 0; j < n; j++) { for (const s of q.a) step(s, h); for (const s of q.b) step(s, h); }
      const m = k * q.still, fine = 0.0009 * q.amt * ride.grain, tx = soft(q.a[0].x + fine * noise1(ride.t * 17 + i * 3.1, 1), 0.07) * m, tz = soft(q.a[1].x + fine * noise1(ride.t * 15 + i * 5.3, 2), 0.07) * m;
      D[o1] = tx; D[o1 + 1] = tz; D[o1 + 2] = Math.hypot(tx, tz) * q.R; D[o1 + 3] = soft(q.a[2].x, 0.04) * m; D[o2 + 2] = soft(q.b[0].x, 0.02) * m; D[o2 + 3] = soft(q.b[1].x, 0.02) * m;
    });
  }
  /** A fingertip against something: it rocks where it stands. */
  poke(i, hard = 1) { const q = this.items[i - 1]; q.n++; const r = (s) => noise1(q.n * 1.37 + i * 11.1, s); q.a[0].v += q.a[0].w * 0.035 * hard * (r(1) > 0 ? 1 : -1); q.a[1].v += q.a[1].w * 0.035 * hard * r(2); q.a[2].v += q.a[2].w * 0.02 * hard; }
}
