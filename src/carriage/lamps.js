// Every light source aboard, both as an object and as an emitter for the light baker.
// Emitters: { p, r, power:[r,g,b], group } plus an optional glowing shade { y0, r0, y1, r1, glow }.
import { T, RX, RY, RZ, S, chain, spline } from '../geo/kit.js';
import { rng, mix, TAU } from '../geo/rng.js';
import { BAYS, TABLE, ceilY, chunkOf } from './plan.js';
import { wallFrame, star, leaf } from './shell.js';
import { tableFrame } from './soft.js';
import { Vector3 } from 'three';

export const kelvin = { deep: [1, 0.52, 0.19], warm: [1, 0.58, 0.25], gold: [1, 0.63, 0.31], pale: [1, 0.68, 0.38], candle: [1, 0.47, 0.14] };
export const LIGHTS = [];
const world = (k, x, y, z) => new Vector3(x, y, z).applyMatrix4(k.M).toArray();
export function emit(k, x, y, z, r, color, watts, group, extra = {}) {
  const l = { p: world(k, x, y, z), r, color, watts, group, ...extra }; LIGHTS.push(l); return l;
}

/** Pleated silk lamp on a turned brass column. */
function silkLamp(k, r, color, watts, tint) {
  k.mat('brass', [1, 1, 1], 0.8);
  k.lathe([[0.066, 0], [0.066, 0.005], [0.06, 0.012], [0.05, 0.014], [0.044, 0.022], [0.022, 0.03], [0.013, 0.042], [0.017, 0.052], [0.013, 0.06], [0.0085, 0.075], [0.0085, 0.13], [0.013, 0.14], [0.018, 0.152], [0.013, 0.164], [0.008, 0.174], [0.0075, 0.232], [0.012, 0.238], [0.012, 0.262], [0, 0.264]], 36, { bevel: 0.0025, wobble: (a, t, y) => 1 + (y > 0.074 && y < 0.131 ? 0.1 * Math.abs(Math.sin(a * 5 + y * 90)) : 0) });
  for (let i = 0; i < 6; i++) k.at(chain(RY((i / 6) * TAU), T(0, 0.016, 0.05), RX(-0.95)), () => leaf(k, 0.011, 0.034, 0.007));
  const y0 = 0.238, y1 = 0.392, r0 = 0.118, r1 = 0.06, ph = r() * 6;
  k.mat('shade', tint); k.uvo = [0, 0];
  const pr = (t) => mix(r0, r1, Math.pow(t, 0.86)); const prof = []; for (let i = 0; i <= 14; i++) prof.push([pr(i / 14), mix(y0, y1, i / 14)]);
  k.lathe(prof, 160, { soft: true, wobble: (a, t) => 1 + 0.02 * mix(1, 0.6, t) * Math.sin(a * 32 + ph) + 0.004 * Math.sin(a * 5 + ph), uv: (a, l, p) => [a / TAU, (p[1] - y0) / (y1 - y0)], col: (a) => { const q = 0.5 + 0.5 * Math.sin(a * 32 + ph); return [1, 1, 1, q]; } });
  const ring = (R, y, q) => k.move(0, y, 0, () => k.torus(R, q, 64, 7));
  k.mat('thread', [1, 0.9, 0.7]); ring(r0 + 0.001, y0 + 0.002, 0.0035); ring(r1 + 0.001, y1 - 0.001, 0.003);
  k.mat('glassbead', [1, 0.86, 0.6]); for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, d = i % 2 ? 0.012 : 0.018; k.move((r0 + 0.001) * Math.cos(a), y0 - d, (r0 + 0.001) * Math.sin(a), () => k.sphere(i % 2 ? 0.0032 : 0.0042, 7)); }
  k.mat('brass'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.tube([[0.008 * Math.cos(a), 0.262, 0.008 * Math.sin(a)], [r1 * Math.cos(a), y1 - 0.003, r1 * Math.sin(a)]], 0.0013, 5); }
  k.move(0, y1 + 0.0, 0, () => k.lathe([[0.003, -0.13], [0.003, 0.008], [0.009, 0.015], [0.007, 0.026], [0, 0.034]], 12, { bevel: 0.002 }));
  k.mat('bulb', color).move(0, 0.3, 0, () => k.sphere(0.021, 16, { squash: 1.3 }));
  emit(k, 0, 0.3, 0, 0.024, color, watts, 'lamp', { shade: { y0: y0 - 0.3, r0, y1: y1 - 0.3, r1, tint } });
}

