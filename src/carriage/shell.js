// Walls, windows, ceiling, floor, doors: the architecture of the dining car.
import { Matrix4 } from 'three';
import { T, RX, RY, RZ, S, chain, spline } from '../geo/kit.js';
import { rng, mix, clamp, smooth, TAU } from '../geo/rng.js';
import { HALF_W, HALF_L, BAY, BAYS, WALL_TOP, SPRING, RISE, CEIL_A, WIN, arch, ceilY, chunkOf, paperUV } from './plan.js';

const GOLD = [1, 1, 1];
const wood = (k, r, dark = 1) => { const t = dark * r.range(0.82, 1.12); return k.mat('wood', [t, t * r.range(0.94, 1.03), t * r.range(0.9, 1.05)]).grain(r); };

/** Wall frame: X runs along the wall, Y up, Z into the room. */
export const wallFrame = (s, z = 0) => new Matrix4().set(0, 0, -s, s * HALF_W, 0, 1, 0, 0, s, 0, 0, z, 0, 0, 0, 1);

const OGEE = [[0.016, 0], [0.016, 0.005], [0.011, 0.008], [0.007, 0.014], [0.001, 0.016], [-0.004, 0.013], [-0.008, 0.013], [-0.013, 0.009], [-0.019, 0.007], [-0.019, 0]];
const rect = (x0, y0, x1, y1) => [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];

const steps = (a, b, max) => { const n = Math.max(1, Math.ceil((b - a) / max)), o = []; for (let i = 0; i <= n; i++) o.push(mix(a, b, i / n)); return o; };

/** Raised and fielded panel with an ogee frame and, optionally, a gilded fillet. */
export function panel(k, r, x0, y0, x1, y1, { gild = true, inlay = null, vertical = null, dark = 1 } = {}) {
  const w = x1 - x0, h = y1 - y0, up = vertical ?? h > w;
  wood(k, r, dark * 0.95).sweep(rect(x0, y0, x1, y1), OGEE, { closed: true, sub: 0.06 });
  if (gild) k.mat('brass', GOLD, 0.8).sweep(rect(x0 + 0.021, y0 + 0.021, x1 - 0.021, y1 - 0.021), [[0.003, 0.0005], [0.0025, 0.0032], [0, 0.0045], [-0.0025, 0.0032], [-0.003, 0.0005]], { closed: true, sub: 0.08 });
  const e = 0.026, bev = 0.022, W = w - 2 * e, H = h - 2 * e;
  const line = (L) => [0, 0.003, bev, bev + 0.003, ...steps(bev + 0.003, L - bev - 0.003, 0.055).slice(1, -1), L - bev - 0.003, L - bev, L - 0.003, L].map((q) => q / L);
  const us = line(W), vs = line(H);
  const f = (u, v) => { const d = Math.min(u * W, (1 - u) * W, v * H, (1 - v) * H); return [x0 + e + u * W, y0 + e + v * H, 0.001 + 0.0085 * clamp(d / bev) + 0.0015 * clamp((d - bev) / 0.003)]; };
  if (inlay == null) wood(k, r, dark * 1.05).grid(us.length - 1, vs.length - 1, f, { us, vs, uv: (u, v) => (up ? [v * H, u * W] : [u * W, v * H]) });
  else k.mat('inlay').grid(us.length - 1, vs.length - 1, f, { us, vs, uv: (u, v) => [(inlay + clamp((u * W - bev) / (W - 2 * bev), 0.004, 0.996)) / 8, clamp((v * H - bev) / (H - 2 * bev), 0.002, 0.998)] });
}

