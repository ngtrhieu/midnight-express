// The modelling kit. Every object aboard is made from these few operations:
// parametric grids, lathes, swept mouldings, tubes, rounded boxes and bevelled extrusions.
import { Matrix4, Vector3, ShapeUtils, Vector2 } from 'three';

const V = Vector3;

/** One growing indexed mesh. */
class Mesh {
  constructor(material, chunk) {
    this.material = material; this.chunk = chunk; this.nv = 0; this.ni = 0;
    this.pos = new Float32Array(3 * 1024); this.nrm = new Float32Array(3 * 1024);
    this.uv = new Float32Array(2 * 1024); this.col = new Uint8Array(4 * 1024);
    this.mv = new Uint8Array(4 * 1024); this.lm = null; this.dr = null; this.idx = new Uint32Array(6 * 1024);
  }
  reserve(v, i) {
    const cap = this.pos.length / 3;
    if (this.nv + v > cap) {
      const n = Math.max(cap * 2, this.nv + v);
      for (const [k, s] of [['pos', 3], ['nrm', 3], ['uv', 2], ['col', 4], ['mv', 4], ['dr', 4], ['lm', 3]]) {
        if (!this[k]) continue;
        const a = new this[k].constructor(n * s); a.set(this[k]); this[k] = a;
      }
    }
    if (this.ni + i > this.idx.length) {
      const a = new Uint32Array(Math.max(this.idx.length * 2, this.ni + i)); a.set(this.idx); this.idx = a;
    }
  }
}

export class Kit {
  constructor() {
    this.meshes = new Map(); this.charts = [];
    this.stack = []; this.M = new Matrix4(); this.N = new Matrix4(); this.flip = false;
    this.chunk = 0; this.tint = [1, 1, 1]; this.wear = 1; this.uvo = [0, 0]; this.cur = null;
    this.items = []; this.item = 0; this.surface = 0; this.bend = null; this.drape = null; this.drapes = []; // what can move, and how
  }
  /** Choose the material that following shapes are made of. */
  mat(name, tint = [1, 1, 1], wear = 1) {
    const key = name + '|' + this.chunk;
    let m = this.meshes.get(key);
    if (!m) this.meshes.set(key, m = new Mesh(name, this.chunk));
    this.cur = m; this.tint = tint; this.wear = wear; this.uvo = [0, 0];
    return this;
  }
  /** Shift the texture so that no two boards share a grain. */
  grain(r) { this.uvo = [r() * 7, r() * 7]; return this; }
  setM(m) {
    this.M = m; this.N = m.clone().invert().transpose(); this.flip = m.determinant() < 0;
  }
  /** Run fn with a transform applied. */
  at(m, fn) { const old = this.M; this.setM(old.clone().multiply(m)); fn(this); this.setM(old); return this; }
  move(x, y, z, fn) { return this.at(new Matrix4().makeTranslation(x, y, z), fn); }

  /** Whatever fn builds here stands loose, and may rock about this point. */
  loose(amt, R, fn, name = null, more = {}) { const old = this.item, e = this.M.elements; this.items.push({ p: [e[12], e[13], e[14]], amt, R, name, M: this.M.clone(), ...more }); this.item = this.items.length; fn(this); this.item = old; return this; }
  /** Something that lies still until somebody picks it up. */
  thing(name, fn, more) { return this.loose(0, 0.03, fn, name, more); }
  /** A piece of the thing around it that turns by itself: a wheel, a watch hand. It turns about `axis` through this point. */
  part(name, axis, fn, more) { const a = new V(...axis).transformDirection(this.M).toArray(); return this.loose(0, 0.03, fn, name, { part: true, parent: this.item, axis: a, ...more }); }
  /** The way the thing being made is turned, for when it is held up to be read. */
  facing() { this.items[this.item - 1].M = this.M.clone(); return this; }
  /** The surface of a drink: `y` up from here, `R` across, `deep` below. */
  liquid(y, R, deep, fn) { const p = new V(0, y, 0).applyMatrix4(this.M); this.items.push({ p: p.toArray(), R, deep, liquid: true }); this.surface = this.items.length; fn(this); this.surface = 0; return this; }
  /** Stems: rooted at height y above here, and nodding more the higher they go. */
  stems(y, fn) { this.bend = this.M.elements[13] + y; fn(this); this.bend = null; return this; }

