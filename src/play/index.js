// Hands. What a click finds, and what each thing does about it.
import * as THREE from 'three';
import { clamp, mix, smooth, noise1 } from '../geo/rng.js';
import { BAYS } from '../carriage/plan.js';
import { ARM } from '../carriage/gramophone.js';
import { Railway } from './railway.js';
import { Game } from './game.js';

const V = THREE.Vector3, Q = THREE.Quaternion, REACH = 3.2, Y = new V(0, 1, 0);
// Things to pick up: how far from your eye, how they face you, and what there is to say about them.
const HELD = {
  novel: { far: 0.40, flat: 1, say: 'The Railway That Went Past the Map, open at chapter nine' }, letter: { far: 0.31, flat: 1, say: 'A letter, not yet folded', sound: 'paper' }, envelope: { far: 0.30, flat: 1, say: 'The seal is still soft', sound: 'paper' }, ticket: { far: 0.24, flat: 1, say: 'Single, to wherever it goes', sound: 'paper' },
  menu: { far: 0.34, stand: 1, say: 'Supper is served until morning', sound: 'paper' }, watch: { far: 0.15, flat: 1, say: 'It keeps your own time' }, compass: { far: 0.20, flat: 0.8, say: 'North stays put. The train does the turning' }, magnifier: { far: 0.30, flat: 1, say: 'For the very small stars' }, spectacles: { far: 0.28, stand: 1, say: 'Somebody will be looking for these' },
  telescope: { far: 0.46, stand: 1, say: 'Brass, and still warm from the last hand' }, book: { far: 0.42, flat: 0.85, say: 'Well read' }, hat: { far: 0.50, stand: 1, say: 'Silk, size seven and an eighth' }, gloves: { far: 0.36, flat: 0.8, say: 'Kid leather, left on purpose' }, gift: { far: 0.42, stand: 1, say: 'Not until the twenty-fifth' },
  globe: { far: 0.34, stand: 1, say: 'Drag quickly to shake it' }, tea: { far: 0.30, level: 1, say: 'Hot. Mind the bends', sound: 'china' }, cocoa: { far: 0.32, level: 1, say: 'Five marshmallows', sound: 'china' },
};
const RINGS = { glass: 'glass', china: 'china', silver: 'silver' };
const BODY = { table: [0.13, 0.13, 0.32], wall: [0.075, 0.12, 0.16], roof: [0.14, 0.14, 0.14] }; // lamps, as upright drums: radius, up, down

export class Play {
  constructor({ interior, world, sound, me, tell, calm, touch }) {
    Object.assign(this, { I: interior, w: world, sound, me, tell, calm, touch }); const c = interior.car; this.items = c.items; this.lights = c.lights; this.held = null; this.away = []; this.glow = 0; this.over = 0; this.t = 0; this.spin = 0; this.platter = 0; this.needle = 0; this.tone = 0; this.tick = -1;
    const find = (n) => c.items.findIndex((q) => q.name === n) + 1, part = (n) => c.items.flatMap((q, i) => (q.name === n ? [i + 1] : [])); this.id = { disc: find('disc'), arm: find('arm'), crank: find('crank'), hour: find('hour'), minute: find('minute'), needle: find('needle'), watch: find('watch'), compass: find('compass'), globe: find('globe') };
    this.rail = new Railway(interior, part('toy')); this.game = new Game(interior, part('chess')); this.playing = true; this.tone = 1; this.lifted = 0; this.clock();
    const w = this.items[this.id.watch - 1]; w.mid = [w.p[0], w.p[1] + 0.008, w.p[2]]; // held by its face, not by its chain
  }

