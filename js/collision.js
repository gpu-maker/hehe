/* ==========================================================
   LAST WITHDRAWAL — collision.js
   Shared utilities, geometry batching, AABB collision world with
   spatial hashing + DDA raycasts, and a grid navmesh with A*.
   ========================================================== */
window.LW = window.LW || {};

/* ---------------- small utilities ---------------- */
LW.U = (function () {
  const colorCache = new Map();
  function C(hex) {
    let c = colorCache.get(hex);
    if (!c) { c = new THREE.Color(hex).convertSRGBToLinear(); colorCache.set(hex, c); }
    return c;
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  function angleDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
  function dampAngle(a, b, lambda, dt) { return a + angleDiff(a, b) * (1 - Math.exp(-lambda * dt)); }
  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function dist2D(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return Math.sqrt(dx * dx + dz * dz); }
  // seeded RNG so the city layout is identical every run
  function seeded(seed) { let s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function canvasTex(w, h, draw, srgb) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(cv);
    if (srgb !== false) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  return { C, clamp, lerp, damp, angleDiff, dampAngle, rand, randInt, pick, dist2D, seeded, canvasTex };
})();

/* ---------------- geometry batching (vertex-coloured) ---------------- */
LW.GeoBuilder = class {
  constructor() { this.parts = []; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1); }
  addGeom(geom, color, x, y, z, rx, ry, rz, sx, sy, sz) {
    this._e.set(rx || 0, ry || 0, rz || 0);
    this._q.setFromEuler(this._e);
    this._p.set(x || 0, y || 0, z || 0);
    this._s.set(sx || 1, sy || 1, sz || 1);
    this._m.compose(this._p, this._q, this._s);
    return this.addMatrix(geom, color, this._m);
  }
  addMatrix(geom, color, matrix) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.applyMatrix4(matrix);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = typeof color === 'number' || typeof color === 'string' ? LW.U.C(color) : color;
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    this.parts.push(g);
    return g;
  }
  box(w, h, d, color, x, y, z, ry, rx, rz) { return this.addGeom(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(rt, rb, h, seg, color, x, y, z, rx, ry, rz) { return this.addGeom(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz); }
  sphere(r, ws, hs, color, x, y, z, sx, sy, sz) { return this.addGeom(new THREE.SphereGeometry(r, ws, hs), color, x, y, z, 0, 0, 0, sx, sy, sz); }
  get empty() { return this.parts.length === 0; }
  build() { const g = LW.mergeGeometries(this.parts); this.parts = []; return g; }
};

LW.mergeGeometries = function (list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (g.attributes.color) col.set(g.attributes.color.array, o * 3);
    else col.fill(1, o * 3, (o + n) * 3);
    o += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
};

/* ---------------- collision world ---------------- */
LW.CollisionWorld = class {
  constructor(cellSize) {
    this.cell = cellSize || 8;
    this.boxes = [];
    this.grid = new Map();
    this._stamp = 1;
    this._q = [];
  }
  _key(ix, iz) { return (ix + 2048) * 4096 + (iz + 2048); }
  add(minX, minY, minZ, maxX, maxY, maxZ, opts) {
    const b = { minX, minY, minZ, maxX, maxY, maxZ, enabled: true, mat: 'concrete', blocksSight: true, nav: true, door: null, tag: '', _s: 0 };
    if (opts) Object.assign(b, opts);
    this.boxes.push(b);
    const c = this.cell;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++)
      for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
        const k = this._key(ix, iz);
        let arr = this.grid.get(k); if (!arr) { arr = []; this.grid.set(k, arr); }
        arr.push(b);
      }
    return b;
  }
  // centre/size helper
  addBox(cx, cy, cz, w, h, d, opts) { return this.add(cx - w / 2, cy - h / 2, cz - d / 2, cx + w / 2, cy + h / 2, cz + d / 2, opts); }
  query(minX, minZ, maxX, maxZ) {
    const out = this._q; out.length = 0;
    const s = ++this._stamp, c = this.cell;
    for (let ix = Math.floor(minX / c); ix <= Math.floor(maxX / c); ix++)
      for (let iz = Math.floor(minZ / c); iz <= Math.floor(maxZ / c); iz++) {
        const arr = this.grid.get(this._key(ix, iz)); if (!arr) continue;
        for (let i = 0; i < arr.length; i++) { const b = arr[i]; if (b._s !== s) { b._s = s; if (b.enabled) out.push(b); } }
      }
    return out;
  }
  /* Push a vertical cylinder (feet at pos.y) out of boxes. Returns true if collided. */
  resolveCylinder(pos, vel, radius, height, stepH) {
    let hit = false;
    const feet = pos.y;
    for (let pass = 0; pass < 3; pass++) {
      const list = this.query(pos.x - radius, pos.z - radius, pos.x + radius, pos.z + radius);
      let any = false;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.maxY <= feet + stepH || b.minY >= feet + height) continue;
        const cx = pos.x < b.minX ? b.minX : pos.x > b.maxX ? b.maxX : pos.x;
        const cz = pos.z < b.minZ ? b.minZ : pos.z > b.maxZ ? b.maxZ : pos.z;
        let dx = pos.x - cx, dz = pos.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        let nx, nz, pen;
        if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = radius - d; }
        else {
          // centre inside: exit along the shallowest axis
          const l = pos.x - b.minX, r = b.maxX - pos.x, n = pos.z - b.minZ, f = b.maxZ - pos.z;
          const m = Math.min(l, r, n, f);
          if (m === l) { nx = -1; nz = 0; pen = l + radius; } else if (m === r) { nx = 1; nz = 0; pen = r + radius; }
          else if (m === n) { nx = 0; nz = -1; pen = n + radius; } else { nx = 0; nz = 1; pen = f + radius; }
        }
        pos.x += nx * pen; pos.z += nz * pen;
        if (vel) { const vn = vel.x * nx + vel.z * nz; if (vn < 0) { vel.x -= vn * nx; vel.z -= vn * nz; } }
        hit = any = true;
      }
      if (!any) break;
    }
    return hit;
  }
  groundHeight(x, z, r, feet, stepH) {
    let g = 0;
    const list = this.query(x - r, z - r, x + r, z + r);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.maxY > feet + stepH || b.maxY <= g) continue;
      if (x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ) continue;
      g = b.maxY;
    }
    return g;
  }
  ceilingHeight(x, z, r, head) {
    let c = Infinity;
    const list = this.query(x - r, z - r, x + r, z + r);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.minY < head - 0.6 || b.minY >= c) continue;
      if (x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ) continue;
      c = b.minY;
    }
    return c;
  }
  /* Ray vs AABB slab test. Returns entry distance or -1, writes axis normal into this._n */
  _slab(b, ox, oy, oz, idx, idy, idz, maxT) {
    let t1 = (b.minX - ox) * idx, t2 = (b.maxX - ox) * idx;
    let tmin = Math.min(t1, t2), tmax = Math.max(t1, t2), ax = 0, sgn = t1 < t2 ? -1 : 1;
    t1 = (b.minY - oy) * idy; t2 = (b.maxY - oy) * idy;
    let lo = Math.min(t1, t2), hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; ax = 1; sgn = t1 < t2 ? -1 : 1; }
    if (hi < tmax) tmax = hi;
    t1 = (b.minZ - oz) * idz; t2 = (b.maxZ - oz) * idz;
    lo = Math.min(t1, t2); hi = Math.max(t1, t2);
    if (lo > tmin) { tmin = lo; ax = 2; sgn = t1 < t2 ? -1 : 1; }
    if (hi < tmax) tmax = hi;
    if (tmax < 0 || tmin > tmax || tmin > maxT) return -1;
    if (tmin < 0) { tmin = 0; }
    this._ax = ax; this._sg = sgn;
    return tmin;
  }
  /* DDA through the spatial hash. filter(box) => bool */
  raycast(ox, oy, oz, dx, dy, dz, maxDist, filter, out) {
    const c = this.cell;
    const idx = 1 / (dx || 1e-9), idy = 1 / (dy || 1e-9), idz = 1 / (dz || 1e-9);
    let ix = Math.floor(ox / c), iz = Math.floor(oz / c);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tdx = Math.abs(c * idx), tdz = Math.abs(c * idz);
    let tmx = dx > 0 ? ((ix + 1) * c - ox) * idx : (ix * c - ox) * idx;
    let tmz = dz > 0 ? ((iz + 1) * c - oz) * idz : (iz * c - oz) * idz;
    if (!isFinite(tmx)) tmx = Infinity; if (!isFinite(tmz)) tmz = Infinity;
    const s = ++this._stamp;
    let best = maxDist, bestBox = null, bax = 0, bsg = 0;
    let tCell = 0;
    for (let guard = 0; guard < 512; guard++) {
      const arr = this.grid.get(this._key(ix, iz));
      if (arr) {
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b._s === s) continue; b._s = s;
          if (!b.enabled || (filter && !filter(b))) continue;
          const t = this._slab(b, ox, oy, oz, idx, idy, idz, best);
          if (t >= 0 && t < best) { best = t; bestBox = b; bax = this._ax; bsg = this._sg; }
        }
      }
      const tNext = Math.min(tmx, tmz);
      if (bestBox && best <= tNext) break;
      if (tNext > maxDist) break;
      tCell = tNext;
      if (tmx < tmz) { ix += stepX; tmx += tdx; } else { iz += stepZ; tmz += tdz; }
    }
    if (!bestBox) return null;
    const r = out || {};
    r.t = best; r.box = bestBox;
    r.x = ox + dx * best; r.y = oy + dy * best; r.z = oz + dz * best;
    r.nx = bax === 0 ? bsg : 0; r.ny = bax === 1 ? bsg : 0; r.nz = bax === 2 ? bsg : 0;
    return r;
  }
  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < 0.01) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d, LW.CollisionWorld.sightFilter, this._losOut || (this._losOut = {}));
  }
};
LW.CollisionWorld.sightFilter = (b) => b.blocksSight;

