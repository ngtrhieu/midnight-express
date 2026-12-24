// Every sound on the train, worked out as plain arrays of numbers. No recordings, no Web Audio,
// so the same code runs in a worker, or in Node when you want to look at what it makes.
import { rng, clamp, mix, smooth, noise1, TAU } from '../geo/rng.js';

const decay = (seconds, rate) => Math.exp(-6.9 / (seconds * rate)); // per-sample factor, down 60 dB in `seconds`
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Second-order filters, run in place. */
export function filter(x, rate, type, f, q = 0.707, db = 0) {
  const w = (TAU * f) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (db / 40);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'low') { b1 = 1 - c; b0 = b2 = b1 / 2; } else if (type === 'high') { b1 = -1 - c; b0 = b2 = -b1 / 2; } else if (type === 'band') { b0 = al; b1 = 0; b2 = -al; } else { b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } return x;
}
const peak = (x, to) => { let m = 1e-9; for (const v of x) m = Math.max(m, Math.abs(v)); for (let i = 0; i < x.length; i++) x[i] *= to / m; return x; };
const level = (x, to) => { let m = 1e-12; for (const v of x) m += v * v; const k = to / Math.sqrt(m / x.length); for (let i = 0; i < x.length; i++) x[i] *= k; return x; };

/** Add a struck, ringing partial. A rotating phasor, so long notes cost almost nothing. */
function ring(x, rate, at, f, amp, seconds, attack = 0.0005, phase = 0) {
  if (f > rate * 0.46) return; const c = Math.cos((TAU * f) / rate), s = Math.sin((TAU * f) / rate), d = decay(seconds, rate), n0 = Math.floor(at * rate), n = Math.min(x.length - n0, Math.ceil(seconds * 1.15 * rate)), up = Math.max(1, attack * rate);
  let re = Math.cos(phase) * amp, im = Math.sin(phase) * amp; for (let i = 0; i < n; i++) { x[n0 + i] += im * Math.min(1, i / up); const t = (re * c - im * s) * d; im = (re * s + im * c) * d; re = t; }
}

/** Noise that joins its own tail, falling `slope` 0 white, 1 pink, 2 brown. */
export function weather(rate, seconds, seed, slope) {
  const r = rng(seed), n = Math.floor(seconds * rate), f = Math.floor(rate * 0.8), y = new Float32Array(n + f); let a = 0, b = 0, c = 0, z = 0;
  for (let i = 0; i < y.length + 4000; i++) { const w = r() * 2 - 1; let v = w; if (slope === 1) { a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; v = a + b + c + w * 0.1848; } else if (slope === 2) v = z = 0.9965 * z + w * 0.08; if (i >= 4000) y[i - 4000] = v; }
  const x = y.slice(0, n); for (let i = 0; i < f; i++) { const t = (i / f) * TAU * 0.25; x[i] = y[i] * Math.sin(t) + y[n + i] * Math.cos(t); } return level(x, 0.14);
}

/** One wheel crossing one rail joint, heard through a carpeted floor. */
export function clack(rate, seed) {
  const r = rng(seed), x = new Float32Array(Math.floor(rate * 0.42)); let phase = 0;
  for (let i = 0; i < x.length; i++) { const t = i / rate; phase += (TAU * (52 + 46 * Math.exp(-t * 38))) / rate; x[i] = Math.sin(phase) * Math.exp(-t * 21) * Math.min(1, t * 700) * 0.9; }
  for (const [f, a, s] of [[128, 0.42, 0.24], [207, 0.34, 0.17], [341, 0.26, 0.12], [563, 0.16, 0.09], [918, 0.07, 0.06], [1630, 0.035, 0.05], [2710, 0.018, 0.04]]) ring(x, rate, 0.001 + r() * 0.002, f * (1 + r.pm(0.045)), a * r.range(0.7, 1.2), s, 0.0008, r() * 6);
  const h = new Float32Array(x.length); for (let i = 0; i < h.length; i++) h[i] = r.pm(1) * Math.exp((-i / rate) * 120); filter(h, rate, 'low', 1500); for (let i = 0; i < x.length; i++) x[i] += h[i] * 0.5; return peak(x, 0.8);
}