function windowBay(k, r, bayIndex) {
  const { half, sill, transom, spring, rise } = WIN;
  // Dado below the sill.
  wood(k, r, 0.9).grid(40, 14, (u, v) => [mix(-1.1, 1.1, u), mix(0.12, 0.88, v), 0], { uv: (u, v) => [u * 2.2, v * 0.76] });
  wood(k, r, 0.8).move(0, 0.07, 0.014, () => k.box(2.2, 0.14, 0.034, 0.007));
  k.mat('brass', GOLD, 0.7).move(0, 0.146, 0.024, () => k.box(2.2, 0.006, 0.012, 0.002));
  panel(k, r, -0.62, 0.2, -0.02, 0.78, { vertical: false }); panel(k, r, 0.02, 0.2, 0.62, 0.78, { vertical: false });

  // The wall around the opening, radiating from the arch.
  const path = [];
  for (const y of steps(sill, spring, 0.06)) path.push([-half, y, -1.1, mix(0.86, WALL_TOP, (y - sill) / (spring - sill))]);
  for (let i = 1; i < 40; i++) { const a = Math.PI * (1 - i / 40); path.push([half * Math.cos(a), spring + rise * Math.sin(a), mix(-1.1, 1.1, i / 40), WALL_TOP]); }
  for (const y of steps(sill, spring, 0.06).reverse()) path.push([half, y, 1.1, mix(0.86, WALL_TOP, (y - sill) / (spring - sill))]);
  const n = path.length - 1;
  wood(k, r, 0.95).grid(n, 7, (u, v) => { const q = u * n, i = Math.min(n - 1, Math.floor(q)), t = q - i, a = path[i], b = path[i + 1]; return [mix(mix(a[0], b[0], t), mix(a[2], b[2], t), v), mix(mix(a[1], b[1], t), mix(a[3], b[3], t), v), 0]; },
    { flip: true, normal: () => [0, 0, 1], uv: (u, v, p) => [p[1], p[0]] });

  // Architrave and reveal, mitred at the sill, bent over the arch.
  const out = [[-half, sill, 0], [half, sill, 0], [half, spring, 0]];
  for (let i = 1; i <= 32; i++) { const a = (Math.PI * i) / 32; out.push([half * Math.cos(a), spring + rise * Math.sin(a), 0]); }
  wood(k, r, 0.9).sweep(out, [[0, -0.115], [0, -0.06], [0.012, -0.056], [0.012, -0.012], [0.005, 0.004], [0, 0.02], [-0.018, 0.028], [-0.026, 0.024], [-0.044, 0.024], [-0.052, 0.033], [-0.066, 0.03], [-0.076, 0.012], [-0.076, 0]], { closed: true, bevel: 0.003, sub: 0.05 });
  k.mat('brass', GOLD, 0.75).sweep(out, [[0.02, -0.056], [0.019, -0.047], [0.012, -0.043], [0.008, -0.046]], { closed: true, sub: 0.05 });
  k.mat('brass', GOLD, 0.65).sweep(out, [[-0.03, 0.024], [-0.032, 0.0285], [-0.035, 0.03], [-0.038, 0.0285], [-0.04, 0.024]], { closed: true, sub: 0.05 });
  // Transom bar.
  wood(k, r, 0.85).move(0, transom, -0.066, () => k.box(1.4, 0.04, 0.05, 0.008));
  k.mat('brass', GOLD, 0.8).move(0, transom, -0.038, () => k.box(1.4, 0.008, 0.008, 0.003));
  // Sill, with a brass guard rail on little stanchions.
  wood(k, r, 1.05).move(0, sill - 0.022, 0.045, () => k.box(1.66, 0.036, 0.13, 0.012));
  k.mat('brass', GOLD, 0.8);
  k.tube([[-0.66, 0.945, 0.02], [0.66, 0.945, 0.02]], 0.0065, 12, { sub: 0.04 });
  for (const x of [-0.66, -0.22, 0.22, 0.66]) k.move(x, sill - 0.004, 0.02, () => k.lathe([[0.014, 0], [0.014, 0.004], [0.006, 0.009], [0.0045, 0.03], [0.008, 0.052], [0.0105, 0.061], [0.008, 0.071], [0, 0.074]], 12, { bevel: 0.002 }));
  // Glass: one great clear pane, and celestial stained glass in the arch.
  k.mat('pane').grid(24, 14, (u, v) => [mix(-half - 0.01, half + 0.01, u), mix(sill - 0.01, transom, v), -0.078], { uv: (u, v) => [u, v] });
  k.uvo = [bayIndex, 0];
  k.mat('stained').grid(28, 6, (u, v) => { const x = mix(-half + 1e-4, half - 1e-4, u); return [x, mix(transom, arch(x), v), -0.078]; }, { normal: () => [0, 0, 1], uv: (u, v, p) => [(p[0] + half) / (2 * half) + bayIndex, (p[1] - transom) / (spring + rise - transom)] });
}

function pilaster(k, r, i, half = 0) {
  const w = 0.32, cx = half * w * 0.25, ww = half ? w / 2 : w;
  wood(k, r, 1.02).move(cx, 1.21, 0.014, () => k.box(ww, 2.2, 0.032, 0.006, { grain: 1 }));
  wood(k, r, 0.8).move(cx, 0.1, 0.024, () => k.box(ww + 0.03, 0.2, 0.05, 0.01));
  if (!half) k.move(0, 0, 0.03, () => panel(k, r, -0.115, 1.3, 0.115, 2.08, { inlay: i % 8 }));
  // Capital: stacked mouldings and a row of gilded leaves.
  wood(k, r, 0.9).move(cx, 2.2, 0.026, () => k.box(ww + 0.02, 0.09, 0.055, 0.012));
  k.mat('brass', GOLD, 0.7).move(cx, 2.148, 0.03, () => k.box(ww + 0.012, 0.01, 0.04, 0.004));
  if (!half) for (let j = 0; j < 7; j++) k.move(mix(-0.132, 0.132, j / 6), 2.163, 0.053, () => leaf(k, 0.017, 0.066, 0.012));
}

/** A small acanthus-like leaf, cupped and curling forward at its tip. */
export function leaf(k, w, h, curl) {
  k.grid(6, 9, (u, v) => { const s = Math.sin(Math.PI * Math.pow(v * 0.94 + 0.04, 0.75)), x = (u - 0.5) * 2; const lob = 1 + 0.18 * Math.cos(v * 26) * Math.abs(x); return [x * w * s * lob, v * h, curl * (v * v * 1.6 - 0.2) + 0.22 * w * (1 - x * x) * s]; }, { uv: (u, v) => [u * w, v * h] });
}

