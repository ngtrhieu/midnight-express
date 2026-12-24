// What you hear. Wheels keep time with the train, wood and glass answer its sway,
// and at the front of the car a gramophone is playing: go and stand by it, or walk away.
import { rng, clamp, mix, noise1 } from '../geo/rng.js';
import { BAYS } from '../carriage/plan.js';
import { AXLES } from '../world/ride.js';
const NEXT = [-12.65, -10.25, 10.25, 12.65], AHEAD = 0.3; // the neighbours' nearest wheels; seconds to plan for

export class Sound {
  /** `make` opens the audio device; it is only called once somebody asks to hear something. */
  constructor(world, horn, make = () => new (window.AudioContext ?? window.webkitAudioContext)()) { this.w = world; this.horn = horn; this.make = make; this.playing = true; this.pos = 0; this.long = 200; this.on = false; this.r = rng(1899); this.laid = 0; this.next = { glass: 5, creak: 3 }; this.was = 0; this.tick = 0; this.has = {}; }

  /** Call from a key press or a tap. Returns whether sound is now on. */
  toggle() {
    if (!this.c) { this.c = this.make(); this.build(); this.load(); document.addEventListener('visibilitychange', () => this.rest()); }
    this.on = !this.on; this.level(this.on ? 1 : 0, this.on ? 0.7 : 0.18); this.rest(); return this.on;
  }
  level(v, k) { const g = this.out.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, k); }
  /** The device sleeps when nobody is listening, and when the page is hidden, because the train stops too. */
  rest() { clearTimeout(this.sleep); if (this.on && !document.hidden) this.c.resume()?.catch?.(() => {}); else this.sleep = setTimeout(() => this.c.suspend()?.catch?.(() => {}), document.hidden ? 0 : 1100); }

  load() {
    const k = new Worker(new URL('./worker.js', import.meta.url), { type: 'module', name: String(this.c.sampleRate) }); k.onmessage = (e) => this.take(e.data); k.onerror = (e) => { console.warn('The sound could not be made.', e.message ?? ''); this.failed?.(); };
  }
  take({ name, rate, takes }) { this.has[name] = takes.map((ch) => { const b = this.c.createBuffer(ch.length, ch[0].length, rate); ch.forEach((d, i) => b.copyToChannel(d, i)); return b; }); this[`start_${name}`]?.(this.has[name][0]); }

  // ---- the desk
  gain(v, to) { const g = this.c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  eq(type, f, q, to) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; }
  spot(x, y, z, ref, roll, to) { const p = this.c.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z); p.connect(to); return p; }
  loop(buffer, to, at = 0) { const s = this.c.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(0, at); return s; }
  build() {
    const c = this.c, lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.knee.value = 8; lim.attack.value = 0.004; lim.release.value = 0.25; lim.connect(c.destination); this.out = this.gain(0, lim); const all = this.out;
    this.wet = this.gain(0.5); // the room, filled in when its echo arrives
    // Under the floor. On a viaduct there is no earth below: the bottom drops away and the arches answer.
    this.low = this.eq('lowpass', 120, 0.6, this.gain(0.42, all)); this.body = this.gain(0.0, all); this.roar = this.eq('bandpass', 260, 0.7, this.body);
    this.hollow = this.gain(0, all); const pipe = (s, fb, f) => { const d = c.createDelay(1), l = this.eq('lowpass', f, 0.5, d), g = this.gain(fb, l); d.delayTime.value = s; d.connect(g); d.connect(this.hollow); return l; };
    this.arch = this.gain(1); this.arch.connect(pipe(0.0113, 0.80, 700)); this.arch.connect(pipe(0.0171, 0.76, 520)); const gorge = this.gain(0.5); this.arch.connect(gorge); gorge.connect(pipe(0.21, 0.34, 900)); gorge.connect(pipe(0.34, 0.28, 650));
    this.humTap = this.gain(0.10, this.arch);
    const wheel = (z, v, f) => { const l = this.eq('lowpass', f, 0.5, this.spot(0, -0.6, z, 2.2, 0.8, all)), g = this.gain(v, l); const a = this.gain(0.55, this.arch); g.connect(a); return g; }; this.wheels = [wheel(-4.75, 0.62, 1500), wheel(4.75, 0.62, 1500), wheel(-11, 0.40, 420), wheel(11, 0.40, 420)];
    // Outside the glass, one ear at a time.
    this.gust = [-1, 1].map((s) => { const g = this.gain(0, this.spot(s * 2.1, 1.6, 0, 2, 0.6, all)), f = this.eq('bandpass', 500, 0.9, g); return { s, g, f }; }); this.hush = this.gain(0, all);
    // The gramophone. All of it leaves by the mouth of the horn: bright in front of it, duller behind, and thinner
    // with every step away, until at the far end it is mostly what the room gives back.
    const { p, d } = this.horn, mouth = this.spot(...p, 1.3, 0.75, all); mouth.panningModel = 'HRTF'; mouth.coneInnerAngle = 110; mouth.coneOuterAngle = 300; mouth.coneOuterGain = 0.42; if (mouth.orientationX) ['X', 'Y', 'Z'].forEach((k, i) => (mouth[`orientation${k}`].value = d[i])); else mouth.setOrientation(...d);
    this.song = this.gain(1); this.air = this.eq('lowpass', 3000, 0.3, mouth); this.echo = this.gain(0.2, this.wet); this.song.connect(this.air); this.song.connect(this.echo);
  }
  start_rumble(b) { this.loop(b, this.low); this.loop(b, this.roar, 4); this.loop(b, this.humTap, 7); }
  start_wind(b) { this.gust.forEach((g, i) => this.loop(b, g.f, i * 3.1)); this.loop(b, this.eq('lowpass', 900, 0.3, this.hush), 5); }
  start_room(b) { const v = this.c.createConvolver(); v.normalize = false; v.buffer = b; this.wet.connect(v); v.connect(this.out); }
  start_waltz(b) { this.long = b.duration; if (this.playing) this.needle(); }
  /** Put the needle down where it was lifted. The platter takes a moment to come up to speed. */
  needle() { const b = this.has.waltz?.[0]; if (!b || this.disc) return; const t = this.c.currentTime, s = this.c.createBufferSource(), g = this.gain(0, this.song); s.buffer = b; s.loop = true; s.connect(g); s.playbackRate.setValueAtTime(0.55, t); s.playbackRate.setTargetAtTime(1, t, 0.32); g.gain.setTargetAtTime(1.25, t + 0.05, 0.18); s.start(t, this.pos % b.duration); this.disc = { s, g }; }
  record(on) { this.playing = on; if (!this.c) return; if (on) return this.needle(); const k = this.disc, t = this.c.currentTime; this.disc = null; if (!k) return; k.s.playbackRate.cancelScheduledValues(t); k.s.playbackRate.setTargetAtTime(0.35, t, 0.5); k.g.gain.cancelScheduledValues(t); k.g.gain.setTargetAtTime(0, t, 0.22); k.s.stop(t + 1.6); }
  /** How far through the side the needle has got, 0 to 1. */
  progress() { return (this.pos % this.long) / this.long; }
  /** One touch, one sound, where it happened. */
  at(name, p, v, speed = 1) { if (this.on && this.has[name]) this.pop(name, this.c.currentTime, v, p, speed * this.r.range(0.96, 1.04)); }

  play(name, at, v, to, speed = 1) { const s = this.has[name]; if (!s) return; const n = this.c.createBufferSource(), g = this.gain(v, to); n.buffer = this.r.pick(s); n.playbackRate.value = speed; n.connect(g); n.onended = () => g.disconnect(); n.start(Math.max(at, this.c.currentTime)); return g; }
  /** One small sound at a place in the carriage, gone when it has faded. */
  pop(name, at, v, p, speed) { const q = this.spot(...p, 1.1, 1.1, this.out), g = this.play(name, at, v, q, speed); if (!g) return q.disconnect(); g.connect(this.wet); setTimeout(() => { q.disconnect(); }, 4000 + (at - this.c.currentTime) * 1000); }

  /** Once a frame, with the camera. */
  update(dt, cam, calm) {
    if (this.playing) this.pos += dt; if (!this.on || this.c.state !== 'running') return; const w = this.w, T = w.track, now = this.c.currentTime, r = this.r, v = w.speed / 20, far = w.ride.far;
    // Every wheel meets every joint, when the train really gets there. The front axles find it first.
    if (this.has.clack) {
      const end = far + w.speed * AHEAD; if (this.laid < far - 1 || this.laid > end) this.laid = far; const span = (list, bus) => list.forEach((z, i) => w.ride.marks(this.laid, end, z, (d, hard) => this.play('clack', now + (d - far) / w.speed, 0.8 * Math.min(1.7, hard) * r.range(0.88, 1.08), this.wheels[bus + (i > 1 ? 1 : 0)], r.range(0.95, 1.05) * (hard > 1.2 ? 0.86 : 1)))); span(AXLES, 0); span(NEXT, 2); this.laid = end;
    }
    // Strain: how hard the carriage is being tipped, and whether it has just changed its mind.
    const hit = w.ride.hit, lean = w.motion.roll / (calm ? 0.15 : 1), rate = dt > 0 ? (lean - this.was) / dt : 0, turn = Math.sign(rate) !== Math.sign(this.wr ?? 0) && Math.abs(lean) > 0.0015; this.was = lean; this.wr = rate; this.next.glass -= dt; this.next.creak -= dt;
    if (this.next.creak < 0 && turn) { this.next.creak = r.range(3.5, 11); this.pop('creak', now + 0.02, r.range(0.10, 0.26), [r.pick([-1.5, 1.5]), r.range(0.4, 2.3), r.range(-6, 6)], r.range(0.8, 1.15)); }
    if (this.next.glass < 0 && (hit > 1.2 || (hit > 0.8 && r() < 0.12))) { this.next.glass = hit > 1.2 ? r.range(0.05, 0.6) : r.range(1.5, 5); const x = r.pick([-1, 1]) * r.range(0.75, 1.3), z = r.pick(BAYS) + r.pm(0.25), g = Math.min(1, hit * 0.55) * r.range(0.05, 0.13); this.pop(r() < 0.68 ? 'glass' : 'china', now + r() * 0.06, g, [x, 0.85, z], r.range(0.9, 1.12)); }
    if ((this.tick += dt) < 0.05) return; this.tick = 0;
    // The slow things: where you are, and what the train is passing.
    const go = (p, x, k = 0.4) => p.setTargetAtTime(x, now, k), arch = T.bridge(w.s), snow = w.snow ?? 0.4, t = now * 0.21, L = this.c.listener, e = cam.matrixWorld.elements, seat = [cam.position.x, cam.position.y, cam.position.z, -e[8], -e[9], -e[10], e[4], e[5], e[6]];
    if (L.positionX) ['positionX', 'positionY', 'positionZ', 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].forEach((k, i) => go(L[k], seat[i], 0.09)); else { L.setPosition(...seat.slice(0, 3)); L.setOrientation(...seat.slice(3)); }
    const h = this.horn.p, away = Math.hypot(seat[0] - h[0], seat[1] - h[1], seat[2] - h[2]); go(this.air.frequency, 1350 + 4600 / (1 + (away / 2.6) ** 1.6), 0.15); go(this.echo.gain, 0.30 / (1 + 0.16 * away), 0.15);
    go(this.low.frequency, mix(125, 78, arch) * (0.8 + 0.2 * v)); go(this.body.gain, 0.085 * v * v * (1 - 0.45 * arch) * (1 + 0.25 * noise1(now * 0.9, 81))); go(this.hollow.gain, 0.42 * arch); go(this.hush.gain, 0.016 + 0.022 * snow);
    for (const { s, g, f } of this.gust) { const open = T.open(w.s, s), blow = clamp(0.45 + 0.42 * noise1(t, 90 + s) + 0.25 * noise1(t * 2.9, 95 + s)); go(g.gain, (0.05 + 0.17 * blow) * (0.45 + 0.55 * open) * (0.6 + 0.7 * snow) * (1 + 0.5 * arch)); go(f.frequency, 330 + 420 * blow + 140 * open); }
  }
}
