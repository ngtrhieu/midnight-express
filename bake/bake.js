// The light baker: a small WebGPU path tracer that walks light through the carriage.
// For every vertex and lightmap texel it gathers three separate layers:
//   A  the electric lamps (colour + dominant direction)   B  the candles   C  sky through left/right windows
// They stay separate so that candles can flicker and the forest can dim the windows at run time. For the lamps it
// also notes how much came from each of the nearest twelve, so that any one of them can be switched off by itself.
import { buildCarriage, UNBAKED } from '../src/carriage/index.js';
import { chunkOf } from '../src/carriage/plan.js';
import { surfaceNormal } from '../src/geo/kit.js';
import { nearLamps, NEAR } from '../src/carriage/lamps.js';
import { encodeLight } from '../src/render/lightfile.js';
import { LIGHT_SCALE } from '../src/render/lightscale.js';

const q = new URLSearchParams(location.search), SPP = Number(q.get('spp')) || 256;
const say = (s) => { document.getElementById('log').textContent += s + '\n'; console.log(s); };

// What each material gives back to the room: its average colour as light sees it.
const ALBEDO = {
  wood: [0.27, 0.105, 0.05], velvet: [0.025, 0.115, 0.07], curtain: [0.025, 0.105, 0.075], brass: [0.6, 0.4, 0.17], gold: [0.7, 0.5, 0.2], silver: [0.6, 0.58, 0.55], cloth: [0.8, 0.765, 0.69], linen: [0.82, 0.79, 0.72],
  carpet: [0.2, 0.035, 0.035], parquet: [0.2, 0.09, 0.045], ceiling: [0.05, 0.05, 0.085], leather: [0.5, 0.5, 0.5], paper: [0.72, 0.65, 0.5], fabric: [0.6, 0.6, 0.6], plaid: [0.3, 0.2, 0.15], inlay: [0.4, 0.24, 0.11],
  porcelain: [0.8, 0.79, 0.75], shade: [0.75, 0.6, 0.42], shadeglass: [0.5, 0.45, 0.35], thread: [0.55, 0.38, 0.14], stainedDoor: [0.2, 0.2, 0.2], marble: [0.7, 0.68, 0.64], blocker: [0.05, 0.05, 0.06], cake: [0.85, 0.8, 0.75], plush: [0.7, 0.7, 0.7], snow: [0.85, 0.87, 0.9], wax: [0.8, 0.7, 0.55], petal: [0.8, 0.75, 0.7],
};
const NO_BLOCK = new Set(['pane', 'stained', 'glass', 'globeglass', 'etched', 'bulb', 'starlight', 'globe', 'moonglobe', 'wine', 'glassbead', 'crystal', 'card']); // cards move about, so they must not leave shadows

