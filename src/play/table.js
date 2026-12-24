// The patience table: real cards for the rules in patience.js. A click sends a card wherever it can go.
import * as THREE from 'three';
import { smooth, noise1 } from '../geo/rng.js';
import { MAT } from '../carriage/plan.js';
import { Patience, kind, rank } from './patience.js';
const V = THREE.Vector3, Q = THREE.Quaternion, FIRST = 1229, THICK = 0.00042, NAMES = ['Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'], SUITS = ['spades', 'hearts', 'clubs', 'diamonds'];
const name = (c) => `${NAMES[rank(c)]} of ${SUITS[Math.floor(c / 13)]}`;

export class Table {
  constructor(interior, hear) {
    this.I = interior; this.hear = hear; const items = interior.car.items; this.mat = items.findIndex((q) => q.name === 'mat') + 1; const M = items[this.mat - 1].M; this.M = M.clone(); this.back = M.clone().invert(); const R = new THREE.Matrix4().extractRotation(M); this.R = new Q().setFromRotationMatrix(R); this.axis = new V(0, 0, 1).applyMatrix4(R).normalize();
    this.cards = []; items.forEach((it, k) => { if (it.name === 'card') this.cards[it.card] = { i: k + 1, it, rest: new V(...it.p), pos: new V(), from: new V(), to: new V(), yaw: 0, yaw0: 0, yaw1: 0, face: 0, f0: 0, f1: 0, k: 1, late: 0 }; });
    this.light(); this.game = new Patience(FIRST); for (let i = 0; i < 26; i++) this.game.step(); this.sent = 0; this.lay(true); this.asked = -9; this.t = 0; this.over = false; this.auto = 0;
  }

  // ---- light: every card was baked where it was born; wherever it goes, it takes up the light that was baked there
  light() {
    const g = (this.mesh = this.I.opaque.children.find((m) => m.name === 'card')).geometry, mv = g.getAttribute('aMove').array, P = g.getAttribute('position').array, A = (n) => g.getAttribute(n); this.src = [['aA', 4], ['aD', 4], ['aC', 4]].map(([n, w]) => ({ a: A(n), w })); this.src.push({ a: A('aS0').data, w: 12 }); for (const s of this.src) s.was = s.a.array.slice();
    const n = P.length / 3; this.grid = new Float32Array(n * 2); const v = new V(); for (let i = 0; i < n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(this.back); this.grid[i * 2] = v.x; this.grid[i * 2 + 1] = v.z; } for (const c of this.cards) { c.a = mv.findIndex((q, i) => i % 4 === 0 && q === c.i) / 4; c.n = n / 52; }
  }
  shade(c) {
    const G = this.grid, r = c.rest.clone().applyMatrix4(this.back), dx = c.to.x - r.x, dz = c.to.z - r.z; for (let i = c.a; i < c.a + c.n; i++) { const x = G[i * 2] + dx, z = G[i * 2 + 1] + dz; let b = i, m = 9; for (let j = 0; j < G.length / 2; j++) { const e = (G[j * 2] - x) ** 2 + (G[j * 2 + 1] - z) ** 2; if (e < m) { m = e; b = j; } } for (const { a, w, was } of this.src) for (let q = 0; q < w; q++) a.array[i * w + q] = was[b * w + q]; }
    for (const { a, w } of this.src) { a.addUpdateRange(c.a * w, c.n * w); a.needsUpdate = true; }
  }

  // ---- where everything lies
  spot(card) {
    const w = this.game.where(card), at = (c, z, h) => ({ x: (c - 3) * MAT.pitch, z, y: MAT.top + 0.0005 + h * THICK, up: this.game.up.has(card) }); if (w.n === 'stock') return at(0, MAT.row, w.k); if (w.n === 'waste') return at(1, MAT.row, w.k); if (w.n === 'found') return at(3 + w.i, MAT.row, w.k);
    let z = 0; const step = w.pile.map((c) => (this.game.up.has(c) ? 0.0168 : 0.0072)), all = step.slice(0, -1).reduce((a, b) => a + b, 0), room = MAT.end - MAT.col, k = Math.min(1, room / Math.max(all, 1e-6)); for (let i = 0; i < w.k; i++) z += step[i] * k; return at(w.i, MAT.col + z, w.k);
  }
  /** Send every card that is not where it belongs to where it does. */
  lay(now = false, order = null) {
    let n = 0; const list = order ?? this.cards.map((_, i) => i); for (const j of list) {
      const c = this.cards[j], s = this.spot(j), to = new V(s.x, s.y, s.z), face = s.up ? 0 : Math.PI; if (!now && c.to.distanceTo(to) < 1e-6 && c.f1 === face) continue; const far = Math.hypot(c.to.x - to.x, c.to.z - to.z) > 1e-4 || now; c.from.copy(c.pos); c.to.copy(to); c.f0 = c.face; c.f1 = face; c.yaw0 = c.yaw; if (far) c.yaw1 = 0.022 * noise1(++this.sent * 1.7, 5);
      c.k = now ? 1 : 0; c.late = order ? n * 0.018 : 0; c.high = 0.016 + 0.10 * c.from.distanceTo(to) + (c.f0 !== face ? 0.018 : 0); n++; c.lit = !far; if (now) { c.pos.copy(to); c.face = face; c.yaw = c.yaw1; this.shade(c); this.put(c); }
    } if (n && !now) this.hear('paper', this.cards[list[0]].it.p, Math.min(0.5, 0.25 + n * 0.02));
  }
  put(c) { const q = new Q().setFromAxisAngle(this.axis, c.face).premultiply(new Q().setFromAxisAngle(new V(0, 1, 0), c.yaw)), p = c.pos.clone().applyMatrix4(this.M); this.I.place(c.i, q, p.sub(c.rest.clone().applyQuaternion(q)), 0); }

