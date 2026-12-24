// The open novel: how its pages lie, and how one of them turns.
export const PAGE = { W: 0.135, H: 0.2, rest: 0.2, nu: 26, nv: 10 }, SPREADS = 5;
/** Height of the paper at a distance q (0..1) from the spine, on the left (-1) or the right (1). */
export const lie = (s, q) => (s > 0 ? 0.017 : 0.021) * (1 - 0.35 * q * q) * Math.pow(Math.sin((Math.min(1, q * 5 + 0.04) * Math.PI) / 2), 0.7) + 0.0045;
/** What is printed where, with the book open at spread n: left, the loose leaf's two sides, and the page under it. */
export const printed = (n) => [2 * n, 2 * n + 1, 2 * n + 2, 2 * n + 3].map((p) => (p < 2 * SPREADS ? 'page' + p : 'blank'));
/** The cross-section of the loose leaf, t of the way over from right to left: the free edge goes first and the rest follows. */
export function leaf(t, n = PAGE.nu) {
  const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, P = []; let x = 0, y = 0; const h = PAGE.W / n;
  for (let i = 0; i <= n; i++) { const q = i / n; P.push([x, y + lie(1, q) * (1 - t) + lie(-1, q) * t + 0.0011]); const a = Math.PI * ease(t * 1.55 - 0.55 * (1 - (q + 0.5 / n))); x += Math.cos(a) * h; y += Math.sin(a) * h; }
  return P;
}