  // ---- finding
  /** The nearest thing under a ray, no farther along it than `wall`, the depth of whatever is drawn there. */
  pick(ray, wall = 99, slack = 0) {
    const { o, d } = ray, O = new V(...o), D = new V(...d); let best = null, near = 1e9; const offer = (t, hit) => { if (t < near && t <= wall + 0.03) { near = t; best = { ...hit, t }; } };
    if (this.held) return null;
    this.lights.forEach((l, i) => { const L = new V(...l.p); if (L.distanceTo(O) > 7) return; const kind = l.group === 'candle' ? [0.022 + slack, 0.05, 0.16] : BODY[l.p[1] > 2.2 ? 'roof' : l.p[1] > 1.25 ? 'wall' : l.shade ? 'table' : 'wall'], t = drum(O, D, L, kind[0] + slack, kind[1] + slack, kind[2]); if (t != null) offer(l.group === 'candle' ? t : t - 0.0, { light: i }); });
    const inv = new Q(); this.items.forEach((it, i) => {
      if (it.part || !it.name) return; if (new V(...it.mid).distanceTo(O) > (it.name === 'gramophone' ? 4.5 : REACH)) return; let a = O, b = D; if (it.q) { inv.copy(it.q).invert(); a = O.clone().sub(it.t).applyQuaternion(inv); b = D.clone().applyQuaternion(inv); }
      const t0 = box(a, b, it.box, 0.004 + slack); if (t0 == null || t0 > near || t0 > wall + 0.05) return; if (slack && !beside(a.clone().addScaledVector(b, wall), it.box, slack > 0.01 ? 0.05 : slack)) return; const t = slack ? t0 : mesh(a, b, it); if (t != null) offer(t, { item: i + 1 });
    });
    this.I.drapery.list.forEach((c, i) => { const x = c.side * 1.60, t = (x - o[0]) / d[0]; if (!(t > 0) || t > 4.5) return; const y = o[1] + d[1] * t, z = o[2] + d[2] * t, u = Math.abs(z - c.zc) / Math.abs(c.half); if (y > c.top || y < c.hem || Math.sign(z - c.zc) !== Math.sign(c.half)) return; const v = (c.top - y) / (c.top - c.hem), inner = y > c.tie ? mix(c.inner[0], 0.89, clamp((c.top - y) / (c.top - c.tie)) ** 2.3) : 0.8; if (u < inner || u > 1) return; offer(t - 0.08, { curtain: i, y, u: (0.98 - u) / (0.98 - inner), v }); });
    return best;
  }

  // ---- doing
  /** Returns what happened, so that the caller knows the click is spent. */
  use(h, cam) {
    if (h.light != null) return this.light(h.light); if (h.curtain != null) { const k = this.calm ? 0.35 : 1; this.I.drapery.push(h.curtain, h.y, h.u, -0.95 * k, 1.1 * k * Math.sign(cam.position.z - this.I.drapery.list[h.curtain].zc || 1) * -1); this.sound.at('cloth', [this.I.drapery.list[h.curtain].side * 1.5, h.y, this.I.drapery.list[h.curtain].zc], 0.35); return 'curtain'; }
    const i = h.item, it = this.items[i - 1], n = it.name;
    if (n === 'gramophone') return this.record(!this.playing); if (n === 'toy') { this.rail.go(); this.sound.at('toot', it.p, 0.5); return n; } if (n === 'chess') { const m = this.game.next(); this.tell(m.say, 3200); this.sound.at('wood', it.p, 0.5); return n; }
    if (HELD[n]) return this.lift(i, cam); this.I.rattle.poke(i, n === 'bear' ? 5 : 1); if (n === 'bear') { this.tell('The bear agrees', 2200); this.sound.at('cloth', it.p, 0.3); } else this.sound.at(RINGS[n] ?? 'china', it.p, 0.45); return n;
  }
  light(i) {
    const s = this.I.lamps[i], l = this.lights[i], wax = l.group === 'candle', dim = wax ? 0.42 : 0.30, next = s.to === 1 ? dim : s.to > 0 ? 0 : 1; s.to = next; this.sound.at(wax ? (next === 1 ? 'match' : 'puff') : 'click', l.p, wax ? 0.4 : 0.5);
    if (wax && next === 0) this.I.steam.smoulder(() => [l.p[0], l.p[1] - 0.012, l.p[2]], 3.4); this.tell(`${wax ? 'Candle' : 'Lamp'} ${next === 1 ? 'on' : next ? 'low' : 'out'}`, 1200); return 'light';
  }
  /** Set the needle down, or lift it off. */
  record(on) { this.playing = on; if (on && !this.sound.on) this.sound.toggle(); this.sound.record(on); this.sound.at('click', this.items[this.id.arm - 1].p, 0.4); this.tell(on ? 'A waltz in D minor' : 'The needle is up', 2200); return 'gramophone'; }

  lift(i, cam) {
    const it = this.items[i - 1], c = HELD[it.name], back = this.away.findIndex((a) => a.i === i); if (back >= 0) this.away.splice(back, 1); const M = it.M.clone(); M.setPosition(0, 0, 0); const rest = new Q().setFromRotationMatrix(M);
    this.held = { i, it, c, k: it.held ?? 0, rest, q: it.q?.clone() ?? new Q(), from: it.q?.clone() ?? new Q(), spin: new Q(), w: [0, 0], at: cam.position.clone(), far: Math.max(c.far, it.name === 'watch' ? 0 : it.size * 0.95 + 0.06) }; this.I.movers.forEach((m) => (m.frustumCulled = false));
    this.tell(`${c.say}`, 5200); this.sound.at(c.sound ?? 'lift', it.p, 0.4); if (it.name === 'globe') this.I.flurry.shake(0.7); return 'held';
  }
  drop() { if (!this.held) return false; const h = this.held; this.held = null; this.away.push({ i: h.i, it: h.it, k: 1, q: h.it.q.clone(), m: this.middle(h.it), sound: h.c.sound }); return true; }
  middle(it) { return new V(...it.mid).applyQuaternion(it.q ?? new Q()).add(it.t ?? new V()); }
  /** A drag turns what you are holding. */
  drag(dx, dy) { const h = this.held; if (!h) return; h.w[0] += dx * 0.055; h.w[1] += dy * 0.055; if (h.it.name === 'globe') this.I.flurry.shake(Math.min(0.12, Math.hypot(dx, dy) * 0.0035)); }

