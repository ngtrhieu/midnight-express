// Steam, smoke and snow: separate motes, each let go into the carriage's air and carried by nothing else.
// Once a wisp has left the cup, the rails can shake the cup as much as they like.
import * as THREE from 'three';
import { mix, noise1, rng, smooth } from '../geo/rng.js';
export const MOTES = 1500; const ROW = 12; // x y z age | vx vy vz life | size growth density kind

/** The room's air: slow eddies, divergence-free enough that threads fold instead of bunching. */
function eddy(x, y, z, t, o) {
  const a = 9.5, b = 21, q = t * 0.55, h = t * 1.1;
  o[0] = 0.020 * (Math.sin(a * y - q * 1.7 + 1.3 * Math.sin(a * 0.6 * z + q)) + 0.6 * Math.cos(a * z * 0.8 + q)) + 0.011 * Math.sin(b * y - h * 2.1 + b * 0.5 * z);
  o[1] = 0.010 * (Math.sin(a * x + q * 1.1) + Math.cos(a * z - q * 0.9)) + 0.005 * Math.sin(b * x + b * z + h);
  o[2] = 0.020 * (Math.cos(a * y - q * 1.5 + 1.1 * Math.sin(a * 0.7 * x - q)) + 0.6 * Math.sin(a * x * 0.8 - q)) + 0.011 * Math.cos(b * y - h * 1.9 + b * 0.5 * x);
}

export class Steam {
  constructor(cups) { this.r = rng(371); this.m = new Float32Array(MOTES * ROW); for (let i = 0; i < MOTES; i++) { this.m[i * ROW + 3] = 1; this.m[i * ROW + 7] = 1; } this.next = 0; this.t = 0; this.cups = cups.map((c, i) => ({ ...c, i, owed: 0, threads: [0, 1, 2].map((j) => ({ a: i * 2.1 + j * 2.09, owed: 0 })) })); this.sources = []; this.at = new Float32Array(MOTES * 4); this.how = new Float32Array(MOTES * 4); }
  emit(x, y, z, vx, vy, vz, life, size, grow, dense, kind) { const o = this.next * ROW, m = this.m; this.next = (this.next + 1) % MOTES; m[o] = x; m[o + 1] = y; m[o + 2] = z; m[o + 3] = 0; m[o + 4] = vx; m[o + 5] = vy; m[o + 6] = vz; m[o + 7] = life; m[o + 8] = size; m[o + 9] = grow; m[o + 10] = dense; m[o + 11] = kind; }
  /** Something that smokes for a while: a wick that was just pinched, say. `at` is asked where it is each time. */
  smoulder(at, seconds, rate = 34, dense = 1) { this.sources.push({ at, left: seconds, all: seconds, rate, dense, owed: 0, a: this.r() * 6 }); }
  /** One round breath of smoke. */
  puff(p, n = 16) { const r = this.r; for (let i = 0; i < n; i++) this.emit(p[0] + r.pm(0.002), p[1] + r() * 0.004, p[2] + r.pm(0.002), r.pm(0.03), r.range(0.10, 0.22), r.pm(0.03), r.range(0.7, 1.5), 0.004, r.range(0.016, 0.026), 0.55, 1); }