/** Glasses touching. Two rims, never quite the same size. `china` is a cup in its saucer instead. */
export function clink(rate, seed, china = false) {
  const r = rng(seed), x = new Float32Array(Math.floor(rate * (china ? 0.7 : 1.5))), taps = china ? 3 + r.int(4) : 1 + r.int(2); let at = 0.002;
  const bodies = [0, 1].map(() => (china ? r.range(1450, 2300) : r.range(1500, 2900))), M = china ? [[1, 1, 0.13], [1.58, 0.7, 0.1], [2.41, 0.5, 0.07], [3.3, 0.25, 0.05]] : [[1, 1, 0.95], [2.32, 0.55, 0.55], [4.25, 0.22, 0.28], [6.63, 0.08, 0.14]];
  for (let k = 0; k < taps; k++) { const v = 0.62 ** k * r.range(0.8, 1.1); bodies.forEach((f, j) => { for (const [q, a, s] of M) for (const d of [0, 1]) ring(x, rate, at, f * q * (1 + d * 0.0016), v * a * (j ? 0.5 : 0.8) * 0.5, s * r.range(0.8, 1.15), 0.0004, r() * 6); }); at += (china ? 0.034 : 0.085) * r.range(0.75, 1.5); } return peak(x, 0.7);
}

/** Old wood taking the strain: hundreds of tiny slips, heard through a panel. */
export function creak(rate, seed) {
  const r = rng(seed), T = r.range(0.45, 1.25), n = Math.floor(rate * (T + 0.25)), x = new Float32Array(n), lo = r.range(26, 44), hi = r.range(62, 118), bow = r.range(0.3, 0.75); let t = 0.02;
  while (t < T) { const u = t / T, rate1 = mix(lo, hi, Math.sin(Math.PI * u ** bow) ** 2), a = Math.sin(Math.PI * u) ** 0.8 * r.range(0.5, 1); x[Math.floor(t * rate)] += a; x[Math.floor(t * rate) + 3] -= a * 0.6; t += (1 / rate1) * r.range(0.86, 1.16); }
  const y = new Float32Array(n), base = r.range(0.85, 1.2); for (const [f, q, g] of [[285, 9, 1], [540, 11, 0.9], [905, 12, 0.55], [1480, 10, 0.3], [2350, 8, 0.12]]) { const b = filter(x.slice(), rate, 'band', f * base, q); for (let i = 0; i < n; i++) y[i] += b[i] * g; } return peak(filter(y, rate, 'low', 2600), 0.7);
}

/** The carriage as a room: velvet, wood and glass. Short, and soon dark. */
export function room(rate, seed) {
  const r = rng(seed), x = new Float32Array(Math.floor(rate * 0.55)); let y = 0; for (let i = 0; i < x.length; i++) { const t = i / rate, k = mix(0.55, 0.06, smooth(0, 0.35, t)); y += (r.pm(1) - y) * k; x[i] = y * Math.exp(-t * 13) * smooth(0.004, 0.012, t); }
  for (let i = 0; i < 9; i++) x[Math.floor(rate * r.range(0.006, 0.035))] += r.pm(0.55); return level(x, 1 / Math.sqrt(x.length)); // as loud out as in
}

