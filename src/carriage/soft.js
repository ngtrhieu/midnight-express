// Upholstery and drapery: tufted seats, gathered curtains, fringes, tablecloths.
import { Matrix4 } from 'three';
import { T, RX, RY, RZ, S, chain, spline } from '../geo/kit.js';
import { rng, mix, clamp, smooth, TAU, noise1 } from '../geo/rng.js';
import { BAYS, TABLE, chunkOf } from './plan.js';
import { wallFrame, star, leaf } from './shell.js';

const EMERALD = [1, 1, 1], GOLD = [1, 1, 1];
const alongProfile = (pts, per) => { // arc-length parametrised planar curve with normals
  const p = spline(pts, per), L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const len = L[L.length - 1];
  return { len, at(t) { const s = clamp(t) * len; let i = 1; while (i < L.length - 1 && L[i] < s) i++; const q = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), a = p[i - 1], b = p[i], z = Math.max(0, i - 2), y = Math.min(p.length - 1, i + 1);
    const A = [p[i - 1][0] - p[z][0], p[i - 1][1] - p[z][1]], B = [b[0] - a[0], b[1] - a[1]], C = [p[y][0] - b[0], p[y][1] - b[1]];
    const d = [mix(A[0] + B[0], B[0] + C[0], q), mix(A[1] + B[1], B[1] + C[1], q)], l = Math.hypot(d[0], d[1]) || 1;
    return { p: [mix(a[0], b[0], q), mix(a[1], b[1], q)], n: [d[1] / l, -d[0] / l] }; } };
};

const BACK = alongProfile([[0.205, 0.42], [0.196, 0.55], [0.175, 0.76], [0.15, 0.96], [0.134, 1.08], [0.112, 1.15], [0.07, 1.185], [0.02, 1.185]], 10);
const SEAT = alongProfile([[0.12, 0.468], [0.24, 0.482], [0.4, 0.484], [0.54, 0.476], [0.61, 0.455], [0.64, 0.415], [0.64, 0.37], [0.62, 0.33]], 10);
const panelEdge = [[0, 0.5], [0.05, 0.535], [0.14, 0.555], [0.34, 0.6], [0.5, 0.636], [0.6, 0.65], [0.645, 0.642], [0.672, 0.61], [0.686, 0.54], [0.698, 0.43], [0.73, 0.32], [0.8, 0.25], [0.92, 0.212], [1.08, 0.192], [1.18, 0.168], [1.24, 0.115], [1.268, 0.05], [1.272, 0]];

