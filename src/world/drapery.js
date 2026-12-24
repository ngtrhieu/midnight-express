// Curtains that hang. Each one is a small sheet of heavy velvet: pinned at its rings, drawn in at the tie,
// free at the hem. Only the way it strays from rest is worked out, with the equation of a hanging chain,
// so a blow at the rail runs down the cloth and leaves at the bottom, as it should.
import { clamp, noise1 } from '../geo/rng.js';
export const COLS = 7, ROWS = 12, CELL = COLS; // threads across, points down; one more row holds the tassel
const G = 9.81, H = 1 / 150;

export class Drapery {
  constructor(drapes) {
    this.n = drapes.length; this.w = COLS * this.n; this.h = ROWS + 1; this.data = new Float32Array(this.w * this.h * 4); this.t = 0; this.left = 0;
    this.list = drapes.map((d, i) => { const N = COLS * ROWS, L = d.top - d.hem; return { ...d, zc: d.z, i, L, ds: L / (ROWS - 1), tieRow: ((d.top - d.tie) / L) * (ROWS - 1), x: new Float32Array(N), z: new Float32Array(N), vx: new Float32Array(N), vz: new Float32Array(N), cord: [0, 0, 0, 0, 0, 0, 0, 0] }; });
  }
  /** A hand, or a shoulder: `x` into the room, `z` along the car, in metres a second. */
  push(i, y, u, x, z) { const c = this.list[i], r = ((c.top - y) / c.L) * (ROWS - 1); for (let a = 0; a < COLS; a++) for (let b = 1; b < ROWS; b++) { const k = Math.exp(-(((b - r) / 2.2) ** 2) - (((a / (COLS - 1) - u) / 0.42) ** 2)); c.vx[b * COLS + a] += x * k; c.vz[b * COLS + a] += z * k; } c.cord[2] += x * 1.5; c.cord[3] += z * 1.5; }

  /** `ax`, `az`: the steady push of curves and sway; `walk`: where a passenger is brushing by, and how fast. */
  update(dt, ride, ax, az, walk) {
    if (!(dt > 0)) return; const K = ride.kick, k = ride.k; this.left = Math.min(0.06, this.left + dt); const steps = Math.floor(this.left / H); this.left -= steps * H;
    for (const c of this.list) {
      const s = c.side; for (let b = 1; b < ROWS; b++) { const f = b / (ROWS - 1); for (let a = 0; a < COLS; a++) { const n = b * COLS + a, own = 0.75 + 0.5 * noise1(c.i * 3.7 + a * 0.6, 5); c.vx[n] += s * K.x * 1.9 * f * own * k + K.y * 0.10 * f * noise1(ride.t * 3 + a + c.i * 5, 6) * k; c.vz[n] -= K.z * 1.9 * f * own * k; } }
      c.cord[2] += s * K.x * 2.4 * k; c.cord[3] -= K.z * 2.4 * k;
      const near = walk && Math.abs(walk.z - c.zc) < 1.6 ? walk.v * Math.exp(-(((walk.z - c.zc) / 0.7) ** 2)) : 0;
      for (let q = 0; q < steps; q++) this.step(c, H, s * ax * 0.75 * k, -az * 0.75 * k, near * k);
      this.write(c);
    }
    this.t += dt;
  }
  step(c, h, fx, fz, gust) {
    const { x, z, vx, vz, ds, L } = c, t = this.t, last = ROWS - 1;
    for (let b = 1; b < ROWS; b++) {
      const s = b * ds, T1 = (G * (L - s + ds / 2) + 0.35) / (ds * ds), T2 = b < last ? (G * (L - s - ds / 2) + 0.35) / (ds * ds) : 0, f = b / last, tie = Math.exp(-(((b - c.tieRow) / 0.8) ** 2)) * 95;
      for (let a = 0; a < COLS; a++) {
        const n = b * COLS + a, up = n - COLS, dn = b < last ? n + COLS : n, l = a ? n - 1 : n, r = a < COLS - 1 ? n + 1 : n;
        const air = 0.11 * noise1(t * 0.55 + c.i * 7.1 + a * 0.35 - b * 0.22, 21), sigh = 0.07 * noise1(t * 0.8 + c.i * 4.3 + a * 0.5 - b * 0.3, 22), away = x[n] < -0.012 ? -(x[n] + 0.012) * 900 : 0; // the wall is just behind
        vx[n] += h * (T1 * (x[up] - x[n]) + T2 * (x[dn] - x[n]) + 34 * (x[l] + x[r] - 2 * x[n]) - tie * x[n] + away + fx + air * f + gust * 0.22 * f + 3.5 * (vx[l] + vx[r] - 2 * vx[n]) + 1.2 * (vx[up] + vx[dn] - 2 * vx[n]) - 1.15 * vx[n]);
        vz[n] += h * (T1 * (z[up] - z[n]) + T2 * (z[dn] - z[n]) + 90 * (z[l] + z[r] - 2 * z[n]) - tie * 1.5 * z[n] + fz + sigh * f + 5 * (vz[l] + vz[r] - 2 * vz[n]) + 1.2 * (vz[up] + vz[dn] - 2 * vz[n]) - 1.3 * vz[n]);
      }
    }
    for (let n = COLS; n < x.length; n++) { x[n] += h * vx[n]; z[n] += h * vz[n]; }
    // The tassel on its cord: one pendulum, and its skirt a beat behind.
    const o = c.cord, w = 88, m = Math.round(c.tieRow) * COLS + 1, px = x[m] * 3, pz = z[m] * 3; for (const j of [0, 1]) { const p = j ? pz : px, F = j ? fz : fx; o[2 + j] += h * (-w * (o[j] - p) - 1.1 * o[2 + j] + F * 5 + 1.2 * noise1(t * 0.9 + c.i * 3 + j * 9, 23)); o[j] += h * o[2 + j]; o[6 + j] += h * (-210 * (o[4 + j] - o[j]) - 5 * o[6 + j]); o[4 + j] += h * o[6 + j]; }
  }
  write(c) {
    const D = this.data, W = this.w, soft = (v, m) => m * Math.tanh(v / m); for (let b = 0; b < ROWS; b++) for (let a = 0; a < COLS; a++) { const n = b * COLS + a, o = (b * W + c.i * CELL + a) * 4; D[o] = soft(c.x[n], 0.13) * -c.side; D[o + 1] = soft(c.z[n], 0.10); D[o + 2] = clamp(c.vx[n], -1, 1) * -c.side; D[o + 3] = clamp(c.vz[n], -1, 1); }
    const o = (ROWS * W + c.i * CELL) * 4, q = c.cord; D[o] = soft(q[0], 0.5) * -c.side; D[o + 1] = soft(q[1], 0.5); D[o + 2] = soft(q[4], 0.6) * -c.side; D[o + 3] = soft(q[5], 0.6);
  }
}

