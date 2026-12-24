// The chess game goes on, one move a click, for seven moves. Then they set it up again.
import * as THREE from 'three';
import { smooth } from '../geo/rng.js';
const LINE = [['f3e5', 'Knight to e5'], ['d7e5', 'Black takes'], ['d4e5', 'White takes back'], ['f6d7', 'The other knight steps away'], ['f2f4', 'White holds the centre'], ['d7c5', 'Knight to c5'], ['e2f3', 'Bishop to f3'], ['b5b4', 'A nudge on the queen’s side'], ['c3e2', 'White goes round'], ['a6a5', 'No hurry'], ['e2d4', 'A splendid square for a knight'], ['b7a6', 'Bishop to a6, with an eye on the rook'], ['f1f2', 'The rook steps aside. Your move']];
const sq = (s) => [s.charCodeAt(0) - 97, +s[1] - 1];

export class Game {
  constructor(interior, men) { this.I = interior; this.men = men.map((i) => { const it = interior.car.items[i - 1]; return { i, it, sq: [...it.sq], pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), k: 1, off: false }; }); this.n = 0; this.lost = [0, 0]; }
  goal(m) { const M = m.it.M.elements, c = m.it.step, [f, r] = m.sq, df = m.off ? m.off[0] - m.it.sq[0] : f - m.it.sq[0], dr = m.off ? m.off[1] - m.it.sq[1] : r - m.it.sq[1]; return new THREE.Vector3(M[0] * df * c - M[8] * dr * c, m.off ? -0.0185 : 0, M[2] * df * c - M[10] * dr * c); }
  send(m, late = 0) { m.from.copy(m.pos); m.to.copy(this.goal(m)); m.k = -late; m.high = m.off || m.from.y < -0.01 ? 0.075 : 0.028 + 0.10 * m.from.distanceTo(m.to); }
  next() {
    if (this.n >= LINE.length) { this.n = 0; this.lost = [0, 0]; this.men.forEach((m, j) => { m.off = false; m.sq = [...m.it.sq]; if (m.pos.distanceTo(this.goal(m)) > 1e-4) this.send(m, (j % 7) * 0.12); }); return { say: 'And again, from where they left off' }; }
    const [mv, say] = LINE[this.n++], a = sq(mv.slice(0, 2)), b = sq(mv.slice(2)), on = (s) => this.men.find((m) => !m.off && m.sq[0] === s[0] && m.sq[1] === s[1]), it = on(a), hit = on(b); if (hit) { const k = this.n % 2 ? 0 : 1; hit.off = [k ? -1.75 : 8.85, 5.7 + this.lost[k]++ * 1.1]; this.send(hit, 0.25); } it.sq = b; this.send(it); return { say };
  }
  update(dt) { for (const m of this.men) { if (m.k >= 1) continue; m.k = Math.min(1, m.k + dt / 0.62); if (m.k < 0) continue; const e = smooth(0, 1, m.k); m.pos.lerpVectors(m.from, m.to, e); const p = m.pos.clone(); p.y += Math.sin(Math.PI * e) * m.high; this.I.place(m.i, new THREE.Quaternion(), p, 0); if (m.k === 1) this.I.rattle.poke(m.i, 0.5); } }
}
