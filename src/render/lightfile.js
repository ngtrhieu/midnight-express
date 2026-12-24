// The baked light travels as delta-coded byte planes inside gzip.
// Per point: lamp luminance (12-bit log), two chroma ratios, dominant direction, candle and sky layers (log),
// then the share of the lamplight that each of the nearest twelve lamps brings (cube root: small shares are what is left when a big lamp goes out).
// Shares change slowly, so each one holds its last value until it is clearly wrong: that keeps the file small.
const LO = -14, STOPS = 22;
const enc = (x, n) => Math.max(0, Math.min(n, Math.round(((Math.log2(Math.max(x, 1e-9)) - LO) / STOPS) * n)));
const FINE = 62, COARSE = 16; // steps for the tablecloths, which are looked at closely, and for everything else
const PLANES = [['Y', 4095], ['r', 127], ['b', 127], ['dx', 63], ['dy', 63], ['dz', 63], ['B', 1023], ['L', 511], ['R', 511], ...Array.from({ length: 12 }, (_, i) => ['s' + i, FINE])];

export async function encodeLight(R, S, np, nv) {
  const planes = PLANES.map(() => new Uint16Array(np)), held = new Uint8Array(12);
  for (let i = 0; i < np; i++) {
    const o = i * 12, r = R[o], g = R[o + 1], b = R[o + 2], Y = 0.3 * r + 0.6 * g + 0.1 * b, B = R[o + 8] * 0.6 + R[o + 9] * 0.4;
    planes[0][i] = enc(Y, 4095); planes[1][i] = Math.min(127, Math.round((r / (Y + 1e-9)) * 0.4 * 127)); planes[2][i] = Math.min(127, Math.round((b / (Y + 1e-9)) * 0.7 * 127));
    for (let k = 0; k < 3; k++) planes[3 + k][i] = Math.max(0, Math.min(63, Math.round((R[o + 4 + k] / (Y + 1e-9)) * 31 + 31)));
    planes[6][i] = enc(B, 1023); planes[7][i] = enc(R[o + 7], 511); planes[8][i] = enc(R[o + 11], 511);
    for (let k = 0; k < 12; k++) { const n = i < nv ? COARSE : FINE, s = planes[0][i] < (i < nv ? 1500 : 900) ? 0 : Math.min(n, Math.cbrt(S[o + k] / (Y + 1e-9)) * n); if (Math.abs(s - held[k]) > (i < nv ? 1 : 1.2)) held[k] = Math.round(s); planes[9 + k][i] = held[k]; }
  }
  const out = new Uint8Array(8 + np * PLANES.length * 2); new DataView(out.buffer).setUint32(0, np, true); new DataView(out.buffer).setUint32(4, nv, true); let w = 8;
  for (const p of planes) { let prev = 0; for (let i = 0; i < np; i++) { let d = p[i] - prev; prev = p[i]; d = d < 0 ? -d * 2 - 1 : d * 2; out[w + i] = d & 255; out[w + np + i] = d >> 8; } w += np * 2; }
  return new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
}

/** Returns GPU-ready arrays: A = half4 (lamp rgb, candle), D = byte4 (direction), C = byte4 (sqrt sky left, right), S = byte12 (cube root of each near lamp's share). */
export async function decodeLight(buffer) {
  const raw = new Uint8Array(await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const v = new DataView(raw.buffer), np = v.getUint32(0, true), nv = v.getUint32(4, true); let w = 8;
  const planes = PLANES.map(() => { const p = new Uint16Array(np); let c = 0; for (let i = 0; i < np; i++) { const d = raw[w + i] | (raw[w + np + i] << 8); c += d & 1 ? -((d + 1) >> 1) : d >> 1; p[i] = c; } w += np * 2; return p; });
  const table = (n) => Float32Array.from({ length: n + 1 }, (_, i) => (i === 0 ? 0 : 2 ** ((i / n) * STOPS + LO))), tY = table(4095), tB = table(1023), tS = table(511);
  const A = new Uint16Array(np * 4), D = new Uint8Array(np * 4), C = new Uint8Array(np * 4), S = new Uint8Array(np * 12);
  for (let i = 0; i < np; i++) {
    const Y = tY[planes[0][i]], r = (planes[1][i] / 127 / 0.4) * Y, b = (planes[2][i] / 127 / 0.7) * Y, g = Math.max(0, (Y - 0.3 * r - 0.1 * b) / 0.6);
    A[i * 4] = half(r); A[i * 4 + 1] = half(g); A[i * 4 + 2] = half(b); A[i * 4 + 3] = half(tB[planes[6][i]]);
    for (let k = 0; k < 3; k++) D[i * 4 + k] = Math.round((planes[3 + k][i] / 62) * 255); D[i * 4 + 3] = 255;
    C[i * 4] = Math.min(255, Math.round(Math.sqrt(tS[planes[7][i]]) * 255)); C[i * 4 + 1] = Math.min(255, Math.round(Math.sqrt(tS[planes[8][i]]) * 255)); C[i * 4 + 3] = 255;
    for (let k = 0; k < 12; k++) S[i * 12 + k] = Math.round((planes[9 + k][i] / (i < nv ? COARSE : FINE)) * 255);
  }
  return { np, nv, A, D, C, S };
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
function half(x) { f32[0] = x; const b = u32[0], e = ((b >> 23) & 255) - 112; if (e <= 0) return e < -10 ? 0 : ((b & 0x7fffff) | 0x800000) >> (14 - e); return e >= 31 ? 0x7bff : (e << 10) | ((b >> 13) & 1023); }