// ---------------------------------------------------------------- the waltz
// Written for this train. D minor, a middle part in F, and home again.
const CH = { Dm: [38, 57, 62, 65], Dm9: [38, 57, 64, 65], DmC: [36, 57, 62, 65], DmA: [45, 57, 62, 65], Bb: [34, 58, 62, 65], Bb7: [34, 57, 62, 65], Gm7: [43, 58, 62, 65], Gm6: [43, 58, 62, 64], C7: [36, 58, 60, 64], F7: [41, 57, 60, 64], F: [41, 57, 60, 65], FC: [36, 57, 60, 65], A7: [45, 55, 61, 64], A7s: [45, 55, 62, 64], Am7: [45, 55, 60, 64], Bbm6: [34, 55, 61, 65], Dm7: [38, 57, 60, 65], G7: [43, 53, 59, 65], Em: [40, 58, 62, 67] };
// Each bar: a chord, then its tune as note, beats, note, beats. 0 is a rest.
const A1 = [['Dm9', 69, 2, 74, 1], ['Dm', 77, 2, 76, 1], ['Bb7', 74, 3], ['Bb7', 0, 1, 69, 1, 70, 1], ['Gm7', 70, 2, 74, 1], ['C7', 76, 2, 74, 1], ['F7', 72, 3], ['A7', 0, 1, 73, 1, 76, 1], ['Dm', 77, 2, 81, 1], ['DmC', 81, 2, 79, 1], ['Bb7', 77, 2, 74, 1], ['Gm6', 76, 2, 74, 1], ['DmA', 77, 1, 76, 1, 74, 1], ['A7', 73, 2, 76, 1], ['Dm', 74, 3], ['Dm', 0, 3]];
const A2 = [['Dm9', 69, 1.5, 72, 0.5, 74, 1], ['Dm', 77, 1.5, 79, 0.5, 76, 1], ['Bb7', 74, 3], ['Bb7', 0, 1, 69, 0.5, 70, 0.5, 72, 1], ['Gm7', 74, 1.5, 70, 0.5, 74, 1], ['C7', 76, 1.5, 77, 0.5, 74, 1], ['F7', 72, 3], ['A7', 0, 1, 73, 0.5, 76, 0.5, 79, 1], ['Dm', 77, 1.5, 76, 0.5, 81, 1], ['DmC', 81, 1.5, 82, 0.5, 79, 1], ['Bb7', 77, 1.5, 76, 0.5, 74, 1], ['Gm6', 76, 2, 74, 1], ['DmA', 77, 1, 76, 1, 74, 1], ['A7', 73, 1.5, 74, 0.5, 76, 1], ['Dm', 74, 3], ['C7', 0, 1, 72, 1, 76, 1]];
const B = [['F', 81, 2, 79, 1], ['Am7', 76, 2, 72, 1], ['Bb', 74, 1, 77, 1, 82, 1], ['Bbm6', 82, 1, 79, 1, 73, 1], ['FC', 72, 2, 77, 1], ['Dm7', 81, 1, 77, 1, 74, 1], ['G7', 71, 1, 74, 1, 77, 1], ['C7', 76, 2, 79, 1], ['F', 81, 2, 84, 1], ['A7', 85, 2, 81, 1], ['Dm', 86, 2, 81, 1], ['Bb7', 77, 2, 81, 1], ['Gm7', 79, 1, 82, 1, 74, 1], ['Em', 79, 1, 76, 1, 70, 1], ['A7s', 74, 2, 76, 1], ['A7', 73, 3]];
export const SCORE = { intro: [['Dm', 0, 3], ['Dm', 0, 3], ['Gm6', 0, 3], ['A7', 0, 3]], A1, A2, B, CH };
const WALTZ = 22050;

