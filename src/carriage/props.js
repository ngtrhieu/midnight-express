// Things people brought aboard, and the stories they left on the tables.
import { Matrix4, Vector3 } from 'three';
import { T, RX, RY, RZ, S, chain, spline } from '../geo/kit.js';
import { rng, mix, clamp, smooth, TAU, noise1, noise2 } from '../geo/rng.js';
import { BAYS, TABLE, MAT, chunkOf, paperUV, cardUV } from './plan.js';
import { PAGE, lie, leaf as pageLeaf, printed } from './novel.js';
import { tableFrame, fringe } from './soft.js';
import { star, leaf } from './shell.js';
import { candle } from './lamps.js';
import { gramophone } from './gramophone.js';

export const ANCHORS = { flames: [], steam: [], globe: null, funnel: null, horn: null };
const at = (k, x, y, z, a, fn) => k.at(chain(T(x, y, z), RY(a)), fn);
/** Something standing on a table, free to rock a little. R: how wide its foot is. */
const stand = (k, x, z, amt, R, fn, name = 'china') => k.move(x, TABLE.y, z, () => k.loose(amt, R, fn, name));
const circle = (R, y, n = 48) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return [R * Math.cos(a), y, R * Math.sin(a)]; });

// Porcelain UVs: u around, v selects a band of the painted pattern (0..0.5 plate radius, 0.5..1 cup height).
function plate(k, R = 0.13, tint = [1, 1, 1], pat = 0) {
  k.mat('porcelain', tint).lathe([[0, 0.003], [R * 0.52, 0.003], [R * 0.53, 0], [R * 0.57, 0], [R * 0.6, 0.004], [R * 0.72, 0.009], [R * 0.97, 0.0165], [R, 0.0182], [R * 0.985, 0.0202], [R * 0.72, 0.0128], [R * 0.62, 0.0078], [0, 0.0066]], 72, { bevel: 0.0016, sub: 0.008, uv: (a, l, p) => [pat + a / TAU, clamp(p[0] / R) * 0.5] });
}
function saucer(k) { plate(k, 0.075, [1, 1, 1], 1); }
function cup(k, r, fill = [0.34, 0.12, 0.03], pat = 1) {
  const H = 0.056;
  k.mat('porcelain').lathe([[0, 0.004], [0.017, 0.004], [0.018, 0], [0.0205, 0], [0.021, 0.004], [0.026, 0.009], [0.035, 0.022], [0.0395, 0.038], [0.0425, H - 0.001], [0.0428, H], [0.0415, H + 0.0004], [0.038, 0.038], [0.0335, 0.0225], [0.024, 0.011], [0, 0.008]], 56, { bevel: 0.0012, sub: 0.005, uv: (a, l, p) => [pat + a / TAU, 0.5 + 0.5 * clamp(p[1] / H)] });
  k.tube(spline([[0.0385, 0.044, 0], [0.052, 0.049, 0], [0.0615, 0.041, 0], [0.057, 0.026, 0], [0.043, 0.0185, 0], [0.031, 0.0185, 0]], 7), (t) => 0.0025 + 0.0012 * Math.abs(t - 0.5), 9);
  if (fill) k.liquid(0.0452, 0.039, 0.035, () => k.mat('liquid', fill).lathe([[0.0398, 0.0462], [0.0385, 0.0452], [0, 0.0452]], 40, { sub: 0.008 }));
}
function teaSet(k, r, x, z, a, { steam = true, fill, spoon = true } = {}) {
  at(k, x, TABLE.y, z, a, () => { k.loose(0.9, 0.04, () => saucer(k), 'china'); let n; k.move(0, 0.0072, 0, () => k.loose(2.2, 0.02, () => { cup(k, r, fill); n = k.item; }, 'tea')); if (spoon) at(k, 0.004, 0.0125, 0.055, 0.25, () => k.loose(1.8, 0.02, () => spoonGeo(k, 0.11), 'silver')); if (steam) ANCHORS.steam.push({ p: new Vector3(0, 0.0524, 0).applyMatrix4(k.M).toArray(), R: 0.034, item: n }); });
}
function teapot(k, r, x, z, a) {
  stand(k, x, z, 0.5, 0.04, () => k.at(RY(a), () => {
    k.mat('porcelain').lathe([[0, 0.003], [0.036, 0.003], [0.037, 0], [0.042, 0], [0.043, 0.005], [0.06, 0.02], [0.073, 0.048], [0.071, 0.078], [0.055, 0.1], [0.04, 0.108], [0.038, 0.112], [0.041, 0.1135]], 72, { bevel: 0.003, sub: 0.008, uv: (q, l, p) => [2 + q / TAU, 0.5 + 0.5 * clamp(p[1] / 0.112)] });
    k.lathe([[0.041, 0.1125], [0.042, 0.115], [0.03, 0.124], [0.012, 0.129], [0.006, 0.132], [0.005, 0.137], [0.0095, 0.143], [0.008, 0.151], [0, 0.154]], 48, { bevel: 0.0014, sub: 0.006, uv: (q, l, p) => [2 + q / TAU, 0.8] });
    k.tube(spline([[0.06, 0.035, 0], [0.088, 0.043, 0], [0.103, 0.067, 0], [0.111, 0.097, 0], [0.126, 0.114, 0]], 8), (t) => mix(0.0175, 0.0072, Math.pow(t, 0.7)), 18, { caps: false });
    k.tube(spline([[-0.058, 0.094, 0], [-0.088, 0.112, 0], [-0.114, 0.093, 0], [-0.112, 0.057, 0], [-0.088, 0.035, 0], [-0.064, 0.033, 0]], 8), (t) => 0.0052 + 0.002 * Math.abs(t - 0.5), 12);
    k.mat('gold').move(0, 0.1135, 0, () => k.torus(0.0415, 0.0012, 56, 6));
  }));
}
function wineGlass(k, x, z, { h = 0.2, fill = null, R = 0.037, level = 0.45 } = {}) {
  stand(k, x, z, 1.0, 0.03, () => {
    const b = h * 0.47, out = [[0, 0.0022], [0.012, 0.0034], [0.0045, 0.012], [0.0034, 0.03], [0.0033, b * 0.75], [0.0046, b * 0.93], [0.014, b * 1.04], [R * 0.78, b * 1.28], [R, b + (h - b) * 0.45], [R * 0.96, b + (h - b) * 0.72], [R * 0.85, h]];
    k.mat('glass').lathe([[0, 0], [0.032, 0], [0.0335, 0.0009], [0.031, 0.0018], ...out.slice(1)], 44, { bevel: 0.0012, sub: 0.012, soft: false });
    k.lathe([[R * 0.85, h], [R * 0.83, h - 0.0002], [R * 0.935, b + (h - b) * 0.72], [R * 0.97, b + (h - b) * 0.45], [R * 0.74, b * 1.3], [0.01, b * 1.1], [0, b * 1.08]], 44, { bevel: 0.001, sub: 0.012 });
    if (fill) { const y = b + (h - b) * level, q = R * 0.965; k.liquid(y, q, y - b, () => k.mat('wine', fill).lathe([[0, b * 1.085], [0.0098, b * 1.105], [R * 0.735, b * 1.31], [q, y - 0.001], [q * 0.985, y], [0, y - 0.0003]], 40, { sub: 0.012 })); }
  }, 'glass');
}
function coupe(k, x, z, fill) {
  stand(k, x, z, 1.2, 0.03, () => {
    k.mat('glass').lathe([[0, 0], [0.031, 0], [0.032, 0.001], [0.028, 0.002], [0.006, 0.006], [0.0033, 0.02], [0.0033, 0.085], [0.007, 0.096], [0.034, 0.107], [0.0455, 0.123], [0.0465, 0.142], [0.0453, 0.142], [0.044, 0.1245], [0.0325, 0.1095], [0, 0.1005]], 48, { bevel: 0.001, sub: 0.012 });
    if (fill) k.liquid(0.1318, 0.043, 0.018, () => k.mat('wine', fill).lathe([[0, 0.101], [0.032, 0.11], [0.0435, 0.125], [0.0443, 0.131], [0.043, 0.1318], [0, 0.1315]], 40, { sub: 0.012 }));
  }, 'glass');
}
function tumbler(k, x, z, fill) {
  stand(k, x, z, 1.1, 0.03, () => {
    const cut = (a, t) => 1 + (t < 0.4 ? 0.035 * (Math.abs(Math.sin(a * 6)) - 0.5) : 0);
    k.mat('glass').lathe([[0, 0], [0.029, 0], [0.031, 0.002], [0.034, 0.05], [0.0355, 0.085], [0.0345, 0.0852], [0.032, 0.05], [0.0285, 0.014], [0, 0.0125]], 60, { bevel: 0.001, sub: 0.01, wobble: cut });
    if (fill) k.liquid(0.0428, 0.03, 0.028, () => k.mat('wine', fill).lathe([[0, 0.013], [0.028, 0.0145], [0.031, 0.042], [0.03, 0.0428], [0, 0.0425]], 36, { sub: 0.01 }));
  }, 'glass');
}
function decanter(k, x, z, fill) {
  stand(k, x, z, 0.4, 0.05, () => {
    const facet = (a, t, y) => 1 + (y < 0.1 && y > 0.004 ? 0.03 * (Math.abs(Math.sin(a * 5 + y * 26)) + Math.abs(Math.sin(a * 5 - y * 26)) - 1.2) : 0);
    k.mat('glass').lathe([[0, 0], [0.05, 0], [0.054, 0.004], [0.057, 0.05], [0.052, 0.095], [0.03, 0.122], [0.016, 0.138], [0.0145, 0.17], [0.024, 0.185], [0.0235, 0.187], [0.0118, 0.172], [0.0118, 0.14]], 70, { bevel: 0.002, sub: 0.008, wobble: facet });
    k.lathe([[0.0075, 0.165], [0.0112, 0.184], [0.008, 0.19], [0.013, 0.197], [0.0225, 0.213], [0.013, 0.238], [0, 0.243]], 10, { bevel: 0.0004 });
    if (fill) k.liquid(0.082, 0.049, 0.07, () => k.mat('wine', fill).lathe([[0, 0.005], [0.049, 0.005], [0.0525, 0.05], [0.049, 0.082], [0, 0.0815]], 40, { sub: 0.012 }));
  }, 'glass');
}
function spoonGeo(k, L = 0.17) { // lies along +X, bowl at the +X end
  const b = L * 0.3; k.mat('silver');
  k.grid(12, 12, (u, v) => { const a = v * TAU, q = u, e = Math.cos(a) > 0 ? 1.12 : 1; return [L * 0.5 - b * 0.5 + q * Math.cos(a) * b * 0.5 * e, 0.0008 + 0.0065 * q * q * q, q * Math.sin(a) * b * 0.32]; }, { flip: false });
  handleBlade(k, -L * 0.5, L * 0.5 - b * 0.96, 0.0052, L);
}
function handleBlade(k, x0, x1, w, L) { // tapering handle with a fiddle end
  k.grid(18, 8, (u, v) => { const a = v * TAU, x = mix(x0, x1, u), ww = (w * (0.45 + 0.75 * Math.exp(-(((u - 0.06) / 0.16) ** 2)) + 0.18 * smooth(0.85, 1, u))) * Math.pow(Math.sin(Math.PI * clamp(u * 0.93 + 0.05)), 0.12) * (u < 0.02 ? 0.5 : 1); return [x, 0.0024 + 0.0042 * Math.sin(Math.PI * u) + 0.0011 * Math.sin(a), ww * Math.cos(a)]; }, { flip: true });
}
function fork(k, L = 0.19) {
  k.mat('silver'); const f = L * 0.5; handleBlade(k, -L * 0.5, f - 0.058, 0.0052, L);
  k.grid(8, 10, (u, v) => { const a = v * TAU, w = mix(0.003, 0.0115, smooth(0, 0.8, u)); return [mix(f - 0.06, f - 0.036, u), 0.0032 - 0.0012 * Math.sin(Math.PI * u) + 0.0009 * Math.sin(a), w * Math.cos(a)]; }, { flip: true });
  for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.0062; k.tube(spline([[f - 0.038, 0.0032, z], [f - 0.02, 0.0025, z], [f - 0.002, 0.0055, z * 0.96]], 5), (t) => mix(0.0018, 0.0008, t), 6); }
}
function knife(k, L = 0.215) {
  k.mat('silver'); handleBlade(k, -L * 0.5, -L * 0.02, 0.0056, L);
  k.grid(16, 6, (u, v) => { const a = v * TAU, w = 0.0088 * Math.pow(1 - Math.pow(u, 6), 0.5), c = 0.0028 * u; return [mix(-L * 0.03, L * 0.5, u), 0.0032 - 0.001 * u + 0.0007 * Math.sin(a), c * 0.6 + w * Math.cos(a)]; }, { flip: true });
}
function napkinFan(k, r) {
  k.mat('linen', [1, 0.98, 0.94]).grid(72, 14, (u, v) => { const a = mix(0.25, Math.PI - 0.25, u), z = Math.sin(u * TAU * 9) * 0.011 * (0.25 + v), R = 0.012 + v * 0.115; return [Math.cos(a) * R, 0.006 + Math.sin(a) * R, z]; }, { uv: (u, v) => [u * 0.4, v * 0.12] });
  k.mat('silver').move(0, 0.013, 0, () => k.at(RZ(Math.PI / 2), () => k.lathe([[0.0145, -0.011], [0.0165, -0.01], [0.0155, 0], [0.0165, 0.01], [0.0145, 0.011]], 28, { bevel: 0.001 })));
}
function napkinFold(k, r) {
  k.mat('linen', [1, 0.98, 0.94]); const w = 0.105, h = 0.2, f = (y0, b) => (u, v) => { const x = (u - 0.5) * w * 1, z = (v - 0.5) * h, e = Math.min(u, 1 - u) * w; return [x + 0.0015 * noise1(z * 30 + b, 3), y0 + 0.0055 * Math.sqrt(clamp(e / 0.006)) * (0.8 + 0.2 * noise2(x * 30, z * 20, b)), z]; };
  for (let i = 0; i < 3; i++) k.move(i * 0.0025, 0, -i * 0.002, () => k.grid(24, 20, f(i * 0.003, i), { flip: true, uv: (u, v) => [u * w, v * h] }));
}
function setting(k, r, x, side, { soup = false, napkin = 'fan', wine = null, cutlery = true, plates = 2 } = {}) {
  // side: +1 the diner sits at +Z, -1 at -Z
  k.at(chain(T(x, TABLE.y, side * 0.2), RY(side > 0 ? 0 : Math.PI)), () => {
    at(k, r.pm(0.004), 0, r.pm(0.003), r() * 6, () => { k.loose(0.4, 0.07, () => plate(k, 0.13), 'china'); if (plates > 1) k.move(0.001, 0.0068, 0.001, () => k.loose(0.8, 0.055, () => plate(k, 0.1, [1, 1, 1], 1), 'china')); });
    if (napkin === 'fan') at(k, 0, 0.0145, 0, r.pm(0.1), () => napkinFan(k, r));
    if (cutlery) { at(k, -0.155, 0.0006, 0.002, Math.PI / 2 + r.pm(0.03), () => k.loose(0.8, 0.02, () => fork(k), 'silver')); at(k, -0.182, 0.0006, 0.012, Math.PI / 2 + r.pm(0.03), () => k.loose(0.8, 0.02, () => fork(k, 0.165), 'silver')); at(k, 0.153, 0.0006, 0.002, Math.PI / 2 + r.pm(0.03), () => k.loose(0.8, 0.02, () => knife(k), 'silver')); at(k, 0.18, 0.0006, 0.01, Math.PI / 2 + r.pm(0.03), () => k.loose(0.8, 0.02, () => spoonGeo(k, 0.175), 'silver')); }
    if (napkin === 'fold') at(k, -0.225, 0.0004, 0.01, r.pm(0.06), () => napkinFold(k, r));
  });
}