function buildBVH(tb, n) { // tb: per-triangle bounds, 6 floats
  const idx = new Uint32Array(n), nodes = new Float32Array(2 * n * 8), U = new Uint32Array(nodes.buffer); for (let i = 0; i < n; i++) idx[i] = i;
  const BINS = 16, cnt = new Uint32Array(BINS), bb = new Float32Array(BINS * 6), rA = new Float32Array(BINS), rC = new Uint32Array(BINS); let used = 1; const stack = [[0, 0, n]];
  const area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x < 0 ? 0 : x * y + y * z + z * x; }, t6 = new Float32Array(6);
  const reset = (b, o) => { b[o] = b[o + 1] = b[o + 2] = Infinity; b[o + 3] = b[o + 4] = b[o + 5] = -Infinity; }, grow = (b, o, s, p) => { for (let k = 0; k < 3; k++) { if (s[p + k] < b[o + k]) b[o + k] = s[p + k]; if (s[p + 3 + k] > b[o + 3 + k]) b[o + 3 + k] = s[p + 3 + k]; } };
  while (stack.length) {
    const [ni, s, e] = stack.pop(), o = ni * 8; let x0 = Infinity, y0 = x0, z0 = x0, x1 = -x0, y1 = x1, z1 = x1, c0 = Infinity, c1 = c0, c2 = c0, d0 = -c0, d1 = d0, d2 = d0;
    for (let i = s; i < e; i++) { const p = idx[i] * 6, a = tb[p], b = tb[p + 1], c = tb[p + 2], d = tb[p + 3], f = tb[p + 4], g = tb[p + 5]; if (a < x0) x0 = a; if (b < y0) y0 = b; if (c < z0) z0 = c; if (d > x1) x1 = d; if (f > y1) y1 = f; if (g > z1) z1 = g; const u = a + d, v = b + f, w = c + g; if (u < c0) c0 = u; if (u > d0) d0 = u; if (v < c1) c1 = v; if (v > d1) d1 = v; if (w < c2) c2 = w; if (w > d2) d2 = w; }
    nodes[o] = x0; nodes[o + 1] = y0; nodes[o + 2] = z0; nodes[o + 4] = x1; nodes[o + 5] = y1; nodes[o + 6] = z1; const N = e - s, ex = [d0 - c0, d1 - c1, d2 - c2], ax = ex[0] > ex[1] ? (ex[0] > ex[2] ? 0 : 2) : ex[1] > ex[2] ? 1 : 2, lo = [c0, c1, c2][ax];
    if (N <= 3 || ex[ax] <= 0) { if (N > 200) say('big leaf ' + N); U[o + 3] = s; U[o + 7] = N; continue; }
    const k = (BINS * 0.9999) / ex[ax]; cnt.fill(0); for (let i = 0; i < BINS; i++) reset(bb, i * 6); for (let i = s; i < e; i++) { const p = idx[i] * 6, b = ((tb[p + ax] + tb[p + 3 + ax] - lo) * k) | 0; cnt[b]++; grow(bb, b * 6, tb, p); }
    reset(t6, 0); let c = 0; for (let i = BINS - 1; i > 0; i--) { grow(t6, 0, bb, i * 6); c += cnt[i]; rA[i] = area(t6, 0); rC[i] = c; } reset(t6, 0); c = 0; let best = Infinity, bi = 0; for (let i = 0; i < BINS - 1; i++) { grow(t6, 0, bb, i * 6); c += cnt[i]; if (!c || !rC[i + 1]) continue; const cost = area(t6, 0) * c + rA[i + 1] * rC[i + 1]; if (cost < best) { best = cost; bi = i; } }
    let i = s, j = e - 1; while (i <= j) { const p = idx[i] * 6; if ((((tb[p + ax] + tb[p + 3 + ax] - lo) * k) | 0) <= bi) i++; else { const t = idx[i]; idx[i] = idx[j]; idx[j--] = t; } } if (i === s || i === e) i = (s + e) >> 1;
    U[o + 3] = used; U[o + 7] = 0; stack.push([used, s, i], [used + 1, i, e]); used += 2;
  }
  return { nodes: nodes.slice(0, used * 8), idx };
}