  // ---- playing
  fresh() { this.over = false; this.auto = 0; const pack = this.cards.map((_, i) => i).sort((a, b) => this.cards[b].to.y - this.cards[a].to.y); this.game.deal(kind(1 + Math.floor(Math.random() * 1e6))); this.lay(false, pack); return { say: 'A fresh deal. This one can be won' }; }
  /** A click on card `j`, or on the bare mat at `p`. */
  tap(j, p) {
    const g = this.game; if (this.auto) return {}; if (this.over) return this.fresh(); let w = j != null ? g.where(j) : null;
    if (!w) { const q = new V(...p).applyMatrix4(this.back), near = (c) => Math.abs(q.x - (c - 3) * MAT.pitch) < 0.026 && Math.abs(q.z - MAT.row) < 0.036; if (near(0)) w = { n: 'stock' }; else { if (this.t - this.asked < 5) { this.asked = -9; return this.fresh(); } this.asked = this.t; return { say: 'Click a card to play it, or the pack to turn one. Click the mat again for a fresh deal' }; } }
    if (w.n === 'stock') { const did = g.turn(); if (!did) return { say: 'The pack is all played' }; this.lay(false, did === 'pack' ? [...g.stock] : null); return this.look(did === 'pack' ? 'Through the pack again' : name(g.waste[g.waste.length - 1])); }
    if (!g.up.has(j)) return { say: 'That one is still face down' }; if (w.n === 'waste') j = g.waste[g.waste.length - 1]; if (w.n === 'found') j = g.found[w.i][g.found[w.i].length - 1]; const m = g.move(j);
    if (!m) { this.nudge(j); return { say: `Nowhere for the ${name(j).toLowerCase()} yet` }; } this.lay(); const on = m.to.n === 'col' ? g.cols[m.to.i][g.cols[m.to.i].length - m.run.length - 1] : undefined; return this.look(m.to.n === 'found' ? `${name(j)}, home` : on === undefined ? `${name(j)} takes the empty place` : `${name(j)} on the ${NAMES[rank(on)].toLowerCase()}`);
  }
  /** After a move: is it won, as good as won, or stuck? */
  look(say) { const g = this.game; if (g.won) { this.over = true; return { say: 'It came out. Click for another' }; } if (!g.stock.length && !g.waste.length && g.cols.every((p) => p.every((c) => g.up.has(c)))) { this.auto = 0.6; return { say: 'The rest play themselves' }; } if (g.stuck) { this.over = true; return { say: 'No moves left in this one. Click for a fresh deal' }; } return { say }; }
  get busy() { return this.cards.some((c) => c.k < 1); }
  nudge(j) { const c = this.cards[j]; if (c.k < 1) return; c.from.copy(c.pos); c.f0 = c.f1; c.yaw0 = c.yaw; c.k = 0; c.late = 0; c.high = 0.005; c.lit = true; }
  update(dt, tell) {
    this.t += dt; if (this.auto && (this.auto -= dt) <= 0) { const h = this.game.hint(); if (h) { this.game.move(h.c, h.to); this.lay(); } this.auto = this.game.won || !h ? 0 : 0.17; if (this.game.won) { this.over = true; tell('It came out. Click for another', 5000); } }
    for (const c of this.cards) { if (c.k >= 1) continue; if (c.late > 0) { c.late -= dt; continue; } c.k = Math.min(1, c.k + dt / 0.42); const e = smooth(0, 1, c.k); if (!c.lit && c.k > 0.5) { c.lit = true; this.shade(c); } c.pos.lerpVectors(c.from, c.to, e); c.pos.y += Math.sin(Math.PI * c.k) * c.high; c.face = c.f0 + (c.f1 - c.f0) * smooth(0.1, 0.9, c.k); c.yaw = c.yaw0 + (c.yaw1 - c.yaw0) * e; this.put(c); }
  }
}