/** One banquette facing +Z, its spine at z = 0. aisle = which X side carries the carved end. */
function seat(k, r, aisle, { bare = false } = {}) {
  const W = 0.48, t0 = r.range(0.92, 1.06), tint = [EMERALD[0] * t0, EMERALD[1] * t0, EMERALD[2] * t0 * r.range(0.95, 1.05)];
  // Deep-buttoned back.
  const dx = 0.1372, dy = 0.146, L = BACK.len, tuft = (x, s) => {
    const p = x / dx, q = (s - 0.1) / dy, a = p + q, b = p - q, m = smooth(-0.35, 0.05, q) * smooth(4.35, 3.95, q);
    const pil = Math.pow(Math.abs(Math.sin(Math.PI * a) * Math.sin(Math.PI * b)) + 1e-4, 0.42), rib = Math.pow(Math.abs(Math.sin(Math.PI * p * 2)) + 1e-4, 0.4);
    return mix(mix(0.8, rib, 0.5), pil, m);
  };
  const edge = (x) => { const e = clamp((W - Math.abs(x)) / 0.045); return 1 - Math.sqrt(1 - (1 - e) ** 2); };
  k.mat('velvet', tint).grid(92, 74, (u, v) => {
    const x = mix(-W, W, u), { p, n } = BACK.at(v), h = 0.034 * tuft(x, v * L) - 0.045 * edge(x) - 0.012;
    return [x, p[1] + n[1] * h, p[0] + n[0] * h];
  }, { uv: (u, v) => [u * 0.96, v * L], flip: false, col: (u, v) => { const h = tuft(mix(-W, W, u), v * L); return [1, 1, 1, 0.3 + 0.7 * h]; } });
  for (let j = 0; j <= 8; j++) for (let i = -8; i <= 8; i++) { // buttons
    if ((i + j) % 2) continue; const q = j / 2, x = (i / 2) * dx, s = 0.1 + q * dy; if (Math.abs(x) > W - 0.03 || s > L - 0.16) continue;
    const { p, n } = BACK.at(s / L); k.at(chain(T(x, p[1] - n[1] * 0.008, p[0] - n[0] * 0.008), RX(Math.PI / 2 - Math.atan2(n[1], n[0]))), () => k.sphere(0.0105, 10, { squash: 0.55 }));
  }
  // Seat cushion, softly worn where people have sat.
  const rad = 0.03, us = []; for (let i = 0; i <= 6; i++) us.push(i / 6 * 0.12); for (let i = 1; i <= 40; i++) us.push(0.12 + (i / 40) * 0.76); for (let i = 1; i <= 6; i++) us.push(0.88 + (i / 6) * 0.12);
  const sect = (u) => { const m = Math.min(u, 1 - u), sg = u < 0.5 ? -1 : 1; if (m >= 0.12) return [mix(-(W - rad), W - rad, (u - 0.12) / 0.76), 0]; const w = 1 - m / 0.12, a = clamp(w / 0.6) * Math.PI / 2; return [sg * (W - rad + rad * Math.sin(a)), rad * (1 - Math.cos(a)) + clamp((w - 0.6) / 0.4) * 0.1]; };
  const sit = [r.range(-0.26, -0.2), r.range(0.18, 0.26)], amt = [r.range(0.004, 0.014), r.range(0.002, 0.012)];
  k.mat('velvet', tint).grid(us.length - 1, 54, (u, v) => {
    const [x, d] = sect(u), { p, n } = SEAT.at(v), s = v * SEAT.len; let h = 0.02 * (1 - (x / W) ** 2) * smooth(0, 0.1, s) - d;
    const z = p[0]; for (const i of [0, 1]) h -= amt[i] * Math.exp(-(((x - sit[i]) / 0.13) ** 2) - ((z - 0.38) / 0.13) ** 2);
    h += 0.0012 * noise1(x * 23 + s * 9, 5) * smooth(0, 0.05, s);
    return [x, p[1] + n[1] * h, z + n[0] * h];
  }, { us, flip: true, uv: (u, v) => [sect(u)[0] + 3, v * SEAT.len], col: (u, v) => { let w = 0; const x = sect(u)[0], z = SEAT.at(v).p[0]; for (const i of [0, 1]) w += amt[i] * 40 * Math.exp(-(((x - sit[i]) / 0.13) ** 2) - ((z - 0.38) / 0.13) ** 2); return [1 + 0.1 * w, 1 + 0.1 * w, 1 + 0.1 * w, 1]; } });
  // Piping.
  k.mat('thread', [0.62, 0.62, 0.5]);
  for (const x of [-0.462, 0.462]) {
    const a = []; for (let i = 0; i <= 30; i++) { const { p, n } = SEAT.at(0.12 + 0.88 * (i / 30)); a.push([x, p[1] + n[1] * 0.0015, p[0] + n[0] * 0.0015]); } k.tube(a, 0.0055, 7);
    const b = []; for (let i = 0; i <= 34; i++) { const { p, n } = BACK.at(0.1 + 0.88 * (i / 34)); b.push([x, p[1] + n[1] * 0.004, p[0] + n[0] * 0.004]); } k.tube(b, 0.0055, 7);
  }
  { const a = []; for (let i = 0; i <= 24; i++) { const x = mix(-0.462, 0.462, i / 24), { p, n } = SEAT.at(0.83), h = 0.02 * (1 - (x / W) ** 2) + 0.001; a.push([x, p[1] + n[1] * h, p[0] + n[0] * h]); } k.tube(a, 0.0055, 7); }
  // Plinth.
  const wt = r.range(0.85, 1.05);
  k.mat('wood', [wt * 0.9, wt * 0.88, wt * 0.88]).grain(r).move(0, 0.185, 0.3, () => k.box(0.94, 0.29, 0.6, 0.006));
  k.mat('wood', [wt * 0.7, wt * 0.68, wt * 0.68]).grain(r).move(0, 0.05, 0.29, () => k.box(0.94, 0.1, 0.6, 0.005));
  k.mat('brass', GOLD, 0.6).move(0, 0.1, 0.6, () => k.box(0.94, 0.012, 0.012, 0.003)); k.move(0, 0.318, 0.608, () => k.box(0.94, 0.01, 0.008, 0.003));
  // Top rail.
  k.mat('wood', [wt * 1.05, wt * 1.02, wt]).grain(r).move(0, 1.205, 0.012, () => k.box(0.95, 0.055, 0.075, 0.02, { seg: 4 }));
  k.mat('brass', GOLD, 0.8).move(0, 1.234, 0.012, () => k.box(0.95, 0.004, 0.012, 0.0018));
  // Carved end panel on the aisle.
  const th = 0.046, X = aisle * (W + 0.012), edgeZ = (y) => { let i = 1; while (i < panelEdge.length - 1 && panelEdge[i][0] < y) i++; const a = panelEdge[i - 1], b = panelEdge[i], t = clamp((y - a[0]) / (b[0] - a[0])); return mix(a[1], b[1], t); };
  const curve = spline(panelEdge, 5), out = [[0, 0], ...curve.map(([y, z]) => [z, y])];
  k.at(chain(T(X + (th / 2), 0, 0), RY(-Math.PI / 2)), () => { k.mat('wood', [wt * 1.08, wt * 1.03, wt]).grain(r).extrude(out, th, 0.006, { cap: false }); });
  const ys = []; for (let i = 0; i <= 13; i++) ys.push(0.006 + (i / 13) * 0.594); for (let i = 1; i <= 12; i++) ys.push(0.6 + (i / 12) * 0.12); for (let i = 1; i <= 13; i++) ys.push(0.72 + (i / 13) * 0.542);
  for (const f of [-1, 1]) k.grid(16, ys.length - 1, (u, v) => { const y = ys[Math.round(v * (ys.length - 1))] ?? 0; let z = 0; z = curveZ(curve, y); return [X + f * (th / 2 - 0.0002), y, u * Math.max(0.001, z - 0.0055)]; }, { normal: () => [f, 0, 0], uv: (u, v, p) => [p[1], p[2]] });
  void edgeZ;
  // Brass inlay: crescent, stars and a whiplash vine on the aisle face.
  k.at(chain(T(X + aisle * th / 2, 0, 0), aisle > 0 ? RY(Math.PI / 2) : chain(RY(-Math.PI / 2), S(-1, 1, 1))), () => { // now X points to -z, Y up, Z to the aisle
    k.mat('brass', GOLD, 0.8);
    const c = [], cy = 0.4, cx = -0.33; for (let i = 0; i <= 20; i++) { const a = -2.1 + (4.2 * i) / 20; c.push([cx + 0.072 * Math.cos(a + 0.5), cy + 0.072 * Math.sin(a + 0.5)]); } for (let i = 19; i >= 1; i--) { const a = -2.1 + (4.2 * i) / 20; c.push([cx - 0.022 + 0.062 * Math.cos(a * 0.93 + 0.5), cy - 0.014 + 0.062 * Math.sin(a * 0.93 + 0.5)]); }
    k.move(0, 0, -0.001, () => k.extrude(c, 0.0045, 0.0015));
    for (const [x, y, q] of [[cx - 0.035, cy - 0.005, 0.024], [cx - 0.12, cy + 0.075, 0.014], [cx + 0.02, cy + 0.13, 0.011], [cx - 0.14, cy - 0.06, 0.009]]) k.move(x, y, 0.0005, () => star(k, q, 0.006));
    k.tube(spline([[-0.08, 0.12, 0], [-0.1, 0.42, 0], [-0.075, 0.72, 0], [-0.1, 0.95, 0], [-0.085, 1.1, 0], [-0.045, 1.13, 0], [-0.035, 1.085, 0], [-0.06, 1.07, 0]], 9), (t) => mix(0.006, 0.0028, t), 8);
    k.tube(spline([[-0.09, 0.62, 0], [-0.14, 0.7, 0], [-0.19, 0.655, 0], [-0.175, 0.61, 0], [-0.145, 0.62, 0]], 8), (t) => mix(0.0042, 0.002, t), 8);
    k.tube(spline([[-0.1, 0.42, 0], [-0.13, 0.52, 0], [-0.17, 0.54, 0], [-0.18, 0.51, 0]], 8), (t) => mix(0.0042, 0.002, t), 8);
    for (const [x, y, a] of [[-0.09, 0.8, 0.7], [-0.095, 0.3, 0.9], [-0.095, 0.98, 0.6], [-0.088, 0.55, -0.7]]) k.at(chain(T(x, y, 0.001), RZ(a)), () => leaf(k, 0.014, 0.055, 0.006));
  });
  // Padded arm.
  k.mat('velvet', tint).move(X, 0.683, 0.44, () => k.box(0.066, 0.036, 0.32, 0.017, { seg: 4, sub: 0.03 }));
  // Grab handle at the shoulder.
  if (!bare) k.mat('brass', GOLD, 0.85).tube(spline([[X, 1.255, 0.03], [X, 1.3, 0.035], [X, 1.325, 0.06], [X, 1.318, 0.095], [X, 1.275, 0.115], [X, 1.22, 0.128]], 6), 0.0075, 10);
}
const curveZ = (c, y) => { for (let i = 1; i < c.length; i++) if (c[i][0] >= y) { const a = c[i - 1], b = c[i]; return mix(a[1], b[1], (y - a[0]) / (b[0] - a[0] || 1)); } return 0; };