function sheet(k, r, w, h, cell, { curl = 0.004, bend = 0, tint = [1, 1, 1], seed = 1 } = {}) {
  const uv = paperUV(cell);
  k.mat('paper', tint).grid(16, 20, (u, v) => { const x = (u - 0.5) * w, z = (v - 0.5) * h, c = Math.pow(Math.abs(u - 0.5) * 2, 3) * Math.pow(Math.abs(v - 0.5) * 2, 2); return [x, 0.0007 + curl * c + bend * (v - 0.5) ** 2 + 0.0008 * (1 + noise2(x * 25, z * 25, seed)) + curl * 0.35 * Math.pow(u, 6), z]; }, { flip: true, uv: (u, v) => uv(u, v) });
}
function openBook(k, r, x, z, a) {
  at(k, x, TABLE.y, z, a, () => k.thing('novel', () => {
    const { W, H } = PAGE, item = k.items[k.item - 1], face = printed(0), sheets = (item.sheets = {}), as = (n, fn) => { k.mat('paper'); const a = k.cur.nv; fn(); sheets[n] = [a, k.cur.nv]; }; item.chunk = k.chunk;
    k.mat('leather', [0.36, 0.08, 0.07]).move(0, 0.0025, 0, () => k.box(W * 2 + 0.014, 0.004, H + 0.012, 0.0018, { sub: 0.03 }));
    for (const s of [-1, 1]) {
      const prof = (u) => lie(s, u);
      as(s > 0 ? 'under' : 'left', () => k.grid(26, 14, (u, v) => { const q = s > 0 ? u : 1 - u; return [s * q * W, prof(q), (v - 0.5) * H]; }, { flip: true, uv: (u, v) => paperUV(face[s > 0 ? 3 : 0])(u, v) }));
      k.mat('paper', [0.86, 0.8, 0.7]).grid(3, 14, (u, v) => { const y = mix(0.0045, prof(1), u); return [s * (W + 0.003 * (1 - u)), y, (v - 0.5) * H]; }, { uv: () => paperUV('blank')(0.5, 0.5), normal: () => [s, 0, 0] });
      for (const e of [-1, 1]) k.grid(26, 3, (u, v) => { const q = s > 0 ? u : 1 - u; return [s * q * W, mix(0.0045, prof(q), v), (e * H) / 2]; }, { uv: () => paperUV('blank')(0.5, 0.5), normal: () => [0, 0, e] });
    }
    // One leaf, caught mid-turn, printed on both sides. Play turns it by hand.
    const L = pageLeaf(PAGE.rest), on = (u) => L[Math.round(u * PAGE.nu)]; for (const b of [0, 1]) as(b ? 'verso' : 'recto', () => k.grid(PAGE.nu, PAGE.nv, (u, v) => [on(u)[0], on(u)[1] - b * 0.0002, (v - 0.5) * H * 0.998], { flip: !b, normal: (u) => { const i = Math.round(u * PAGE.nu), p = L[Math.max(0, i - 1)], q = L[Math.min(PAGE.nu, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) * (b ? -1 : 1); return [(p[1] - q[1]) / l, (q[0] - p[0]) / l, 0]; }, uv: (u, v) => paperUV(face[b ? 2 : 1])(b ? 1 - u : u, v) }));
    k.mat('fabric', [0.5, 0.05, 0.07]).grid(2, 24, (u, v) => { const x = 0.022 + (u - 0.5) * 0.007 + 0.012 * v * v, y = lie(1, x / W) + 0.0005, z = (v - 0.5) * H + 0.035 * v, o = Math.max(0, z - H / 2 - 0.001); return [x, o > 0 ? Math.max(0.0012, y * (1 - (o / 0.034) ** 1.6)) : y, z]; }, { flip: true });
  }));
}
function book(k, r, x, y, z, a, [w, h, d], tint) {
  at(k, x, y, z, a, () => k.thing('book', () => {
    k.mat('paper', [0.88, 0.83, 0.72]).move(0.002, h / 2, 0, () => { const m = k.cur, s0 = m.nv; k.box(w - 0.008, h - 0.006, d - 0.008, 0.001, { sub: 0.03 }); const uv = paperUV('blank'); for (let i = s0; i < m.nv; i++) { const q = uv(0.5, 0.5); m.uv[i * 2] = q[0]; m.uv[i * 2 + 1] = q[1]; } });
    k.mat('leather', tint).grain(r); k.move(0, 0.0016, 0, () => k.box(w, 0.0032, d, 0.0012, { sub: 0.03 })); k.move(0, h - 0.0016, 0, () => k.box(w, 0.0032, d, 0.0012, { sub: 0.03 }));
    k.move(-w / 2, h / 2, 0, () => k.box(0.005, h, d, 0.0022, { sub: 0.03 })); for (const q of [-0.3, 0, 0.3]) k.move(-w / 2 - 0.0015, h / 2, q * d, () => k.box(0.004, h * 0.96, 0.004, 0.0015));
    k.mat('gold'); for (const q of [-0.36, 0.36]) k.move(-w / 2 - 0.0026, h / 2, q * d, () => k.box(0.0006, h * 0.86, 0.002, 0.0002)); k.at(chain(T(0.004, h + 0.0001, 0), RX(-Math.PI / 2)), () => star(k, w * 0.17, 0.0009, 8, 0.5));
  }));
}
function letters(k, r, x, z) {
  at(k, x, TABLE.y, z, 0, () => {
    at(k, 0.03, 0, 0.02, 0.35, () => k.thing('letter', () => sheet(k, r, 0.15, 0.21, 'letterB', { seed: 4 }))); at(k, -0.03, 0.0015, -0.01, -0.12, () => k.thing('letter', () => sheet(k, r, 0.15, 0.21, 'letterA', { curl: 0.009, bend: 0.12, seed: 8 })));
    at(k, 0.155, 0.0005, -0.075, 0.5, () => k.thing('envelope', () => { sheet(k, r, 0.155, 0.1, 'envelope', { seed: 2 }); k.mat('wax', [0.9, 0.08, 0.06]).move(0, 0.003, 0.004, () => k.lathe([[0.0125, -0.0012], [0.0132, 0.001], [0.011, 0.0026], [0.0085, 0.0016], [0, 0.0018]], 26, { bevel: 0.0008, wobble: (a) => 1 + 0.09 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7) })); k.mat('wax', [0.95, 0.12, 0.08]).at(chain(T(0, 0.0048, 0.004), RX(-Math.PI / 2)), () => star(k, 0.0062, 0.001)); }));
    at(k, 0.088, 0.0042, 0.085, 2.75, () => pen(k));
    k.move(0.2, 0, 0.06, () => { k.mat('glass').lathe([[0, 0], [0.025, 0], [0.0265, 0.003], [0.0265, 0.028], [0.018, 0.035], [0.012, 0.037], [0.012, 0.043], [0.016, 0.0455], [0.0105, 0.046], [0.0095, 0.036], [0.022, 0.026], [0.022, 0.006], [0, 0.005]], 8, { bevel: 0.0015 }); k.mat('wine', [0.01, 0.015, 0.05]).lathe([[0, 0.0055], [0.0215, 0.0065], [0.0215, 0.02], [0, 0.0198]], 24); k.mat('brass').move(0.036, 0.0, 0.012, () => k.lathe([[0.017, 0], [0.0172, 0.004], [0.0125, 0.009], [0.006, 0.014], [0.0085, 0.019], [0, 0.022]], 24, { bevel: 0.001 })); });
  });
}
function pen(k) {
  k.at(RZ(Math.PI / 2 - 0.04), () => { k.mat('lacquer', [0.02, 0.05, 0.12]).lathe([[0.0018, -0.045], [0.0042, -0.04], [0.0052, -0.02], [0.0055, 0.02], [0.005, 0.06], [0.0025, 0.072], [0, 0.073]], 18, { sub: 0.01 }); k.mat('gold').lathe([[0.0002, -0.062], [0.0016, -0.056], [0.0022, -0.046], [0.0018, -0.044]], 10); k.lathe([[0.0056, 0.014], [0.006, 0.0145], [0.006, 0.0175], [0.0056, 0.018]], 18); });
}
function pocketWatch(k, r, x, z, a) {
  stand(k, x, z, 0.7, 0.02, () => k.at(RY(a), () => {
    k.facing();
    k.mat('gold').lathe([[0, 0.0008], [0.017, 0.001], [0.0225, 0.0045], [0.0228, 0.007], [0.0215, 0.0098], [0.0195, 0.0103], [0.0192, 0.0085]], 56, { bevel: 0.0008 });
    k.mat('paper').grid(24, 6, (u, v) => { const t = u * TAU; return [v * 0.0195 * Math.cos(t), 0.0086, v * 0.0195 * Math.sin(t)]; }, { flip: true, normal: () => [0, 1, 0], uv: (u, v) => { const t = u * TAU; return paperUV('watch')(0.5 + 0.5 * v * Math.cos(t), 0.5 + 0.5 * v * Math.sin(t)); } });
    k.mat('lacquer', [0.62, 0.07, 0.06]); [[0.1, 0.0112, 0.0021], [-0.12, 0.0165, 0.0014]].forEach(([q, L, w], i) => k.move(0, 0.009, 0, () => k.part(['hour', 'minute'][i], [0, 1, 0], () => k.at(chain(RY(q), RX(-Math.PI / 2)), () => k.grid(2, 4, (u, v) => [(u * 2 - 1) * w * (1 - v * 0.7), v * L - 0.002, 0.0003])), { from: q })));
    k.mat('crystal').lathe([[0.0194, 0.0099], [0.0188, 0.0104], [0.012, 0.0106], [0, 0.01065]], 48, { sub: 0.004 });
    k.at(chain(T(0, 0.006, -0.0228), RX(-Math.PI / 2)), () => { k.mat('gold').lathe([[0.0028, 0], [0.0028, 0.003], [0.0042, 0.0036], [0.0042, 0.0072], [0.0028, 0.0084], [0, 0.0088]], 14, { bevel: 0.0005 }); k.at(chain(T(0, 0.0105, 0), RX(Math.PI / 2)), () => k.torus(0.0062, 0.0009, 24, 6)); });
    // Hinged lid lying open.
    k.at(chain(T(0, 0.004, 0.0232), RX(0.32)), () => k.move(0, 0, 0.0225, () => { k.mat('gold').lathe([[0, 0], [0.016, 0.0006], [0.0215, 0.003], [0.0205, 0.0034], [0.0155, 0.0016], [0, 0.001]], 48, { bevel: 0.0004 }); k.at(chain(T(0, 0.0014, 0), RX(-Math.PI / 2)), () => star(k, 0.009, 0.0005, 8, 0.4)); }));
    // Curb chain, snaking off.
    const p = spline([[0, 0.003, -0.036], [0.018, 0.0018, -0.052], [0.05, 0.0018, -0.048], [0.066, 0.0018, -0.02], [0.05, 0.0018, 0.006], [0.062, 0.0018, 0.036], [0.095, 0.0018, 0.038]], 14); let d = 0, n = 0;
    for (let i = 1; i < p.length; i++) { const L = Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); d += L; if (d > 0.0033) { d = 0; const t = Math.atan2(p[i][2] - p[i - 1][2], p[i][0] - p[i - 1][0]); k.at(chain(T(...p[i]), RY(-t), RX(n++ % 2 ? 0.75 : -0.75), S(1.55, 1, 1)), () => k.torus(0.0017, 0.00055, 12, 5)); } }
  }), 'watch');
}
function spectacles(k, x, z, a) {
  stand(k, x, z, 0.8, 0.03, () => k.at(RY(a), () => { k.facing(); k.mat('gold'); for (const s of [-1, 1]) { k.at(chain(T(s * 0.03, 0.019, 0), RX(Math.PI / 2 - 0.12)), () => { k.mat('gold').torus(0.0205, 0.0009, 40, 6); k.mat('glass').lathe([[0.0203, 0], [0.012, 0.0009], [0, 0.0013]], 28, { sub: 0.004 }); }); k.mat('gold').tube(spline([[s * 0.0515, 0.022, 0], [s * 0.053, 0.021, -0.006], [s * 0.05, 0.012, -0.07], [s * 0.046, 0.0012, -0.115]], 6), 0.0009, 6); } k.tube(spline([[-0.0095, 0.022, 0], [0, 0.0265, 0.002], [0.0095, 0.022, 0]], 6), 0.001, 6); }), 'spectacles');
}