function piano(x, r, at, m, v, len) { const f = hz(m), dark = 1.05 + (1 - v) * 0.7 + Math.max(0, m - 64) * 0.012, T = clamp(7.5 * 2 ** ((52 - m) / 17), 0.9, 9); for (let n = 1; n <= 11; n++) { const p = f * n * Math.sqrt(1 + 0.00035 * n * n); for (const d of [-0.00035, 0.0004]) ring(x, WALTZ, at, p * (1 + d), (v * 0.11 * Math.abs(Math.sin(n * 0.39 + 0.25))) / n ** dark, Math.min(len * 1.6 + 0.35, T / (1 + 0.32 * (n - 1))), 0.0025, r() * 6); } }
function celesta(x, r, at, m, v) { const f = hz(m); for (const [q, a, s] of [[1, 1, 2.1], [2.003, 0.10, 1.1], [3.98, 0.16, 0.5], [6.7, 0.05, 0.2]]) ring(x, WALTZ, at, f * q, v * a * 0.12, s, 0.0015, r() * 6); }
/** A muted violin: one bow for the phrase, sliding a little into each note. */
function violin(x, r, at, len, m, from, v) {
  const n0 = Math.floor(at * WALTZ), n = Math.floor((len + 0.16) * WALTZ), f1 = hz(m), f0 = from ? mix(f1, hz(from), 0.22) : f1 * 0.992, shape = Array.from({ length: 12 }, (_, i) => { const f = f1 * (i + 1); return f > 9500 ? 0 : (1 / (i + 1) ** 1.12) * (1 + 0.9 * Math.exp(-(((f - 480) / 190) ** 2)) + 0.6 * Math.exp(-(((f - 1150) / 330) ** 2))) / (1 + (f / 2900) ** 2); }), sp = r.range(5.1, 5.7), q = r() * 6; let p = r() * 6, air = 0;
  for (let i = 0; i < n && n0 + i < x.length; i++) { const t = i / WALTZ, f = mix(f0, f1, smooth(0, 0.09, t)) * (1 + 0.0062 * smooth(0.18, 0.55, t) * Math.sin(TAU * sp * t + q)); p += (TAU * f) / WALTZ; let s = 0; for (let h = 0; h < 12; h++) if (shape[h]) s += shape[h] * Math.sin(p * (h + 1)); air += (r.pm(1) - air) * 0.35; const e = smooth(0, 0.13, t) * (1 - smooth(len - 0.02, len + 0.15, t)) * (0.82 + 0.18 * Math.sin((Math.PI * t) / len)); x[n0 + i] += (s + air * 0.09) * e * v * 0.075; }
}

