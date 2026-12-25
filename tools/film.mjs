// Records the film, one frame at a time, so that it is smooth however slow the machine is.
//   node tools/film.mjs <reel> [folder]        reels: aboard, window, tables, moonlight
// Writes <reel>.mp4 (4K) and preview/<reel>.mp4 (small enough to attach; ONLY=preview makes just that). Nothing to install but Chrome.
import { mkdirSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { launch } from './chrome.mjs'; import { serve } from './serve.mjs'; import { mp4 } from './mp4.mjs';

export const REELS = {
  aboard: { shots: ['arrival', 'carpet', 'dinner', 'roses', 'stars', 'door', 'gramophone'], at: 0.52, song: 0 },
  window: { shots: ['window-right', 'seat', 'window-left', 'curve-right'], at: 0.33, song: 62 },
  tables: { shots: ['reading', 'letters', 'chart', 'chess', 'toys', 'champagne'], at: 0.36, song: 31 },
  moonlight: { shots: ['moonbeams', 'moonlit-right', 'curve-left', 'moonlit-left'], at: 0.48, song: 93 },
};
const [, , name, out = 'recorded', cut] = process.argv, reel = REELS[name], FPS = 60, RATE = 48000; if (!reel) { console.error(`Which reel? ${Object.keys(REELS).join(', ')}`); process.exit(1); }

/** Runs in the page. Sets the train down where the reel begins and readies every cut, the same way each time. */
const prepare = async ({ shots, at, fps, cut }) => {
  const { SHOTS } = await import('/src/camera/director.js'), { rng } = await import('/src/geo/rng.js'), A = window.app, W = A.world, D = A.director, L = W.track.length, list = shots.map((n) => SHOTS.find((s) => s.name === n));
  // A cut may also move the train, when another part of the line suits the next shot much better.
  const worth = (shot, s) => { let m = 9; for (let k = 0; k <= 8; k++) m = Math.min(m, shot.want(W.view(s + (shot.secs * W.speed * k) / 8))); return m; }, best = (shot) => { let b = 0, m = -9; for (let i = 0; i < 700; i++) { const v = worth(shot, (i / 700) * L); if (v > m) { m = v; b = (i / 700) * L; } } return [b, m]; };
  const go = (shot) => { const [b, m] = best(shot); if (worth(shot, W.s) < m - 0.35) W.s = b; };
  D.r = rng(1899); D.shot = null; D.recent = []; W.s = at * L; let next = 1; D.choose = () => { const s = list[Math.min(next++, list.length - 1)]; go(s); return s; };
  // Let the steam rise and the eye settle before anyone is looking.
  go(list[0]); D.cut(list[0]); const back = W.speed * 5; W.s = W.track.wrap(W.s - back); for (let i = 0; i < 5 * fps; i++) { A.step(1 / fps); D.age = 0; if (i % 20 === 0) await new Promise((r) => setTimeout(r)); }
  const secs = cut ?? list.reduce((a, s) => a + s.secs, 0); return Math.round(secs * fps);
};
const film = async (frames, { fps, sizes }) => {
  const A = window.app, cv = document.getElementById('view'), draw = A.pipe.render.bind(A.pipe); let i = 0; A.pipe.render = (a, b, o) => { const t = i / fps, left = (frames - 1 - i) / fps; draw(a, b, { ...o, dark: Math.max(1 - Math.min(1, t / 1.6), 1 - Math.min(1, left / 2)) }); };
  const tracks = sizes.map((z) => { const k = { z, parts: [], sizes: [], keys: [], error: '' }; k.enc = new VideoEncoder({ output: (c, m) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); if (c.type === 'key') k.keys.push(k.sizes.length); k.parts.push(b); k.sizes.push(b.length); if (m?.decoderConfig) k.conf = m.decoderConfig; }, error: (e) => (k.error = e.message) }); k.enc.configure({ codec: z.codec, width: z.width, height: z.height, bitrate: z.bitrate, bitrateMode: 'variable', framerate: fps / z.every, latencyMode: 'quality', ...(z.codec.startsWith('avc') ? { avc: { format: 'avc' } } : {}) }); if (z.width !== cv.width) { k.small = new OffscreenCanvas(z.width, z.height); k.pen = k.small.getContext('2d', { alpha: false }); k.pen.imageSmoothingQuality = 'high'; } return k; });
  window.at = 0; for (; i < frames; i++) {
    A.step(1 / fps); for (const k of tracks) { if (k.error) throw new Error(k.error); if (i % k.z.every) continue; if (k.pen) k.pen.drawImage(cv, 0, 0, k.z.width, k.z.height); const f = new VideoFrame(k.small ?? cv, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round((1e6 * k.z.every) / fps) }); k.enc.encode(f, { keyFrame: i % (fps * 4) === 0 }); f.close(); }
    window.at = i; while (tracks.some((k) => k.enc.encodeQueueSize > 6)) await new Promise((r) => setTimeout(r, 2));
  }
  for (const k of tracks) await k.enc.flush(); window.tracks = await Promise.all(tracks.map(async (k) => ({ blob: new Blob(k.parts), sizes: k.sizes, keys: k.keys, colour: k.conf.colorSpace, description: k.conf.description ? [...new Uint8Array(k.conf.description)] : null, end: A.world.s }))); return window.tracks.map(({ blob, ...r }) => ({ ...r, bytes: blob.size }));
};
/** The same journey again with the picture off, listened to instead. */
const listen = async (plan, prep, { fps, rate, song, bitrate }) => {
  const A = window.app, S = A.sound, prepared = (0, eval)(`(${prep})`); let live = false; A.pipe.render = () => {}; const frames = await prepared(plan), secs = frames / fps, c = new OfflineAudioContext(2, Math.ceil(secs * rate), rate); Object.defineProperty(c, 'state', { get: () => (live ? 'running' : 'suspended') });
  S.make = () => c; S.pos = song; S.toggle(); while (!S.has.waltz) await new Promise((r) => setTimeout(r, 50)); live = true; { const { s, g } = S.disc; s.playbackRate.cancelScheduledValues(0); s.playbackRate.value = 1; g.gain.cancelScheduledValues(0); g.gain.value = 1.25; }
  S.out.gain.setTargetAtTime(0, secs - 2.2, 0.55); for (let i = 0; i < frames; i++) { const go = () => { A.step(1 / fps); }; if (i === 0) go(); else c.suspend(i / fps).then(() => { go(); c.resume(); }); }
  const b = await c.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), parts = [], sizes = []; let peak = 0, sum = 0, conf; for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); sum += l[i] ** 2 + r[i] ** 2; }
  const pack = async (bits) => { parts.length = sizes.length = 0; const enc = new AudioEncoder({ output: (k, m) => { const u = new Uint8Array(k.byteLength); k.copyTo(u); parts.push(u); sizes.push(u.length); if (m?.decoderConfig) conf = m.decoderConfig; }, error: console.error }); enc.configure({ codec: 'mp4a.40.2', sampleRate: rate, numberOfChannels: 2, bitrate: bits }); for (let i = 0; i < l.length; i += rate) { const n = Math.min(rate, l.length - i), d = new Float32Array(n * 2); d.set(l.subarray(i, i + n)); d.set(r.subarray(i, i + n), n); const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / rate), data: d }); enc.encode(a); a.close(); } await enc.flush(); return { blob: new Blob(parts), sizes: [...sizes], description: [...new Uint8Array(conf.description)] }; };
  window.tracks = []; for (const bits of bitrate) window.tracks.push(await pack(bits)); return { tracks: window.tracks.map(({ blob, ...q }) => ({ ...q, bytes: blob.size })), peak, db: 10 * Math.log10(sum / l.length / 2), end: A.world.s, heard: Object.keys(S.has).length };
};