function chess(k, r, x, z, a) {
  at(k, x, TABLE.y, z, a, () => {
    const c = 0.034, B = c * 8;
    k.mat('wood', [0.62, 0.55, 0.52]).grain(r).move(0, 0.009, 0, () => k.box(B + 0.04, 0.018, B + 0.04, 0.004, { sub: 0.03 }));
    k.mat('gold').sweep([[-B / 2, 0.018, -B / 2], [-B / 2, 0.018, B / 2], [B / 2, 0.018, B / 2], [B / 2, 0.018, -B / 2]], [[-0.001, 0], [-0.0015, 0.0008], [-0.003, 0.0008], [-0.0035, 0]].map(([p, q]) => [p, q]), { normal: [0, 1, 0], closed: true, sub: 0.03 });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const d = (i + j) % 2, t = r.range(0.9, 1.1); k.mat('wood', d ? [2.1 * t, 1.75 * t, 1.3 * t].map((q) => Math.min(1, q * 0.48)) : [0.3 * t, 0.24 * t, 0.22 * t], 0.35 + 0.65 * d).grain(r); k.grid(3, 3, (u, v) => [(i - 4 + u) * c, 0.0183, (j - 4 + v) * c], { flip: true, uv: (u, v) => [u * c, v * c] }); }
    const W = [0.86, 0.76, 0.58], D = [0.1, 0.045, 0.035], P = (f, rk, kind, col) => k.move((f - 3.5) * c + r.pm(0.002), 0.0185, (3.5 - rk) * c + r.pm(0.002), () => k.loose(2.4, 0.01, () => piece(k, r, kind, col === 'w' ? W : D, col === 'w' ? 0 : Math.PI), 'chess', { sq: [f, rk], step: c }));
    // A quiet middlegame; White to move, and in no hurry.
    'g1K f1R d1R d2Q f3N c3N e2B a2P b2P f2P g2P h3P d4P e3P'.split(' ').forEach((s) => P(s.charCodeAt(0) - 97, +s[1] - 1, s[2], 'w'));
    'g8K f8R c8R d8Q f6N d7N e7B b7B a6P b5P f7P g7P h7P d5P e6P'.split(' ').forEach((s) => P(s.charCodeAt(0) - 97, +s[1] - 1, s[2], 'b'));
    k.move(B / 2 + 0.045, 0, 0.05, () => k.at(chain(T(0, 0.008, 0), RZ(Math.PI / 2)), () => piece(k, r, 'P', D, 0))); k.move(-B / 2 - 0.045, 0, -0.02, () => piece(k, r, 'B', W, 1)); k.move(-B / 2 - 0.05, 0, 0.03, () => piece(k, r, 'P', W, 1)); k.move(B / 2 + 0.05, 0, 0.0, () => piece(k, r, 'N', D, 1));
  });
}
function piece(k, r, t, col, face) {
  k.mat('lacquer', col); const h = { P: 0.032, N: 0.042, B: 0.046, R: 0.038, Q: 0.055, K: 0.06 }[t], q = t === 'P' ? 0.0098 : 0.0118;
  const base = [[q, 0], [q, 0.003], [q * 0.9, 0.0045], [q * 0.92, 0.006], [q * 0.62, 0.009], [q * 0.44, h * 0.42]], top = { P: [[q * 0.36, h * 0.6], [q * 0.62, h * 0.63], [q * 0.35, h * 0.67], [q * 0.58, h * 0.8], [q * 0.4, h * 0.95], [0, h]], N: [[q * 0.5, h * 0.44], [q * 0.7, h * 0.46], [0, h * 0.48]], B: [[q * 0.36, h * 0.6], [q * 0.6, h * 0.63], [q * 0.36, h * 0.67], [q * 0.56, h * 0.78], [q * 0.32, h * 0.93], [q * 0.18, h * 0.95], [q * 0.18, h * 0.99], [0, h]], R: [[q * 0.46, h * 0.68], [q * 0.72, h * 0.73], [q * 0.74, h], [q * 0.5, h], [q * 0.48, h * 0.9], [0, h * 0.9]], Q: [[q * 0.34, h * 0.68], [q * 0.62, h * 0.71], [q * 0.38, h * 0.75], [q * 0.72, h * 0.93], [q * 0.4, h * 0.92], [q * 0.18, h * 0.95], [0, h]], K: [[q * 0.36, h * 0.66], [q * 0.62, h * 0.69], [q * 0.4, h * 0.73], [q * 0.66, h * 0.87], [q * 0.3, h * 0.9], [0, h * 0.91]] }[t];
  k.lathe([...base, ...top], 22, { bevel: 0.0007 });
  if (t === 'K') { k.move(0, h * 0.955, 0, () => { k.box(0.0018, 0.0075, 0.0018, 0.0004); k.move(0, 0.0006, 0, () => k.box(0.0055, 0.0018, 0.0018, 0.0004)); }); }
  if (t === 'N') { const s = [[-0.006, 0.019], [0.0062, 0.019], [0.0058, 0.0225], [0.002, 0.0255], [0.0045, 0.0285], [0.0098, 0.0285], [0.0105, 0.0315], [0.0065, 0.0365], [0.003, 0.039], [0.0015, 0.0425], [-0.0008, 0.0398], [-0.0045, 0.037], [-0.0072, 0.0305], [-0.0075, 0.024]]; k.at(chain(RY(face + 0.4), T(0, 0, -0.0035)), () => k.extrude(spline(s, 3, true), 0.007, 0.0016)); }
}