/** Bullion fringe hanging from a braid that follows a path. */
export function fringe(k, r, path, len, { gap = 0.0055, tint = [1, 0.96, 0.85], down = [0, -1, 0], braid = 0.0042 } = {}) {
  k.mat('thread', tint).tube(path, braid, 6, { sub: 0.02 });
  let acc = 0; const m = k.cur;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L]; acc += L;
    while (acc > gap) {
      acc -= gap; const q = 1 - acc / L, p = [mix(a[0], b[0], q), mix(a[1], b[1], q), mix(a[2], b[2], q)], l = len * r.range(0.88, 1.08), w = gap * 0.42, sw = [r.pm(0.002), r.pm(0.003)], g = r.range(0.8, 1.1);
      const n = [t[1] * down[2] - t[2] * down[1], t[2] * down[0] - t[0] * down[2], t[0] * down[1] - t[1] * down[0]];
      m.reserve(6, 12); const base = m.nv;
      for (let j = 0; j < 3; j++) for (const s of [-1, 1]) { const y = (j / 2) * l, ww = w * (j === 2 ? 1.15 : 0.9) * s; k.vert([p[0] + t[0] * ww + down[0] * y + n[0] * sw[1] * j, p[1] + t[1] * ww + down[1] * y, p[2] + t[2] * ww + down[2] * y + n[2] * sw[1] * j + sw[0] * j * 0.3], [n[0] + t[0] * s * 0.7, n[1] + t[1] * s * 0.7, n[2] + t[2] * s * 0.7], j * 0.01, s * 0.002, [g, g, g, 0.6 + 0.2 * j]); }
      for (let j = 0; j < 2; j++) { const q0 = base + j * 2; k.tri(q0, q0 + 2, q0 + 3); k.tri(q0, q0 + 3, q0 + 1); }
    }
  }
}

