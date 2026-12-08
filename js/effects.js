/* ==========================================================
   LAST WITHDRAWAL — effects.js
   Pooled VFX: GPU point particles (sparks, smoke, dust, blood, glass),
   tracers, muzzle flashes + lights, bullet-hole decals, ejected shells,
   flying cash bills.
   ========================================================== */
window.LW = window.LW || {};

LW.ParticleSystem = class {
  constructor(scene, max, additive) {
    this.max = max; this.alive = 0;
    this.px = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.size0 = new Float32Array(max); this.size1 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max);
    this.col = new Float32Array(max * 4); this.alpha0 = new Float32Array(max);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr); geo.setAttribute('rgba', this.colAttr); geo.setAttribute('size', this.sizeAttr);
    geo.setDrawRange(0, 0);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 }, uSoft: { value: additive ? 0.0 : 1.0 } },
      vertexShader: `
        attribute float size; attribute vec4 rgba; varying vec4 vC;
        uniform float uScale;
        void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `
        varying vec4 vC; uniform float uSoft;
        void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c) * 2.0;
          float a = uSoft > 0.5 ? smoothstep(1.0, 0.2, d) : smoothstep(1.0, 0.0, d);
          if (a <= 0.01) discard;
          gl_FragColor = vec4(vC.rgb, vC.a * a);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
      transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
    scene.add(this.points);
  }
  setScale(s) { this.mat.uniforms.uScale.value = s; }
  emit(x, y, z, vx, vy, vz, life, s0, s1, color, alpha, grav, drag) {
    if (this.alive >= this.max) return;
    const i = this.alive++;
    this.px[i * 3] = x; this.px[i * 3 + 1] = y; this.px[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life; this.size0[i] = s0; this.size1[i] = s1;
    this.col[i * 4] = color.r; this.col[i * 4 + 1] = color.g; this.col[i * 4 + 2] = color.b; this.alpha0[i] = alpha;
    this.grav[i] = grav || 0; this.drag[i] = drag || 0;
  }
  update(dt) {
    const P = this.posAttr.array, C = this.colAttr.array, S = this.sizeAttr.array;
    let i = 0;
    while (i < this.alive) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this._kill(i); continue; }
      const i3 = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr - this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      this.px[i3] += this.vel[i3] * dt; this.px[i3 + 1] += this.vel[i3 + 1] * dt; this.px[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.px[i3 + 1] < 0.02 && this.grav[i] > 0) { this.px[i3 + 1] = 0.02; this.vel[i3 + 1] *= -0.3; this.vel[i3] *= 0.6; this.vel[i3 + 2] *= 0.6; }
      const t = 1 - this.life[i] / this.maxLife[i];
      P[i3] = this.px[i3]; P[i3 + 1] = this.px[i3 + 1]; P[i3 + 2] = this.px[i3 + 2];
      C[i * 4] = this.col[i * 4]; C[i * 4 + 1] = this.col[i * 4 + 1]; C[i * 4 + 2] = this.col[i * 4 + 2];
      C[i * 4 + 3] = this.alpha0[i] * (1 - t) * Math.min(1, t * 8 + 0.3);
      S[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * t;
      i++;
    }
    this.points.geometry.setDrawRange(0, this.alive);
    this.posAttr.needsUpdate = this.colAttr.needsUpdate = this.sizeAttr.needsUpdate = true;
  }
  _kill(i) {
    const j = --this.alive;
    if (i === j) return;
    for (let k = 0; k < 3; k++) { this.px[i * 3 + k] = this.px[j * 3 + k]; this.vel[i * 3 + k] = this.vel[j * 3 + k]; }
    for (let k = 0; k < 4; k++) this.col[i * 4 + k] = this.col[j * 4 + k];
    this.life[i] = this.life[j]; this.maxLife[i] = this.maxLife[j]; this.size0[i] = this.size0[j]; this.size1[i] = this.size1[j];
    this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.alpha0[i] = this.alpha0[j];
  }
  clear() { this.alive = 0; this.points.geometry.setDrawRange(0, 0); }
};