function starChart(k, r, x, z, a) {
  at(k, x, TABLE.y, z, a, () => {
    const w = 0.46, h = 0.33, uv = paperUV('chart');
    k.mat('paper').grid(48, 34, (u, v) => { const X = (u - 0.5) * w, Z = (v - 0.5) * h, e = clamp((0.09 - u) / 0.09), g = clamp((u - 0.94) / 0.06); return [X + 0.02 * e * e, 0.0012 + 0.034 * e * e + 0.012 * g * g + 0.0012 * (1 + noise2(X * 14, Z * 14, 7)), Z]; }, { flip: true, uv: (u, v) => uv(u, v) });
    k.move(0.1, 0.002, 0.08, () => k.thing('compass', () => compass(k))); k.move(0.17, 0.0025, -0.1, () => at(k, 0, 0, 0, 0.6, () => k.thing('magnifier', () => magnifier(k))));
    at(k, -0.06, 0.018, 0.13, 0.12, () => k.thing('telescope', () => telescope(k))); k.move(0.205, 0, 0.14, () => { k.mat('paint', [0.05, 0.12, 0.1]).box(0.03, 0.02, 0.03, 0.002); });
  });
}
function compass(k) {
  k.mat('brass').lathe([[0, 0], [0.026, 0], [0.028, 0.002], [0.028, 0.011], [0.0265, 0.0135], [0.0245, 0.0135], [0.024, 0.009]], 48, { bevel: 0.001 });
  k.mat('paper').grid(24, 4, (u, v) => { const t = u * TAU; return [v * 0.0242 * Math.cos(t), 0.009, v * 0.0242 * Math.sin(t)]; }, { flip: true, normal: () => [0, 1, 0], uv: (u, v) => { const t = u * TAU; return paperUV('compass')(0.5 + 0.48 * v * Math.cos(t), 0.5 + 0.48 * v * Math.sin(t)); } });
  k.part('needle', [0, 1, 0], () => k.at(RY(0.7), () => { k.mat('lacquer', [0.5, 0.03, 0.03]).at(chain(T(0, 0.0105, 0), RX(-Math.PI / 2)), () => k.grid(2, 4, (u, v) => [(u * 2 - 1) * 0.003 * (1 - v), v * 0.019, 0.0004 * (1 - Math.abs(u * 2 - 1))])); k.mat('silver').at(chain(T(0, 0.0105, 0), RY(Math.PI), RX(-Math.PI / 2)), () => k.grid(2, 4, (u, v) => [(u * 2 - 1) * 0.003 * (1 - v), v * 0.019, 0.0004 * (1 - Math.abs(u * 2 - 1))])); }), { from: 0.7 });
  k.mat('crystal').lathe([[0.0245, 0.0127], [0.0238, 0.013], [0.014, 0.0131], [0, 0.01315]], 48, { sub: 0.005 });
}
function magnifier(k) { k.mat('brass').move(0, 0.004, 0, () => { k.torus(0.034, 0.0032, 48, 9); k.mat('glass').lathe([[0.033, 0], [0.02, 0.0028], [0, 0.004]], 32, { sub: 0.005 }); k.mat('wood', [0.6, 0.45, 0.4]).at(chain(T(0.038, 0, 0), RZ(-Math.PI / 2)), () => k.lathe([[0.0035, 0], [0.004, 0.01], [0.0065, 0.022], [0.0058, 0.06], [0.0072, 0.085], [0, 0.092]], 16, { bevel: 0.001, sub: 0.01 })); }); }
function telescope(k) { // lying along X
  k.at(RZ(-Math.PI / 2), () => { k.mat('brass', [1, 1, 1], 0.7); k.lathe([[0.0125, -0.16], [0.0145, -0.159], [0.0145, -0.15], [0.0118, -0.147], [0.0118, -0.095]], 32, { bevel: 0.0008, sub: 0.02 }); k.lathe([[0.0118, -0.096], [0.0152, -0.095], [0.0152, -0.088], [0.014, -0.086], [0.014, -0.02]], 32, { bevel: 0.0008, sub: 0.02 }); k.lathe([[0.014, -0.021], [0.0176, -0.02], [0.0176, -0.012], [0.0168, -0.01]], 32, { bevel: 0.0008 }); k.mat('leather', [0.2, 0.09, 0.05]).lathe([[0.0168, -0.01], [0.0168, 0.09]], 32, { sub: 0.02 }); k.mat('brass').lathe([[0.0168, 0.09], [0.0182, 0.091], [0.0182, 0.108], [0.0155, 0.109], [0.015, 0.1]], 32, { bevel: 0.0008 }); k.mat('glass').lathe([[0.0152, 0.1], [0.008, 0.103], [0, 0.104]], 24, { sub: 0.004 }); k.mat('lacquer', [0.02, 0.02, 0.02]).lathe([[0.0125, -0.158], [0.004, -0.1585], [0, -0.1585]], 20); });
}

function vase(k, r, x, z, kind) {
  stand(k, x, z, 0.5, 0.027, () => {
    if (kind === 'roses') {
      k.mat('silver', [1, 1, 1], 0.85).lathe([[0, 0], [0.028, 0], [0.029, 0.004], [0.016, 0.012], [0.02, 0.03], [0.034, 0.052], [0.033, 0.074], [0.023, 0.09], [0.028, 0.1], [0.026, 0.1], [0.021, 0.088], [0, 0.08]], 40, { bevel: 0.002, wobble: (a, t, y) => 1 + (y > 0.02 && y < 0.09 ? 0.025 * Math.abs(Math.sin(a * 7 + y * 40)) : 0) });
      k.stems(0.085, () => { [[0, 0.155, 0, 0.028], [0.034, 0.133, 0.012, 0.025], [-0.026, 0.136, 0.026, 0.024], [-0.022, 0.13, -0.03, 0.025], [0.02, 0.126, -0.036, 0.021]].forEach(([X, Y, Z, q], i) => { k.mat('petal', i % 2 ? [1, 0.93, 0.86] : [1, 0.88, 0.8]).at(chain(T(X, Y, Z), RZ(-X * 9), RX(Z * 9)), () => rose(k, r, q)); k.mat('plant', [0.2, 0.32, 0.14]).tube([[X * 0.35, 0.085, Z * 0.35], [X * 0.8, Y - 0.026, Z * 0.8], [X * 0.97, Y - 0.01, Z * 0.97]], 0.0018, 6); });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + r.pm(0.2); k.mat('plant', [0.13, r.range(0.25, 0.36), 0.12]).at(chain(RY(a), T(0, 0.095, 0.018), RX(r.range(0.6, 1.25))), () => leaf(k, 0.011, r.range(0.035, 0.055), 0.012)); } });
    } else {
      k.mat('glass').lathe([[0, 0], [0.026, 0], [0.028, 0.003], [0.03, 0.04], [0.021, 0.075], [0.019, 0.095], [0.023, 0.104], [0.022, 0.1045], [0.0172, 0.095], [0.019, 0.075], [0.0275, 0.04], [0.025, 0.008], [0, 0.007]], 40, { bevel: 0.0014, sub: 0.01 });
      k.stems(0.095, () => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + r.pm(0.4), L = r.range(0.11, 0.17), o = r.range(0.35, 0.8), tip = [Math.cos(a) * L * o, 0.09 + L * (1 - o * 0.45), Math.sin(a) * L * o]; const p = spline([[Math.cos(a) * -0.01, 0.012, Math.sin(a) * -0.01], [Math.cos(a) * 0.012, 0.096, Math.sin(a) * 0.012], [tip[0] * 0.6, mix(0.096, tip[1], 0.62), tip[2] * 0.6], tip], 7);
        k.mat('plant', [0.2, 0.12, 0.08]).tube(p, (t) => mix(0.0017, 0.0008, t), 6);
        for (let j = 9; j < p.length; j++) { const q = p[j]; if (i % 2) { for (let n = 0; n < 2; n++) k.mat('lacquer', [0.62, 0.02, 0.025]).move(q[0] + r.pm(0.009), q[1] + r.pm(0.006), q[2] + r.pm(0.009), () => k.sphere(r.range(0.0032, 0.0048), 8)); } else sprig(k, r, q, p[j - 1]); } } });
    }
  });
}
function sprig(k, r, q, prev) { // fir needles around one point of a stem
  const m = k.mat('plant', [0.09, r.range(0.2, 0.28), 0.12]).cur; for (let n = 0; n < 14; n++) { const d = [q[0] - prev[0] + r.pm(0.01), q[1] - prev[1] + r.pm(0.01), q[2] - prev[2] + r.pm(0.01)], l = Math.hypot(...d) || 1, L = 0.016, p1 = q.map((v, i) => v + (prev[i] - v) * r()), tip = p1.map((v, i) => v + (d[i] / l) * L), s = [r.pm(0.0008), r.pm(0.0004), r.pm(0.0008)]; m.reserve(3, 3); const N = [d[1] / l, d[2] / l, d[0] / l]; k.tri(k.vert(p1.map((v, i) => v + s[i]), N, 0, 0), k.vert(p1.map((v, i) => v - s[i]), N, 1, 0), k.vert(tip, N, 0.5, 1)); }
}
function rose(k, r, q) {
  for (let i = 0; i < 13; i++) { const a = i * 2.4, t = i / 12, R = q * mix(0.16, 0.72, t), h = q * mix(1.05, 0.72, t), op = mix(0.05, 0.75, t * t);
    k.at(RY(a), () => k.grid(8, 7, (u, v) => { const w = (u - 0.5) * mix(2.6, 1.5, t), rr = R * (0.45 + 0.55 * Math.sin(v * 1.6)) + op * q * v * v * 0.55, y = -q * 0.45 + h * v * (1 - 0.18 * Math.abs(u - 0.5) * 2) - op * q * 0.32 * v * v * v; return [rr * Math.sin(w), y, rr * Math.cos(w)]; }, { uv: (u, v) => [u, v], col: (u, v) => [1, mix(0.86, 1, v), mix(0.78, 1, v), mix(0.45, 1, v)] })); }
}