function tassel(k, r, s = 1) { // hangs from the origin
  k.mat('thread', [1, 0.96, 0.85]);
  k.lathe([[0, -0.052 * s], [0.0135 * s, -0.052 * s], [0.0145 * s, -0.044 * s], [0.011 * s, -0.036 * s], [0.0155 * s, -0.026 * s], [0.0135 * s, -0.012 * s], [0.006 * s, -0.003 * s], [0, 0]], 14, { bevel: 0.002 * s });
  const c = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; c.push([0.012 * s * Math.cos(a), -0.05 * s, 0.012 * s * Math.sin(a)]); }
  fringe(k, r, c, 0.062 * s, { gap: 0.004 * s, braid: 0.002 * s }); fringe(k, r, c.map(([x, y, z]) => [x * 0.6, y, z * 0.6]), 0.066 * s, { gap: 0.005 * s, braid: 0.002 * s });
}

function curtains(k, r) {
  const top = 2.072, tie = 1.2, hem = 0.815;
  k.mat('brass', [1, 1, 1], 0.8).tube([[-1.0, 2.092, 0.066], [1.0, 2.092, 0.066]], 0.0095, 14, { sub: 0.08 });
  for (const x of [-1.005, 1.005]) k.at(chain(T(x, 2.092, 0.066), RZ(-Math.sign(x) * Math.PI / 2)), () => k.lathe([[0.012, 0], [0.013, 0.006], [0.008, 0.012], [0.017, 0.024], [0.018, 0.034], [0.01, 0.046], [0, 0.052]], 16, { bevel: 0.003 }));
  for (const s of [-1, 1]) {
    const folds = 8 + r.int(2), sd = r.int(1000), open = r.range(-0.03, 0.05), ph = r() * 6;
    const span = (y) => { const a = clamp((top - y) / (top - tie)), b = clamp((tie - y) / (tie - hem)); return { a, b, inner: y > tie ? mix(0.5 + open, 0.89, Math.pow(a, 2.3)) : mix(0.89, 0.76, Math.pow(b, 0.7)), outer: y > tie ? mix(0.985, 0.962, a * a) : mix(0.962, 0.985, Math.pow(b, 0.7)) }; };
    const f = (u, v) => {
      const y = mix(top, hem, v), { a, b, inner, outer } = span(y);
      const near = Math.exp(-(((y - tie) / 0.07) ** 2)), amp = mix(0.0185, 0.007, near) * (0.75 + 0.25 * noise1(u * 5 + v * 1.7, sd));
      const p = u * folds * TAU + ph + 0.7 * noise1(v * 3 + u * 2, sd + 1) + a * 0.8;
      return [s * (mix(outer, inner, u) + amp * 0.55 * Math.cos(p)), y + 0.006 * Math.sin(p) * v, 0.062 + mix(0.004, -0.008, near) + amp * (Math.sin(p) + 0.32 * Math.sin(2 * p + 1.3)) + 0.012 * b];
    };
    // Where each thread belongs in the cloth, so that it can be hung and swung. Fringes reach a little past its edges.
    const w = k.M.elements, id = k.drapes.push({ side: Math.sign(w[12]), z: w[14], half: s * w[2], top, tie, hem, inner: [0, 1].map((e) => span(e ? hem : top).inner) }), at = (z) => Math.abs(z - w[14]);
    k.drape = (X, y, z) => { const q = span(clamp(y, hem, top)), u = (q.outer - at(z)) / (q.outer - q.inner), v = (top - y) / (top - hem); return [id, u, v, Math.max(0, (v - 1) * 30, (u - 1) * (q.outer - q.inner) * 30)]; };
    k.mat('curtain').grid(108, 46, f, { flip: s < 0, uv: (u, v) => [u * 1.1 + (s > 0 ? 2 : 0), v * 1.26], col: (u, v) => { const p = f(u, v)[2] - 0.062; const q = clamp(0.6 + p * 22, 0.25, 1); return [1, 1, 1, q]; } });
    const e = []; for (let i = 0; i <= 60; i++) { const p = f(1, i / 60); e.push([p[0], p[1], p[2] + 0.002]); }
    fringe(k, r, e, 0.026, { down: [-s * 0.92, -0.39, 0] });
    const h = []; for (let i = 0; i <= 80; i++) h.push(f(i / 80, 1)); fringe(k, r, h, 0.034, {}); k.drape = null;
    // Rings.
    for (let i = 0; i < 7; i++) k.mat('brass', [1, 1, 1], 0.8).at(chain(T(s * mix(0.975, 0.52 + open, i / 6), 2.086, 0.066), RZ(Math.PI / 2 + r.pm(0.15))), () => k.torus(0.0155, 0.0022, 20, 6));
    // Corded tie-back with its tassel.
    const c = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; c.push([s * 0.927 + 0.056 * Math.cos(a), tie + 0.012 * Math.cos(a) * s + 0.004 * Math.sin(a * 2), 0.052 + 0.03 * Math.sin(a)]); }
    k.mat('thread', [1, 0.95, 0.82]).tube(c, 0.0062, 8, { closed: true }); k.tube(c.map(([x, y, z]) => [x, y - 0.011, z]), 0.0052, 8, { closed: true });
    k.drape = (X, y) => [id + 100, 0, clamp((tie - y) / 0.2), 0]; // the tassel, a pendulum on its cord
    k.tube(spline([[s * 0.9, tie, 0.082], [s * 0.893, tie - 0.03, 0.088], [s * 0.89, tie - 0.055, 0.088]], 5), 0.003, 6);
    k.move(s * 0.89, tie - 0.055, 0.088, () => tassel(k, r, 0.95)); k.drape = null;
    k.mat('brass', [1, 1, 1], 0.8).at(chain(T(s * 0.995, tie + 0.005, 0.004), RX(Math.PI / 2)), () => k.lathe([[0.02, 0], [0.02, 0.003], [0.012, 0.008], [0.006, 0.02], [0.006, 0.05], [0.013, 0.056], [0, 0.064]], 16, { bevel: 0.002 }));
  }
}