/** The whole record: the waltz as played, then as the gramophone gives it back. */
export function waltz(seed = 1899) {
  const r = rng(seed), bars = []; const part = (P, o) => P.forEach((b, i) => bars.push({ b, i, n: P.length, ...o }));
  part(SCORE.intro, { tune: '', v: 0.62 }); part(A1, { tune: 'p', v: 0.72 }); part(A2, { tune: 'pc', v: 0.8 }); part(B, { tune: 'v', v: 0.9 }); part(A2.slice(0, 15).concat([['Dm', 0, 3]]), { tune: 'vc', v: 0.82, last: true });
  // Time bends: phrases lean forward, then settle; the ending takes its leave.
  let t = 1.6; for (const k of bars) { const u = (k.i % 8) / 7; k.t = t; k.beat = 0.605 * (1 + 0.055 * (2 * u - 1) ** 2 + (u === 1 ? 0.035 : 0) + (k.last ? 0.30 * smooth(10, 15, k.i) : 0)); t += k.beat * 3; }
  const seconds = t + 9, x = new Float32Array(Math.ceil(seconds * WALTZ)); let held = 0;
  for (const k of bars) {
    const [name, ...tune] = k.b, [bass, ...up] = CH[name], g = k.beat, swell = k.v * (0.88 + 0.16 * Math.sin((Math.PI * (k.i % 8)) / 7)), j = () => r.pm(0.007), end = k.last && k.i === 15;
    if (end) { [38, 50, 57, 62, 65].forEach((m, i) => piano(x, r, k.t + i * 0.09, m, 0.42, 5)); [74, 77, 81, 86].forEach((m, i) => celesta(x, r, k.t + 0.6 + i * 0.24, m, 0.36 - i * 0.04)); break; }
    piano(x, r, k.t + j(), bass, swell * 0.62, g * 2.7); if (k.i % 4 === 0) piano(x, r, k.t + j(), bass + (bass < 41 ? 12 : -12), swell * 0.28, g * 2.7);
    for (const [q, v] of [[0.95, 0.34], [2.0, 0.27]]) up.forEach((m, i) => piano(x, r, k.t + q * g + i * 0.006 + j(), m, swell * v * r.range(0.88, 1.08), g * 0.72)); // the second beat comes a hair early, as in Vienna
    let at = 0; for (let i = 0; i < tune.length; i += 2) { const m = tune[i], d = tune[i + 1]; if (m) { const w = k.t + at * g + j(), v = swell * (at === 0 ? 1 : 0.86) * r.range(0.94, 1.05); if (k.tune.includes('p')) piano(x, r, w + 0.012, m, v, g * d * 1.15); if (k.tune.includes('c')) celesta(x, r, w + 0.02, m + 12, v * (k.tune === 'pc' ? 0.34 : 0.26)); if (k.tune.includes('v')) violin(x, r, w - 0.03, g * d, m - (k.tune === 'vc' ? 12 : 0), held, v); held = m - (k.tune === 'vc' ? 12 : 0); } else held = 0; at += d; }
  }
  // A small parlour behind the players, then wax, needle and horn.
  for (const [s, g] of [[0.0297, 0.62], [0.0371, 0.6], [0.0411, 0.58], [0.0437, 0.56]]) { const n = Math.floor(s * WALTZ), c = new Float32Array(n); let z = 0; for (let i = 0; i < x.length; i++) { const k = i % n, v = c[k]; z += (v - z) * 0.4; c[k] = x[i] * 0.09 + z * g; x[i] += v * 0.32; } }
  peak(x, 0.95); const y = new Float32Array(x.length), rev = 60 / 78; for (let i = 0; i < y.length; i++) { const s = i / WALTZ, q = i + WALTZ * (0.00032 * Math.sin((TAU * s) / rev) + 0.00055 * noise1(s * 0.7, 4) + 0.00002 * Math.sin(TAU * 6.1 * s)), a = Math.floor(q), f = q - a; y[i] = Math.tanh(1.35 * ((x[a] ?? 0) * (1 - f) + (x[a + 1] ?? 0) * f)); }
  filter(y, WALTZ, 'high', 190); filter(y, WALTZ, 'high', 150); filter(y, WALTZ, 'peak', 950, 1.1, 4.5); filter(y, WALTZ, 'peak', 2100, 1.8, 2.5); filter(y, WALTZ, 'low', 3900); filter(y, WALTZ, 'low', 4600); level(y, 0.12);
  const w = weather(WALTZ, seconds, seed + 1, 1), c = new Float32Array(y.length); for (let s = 0; s < seconds - 0.1; s += -Math.log(1 - r()) / 5.5) c[Math.floor(s * WALTZ)] += r.pm(1) ** 3 * 0.5; for (let s = 0.3; s < seconds - 0.1; s += rev) c[Math.floor(s * WALTZ)] += 0.05; filter(c, WALTZ, 'band', 2300, 0.8);
  for (let i = 0; i < y.length; i++) { const s = i / WALTZ, on = smooth(0, 0.5, s) * smooth(seconds, seconds - 0.8, s); y[i] = clamp((y[i] + (w[i] ?? 0) * 0.018 + c[i] * 0.5) * on, -1, 1); }
  return { rate: WALTZ, data: y, start: 1.6, end: t };
}