function giftBox(k, r, x, z, a, [w, h, d], tint, ribbon) {
  at(k, x, TABLE.y, z, a, () => k.thing('gift', () => {
    k.mat('paint', tint).move(0, h / 2, 0, () => k.box(w, h, d, 0.0025, { sub: 0.025 })); k.move(0, h * 0.9, 0, () => k.box(w + 0.005, h * 0.24, d + 0.005, 0.0025, { sub: 0.025 }));
    k.mat('satin', ribbon); const H = h * 1.02 + 0.0012; k.move(0, H / 2, 0, () => { k.box(0.018, H, d + 0.0075, 0.0012, { sub: 0.02 }); k.box(w + 0.0075, H, 0.018, 0.0012, { sub: 0.02 }); });
    k.move(0, H, 0, () => { for (let i = 0; i < 4; i++) { const q = i % 2 ? 0.03 : 0.036, b = (i * Math.PI) / 2 + 0.5; k.at(RY(b), () => k.grid(3, 22, (u, v) => { const t = v * TAU - Math.PI / 2; return [q * (0.52 + 0.52 * Math.sin(t)) + 0.001, 0.0035 + 0.019 * Math.max(0, 0.52 + 0.5 * Math.cos(t + 0.35)) * Math.sin(Math.PI * clamp(v * 1.0)) ** 0.5, (u - 0.5) * 0.017 * (0.35 + 0.65 * Math.sin(Math.PI * v))]; }, { uv: (u, v) => [u * 0.02, v * 0.1] })); }
      k.sphere(0.0065, 12, { squash: 0.75 }); for (const s of [-1, 1]) k.grid(3, 14, (u, v) => [s * (0.006 + 0.052 * v), 0.0035 + 0.007 * Math.sin(v * 9) * (1 - v * 0.6), (u - 0.5) * 0.016 + 0.02 * v * s], { uv: (u, v) => [u * 0.02, v * 0.05] }); });
  }));
}
function champagne(k, r, x, z) {
  stand(k, x, z, 0.3, 0.055, () => {
    k.mat('silver', [1, 1, 1], 0.85).lathe([[0, 0.004], [0.05, 0.004], [0.052, 0], [0.058, 0], [0.058, 0.006], [0.05, 0.014], [0.062, 0.05], [0.078, 0.13], [0.084, 0.165], [0.089, 0.169], [0.087, 0.173], [0.081, 0.168], [0.073, 0.12], [0.056, 0.03], [0, 0.026]], 64, { bevel: 0.002, sub: 0.012, wobble: (a, t, y) => 1 + (y > 0.02 && y < 0.15 ? 0.012 * Math.cos(a * 20) : 0) });
    for (const s of [-1, 1]) k.at(chain(T(s * 0.088, 0.14, 0), RY(Math.PI / 2), RX(Math.PI / 2)), () => k.torus(0.018, 0.0032, 24, 8));
    for (let i = 0; i < 26; i++) { const a = r() * TAU, q = Math.sqrt(r()) * 0.066; k.mat('glass').at(chain(T(q * Math.cos(a), 0.147 + r.pm(0.01), q * Math.sin(a)), RY(r() * 6), RX(r() * 6)), () => k.box(0.024, 0.02, 0.022, 0.004, { seg: 1, sub: 1 })); }
    k.at(chain(T(0.012, 0.075, 0), RZ(-0.24), RX(0.1)), () => k.loose(0.9, 0.01, () => { k.mat('bottle', [0.05, 0.13, 0.05]).lathe([[0, 0], [0.036, 0], [0.039, 0.004], [0.039, 0.115], [0.034, 0.142], [0.018, 0.178], [0.0145, 0.2], [0.0145, 0.21]], 40, { bevel: 0.002, sub: 0.015 }); k.mat('gold').lathe([[0.0155, 0.178], [0.0165, 0.18], [0.0158, 0.222], [0.0175, 0.226], [0.0175, 0.234], [0.0155, 0.238], [0.0165, 0.246], [0.01, 0.256], [0, 0.257]], 28, { bevel: 0.0016, sub: 0.01, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 11 + t * 9) }); k.mat('paper').grid(14, 6, (u, v) => { const a = (u - 0.5) * 1.9; return [0.0393 * Math.sin(a), 0.04 + v * 0.062, 0.0393 * Math.cos(a)]; }, { uv: (u, v) => paperUV('label')(u, 1 - v) }); }));
  }, 'silver');
}
function cakeStand(k, r, x, z) {
  stand(k, x, z, 0.35, 0.045, () => {
    k.mat('porcelain').lathe([[0, 0.002], [0.046, 0], [0.047, 0.004], [0.016, 0.014], [0.01, 0.03], [0.012, 0.066], [0.03, 0.078], [0.112, 0.084], [0.118, 0.092], [0.114, 0.093], [0.106, 0.0885], [0, 0.087]], 64, { bevel: 0.002, sub: 0.01, wobble: (a, t, y) => 1 + (y > 0.082 && t > 0.5 ? 0.018 * Math.cos(a * 16) * clamp((y - 0.082) / 0.01) : 0), uv: (a, l, p) => [a / TAU, clamp(p[0] / 0.118) * 0.5] });
    k.move(0, 0.0885, 0, () => {
      const cream = [1, 0.93, 0.8], C = 5.35; // one slice already gone
      k.mat('cake', [0.42, 0.2, 0.09]).lathe([[0, 0], [0.074, 0], [0.076, 0.003], [0.076, 0.022]], 60, { arc: C / TAU, sub: 0.01 }); k.mat('cake', cream).lathe([[0.076, 0.022], [0.0775, 0.024], [0.0765, 0.028]], 60, { arc: C / TAU }); k.mat('cake', [0.42, 0.2, 0.09]).lathe([[0.076, 0.028], [0.076, 0.05]], 60, { arc: C / TAU, sub: 0.01 });
      k.mat('cake', [1, 0.96, 0.9]).lathe([[0.0762, 0.047], [0.079, 0.0475], [0.0785, 0.056], [0.073, 0.0605], [0, 0.0605]], 64, { arc: C / TAU, bevel: 0.002, sub: 0.01, wobble: (a, t, y) => 1 + (y < 0.05 ? 0.012 * Math.sin(a * 9) : 0) });
      for (const a of [0, C]) k.at(RY(-a), () => { const f = (y0, y1, c) => k.mat('cake', c).grid(10, 3, (u, v) => [u * 0.0755, mix(y0, y1, v), 0], { normal: () => [0, 0, a ? 1 : -1], uv: (u, v) => [u * 0.07, v * 0.02] }); f(0, 0.022, [0.5, 0.25, 0.12]); f(0.022, 0.028, cream); f(0.028, 0.0495, [0.5, 0.25, 0.12]); f(0.0495, 0.0605, [1, 0.96, 0.9]); });
      for (let i = 0; i < 9; i++) { const a = 0.35 + (i / 9) * (C - 0.3), X = 0.06 * Math.cos(a), Z = 0.06 * Math.sin(a); k.mat('cake', [1, 0.97, 0.92]).move(X, 0.0605, Z, () => k.lathe([[0.0098, 0], [0.0102, 0.003], [0.0075, 0.007], [0.0035, 0.011], [0, 0.0145]], 20, { wobble: (q, t) => 1 + 0.16 * Math.cos(q * 6 + t * 5) })); if (i % 2 === 0) k.mat('lacquer', [0.6, 0.02, 0.03]).move(X, 0.0735, Z, () => k.sphere(0.0052, 12)); }
      for (let i = 0; i < 3; i++) k.mat('plant', [0.1, 0.3, 0.14]).at(chain(T(0.008, 0.061, 0.004), RY(i * 2.1), RX(1.35)), () => leaf(k, 0.009, 0.026, 0.005)); for (let i = 0; i < 3; i++) k.mat('lacquer', [0.62, 0.02, 0.03]).move(0.008 + 0.005 * Math.cos(i * 2.1), 0.0645, 0.004 + 0.005 * Math.sin(i * 2.1), () => k.sphere(0.0045, 12));
    });
  });
}
function macarons(k, r, x, z) {
  at(k, x, TABLE.y, z, 0.3, () => { plate(k, 0.085, [1, 1, 1], 1); const cs = [[0.95, 0.68, 0.7], [0.78, 0.86, 0.62], [0.9, 0.78, 0.56], [0.72, 0.64, 0.82]]; [[0, 0, 0.0], [0.042, 0.004, 0.01], [-0.02, 0.0, 0.038], [-0.024, 0.0, -0.034], [0.02, 0, -0.036], [0.006, 0.0185, 0.004]].forEach(([X, Y, Z], i) => k.at(chain(T(X, 0.0085 + Y, Z), RZ(r.pm(0.12)), RX(r.pm(0.12))), () => { const c = cs[i % 4]; k.mat('cake', c).lathe([[0, 0], [0.0165, 0.0005], [0.0178, 0.0035], [0.0172, 0.0065], [0.0166, 0.0072]], 28, { bevel: 0.0016 }); k.mat('cake', [1, 0.93, 0.84]).lathe([[0.0162, 0.0068], [0.0166, 0.0085], [0.0162, 0.0105]], 24); k.mat('cake', c).lathe([[0.0166, 0.01], [0.0174, 0.0108], [0.0178, 0.0138], [0.0158, 0.0178], [0, 0.0188]], 28, { bevel: 0.0016 }); })); });
}
function clementines(k, r, x, z) {
  stand(k, x, z, 0.45, 0.04, () => {
    k.mat('silver', [1, 1, 1], 0.8).lathe([[0, 0.003], [0.034, 0.003], [0.036, 0], [0.041, 0], [0.041, 0.005], [0.026, 0.014], [0.06, 0.028], [0.092, 0.052], [0.1, 0.06], [0.097, 0.0615], [0.088, 0.054], [0.055, 0.032], [0, 0.024]], 56, { bevel: 0.0018, sub: 0.01, wobble: (a, t, y) => 1 + (y > 0.03 ? 0.03 * Math.cos(a * 10) * clamp((y - 0.03) / 0.03) : 0) });
    [[0.036, 0.058, 0.016], [-0.03, 0.058, 0.03], [-0.02, 0.057, -0.038], [0.034, 0.06, -0.036], [0.004, 0.09, 0.0]].forEach(([X, Y, Z]) => { k.mat('citrus', [1, r.range(0.36, 0.45), 0.04]).at(chain(T(X, Y, Z), RX(r.pm(0.6)), RZ(r.pm(0.6))), () => { k.lathe([[0, -0.024], [0.014, -0.0225], [0.026, -0.012], [0.0295, 0.001], [0.025, 0.0145], [0.012, 0.0225], [0.004, 0.0215], [0, 0.021]], 28, { sub: 0.005, soft: true }); k.mat('plant', [0.18, 0.28, 0.1]).move(0, 0.0212, 0, () => star(k, 0.0045, 0.002)); if (r() > 0.5) k.at(chain(T(0.002, 0.022, 0), RX(1.1)), () => leaf(k, 0.0085, 0.034, 0.006)); }); });
  }, 'silver');
}
function mug(k, r, x, z, a) { // cocoa with marshmallows
  at(k, x, TABLE.y, z, a, () => { k.loose(0.9, 0.04, () => saucer(k), 'china'); k.move(0, 0.007, 0, () => k.loose(1.6, 0.028, () => { k.mat('porcelain', [0.62, 0.78, 0.86]).lathe([[0, 0.004], [0.026, 0.004], [0.027, 0], [0.031, 0], [0.034, 0.005], [0.038, 0.03], [0.037, 0.072], [0.0385, 0.079], [0.0368, 0.0795], [0.034, 0.07], [0.034, 0.02], [0, 0.01]], 48, { bevel: 0.0016, sub: 0.008, uv: (q, l, p) => [3 + q / TAU, 0.5 + 0.5 * clamp(p[1] / 0.08)] }); k.tube(spline([[0.036, 0.062, 0], [0.057, 0.064, 0], [0.064, 0.044, 0], [0.056, 0.024, 0], [0.036, 0.02, 0]], 7), 0.0044, 10); k.liquid(0.0672, 0.034, 0.055, () => { k.mat('liquid', [0.2, 0.07, 0.03]).lathe([[0.0345, 0.0685], [0.033, 0.0672], [0, 0.0672]], 36, { sub: 0.008 }); for (let i = 0; i < 6; i++) { const q = i * 2.4, R = 0.007 + 0.0028 * i; k.mat('cake', [1, 0.95, 0.9]).at(chain(T(R * Math.cos(q), 0.069, R * Math.sin(q)), RX(r.pm(0.5)), RZ(r.pm(0.7))), () => k.lathe([[0, -0.0055], [0.0058, -0.005], [0.0065, 0], [0.0058, 0.005], [0, 0.0055]], 14, { bevel: 0.002 })); } }); ANCHORS.steam.push({ p: new Vector3(0, 0.069, 0).applyMatrix4(k.M).toArray(), R: 0.03, item: k.item }); }, 'cocoa')); });
}