function ceilingAndFloor(k, r) {
  const zones = [[-6.5, -5.5], ...BAYS.map((z) => [z - 1.1, z + 1.1]), [5.5, 6.5]];
  zones.forEach(([z0, z1], i) => {
    k.chunk = chunkOf((z0 + z1) / 2); const L = z1 - z0;
    k.mat('ceiling').chart(56, Math.round(L * 10), 288, Math.round(L * 80), (u, v) => { const a = Math.PI * u; return [-CEIL_A * Math.cos(a), SPRING + RISE * Math.sin(a), mix(z0, z1, v)]; },
      { flip: false, uv: (u, v) => [u, (mix(z0, z1, v) + 6.5) / 13] });
    // Runner carpet with a slightly swollen pile, and boards either side.
    const RW = 0.53;
    k.mat('carpet').chart(40, Math.round(L * 24), 160, Math.round(L * 110), (u, v) => { const x = mix(-RW, RW, u), e = Math.min(u, 1 - u) * 2 * RW, z = mix(z0, z1, v); return [x + 0.0018 * Math.sin(z * 9) , 0.002 + 0.009 * smooth(0, 0.012, e) + 0.0012 * Math.sin(z * 5 + x * 7), z]; },
      { flip: true, uv: (u, v) => [u, mix(z0, z1, v)] });
    for (const s of [-1, 1]) k.mat('parquet').chart(6, Math.round(L * 10), 64, Math.round(L * 60), (u, v) => [s * mix(RW - 0.01, HALF_W, s > 0 ? u : 1 - u), 0, mix(z0, z1, v)], { flip: true, uv: (u, v, p) => [p[2], p[0]] });
  });
  // Ribs.
  for (const z of [-5.5, -3.3, -1.1, 1.1, 3.3, 5.5]) {
    k.chunk = chunkOf(z + 0.01);
    const p = []; for (let i = 0; i <= 64; i++) { const a = (Math.PI * i) / 64; p.push([CEIL_A * Math.cos(a), SPRING + RISE * Math.sin(a), z]); }
    wood(k, r, 0.95).sweep(p, [[0, -0.075], [0.014, -0.075], [0.022, -0.066], [0.026, -0.054], [0.04, -0.046], [0.046, -0.03], [0.046, 0.03], [0.04, 0.046], [0.026, 0.054], [0.022, 0.066], [0.014, 0.075], [0, 0.075]], { normal: [0, 0, 1], bevel: 0.003 });
    for (const d of [-0.06, 0.06]) k.mat('brass', GOLD, 0.7).sweep(p, [[0.022, d - 0.005], [0.027, d - 0.0035], [0.0285, d], [0.027, d + 0.0035], [0.022, d + 0.005]], { normal: [0, 0, 1] });
    // Gilded stars marching over each rib.
    for (let i = 1; i < 16; i++) { const a = (Math.PI * i) / 16, x = CEIL_A * Math.cos(a), y = SPRING + RISE * Math.sin(a), nx = -Math.cos(a) / CEIL_A, ny = -Math.sin(a) / RISE, l = Math.hypot(nx, ny);
      k.mat('brass', GOLD, 0.9).at(chain(T(x + (nx / l) * 0.045, y + (ny / l) * 0.045, z), RZ(Math.atan2(ny, nx) - Math.PI / 2), RX(-Math.PI / 2)), () => star(k, i % 2 ? 0.012 : 0.019, 0.005)); }
  }
}

/** Faceted star lying in XY, rising towards +Z. */
export function star(k, R, h, points = 5, inner = 0.42) {
  const m = k.cur, n = points * 2; m.reserve(n * 3, n * 3);
  for (let i = 0; i < n; i++) {
    const p = (j) => { const a = Math.PI / 2 + (j / n) * TAU, q = j % 2 ? R * inner : R; return [q * Math.cos(a), q * Math.sin(a), 0]; };
    const a = p(i), b = p(i + 1), c = [0, 0, h];
    const nx = [(a[1] - 0) * 0 + (a[1] * 0 - 0), 0, 0]; void nx;
    const e1 = [b[0] - a[0], b[1] - a[1], 0], e2 = [-a[0], -a[1], h], nn = [e1[1] * e2[2], -e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...nn), N = nn.map((q) => q / l);
    k.tri(k.vert(a, N, a[0], a[1]), k.vert(b, N, b[0], b[1]), k.vert(c, N, 0, 0));
  }
}