// ---------------------------------------------------------------- things you can touch
const hush = (rate, seconds, seed, type, f, q, shape) => { const r = rng(seed), x = new Float32Array(Math.floor(rate * seconds)); for (let i = 0; i < x.length; i++) x[i] = r.pm(1); filter(x, rate, type, f, q); for (let i = 0; i < x.length; i++) x[i] *= shape(i / rate, i / x.length); return x; };
/** A lamp's little brass switch: over, and home. */
export function click(rate, seed) { const r = rng(seed), x = new Float32Array(Math.floor(rate * 0.12)); for (const [at, v] of [[0.002, 0.6], [0.002 + r.range(0.018, 0.026), 1]]) for (const [f, a, s] of [[1900, 0.5, 0.018], [3350, 0.6, 0.012], [5200, 0.35, 0.007], [620, 0.5, 0.02]]) ring(x, rate, at, f * (1 + r.pm(0.05)), v * a, s, 0.0002, r() * 6); return peak(x, 0.6); }
/** A breath across a flame. */
export function puff(rate, seed) { return peak(hush(rate, 0.42, seed, 'band', 620, 0.6, (t) => smooth(0, 0.03, t) * Math.exp(-t * 13)), 0.5); }
/** A match: the scratch, the catch, and the quiet after it. */
export function match(rate, seed) { const r = rng(seed), x = hush(rate, 0.95, seed, 'high', 2400, 0.7, (t) => (t < 0.16 ? smooth(0, 0.03, t) * (0.45 + 0.55 * Math.abs(Math.sin(t * 190))) * 0.6 : 1.0 * Math.exp(-(t - 0.16) * 9) * smooth(0.16, 0.19, t))), low = hush(rate, 0.95, seed + 1, 'low', 420, 0.7, (t) => smooth(0.16, 0.22, t) * Math.exp(-Math.max(0, t - 0.2) * 7) * 2.2); for (let i = 0; i < x.length; i++) x[i] += low[i]; void r; return peak(x, 0.5); }
export function tick(rate, seed) { const r = rng(seed), x = new Float32Array(Math.floor(rate * 0.06)); for (const [f, a, s] of [[4100, 0.6, 0.012], [6700, 0.4, 0.008], [2300, 0.4, 0.014]]) ring(x, rate, 0.001, f * (1 + r.pm(0.02)), a, s, 0.0002, r() * 6); return peak(x, 0.4); }
/** A wooden whistle, two notes, blown by somebody small. */
export function toot(rate, seed) { const r = rng(seed), n = Math.floor(rate * 0.95), x = new Float32Array(n), air = hush(rate, 0.95, seed, 'band', 1500, 1.2, () => 1); let p = 0; for (let i = 0; i < n; i++) { const t = i / rate, e = smooth(0, 0.03, t) * (1 - smooth(0.17, 0.23, t)) + smooth(0.30, 0.34, t) * (1 - smooth(0.72, 0.90, t)); p += (TAU * 1) / rate * (1 + 0.004 * Math.sin(TAU * 5.5 * t)); let v = 0; for (const f of [622, 784, 932]) v += Math.sin(p * f) + 0.22 * Math.sin(p * f * 2) + 0.08 * Math.sin(p * f * 3); x[i] = (v * 0.2 + air[i] * 0.55) * e; } void r; return peak(x, 0.55); }
export function chuff(rate, seed) { return peak(hush(rate, 0.16, seed, 'band', 1100, 0.7, (t) => smooth(0, 0.012, t) * Math.exp(-t * 34)), 0.5); }
export function paper(rate, seed) { const r = rng(seed), grit = Array.from({ length: 14 }, () => [r() * 0.3, r.range(0.4, 1), r.range(40, 160)]); return peak(hush(rate, 0.4, seed, 'high', 1900, 0.6, (t) => { let e = 0.12 * smooth(0, 0.05, t) * (1 - smooth(0.25, 0.4, t)); for (const [a, v, k] of grit) if (t > a) e += v * Math.exp(-(t - a) * k) * 0.5; return e; }), 0.42); }
/** A chessman set down on its felt. */
export function wood(rate, seed) { const r = rng(seed), x = new Float32Array(Math.floor(rate * 0.2)); for (const [f, a, s] of [[410, 0.8, 0.05], [870, 0.6, 0.035], [1490, 0.35, 0.022], [2600, 0.15, 0.012]]) ring(x, rate, 0.002, f * (1 + r.pm(0.06)), a, s, 0.0006, r() * 6); return peak(x, 0.6); }
export function cloth(rate, seed) { return peak(hush(rate, 0.7, seed, 'band', 950, 0.5, (t) => smooth(0, 0.14, t) * Math.exp(-Math.max(0, t - 0.14) * 7) * (0.8 + 0.2 * Math.sin(t * 47 + seed))), 0.35); }
/** Something small leaving a tablecloth, or coming back to it. */
export function lift(rate, seed) { const x = hush(rate, 0.26, seed, 'band', 1300, 0.6, (t) => 0.4 * smooth(0, 0.05, t) * Math.exp(-t * 16)), y = wood(rate, seed); for (let i = 0; i < y.length; i++) x[i] += y[i] * 0.28; return peak(x, 0.42); }