/** A little fir for toys and snow globes. */
function toyFir(k, h, snow = 0.5) { k.mat('plant', [0.05, 0.2, 0.12]); for (let i = 0; i < 4; i++) { const y = h * (0.14 + i * 0.2), R = h * 0.33 * (1 - i * 0.2); k.lathe([[R * 0.2, y + h * 0.02], [R, y], [R * 0.55, y + h * 0.13], [0.0002, y + h * 0.33]], 18, { wobble: (a, t) => 1 + 0.1 * Math.cos(a * 9 + i) * (1 - t) }); } k.mat('snow', [1, 1, 1]); for (let i = 0; i < 4; i++) { const y = h * (0.147 + i * 0.2), R = h * 0.33 * (1 - i * 0.2); k.lathe([[R * 0.86 * snow * 1.4, y + h * 0.035], [R * 0.5, y + h * 0.145], [0.0002, y + h * 0.345]], 18, { wobble: (a) => 1 + 0.16 * Math.sin(a * 5 + i * 2) }); } }
function snowGlobe(k, r, x, z) {
  stand(k, x, z, 0.4, 0.05, () => {
    const c = 0.088, R = 0.056;
    k.mat('wood', [0.6, 0.52, 0.5]).lathe([[0, 0], [0.052, 0], [0.054, 0.004], [0.05, 0.012], [0.052, 0.018], [0.044, 0.03], [0.046, 0.036], [0.036, 0.042], [0, 0.042]], 48, { bevel: 0.002, sub: 0.01, uv: (a, l) => [a * 0.05, l] }); k.mat('gold'); k.move(0, 0.024, 0, () => k.torus(0.0495, 0.0014, 56, 6)); k.move(0, 0.04, 0, () => k.torus(0.0385, 0.0022, 56, 7)); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.at(chain(RY(a), T(0, 0.015, 0.0505)), () => star(k, 0.005, 0.0015)); }
    k.mat('snow').lathe([[0.038, 0.043], [0.046, 0.06], [0.03, 0.067], [0.012, 0.071], [0, 0.0715]], 32, { sub: 0.006, soft: true, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 3) * (1 - t) });
    for (const [X, Z, h] of [[-0.02, -0.012, 0.042], [0.018, -0.02, 0.032], [-0.028, 0.012, 0.026], [0.03, 0.002, 0.024]]) k.move(X, 0.062, Z, () => toyFir(k, h));
    // This very train, very small, going round.
    for (let i = 0; i < 3; i++) { const a = 1.0 + i * 0.52, q = 0.024; k.at(chain(T(q * Math.cos(a) * 0.95, 0.0735, q * Math.sin(a) + 0.004), RY(-a + Math.PI / 2)), () => { k.mat('paint', [0.05, 0.1, 0.22]).box(0.0105, 0.0062, 0.0052, 0.0009, { sub: 1 }); k.mat('gold').move(0, 0.0034, 0, () => k.box(0.011, 0.0009, 0.0056, 0.0003, { sub: 1 })); k.mat('starlight', [1, 0.7, 0.35]); for (const s of [-1, 1]) for (const e of [-0.003, 0, 0.003]) k.move(e, 0.0006, s * 0.0027, () => k.box(0.0017, 0.0019, 0.0004, 0.0001, { sub: 1, seg: 1 })); if (i === 0) k.mat('gold').move(-0.003, 0.006, 0, () => k.lathe([[0.001, -0.003], [0.0009, 0.002], [0.0015, 0.0035]], 10)); }); }
    k.mat('globeglass').move(0, c, 0, () => k.sphere(R, 48, { from: 0.17, to: 1 })); ANCHORS.globe = { p: new Vector3(0, c, 0).applyMatrix4(k.M).toArray(), R, item: k.item };
  }, 'globe');
}
function toyTrain(k, r, x, z, a) {
  const car = (along, turn, fn) => k.at(turn, () => k.loose(0.7, 0.02, fn, 'toy', { along }));
  k.at(chain(T(x, TABLE.y, z), RY(a)), () => {
    const red = [0.55, 0.05, 0.05], green = [0.05, 0.24, 0.14], blue = [0.06, 0.13, 0.35], cream = [0.9, 0.78, 0.55]; const wheels = (n, w, R) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.move((i - (n - 1) / 2) * w, R, s * 0.021, () => k.part('wheel', [0, 0, 1], () => k.mat('paint', [0.65, 0.42, 0.12]).at(RX(Math.PI / 2), () => { k.lathe([[R, -0.0035], [R, 0.0035]], 24, { bevel: 0.001 }); k.lathe([[0, 0.0045], [R * 0.3, 0.0045], [R * 0.36, 0.0036], [R * 0.95, 0.0034]].reverse(), 24, {}); k.lathe([[R * 0.95, -0.0034], [0, -0.0034]].reverse(), 24, {}); }), { radius: R })); };
    car(0.09, T(0.09, 0, 0), () => { k.mat('paint', red).move(0, 0.018, 0, () => k.box(0.085, 0.01, 0.034, 0.003, { sub: 0.02 })); k.mat('paint', green).at(chain(T(0.012, 0.038, 0), RZ(-Math.PI / 2)), () => k.lathe([[0, -0.032], [0.0165, -0.032], [0.0165, 0.03], [0.014, 0.033], [0, 0.034]], 32, { bevel: 0.002, sub: 0.015 })); k.mat('gold'); for (const q of [-0.008, 0.012, 0.03]) k.at(chain(T(0.012 + q, 0.038, 0), RZ(Math.PI / 2)), () => k.torus(0.0168, 0.0009, 32, 6)); k.mat('paint', red).move(-0.029, 0.045, 0, () => k.box(0.026, 0.044, 0.036, 0.003, { sub: 0.02 })); k.mat('paint', green).move(-0.029, 0.069, 0, () => k.box(0.034, 0.005, 0.043, 0.002, { sub: 0.02 })); k.mat('paint', green).move(0.032, 0.05, 0, () => k.lathe([[0.005, 0], [0.005, 0.013], [0.009, 0.022], [0.0085, 0.024], [0, 0.023]], 20, { bevel: 0.0012 })); k.mat('gold').move(0.01, 0.053, 0, () => k.sphere(0.0065, 14)); wheels(3, 0.026, 0.0115); ANCHORS.funnel = { p: new Vector3(0.032, 0.076, 0).applyMatrix4(k.M).toArray(), item: k.item }; });
    car(0, T(0, 0, 0), () => { k.mat('gold'); for (const q of [0.04, -0.042]) k.tube([[q - 0.007, 0.02, 0], [q + 0.007, 0.02, 0]], 0.0012, 6); k.mat('paint', blue).move(0, 0.03, 0, () => k.box(0.066, 0.03, 0.035, 0.003, { sub: 0.02 })); k.mat('paint', cream).move(0, 0.048, 0, () => k.box(0.07, 0.006, 0.039, 0.002, { sub: 0.02 })); for (const s of [-1, 1]) for (const e of [-0.02, 0, 0.02]) k.mat('paint', cream).move(e, 0.033, s * 0.0174, () => k.box(0.011, 0.012, 0.001, 0.0004, { sub: 1 })); wheels(2, 0.038, 0.0105); });
    car(-0.083, chain(T(-0.083, 0, 0.006), RY(-0.1)), () => { k.mat('paint', green).move(0, 0.024, 0, () => k.box(0.062, 0.018, 0.035, 0.003, { sub: 0.02 })); for (let i = 0; i < 3; i++) k.mat('wood', [1, 0.85, 0.6]).at(chain(T(0, 0.036 + (i === 2 ? 0.009 : 0), i === 2 ? 0 : i ? 0.007 : -0.007), RZ(Math.PI / 2)), () => k.lathe([[0, -0.026], [0.006, -0.026], [0.006, 0.026], [0, 0.026]], 14, { bevel: 0.0008, sub: 0.015 })); wheels(2, 0.034, 0.0105); });
  });
}
/** A game of patience on its own mat. The cards are born side by side, so that the baker can tell how light falls all over the mat; Play deals them. */
function cards(k, r) {
  at(k, MAT.x, TABLE.y, MAT.z, MAT.turn, () => k.thing('mat', () => {
    k.facing(); k.mat('leather', [0.19, 0.34, 0.28]).grain(r).move(0, MAT.top / 2, 0, () => k.box(MAT.w, MAT.top, MAT.d, 0.001, { sub: 0.02 })); k.mat('paint', [0.78, 0.55, 0.24]);
    const line = (x, z, w, d) => k.move(x, MAT.top, z, () => k.sweep([[-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2]], [[-0.0004, 0], [-0.0003, 0.00012], [0.0003, 0.00012], [0.0004, 0]], { normal: [0, 1, 0], closed: true, sub: 0.03 })), [w, d] = MAT.card;
    line(0, 0, MAT.w - 0.012, MAT.d - 0.012); line(0, 0, MAT.w - 0.017, MAT.d - 0.017); for (const c of [0, 1, 3, 4, 5, 6]) line((c - 3) * MAT.pitch, MAT.row, w + 0.0022, d + 0.0022);
    for (let c = 3; c < 7; c++) k.at(chain(T((c - 3) * MAT.pitch, MAT.top, MAT.row), RX(-Math.PI / 2)), () => star(k, 0.0085, 0.0001, 8, 0.42));
  }));
  const [w, d] = MAT.card, us = [0, 0.07, 0.36, 0.64, 0.93, 1], vs = [0, 0.048, 0.34, 0.66, 0.952, 1], cut = (u, v) => [[u, v], [v, u]].map(([p, q]) => ((p === 0 || p === 1) && (q === 0 || q === 1) ? 0.00095 * (p ? -1 : 1) : 0));
  at(k, MAT.x, TABLE.y, MAT.z, MAT.turn, () => { for (let i = 0; i < 52; i++) k.move(((i % 7) - 3) * MAT.pitch, MAT.top + 0.001, MAT.row + Math.floor(i / 7) * 0.0486, () => k.thing('card', () => k.mat('card').grid(5, 5, (u, v) => { const [a, b] = cut(u, v); return [(u - 0.5) * w + a, 0, (v - 0.5) * d + b]; }, { us, vs, flip: true, normal: () => [0, 1, 0], uv: (u, v, p) => cardUV(i)(p[0] / w + 0.5, p[2] / d + 0.5) }), { card: i, foot: false })); });
}
function bear(k, r, x, y, z, a) { // someone's travelling companion, watching the snow
  at(k, x, y, z, a, () => k.loose(0.12, 0.05, () => {
    const fur = [0.62, 0.38, 0.19], paw = [0.85, 0.66, 0.44], ball = (X, Y, Z, q, sx = 1, sy = 1, sz = 1, c = fur) => { k.mat('plush', c).at(chain(T(X, Y, Z), S(sx, sy, sz)), () => k.lathe(Array.from({ length: 17 }, (_, i) => { const t = -Math.PI / 2 + (Math.PI * i) / 16; return [Math.max(0, q * Math.cos(t)), q * Math.sin(t)]; }), 30, { soft: true, uv: (b, l) => [b * q, l] })); };
    ball(0, 0.085, 0, 0.074, 1, 1.12, 0.9); ball(0, 0.212, 0.012, 0.064, 1.04, 0.98, 0.98); for (const s of [-1, 1]) { ball(s * 0.05, 0.262, 0.004, 0.022, 1, 1, 0.55); ball(s * 0.05, 0.262, 0.013, 0.0135, 1, 1, 0.45, paw); k.at(chain(T(s * 0.066, 0.132, 0.02), RZ(s * 0.75), RX(-0.55)), () => ball(0, -0.034, 0, 0.025, 1, 2, 1)); k.at(chain(T(s * 0.045, 0.03, 0.052), RY(s * 0.35), RX(Math.PI / 2 - 0.1)), () => { ball(0, 0.034, 0, 0.031, 1, 1.75, 1); ball(0, 0.083, 0, 0.0235, 1, 0.35, 1, paw); }); k.mat('lacquer', [0.02, 0.012, 0.01]).move(s * 0.022, 0.222, 0.07, () => k.sphere(0.0065, 12)); }
    ball(0, 0.196, 0.063, 0.028, 1.1, 0.85, 0.8, paw); k.mat('lacquer', [0.03, 0.015, 0.012]).at(chain(T(0, 0.207, 0.0865), S(1.3, 0.85, 0.7)), () => k.sphere(0.0072, 12)); k.tube(spline([[-0.011, 0.187, 0.0835], [-0.004, 0.184, 0.0862], [0, 0.189, 0.0865], [0.004, 0.184, 0.0862], [0.011, 0.187, 0.0835]], 5), 0.0009, 5);
    k.mat('satin', [0.52, 0.03, 0.06]).at(chain(T(0, 0.158, 0.006), RX(0.12)), () => k.lathe([[0.0465, -0.009], [0.052, 0], [0.0465, 0.009]], 40, { wobble: (b) => 1 + 0.02 * Math.sin(b * 9) })); for (const s of [-1, 1]) k.at(chain(T(0, 0.153, 0.055), RZ(s * 0.2)), () => k.grid(4, 12, (u, v) => { const t = v * TAU; return [s * (0.0165 * (1 - Math.cos(t)) * 0.95), 0.0135 * Math.sin(t) * (0.4 + 0.6 * Math.sin(t / 2)), 0.004 + (u - 0.5) * 0.014 + 0.004 * Math.sin(t)]; }));
  }, 'bear'));
}
function throwBlanket(k, r, x, z, facing) { // draped over a seat, folds sliding to the floor edge
  k.at(chain(T(x, 0, z), RY(facing)), () => {
    const path = spline([[0.17, 0.62], [0.2, 0.52], [0.3, 0.505], [0.5, 0.505], [0.61, 0.49], [0.66, 0.44], [0.665, 0.36], [0.668, 0.24]], 8), W = 0.34;
    const f = (u, v) => { const q = v * (path.length - 1), i = Math.min(path.length - 2, Math.floor(q)), t = q - i, z0 = mix(path[i][0], path[i + 1][0], t), y0 = mix(path[i][1], path[i + 1][1], t), w = 0.011 * Math.sin(u * 17 + 2 * noise1(v * 3, 5)) * (0.3 + v) + 0.006 * noise2(u * 6, v * 6, 3), hang = smooth(0.62, 0.8, v); return [(u - 0.5) * W + 0.03 * v * v + 0.012 * noise1(v * 5, 8), y0 + (0.006 + w) * (1 - hang) + 0.003, z0 + (0.006 + w) * hang]; };
    k.mat('plaid').grid(44, 60, f, { flip: true, uv: (u, v) => [u * W, v * 0.72] }); const e = []; for (let i = 0; i <= 40; i++) e.push(f(i / 40, 1)); fringe(k, r, e, 0.03, { gap: 0.009, tint: [0.75, 0.68, 0.55], braid: 0.003 });
  });
}
function topHat(k, x, y, z, a) { k.at(chain(T(x, y, z), RY(a), RZ(0.04)), () => k.thing('hat', () => { k.mat('plush', [0.045, 0.045, 0.06]).lathe([[0.083, 0.004], [0.115, 0.002], [0.13, 0.009], [0.131, 0.012], [0.113, 0.0065], [0.086, 0.009], [0.081, 0.03], [0.08, 0.09], [0.087, 0.142], [0.084, 0.146], [0, 0.147]], 56, { bevel: 0.002, sub: 0.012, wobble: (b, t, Y) => 1 + (Y < 0.013 ? 0.04 * Math.cos(2 * b) : 0.02 * Math.cos(2 * b)) }); k.mat('satin', [0.12, 0.13, 0.2]).lathe([[0.0862, 0.011], [0.0825, 0.034]], 56, {}); })); }
function gloves(k, r, x, y, z, a) { at(k, x, y, z, a, () => k.thing('gloves', () => { for (const s of [0, 1]) k.at(chain(T(s * 0.02, s * 0.011, s * 0.012), RY(s * 0.35)), () => { k.mat('leather', [0.3, 0.13, 0.07]); k.at(S(1, 0.3, 1), () => { k.tube(spline([[-0.075, 0.018, 0], [-0.03, 0.022, 0], [0.012, 0.024, 0]], 6), (t) => mix(0.034, 0.038, t), 16); for (let i = 0; i < 4; i++) { const Z = (i - 1.5) * 0.0165; k.tube(spline([[0.01, 0.024, Z], [0.05, 0.022, Z * 1.15], [0.078 - Math.abs(i - 1.3) * 0.008, 0.018, Z * 1.25]], 5), (t) => mix(0.0105, 0.0078, t), 10); } k.tube(spline([[-0.02, 0.022, 0.028], [0.01, 0.022, 0.048], [0.032, 0.018, 0.052]], 5), 0.0098, 10); }); }); })); }
function ticket(k, r, x, z, a) { at(k, x, TABLE.y, z, a, () => k.thing('ticket', () => sheet(k, r, 0.125, 0.0625, 'ticket', { curl: 0.004, seed: 12 }))); }
function menu(k, r, x, z, a) { stand(k, x, z, 1.2, 0.03, () => k.at(RY(a), () => { k.facing(); const w = 0.1, h = 0.15, uv = paperUV('menu'); for (const s of [-1, 1]) k.at(RX(s * 0.24), () => k.mat('paper').move(0, 0, 0, () => k.grid(8, 10, (u, v) => [(u - 0.5) * w, v * h, s * 0.034], { flip: s < 0, uv: (u, v) => uv(s > 0 ? u : 1 - u, 1 - v) }))); }), 'menu'); }
function sugar(k, r, x, z) { stand(k, x, z, 1.2, 0.025, () => { k.mat('porcelain').lathe([[0, 0.003], [0.021, 0.003], [0.022, 0], [0.026, 0], [0.036, 0.016], [0.038, 0.036], [0.034, 0.046], [0.032, 0.045], [0.035, 0.034], [0.03, 0.014], [0, 0.009]], 40, { bevel: 0.001, sub: 0.006, uv: (a, l, p) => [2 + a / TAU, 0.5 + 0.5 * clamp(p[1] / 0.046)] }); for (let i = 0; i < 11; i++) { const a = i * 2.4, q = 0.0065 * Math.sqrt(i); k.mat('snow', [1, 0.98, 0.95]).at(chain(T(q * Math.cos(a), 0.036 + (i < 4 ? 0.008 : 0), q * Math.sin(a)), RY(r() * 3), RX(r.pm(0.5))), () => k.box(0.0105, 0.009, 0.0105, 0.0012, { seg: 1, sub: 1 })); } }); }
function creamer(k, x, z, a) { stand(k, x, z, 1.3, 0.02, () => k.at(RY(a), () => { k.mat('silver', [1, 1, 1], 0.85).lathe([[0, 0.002], [0.019, 0], [0.021, 0.003], [0.018, 0.007], [0.028, 0.024], [0.026, 0.046], [0.02, 0.058], [0.0245, 0.07], [0.0235, 0.07], [0.0185, 0.058], [0.024, 0.044], [0, 0.03]], 40, { bevel: 0.0012, sub: 0.006, wobble: (b, t, y) => 1 + clamp((y - 0.052) / 0.018) * 0.32 * Math.pow(Math.max(0, Math.cos(b)), 6) }); k.tube(spline([[-0.022, 0.062, 0], [-0.04, 0.068, 0], [-0.048, 0.05, 0], [-0.04, 0.03, 0], [-0.027, 0.026, 0]], 7), 0.0022, 8); })); }