function cornice(k, r, s) {
  for (let j = 0; j < 7; j++) {
    const z0 = Math.max(-6.5, -7.7 + j * 2.2), z1 = Math.min(6.5, -5.5 + j * 2.2); k.chunk = j;
    k.at(wallFrame(s), () => {
      const a = s > 0 ? z0 : -z1, b = s > 0 ? z1 : -z0;
      wood(k, r, 0.92).sweep([[a, WALL_TOP, 0], [b, WALL_TOP, 0]], [[0.115, 0.1], [0.1, 0.112], [0.088, 0.112], [0.08, 0.098], [0.058, 0.086], [0.04, 0.062], [0.03, 0.06], [0.012, 0.04], [-0.012, 0.036], [-0.022, 0.022], [-0.04, 0.018], [-0.048, 0]], { bevel: 0.004, sub: 0.05 });
      k.mat('brass', GOLD, 0.8).sweep([[a, WALL_TOP, 0], [b, WALL_TOP, 0]], [[0.108, 0.1045], [0.1035, 0.1125], [0.094, 0.1155], [0.0865, 0.1125]], { sub: 0.08 });
      const n = Math.round((b - a) / 0.036);
      for (let i = 0; i < n; i++) k.move(a + ((i + 0.5) * (b - a)) / n, WALL_TOP + 0.02, 0.054, () => k.sphere(0.0085, 8));
    });
  }
}

function luggageRack(k, r) {
  k.mat('brass', GOLD, 0.75);
  for (const [z, y, q] of [[0.05, 2.13, 0.006], [0.105, 2.13, 0.0045], [0.16, 2.13, 0.0045], [0.215, 2.13, 0.0045], [0.27, 2.135, 0.0075], [0.285, 2.178, 0.0065]]) k.tube([[-0.93, y, z], [0.93, y, z]], q, 10, { sub: 0.08 });
  for (let i = 0; i <= 16; i++) { const x = mix(-0.9, 0.9, i / 16); k.tube([[x, 2.127, 0.05], [x, 2.127, 0.26]], 0.002, 6, { sub: 0.08, caps: false }); if (i % 2 === 0) k.tube([[x, 2.137, 0.271], [x, 2.176, 0.285]], 0.0028, 6, { caps: false }); }
  for (const x of [-0.93, 0.93]) { // art nouveau bracket: a whiplash curve
    k.tube(spline([[x, 1.97, 0.01], [x, 2.0, 0.075], [x, 2.06, 0.17], [x, 2.115, 0.245], [x, 2.165, 0.292], [x, 2.2, 0.29], [x, 2.203, 0.268], [x, 2.187, 0.262]], 7), (t) => mix(0.0095, 0.0045, t), 10);
    k.tube(spline([[x, 2.0, 0.075], [x, 2.055, 0.06], [x, 2.09, 0.09], [x, 2.075, 0.125], [x, 2.052, 0.112], [x, 2.06, 0.095]], 7), (t) => mix(0.006, 0.003, t), 8);
    k.move(x, 1.975, 0.004, () => k.at(RX(Math.PI / 2), () => k.lathe([[0.022, 0], [0.022, 0.004], [0.014, 0.009], [0, 0.012]], 16, { bevel: 0.002 })));
    k.at(T(x, 2.203, 0.268), () => k.sphere(0.0085, 10));
  }
}

function suitcase(k, r, w, h, d, tint) {
  k.mat('leather', tint).grain(r).box(w, h, d, 0.016, { sub: 0.05, seg: 3 });
  const dark = tint.map((q) => q * 0.55);
  k.mat('leather', dark); for (const x of [-w * 0.3, w * 0.3]) { k.move(x, 0, 0, () => k.box(0.026, h + 0.005, d + 0.005, 0.004)); }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) k.move((x * w) / 2 - x * 0.016, (y * h) / 2 - y * 0.016, (z * d) / 2 - z * 0.016, () => k.box(0.042, 0.042, 0.042, 0.014, { seg: 3 }));
  k.mat('brass', [1, 0.96, 0.85], 0.6); for (const x of [-w * 0.3, w * 0.3]) k.move(x, 0.01, d / 2 + 0.004, () => k.box(0.03, 0.022, 0.005, 0.002));
  k.mat('leather', dark).tube(spline([[-0.06, h * 0.05, d / 2], [-0.055, h * 0.05, d / 2 + 0.022], [0, h * 0.05, d / 2 + 0.03], [0.055, h * 0.05, d / 2 + 0.022], [0.06, h * 0.05, d / 2]], 5), 0.006, 8);
  if (r() > 0.4) k.mat('paper').move(r.pm(w * 0.12), r.pm(h * 0.1), d / 2 + 0.0008, () => k.at(RZ(r.pm(0.2)), () => k.grid(4, 4, (u, v) => [(u - 0.5) * 0.075, (v - 0.5) * 0.06, 0], { uv: (u, v) => paperUV('label')(u, 1 - v) })));
}