/** The vertex shader's half: where each thread has got to. */
export const DRAPE = /* glsl */`in uvec4 aDrape; uniform highp sampler2D tDrape;
vec4 cloth(int id, float u, float v){ float x=clamp(u,0.,1.)*${(COLS - 1).toFixed(1)}, y=clamp(v,0.,1.)*${(ROWS - 1).toFixed(1)}; int i=min(int(x),${COLS - 2}), j=min(int(y),${ROWS - 2}); float fx=x-float(i), f=y-float(j); fx=fx*fx*(3.-2.*fx)*.5+fx*.5; vec4 w=vec4((1.-f)*(1.-f)*(1.-f),3.*f*f*f-6.*f*f+4.,-3.*f*f*f+3.*f*f+3.*f+1.,f*f*f)/6.; vec4 r=vec4(0.);
  for(int k=0;k<4;k++){ int q=j+k-1; int c=clamp(q,0,${ROWS - 1}); vec4 a=mix(texelFetch(tDrape,ivec2(id*${CELL}+i,c),0),texelFetch(tDrape,ivec2(id*${CELL}+i+1,c),0),fx); if(q<0) a=-mix(texelFetch(tDrape,ivec2(id*${CELL}+i,1),0),texelFetch(tDrape,ivec2(id*${CELL}+i+1,1),0),fx); if(q>${ROWS - 1}) a=2.*a-mix(texelFetch(tDrape,ivec2(id*${CELL}+i,${ROWS - 2}),0),texelFetch(tDrape,ivec2(id*${CELL}+i+1,${ROWS - 2}),0),fx); r+=w[k]*a; } return r; }
void drape(inout vec3 p, inout vec3 n){ int id=int(aDrape.x); if(id==0) return; vec3 q=vec3(aDrape.yzw)/65535.;
  if(id>100){ id-=101; vec4 t=texelFetch(tDrape,ivec2(id*${CELL},${ROWS}),0); vec4 c=cloth(id,.6,.69); float l=q.y*.2; vec2 a=mix(t.xy,t.zw,smoothstep(.45,1.,q.y)); p.xz+=c.xy*(1.-.4*q.y)+a*l; p.y+=dot(a,a)*l*.5; n=normalize(n-vec3(0.,dot(n.xz,-a),0.)); return; }
  id-=1; vec4 d=cloth(id,q.x,q.y); const float e=.05; vec2 dv=(cloth(id,q.x,min(q.y+e,1.)).xy-cloth(id,q.x,max(q.y-e,0.)).xy)/((min(q.y+e,1.)-max(q.y-e,0.))*-1.257), du=(cloth(id,min(q.x+.09,1.),q.y).xy-cloth(id,max(q.x-.09,0.),q.y).xy)/(min(q.x+.09,1.)-max(q.x-.09,0.))/.26;
  p.xz+=d.xy-d.zw*q.z*.035; p.y+=dot(dv,dv)*.25*q.y; float s=sign(n.z)*0.+1.; n=normalize(n-vec3(0.,dot(n.xz,dv),du.x*n.x*.6*s)); }`;