  /** Which way a held thing should face, in the room, for a camera turned `C`. */
  facing(h, C) {
    const R = new V(1, 0, 0).applyQuaternion(C), U = new V(0, 1, 0).applyQuaternion(C), B = new V(0, 0, 1).applyQuaternion(C), M = new THREE.Matrix4();
    if (h.c.level) { const f = new V(B.x, 0, B.z).normalize(); return new Q().setFromRotationMatrix(M.makeBasis(new V(f.z, 0, -f.x), Y, f)).multiply(new Q().setFromAxisAngle(Y, -0.5)); }
    if (h.c.flat) { const tip = (1 - h.c.flat) * 1.6, N = B.clone().multiplyScalar(Math.cos(tip)).addScaledVector(U, Math.sin(tip)), D = new V().crossVectors(R, N); return new Q().setFromRotationMatrix(M.makeBasis(R, N, D)); }
    return new Q().setFromRotationMatrix(M.makeBasis(R, U, B)).multiply(new Q().setFromEuler(new THREE.Euler(0.22, -0.35, 0)));
  }

  /** Once a frame, after the camera has been placed. */
  update(dt, cam, cursor) {
    this.t += dt; const I = this.I, D = I.rattle.data; cam.updateMatrixWorld(); const C = cam.getWorldQuaternion(new Q());
    if (this.held) {
      const h = this.held; h.k = Math.min(1, h.k + dt / 0.55); const e = smooth(0, 1, h.k), damp = Math.exp(-dt * 6); if (h.w[0] || h.w[1]) { const ang = [h.w[0] * dt * 9, h.w[1] * dt * 9]; h.spin.premultiply(new Q().setFromAxisAngle(new V(0, 1, 0), ang[0])); if (!h.c.level) h.spin.premultiply(new Q().setFromAxisAngle(new V(1, 0, 0), ang[1])); h.w = h.w.map((v) => (Math.abs(v * damp) < 1e-4 ? 0 : v * damp)); }
      const face = this.facing(h, C), turn = h.c.level ? face.clone().multiply(h.spin) : C.clone().multiply(h.spin).multiply(C.clone().invert()).multiply(face), want = turn.multiply(h.rest.clone().invert()), q = h.from.clone().slerp(want, e), F = new V(0, 0, -1).applyQuaternion(C), U = new V(0, 1, 0).applyQuaternion(C), sway = this.calm ? 0 : 1;
      const goal = cam.position.clone().addScaledVector(F, h.far).addScaledVector(U, -0.012 - (h.c.level ? 0.02 : 0) + 0.0015 * noise1(this.t * 0.7, 3) * sway), m = new V(...h.it.mid).lerp(goal, e); m.y += Math.sin(Math.PI * e) * 0.03; I.place(h.i, q, m.sub(new V(...h.it.mid).applyQuaternion(q)), e); this.me.focus = mix(this.me.focus, h.far, 1 - Math.exp(-dt * 7));
      if (h.at.distanceTo(cam.position) > 0.55) this.drop();
    }
    this.away = this.away.filter((a) => { a.k = Math.max(0, a.k - dt / 0.5); const e = smooth(0, 1, a.k), q = new Q().slerp(a.q, e), m = new V(...a.it.mid).lerp(a.m, e); m.y += Math.sin(Math.PI * e) * 0.035; I.place(a.i, q, m.sub(new V(...a.it.mid).applyQuaternion(q)), e); if (a.k > 0) return true; I.place(a.i, new Q(), new V(), 0); I.rattle.poke(a.i, 0.35); this.sound.at(a.sound ?? 'lift', a.it.p, 0.3); if (!this.held && this.away.length < 2) I.movers.forEach((k) => (k.frustumCulled = true)); return false; });
    // A little warmth on whatever the pointer could reach.
    const on = cursor?.item ?? 0; if (on !== this.over) { if (this.over) D[(512 + this.over) * 4] = 0; this.over = on; this.glow = 0; } if (on) { this.glow += (1 - this.glow) * (1 - Math.exp(-dt * 9)); D[(512 + on) * 4] = this.glow; }
    this.rail.update(dt, (p) => I.steam.puff(p, 9), (s, p, v) => this.sound.at(s, p, v)); this.game.update(dt); this.turning(dt); this.clock(Math.min(dt, 0.05));
  }