function luggage(k, r, i) {
  const y = 2.142, z = 0.16;
  const browns = [[0.42, 0.2, 0.1], [0.55, 0.33, 0.17], [0.16, 0.2, 0.15], [0.5, 0.12, 0.09], [0.13, 0.15, 0.24]];
  const put = (x, h, a, fn) => k.at(chain(T(x, y + h / 2, z), RY(a)), fn);
  const kinds = [
    () => { put(-0.45, 0.15, 0.04, () => suitcase(k, r, 0.52, 0.15, 0.21, browns[0])); hatbox(k, r, 0.35, y, z, 0.105, 0.14, [0.75, 0.66, 0.5]); },
    () => { put(0.3, 0.13, -0.03, () => suitcase(k, r, 0.6, 0.13, 0.2, browns[1])); put(0.34, 0.375, 0.05, () => suitcase(k, r, 0.4, 0.1, 0.18, browns[2])); umbrella(k, r, -0.4, y + 0.022, z); },
    () => { blanketRoll(k, r, 0.5, y + 0.072, z); },
    () => { put(-0.1, 0.17, 0.02, () => suitcase(k, r, 0.46, 0.17, 0.2, browns[3])); hatbox(k, r, -0.62, y, z, 0.09, 0.11, [0.2, 0.3, 0.26]); },
    () => { put(0.42, 0.14, -0.05, () => suitcase(k, r, 0.44, 0.14, 0.21, browns[4])); },
    () => { umbrella(k, r, 0.1, y + 0.022, z + 0.05); hatbox(k, r, -0.55, y, z, 0.1, 0.12, [0.5, 0.16, 0.16]); },
    () => { put(-0.38, 0.16, 0.03, () => suitcase(k, r, 0.55, 0.16, 0.2, browns[2])); put(0.5, 0.12, -0.06, () => suitcase(k, r, 0.38, 0.12, 0.19, browns[0])); },
    () => { blanketRoll(k, r, -0.45, y + 0.072, z); put(0.35, 0.15, 0.02, () => suitcase(k, r, 0.5, 0.15, 0.2, browns[1])); },
    () => { hatbox(k, r, 0.05, y, z, 0.11, 0.13, [0.62, 0.5, 0.4]); },
    () => { put(0.05, 0.15, -0.02, () => suitcase(k, r, 0.58, 0.15, 0.21, browns[3])); },
  ];
  kinds[i % kinds.length]();
}
function hatbox(k, r, x, y, z, R, h, tint) {
  k.mat('leather', tint).grain(r).move(x, y, z, () => {
    k.lathe([[0, 0], [R, 0], [R, h * 0.72], [R + 0.004, h * 0.72], [R + 0.004, h], [0, h + 0.004]], 40, { bevel: 0.004, sub: 0.03, uv: (a, l) => [a * R, l] });
    k.mat('fabric', [0.6, 0.45, 0.2]).tube(Array.from({ length: 33 }, (_, i) => { const t = (i / 32) * Math.PI; return [Math.cos(t) * (R + 0.006), h * 0.5 + Math.sin(t) * h * 0.56, 0.0]; }), 0.004, 6, { squash: 2 });
  });
}
function umbrella(k, r, x, y, z) {
  k.at(chain(T(x, y, z), RZ(Math.PI / 2)), () => {
    k.mat('fabric', [0.05, 0.07, 0.11]).lathe([[0.004, -0.36], [0.016, -0.34], [0.026, -0.1], [0.02, 0.16], [0.011, 0.2]], 24, { sub: 0.03, wobble: (a, t) => 1 + 0.12 * Math.sin(a * 8 + t * 5) });
    k.mat('wood', [0.8, 0.7, 0.6]).tube(spline([[0, 0.2, 0], [0, 0.3, 0], [0.005, 0.345, 0], [0.03, 0.365, 0], [0.052, 0.345, 0], [0.055, 0.32, 0]], 6), 0.0075, 10);
    k.mat('brass', GOLD).move(0, 0.2, 0, () => k.lathe([[0.012, 0], [0.012, 0.02], [0.008, 0.022]], 14));
  });
}
function blanketRoll(k, r, x, y, z) {
  k.at(chain(T(x, y, z), RZ(Math.PI / 2)), () => {
    k.mat('plaid', [1, 1, 1]).lathe([[0, -0.24], [0.03, -0.241], [0.062, -0.238], [0.07, -0.225], [0.068, 0], [0.07, 0.225], [0.062, 0.238], [0.03, 0.241], [0, 0.24]], 32, { bevel: 0.006, sub: 0.03, wobble: (a, t) => 1 + 0.03 * Math.sin(a * 2 + t * 4), uv: (a, l) => [a * 0.07, l] });
    k.mat('leather', [0.3, 0.15, 0.08]); for (const q of [-0.14, 0.14]) k.move(0, q, 0, () => k.torus(0.071, 0.005, 32, 6));
  });
}

