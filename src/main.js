// Boot: build the carriage, light it, lay the line, then travel.
import * as THREE from 'three';
import { buildCarriage } from './carriage/index.js';
import { forge } from './render/forge.js';
import { decodeLight } from './render/lightfile.js';
import { Interior } from './render/interior.js';
import { Pipeline, bakeProbes } from './render/pipeline.js';
import { World } from './world/index.js';
import { Director } from './camera/director.js';
import { Passenger } from './camera/passenger.js';

const $ = (id) => document.getElementById(id), Q = new URLSearchParams(location.search), breathe = () => new Promise((r) => setTimeout(r, 20));
const say = async (text, k) => { $('status').textContent = text; $('bar').style.width = `${k * 100}%`; await breathe(); };
const fail = (text) => { $('title').className = 'failed'; $('title').style.transition = 'none'; $('status').textContent = text; };

async function boot() {
  const canvas = $('view'), gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return fail('This journey needs WebGL 2. Try a recent version of Chrome, Edge, Firefox or Safari.');
  const renderer = new THREE.WebGLRenderer({ canvas, context: gl, antialias: false }); renderer.autoClear = false; renderer.info.autoReset = false; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.debug.checkShaderErrors = Q.has('debug'); for (const e of ['EXT_color_buffer_float', 'OES_texture_float_linear', 'EXT_color_buffer_half_float']) gl.getExtension(e);
  const light = fetch('assets/light.bin').then((r) => { if (!r.ok) throw new Error('The baked light is missing.'); return r.arrayBuffer(); }); const T = [performance.now()], mark = () => T.push(performance.now());
  await say('Weaving the carpets', 0.08); const tex = await forge(renderer); mark(); await say('Laying the tables', 0.3); const car = buildCarriage(); mark(); await say('Lighting the lamps', 0.46); const interior = new Interior(renderer, car, await decodeLight(await light), tex); mark(); await say('Raising the mountains', 0.6); const world = new World(renderer, tex, { size: Number(Q.get('terrain')) || 4096 }); mark(); await say('Polishing the brass', 0.86);
  const pipe = new Pipeline(renderer); pipe.bind(interior, world, tex); bakeProbes(renderer, interior); mark(); await say('All aboard', 1);
  const cam = new THREE.PerspectiveCamera(50, 1, 0.03, 40), camE = new THREE.PerspectiveCamera(50, 1, 0.8, 9000); const calmly = matchMedia('(prefers-reduced-motion:reduce)').matches; const S = { time: 40, focus: 2, aperture: 0.004, exposure: 1, fade: 0, dark: 0 };
  const app = (window.app = { THREE, renderer, interior, world, pipe, cam, camE, S, T, car });
  const size = () => { const d = Math.min(devicePixelRatio, 1.5) * (app.scale ?? 1), w = Math.max(320, Math.round(innerWidth * d)), h = Math.max(200, Math.round(innerHeight * d)); renderer.setPixelRatio(1); renderer.setSize(w, h, false); pipe.resize(w, h); world.height = h; cam.aspect = innerWidth / innerHeight; }; app.size = size; size(); addEventListener('resize', size);
  app.frame = (dt) => { S.time += dt; world.camC = cam.position.toArray(); world.update(dt, S.time); world.light(interior.U); interior.U.uTime.value = S.time; interior.animate(S.time); interior.swing(dt, S.time, world.motion.curve * (calmly ? 0 : 1)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); camE.fov = cam.fov; camE.aspect = cam.aspect; camE.updateProjectionMatrix(); camE.position.copy(cam.position); camE.quaternion.copy(cam.quaternion); camE.updateMatrixWorld(); world.gather(camE); renderer.info.reset(); pipe.render(cam, camE, { dt, time: S.time, focus: S.focus, aperture: S.aperture, exposure: S.exposure, fade: S.fade, dark: S.dark }); };
  app.pose = (o) => { cam.position.set(...o.p); cam.up.set(0, 1, 0); cam.lookAt(...o.q); cam.rotateZ(o.roll ?? 0); cam.fov = cam.aspect < 1 ? Math.min(82, o.fov * (1.15 + 0.35 * (1 - cam.aspect))) : o.fov; S.focus = o.focus; S.aperture = o.aperture; };
  app.look = (p, q, fov = 50, focus) => { app.pose({ p, q, fov, focus: focus ?? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), aperture: S.aperture }); };
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; world.calm = calm;
  const director = (app.director = new Director(world, pipe, calm)), hint = $('hint'); let wake = 0, lamps = 1, dim = false, last = 0, pose, exploring = false, hintAt = 0;
  const tell = (text, ms) => { clearTimeout(hintAt); hint.textContent = text; hint.classList.add('on'); hintAt = setTimeout(() => hint.classList.remove('on'), ms); };
  const touch = matchMedia('(pointer:coarse)').matches, me = (app.me = new Passenger(canvas, () => { if (exploring || !pose) return; exploring = true; me.take(pose); S.fade = 0; tell(touch ? 'Drag to look. Tap a seat to sit, or the carpet to walk. Double-tap to resume the film.' : 'Drag to look, W A S D to walk, click a seat to sit, L to dim the lamps. Space resumes the film.', 7000); }));
  me.taken = (s) => s.s === 1 && s.bay === -2.2 && s.f === 1; // the bear got there first
  const film = () => { if (!exploring) return; exploring = me.on = false; director.cut(director.choose()); canvas.style.cursor = ''; hint.classList.remove('on'); }; addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Escape') { e.preventDefault(); if (exploring) film(); else if (e.code === 'Space' && !e.repeat) director.cut(); } if (e.code === 'KeyL' && exploring && !e.ctrlKey && !e.metaKey) dim = !dim; if (e.code === 'KeyF' && !e.ctrlKey && !e.metaKey) (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => {}); });
  let tapped = 0; canvas.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') return; const n = performance.now(); if (n - tapped < 320 && exploring) film(); tapped = n; });
  const ray = ([x, y]) => { const d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam).sub(cam.position).normalize(); return { o: cam.position.toArray(), d: d.toArray() }; };
  // Focus follows whatever is in the middle of the picture.
  const near = new Float32Array(4); let asking = false; const refocus = async () => { if (asking) return; asking = true; try { await renderer.readRenderTargetPixelsAsync(pipe.T.vel, Math.floor(pipe.w / 2), Math.floor(pipe.h * 0.48), 1, 1, half); near[0] = THREE.DataUtils.fromHalfFloat(half[2]); } catch { near[0] = 3; } setTimeout(() => (asking = false), 90); }, half = new Uint16Array(4);
  app.step = (dt) => { if (exploring) { if (me.tap) { const h = me.pick(ray(me.tap)); me.tap = null; if (h?.seat) me.sit(h.seat); else if (h?.floor != null) { me.stand(); me.go = h.floor; } } refocus(); me.focus += (Math.min(60, Math.max(0.3, near[0] || 3)) - me.focus) * (1 - Math.exp(-dt * 4)); pose = me.update(dt, calm); if (me.hover && !touch) { const h = me.pick(ray(me.hover)); canvas.style.cursor = h ? 'pointer' : 'grab'; me.hover = null; } } else pose = director.update(dt, S); app.pose(pose); if (!exploring && director.age <= dt * 1.5) lamps = pose.lamps ?? 1; lamps += ((exploring ? (dim ? 0.10 : 1) : pose.lamps ?? 1) - lamps) * (1 - Math.exp(-dt * 1.1)); interior.U.uLampLevel.value = lamps; wake += dt; S.dark = 1 - Math.min(1, wake / 3.2); app.frame(dt); };
  // Keep the journey smooth on any machine: trade pixels for time, slowly and only when needed.
  const pace = []; let since = 0, patience = 15000, climbed = false; const steady = (ms, n) => { if (ms < 200) pace.push(ms); if (pace.length > 50) pace.shift(); if (pace.length < 50 || n - since < 3500 || document.hidden) return; const m = [...pace].sort((a, b) => a - b)[25], k = app.scale ?? 1; if (m > 21 && k > 0.45) { app.scale = Math.max(0.45, k * (m > 34 ? 0.72 : 0.86)); size(); since = n; pace.length = 0; if (climbed) patience *= 3; climbed = false; } else if (m < 17.5 && k < 1 && n - since > patience) { app.scale = Math.min(1, k / 0.86); size(); since = n; pace.length = 0; climbed = true; } };
  world.s = world.track.length * 0.262; $('title').classList.add('gone'); window.ready = true; setTimeout(() => $('title')?.remove(), 3000); if (Q.has('still')) { for (let i = 0; i < 2; i++) { app.look([0, 1.5, 5], [0, 1.3, 0]); app.frame(1 / 60); } return; }
  setTimeout(() => { if (!exploring) tell(touch ? 'Drag to look around' : 'Drag to look around, or press W to walk', 6000); }, 9000); const loop = (n) => { requestAnimationFrame(loop); const ms = n - last, dt = Math.min(0.05, last ? ms / 1000 : 0.016); last = n; app.step(dt); steady(ms, n); }; requestAnimationFrame(loop);
}
boot().catch((e) => { console.error(e); fail(`The train could not depart. ${e.message ?? e}`); });