/** Leaded glass dome strewn with stars. */
function starLamp(k, r, color, watts, tint) {
  k.mat('brass', [0.86, 0.8, 0.72], 0.7);
  k.lathe([[0.072, 0], [0.072, 0.004], [0.062, 0.014], [0.03, 0.024], [0.014, 0.04], [0.01, 0.07], [0.0085, 0.15], [0.011, 0.2], [0.017, 0.215], [0.01, 0.23], [0.01, 0.262], [0, 0.264]], 40, { bevel: 0.003, wobble: (a, t, y) => 1 + (y > 0.005 && y < 0.05 ? 0.07 * Math.cos(a * 8) : 0) });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.at(RY(a), () => k.tube(spline([[0.03, 0.026, 0], [0.052, 0.06, 0.008], [0.03, 0.12, 0], [0.012, 0.17, -0.004], [0.01, 0.2, 0]], 6), (t) => mix(0.0042, 0.002, t), 7)); }
  const y0 = 0.232, y1 = 0.37, prof = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * 1.3; prof.push([0.13 * Math.cos(a) + 0.003, y0 + 0.143 * Math.sin(a)]); }
  k.mat('shadeglass', tint).lathe(prof, 96, { soft: true, uv: (a, l, p) => [a / TAU, (p[1] - y0) / (y1 - y0)] });
  k.mat('brass', [0.7, 0.62, 0.5], 0.6); k.move(0, y0, 0, () => k.torus(0.134, 0.0038, 72, 8));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.tube(prof.map(([R, y]) => [(R + 0.0008) * Math.cos(a), y, (R + 0.0008) * Math.sin(a)]), 0.0014, 5); }
  k.move(0, y1 - 0.003, 0, () => k.lathe([[0.04, -0.006], [0.04, 0.002], [0.022, 0.01], [0.012, 0.014], [0.014, 0.024], [0.006, 0.034], [0, 0.042]], 28, { bevel: 0.002 }));
  k.mat('bulb', color).move(0, 0.29, 0, () => k.sphere(0.021, 16, { squash: 1.3 }));
  emit(k, 0, 0.29, 0, 0.024, color, watts, 'lamp', { shade: { y0: y0 - 0.29, r0: 0.133, y1: y1 - 0.29, r1: 0.05, tint, dome: 1 } });
}

/** Candle in a silver stick. h: how much of it is left. */
export function candle(k, r, h, stick = 0.11, flames) {
  if (stick > 0) k.mat('silver', [1, 1, 1], 0.8).lathe([[0.042, 0], [0.042, 0.004], [0.034, 0.011], [0.014, 0.018], [0.008, 0.032], [0.0115, 0.042], [0.0065, 0.054], [0.0065, stick * 0.75], [0.0125, stick * 0.84], [0.0185, stick * 0.96], [0.0195, stick], [0.0112, stick - 0.001]], 28, { bevel: 0.0018 });
  const y = stick - 0.004, lean = r.pm(0.02), dz = r.pm(0.004);
  k.mat('wax'); k.at(chain(T(0, y, 0), RZ(lean)), () => {
    k.lathe([[0.0107, 0], [0.0107, h * 0.6], [0.0104, h * 0.94], [0.0098, h], [0.0082, h + 0.0012], [0.006, h - 0.0026], [0, h - 0.0036]], 20, { bevel: 0.0008, sub: 0.012, wobble: (a, t) => 1 + 0.035 * Math.sin(a * 2 + h * 80) * t + 0.02 * Math.sin(a * 5) * t, col: (a, t) => [1, 1, 1, t] });
    for (let i = 0; i < 3 + r.int(3); i++) { const a = r() * TAU, l = r.range(0.2, 0.75) * h; k.tube([[0.0098 * Math.cos(a), h - 0.001, 0.0098 * Math.sin(a)], [0.0113 * Math.cos(a), h - l * 0.4, 0.0113 * Math.sin(a)], [0.0113 * Math.cos(a), h - l, 0.0113 * Math.sin(a)]], (t) => mix(0.0014, 0.0026, t * t), 7); }
    k.mat('lacquer', [0.03, 0.025, 0.02]).tube([[0, h - 0.004, 0], [0.0004, h + 0.004, 0], [0.0018, h + 0.008, dz * 0.2]], 0.0008, 5);
    const p = world(k, 0.0012, h + 0.0065, 0); flames.push(p); emit(k, 0, h + 0.02, 0, 0.009, kelvin.candle, 0.85, 'candle');
  });
}

