// The world beyond the glass. The carriage is the origin; everything here is carried past it.
import * as THREE from 'three';
import { Ride } from './ride.js';
import { Track, LAKE } from './track.js';
import { SKY_F } from './sky.js';
import { Terrain } from './terrain.js';
import { Forest } from './trees.js';
import { Structures } from './structures.js';
import { Train } from './train.js';
import { Air, MIST } from './air.js';
import { clamp, mix, smooth, noise1 } from '../geo/rng.js';

export class World {
  constructor(renderer, tex, { size = 4096 } = {}) {
    const U = (v) => ({ value: v }), az = 0.25, el = 0.43; this.r = renderer; this.moon = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); this.track = new Track(); this.s = 0; this.speed = 20; this.W2C = new THREE.Matrix4(); this.C2W = new THREE.Matrix4(); this.cruise = 20; this.ride = new Ride();
    const u = (this.U = { uEye: U(new THREE.Vector3()), uMoonW: U(this.moon), uMoonE: U(new THREE.Vector3(0.185, 0.245, 0.370)), uAmb: U(new THREE.Vector3(0.0135, 0.0235, 0.0440)), uTime: U(0), uAurora: U(1), uVeil: U(0.4), uW2C: U(this.W2C), uC2W: U(this.C2W), uV2W: U(new THREE.Matrix4()), uSkyM: U(new THREE.Matrix4()), tDither: U(tex.dither), uFrame: U(0), uCabin: U(Array.from({ length: 12 }, () => new THREE.Vector4(0, -9999, 0, 0))), uTrain: U(new THREE.Vector4()), uTrainDir: U(new THREE.Vector3()), uGlow: U(1), uLoco: U(new THREE.Vector3()), uPixE: U(1000), uCamC: U(new THREE.Vector3()), uSnowOff: U(new THREE.Vector3()), uSnowVel: U(new THREE.Vector3()), uSnowAmt: U(0.5), uShutS: U(0.02), uMoonSh: U(1) });
    this.scene = new THREE.Scene(); this.parts = new THREE.Scene(); this.gobo = new THREE.Scene(); for (const s of [this.scene, this.parts, this.gobo]) s.matrixWorldAutoUpdate = false;
    this.terrain = new Terrain(renderer, this.track, this.moon, u, size); this.forest = new Forest(renderer, this.track, this.terrain, u); this.terrain.meshes(this.scene); this.forest.meshes(this.scene, this.gobo); this.structures = new Structures(this.track, this.terrain, u, this.scene); this.train = new Train(u, this.scene); this.air = new Air(u, this.parts);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const sky = new THREE.Mesh(q, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: u, depthWrite: false, depthFunc: THREE.LessEqualDepth, vertexShader: 'in vec3 position; out vec2 q; void main(){ q=position.xy; gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: SKY_F })); sky.frustumCulled = false; sky.renderOrder = 10; this.scene.add(sky);
    this.mistGLSL = MIST; this.mistUniforms = { mH: u.tH, mMap: u.tMap, mNoise: u.tNoise, uC2W: u.uC2W, mMoonW: u.uMoonW, mMoonE: u.uMoonE, mAmb: u.uAmb, mTime: u.uTime, mAmt: U(1), mAur: u.uAurora };
    // How much moon reaches the line, all the way round.
    const n = (this.shN = 2048); this.shade = new Float32Array(n); for (let i = 0; i < n; i++) { const p = this.track.at((i / n) * this.track.length); this.shade[i] = 0; void p; } this.readShade(); this.sm = { moon: 1, L: 0.5, R: 0.5 }; this.sway = { a: new THREE.Vector3(), v: new THREE.Vector3() };
  }
  readShade() { // march the coarse height field towards the moon from each point of the line
    const n = this.shN, m = this.moon; for (let i = 0; i < n; i++) { const p = this.track.at((i / n) * this.track.length); let s = 1, y = p.y + 2.5; for (let t = 12; t < 2600; t *= 1.09) { const x = p.x + m.x * t, z = p.z + m.z * t, c = y + m.y * t - this.terrain.height(x, z); s = Math.min(s, 0.5 + c / (t * 0.05 + 2)); if (s < 0) break; } this.shade[i] = smooth(0, 1, s); }
  }
  moonAt(s) { const q = (this.track.wrap(s) / this.track.length) * this.shN, i = Math.floor(q), f = q - i; return mix(this.shade[i % this.shN], this.shade[(i + 1) % this.shN], f); }
  /** What a passenger would see from here: used to choose shots. */
  view(s) { const o = (d) => [this.track.open(s + d, 1), this.track.open(s + d, -1)], a = this.track.at(s), side = this.moon.x * -a.tz + this.moon.z * a.tx; return { right: Math.min(o(0)[0], o(120)[0]), left: Math.min(o(0)[1], o(120)[1]), bridge: this.track.bridge(s), moonSide: side, moon: this.moonAt(s), curve: this.track.curvature(s), f: this.track.wrap(s) / this.track.length }; }