  /** `where(cup)` gives a cup's present place; `you` is a passenger walking through it. */
  update(dt, where, sway, you) {
    if (!(dt > 0)) return; const m = this.m, r = this.r, t = (this.t += dt), e = [0, 0, 0];
    for (const c of this.cups) {
      const p = where(c); if (!p) continue; const breath = 0.55 + 0.45 * noise1(t * 0.23 + c.i * 9.7, 51);
      // Two or three threads wander over the surface, and each comes and goes.
      for (const [j, h] of c.threads.entries()) { const on = smooth(-0.25, 0.45, noise1(t * 0.31 + c.i * 5.3 + j * 13.7, 52)) * breath; h.a += dt * (0.35 + 0.8 * noise1(t * 0.4 + j * 3 + c.i, 53)); h.owed += dt * 34; const q = c.R * (0.45 + 0.38 * noise1(t * 0.5 + j * 7 + c.i * 2, 54)); while (h.owed > 1) { h.owed--; if (on < 0.03) continue; const b = h.owed * dt * 0; this.emit(p[0] + q * Math.cos(h.a) + r.pm(0.0008) + b, p[1] + 0.001, p[2] + q * Math.sin(h.a) + r.pm(0.0008), 0, r.range(0.030, 0.040), 0, r.range(1.7, 2.7), 0.0042, r.range(0.0125, 0.0185), on * r.range(0.75, 1.1), 0); } }
      // And a breath of mist that never gets far from the tea.
      c.owed += dt * 7; while (c.owed > 1) { c.owed--; const a = r() * 6.283, q = c.R * Math.sqrt(r()) * 0.85; this.emit(p[0] + q * Math.cos(a), p[1] + 0.002, p[2] + q * Math.sin(a), 0, 0.02, 0, r.range(0.8, 1.5), 0.010, 0.014, 0.30 * breath, 0); }
    }
    this.sources = this.sources.filter((s) => { s.left -= dt; s.owed += dt * s.rate; const k = Math.max(0, s.left / s.all), p = s.at(); while (s.owed > 1) { s.owed--; if (p) this.emit(p[0] + r.pm(0.0006), p[1], p[2] + r.pm(0.0006), 0, 0.10, 0, r.range(1.8, 2.8), 0.0028, r.range(0.011, 0.016), k * s.dense * 1.5, 1); } return s.left > 0; });
    const drag = 1 - Math.exp(-dt * 5), A = this.at, W = this.how;
    for (let i = 0; i < MOTES; i++) {
      const o = i * ROW, q = i * 4, age = m[o + 3] + dt; m[o + 3] = age; const L = m[o + 7], u = age / L; if (u >= 1) { W[q + 1] = 0; W[q] = 0; continue; }
      eddy(m[o], m[o + 1], m[o + 2], t, e); const rise = mix(0.135, 0.045, u), k = smooth(0, 0.25, u); let vx = e[0] * (0.35 + 1.5 * k) + sway[0], vy = rise + e[1] * k, vz = e[2] * (0.35 + 1.5 * k) + sway[2];
      if (you) { const dx = m[o] - you.p[0], dz = m[o + 2] - you.p[2], d2 = dx * dx + dz * dz, g = Math.exp(-d2 * 1.6); vx += you.v[0] * 0.28 * g; vz += you.v[1] * 0.28 * g; }
      m[o + 4] += (vx - m[o + 4]) * drag; m[o + 5] += (vy - m[o + 5]) * drag; m[o + 6] += (vz - m[o + 6]) * drag; m[o] += m[o + 4] * dt; m[o + 1] += m[o + 5] * dt; m[o + 2] += m[o + 6] * dt;
      const size = m[o + 8] + m[o + 9] * Math.pow(u, 0.8), thin = m[o + 8] / size; A[q] = m[o]; A[q + 1] = m[o + 1]; A[q + 2] = m[o + 2]; A[q + 3] = (i * 0.6180339) % 1; W[q] = size; W[q + 1] = m[o + 10] * smooth(0, 0.05, u) * (1 - u) ** 1.3 * Math.pow(thin, 0.75); W[q + 2] = u; W[q + 3] = m[o + 11];
    }
  }
}

export const STEAM_V = /* glsl */`precision highp float; in vec3 position; in vec4 aP,aQ; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uCam,uMoonCol; uniform float uLampLevel,uMoonOn; uniform vec4 uAllL[LAMPS]; uniform vec4 uAllC[LAMPS]; out vec2 q; out vec3 vL; out vec4 vS; out float vZ;
void main(){ q=position.xy; vS=vec4(aP.w,aQ.y,aQ.z,aQ.w); if(aQ.y<.002){ gl_Position=vec4(2.,2.,2.,1.); return; } vec4 v=viewMatrix*vec4(aP.xyz,1.); vec3 f=uCam-aP.xyz; float far=length(f); f/=far;
  vL=vec3(0.); for(int i=0;i<LAMPS;i++){ vec3 d=uAllL[i].xyz-aP.xyz; float d2=dot(d,d); if(d2<4.) vL+=uAllC[i].rgb/(d2+.02)*(.40+1.5*pow(max(dot(normalize(d),-f),0.),3.)); } vL=min(vL*uLampLevel,vec3(7.))+uMoonOn*uMoonCol*.30; vS.y*=smoothstep(.06,.22,far);
  v.xy+=position.xy*aQ.x; vZ=-v.z; gl_Position=projectionMatrix*v; }`;
export const STEAM_F = /* glsl */`precision highp float; precision highp sampler2D; in vec2 q; in vec3 vL; in vec4 vS; in float vZ; uniform sampler2D tVelvet,tSoftZ; uniform vec4 uSoft; uniform vec2 uRes; layout(location=0) out vec4 o;
void main(){ float r2=dot(q,q); if(r2>1.) discard; float a=vS.x*6.2832+vS.z*.9; vec2 u=mat2(cos(a),sin(a),-sin(a),cos(a))*q; float n=texture(tVelvet,u*.05+vS.x*vec2(3.7,9.1)).b; float g=exp(-r2*3.6)-.027; float d=g*mix(1.,smoothstep(.25,.75,n)*1.5,.55*vS.z+.15);
  float z=texture(tSoftZ,gl_FragCoord.xy/uRes).r; if(z<.5){ float e=uSoft.x*uSoft.y/(uSoft.y-z*2.*(uSoft.y-uSoft.x)); d*=clamp((e-vZ)/.018+.25,0.,1.); }
  float smoke=step(.5,vS.w); d*=vS.y*mix(.21,.27,smoke); vec3 c=mix(vL,vec3(dot(vL,vec3(.3,.6,.1))),.45)*mix(1.,.62,smoke); o=vec4(c*d*.62,d*.5); }`;