/** Every table is somebody's evening. */
export function buildProps(k) {
  const r = rng(1224), F = ANCHORS.flames; F.length = 0; ANCHORS.steam.length = 0;
  const y = TABLE.y, on = (s, b, fn) => { k.chunk = chunkOf(BAYS[b]); k.at(tableFrame(s, BAYS[b]), fn); };
  const stick = (x, z, h, st) => k.move(x, y, z, () => candle(k, r, h, st, F));

  // Left side -------------------------------------------------------------
  on(-1, 0, () => { for (const [x, s] of [[-0.2, 1], [-0.2, -1], [0.17, 1], [0.17, -1]]) setting(k, r, x, s, { cutlery: true }); stick(-0.02, 0.0, 0.17, 0.12); vase(k, r, -0.22, 0.0, 'roses'); wineGlass(k, -0.005, 0.1, {}); wineGlass(k, 0.0, -0.11, {}); menu(k, r, 0.17, 0.0, Math.PI / 2 + 0.2); });
  on(-1, 1, () => { chess(k, r, -0.06, 0, Math.PI / 2 * 0 + 0.06); teaSet(k, r, 0.21, 0.25, 0.8, { steam: true }); tumbler(k, 0.2, -0.26, [0.75, 0.32, 0.05]); ticket(k, r, -0.33, -0.27, 0.5); });
  on(-1, 2, () => { champagne(k, r, 0.03, 0.05); coupe(k, -0.12, 0.17, [0.95, 0.72, 0.32]); coupe(k, -0.16, -0.12, [0.95, 0.72, 0.32]); giftBox(k, r, -0.33, 0.04, 0.35, [0.12, 0.085, 0.12], [0.02, 0.09, 0.14], [0.85, 0.62, 0.25]); giftBox(k, r, 0.13, -0.24, -0.3, [0.075, 0.045, 0.075], [0.42, 0.03, 0.05], [0.9, 0.8, 0.6]); stick(0.2, 0.21, 0.115, 0.1); ticket(k, r, -0.02, 0.29, -0.2); });
  on(-1, 3, () => { letters(k, r, -0.16, 0.12); teaSet(k, r, 0.14, -0.2, 2.2, {}); book(k, r, -0.33, y, -0.22, 0.3, [0.13, 0.028, 0.19], [0.05, 0.16, 0.12]); book(k, r, -0.325, y + 0.0282, -0.215, 0.05, [0.115, 0.022, 0.17], [0.3, 0.07, 0.05]); stick(-0.02, -0.08, 0.07, 0.085); });
  on(-1, 4, () => { cakeStand(k, r, -0.02, 0.02); macarons(k, r, -0.26, -0.16); teapot(k, r, 0.12, 0.23, 2.4); teaSet(k, r, -0.24, 0.2, -0.6, {}); sugar(k, r, 0.17, -0.08); creamer(k, 0.09, -0.22, 1.1); at(k, -0.13, y + 0.0005, -0.27, 0.2, () => fork(k, 0.15), 'silver'); });
  // Right side ------------------------------------------------------------
  on(1, 0, () => { cards(k, r); decanter(k, 0.16, 0.2, [0.8, 0.3, 0.05]); tumbler(k, 0.08, -0.2, [0.8, 0.33, 0.06]); });
  on(1, 1, () => { snowGlobe(k, r, 0.0, -0.05); toyTrain(k, r, -0.2, 0.2, 0.22); mug(k, r, -0.24, -0.16, 0.8); clementines(k, r, 0.17, 0.21); });
  on(1, 2, () => { openBook(k, r, -0.19, 0.1, 0.12); teaSet(k, r, 0.09, 0.2, 0.5, { steam: true }); pocketWatch(k, r, 0.06, -0.03, 0.5); spectacles(k, -0.02, 0.285, 2.75); stick(-0.13, -0.17, 0.135, 0.115); vase(k, r, 0.1, -0.24, 'berries'); macarons(k, r, -0.33, -0.21); });
  on(1, 3, () => { starChart(k, r, -0.14, 0.02, 0.05); teaSet(k, r, 0.17, -0.21, 1.2, {}); stick(0.18, 0.18, 0.09, 0.1); });
  on(1, 4, () => { for (const [x, s] of [[-0.18, 1], [-0.18, -1]]) setting(k, r, x, s, { napkin: 'fold' }); wineGlass(k, 0.02, 0.13, { fill: [0.34, 0.01, 0.03] }); wineGlass(k, 0.03, -0.13, { fill: [0.34, 0.01, 0.03], level: 0.3 }); stick(-0.02, 0.0, 0.2, 0.13); stick(0.06, 0.055, 0.12, 0.1); vase(k, r, 0.15, -0.0, 'berries'); });

  // On the seats ----------------------------------------------------------
  const seatY = 0.5; k.chunk = chunkOf(-2.2 + 1.1 - 0.01);
  bear(k, r, 1.33, seatY, -2.2 + 0.78, Math.PI - 0.75);
  k.chunk = chunkOf(0); throwBlanket(k, r, 0.86, 1.1, Math.PI); topHat(k, -1.25, seatY + 0.004, 0.72, 0.5); gloves(k, r, -0.93, seatY + 0.004, 0.66, 0.9);
  k.chunk = chunkOf(2.2); book(k, r, -0.95, seatY + 0.001, 2.2 - 0.74, 0.5, [0.12, 0.03, 0.18], [0.06, 0.1, 0.2]); throwBlanket(k, r, -1.28, 3.3, Math.PI);
  sideboard(k, r); gramophone(k);
}