  update(dt, time) {
    this.speed += (this.cruise - this.speed) * (1 - Math.exp(-dt * 0.3)); this.s = this.track.wrap(this.s + this.speed * dt); this.ride.update(dt, this.speed, this.calm ? 0.12 : 1); const s = this.s, T = this.track, u = this.U; u.uTime.value = time;
    // The bogies find every joint in the rail, a little differently each time.
    const k = s * 0.085, r = (f, q) => noise1(k * f, q) * 0.62 + noise1(k * f * 2.7, q + 9) * 0.28 + noise1(k * f * 7.1, q + 21) * 0.10, curve = T.curvature(s); const calm = this.calm ? 0.15 : 1, roll = (r(1, 11) * 0.0052 + curve * 3.2) * calm, pitch = r(0.8, 12) * 0.0016 * calm, yaw = r(0.7, 13) * 0.0022 * calm, hx = r(1.1, 14) * 0.010 * calm, hy = r(1.9, 15) * 0.0055 * calm; this.lean = roll; this.motion = { roll, pitch, yaw, hx, hy, curve, k };
    const f = this.train.frame(T, s, new THREE.Matrix4()); const sw = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch + this.ride.out.pitch, yaw, roll + this.ride.out.roll)).setPosition(hx + this.ride.out.x, hy + this.ride.out.y, 0); this.C2W.multiplyMatrices(f, sw); this.W2C.copy(this.C2W).invert(); this.basis = { x: new THREE.Vector3().setFromMatrixColumn(this.C2W, 0), y: new THREE.Vector3().setFromMatrixColumn(this.C2W, 1), z: new THREE.Vector3().setFromMatrixColumn(this.C2W, 2) };
    const o = new THREE.Vector3().setFromMatrixPosition(f); u.uTrain.value.set(o.x, o.y, o.z, 1); u.uTrainDir.value.copy(this.basis.z).negate().setY(0).normalize(); this.train.update(T, s, this.W2C);
    this.sm.moon = this.moonAt(s); u.uMoonSh.value = this.sm.moon; u.uAurora.value = 0.95 + 0.30 * noise1(time * 0.021, 5); u.uVeil.value = 0.42 + 0.34 * noise1(time * 0.008, 6); this.mistUniforms.mAmt.value = 0.62 + 0.34 * noise1(time * 0.011, 7);
    const eye = new THREE.Vector3(...(this.camC ?? [0, 1.4, 0])).applyMatrix4(this.C2W); this.wind = { x: 1.1 + 0.6 * noise1(time * 0.07, 3), z: 0.7 + 0.6 * noise1(time * 0.06, 4) }; const snow = (this.snow = clamp(0.42 + 0.42 * noise1(time * 0.018, 8), 0.08, 0.9)); this.air.update(time, dt, this.speed, T, s, this.train.locoAt, this.wind, this.structures.smoke, eye, this.basis, snow); u.uShutS.value = 0.011;
  }
  /** Light arriving at the carriage from outside, for the interior shaders. */
  light(I) {
    const b = this.basis, m = this.moon, v = this.view(this.s), md = I.uMoonDir.value.set(m.dot(b.x), m.dot(b.y), m.dot(b.z)).normalize(); const vis = this.sm.moon; I.uMoonOn.value = vis; I.uMoonCol.value.copy(this.U.uMoonE.value).multiplyScalar(1.9 * vis);
    const k = 1 - Math.exp(-0.02 * 1.2); this.sm.L = mix(this.sm.L, v.left, k); this.sm.R = mix(this.sm.R, v.right, k); const au = this.U.uAurora.value, sky = (open, x, out) => { const north = 0.38 + 0.62 * smooth(-0.75, 0.55, -(x * v.moonSide)), snow = 0.35 + 0.65 * vis; out.set(0.021 * snow + 0.006 * au * north, 0.034 * snow + 0.030 * au * north, 0.058 * snow + 0.024 * au * north).multiplyScalar(0.45 + 0.75 * open); }; sky(this.sm.R, 1, I.uSkyR.value); sky(this.sm.L, -1, I.uSkyL.value); I.uGlassL.value.copy(I.uSkyL.value); I.uGlassR.value.copy(I.uSkyR.value);
  }
  render(r, cam) {
    const u = this.U, eye = u.uEye.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(this.C2W); u.uCamC.value.setFromMatrixPosition(cam.matrixWorld); u.uFrame.value = (u.uFrame.value + 1) % 1024; u.uPixE.value = cam.projectionMatrix.elements[5] * (this.height ?? 900) * 0.5; const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.W2C); u.uSkyM.value.copy(VP).invert(); u.uV2W.value.multiplyMatrices(this.C2W, cam.matrixWorld); const fr = new THREE.Frustum().setFromProjectionMatrix(VP);
    this.terrain.update(eye, fr); this.structures.update(this.W2C, eye, this.s, this.track); r.render(this.scene, cam);
  }
  /** Gather trees once per frame, before the moon and the camera both need them. */
  gather(cam) { const VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).multiply(this.W2C), eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld).applyMatrix4(this.C2W); this.U.uEye.value.copy(eye); this.forest.update(eye, new THREE.Frustum().setFromProjectionMatrix(VP), this.moon); }
  renderParticles(r, cam) { r.render(this.parts, cam); }
  renderGobo(r, cam) { r.render(this.gobo, cam); }
}
export { LAKE };