  vert(p, n, u, v, c) {
    const m = this.cur, e = this.M.elements, g = this.N.elements, i = m.nv++;
    const [x, y, z] = p;
    m.pos[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    m.pos[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    m.pos[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    let a = g[0] * n[0] + g[4] * n[1] + g[8] * n[2], b = g[1] * n[0] + g[5] * n[1] + g[9] * n[2], d = g[2] * n[0] + g[6] * n[1] + g[10] * n[2];
    const l = Math.hypot(a, b, d) || 1;
    m.nrm[i * 3] = a / l; m.nrm[i * 3 + 1] = b / l; m.nrm[i * 3 + 2] = d / l;
    m.uv[i * 2] = u + this.uvo[0]; m.uv[i * 2 + 1] = v + this.uvo[1];
    const t = this.tint;
    m.col[i * 4] = Math.min(255, 255 * t[0] * (c ? c[0] : 1)); m.col[i * 4 + 1] = Math.min(255, 255 * t[1] * (c ? c[1] : 1));
    m.col[i * 4 + 2] = Math.min(255, 255 * t[2] * (c ? c[2] : 1)); m.col[i * 4 + 3] = Math.min(255, Math.max(0, 255 * this.wear * (c && c.length > 3 ? c[3] : 1)));
    m.mv[i * 4] = this.item; m.mv[i * 4 + 1] = this.surface; m.mv[i * 4 + 2] = this.bend === null ? 0 : Math.max(0, Math.min(255, ((m.pos[i * 3 + 1] - this.bend) / 0.16) * 255)); if (this.item || this.surface) m.moves = true;
    if (this.drape) { m.dr ??= new Uint16Array((m.pos.length / 3) * 4); this.drape(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).forEach((q, j) => (m.dr[i * 4 + j] = j ? Math.round(Math.max(0, Math.min(1, q)) * 65535) : q)); }
    return i;
  }
  tri(a, b, c) {
    const m = this.cur;
    m.idx[m.ni++] = a; if (this.flip) { m.idx[m.ni++] = c; m.idx[m.ni++] = b; } else { m.idx[m.ni++] = b; m.idx[m.ni++] = c; }
  }

  /** Parametric surface. f(u,v) -> [x,y,z]; the normal points along dP/du x dP/dv. */
  grid(nu, nv, f, { uv, col, flip = false, us, vs, normal } = {}) {
    const m = this.cur; m.reserve((nu + 1) * (nv + 1), nu * nv * 6);
    const base = m.nv, h = 1e-3, sgn = flip ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = us ? us[i] : i / nu, v = vs ? vs[j] : j / nv;
      const p = f(u, v);
      const n = normal ? normal(u, v) : surfaceNormal(f, u, v, h, sgn);
      const t = uv ? uv(u, v, p) : [u, v];
      this.vert(p, n, t[0], t[1], col ? col(u, v, p) : null);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) { this.tri(a, d, b); this.tri(a, c, d); } else { this.tri(a, b, d); this.tri(a, d, c); }
    }
    return this;
  }

  /** A lightmapped surface: a coarse mesh plus a chart of tw x th finely lit texels. */
  chart(nu, nv, tw, th, f, opts = {}) {
    const m = this.cur; if (!m.lm) m.lm = new Float32Array(m.pos.length);
    const start = m.nv, id = this.charts.length;
    this.grid(nu, nv, f, opts);
    if (m.lm.length < m.pos.length) { const a = new Float32Array(m.pos.length); a.set(m.lm); m.lm = a; }
    let k = start;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k++) { m.lm[k * 3] = i / nu; m.lm[k * 3 + 1] = j / nv; m.lm[k * 3 + 2] = id; }
    this.charts.push({ w: tw, h: th, f, M: this.M.clone(), N: this.N.clone(), sgn: opts.flip ? -1 : 1, normal: opts.normal });
    return this;
  }