/* ---------------- navigation grid + A* ---------------- */
LW.NavGrid = class {
  constructor(minX, minZ, size, cell) {
    this.minX = minX; this.minZ = minZ; this.cell = cell;
    this.w = Math.ceil(size / cell); this.h = this.w;
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);
    this.door = new Int16Array(n).fill(-1);
    this.doorPassable = () => true;
    // A* buffers
    this.g = new Float32Array(n); this.f = new Float32Array(n);
    this.parent = new Int32Array(n); this.visit = new Uint32Array(n); this.closed = new Uint32Array(n);
    this.heap = new Int32Array(n); this.heapLen = 0; this.stamp = 0;
  }
  toCell(x, z) { return [Math.floor((x - this.minX) / this.cell), Math.floor((z - this.minZ) / this.cell)]; }
  idx(ix, iz) { return iz * this.w + ix; }
  inside(ix, iz) { return ix >= 0 && iz >= 0 && ix < this.w && iz < this.h; }
  build(world, inflate) {
    const c = this.cell;
    for (const b of world.boxes) {
      if (!b.nav) continue;
      if (b.maxY < 0.55 || b.minY > 1.7) continue;
      const pad = b.door ? 0.05 : inflate;
      const x0 = Math.floor((b.minX - pad - this.minX) / c), x1 = Math.floor((b.maxX + pad - this.minX) / c);
      const z0 = Math.floor((b.minZ - pad - this.minZ) / c), z1 = Math.floor((b.maxZ + pad - this.minZ) / c);
      for (let ix = Math.max(0, x0); ix <= Math.min(this.w - 1, x1); ix++)
        for (let iz = Math.max(0, z0); iz <= Math.min(this.h - 1, z1); iz++) {
          const i = this.idx(ix, iz);
          if (b.door) { if (!this.blocked[i]) this.door[i] = b.door.id; }
          else { this.blocked[i] = 1; this.door[i] = -1; }
        }
    }
  }
  walkable(ix, iz) {
    if (!this.inside(ix, iz)) return false;
    const i = iz * this.w + ix;
    if (this.blocked[i]) return false;
    const d = this.door[i];
    return d < 0 || this.doorPassable(d);
  }
  walkableAt(x, z) { const c = this.toCell(x, z); return this.walkable(c[0], c[1]); }
  nearestWalkable(ix, iz, maxR) {
    if (this.walkable(ix, iz)) return [ix, iz];
    for (let r = 1; r <= maxR; r++)
      for (let dx = -r; dx <= r; dx++)
        for (let dz = -r; dz <= r; dz++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          if (this.walkable(ix + dx, iz + dz)) return [ix + dx, iz + dz];
        }
    return null;
  }
  _push(i) {
    const h = this.heap, f = this.f; let k = this.heapLen++; h[k] = i;
    while (k > 0) { const p = (k - 1) >> 1; if (f[h[p]] <= f[i]) break; h[k] = h[p]; h[p] = i; k = p; }
  }
  _pop() {
    const h = this.heap, f = this.f; const top = h[0]; const last = h[--this.heapLen];
    let k = 0; const n = this.heapLen;
    if (n > 0) {
      h[0] = last;
      for (;;) {
        const l = k * 2 + 1, r = l + 1; let m = k;
        if (l < n && f[h[l]] < f[h[m]]) m = l;
        if (r < n && f[h[r]] < f[h[m]]) m = r;
        if (m === k) break;
        const t = h[k]; h[k] = h[m]; h[m] = t; k = m;
      }
    }
    return top;
  }
  /* returns array of {x,z} waypoints (world space) or null */
  findPath(sx, sz, tx, tz, maxIter) {
    const sc = this.toCell(sx, sz), tc = this.toCell(tx, tz);
    const s = this.nearestWalkable(sc[0], sc[1], 4), t = this.nearestWalkable(tc[0], tc[1], 8);
    if (!s || !t) return null;
    const w = this.w;
    const start = s[1] * w + s[0], goal = t[1] * w + t[0];
    const st = ++this.stamp;
    this.heapLen = 0;
    const g = this.g, f = this.f, par = this.parent, vis = this.visit, clo = this.closed;
    const hx = t[0], hz = t[1];
    const H = (ix, iz) => { const dx = Math.abs(ix - hx), dz = Math.abs(iz - hz); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    g[start] = 0; f[start] = H(s[0], s[1]); par[start] = -1; vis[start] = st; this._push(start);
    let best = start, bestH = f[start], iter = 0; maxIter = maxIter || 40000;
    let found = false;
    while (this.heapLen > 0 && iter++ < maxIter) {
      const cur = this._pop();
      if (clo[cur] === st) continue;
      clo[cur] = st;
      if (cur === goal) { found = true; break; }
      const cx = cur % w, cz = (cur - cx) / w;
      const hc = H(cx, cz); if (hc < bestH) { bestH = hc; best = cur; }
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx, nz = cz + dz;
        if (!this.walkable(nx, nz)) continue;
        if (dx && dz && (!this.walkable(cx + dx, cz) || !this.walkable(cx, cz + dz))) continue;
        const ni = nz * w + nx;
        if (clo[ni] === st) continue;
        const ng = g[cur] + (dx && dz ? 1.4142 : 1);
        if (vis[ni] !== st || ng < g[ni]) {
          vis[ni] = st; g[ni] = ng; f[ni] = ng + H(nx, nz) * 1.05; par[ni] = cur; this._push(ni);
        }
      }
    }
    let end = found ? goal : best;
    const cells = [];
    for (let i = end; i !== -1 && cells.length < 4000; i = par[i]) cells.push(i);
    cells.reverse();
    // string-pull smoothing
    const pts = [];
    let anchor = 0;
    pts.push(cells[0]);
    for (let i = 2; i < cells.length; i++) {
      if (!this._cellLOS(cells[anchor], cells[i])) { anchor = i - 1; pts.push(cells[anchor]); }
    }
    if (cells.length > 1) pts.push(cells[cells.length - 1]);
    const c = this.cell;
    const out = pts.map(i => ({ x: this.minX + ((i % w) + 0.5) * c, z: this.minZ + (Math.floor(i / w) + 0.5) * c }));
    if (found) { out[out.length - 1] = { x: tx, z: tz }; if (!this.walkableAt(tx, tz)) out[out.length - 1] = { x: this.minX + (t[0] + 0.5) * c, z: this.minZ + (t[1] + 0.5) * c }; }
    out.partial = !found;
    return out;
  }
  _cellLOS(a, b) {
    const w = this.w;
    let x0 = a % w, z0 = Math.floor(a / w); const x1 = b % w, z1 = Math.floor(b / w);
    // supercover line: check a slightly fat line so smoothed paths do not graze corners
    const dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0);
    const sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
    let err = dx - dz, n = dx + dz + 2;
    while (n-- > 0) {
      if (!this.walkable(x0, z0)) return false;
      if (x0 === x1 && z0 === z1) return true;
      const e2 = 2 * err;
      if (e2 > -dz && e2 < dx) { if (!this.walkable(x0 + sx, z0) || !this.walkable(x0, z0 + sz)) return false; }
      if (e2 > -dz) { err -= dz; x0 += sx; }
      if (e2 < dx) { err += dx; z0 += sz; }
    }
    return true;
  }
  lineWalkable(ax, az, bx, bz) {
    const a = this.toCell(ax, az), b = this.toCell(bx, bz);
    if (!this.inside(a[0], a[1]) || !this.inside(b[0], b[1])) return false;
    return this._cellLOS(this.idx(a[0], a[1]), this.idx(b[0], b[1]));
  }
  randomWalkableNear(x, z, r, tries) {
    for (let i = 0; i < (tries || 12); i++) {
      const a = Math.random() * Math.PI * 2, d = Math.random() * r;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      if (this.walkableAt(px, pz)) return { x: px, z: pz };
    }
    return null;
  }
};