function sconce(k, r, color) { // tulip of frosted glass on a whiplash arm; wall frame
  k.mat('brass', [1, 1, 1], 0.8);
  k.at(chain(T(0, 1.46, 0.035), S(1, 1.5, 1), RX(Math.PI / 2)), () => k.lathe([[0.038, 0], [0.038, 0.004], [0.03, 0.01], [0.024, 0.009], [0.014, 0.017], [0, 0.021]], 32, { bevel: 0.002 }));
  k.tube(spline([[0, 1.46, 0.05], [0, 1.425, 0.085], [0, 1.43, 0.125], [0, 1.475, 0.142], [0, 1.515, 0.138]], 8), (t) => mix(0.0075, 0.0055, t), 10);
  k.tube(spline([[0, 1.432, 0.09], [0.012, 1.4, 0.082], [0.02, 1.385, 0.1], [0.012, 1.392, 0.115]], 6), (t) => mix(0.0045, 0.002, t), 7); k.tube(spline([[0, 1.432, 0.09], [-0.012, 1.4, 0.082], [-0.02, 1.385, 0.1], [-0.012, 1.392, 0.115]], 6), (t) => mix(0.0045, 0.002, t), 7);
  k.move(0, 1.515, 0.138, () => {
    k.lathe([[0.007, 0], [0.018, 0.005], [0.021, 0.012], [0.015, 0.02]], 20, { bevel: 0.002 });
    for (let i = 0; i < 5; i++) k.at(chain(RY((i / 5) * TAU), T(0, 0.004, 0.012), RX(0.45)), () => leaf(k, 0.011, 0.034, 0.008));
    k.mat('globe', color).lathe([[0.014, 0.012], [0.026, 0.024], [0.034, 0.042], [0.034, 0.06], [0.029, 0.078], [0.031, 0.092], [0.039, 0.102]], 48, { sub: 0.006, soft: true, wobble: (a, t) => 1 + 0.05 * t * t * Math.cos(a * 6) + 0.12 * Math.max(0, t - 0.8) * Math.cos(a * 6), uv: (a, l) => [a / TAU, l * 8] });
    emit(k, 0, 0.056, 0, 0.032, color, 0.5, 'lamp');
  });
}

/** Armillary pendant: a little lit moon inside turning brass rings. Origin at the ceiling. */
function pendant(k, r, drop, color) {
  k.mat('brass', [1, 1, 1], 0.8);
  k.lathe([[0.006, -0.03], [0.02, -0.022], [0.034, -0.012], [0.05, -0.006], [0.052, 0.002]].map((q) => q), 32, { bevel: 0.002 });
  k.tube([[0, -0.02, 0], [0, -drop + 0.135, 0]], 0.0038, 8, { sub: 0.05 });
  for (const y of [0.1, 0.2]) k.move(0, -y, 0, () => k.sphere(0.0085, 12));
  k.move(0, -drop, 0, () => {
    const rings = [[0.128, 0, 0, 0.0036], [0.12, Math.PI / 2, 0.3, 0.0034], [0.112, 1.1, 1.4, 0.003], [0.104, 0.41, -0.7, 0.0055]];
    rings.forEach(([R, a, b, q], i) => k.at(chain(RY(b + r.pm(0.3)), RX(a)), () => { if (i === 3) k.sweep(Array.from({ length: 64 }, (_, j) => { const t = (j / 64) * TAU; return [R * Math.cos(t), 0, R * Math.sin(t)]; }), [[0.001, -0.008], [0.002, 0], [0.001, 0.008], [-0.001, 0.008], [-0.001, -0.008]], { normal: [0, 1, 0], closed: true, closedProfile: true }); else k.torus(R, q, 72, 8); for (let j = 0; j < 12; j += i === 3 ? 1 : 3) { const t = (j / 12) * TAU; k.at(chain(T((R + 0.003) * Math.cos(t), 0, (R + 0.003) * Math.sin(t)), RY(-t + Math.PI / 2)), () => star(k, i === 3 ? 0.007 : 0.009, 0.003)); } }));
    k.lathe([[0.004, 0.135], [0.009, 0.128], [0.005, 0.12], [0.003, 0.07], [0.012, 0.058], [0.0, 0.053]].reverse(), 16, { bevel: 0.001 });
    k.lathe([[0, -0.165], [0.006, -0.155], [0.009, -0.143], [0.004, -0.13], [0.003, -0.07], [0.012, -0.056], [0.0, -0.05]], 16, { bevel: 0.001 });
    k.mat('moonglobe', color).sphere(0.055, 40);
    emit(k, 0, 0, 0, 0.055, color, 1.15, 'lamp');
  });
}

