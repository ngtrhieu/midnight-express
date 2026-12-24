// The rules of patience, and nothing else: Klondike, one card at a time, as often through the pack as you like.
// Cards are 0..51, suit * 13 + rank, in the order spades, hearts, clubs, diamonds. Ace is 0.
import { rng } from '../geo/rng.js';
export const suit = (c) => Math.floor(c / 13), rank = (c) => c % 13, red = (c) => suit(c) % 2 === 1;
const last = (a) => a[a.length - 1];

export class Patience {
  constructor(seed) { this.deal(seed); }
  /** Lay the cards out from a shuffled pack. */
  deal(seed) {
    const r = rng(seed), p = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    this.seed = seed; this.cols = []; this.found = [[], [], [], []]; this.waste = []; this.up = new Set(); this.idle = 0;
    for (let c = 0; c < 7; c++) { this.cols.push(p.splice(0, c + 1)); this.up.add(last(this.cols[c])); } this.stock = p; return this;
  }
  /** Which pile a card is in, and how deep. */
  where(c) { for (const [n, piles] of [['stock', [this.stock]], ['waste', [this.waste]], ['found', this.found], ['col', this.cols]]) for (let i = 0; i < piles.length; i++) { const k = piles[i].indexOf(c); if (k >= 0) return { n, i, k, pile: piles[i] }; } return null; }
  home(c) { return this.found[suit(c)].length === rank(c); }
  fits(c, col) { const t = last(this.cols[col]); return t === undefined ? rank(c) === 12 : this.up.has(t) && red(t) !== red(c) && rank(t) === rank(c) + 1; }
  get won() { return this.found.every((f) => f.length === 13); }

  /** Turn up the next card, or turn the whole pack over again. */
  turn() { if (this.stock.length) { const c = this.stock.pop(); this.waste.push(c); this.up.add(c); return 'card'; } if (!this.waste.length) return null; this.stock = this.waste.reverse(); this.waste = []; this.stock.forEach((c) => this.up.delete(c)); return 'pack'; }
  /** Where a card could go: home first, then a column with cards in it, then an empty one. */
  target(c) {
    const w = this.where(c); if (!w || !this.up.has(c) || w.n === 'stock' || (w.n !== 'col' && c !== last(w.pile))) return null;
    if (w.n !== 'found' && c === last(w.pile) && this.home(c)) return { n: 'found', i: suit(c) };
    const can = this.cols.map((_, i) => i).filter((i) => !(w.n === 'col' && w.i === i) && this.fits(c, i)); if (rank(c) === 12 && w.n === 'col' && w.k === 0) return null; return can.length ? { n: 'col', i: can[0] } : null;
  }
  /** Move a card, and whatever lies on it, to wherever it can go. */
  move(c, to = this.target(c)) {
    if (!to) return null; const w = this.where(c), run = w.pile.splice(w.k); (to.n === 'found' ? this.found[to.i] : this.cols[to.i]).push(...run); const under = w.n === 'col' ? last(w.pile) : undefined, shown = under !== undefined && !this.up.has(under); if (shown) this.up.add(under); return { to, run, shown };
  }

  /** The best thing to do next, by the light of nature. Used to finish won games, and to choose deals that can be won. */
  hint() {
    const tops = [...this.cols.map(last), last(this.waste)].filter((c) => c !== undefined); for (const c of tops) if (this.home(c)) return { c, to: { n: 'found', i: suit(c) } };
    const runs = this.cols.map((p, i) => ({ i, k: p.findIndex((c) => this.up.has(c)), p })).filter((q) => q.k > 0).sort((a, b) => b.k - a.k); for (const { p, k } of runs) { const to = this.target(p[k]); if (to?.n === 'col') return { c: p[k], to }; }
    const kings = [...this.stock, ...this.waste, ...this.cols.flatMap((p) => p.slice(1))].some((c) => rank(c) === 12); if (kings) for (const p of this.cols) if (p.length && this.up.has(p[0]) && rank(p[0]) < 12) { const i = this.cols.findIndex((q, j) => this.cols[j] !== p && q.length && this.fits(p[0], j)); if (i >= 0) return { c: p[0], to: { n: 'col', i } }; }
    const w = last(this.waste); if (w !== undefined) { const to = this.target(w); if (to) return { c: w, to }; } return null;
  }
  /** One step of a patient player. False when there is nothing left worth doing. */
  step() { const h = this.hint(); if (h) { this.idle = 0; this.move(h.c, h.to); return h; } if (this.idle > this.stock.length + this.waste.length + 1) return false; this.idle++; return this.turn() ? { turn: true } : false; }
  /** Is there anything left that would help? Every card in the pack comes round again, so all of them count. */
  get stuck() {
    if (this.won) return false; const pack = [...this.stock, ...this.waste]; for (const c of pack) if (this.home(c) || this.cols.some((_, i) => this.fits(c, i))) return false;
    const kings = [...pack, ...this.cols.flatMap((p) => p.slice(1))].some((c) => rank(c) === 12);
    for (const [i, p] of this.cols.entries()) { if (!p.length) continue; if (this.home(last(p))) return false; for (let k = 0; k < p.length; k++) { if (!this.up.has(p[k]) || !this.cols.some((_, j) => j !== i && this.fits(p[k], j))) continue; if (k === 0 ? rank(p[0]) < 12 && kings : !this.up.has(p[k - 1]) || this.home(p[k - 1])) return false; } } return true;
  }
}

/** A deal that is known to come out: shuffle until a simple player manages it. */
export function kind(seed) { for (let s = seed; ; s++) { const g = new Patience(s); let n = 0; while (!g.won && n++ < 900 && g.step()); if (g.won) return s; } }