const WGSL = /* wgsl */`
struct Node { mn: vec3f, a: u32, mx: vec3f, n: u32 }
struct Light { p: vec3f, r: f32, c: vec3f, kind: f32, shade: vec4f, glow: vec3f, w: f32 }
struct Params { first: u32, count: u32, seed: u32, spp: u32, nl: u32, a: u32, b: u32, c: u32 }
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> tris: array<vec4f>;
@group(0) @binding(2) var<storage, read> lights: array<Light>;
@group(0) @binding(3) var<storage, read> pts: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> acc: array<vec4f>;
@group(0) @binding(5) var<uniform> P: Params;
@group(0) @binding(6) var<storage, read> near: array<u32>;
@group(0) @binding(7) var<storage, read_write> shares: array<f32>;
var<private> mine: array<f32, 12>;
var<private> rs: vec2u;
fn rnd() -> f32 { // pcg2d
  rs = rs * 1664525u + 1013904223u; rs.x += rs.y * 1664525u; rs.y += rs.x * 1664525u; rs ^= rs >> vec2u(16u); rs.x += rs.y * 1664525u; rs.y += rs.x * 1664525u; rs ^= rs >> vec2u(16u);
  return f32(rs.x >> 8u) / 16777216.0; }
var<private> stack: array<u32, 48>;
struct Hit { t: f32, tri: u32, back: bool }
fn slab(n: Node, o: vec3f, inv: vec3f, tm: f32) -> f32 { let a = (n.mn - o) * inv; let b = (n.mx - o) * inv; let lo = min(a, b); let hi = max(a, b); let t0 = max(max(lo.x, lo.y), max(lo.z, 0.0)); let t1 = min(min(hi.x, hi.y), min(hi.z, tm)); return select(1e30, t0, t0 <= t1); }
fn trace(o: vec3f, d: vec3f, tmax: f32, any: bool) -> Hit {
  let inv = 1.0 / (d + vec3f(1e-9)); var h = Hit(tmax, 0xffffffffu, false); var sp = 0u; var ni = 0u;
  loop {
    let n = nodes[ni];
    if (n.n > 0u) {
      for (var i = n.a; i < n.a + n.n; i++) { let v0 = tris[i * 3u]; let e1 = tris[i * 3u + 1u].xyz; let e2 = tris[i * 3u + 2u].xyz; let pv = cross(d, e2); let det = dot(e1, pv); if (abs(det) < 1e-14) { continue; } let f = 1.0 / det; let tv = o - v0.xyz; let u = dot(tv, pv) * f; if (u < 0.0 || u > 1.0) { continue; } let qv = cross(tv, e1); let v = dot(d, qv) * f; if (v < 0.0 || u + v > 1.0) { continue; } let t = dot(e2, qv) * f; if (t > 1e-5 && t < h.t) { h.t = t; h.tri = i; h.back = det < 0.0; if (any) { return h; } } }
      if (sp == 0u) { break; } sp--; ni = stack[sp]; continue; }
    let l = n.a; let tl = slab(nodes[l], o, inv, h.t); let tr = slab(nodes[l + 1u], o, inv, h.t);
    if (tl > 1e29 && tr > 1e29) { if (sp == 0u) { break; } sp--; ni = stack[sp]; continue; }
    if (tr > 1e29) { ni = l; } else if (tl > 1e29) { ni = l + 1u; } else if (tl < tr) { ni = l; stack[sp] = l + 1u; sp++; } else { ni = l + 1u; stack[sp] = l; sp++; }
  }
  return h; }
fn basis(n: vec3f) -> mat3x3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
struct Dir { e: vec3f, d: vec3f, i: u32 }
// One light sample from a group (0 lamps, 1 candles), chosen in proportion to its unshadowed reach.
fn direct(p: vec3f, n: vec3f, g: f32) -> Dir {
  var tot = 0.0; var pick = 0u; var pw = 0.0;
  for (var i = 0u; i < P.nl; i++) { let l = lights[i]; if ((l.kind == 1.0) != (g == 1.0)) { continue; } let v = l.p - p; let d2 = dot(v, v) + 0.004; let w = l.w / d2 * (0.15 + max(0.0, dot(n, v) / sqrt(d2) + 0.25)); if (w <= 0.0) { continue; } tot += w; if (rnd() * tot < w) { pick = i; pw = w; } }
  if (pw <= 0.0) { return Dir(vec3f(0.0), vec3f(0.0), 0u); }
  let l = lights[pick]; var W = tot / pw; var q: vec3f; var E: vec3f; var lim: f32;
  if (l.shade.y > 0.0 && rnd() < 0.5) { // the glowing shade
    W *= 2.0; let t = rnd(); let a = rnd() * 6.2831853; let r = mix(l.shade.y, l.shade.w, t) * 1.035; let y = mix(l.shade.x, l.shade.z, t); let sl = vec2f(l.shade.z - l.shade.x, l.shade.y - l.shade.w); let nl = normalize(vec3f(cos(a) * sl.x, sl.y, sin(a) * sl.x));
    q = l.p + vec3f(cos(a) * r, y, sin(a) * r); let v = q - p; let d2 = dot(v, v); let d = v / sqrt(d2); let A = 6.2831853 * r * length(sl); E = l.glow * max(0.0, dot(n, d)) * max(0.0, -dot(nl, d)) * A / (3.14159265 * max(d2, 0.0004)); lim = sqrt(d2) - 0.002;
  } else { if (l.shade.y > 0.0) { W *= 2.0; }
    let c = l.p - p; let dl = length(c); let b = basis(c / dl); let a = rnd() * 6.2831853; let r = sqrt(rnd()) * l.r; q = l.p + (b[0] * cos(a) + b[1] * sin(a)) * r; let v = q - p; let d2 = dot(v, v); E = l.c * max(0.0, dot(n, v) / sqrt(d2)) / max(d2, l.r * l.r); lim = sqrt(d2) - l.r * 1.05; }
  if (E.x + E.y + E.z <= 0.0 || lim <= 0.0) { return Dir(vec3f(0.0), vec3f(0.0), 0u); }
  let d = normalize(q - p); let h = trace(p + n * 0.0008 + d * 0.0006, d, lim, true); if (h.tri != 0xffffffffu) { return Dir(vec3f(0.0), vec3f(0.0), 0u); }
  return Dir(min(E * W, vec3f(60.0)), d, pick); }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.3, 0.6, 0.1)); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= P.count) { return; } let k = P.first + id.x; rs = vec2u(k * 7919u + P.seed * 26699u, P.seed * 104729u + k); rnd();
  let P0 = pts[k * 2u].xyz; let N0 = pts[k * 2u + 1u].xyz; var A = vec3f(0.0); var D = vec3f(0.0); var B = vec3f(0.0); var C = vec2f(0.0); var bad = 0.0; let chunk = u32(pts[k * 2u].w) * 12u;
  for (var s = 0u; s < P.spp; s++) {
    var p = P0; var n = N0; var th = vec3f(1.0); var d0 = vec3f(0.0); var ind = vec3f(0.0);
    for (var b = 0u; b < 6u; b++) {
      let a = direct(p, n, 0.0); let c = direct(p, n, 1.0); B += th * c.e;
      if (b == 0u) { A += a.e; D += a.d * lum(a.e); } else { ind += th * a.e; }
      let got = lum(th * a.e); if (got > 0.0) { for (var j = 0u; j < 12u; j++) { if (near[chunk + j] == a.i) { mine[j] += got; } } }
      let u = rnd(); let f = rnd() * 6.2831853; let q = sqrt(u); let d = normalize(basis(n) * vec3f(q * cos(f), q * sin(f), sqrt(1.0 - u))); if (b == 0u) { d0 = d; }
      let h = trace(p + n * 0.0008, d, 100.0, false);
      if (h.tri == 0xffffffffu) { let sky = lum(th) * select(0.5, mix(0.65, 1.0, d.y), d.y > 0.0); if (d.x < 0.0) { C.x += sky; } else { C.y += sky; } break; }
      if (b == 0u && h.back && h.t < 0.03) { bad += 1.0; }
      let e1 = tris[h.tri * 3u + 1u].xyz; let e2 = tris[h.tri * 3u + 2u].xyz; let al = unpack4x8unorm(bitcast<u32>(tris[h.tri * 3u].w)).xyz; th *= al * al; p += n * 0.0008 + d * h.t; n = normalize(cross(e1, e2)); if (dot(n, d) > 0.0) { n = -n; }
      if (max(th.x, max(th.y, th.z)) < 0.002) { break; }
    }
    A += ind; D += d0 * lum(ind);
  }
  acc[k * 3u] += vec4f(A, bad); acc[k * 3u + 1u] += vec4f(D, C.x); acc[k * 3u + 2u] += vec4f(B, C.y);
  for (var j = 0u; j < 12u; j++) { shares[k * 12u + j] += mine[j]; } }`;