/** The lamps close enough to matter to one stretch of the car, nearest first. The baker keeps each one's share of the light apart. */
export const NEAR = 12;
export const nearLamps = (lights, chunk) => lights.map((l, i) => [Math.round(Math.abs(l.p[2] - (chunk - 3) * 2.2) * 100), i, l]).filter((q) => q[2].group === 'lamp').sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, NEAR).map((q) => q[1]);

export function buildLamps(k) {
  const r = rng(2359); LIGHTS.length = 0;
  const silk = [[1, 0.82, 0.6], [1, 0.72, 0.5], [0.98, 0.86, 0.68], [1, 0.76, 0.52]], glass = [[0.35, 0.72, 0.5], [1, 0.7, 0.3], [0.36, 0.55, 0.85]];
  const spots = [];
  for (const s of [-1, 1]) BAYS.forEach((bz, i) => {
    k.chunk = chunkOf(bz); const n = i + (s > 0 ? 5 : 0), kind = [0, 1, 0, 0, 0, 0, 0, 0, 1, 0][n], z = [0.12, 0, -0.14, 0.05, -0.1, 0, 0.13, -0.06, 0.02, 0.1][n];
    const w = [0.95, 0.85, 1.05, 0.7, 0.95, 0.75, 1.1, 1.0, 0.9, 0.6][n], c = [kelvin.warm, kelvin.gold, kelvin.warm, kelvin.deep, kelvin.gold, kelvin.warm, kelvin.gold, kelvin.warm, kelvin.gold, kelvin.deep][n];
    k.at(chain(tableFrame(s, bz), T(0.36, TABLE.y + 0.001, z), RY(r() * 6)), () => (kind ? starLamp(k, r, c, w, glass[n === 1 ? 0 : 1]) : silkLamp(k, r, c, w, silk[n % 4])));
    spots.push(z);
  });
  for (const s of [-1, 1]) for (const z of [-3.3, -1.1, 1.1, 3.3]) { k.chunk = chunkOf(z + 0.01); k.at(wallFrame(s, z), () => sconce(k, r, z * s > 2 ? kelvin.deep : kelvin.warm)); }
  for (const z of [-3.3, -1.1, 1.1, 3.3]) { k.chunk = chunkOf(z + 0.01); k.move(0, ceilY(0) - 0.045, z, () => pendant(k, r, 0.37, z > 0 ? kelvin.gold : kelvin.pale)); }
  // Vestibule lights, dim, so that the ends of the car stay mysterious.
  for (const e of [-1, 1]) { k.chunk = chunkOf(e * 6); k.move(0, ceilY(0), e * 6, () => {
    k.mat('brass', [1, 1, 1], 0.7).lathe([[0.03, -0.05], [0.075, -0.045], [0.082, -0.03], [0.07, -0.012], [0.09, 0]], 40, { bevel: 0.003 });
    k.mat('globe', kelvin.deep).move(0, -0.045, 0, () => k.sphere(0.06, 32, { squash: 0.7, from: 0, to: 0.55 })); emit(k, 0, -0.1, 0, 0.05, kelvin.deep, 0.5, 'lamp'); }); }
  // Star lights let into the lacquer.
  k.mat('starlight', [1, 0.8, 0.5]);
  for (const bz of [...BAYS]) { k.chunk = chunkOf(bz); for (let i = 0; i < 9; i++) { const a = Math.PI * r.range(0.13, 0.87), z = bz + r.pm(0.95), x = 1.5 * Math.cos(a), y = 2.42 + 0.53 * Math.sin(a), q = r.range(0.5, 1.2); const nx = -Math.cos(a) / 1.5, ny = -Math.sin(a) / 0.53;
    k.at(chain(T(x, y - 0.001, z), RZ(Math.atan2(ny, nx) - Math.PI / 2)), () => { k.mat('starlight', [1, 0.82, 0.55]).sphere(0.0042 * q, 8, { squash: 0.6 }); k.mat('brass').torus(0.0065 * q, 0.0016 * q, 16, 5); }); } }
}