  /** Turned on the lathe. profile: [[r, y], ...] from the bottom outside up. */
  lathe(profile, seg = 32, { bevel = 0, sub = 0, wobble, uv, col, arc = 1, soft = false } = {}) {
    let p = bevel ? roundCorners(profile, bevel, 2) : profile;
    if (sub) p = subdivide(p, sub);
    const nrm = profileNormals(p, false, soft), L = lengths(p), m = this.cur, n = p.length;
    m.reserve(n * (seg + 1), (n - 1) * seg * 6);
    const base = m.nv;
    for (let j = 0; j < n; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2 * arc, c = Math.cos(a), s = Math.sin(a);
      const w = wobble ? wobble(a, L[j] / L[n - 1], p[j][1]) : 1, r = p[j][0] * w;
      let nx = nrm[j][0] * c, nz = nrm[j][0] * s;
      if (wobble) { // tilt the normal by the slope of the wobble
        const d = (wobble(a + 0.01, L[j] / L[n - 1], p[j][1]) - w) / 0.01 / w; nx += s * d * nrm[j][0]; nz -= c * d * nrm[j][0];
      }
      const t = uv ? uv(a, L[j], p[j]) : [a * 0.05, L[j]];
      this.vert([r * c, p[j][1], r * s], [nx, nrm[j][1], nz], t[0], t[1], col ? col(a, L[j] / L[n - 1], p[j]) : null);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      this.tri(a, d, b); this.tri(a, c, d);
    }
    return this;
  }

  /**
   * A moulding: profile [[side, out], ...] carried along a path lying in a plane with the given normal.
   * Corners sharper than ~25 degrees are mitred like real joinery.
   */
  sweep(path, profile, { normal = [0, 0, 1], closed = false, closedProfile = false, bevel = 0, sub = 0, caps = false, uvScale = 1, col } = {}) {
    let prof = bevel ? roundCorners(profile, bevel, 2, closedProfile) : profile;
    if (closedProfile) prof = [...prof, prof[0]];
    let pts = path.map((p) => new V(...p));
    if (sub) pts = subdividePath(pts, sub, closed);
    const N = new V(...normal).normalize(), n = pts.length, rings = [];
    const seg = (i) => { const a = pts[(i + n) % n], b = pts[(i + 1 + n) % n]; return b.clone().sub(a).normalize(); };
    let len = 0;
    const count = closed ? n + 1 : n;
    for (let k = 0; k < count; k++) {
      const i = k % n;
      const tIn = (closed || i > 0) ? seg(i - 1) : seg(i), tOut = (closed || i < n - 1) ? seg(i) : seg(i - 1);
      const t = tIn.clone().add(tOut).normalize(), cosHalf = Math.max(0.2, t.dot(tOut));
      const side = N.clone().cross(t).normalize().multiplyScalar(1 / cosHalf);
      if (k > 0) len += pts[i].distanceTo(pts[(i - 1 + n) % n]);
      if (tIn.dot(tOut) < 0.9) {
        if (k > 0) rings.push({ p: pts[i], side, ns: N.clone().cross(tIn).normalize(), len, end: true });
        if (k < count - 1) rings.push({ p: pts[i], side, ns: N.clone().cross(tOut).normalize(), len, start: true });
      } else rings.push({ p: pts[i], side, ns: N.clone().cross(t).normalize(), len });
    }
    const pn = profileNormals(prof, closedProfile), L = lengths(prof), m = this.cur, np = prof.length;
    m.reserve(rings.length * np + (caps ? np * 2 : 0), (rings.length - 1) * (np - 1) * 6 + (caps ? np * 6 : 0));
    const base = m.nv;
    for (const r of rings) for (let j = 0; j < np; j++) {
      const [a, b] = prof[j], q = pn[j];
      this.vert([r.p.x + r.side.x * a + N.x * b, r.p.y + r.side.y * a + N.y * b, r.p.z + r.side.z * a + N.z * b],
        [r.ns.x * q[0] + N.x * q[1], r.ns.y * q[0] + N.y * q[1], r.ns.z * q[0] + N.z * q[1]], r.len * uvScale, L[j] * uvScale, col ? col(r.len, j / (np - 1)) : null);
    }
    for (let k = 0; k < rings.length - 1; k++) {
      if (rings[k].end && rings[k + 1].start) continue;
      for (let j = 0; j < np - 1; j++) {
        const a = base + k * np + j, b = a + 1, c = a + np, d = c + 1;
        this.tri(a, d, c); this.tri(a, b, d);
      }
    }
    if (caps) for (const [ri, dir] of [[0, -1], [rings.length - 1, 1]]) {
      const r = rings[ri], t = r.ns.clone().cross(N).multiplyScalar(dir), b0 = m.nv;
      for (let j = 0; j < np; j++) { const [a, b] = prof[j]; this.vert([r.p.x + r.side.x * a + N.x * b, r.p.y + r.side.y * a + N.y * b, r.p.z + r.side.z * a + N.z * b], [t.x, t.y, t.z], a, b); }
      for (const f of ShapeUtils.triangulateShape(prof.slice(0, closedProfile ? -1 : undefined).map((q) => new Vector2(q[0], q[1])), [])) {
        const area = cross2(prof[f[0]], prof[f[1]], prof[f[2]]);
        if ((area > 0) === (dir > 0)) this.tri(b0 + f[0], b0 + f[2], b0 + f[1]); else this.tri(b0 + f[0], b0 + f[1], b0 + f[2]);
      }
    }
    return this;
  }