const pages = [], quit = async (e) => { console.error(e); for (const p of pages) await p.close(); process.exit(1); }; process.on('unhandledRejection', quit); process.on('uncaughtException', quit);
const open = async () => { const port = 4400 + Math.floor(Math.random() * 3000), server = await serve(port), page = await launch({ width: 1920, height: 1080 }); pages.push(page); page.onlog = (t, s) => { if (/EXCEPTION|ERR/.test(t) && !/favicon|X\d{4}/.test(s)) console.log(t, s.slice(0, 300)); }; await page.goto(`http://localhost:${port}/?still`); if (!(await page.until('window.ready===true', 90000))) throw new Error('The page never came up.'); await page.eval('document.getElementById("title")?.remove()'); return { page, server }; };
const fetchBlob = async (page, i, n) => { const parts = []; for (let at = 0; at < n; at += 6e6) parts.push(Buffer.from(await page.eval(`(async()=>{const f=new FileReader(),b=window.tracks[${i}].blob.slice(${at},${at + 6e6});return new Promise(r=>{f.onload=()=>r(f.result.slice(f.result.indexOf(',')+1));f.readAsDataURL(b)})})()`), 'base64')); return Buffer.concat(parts); };
const plan = { shots: reel.shots, at: reel.at, fps: FPS, cut: cut ? Number(cut) : undefined }, { SHOTS } = await import('../src/camera/director.js'), secs = reel.shots.reduce((a, n) => a + SHOTS.find((s) => s.name === n).secs, 0);
// GitHub keeps files under 100 MB, and plays attachments under 10.
const big = Math.min(9e6, (92e6 * 8) / secs), SIZES = [{ kind: 'av01', codec: 'av01.0.13M.08', level: 13, width: 3840, height: 2160, bitrate: big, every: 1 }, { kind: 'vp09', codec: 'vp09.00.31.08', level: 31, width: 1280, height: 720, bitrate: (8e6 * 8) / secs - 104e3, every: 2 }], VOICES = [192e3, 96e3]; if (process.env.ONLY === 'preview') for (const a of [SIZES, VOICES]) a.shift();

