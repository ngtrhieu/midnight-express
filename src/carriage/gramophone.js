// The gramophone by the forward door, on a cabinet of records. All the music aboard comes out of this horn.
import { Vector3 } from 'three';
import { T, RX, RY, RZ, chain, spline } from '../geo/kit.js';
import { rng, mix, smooth, TAU } from '../geo/rng.js';
import { chunkOf, paperUV } from './plan.js';
import { panel, star, leaf } from './shell.js';
import { emit, kelvin } from './lamps.js';
import { ANCHORS } from './props.js';

/** Where the arm turns, how long it is, and how it is standing when nothing is playing. */
export const ARM = { x: 0, z: -0.150, L: 0.196, rest: 0.86, disc: [0, 0.020], from: 0.117, to: 0.052 };

export function gramophone(k) {
  const r = rng(1877), top = 0.76; k.chunk = chunkOf(-6);
  k.at(chain(T(1.30, 0, -6.0), RY(-Math.PI / 2)), () => { // faces the aisle; +X runs back towards the tables
    // The cabinet.
    k.mat('wood', [0.92, 0.86, 0.84]).grain(r).move(0, 0.41, 0, () => k.box(0.70, 0.64, 0.46, 0.007)); k.mat('wood', [0.66, 0.62, 0.62]).move(0, 0.05, 0, () => k.box(0.74, 0.1, 0.5, 0.008));
    k.mat('wood', [1.05, 1, 0.98]).grain(r).move(0, top - 0.014, 0.004, () => k.box(0.76, 0.028, 0.51, 0.009)); k.mat('brass', [1, 1, 1], 0.8).move(0, top - 0.032, 0.236, () => k.box(0.70, 0.004, 0.006, 0.0015));
    for (const s of [-1, 1]) { k.move(s * 0.17, 0, 0.231, () => { panel(k, r, -0.155, 0.13, 0.155, 0.70); k.mat('brass', [1, 1, 1], 0.85); k.at(chain(T(-s * 0.128, 0.44, 0.006), RX(Math.PI / 2)), () => k.lathe([[0.009, 0], [0.009, 0.003], [0.004, 0.007], [0.004, 0.014], [0.0095, 0.021], [0, 0.028]], 18, { bevel: 0.001 })); k.move(0, 0.42, 0.021, () => star(k, 0.034, 0.004, 8, 0.4)); }); }

    k.move(0, top, 0, () => k.thing('gramophone', () => {
      // The case: a stepped plinth, a panelled box, corner columns.
      k.mat('wood', [0.98, 0.92, 0.88]).grain(r).move(0, 0.010, 0, () => k.box(0.40, 0.020, 0.40, 0.006, { sub: 0.03 })); k.move(0, 0.027, 0, () => k.box(0.385, 0.014, 0.385, 0.005, { sub: 0.03 }));
      k.grain(r).move(0, 0.082, 0, () => k.box(0.355, 0.100, 0.355, 0.004, { sub: 0.03 })); k.move(0, 0.137, 0, () => k.box(0.378, 0.012, 0.378, 0.005, { sub: 0.03 })); k.mat('wood', [1.08, 1.02, 0.98]).grain(r).move(0, 0.1495, 0, () => k.box(0.392, 0.014, 0.392, 0.005, { sub: 0.03 }));
      for (const x of [-1, 1]) for (const z of [-1, 1]) k.mat('brass', [1, 1, 1], 0.8).move(x * 0.170, 0.034, z * 0.170, () => k.lathe([[0.013, 0], [0.013, 0.006], [0.008, 0.012], [0.0095, 0.05], [0.008, 0.086], [0.013, 0.092], [0.013, 0.098]], 20, { bevel: 0.0012 }));
      k.move(0, 0.082, 0.1805, () => { k.mat('brass', [1, 1, 1], 0.85).sweep([[-0.135, -0.034, 0], [0.135, -0.034, 0], [0.135, 0.034, 0], [-0.135, 0.034, 0]], [[0.003, 0], [0.002, 0.003], [-0.002, 0.003], [-0.003, 0]], { closed: true, sub: 0.03 }); star(k, 0.021, 0.004, 8, 0.42); for (const s of [-1, 1]) { k.at(chain(T(s * 0.036, 0, 0), RZ(-s * Math.PI / 2)), () => leaf(k, 0.011, 0.05, 0.004)); k.move(s * 0.106, 0, 0, () => star(k, 0.009, 0.003)); } });
      // Platter and record.
      const deck = 0.157; k.move(ARM.disc[0], deck, ARM.disc[1], () => {
        k.mat('brass', [1, 1, 1], 0.85).lathe([[0.135, 0], [0.137, 0.002], [0.135, 0.004]], 72, { bevel: 0.0008 });
        k.part('disc', [0, 1, 0], () => {
          k.mat('velvet', [0.8, 0.5, 0.5]).lathe([[0.129, 0.004], [0.131, 0.007], [0.130, 0.0115], [0, 0.0115]], 72, { bevel: 0.001, sub: 0.02 });
          const prof = [[0.1275, 0.0118], [0.1285, 0.0128], [0.1270, 0.0138]]; for (const R of [0.122, 0.106, 0.089, 0.073, 0.056]) prof.push([R + 0.0016, 0.0137], [R, 0.0132], [R - 0.0016, 0.0137]); prof.push([0.0445, 0.0135], [0.0430, 0.0137], [0, 0.0137]);
          k.mat('lacquer', [0.085, 0.080, 0.090]).lathe(prof, 96, { sub: 0.012 });
          const uv = paperUV('label'); k.mat('paper', [1, 0.62, 0.42]).grid(40, 5, (u, v) => { const t = u * TAU; return [v * 0.0415 * Math.cos(t), 0.0139, v * 0.0415 * Math.sin(t)]; }, { flip: true, normal: () => [0, 1, 0], uv: (u, v) => { const t = u * TAU; return uv(0.5 + 0.5 * v * Math.cos(t), 0.5 + 0.5 * v * Math.sin(t)); } });
          k.mat('gold').move(0, 0.0139, 0, () => k.torus(0.0412, 0.0005, 48, 5));
        });
        k.mat('brass').lathe([[0.0035, 0.012], [0.0034, 0.021], [0.0018, 0.0235], [0, 0.024]], 14);
      });
      // Tone arm: pivot, a swan-neck tube, and the sound box with its needle.
      k.move(ARM.x, deck, ARM.z, () => {
        k.mat('brass', [1, 1, 1], 0.9).lathe([[0.024, 0], [0.024, 0.004], [0.017, 0.010], [0.0145, 0.026], [0.018, 0.030]], 28, { bevel: 0.0016 });
        k.part('arm', [0, 1, 0], () => k.at(RY(ARM.rest - Math.PI / 2), () => { // built along +X
          const L = ARM.L; k.mat('brass', [1, 1, 1], 0.95).lathe([[0.0165, 0.030], [0.0165, 0.044], [0.0125, 0.052], [0, 0.0555]], 28, { bevel: 0.002 });
          k.tube(spline([[0.006, 0.043, 0], [0.050, 0.046, 0], [0.110, 0.0455, 0], [0.150, 0.043, 0], [0.176, 0.040, 0], [L - 0.004, 0.036, 0]], 8), (t) => mix(0.0098, 0.0062, t), 16);
          k.at(chain(T(L - 0.002, 0.0335, 0.0010), RX(Math.PI / 2)), () => { k.mat('silver', [1, 1, 1], 0.9).lathe([[0, -0.0065], [0.019, -0.0065], [0.0205, -0.0040], [0.0205, 0.0040], [0.0185, 0.0060], [0.0165, 0.0050], [0.0160, 0.0030], [0.009, 0.0020], [0.006, 0.0036], [0, 0.0040]], 36, { bevel: 0.0008 }); });
          k.mat('silver').tube([[L + 0.001, 0.0220, 0.005], [L + 0.002, 0.0200, 0.0035], [L + 0.0025, 0.0144, 0.002]], (t) => mix(0.0014, 0.0005, t), 7);
        }));
      });
      // Crank.
      k.at(chain(T(0.178, 0.085, 0.02), RZ(-Math.PI / 2)), () => { k.mat('brass', [1, 1, 1], 0.85).lathe([[0.016, 0], [0.016, 0.004], [0.009, 0.008], [0.0075, 0.018]], 22, { bevel: 0.001 }); k.part('crank', [0, 1, 0], () => { k.mat('brass', [1, 1, 1], 0.9).tube(spline([[0, 0.012, 0], [0, 0.044, 0], [0.006, 0.054, 0], [0.050, 0.060, 0], [0.066, 0.064, 0], [0.070, 0.072, 0]], 6), 0.0042, 10); k.mat('wood', [0.5, 0.42, 0.4]).move(0.070, 0.070, 0, () => k.lathe([[0.004, 0], [0.0075, 0.004], [0.0092, 0.018], [0.008, 0.032], [0.004, 0.037], [0, 0.038]], 18, { bevel: 0.001 })); }); });
      // The horn: a brass morning glory on a bracket behind, turned to look down the car.
      horn(k);
    }));
    // A small shaded light, so that somebody can read the labels.
    k.move(-0.285, top, -0.10, () => {
      k.mat('brass', [1, 1, 1], 0.85).lathe([[0.046, 0], [0.046, 0.004], [0.036, 0.010], [0.012, 0.018], [0.007, 0.034], [0.0095, 0.046], [0.0058, 0.060], [0.0058, 0.175], [0.010, 0.186], [0.021, 0.196], [0.023, 0.202]], 30, { bevel: 0.0016 }); for (let i = 0; i < 5; i++) k.at(chain(RY((i / 5) * TAU), T(0, 0.188, 0.016), RX(0.4)), () => leaf(k, 0.011, 0.034, 0.007));
      k.mat('globe', kelvin.warm).lathe([[0.019, 0.200], [0.036, 0.214], [0.045, 0.236], [0.043, 0.260], [0.033, 0.280], [0.030, 0.292], [0.036, 0.302]], 44, { sub: 0.006, soft: true, wobble: (a, t) => 1 + 0.03 * t * Math.cos(a * 8), uv: (a, l) => [a / TAU, l * 8] }); emit(k, 0, 0.246, 0, 0.040, kelvin.warm, 0.62, 'lamp');
    });
    // Records waiting their turn, leaning on the wall.
    for (let i = 0; i < 4; i++) k.at(chain(T(0.285 + i * 0.011, top, -0.03 - i * 0.006), RZ(-0.10 - 0.02 * i)), () => { k.mat('paper', [[0.62, 0.42, 0.30], [0.40, 0.50, 0.46], [0.66, 0.58, 0.42], [0.46, 0.36, 0.42]][i]); const m = k.cur, s0 = m.nv; k.move(0, 0.128, 0, () => k.box(0.0035, 0.256, 0.256, 0.001, { sub: 0.05 })); const uv = paperUV('blank')(0.5, 0.5); for (let j = s0; j < m.nv; j++) { m.uv[j * 2] = uv[0]; m.uv[j * 2 + 1] = uv[1]; } });
  });
}