  /** Bent rod, rope or wire. radius may be a function of t in [0,1]. */
  tube(path, radius, seg = 10, { closed = false, caps = true, sub = 0, uvScale = 1, squash = 1 } = {}) {
    let pts = path.map((p) => (p.isVector3 ? p : new V(...p)));
    if (sub) pts = subdividePath(pts, sub, closed);
    const n = pts.length, R = typeof radius === 'function' ? radius : () => radius, m = this.cur;
    const tan = pts.map((_, i) => pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)].clone().sub(pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)]).normalize());
    let nn = Math.abs(tan[0].y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0);
    nn.sub(tan[0].clone().multiplyScalar(nn.dot(tan[0]))).normalize();
    const frames = [nn.clone()];
    for (let i = 1; i < n; i++) { nn.sub(tan[i].clone().multiplyScalar(nn.dot(tan[i]))).normalize(); frames.push(nn.clone()); }
    let twist = 0;
    if (closed) { const e = frames[n - 1].clone(); e.sub(tan[0].clone().multiplyScalar(e.dot(tan[0]))).normalize(); twist = Math.atan2(e.clone().cross(frames[0]).dot(tan[0]), e.dot(frames[0])); }
    const count = closed ? n + 1 : n, capR = caps && !closed ? 2 : 0;
    m.reserve((count + capR * 2) * (seg + 1), (count + capR * 2) * seg * 6);
    const base = m.nv; let len = 0, rows = 0;
    const ring = (c, t, a, r, bulge) => { // bulge tilts normals for domed ends
      const b = t.clone().cross(a);
      for (let j = 0; j <= seg; j++) {
        const th = (j / seg) * Math.PI * 2, x = Math.cos(th), y = Math.sin(th);
        const nx = a.x * x + b.x * y, ny = a.y * x + b.y * y, nz = a.z * x + b.z * y, k = Math.sqrt(1 - bulge * bulge);
        this.vert([c.x + (a.x * x + b.x * y * squash) * r, c.y + (a.y * x + b.y * y * squash) * r, c.z + (a.z * x + b.z * y * squash) * r],
          [nx * k + t.x * bulge, ny * k + t.y * bulge, nz * k + t.z * bulge], len * uvScale, (j / seg) * r * 6.28 * uvScale);
      }
      rows++;
    };
    for (let k = 0; k < count; k++) {
      const i = k % n; if (k > 0) len += pts[i].distanceTo(pts[(i - 1 + n) % n]);
      const a = frames[i].clone(); if (closed && twist) a.applyAxisAngle(tan[i], (twist * k) / n);
      const r = R(k / (count - 1));
      if (k === 0 && capR) { ring(pts[0].clone().addScaledVector(tan[0], -r), tan[0], a, 0, -0.999); ring(pts[0].clone().addScaledVector(tan[0], -r * 0.7), tan[0], a, r * 0.71, -0.7); }
      ring(pts[i], tan[i], a, r, 0);
      if (k === count - 1 && capR) { ring(pts[i].clone().addScaledVector(tan[i], r * 0.7), tan[i], a, r * 0.71, 0.7); ring(pts[i].clone().addScaledVector(tan[i], r), tan[i], a, 0, 0.999); }
    }
    for (let k = 0; k < rows - 1; k++) for (let j = 0; j < seg; j++) {
      const a = base + k * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1;
      this.tri(a, b, d); this.tri(a, d, c);
    }
    return this;
  }

  /** Box centred on the origin with softened edges. grain: axis (0,1,2) the wood runs along. */
  box(w, h, d, r = 0.004, { sub = 0.06, grain = 0, seg = 2 } = {}) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0] * 0.99, H[1] * 0.99, H[2] * 0.99);
    const lines = H.map((q) => {
      const a = []; const inner = q - r, n = Math.max(1, Math.min(200, Math.ceil((inner * 2) / sub)));
      for (let i = 0; i < seg; i++) a.push(-inner - r * Math.tan((Math.PI / 4) * (1 - i / seg)));
      for (let i = 0; i <= n; i++) a.push(-inner + (2 * inner * i) / n);
      for (let i = 1; i <= seg; i++) a.push(inner + r * Math.tan((Math.PI / 4) * (i / seg)));
      return a;
    });
    const m = this.cur;
    for (let ax = 0; ax < 3; ax++) for (const s of [1, -1]) {
      const U = (ax + 1) % 3, W = (ax + 2) % 3, A = lines[U], B = lines[W], base = m.nv;
      m.reserve(A.length * B.length, (A.length - 1) * (B.length - 1) * 6);
      for (const b of B) for (const a of A) {
        const p = [0, 0, 0]; p[ax] = s * H[ax]; p[U] = a; p[W] = b;
        const q = p.map((x, i) => Math.max(-(H[i] - r), Math.min(H[i] - r, x))), o = p.map((x, i) => x - q[i]);
        const l = Math.hypot(...o) || 1, n = o.map((x) => x / l), P = q.map((x, i) => x + n[i] * r);
        const uv = W === grain ? [P[W], P[U]] : [P[U], P[W]];
        this.vert(P, n, uv[0] + ax * 1.7, uv[1] + ax * 0.9 + (s > 0 ? 0.37 : 0));
      }
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < A.length - 1; i++) {
        const a = base + j * A.length + i, b = a + 1, c = a + A.length, e = c + 1;
        if (s > 0) { this.tri(a, b, e); this.tri(a, e, c); } else { this.tri(a, e, b); this.tri(a, c, e); }
      }
    }
    return this;
  }

  /** Extrude a closed 2D outline (counter-clockwise, in XY) along +Z with eased edges. */
  extrude(shape, depth, bevel = 0.002, { uvScale = 1, cap = true, sharp = 0.75 } = {}) {
    const n = shape.length, m = this.cur;
    if (polyArea(shape) < 0) shape = [...shape].reverse();
    const out = shape.map((p, i) => {
      const a = shape[(i - 1 + n) % n], b = shape[(i + 1) % n];
      const e1 = norm2([p[0] - a[0], p[1] - a[1]]), e2 = norm2([b[0] - p[0], b[1] - p[1]]);
      const s = norm2([e1[1] + e2[1], -e1[0] - e2[0]]), c = Math.max(0.35, s[0] * e2[1] - s[1] * e2[0]);
      return { n: s, k: 1 / c, n1: [e1[1], -e1[0]], n2: [e2[1], -e2[0]], hard: e1[0] * e2[0] + e1[1] * e2[1] < sharp };
    });
    const ringAt = (ins, z, nz) => { // hard corners get two vertices
      const start = m.nv; let len = 0;
      for (let i = 0; i <= n; i++) {
        const k = i % n, p = shape[k], o = out[k], x = p[0] - o.n[0] * o.k * ins, y = p[1] - o.n[1] * o.k * ins, q = Math.sqrt(1 - nz * nz);
        if (i > 0) len += Math.hypot(p[0] - shape[(k - 1 + n) % n][0], p[1] - shape[(k - 1 + n) % n][1]);
        const a = o.hard ? o.n1 : o.n, b = o.hard ? o.n2 : o.n;
        this.vert([x, y, z], [a[0] * q, a[1] * q, nz], len * uvScale, z * uvScale);
        this.vert([x, y, z], [b[0] * q, b[1] * q, nz], len * uvScale, z * uvScale);
      }
      return start;
    };
    const S = Math.SQRT1_2, rows = [[bevel, 0, -0.92], [bevel * 0.3, bevel * 0.3, -S], [0, bevel, 0], [0, depth - bevel, 0], [bevel * 0.3, depth - bevel * 0.3, S], [bevel, depth, 0.92]];
    m.reserve(rows.length * (n + 1) * 2 + n * 2, (rows.length - 1) * n * 6 + n * 6);
    const starts = rows.map((r) => ringAt(...r));
    for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) {
      const a = starts[r] + i * 2 + 1, b = a + 1, c = starts[r + 1] + i * 2 + 1, d = c + 1;
      this.tri(a, b, d); this.tri(a, d, c);
    }
    if (cap) {
      const poly = shape.map((p, i) => new Vector2(p[0] - out[i].n[0] * out[i].k * bevel, p[1] - out[i].n[1] * out[i].k * bevel));
      const faces = ShapeUtils.triangulateShape(poly, []);
      for (const [z, s] of [[depth, 1], [0, -1]]) {
        const b = m.nv; for (const p of poly) this.vert([p.x, p.y, z], [0, 0, s], p.x * uvScale, p.y * uvScale);
        for (const f of faces) if (s > 0) this.tri(b + f[0], b + f[1], b + f[2]); else this.tri(b + f[0], b + f[2], b + f[1]);
      }
    }
    return this;
  }

  sphere(r, seg = 16, { squash = 1, from = 0, to = 1 } = {}) {
    const p = []; const n = Math.max(4, seg >> 1);
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * (from + (to - from) * (i / n)); p.push([Math.max(0, r * Math.cos(a)), r * squash * Math.sin(a)]); }
    return this.lathe(p, seg, { soft: true });
  }
  torus(R, r, seg = 48, seg2 = 10) {
    const p = []; for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; p.push([R * Math.cos(a), 0, R * Math.sin(a)]); }
    return this.tube(p, r, seg2, { closed: true });
  }

  /** Pack charts and hand back plain arrays. */
  finish(atlas) {
    const pack = packCharts(this.charts, atlas);
    const meshes = [...this.meshes.values()].filter((m) => m.ni > 0).map((m) => {
      const o = { material: m.material, chunk: m.chunk, count: m.nv, pos: m.pos.slice(0, m.nv * 3), nrm: m.nrm.slice(0, m.nv * 3), uv: m.uv.slice(0, m.nv * 2), col: m.col.slice(0, m.nv * 4), idx: m.idx.slice(0, m.ni), mv: m.moves ? m.mv.slice(0, m.nv * 4) : null, dr: m.dr ? m.dr.slice(0, m.nv * 4) : null };
      if (m.lm) {
        o.lm = new Float32Array(m.nv * 2);
        for (let i = 0; i < m.nv; i++) { const c = this.charts[m.lm[i * 3 + 2]]; o.lm[i * 2] = (c.x + 0.5 + m.lm[i * 3] * (c.w - 1)) / atlas; o.lm[i * 2 + 1] = (c.y + 0.5 + m.lm[i * 3 + 1] * (c.h - 1)) / pack.height; }
      }
      return o;
    });
    return { meshes, items: this.items, drapes: this.drapes, charts: this.charts, atlasW: atlas, atlasH: pack.height };
  }
}