const t0 = Date.now(), took = () => `${((Date.now() - t0) / 1000).toFixed(0)}s`, sound = open().then(async ({ page, server }) => { const r = await page.eval(`(${listen})(${JSON.stringify(plan)},${JSON.stringify(String(prepare))},${JSON.stringify({ fps: FPS, rate: RATE, song: reel.song, bitrate: VOICES })})`); for (const [i, q] of r.tracks.entries()) q.data = await fetchBlob(page, i, q.bytes); await page.close(); server.close(); return r; });
const { page, server } = await open(); await page.eval(`app.renderer.setSize(3840,2160,false);app.pipe.resize(3840,2160);app.world.height=2160;app.cam.aspect=16/9;0`); const frames = await page.eval(`(${prepare})(${JSON.stringify(plan)})`); const seen = await page.eval(`(${film})(${frames},${JSON.stringify({ fps: FPS, sizes: SIZES })})`); for (const [i, q] of seen.entries()) q.data = await fetchBlob(page, i, q.bytes); await page.close(); server.close();
const heard = await sound; if (Math.abs(heard.end - seen[0].end) > 0.01) console.log('WARNING picture and sound took different journeys', seen[0].end, heard.end);
const code = { matrix: { bt709: 1, bt470bg: 5, smpte170m: 6 }, primaries: { bt709: 1, bt470bg: 5, smpte170m: 6 }, transfer: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 } }; mkdirSync(join(out, 'preview'), { recursive: true });
for (const [i, z] of SIZES.entries()) { const q = seen[i], c = q.colour, file = mp4({ ...z, data: q.data, sizes: q.sizes, keys: q.keys, description: q.description && Buffer.from(q.description), scale: 60000, step: (60000 / FPS) * z.every, colour: [code.matrix[c.matrix] ?? 1, code.primaries[c.primaries] ?? 1, code.transfer[c.transfer] ?? 1, c.fullRange ? 1 : 0] }, { ...heard.tracks[i], description: Buffer.from(heard.tracks[i].description), scale: RATE, step: 1024, bitrate: VOICES[i] }), path = join(out, z.width < 3840 ? 'preview' : '', `${name}.mp4`); writeFileSync(path, file); console.log(path, `${z.width}x${z.height}`, q.sizes.length, 'frames', `${(file.length / 1e6).toFixed(1)} MB`, JSON.stringify(c)); }
console.log(name, `${(frames / FPS).toFixed(0)}s`, 'sound peak', heard.peak.toFixed(2), heard.db.toFixed(1) + ' dB', heard.heard, 'sounds; took', took()); process.exit(0);