function sideboard(k, r) {
  k.chunk = chunkOf(6);
  k.at(chain(T(1.32, 0, 6.02), RY(-Math.PI / 2)), () => { // faces the aisle
    k.mat('wood', [0.95, 0.9, 0.88]).grain(r).move(0, 0.47, 0, () => k.box(0.82, 0.8, 0.46, 0.008)); k.mat('wood', [0.7, 0.66, 0.66]).move(0, 0.05, 0, () => k.box(0.86, 0.1, 0.5, 0.008)); k.mat('marble').move(0, 0.885, 0.005, () => k.box(0.88, 0.03, 0.52, 0.008, { sub: 0.04 }));
    for (const s of [-1, 1]) { k.move(s * 0.2, 0.42, 0.231, () => { k.mat('wood', [1.05, 1, 0.98]).grain(r).box(0.36, 0.56, 0.012, 0.005, { grain: 1 }); k.mat('brass').at(chain(T(-s * 0.14, 0.03, 0.008), RX(Math.PI / 2)), () => k.sphere(0.011, 14)); }); k.move(s * 0.2, 0.42, 0.24, () => k.mat('brass').sweep([[-0.13, -0.23, 0], [0.13, -0.23, 0], [0.13, 0.23, 0], [-0.13, 0.23, 0]], [[0.004, 0], [0.003, 0.0035], [-0.003, 0.0035], [-0.004, 0]], { closed: true, sub: 0.06 })); }
    k.move(0, 0.9 - TABLE.y, 0, () => {
      [[-0.32, -0.1, [0.05, 0.12, 0.05]], [-0.23, -0.14, [0.1, 0.05, 0.02]], [-0.14, -0.1, [0.03, 0.09, 0.07]]].forEach(([x, z, c]) => k.move(x, TABLE.y, z, () => { k.mat('bottle', c).lathe([[0, 0], [0.034, 0], [0.037, 0.004], [0.037, 0.165], [0.03, 0.195], [0.0145, 0.222], [0.0135, 0.275], [0.0155, 0.278], [0.0155, 0.288], [0.0125, 0.29]], 36, { bevel: 0.002, sub: 0.015 }); k.mat('paper').grid(12, 6, (u, v) => { const a = (u - 0.5) * 2; return [0.0373 * Math.sin(a), 0.055 + v * 0.07, 0.0373 * Math.cos(a)]; }, { uv: (u, v) => paperUV('label')(u, 1 - v) }); k.mat('wax', [0.5, 0.04, 0.05]).lathe([[0.0145, 0.262], [0.0162, 0.264], [0.0165, 0.292], [0.011, 0.297], [0, 0.297]], 24, { bevel: 0.001 }); }));
      for (let i = 0; i < 7; i++) k.move(0.28, TABLE.y + i * 0.0052, -0.05, () => plate(k, 0.12, [1, 1, 1], 0)); decanter(k, 0.06, -0.08, [0.45, 0.04, 0.05]); coupe(k, 0.02, 0.09); coupe(k, 0.12, 0.12); wineGlass(k, -0.08, 0.1, {}); clementines(k, r, -0.27, 0.1);
    });
  });
  // Trunks waiting in the forward vestibule.
  k.chunk = chunkOf(-6);
  k.at(chain(T(-1.27, 0, -6.02), RY(Math.PI / 2)), () => trunk(k, r, 0.8, 0.42, 0.46, [0.14, 0.2, 0.17])); k.at(chain(T(-1.29, 0.44, -6.04), RY(Math.PI / 2 + 0.08)), () => trunk(k, r, 0.62, 0.26, 0.38, [0.42, 0.2, 0.1])); topHat(k, -1.26, 0.7, -5.94, 0.4);
}
function trunk(k, r, w, h, d, tint) {
  k.mat('leather', tint).grain(r).move(0, h / 2 + 0.01, 0, () => k.box(w, h, d, 0.012, { sub: 0.05 })); k.mat('wood', [1, 0.85, 0.7]).grain(r); for (const x of [-0.42, -0.14, 0.14, 0.42]) k.move(x * w, h / 2 + 0.01, 0, () => k.box(0.035, h + 0.012, d + 0.012, 0.004, { grain: 1 }));
  k.mat('brass', [1, 1, 1], 0.55); for (const x of [-1, 1]) for (const Y of [0, 1]) for (const z of [-1, 1]) k.move((x * (w - 0.05)) / 2, 0.01 + Y * (h - 0.04) + 0.02, (z * (d - 0.05)) / 2, () => k.box(0.06, 0.06, 0.06, 0.01, { seg: 2 })); k.move(0, h * 0.7, d / 2 + 0.006, () => k.box(0.06, 0.08, 0.008, 0.003)); k.move(0, h * 0.68, 0, () => k.box(w + 0.004, 0.006, d + 0.006, 0.002));
}
void Matrix4; void leaf;