export function surfaceNormal(f, u, v, h = 1e-3, sgn = 1) {
  const u0 = Math.max(0, u - h), u1 = Math.min(1, u + h), v0 = Math.max(0, v - h), v1 = Math.min(1, v + h);
  let a = f(u0, v), b = f(u1, v), c = f(u, v0), d = f(u, v1);
  let du = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], dv = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
  let n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
  const l = Math.hypot(...n);
  if (l < 1e-12) return h > 0.04 ? [0, 1, 0] : surfaceNormal(f, Math.min(1 - h * 4, Math.max(h * 4, u)), Math.min(1 - h * 4, Math.max(h * 4, v)), h * 4, sgn);
  return n.map((x) => (sgn * x) / l);
}

const norm2 = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const cross2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const polyArea = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const lengths = (p) => { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return L; };

// Length-weighted normals keep flats flat and let the small bevels do the turning.
function profileNormals(p, closed, soft) {
  const n = p.length, seg = [];
  for (let i = 0; i < n - 1; i++) { const d = [p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]]; seg.push([d[1], -d[0], soft ? 1 : Math.hypot(d[0], d[1])]); }
  return p.map((_, i) => {
    const a = seg[i - 1] ?? (closed ? seg[n - 2] : seg[0]), b = seg[i] ?? (closed ? seg[0] : seg[n - 2]);
    const wa = soft ? 1 / (Math.hypot(a[0], a[1]) || 1) : a[2] , wb = soft ? 1 / (Math.hypot(b[0], b[1]) || 1) : b[2];
    return norm2([a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb]);
  });
}