/** Screens that frame the aisle at each end, an arch between turned columns. */
function screen(k, r, end) {
  const z = end * 5.5; k.chunk = chunkOf(z + end * 0.05);
  k.at(end > 0 ? chain(T(0, 0, z), RY(Math.PI)) : T(0, 0, z), () => {
    const archIn = (x) => 2.02 + 0.24 * Math.sqrt(Math.max(0, 1 - (x / 0.6) ** 2));
    for (const s of [-1, 1]) {
      const x0 = s > 0 ? 0.6 : -HALF_W, x1 = s > 0 ? HALF_W : -0.6, c = (x0 + x1) / 2, w = x1 - x0;
      wood(k, r, 0.95).move(c, 0.65, 0, () => k.box(w, 1.3, 0.05, 0.006, { grain: 1 }));
      wood(k, r, 0.95).move(c, 2.17, 0, () => k.box(w, 0.3, 0.05, 0.006));
      for (const [sx, q] of [[x0 + 0.05, 0.1], [x1 - 0.05, 0.1]]) wood(k, r).move(sx, 1.66, 0, () => k.box(q, 0.74, 0.05, 0.006, { grain: 1 }));
      wood(k, r, 1.05).move(c, 1.3, 0, () => k.box(w, 0.03, 0.09, 0.01));
      for (const f of [0, 1]) k.at(chain(f ? RY(Math.PI) : new Matrix4(), T(f ? -c : c, 0, 0.026)), () => {
        panel(k, r, -w / 2 + 0.09, 0.3, w / 2 - 0.09, 1.18, { inlay: null });
        k.mat('brass', GOLD, 0.7).sweep(rect(-w / 2 + 0.1, 1.33, w / 2 - 0.1, 2.02), [[0.012, -0.01], [0.012, 0.002], [0.004, 0.007], [-0.006, 0.004], [-0.008, 0]], { closed: true, sub: 0.06 });
      });
      k.mat('etched').grid(20, 16, (u, v) => [mix(x0 + 0.1, x1 - 0.1, u), mix(1.32, 2.03, v), 0], { uv: (u, v) => [s > 0 ? u : 1 - u, v] });
      // Turned column.
      wood(k, r, 1.08).move(s * 0.6, 0, 0, () => k.lathe([[0.062, 0], [0.062, 0.16], [0.05, 0.175], [0.055, 0.2], [0.04, 0.225], [0.044, 0.5], [0.041, 1.1], [0.036, 1.6], [0.034, 1.8], [0.046, 1.83], [0.036, 1.85], [0.05, 1.9], [0.058, 1.94], [0.06, 2.0], [0.06, 2.03]], 32, { bevel: 0.006, sub: 0.05, uv: (a, l) => [l, a * 0.045] }));
      k.mat('brass', GOLD, 0.75).move(s * 0.6, 0, 0, () => { for (const [y, R] of [[0.225, 0.045], [1.8, 0.0385], [1.6, 0.039]]) k.move(0, y, 0, () => k.torus(R, 0.005, 32, 8)); });
    }
    // The spandrel over the aisle, up to the ceiling, both faces.
    for (const f of [0, 1]) wood(k, r, 0.95).at(f ? RY(Math.PI) : new Matrix4(), () => k.grid(60, 10, (u, v) => { const x = mix(-CEIL_A, CEIL_A, u), lo = Math.abs(x) < 0.6 ? archIn(x) : 2.3; return [x, mix(lo, ceilY(x), v), 0.024]; }, { normal: () => [0, 0, 1], uv: (u, v, p) => [p[0], p[1]] }));
    const p = []; for (let i = 0; i <= 40; i++) { const a = (Math.PI * i) / 40; p.push([0.6 * Math.cos(a), 2.02 + 0.24 * Math.sin(a), 0]); }
    wood(k, r, 0.9).sweep(p, [[0.004, -0.045], [0.022, -0.04], [0.026, -0.02], [0.026, 0.02], [0.022, 0.04], [0.004, 0.045], [-0.014, 0.04], [-0.022, 0.028], [-0.03, 0.026]], { bevel: 0.003, sub: 0.04 });
    k.mat('brass', GOLD, 0.8).sweep(p, [[0.024, -0.006], [0.031, -0.004], [0.033, 0], [0.031, 0.004], [0.024, 0.006]], {});
    for (const f of [0, 1]) k.at(chain(f ? RY(Math.PI) : new Matrix4(), T(0, 2.45, 0.026)), () => sunburst(k, r));
  });
}

function sunburst(k, r) {
  k.mat('brass', GOLD, 0.85);
  k.at(RX(Math.PI / 2), () => k.lathe([[0.062, 0], [0.062, 0.006], [0.056, 0.01], [0.052, 0.008], [0.046, 0.013], [0.02, 0.021], [0, 0.023]], 40, { bevel: 0.002 }));
  for (let i = 0; i < 24; i++) { const long = i % 2 === 0, L = long ? 0.085 : 0.05, a = (i / 24) * TAU, wav = long ? 0 : 0.35;
    k.at(chain(RZ(a), T(0.066, 0, 0)), () => k.grid(2, 8, (u, v) => { const x = u * 2 - 1, q = (1 - v) * 0.0085; return [v * L, x * q + wav * 0.012 * Math.sin(v * 7), 0.002 + 0.007 * (1 - Math.abs(x)) * (1 - v * 0.7)]; }, { flip: true, uv: (u, v) => [u * 0.02, v * L] })); }
  // A calm sleeping face, barely there.
  for (const s of [-1, 1]) k.tube(spline([[s * 0.008, 0.006, 0.021], [s * 0.016, 0.002, 0.0205], [s * 0.026, 0.007, 0.017]], 5), 0.0014, 6);
  k.tube(spline([[-0.013, -0.016, 0.0195], [0, -0.021, 0.0195], [0.013, -0.016, 0.0195]], 5), 0.0015, 6);
  k.at(chain(T(0, -0.003, 0.021), S(0.6, 1.5, 1)), () => k.sphere(0.0045, 10));
}