/** Linen falling over a table: flat top, rolled edge, organic folds and heavy corners. */
function tablecloth(k, r, tint) {
  const hx = 0.485, hz = 0.365, ov = 0.235, rc = 0.035, sd = r.int(1000), W = 2 * (hx + ov), H = 2 * (hz + ov), roll = 0.02;
  const fold = (t, side) => 0.5 + 0.5 * Math.sin(t * 34 + 3.1 * noise1(t * 5 + side * 7, sd) + side * 2.1) * (0.6 + 0.4 * noise1(t * 9, sd + side));
  const f = (u, v) => {
    const a = (u - 0.5) * W, b = (v - 0.5) * H, cx = clamp(a, -(hx - rc), hx - rc), cz = clamp(b, -(hz - rc), hz - rc), ox = a - cx, oz = b - cz, q = Math.hypot(ox, oz);
    const lift = 0.0006 * noise1(a * 14 + sd, 3) + 0.0005 * noise1(b * 17 + a * 5, 4);
    if (q <= rc) return [a + 0.02, TABLE.y + lift, b];
    const d = q - rc, dx = ox / q, dz = oz / q; let slope;
    if (ox !== 0 && oz !== 0) { const phi = Math.atan2(Math.abs(oz), Math.abs(ox)), s2 = Math.sin(2 * phi) ** 2; slope = 0.1 + 0.4 * s2 * s2 - 0.1 * Math.sin(4 * phi) ** 2 + 0.05 * noise1(phi * 3 + sd, 9) * s2; }
    else { const along = ox !== 0 ? cz : cx, end = (ox !== 0 ? hz : hx) - rc - Math.abs(along), side = ox > 0 ? 0 : ox < 0 ? 1 : oz > 0 ? 2 : 3; slope = 0.1 + smooth(0, 0.13, end) * (0.24 * fold(along, side) - 0.05); }
    slope = clamp(slope, 0.02, 0.8);
    const th = Math.acos(slope), k1 = th / roll, g = Math.min(d, roll); let h = Math.sin(k1 * g) / k1, y = (1 - Math.cos(k1 * g)) / k1;
    if (d > roll) { h += (d - roll) * Math.cos(th); y += (d - roll) * Math.sin(th); }
    return [cx + dx * (rc + h) + 0.02, TABLE.y + lift - y, cz + dz * (rc + h)];
  };
  k.mat('cloth', tint).chart(116, 96, 262, 220, f, { flip: true, uv: (u, v) => [(u - 0.5) * W, (v - 0.5) * H] });
  // Knotted ivory-gold edging.
  const e = []; const N = 90; for (let i = 0; i < N; i++) e.push(f(i / N, 0)); for (let i = 0; i < N; i++) e.push(f(1, i / N)); for (let i = N; i > 0; i--) e.push(f(i / N, 1)); for (let i = N; i > 0; i--) e.push(f(0, i / N));
  e.push(e[0]); fringe(k, r, e, 0.018, { gap: 0.0075, tint: [1, 0.93, 0.74], braid: 0.0028 });
  k.mat('wood', [0.8, 0.78, 0.78]).move(0.02, TABLE.y - 0.02, 0, () => k.box(0.95, 0.03, 0.71, 0.01));
  k.mat('brass', [1, 1, 1], 0.7).lathe([[0.17, 0], [0.17, 0.012], [0.15, 0.022], [0.07, 0.034], [0.04, 0.05], [0.032, 0.08], [0.04, 0.1], [0.03, 0.12], [0.026, 0.4], [0.03, 0.62], [0.045, 0.65], [0.1, 0.715], [0.1, 0.72]], 36, { bevel: 0.004, sub: 0.04, wobble: (a, t, y) => 1 + (y > 0.12 && y < 0.6 ? 0.06 * Math.abs(Math.sin(a * 8)) : 0) });
}

export function buildSoft(k) {
  const r = rng(77);
  for (const s of [-1, 1]) {
    for (const bz of BAYS) {
      k.chunk = chunkOf(bz);
      k.at(chain(T(s * 1.07, 0, bz - 1.1)), () => seat(k, r, -s));
      k.at(chain(T(s * 1.07, 0, bz + 1.1), RY(Math.PI)), () => seat(k, r, s));
      k.at(wallFrame(s, bz), () => curtains(k, r));
      k.at(tableFrame(s, bz), () => { const t = r.range(0.96, 1); tablecloth(k, r, [t, t * 0.985, t * 0.96]); });
    }
  }
}
/** Table frame: +X points to the window. */
export const tableFrame = (s, bz) => (s > 0 ? T(1.06, 0, bz) : chain(T(-1.06, 0, bz), RY(Math.PI)));
void Matrix4; void RZ;