/** Replace corners with small arcs so that edges catch the light. */
export function roundCorners(p, r, seg = 2, closed = false) {
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) { out.push(p[i]); continue; }
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const cos = (u[0] * v[0] + u[1] * v[1]) / (lu * lv || 1);
    if (cos < -0.93) { out.push(b); continue; }
    const k = Math.min(r, lu * 0.45, lv * 0.45), s = [b[0] + (u[0] / lu) * k, b[1] + (u[1] / lu) * k], e = [b[0] + (v[0] / lv) * k, b[1] + (v[1] / lv) * k];
    for (let j = 0; j <= seg; j++) { const t = j / seg, q = 1 - t; out.push([q * q * s[0] + 2 * q * t * b[0] + t * t * e[0], q * q * s[1] + 2 * q * t * b[1] + t * t * e[1]]); }
  }
  return out;
}
function subdivide(p, max) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / max - 1e-6)); for (let j = 1; j <= k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); }
  return out;
}
function subdividePath(pts, max, closed) {
  const out = [], n = pts.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], k = Math.max(1, Math.ceil(a.distanceTo(b) / max - 1e-6)); for (let j = 0; j < k; j++) out.push(a.clone().lerp(b, j / k)); }
  if (!closed) out.push(pts[n - 1]);
  return out;
}
/** Smooth curve through points (Catmull-Rom). Works in 2D and 3D. */
export function spline(p, per = 8, closed = false) {
  const n = p.length, out = [], g = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < per; j++) {
    const t = j / per, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
  }
  if (!closed) out.push(p[n - 1]);
  return out;
}

function packCharts(charts, W) { // shelves, tallest first
  const order = charts.map((_, i) => i).sort((a, b) => charts[b].h - charts[a].h || a - b);
  let x = 1, y = 1, row = 0;
  for (const i of order) { const c = charts[i]; if (x + c.w + 1 > W) { x = 1; y += row + 2; row = 0; } c.x = x; c.y = y; x += c.w + 2; row = Math.max(row, c.h); }
  return { height: Math.ceil((y + row + 1) / 64) * 64 };
}

export const T = (x, y, z) => new Matrix4().makeTranslation(x, y, z);
export const RX = (a) => new Matrix4().makeRotationX(a);
export const RY = (a) => new Matrix4().makeRotationY(a);
export const RZ = (a) => new Matrix4().makeRotationZ(a);
export const S = (x, y = x, z = x) => new Matrix4().makeScale(x, y, z);
export const chain = (...m) => m.reduce((a, b) => a.clone().multiply(b));