/** The snow inside the globe, waiting for somebody to shake it. */
export class Flurry {
  constructor(globe) { const r = rng(24); this.g = globe; this.n = 170; this.at = new Float32Array(this.n * 4); this.f = Array.from({ length: this.n }, () => ({ p: [r.pm(0.03), -0.03, r.pm(0.03)], v: [0, 0, 0], s: r.range(0.6, 1.3), a: r() * 6, on: 0 })); this.stir = 0; this.was = null; this.r = r; }
  shake(k = 1) { this.stir = Math.min(1.6, this.stir + k); }
  /** `X` is the globe's present place as a quaternion and a centre. */
  update(dt, X, t) {
    if (!(dt > 0)) return; const c = X.c, R = this.g.R * 0.93, down = new THREE.Vector3(0, -1, 0).applyQuaternion(X.q.clone().invert()), v = this.was ? [0, 1, 2].map((i) => (c[i] - this.was[i]) / dt) : [0, 0, 0]; this.was = [...c]; const sp = Math.hypot(...v); if (sp > 0.35 && sp < 6) this.stir = Math.min(1.6, this.stir + dt * sp * 1.6); this.stir *= Math.exp(-dt * 0.55);
    this.f.forEach((f, i) => { const k = this.stir, w = (j) => noise1(t * 0.9 + i * 1.7, 60 + j), sw = [-f.p[2], 0, f.p[0]]; if (k > 0.25 && f.on < 1) f.on = Math.min(1, f.on + dt * 4 * this.r()); const g = 0.011 * f.s; for (let j = 0; j < 3; j++) { const D = [down.x, down.y, down.z][j]; const want = D * g + k * (w(j) * 0.09 + sw[j] * 2.6) - D * k * 0.018; f.v[j] += (want - f.v[j]) * (1 - Math.exp(-dt * 3)); f.p[j] += f.v[j] * dt; }
      let l = Math.hypot(...f.p); if (l > R) { for (let j = 0; j < 3; j++) f.p[j] *= R / l; } const low = f.p[0] * down.x + f.p[1] * down.y + f.p[2] * down.z; if (low > R * 0.40) { const q = low - R * 0.40; f.p[0] -= down.x * q; f.p[1] -= down.y * q; f.p[2] -= down.z * q; if (k < 0.12) f.on = Math.max(0, f.on - dt * 1.2); }
      const P = new THREE.Vector3(...f.p).applyQuaternion(X.q); this.at.set([P.x + c[0], P.y + c[1], P.z + c[2], f.on * f.s], i * 4); });
  }
}
export const FLURRY_V = /* glsl */`precision highp float; in vec4 aP; uniform mat4 viewMatrix,projectionMatrix; uniform float uPx,uLampLevel,uMoonOn; uniform vec3 uMoonCol; uniform vec4 uAllL[LAMPS]; uniform vec4 uAllC[LAMPS]; out vec3 vC; out float vZ; void main(){ vec4 v=viewMatrix*vec4(aP.xyz,1.); vZ=-v.z; vec3 c=vec3(0.); for(int i=0;i<LAMPS;i++){ vec3 d=uAllL[i].xyz-aP.xyz; float d2=dot(d,d); if(d2<3.) c+=uAllC[i].rgb/(d2+.03); } c=min(c*uLampLevel*.55,vec3(4.))+uMoonOn*uMoonCol*.4+.01; float s=uPx*.0011*aP.w/max(-v.z,.05); vC=c*min(1.,s); gl_Position=aP.w<.02?vec4(2.,2.,2.,1.):projectionMatrix*v; gl_PointSize=clamp(s,1.,14.); }`;
export const FLURRY_F = `precision highp float; precision highp sampler2D; in vec3 vC; in float vZ; uniform sampler2D tSoftZ; uniform vec4 uSoft; uniform vec2 uRes; layout(location=0) out vec4 o; void main(){ float z=texture(tSoftZ,gl_FragCoord.xy/uRes).r; if(z<.5&&uSoft.x*uSoft.y/(uSoft.y-z*2.*(uSoft.y-uSoft.x))<vZ) discard; vec2 q=gl_PointCoord*2.-1.; float a=smoothstep(1.,.35,dot(q,q)); o=vec4(vC*a,a*.85); }`;