function horn(k) {
  k.mat('brass', [1, 1, 1], 0.85).move(0, 0.1, -0.196, () => { k.box(0.05, 0.07, 0.012, 0.003); k.tube(spline([[0, 0, -0.004], [0, 0.05, -0.030], [0, 0.10, -0.034]], 8), 0.0095, 14); }); // the bracket, and the elbow's foot
  const c = spline([[0, 0.180, -0.230], [0, 0.270, -0.238], [0.004, 0.355, -0.214], [0.022, 0.432, -0.150], [0.054, 0.502, -0.066], [0.098, 0.572, 0.030]], 14).map((p) => new Vector3(...p)), n = c.length, tan = c.map((_, i) => c[Math.min(n - 1, i + 1)].clone().sub(c[Math.max(0, i - 1)]).normalize());
  let a = new Vector3(1, 0, 0); const F = tan.map((t) => { a = a.clone().addScaledVector(t, -a.dot(t)).normalize(); return [a, t.clone().cross(a)]; });
  const f = (off) => (u, v) => { // a slow swelling, then the bell, ten petals curling back at the lip
    const q = Math.min(n - 1.001, v * (n - 1)), i = Math.floor(q), s = q - i, w = u * TAU, open = smooth(0.62, 1, v), petal = Math.abs(Math.cos(w * 5)), R = (0.0125 + 0.026 * v * v + 0.205 * Math.pow(v, 6.5)) * (1 + 0.115 * open * open * (Math.pow(petal, 0.55) - 0.75)) + off, back = -0.034 * open ** 6 * (0.6 + 0.4 * petal);
    const C = c[i].clone().lerp(c[i + 1], s), A = F[i][0].clone().lerp(F[i + 1][0], s), B = F[i][1].clone().lerp(F[i + 1][1], s), t = tan[i].clone().lerp(tan[i + 1], s); return C.addScaledVector(A, Math.cos(w) * R).addScaledVector(B, Math.sin(w) * R).addScaledVector(t, back).toArray(); };
  const vs = Array.from({ length: 65 }, (_, i) => 1 - (1 - i / 64) ** 1.5), o = { vs, uv: (u, v) => [u * 0.9, v * 0.6] };
  k.mat('brass', [1, 0.98, 0.95], 0.92).grid(160, 64, f(0), { ...o, flip: false }); k.mat('brass', [1, 0.93, 0.84], 1).grid(160, 64, f(-0.0016), { ...o, flip: true });
  const lip = []; for (let i = 0; i < 160; i++) lip.push(f(-0.0006)(i / 160, 1)); k.mat('gold').tube(lip, 0.0024, 7, { closed: true });
  for (let i = 0; i < 10; i++) { const rib = []; for (let j = 0; j <= 26; j++) rib.push(f(0.0006)((i + 0.5) / 10, mix(0.40, 0.985, j / 26))); k.mat('brass', [1, 1, 1], 0.8).tube(rib, (t) => mix(0.0007, 0.0016, t), 5); }
  for (const v of [0.05, 0.36]) { const i = Math.floor(v * (n - 1)); const ring = []; for (let j = 0; j < 40; j++) ring.push(f(0.0012)(j / 40, v)); void i; k.mat('gold').tube(ring, 0.0019, 6, { closed: true }); }
  const e = k.M, dir = tan[n - 1].clone().transformDirection(e); ANCHORS.horn = { p: c[n - 1].clone().applyMatrix4(e).toArray(), d: dir.toArray() };
}