LW.Effects = class {
  constructor(scene) {
    this.scene = scene;
    const C = LW.U.C;
    this.cols = { spark: C(0xffc36b), fire: C(0xff7a22), smoke: C(0x2c2c2e), dust: C(0x9c958a), blood: C(0x6e0b0b), glass: C(0xcfe8ff), white: C(0xffffff), flash: C(0xffd890), darkSmoke: C(0x111111), green: C(0x7dff9a) };
    this.add = new LW.ParticleSystem(scene, 900, true);
    this.norm = new LW.ParticleSystem(scene, 1200, false);

    // ---- tracers
    const tracerGeo = new THREE.BoxGeometry(1, 1, 1); tracerGeo.translate(0, 0, -0.5);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tracerMat.color.multiplyScalar(3);
    this.tracers = [];
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(tracerGeo, this.tracerMat); m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ mesh: m, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, d: 0, active: false, speed: 260 });
    }
    this._ti = 0;

    // ---- muzzle flashes
    const flashTex = LW.U.canvasTex(128, 128, (g, w, h) => {
      const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,240,1)'); grd.addColorStop(0.25, 'rgba(255,210,120,0.9)'); grd.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = grd; g.beginPath();
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 22 : 64; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
      g.fill();
    });
    this.flashes = [];
    for (let i = 0; i < 10; i++) {
      const sm = new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffffff });
      sm.color.setRGB(3, 2.6, 2);
      const s = new THREE.Sprite(sm); s.visible = false; scene.add(s);
      this.flashes.push({ s, t: 0 });
    }
    this._fi = 0;
    this.flashLights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 9, 2); scene.add(l);
      this.flashLights.push({ l, t: 0 });
    }
    this._li = 0;

    // ---- bullet holes (instanced decals)
    const holeTex = LW.U.canvasTex(64, 64, (g) => {
      const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grd.addColorStop(0, 'rgba(0,0,0,1)'); grd.addColorStop(0.3, 'rgba(20,18,15,0.95)'); grd.addColorStop(0.55, 'rgba(60,55,50,0.5)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    });
    const holeMat = new THREE.MeshStandardMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 });
    this.holes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.16), holeMat, 140);
    this.holes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.holes.frustumCulled = false; this.holes.receiveShadow = true;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 140; i++) this.holes.setMatrixAt(i, zero);
    scene.add(this.holes);
    this._hi = 0;

    // ---- shells
    const shellMat = new THREE.MeshStandardMaterial({ color: LW.U.C(0xc9a24a), metalness: 0.9, roughness: 0.3 });
    this.shellMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.02, 6), shellMat, 40);
    this.shellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shellMesh.frustumCulled = false;
    scene.add(this.shellMesh);
    this.shells = []; for (let i = 0; i < 40; i++) { this.shells.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, bounced: 0 }); this.shellMesh.setMatrixAt(i, zero); }
    this._si = 0;

    // ---- cash bills
    const billTex = LW.U.canvasTex(64, 32, (g) => { g.fillStyle = '#7fae74'; g.fillRect(0, 0, 64, 32); g.strokeStyle = '#2f5a2a'; g.lineWidth = 3; g.strokeRect(3, 3, 58, 26); g.fillStyle = '#2f5a2a'; g.beginPath(); g.arc(32, 16, 8, 0, 7); g.fill(); g.font = 'bold 10px sans-serif'; g.fillText('100', 6, 14); });
    const billMat = new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide, roughness: 0.8 });
    this.billMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.07), billMat, 60);
    this.billMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.billMesh.frustumCulled = false;
    scene.add(this.billMesh);
    this.bills = []; for (let i = 0; i < 60; i++) { this.bills.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), t: 0, target: null }); this.billMesh.setMatrixAt(i, zero); }
    this._bi = 0;

    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
    this._zero = zero;
  }
  setScale(h) { const s = h * 0.5; this.add.setScale(s); this.norm.setScale(s); }

  // ---------- emitters ----------
  muzzle(pos, dir, strong) {
    const f = this.flashes[this._fi = (this._fi + 1) % this.flashes.length];
    f.s.position.copy(pos).addScaledVector(dir, 0.05); f.s.visible = true; f.t = 0.05;
    const sc = strong ? 0.55 : 0.45; f.s.scale.set(sc, sc, sc); f.s.material.rotation = Math.random() * 6.28;
    const L = this.flashLights[this._li = (this._li + 1) % this.flashLights.length];
    L.l.position.copy(pos); L.l.intensity = strong ? 4 : 3; L.t = 0.05;
    for (let i = 0; i < 6; i++) {
      const sp = 4 + Math.random() * 6;
      this.add.emit(pos.x, pos.y, pos.z, dir.x * sp + (Math.random() - 0.5) * 2, dir.y * sp + (Math.random() - 0.5) * 2, dir.z * sp + (Math.random() - 0.5) * 2, 0.08 + Math.random() * 0.06, 0.05, 0.01, this.cols.spark, 1, 2, 4);
    }
    for (let i = 0; i < 2; i++) this.norm.emit(pos.x, pos.y, pos.z, dir.x * 1.2 + (Math.random() - 0.5) * 0.4, dir.y * 1.2 + 0.4, dir.z * 1.2, 0.5 + Math.random() * 0.3, 0.08, 0.45, this.cols.dust, 0.25, -0.3, 2);
  }
  tracer(from, to) {
    const t = this.tracers[this._ti = (this._ti + 1) % this.tracers.length];
    t.from.copy(from); t.dir.subVectors(to, from); t.len = t.dir.length(); t.dir.divideScalar(t.len || 1);
    t.d = 0; t.active = true; t.mesh.visible = true;
  }
  impact(p, n, kind) {
    const c = kind === 'glass' ? this.cols.glass : kind === 'metal' ? this.cols.spark : this.cols.dust;
    const count = kind === 'metal' ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const sp = 2 + Math.random() * 5;
      const vx = n.x * sp + (Math.random() - 0.5) * 4, vy = n.y * sp + Math.random() * 3, vz = n.z * sp + (Math.random() - 0.5) * 4;
      if (kind === 'metal') this.add.emit(p.x, p.y, p.z, vx, vy, vz, 0.2 + Math.random() * 0.25, 0.04, 0.01, c, 1, 9.8, 1);
      else this.norm.emit(p.x, p.y, p.z, vx, vy, vz, 0.4 + Math.random() * 0.4, kind === 'glass' ? 0.05 : 0.06, 0.03, c, 0.9, 9.8, 1);
    }
    this.add.emit(p.x, p.y, p.z, 0, 0, 0, 0.06, 0.25, 0.05, this.cols.spark, 0.8, 0, 0);
    for (let i = 0; i < 3; i++) this.norm.emit(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05, n.x * 0.8 + (Math.random() - 0.5) * 0.5, n.y * 0.8 + 0.3, n.z * 0.8 + (Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 0.5, 0.1, 0.5, this.cols.dust, 0.35, -0.2, 2.5);
    if (kind !== 'glass') this.decal(p, n);
  }
  blood(p, dir) {
    for (let i = 0; i < 10; i++) {
      const sp = 1 + Math.random() * 3;
      this.norm.emit(p.x, p.y, p.z, dir.x * sp + (Math.random() - 0.5) * 1.5, dir.y * sp + Math.random() * 1.5, dir.z * sp + (Math.random() - 0.5) * 1.5, 0.4 + Math.random() * 0.4, 0.06, 0.04, this.cols.blood, 0.95, 9.8, 1);
    }
    this.norm.emit(p.x, p.y, p.z, dir.x * 0.5, 0.2, dir.z * 0.5, 0.35, 0.12, 0.35, this.cols.blood, 0.5, 0, 3);
  }
  smoke(p, amount, dark) {
    for (let i = 0; i < amount; i++)
      this.norm.emit(p.x + (Math.random() - 0.5) * 0.3, p.y, p.z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 1 + Math.random() * 1.2, (Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 1.2, 0.35, 1.8, dark ? this.cols.darkSmoke : this.cols.smoke, dark ? 0.6 : 0.4, -0.4, 0.8);
  }
  fire(p) {
    this.add.emit(p.x + (Math.random() - 0.5) * 0.5, p.y, p.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.5, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.3, 0.5, 0.1, this.cols.fire, 0.9, -1, 1);
  }
  dust(p, amount, size) {
    for (let i = 0; i < amount; i++)
      this.norm.emit(p.x + (Math.random() - 0.5) * 0.6, p.y + 0.05, p.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2, Math.random() * 0.8, (Math.random() - 0.5) * 2, 0.6 + Math.random() * 0.5, size || 0.2, (size || 0.2) * 4, this.cols.dust, 0.3, -0.1, 2);
  }
  sparks(p, amount) {
    for (let i = 0; i < amount; i++)
      this.add.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 8, Math.random() * 5, (Math.random() - 0.5) * 8, 0.3 + Math.random() * 0.4, 0.06, 0.01, this.cols.spark, 1, 9.8, 0.5);
  }
  glassBurst(p, amount) {
    for (let i = 0; i < amount; i++)
      this.norm.emit(p.x + (Math.random() - 0.5), p.y + Math.random(), p.z + (Math.random() - 0.5), (Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4, 0.8 + Math.random() * 0.6, 0.06, 0.04, this.cols.glass, 0.9, 9.8, 0.5);
  }
  decal(p, n) {
    const i = this._hi = (this._hi + 1) % 140;
    this._v.set(p.x + n.x * 0.01, p.y + n.y * 0.01, p.z + n.z * 0.01);
    this._q.setFromUnitVectors(LW.Effects.Z, this._tmpN || (this._tmpN = new THREE.Vector3()).set(n.x, n.y, n.z));
    const s = 0.7 + Math.random() * 0.6; this._s.set(s, s, s);
    this._m.compose(this._v, this._q, this._s);
    this.holes.setMatrixAt(i, this._m); this.holes.instanceMatrix.needsUpdate = true;
  }
  shell(pos, right) {
    const s = this.shells[this._si = (this._si + 1) % this.shells.length];
    s.p.copy(pos); s.v.set(right.x * 2.2 + (Math.random() - 0.5), 2 + Math.random(), right.z * 2.2 + (Math.random() - 0.5));
    s.w.set(Math.random() * 30, Math.random() * 30, Math.random() * 30); s.t = 2.5; s.bounced = 0;
  }
  billBurst(from, target, count) {
    for (let k = 0; k < count; k++) {
      const b = this.bills[this._bi = (this._bi + 1) % this.bills.length];
      b.p.copy(from); b.p.x += (Math.random() - 0.5) * 0.4; b.p.z += (Math.random() - 0.5) * 0.4;
      b.v.set((Math.random() - 0.5) * 2, 2 + Math.random() * 1.5, (Math.random() - 0.5) * 2);
      b.w.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
      b.t = 0.9 + Math.random() * 0.3; b.target = target;
    }
  }
  clear() {
    this.add.clear(); this.norm.clear();
    for (const t of this.tracers) { t.active = false; t.mesh.visible = false; }
    for (let i = 0; i < 140; i++) this.holes.setMatrixAt(i, this._zero); this.holes.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 40; i++) { this.shells[i].t = 0; this.shellMesh.setMatrixAt(i, this._zero); } this.shellMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 60; i++) { this.bills[i].t = 0; this.billMesh.setMatrixAt(i, this._zero); } this.billMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt) {
    this.add.update(dt); this.norm.update(dt);
    for (const t of this.tracers) {
      if (!t.active) continue;
      t.d += t.speed * dt;
      const tail = Math.max(0, t.d - 3.5);
      if (tail >= t.len) { t.active = false; t.mesh.visible = false; continue; }
      const head = Math.min(t.d, t.len);
      t.mesh.position.copy(t.from).addScaledVector(t.dir, head);
      t.mesh.lookAt(this._v.copy(t.mesh.position).add(t.dir));
      t.mesh.scale.set(0.018, 0.018, Math.max(0.05, head - tail));
    }
    for (const f of this.flashes) { if (f.t > 0) { f.t -= dt; if (f.t <= 0) f.s.visible = false; } }
    for (const L of this.flashLights) { if (L.t > 0) { L.t -= dt; if (L.t <= 0) L.l.intensity = 0; } }
    let shellDirty = false;
    for (let i = 0; i < this.shells.length; i++) {
      const s = this.shells[i]; if (s.t <= 0) continue;
      shellDirty = true; s.t -= dt;
      if (s.t <= 0) { this.shellMesh.setMatrixAt(i, this._zero); continue; }
      s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt);
      const ground = LW.game && LW.game.world ? LW.game.world.groundHeight(s.p.x, s.p.z, 0.01, s.p.y + 0.05, 0.1) : 0;
      if (s.p.y < ground + 0.005) { s.p.y = ground + 0.005; if (s.v.y < -0.5 && s.bounced < 2) { s.bounced++; LW.Audio.shellDrop(s.p); } s.v.y = Math.abs(s.v.y) * 0.3; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.5); }
      s.r.x += s.w.x * dt; s.r.y += s.w.y * dt; s.r.z += s.w.z * dt;
      this._q.setFromEuler(s.r); this._s.set(1, 1, 1);
      this._m.compose(s.p, this._q, this._s); this.shellMesh.setMatrixAt(i, this._m);
    }
    if (shellDirty) this.shellMesh.instanceMatrix.needsUpdate = true;
    let billDirty = false;
    for (let i = 0; i < this.bills.length; i++) {
      const b = this.bills[i]; if (b.t <= 0) continue;
      billDirty = true; b.t -= dt;
      if (b.t <= 0) { this.billMesh.setMatrixAt(i, this._zero); continue; }
      if (b.target && b.t < 0.6) { this._v.copy(b.target).sub(b.p); b.v.lerp(this._v.multiplyScalar(4), Math.min(1, dt * 6)); }
      else { b.v.y -= 6 * dt; b.v.multiplyScalar(1 - dt * 1.5); }
      b.p.addScaledVector(b.v, dt);
      b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
      this._q.setFromEuler(b.r); const sc = Math.min(1, b.t * 3); this._s.set(sc, sc, sc);
      this._m.compose(b.p, this._q, this._s); this.billMesh.setMatrixAt(i, this._m);
    }
    if (billDirty) this.billMesh.instanceMatrix.needsUpdate = true;
  }
};
LW.Effects.Z = new THREE.Vector3(0, 0, 1);