function endWall(k, r, end) {
  const z = end * HALF_L; k.chunk = chunkOf(z);
  k.at(end > 0 ? chain(T(0, 0, z), RY(Math.PI)) : T(0, 0, z), () => {
    wood(k, r, 0.9).grid(48, 44, (u, v) => { const x = mix(-HALF_W, HALF_W, u); return [x, mix(0, Math.abs(x) < CEIL_A ? ceilY(x) + 0.02 : 2.45, v), 0]; }, { normal: () => [0, 0, 1], uv: (u, v, p) => [p[1], p[0]] });
    wood(k, r, 0.8); for (const s of [-1, 1]) k.move(s * 1.05, 0.08, 0.012, () => k.box(1.1, 0.16, 0.03, 0.007));
    for (const s of [-1, 1]) { const a = s > 0 ? 0.62 : -1.5, b = s > 0 ? 1.5 : -0.62; panel(k, r, a, 0.24, b, 0.92, { vertical: false }); panel(k, r, a + 0.2, 1.06, b - 0.2, 2.16, { inlay: s > 0 ? 6 : 7 }); panel(k, r, a, 1.06, a + 0.16, 2.16); panel(k, r, b - 0.16, 1.06, b, 2.16); }
    // Casing.
    const c = [[-0.46, 0, 0], [-0.46, 2.06, 0], [0.46, 2.06, 0], [0.46, 0, 0]].reverse();
    wood(k, r, 0.95).sweep(c, [[0.012, 0], [0.012, 0.02], [0, 0.034], [-0.03, 0.04], [-0.05, 0.034], [-0.07, 0.044], [-0.085, 0.036], [-0.09, 0]], { bevel: 0.004, sub: 0.05 });
    k.mat('brass', GOLD, 0.7).sweep(c, [[-0.03, 0.038], [-0.034, 0.044], [-0.04, 0.045], [-0.046, 0.042], [-0.049, 0.034]], { sub: 0.06 });
    // The door.
    wood(k, r, 1.08).move(0, 1.02, 0.008, () => k.box(0.9, 2.04, 0.03, 0.006, { grain: 1, sub: 0.05 }));
    k.move(0, 0, 0.023, () => {
      panel(k, r, -0.33, 0.28, 0.33, 0.52, { vertical: false }); panel(k, r, -0.33, 0.6, -0.02, 0.94); panel(k, r, 0.02, 0.6, 0.33, 0.94);
      const P = [[-0.3, 1.04, 0], [0.3, 1.04, 0], [0.3, 1.62, 0]]; for (let i = 1; i <= 28; i++) { const a = (Math.PI * i) / 28; P.push([0.3 * Math.cos(a), 1.62 + 0.3 * Math.sin(a), 0]); }
      wood(k, r, 0.9).sweep(P, [[0.012, 0], [0.012, 0.008], [0.004, 0.018], [-0.012, 0.022], [-0.024, 0.014], [-0.032, 0.012], [-0.034, 0]], { closed: true, bevel: 0.003, sub: 0.04 });
      k.mat('brass', GOLD, 0.8).sweep(P, [[0.018, 0.001], [0.016, 0.008], [0.011, 0.01], [0.007, 0.007]], { closed: true, sub: 0.04 });
      k.mat('stainedDoor').grid(20, 24, (u, v) => { const x = mix(-0.2999, 0.2999, u); return [x, mix(1.04, 1.62 + Math.sqrt(Math.max(0, 0.09 - x * x)), v), 0.003]; }, { normal: () => [0, 0, 1], uv: (u, v, p) => [(p[0] + 0.3) / 0.6, (p[1] - 1.04) / 0.88] });
      k.mat('brass', GOLD, 0.6).move(0, 0.13, 0.002, () => k.box(0.8, 0.2, 0.004, 0.0015));
      for (const x of [-0.38, 0.38]) for (const y of [0.05, 0.21]) k.at(chain(T(x, y, 0.004), RX(Math.PI / 2)), () => k.sphere(0.005, 8, { squash: 0.5 }));
      handle(k, 0.385, 1.0);
    });
    // Clock above the door.
    k.at(chain(T(0, 2.33, 0.02), RX(Math.PI / 2)), () => {
      wood(k, r, 0.8).lathe([[0.15, -0.02], [0.15, 0.01], [0.135, 0.028], [0.118, 0.03], [0.112, 0.02]], 56, { bevel: 0.004, uv: (a, l) => [a * 0.13, l] });
      k.mat('brass', GOLD, 0.8).lathe([[0.121, 0.026], [0.117, 0.036], [0.109, 0.037], [0.105, 0.028], [0.104, 0.018]], 56, { bevel: 0.002 });
    });
    k.mat('paper').move(0, 2.33, 0.036, () => k.grid(16, 16, (u, v) => { const a = u * TAU, q = v * 0.106; return [q * Math.cos(a), q * Math.sin(a), 0]; }, { normal: () => [0, 0, 1], uv: (u, v) => { const a = u * TAU; return paperUV('clock')(0.5 + 0.5 * v * Math.cos(a), 0.5 - 0.5 * v * Math.sin(a)); } }));
    // Two minutes to midnight, where it always is.
    k.mat('lacquer', [0.03, 0.03, 0.05]);
    for (const [a, L, w] of [[-0.03, 0.055, 0.0045], [0.21, 0.085, 0.003]]) k.at(chain(T(0, 2.33, 0.04), RZ(a)), () => k.grid(2, 6, (u, v) => { const x = u * 2 - 1; return [x * w * (0.4 + 1.6 * Math.sin(Math.PI * v) * (1 - v * 0.4)), v * L - 0.012, 0.0015 * (1 - x * x)]; }));
    k.mat('brass', GOLD).at(chain(T(0, 2.33, 0.041), RX(Math.PI / 2)), () => k.sphere(0.006, 12, { squash: 0.6 }));
  });
}

