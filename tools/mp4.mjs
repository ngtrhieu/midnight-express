// Writes an MP4: one picture track, one sound track, nothing clever. Enough to need no other program.
const u8 = (...a) => Buffer.from(a), u16 = (...a) => { const b = Buffer.alloc(a.length * 2); a.forEach((v, i) => b.writeUInt16BE(v, i * 2)); return b; }, u32 = (...a) => { const b = Buffer.alloc(a.length * 4); a.forEach((v, i) => b.writeUInt32BE(v >>> 0, i * 4)); return b; };
const box = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]); }, full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
const UNIT = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];

/** AV1 streams describe themselves in their first frame; the file wants that description up front. */
function av1C(first, level) {
  let i = 0; while (i < first.length) { const type = (first[i] >> 3) & 15, ext = (first[i] >> 2) & 1; let j = i + 1 + ext, n = 0, k = 0, b; do { b = first[j++]; n |= (b & 127) << (7 * k++); } while (b & 128); if (type === 1) return box('av1C', u8(0x81, level, 0x0c, 0), first.subarray(i, j + n)); i = j + n; } throw new Error('no sequence header');
}
const esds = (asc, rate) => { const d = (tag, ...p) => { const b = Buffer.concat(p); return Buffer.concat([u8(tag, b.length), b]); }; return full('esds', 0, d(3, u16(1), u8(0), d(4, u8(0x40, 0x15, 0, 0, 0), u32(rate, rate), d(5, asc)), d(6, u8(2)))); };

/** Each track is { data, sizes, keys?, scale, step, ... }: samples of equal length, end to end in `data`. */
export function mp4(video, audio) {
  const ms = (t) => Math.round((t.sizes.length * t.step * 1000) / t.scale), long = Math.max(ms(video), ms(audio)), [m, p, t, r] = video.colour;
  const entry = { av01: () => av1C(video.data.subarray(0, video.sizes[0]), video.level), avc1: () => box('avcC', video.description), vp09: () => full('vpcC', 0x01000000, u8(0, video.level, (8 << 4) | (1 << 1) | r, p, t, m), u16(0)) }[video.kind]();
  const picture = box(video.kind, u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(video.width, video.height), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), entry, box('colr', Buffer.from('nclx'), u16(p, t, m), u8(r << 7)));
  const sound = box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(2, 16, 0, 0), u32(audio.scale * 65536), esds(audio.description, audio.bitrate));
  // Half a second of picture, then half a second of sound, so that it can play while it arrives.
  const chunks = [], per = [video, audio].map((q) => Math.max(1, Math.round((q.scale * 0.5) / q.step))), at = [0, 0], byte = [0, 0], where = [[], []]; let end = 0; while (at[0] < video.sizes.length || at[1] < audio.sizes.length) [video, audio].forEach((q, i) => { const n = q.sizes.slice(at[i], at[i] + per[i]).reduce((a, b) => a + b, 0); if (at[i] >= q.sizes.length) return; chunks.push(q.data.subarray(byte[i], byte[i] + n)); where[i].push(end); end += n; byte[i] += n; at[i] += per[i]; });
  const moov = (base) => box('moov', full('mvhd', 0, u32(0, 0, 1000, long, 0x10000), u16(0x100, 0), u32(0, 0, ...UNIT, 0, 0, 0, 0, 0, 0, 3)), ...[video, audio].map((q, i) => {
    const n = q.sizes.length, last = n % per[i], runs = []; if (n >= per[i]) runs.push([1, per[i], 1]); if (last) runs.push([where[i].length, last, 1]);
    const table = box('stbl', full('stsd', 0, u32(1), i ? sound : picture), full('stts', 0, u32(1, n, q.step)), ...(q.keys ? [full('stss', 0, u32(q.keys.length, ...q.keys.map((k) => k + 1)))] : []), full('stsc', 0, u32(runs.length, ...runs.flat())), full('stsz', 0, u32(0, n, ...q.sizes)), full('stco', 0, u32(where[i].length, ...where[i].map((w) => w + base))));
    return box('trak', full('tkhd', 3, u32(0, 0, i + 1, 0, ms(q), 0, 0), u16(0, 0, i ? 0x100 : 0, 0), u32(...UNIT, i ? 0 : q.width * 65536, i ? 0 : q.height * 65536)), box('mdia', full('mdhd', 0, u32(0, 0, q.scale, n * q.step), u16(0x55c4, 0)), full('hdlr', 0, u32(0), Buffer.from(i ? 'soun' : 'vide'), u32(0, 0, 0), u8(0)), box('minf', i ? full('smhd', 0, u32(0)) : full('vmhd', 1, u32(0, 0)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), table)));
  }));
  const head = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2mp41')), size = moov(0).length, base = head.length + size + 8; return Buffer.concat([head, moov(base), u32(end + 8), Buffer.from('mdat'), ...chunks]);
}