  /** The record, its arm, and the crank that slowly runs down. */
  turning(dt) {
    const I = this.I, go = this.playing ? 1 : 0; this.spin += (go - this.spin) * (1 - Math.exp(-dt * (go ? 1.6 : 1.1))); this.platter -= dt * this.spin * ((78 / 60) * 2 * Math.PI); I.turn(this.id.disc, this.platter % (2 * Math.PI)); const part = this.sound.progress(), reach = (R) => { const d = Math.hypot(ARM.disc[0] - ARM.x, ARM.disc[1] - ARM.z), a = Math.acos(clamp((ARM.L * ARM.L + d * d - R * R) / (2 * ARM.L * d), -1, 1)); return a; };
    // The arm rests out to the side; its angle to the middle of the record shrinks as the groove runs in.
    const want = go ? reach(mix(ARM.from, ARM.to, part)) : ARM.rest; this.tone0 ??= want; this.tone0 += (want - this.tone0) * (1 - Math.exp(-dt * 3.2)); I.turn(this.id.arm, this.tone0 - ARM.rest + 0.0006 * Math.sin(this.platter) * this.spin);
  }
  clock(dt = 0) {
    const n = new Date(), s = n.getSeconds(), m = n.getMinutes() + s / 60, H = (n.getHours() % 12) + m / 60, I = this.I, at = (j, turns) => I.turn(j, -turns * 2 * Math.PI - I.car.items[j - 1].from); at(this.id.hour, H / 12); at(this.id.minute, m / 60); if (s !== this.tick) { this.tick = s; if (this.held?.i === this.id.watch) { this.sound.at('tick', this.middle(this.held.it).toArray(), 0.35); } }
    // North is away from the moon, and stays there however the train winds.
    const c = this.items[this.id.compass - 1], md = I.U.uMoonDir.value, N = new V(-md.x, 0, -md.z).normalize(); if (c.q) N.applyQuaternion(c.q.clone().invert()); const M = c.M.elements, x = N.x * M[0] + N.y * M[1] + N.z * M[2], z = N.x * M[8] + N.y * M[9] + N.z * M[10], want = Math.atan2(-x, -z); const v = (this.nv ??= { a: want, v: 0 }); let e = want - v.a; e = Math.atan2(Math.sin(e), Math.cos(e)); v.v += (e * 38 - v.v * 1.7 + noise1(this.t * 1.3, 8) * 0.25) * dt; v.a += v.v * dt; I.turn(this.id.needle, v.a - I.car.items[this.id.needle - 1].from);
  }
}

/** A ray against an upright drum. */
/** A near miss only counts when what was really touched is right beside the thing. */
function beside(p, { lo, hi }, r) { return [p.x, p.y, p.z].every((v, k) => v > lo[k] - r && v < hi[k] + r); }
function drum(o, d, c, r, up, down) { const x = o.x - c.x, z = o.z - c.z, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z, q = b * b - a * (x * x + z * z - r * r); if (q < 0 || a < 1e-9) return null; const t = (-b - Math.sqrt(q)) / a, y = o.y + d.y * t - c.y; return t > 0 && y < up && y > -down ? t : null; }
function box(o, d, b, e) { let a = 0, z = 99; for (const [i, k] of [[0, 'x'], [1, 'y'], [2, 'z']]) { const p = (b.lo[i] - e - o[k]) / d[k], q = (b.hi[i] + e - o[k]) / d[k]; a = Math.max(a, Math.min(p, q)); z = Math.min(z, Math.max(p, q)); } return a <= z ? a : null; }
const A = new V(), B = new V(), C3 = new V(), HIT = new V(), R = new THREE.Ray();
function mesh(o, d, it) { R.origin.copy(o); R.direction.copy(d); let best = null; for (const { m, a, b } of it.box.runs) for (let t = a; t < b; t += 3) { const [i, j, k] = [m.idx[t] * 3, m.idx[t + 1] * 3, m.idx[t + 2] * 3], P = m.pos; if (R.intersectTriangle(A.set(P[i], P[i + 1], P[i + 2]), B.set(P[j], P[j + 1], P[j + 2]), C3.set(P[k], P[k + 1], P[k + 2]), false, HIT)) { const q = HIT.distanceTo(o); if (best == null || q < best) best = q; } } return best; }
void BAYS;