async function main() {
  const t0 = performance.now(), car = buildCarriage(); let nt = 0; for (const m of car.meshes) if (!NO_BLOCK.has(m.material)) nt += m.idx.length / 3;
  const T = new Float32Array(nt * 12), TU = new Uint32Array(T.buffer), tb = new Float32Array(nt * 6); let t = 0;
  for (const m of car.meshes) { if (NO_BLOCK.has(m.material)) continue; const al = ALBEDO[m.material] ?? [0.8, 0.8, 0.8], P = m.pos, N = m.nrm;
    for (let i = 0; i < m.idx.length; i += 3, t++) { let a = m.idx[i], b = m.idx[i + 1], c = m.idx[i + 2]; const e = (p, q, k) => P[p * 3 + k] - P[q * 3 + k], u = [e(b, a, 0), e(b, a, 1), e(b, a, 2)], v = [e(c, a, 0), e(c, a, 1), e(c, a, 2)], g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const flip = g[0] * (N[a * 3] + N[b * 3] + N[c * 3]) + g[1] * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + g[2] * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]) < 0;
      const o = t * 12; for (let k = 0; k < 3; k++) { T[o + k] = P[a * 3 + k]; T[o + 4 + k] = flip ? v[k] : u[k]; T[o + 8 + k] = flip ? u[k] : v[k]; tb[t * 6 + k] = Math.min(P[a * 3 + k], P[b * 3 + k], P[c * 3 + k]); tb[t * 6 + 3 + k] = Math.max(P[a * 3 + k], P[b * 3 + k], P[c * 3 + k]); }
      let w = 0; for (let k = 0; k < 3; k++) { const s = Math.min(1, al[k] * (m.col[a * 4 + k] + m.col[b * 4 + k] + m.col[c * 4 + k]) / 765); w |= Math.round(Math.sqrt(s) * 255) << (8 * k); } TU[o + 3] = w >>> 0; } }
  say(`${nt} triangles, geometry ${(performance.now() - t0) | 0} ms`); const bvh = buildBVH(tb, nt); const TT = new Float32Array(nt * 12); for (let i = 0; i < nt; i++) TT.set(T.subarray(bvh.idx[i] * 12, bvh.idx[i] * 12 + 12), i * 12); say(`bvh ${bvh.nodes.length / 8} nodes, ${(performance.now() - t0) | 0} ms`);

  // Everything that wants light: vertices first, then lightmap texels.
  const baked = car.meshes.filter((m) => !UNBAKED.has(m.material) && !m.lm), nv = baked.reduce((s, m) => s + m.count, 0), nx = car.charts.reduce((s, c) => s + c.w * c.h, 0), np = nv + nx, pts = new Float32Array(np * 8); let k = 0;
  for (const m of baked) for (let i = 0; i < m.count; i++, k++) { pts[k * 8 + 3] = m.chunk; for (let j = 0; j < 3; j++) { pts[k * 8 + j] = m.pos[i * 3 + j]; pts[k * 8 + 4 + j] = m.nrm[i * 3 + j]; } }
  for (const c of car.charts) { const M = c.M.elements, N = c.N.elements; for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++, k++) { const u = i / (c.w - 1), v = j / (c.h - 1), p = c.f(u, v), n = c.normal ? c.normal(u, v) : surfaceNormal(c.f, u, v, 1e-3, c.sgn); pts[k * 8 + 3] = chunkOf(M[14]); for (let a = 0; a < 3; a++) { pts[k * 8 + a] = M[a] * p[0] + M[a + 4] * p[1] + M[a + 8] * p[2] + M[a + 12]; pts[k * 8 + 4 + a] = N[a] * n[0] + N[a + 4] * n[1] + N[a + 8] * n[2]; } } }
  say(`${nv} vertices + ${nx} texels to light`);

  const L = new Float32Array(car.lights.length * 16); car.lights.forEach((l, i) => { const cd = l.group === 'candle', s = cd ? LIGHT_SCALE.candle : LIGHT_SCALE.bulb, c = l.color.map((x) => x * l.watts * s), g = l.shade ? l.color.map((x, j) => x * l.watts * LIGHT_SCALE.glow * l.shade.tint[j] ** 1.5) : [0, 0, 0]; L.set([...l.p, l.r, ...c, cd ? 1 : 0, ...(l.shade ? [l.shade.y0, l.shade.r0, l.shade.y1, l.shade.r1] : [0, 0, 0, 0]), ...g, c[0] + c[1] + g[0] * 0.02], i * 16); });

  const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), lim = { maxStorageBufferBindingSize: ad.limits.maxStorageBufferBindingSize, maxBufferSize: ad.limits.maxBufferSize }, dev = await ad.requestDevice({ requiredLimits: lim }); dev.onuncapturederror = (e) => say('GPU ' + e.error.message);
  const buf = (data, usage) => { const b = dev.createBuffer({ size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST }); dev.queue.writeBuffer(b, 0, data); return b; }, ST = GPUBufferUsage.STORAGE;
  const near = new Uint32Array(7 * NEAR).fill(9999); for (let c = 0; c < 7; c++) near.set(nearLamps(car.lights, c), c * NEAR);
  const acc = dev.createBuffer({ size: np * 48, usage: ST | GPUBufferUsage.COPY_SRC }), shares = dev.createBuffer({ size: np * 48, usage: ST | GPUBufferUsage.COPY_SRC }), par = dev.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const mod = dev.createShaderModule({ code: WGSL }); for (const m of (await mod.getCompilationInfo()).messages) say(`${m.type} ${m.lineNum}: ${m.message}`);
  const pipe = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } }), bind = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [buf(bvh.nodes, ST), buf(TT, ST), buf(L, ST), buf(pts, ST), acc, par, buf(near, ST), shares].map((b, i) => ({ binding: i, resource: { buffer: b } })) });
  const PER = 4, CH = 1 << 18; let t1 = performance.now();
  for (let s = 0; s < SPP; s += PER) { for (let f = 0; f < np; f += CH) { const n = Math.min(CH, np - f); dev.queue.writeBuffer(par, 0, new Uint32Array([f, n, s + 1, PER, car.lights.length, 0, 0, 0])); const e = dev.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipe); p.setBindGroup(0, bind); p.dispatchWorkgroups(Math.ceil(n / 64)); p.end(); dev.queue.submit([e.finish()]); } await dev.queue.onSubmittedWorkDone(); if (s % 64 === 0) say(`${s + PER}/${SPP} samples, ${((performance.now() - t1) / 1000).toFixed(1)} s`); }
  const back = async (from) => { const rd = dev.createBuffer({ size: np * 48, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = dev.createCommandEncoder(); e.copyBufferToBuffer(from, 0, rd, 0, np * 48); dev.queue.submit([e.finish()]); await rd.mapAsync(GPUMapMode.READ); const R = new Float32Array(rd.getMappedRange()).slice(); rd.destroy(); for (let i = 0; i < R.length; i++) R[i] /= SPP; return R; }, R = await back(acc), Q = await back(shares); // twelve numbers a point in each

  // Points buried inside something borrow their neighbours' light.
  const bad = new Uint8Array(np); for (let i = 0; i < np; i++) bad[i] = R[i * 12 + 3] > 0.45 ? 1 : 0; let nb = bad.reduce((a, b) => a + b, 0); say(`${nb} buried points`);
  const W = new Float32Array(np * 12), V = new Float32Array(np * 12), wt = new Float32Array(np); const pull = (a, b) => { if (bad[a] && !bad[b]) { for (let c = 0; c < 12; c++) { W[a * 12 + c] += R[b * 12 + c]; V[a * 12 + c] += Q[b * 12 + c]; } wt[a]++; } };
  for (let it = 0; it < 6; it++) { W.fill(0); V.fill(0); wt.fill(0); let o = 0; for (const m of baked) { for (let i = 0; i < m.idx.length; i += 3) for (const [x, y] of [[0, 1], [1, 2], [2, 0], [1, 0], [2, 1], [0, 2]]) pull(o + m.idx[i + x], o + m.idx[i + y]); o += m.count; } for (const c of car.charts) { for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) { const a = o + j * c.w + i; if (!bad[a]) continue; if (i) pull(a, a - 1); if (i < c.w - 1) pull(a, a + 1); if (j) pull(a, a - c.w); if (j < c.h - 1) pull(a, a + c.w); } o += c.w * c.h; } for (let i = 0; i < np; i++) if (bad[i] && wt[i] > 0) { for (let c = 0; c < 12; c++) { R[i * 12 + c] = W[i * 12 + c] / wt[i]; Q[i * 12 + c] = V[i * 12 + c] / wt[i]; } bad[i] = 0; } }
  // A gentle despeckle for the lightmaps.
  for (const R1 of [R, Q, Q]) { let o = nv; for (const c of car.charts) { const src = R1.slice(o * 12, (o + c.w * c.h) * 12); for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) { let w = 0; const a = new Float64Array(12); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const X = i + x, Y = j + y; if (X < 0 || Y < 0 || X >= c.w || Y >= c.h) continue; const g = (x ? 0.5 : 1) * (y ? 0.5 : 1), s = (Y * c.w + X) * 12; w += g; for (let m = 0; m < 12; m++) a[m] += src[s + m] * g; } for (let m = 0; m < 12; m++) R1[(o + j * c.w + i) * 12 + m] = a[m] / w; } o += c.w * c.h; } }
  const blob = await encodeLight(R, Q, np, nv); say(`encoded ${(blob.size / 1e6).toFixed(1)} MB`);
  const res = await fetch('../assets/light.bin', { method: 'PUT', body: blob }); say(res.ok ? `saved, ${((performance.now() - t0) / 1000).toFixed(0)} s in all` : 'SAVE FAILED ' + res.status); window.done = true;
}
main().catch((e) => { say('FAILED ' + e.stack); window.done = true; });