function handle(k, x, y) {
  k.mat('brass', GOLD, 0.85);
  k.move(x, y, 0, () => {
    k.at(S(1, 1, 1), () => k.extrude(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; return [0.02 * Math.cos(a) * (1 + 0.1 * Math.cos(2 * a)), 0.085 * Math.sin(a)]; }), 0.005, 0.002));
    k.at(chain(T(0, 0.025, 0.004), RX(Math.PI / 2)), () => k.lathe([[0.013, 0], [0.013, 0.004], [0.008, 0.01], [0.008, 0.034], [0.011, 0.04], [0, 0.046]], 16, { bevel: 0.002 }));
    k.tube(spline([[0, 0.025, 0.04], [-0.03, 0.03, 0.042], [-0.07, 0.022, 0.044], [-0.1, 0.03, 0.042], [-0.115, 0.022, 0.034]], 7), (t) => mix(0.0085, 0.0055, t), 12);
  });
}

/** Coarse outer shell: blocks sky light in the bake and moonlight at run time. Never drawn. */
function blockers(k) {
  k.chunk = 3; k.mat('blocker');
  const q = (a, b, c, d) => k.grid(1, 1, (u, v) => a.map((_, i) => mix(mix(a[i], b[i], u), mix(d[i], c[i], u), v)), { normal: () => [0, 1, 0] });
  q([-1.8, 3.02, -6.6], [1.8, 3.02, -6.6], [1.8, 3.02, 6.6], [-1.8, 3.02, 6.6]); q([-1.8, -0.04, -6.6], [1.8, -0.04, -6.6], [1.8, -0.04, 6.6], [-1.8, -0.04, 6.6]);
  for (const s of [-1, 1]) {
    q([-1.8, -0.04, s * 6.6], [1.8, -0.04, s * 6.6], [1.8, 3.02, s * 6.6], [-1.8, 3.02, s * 6.6]);
    const X = s * 1.708, w = (z0, z1, y0, y1) => q([X, y0, z0], [X, y0, z1], [X, y1, z1], [X, y1, z0]);
    w(-6.6, 6.6, -0.04, 0.86); w(-6.6, 6.6, 2.05, 3.02);
    let z = -6.6; for (const b of BAYS) { w(z, b - 0.715, 0.8, 2.1); z = b + 0.715; } w(z, 6.6, 0.8, 2.1);
  }
}

export function buildShell(k) {
  const r = rng(1883);
  ceilingAndFloor(k, r);
  for (const s of [-1, 1]) {
    cornice(k, r, s);
    BAYS.forEach((z, i) => { k.chunk = chunkOf(z); k.at(wallFrame(s, z), () => { windowBay(k, r, i + (s > 0 ? 5 : 0)); luggageRack(k, r); luggage(k, r, (i * 3 + (s > 0 ? 1 : 0)) % 10); }); });
    for (let i = 0; i < 6; i++) { const z = -5.5 + i * BAY; k.chunk = chunkOf(z + 0.01); k.at(wallFrame(s, z), () => pilaster(k, r, i + (s > 0 ? 3 : 0))); }
    for (const e of [-1, 1]) { k.chunk = chunkOf(e * 6); k.at(wallFrame(s, e * 6), () => {
      wood(k, r, 0.92).grid(18, 40, (u, v) => [mix(-0.5, 0.5, u), mix(0.12, WALL_TOP, v), 0], { uv: (u, v) => [v * 2.2, u] });
      wood(k, r, 0.8).move(0, 0.07, 0.014, () => k.box(1, 0.14, 0.034, 0.007));
      panel(k, r, -0.4, 0.22, 0.3, 0.9, { vertical: false }); panel(k, r, -0.4, 1.02, 0.3, 2.1);
    }); }
  }
  for (const e of [-1, 1]) { screen(k, r, e); endWall(k, r, e); }
  blockers(k);
}
