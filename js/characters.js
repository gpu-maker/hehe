/* ==========================================================
   LAST WITHDRAWAL — characters.js
   Procedural low-poly humanoid rig + animator, actor base class,
   ray-vs-actor hit tests and civilian AI (pedestrians, bank staff).
   ========================================================== */
window.LW = window.LW || {};

LW.charMaterial = null;
LW.getCharMaterial = function () {
  if (!LW.charMaterial) LW.charMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
  return LW.charMaterial;
};

/* ---------------- humanoid rig ---------------- */
LW.Humanoid = class {
  constructor(opts) {
    const o = this.o = Object.assign({
      skin: 0xc8977a, shirt: 0x5d6b7a, pants: 0x2d3440, shoes: 0x1a1a1a, hair: 0x2a1c12, hairStyle: 'short',
      hat: null, jacket: null, vest: null, gloves: null, mask: null, tie: null, belt: 0x1d1d1d, badge: false,
      glasses: false, scale: 1, build: 1, sleeves: 'long', collar: null, police: false, security: false
    }, opts);
    const mat = LW.getCharMaterial();
    const B = () => new LW.GeoBuilder();
    const mk = (b) => { const m = new THREE.Mesh(b.build(), mat); m.castShadow = true; m.receiveShadow = false; return m; };
    const torsoCol = o.jacket || o.shirt;
    const armCol = o.sleeves === 'short' ? o.skin : torsoCol;
    const w = o.build;

    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.body = new THREE.Group(); this.root.add(this.body); // scaled container
    this.body.scale.setScalar(o.scale);

    // ---- hips
    this.hips = new THREE.Group(); this.hips.position.y = 0.95; this.body.add(this.hips);
    let b = B();
    b.box(0.36 * w, 0.22, 0.23, o.pants, 0, -0.02, 0);
    b.box(0.36 * w, 0.06, 0.23, o.belt, 0, 0.07, 0);
    b.box(0.07, 0.05, 0.02, 0xb8a36a, 0, 0.07, 0.118);
    if (o.police) { b.box(0.08, 0.16, 0.08, 0x111111, -0.2 * w, -0.03, 0.02); b.box(0.06, 0.08, 0.05, 0x151515, 0.19 * w, 0.02, 0.06); b.box(0.05, 0.07, 0.04, 0x222222, 0.17 * w, 0.02, -0.09); }
    this.hips.add(mk(b));

    // ---- torso
    this.torso = new THREE.Group(); this.torso.position.y = 0.06; this.hips.add(this.torso);
    b = B();
    b.addGeom(new THREE.CylinderGeometry(0.2 * w, 0.17 * w, 0.32, 6), torsoCol, 0, 0.16, 0, 0, Math.PI / 6, 0, 1, 1, 0.62);
    b.box(0.46 * w, 0.24, 0.25, torsoCol, 0, 0.4, 0);
    b.box(0.5 * w, 0.08, 0.24, torsoCol, 0, 0.5, 0);
    if (o.jacket) {
      b.box(0.012, 0.42, 0.01, 0x0d0d0d, 0, 0.3, 0.128);                // zip
      b.box(0.3 * w, 0.07, 0.03, o.jacket, 0, 0.56, 0.08);              // collar
      b.box(0.1, 0.06, 0.01, 0x2c2c2c, 0.12 * w, 0.18, 0.12);          // pocket
      b.box(0.1, 0.06, 0.01, 0x2c2c2c, -0.12 * w, 0.18, 0.12);
    }
    if (o.hood) { b.box(0.3 * w, 0.14, 0.12, o.jacket || o.shirt, 0, 0.56, -0.13); b.box(0.24 * w, 0.1, 0.06, o.jacket || o.shirt, 0, 0.5, -0.17); }
    if (o.jacket) b.box(0.47 * w, 0.06, 0.27, 0x141518, 0, 0.02, 0); // jacket hem
    if (o.tie) { b.box(0.2, 0.32, 0.01, o.shirt, 0, 0.38, 0.126); b.box(0.05, 0.3, 0.012, o.tie, 0, 0.36, 0.133); }
    if (o.collar) b.box(0.22, 0.05, 0.05, o.collar, 0, 0.55, 0.1);
    if (o.vest) {
      b.box(0.44 * w, 0.4, 0.29, o.vest, 0, 0.33, 0);
      b.box(0.1, 0.1, 0.03, 0x262626, 0.11 * w, 0.24, 0.15);
      b.box(0.1, 0.1, 0.03, 0x262626, -0.11 * w, 0.24, 0.15);
    }
    if (o.badge) { b.box(0.06, 0.07, 0.015, 0xe0b84a, 0.11 * w, 0.43, o.vest ? 0.15 : 0.13); }
    if (o.police) {
      b.box(0.05, 0.09, 0.04, 0x111111, -0.17 * w, 0.48, 0.1);           // shoulder radio
      b.box(0.012, 0.06, 0.012, 0x111111, -0.17 * w, 0.55, 0.1);
      b.box(0.14, 0.03, 0.27, o.shirt, 0.21 * w, 0.52, 0);              // epaulettes
      b.box(0.14, 0.03, 0.27, o.shirt, -0.21 * w, 0.52, 0);
    }
    if (o.security) b.box(0.1, 0.04, 0.01, 0xd9d4c4, 0.12 * w, 0.42, 0.13);
    b.box(0.1, 0.08, 0.1, o.skin, 0, 0.58, 0); // neck
    this.torso.add(mk(b));
    if (o.backText) {
      const tex = LW.Humanoid.textTexture(o.backText, o.backTextColor || '#ffffff');
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8 }));
      pl.position.set(0, 0.42, -(o.vest ? 0.148 : 0.128)); pl.rotation.y = Math.PI; this.torso.add(pl);
    }

    // ---- head
    this.head = new THREE.Group(); this.head.position.y = 0.6; this.torso.add(this.head);
    b = B();
    b.box(0.2, 0.24, 0.22, o.skin, 0, 0.13, 0);
    b.box(0.17, 0.05, 0.2, o.skin, 0, 0.005, 0.005);                       // jaw
    b.box(0.03, 0.05, 0.04, o.skin, 0, 0.11, 0.12);                        // nose
    b.box(0.03, 0.06, 0.05, o.skin, 0.105, 0.12, 0); b.box(0.03, 0.06, 0.05, o.skin, -0.105, 0.12, 0); // ears
    b.box(0.035, 0.02, 0.01, 0x101010, 0.05, 0.155, 0.111); b.box(0.035, 0.02, 0.01, 0x101010, -0.05, 0.155, 0.111); // eyes
    b.box(0.05, 0.012, 0.01, 0x2a1810, 0.05, 0.185, 0.111); b.box(0.05, 0.012, 0.01, 0x2a1810, -0.05, 0.185, 0.111); // brows
    b.box(0.06, 0.012, 0.01, 0x7a4038, 0, 0.065, 0.111);                  // mouth
    if (o.glasses) { b.box(0.17, 0.035, 0.012, 0x0a0a0a, 0, 0.155, 0.118); }
    if (o.mask) {
      b.box(0.215, 0.11, 0.235, o.mask, 0, 0.06, 0.005);
      b.addGeom(new THREE.ConeGeometry(0.06, 0.1, 4), o.mask, 0, 0.03, -0.12, 0.6, 0, 0);
    }
    if (o.hat === 'beanie') {
      b.box(0.225, 0.11, 0.24, o.hatColor || 0x151515, 0, 0.255, -0.005);
      b.box(0.23, 0.04, 0.245, o.hatColor2 || 0x222222, 0, 0.215, -0.005);
    } else if (o.hat === 'police') {
      b.box(0.23, 0.07, 0.24, o.hatColor || 0x141b2b, 0, 0.27, 0);
      b.box(0.25, 0.06, 0.26, o.hatColor || 0x141b2b, 0, 0.32, 0.01);
      b.box(0.24, 0.02, 0.1, 0x0a0a0a, 0, 0.245, 0.15);
      b.box(0.24, 0.022, 0.245, 0x0a0a0a, 0, 0.235, 0);
      b.box(0.04, 0.045, 0.01, 0xe0b84a, 0, 0.29, 0.131);
    } else if (o.hat === 'cap') {
      b.box(0.225, 0.08, 0.235, o.hatColor || 0x8a2a2a, 0, 0.27, 0);
      b.box(0.2, 0.02, 0.12, o.hatColor || 0x8a2a2a, 0, 0.235, 0.16);
    } else {
      if (o.hairStyle === 'short') { b.box(0.215, 0.06, 0.235, o.hair, 0, 0.27, -0.005); b.box(0.215, 0.12, 0.04, o.hair, 0, 0.2, -0.1); }
      else if (o.hairStyle === 'long') { b.box(0.22, 0.07, 0.24, o.hair, 0, 0.27, -0.005); b.box(0.23, 0.3, 0.08, o.hair, 0, 0.12, -0.1); b.box(0.03, 0.2, 0.16, o.hair, 0.11, 0.14, -0.02); b.box(0.03, 0.2, 0.16, o.hair, -0.11, 0.14, -0.02); }
      else if (o.hairStyle === 'bun') { b.box(0.215, 0.06, 0.235, o.hair, 0, 0.27, -0.005); b.box(0.1, 0.09, 0.09, o.hair, 0, 0.27, -0.13); }
      else if (o.hairStyle === 'bald') { /* none */ }
    }
    this.head.add(mk(b));

    // ---- arms
    const armR = 0.24 * w;
    this.arms = [this._arm(1, armR, armCol, o, mk), this._arm(-1, -armR, armCol, o, mk)]; // [left, right]
    // ---- legs
    this.legs = [this._leg(1, o, mk), this._leg(-1, o, mk)];

    this.root.traverse(c => { if (c.isMesh) c.userData.actorRoot = this.root; });
    // animation state
    this.phase = Math.random() * 6; this.pose = {}; this.stepCb = null; this._lastStep = 0;
    this.deathT = 0;
  }
  _arm(side, x, col, o, mk) {
    const sh = new THREE.Group(); sh.rotation.order = 'YXZ'; sh.position.set(x, 0.47, 0); this.torso.add(sh);
    let b = new LW.GeoBuilder();
    b.addGeom(new THREE.CylinderGeometry(0.072, 0.06, 0.3, 6), col, 0, -0.14, 0);
    b.sphere(0.085, 6, 4, col, 0, -0.01, 0);
    b.sphere(0.062, 6, 4, col, 0, -0.29, 0);
    if (o.police && o.sleeves === 'short') b.box(0.13, 0.1, 0.12, o.shirt, 0, -0.04, 0);
    if (o.police) b.box(0.012, 0.06, 0.05, 0xe0b84a, side * 0.06, -0.08, 0);
    const upper = mk(b); sh.add(upper);
    const el = new THREE.Group(); el.position.y = -0.29; sh.add(el);
    b = new LW.GeoBuilder();
    const fcol = o.sleeves === 'short' ? o.skin : col;
    b.addGeom(new THREE.CylinderGeometry(0.06, 0.047, 0.27, 6), fcol, 0, -0.13, 0);
    if (o.jacket) b.addGeom(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 6), 0x111111, 0, -0.25, 0);
    el.add(mk(b));
    const hand = new THREE.Group(); hand.position.y = -0.27; el.add(hand);
    b = new LW.GeoBuilder();
    const hc = o.gloves || o.skin;
    b.box(0.075, 0.1, 0.05, hc, 0, -0.05, 0.005);
    b.box(0.025, 0.05, 0.03, hc, -side * 0.04, -0.035, 0.03);
    hand.add(mk(b));
    return { sh, el, hand };
  }
  _leg(side, o, mk) {
    const hip = new THREE.Group(); hip.position.set(side * 0.1 * o.build, -0.05, 0); this.hips.add(hip);
    let b = new LW.GeoBuilder();
    b.addGeom(new THREE.CylinderGeometry(0.105, 0.08, 0.44, 6), o.pants, 0, -0.21, 0);
    b.sphere(0.075, 6, 4, o.pants, 0, -0.42, 0);
    if (o.cargo) b.box(0.03, 0.12, 0.11, o.pants, side * 0.08, -0.22, 0);
    hip.add(mk(b));
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    b = new LW.GeoBuilder();
    b.addGeom(new THREE.CylinderGeometry(0.078, 0.06, 0.4, 6), o.pants, 0, -0.19, 0);
    knee.add(mk(b));
    const ankle = new THREE.Group(); ankle.position.y = -0.4; knee.add(ankle);
    b = new LW.GeoBuilder();
    b.box(0.125, 0.095, 0.27, o.shoes, 0, -0.035, 0.05);
    b.box(0.13, 0.03, 0.28, 0x0b0b0b, 0, -0.075, 0.05);
    ankle.add(mk(b));
    return { hip, knee, ankle };
  }
  attachRight(obj) { this.arms[1].hand.add(obj); }
  setVisible(v) { this.root.visible = v; }

  /* Procedural animation. s = { speed, sprint, airborne, aiming, pitch, armed, reload, recoil, handsUp, cower, sit, dead, lookYaw } */
  animate(dt, s) {
    const P = this.pose;
    const speed = s.speed || 0;
    if (s.dead) {
      this.deathT = Math.min(1, this.deathT + dt * 2.2);
      const e = 1 - Math.pow(1 - this.deathT, 3);
      this.root.rotation.x = -Math.PI / 2 * e * (s.deathDir || 1);
      this.body.position.y = 0.13 * e;
      this.body.position.z = -0.05 * e;
      const k = (a, b2) => a + (b2 - a) * Math.min(1, dt * 6);
      this.arms[0].sh.rotation.x = k(this.arms[0].sh.rotation.x, -2.6); this.arms[0].sh.rotation.z = k(this.arms[0].sh.rotation.z, 0.5);
      this.arms[1].sh.rotation.x = k(this.arms[1].sh.rotation.x, -2.3); this.arms[1].sh.rotation.z = k(this.arms[1].sh.rotation.z, -0.6);
      this.legs[0].hip.rotation.x = k(this.legs[0].hip.rotation.x, 0.1); this.legs[1].hip.rotation.x = k(this.legs[1].hip.rotation.x, -0.25);
      this.legs[0].knee.rotation.x = k(this.legs[0].knee.rotation.x, 0.3); this.legs[1].knee.rotation.x = k(this.legs[1].knee.rotation.x, 0.7);
      this.head.rotation.y = k(this.head.rotation.y, 0.6);
      return;
    }
    this.deathT = 0; this.root.rotation.x = 0; this.body.position.set(0, 0, 0);

    const moving = speed > 0.15;
    const stride = s.sprint ? 1.9 : speed > 3 ? 1.6 : 1.15;
    this.phase += dt * (speed / stride) * Math.PI;
    const ph = this.phase;
    const amp = Math.min(1, speed / 4.2) * (s.sprint ? 1.15 : 0.85);
    // footstep callback on each half-cycle
    const stepIdx = Math.floor(ph / Math.PI);
    if (moving && !s.airborne && stepIdx !== this._lastStep) { this._lastStep = stepIdx; if (this.stepCb) this.stepCb(s.sprint || speed > 3); }

    // ---- targets
    const T = { hipsY: 0.95, hipsX: 0, torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0,
      lSx: 0, lSy: 0, lSz: 0.08, lE: -0.15, rSx: 0, rSy: 0, rSz: -0.08, rE: -0.15,
      lH: 0, lK: 0, lA: 0, rH: 0, rK: 0, rA: 0, handRx: 0 };
    if (moving) {
      T.lH = Math.sin(ph) * amp; T.rH = -Math.sin(ph) * amp;
      T.lK = Math.max(0, Math.sin(ph - 1.6)) * amp * 1.6 + 0.05;
      T.rK = Math.max(0, Math.sin(ph + Math.PI - 1.6)) * amp * 1.6 + 0.05;
      T.lA = -T.lH * 0.3; T.rA = -T.rH * 0.3;
      T.hipsY = 0.95 - amp * 0.05 + Math.abs(Math.cos(ph)) * 0.05 * amp;
      T.torsoX = 0.04 + speed * 0.025 + (s.sprint ? 0.1 : 0);
      T.torsoY = Math.sin(ph) * 0.12 * amp;
      T.lSx = -Math.sin(ph) * amp * 0.9; T.rSx = Math.sin(ph) * amp * 0.9;
      T.lE = -0.3 - amp * 0.7; T.rE = -0.3 - amp * 0.7;
    } else {
      const br = Math.sin(performance.now() * 0.0015 + this.phase) * 0.012;
      T.torsoX = br; T.lSz = 0.1; T.rSz = -0.1;
    }
    if (s.airborne) { T.lH = -0.7; T.lK = 1.1; T.rH = 0.2; T.rK = 0.5; T.lSz = 0.5; T.rSz = -0.5; }

    if (s.sit) {
      T.hipsY = 0.55; T.lH = -1.45; T.rH = -1.45; T.lK = 1.45; T.rK = 1.45; T.lA = 0; T.rA = 0;
      T.lSx = -1.1; T.rSx = -1.1; T.lE = -0.4; T.rE = -0.4; T.lSy = -0.25; T.rSy = 0.25; T.torsoX = -0.05; T.torsoY = 0;
    } else if (s.cower) {
      T.hipsY = 0.5; T.lH = -1.6; T.rH = -1.4; T.lK = 2.3; T.rK = 2.1; T.lA = -0.6; T.rA = -0.6;
      T.torsoX = 0.55; T.headX = 0.3;
      T.lSx = -2.6; T.rSx = -2.6; T.lE = -2.0; T.rE = -2.0; T.lSy = -0.4; T.rSy = 0.4; T.lSz = 0.3; T.rSz = -0.3;
    } else if (s.handsUp) {
      T.lSx = -2.9; T.rSx = -2.9; T.lE = -0.5; T.rE = -0.5; T.lSz = 0.35; T.rSz = -0.35;
    } else if (s.armed) {
      const pitch = s.pitch || 0;
      if (s.reload >= 0) {
        const r = s.reload;
        T.rSx = -1.05; T.rSy = 0.55; T.rE = -1.25; T.handRx = 0.35;
        const down = r > 0.15 && r < 0.5, insert = r >= 0.5 && r < 0.75;
        T.lSx = down ? -0.2 : insert ? -0.85 : -0.95;
        T.lSy = down ? 0 : -0.45; T.lE = down ? -0.3 : -1.35; T.lSz = down ? 0.2 : 0.05;
        if (r > 0.78) { T.lSx = -1.25; T.lE = -1.5; T.handRx = 0.35 - (r - 0.78) * 2; }
        T.headX = 0.25;
      } else if (s.aiming) {
        const rec = (s.recoil || 0);
        T.rSx = -Math.PI / 2 - pitch - rec * 0.35; T.rSy = 0.32; T.rE = -0.08 - rec * 0.3; T.rSz = 0;
        T.lSx = -Math.PI / 2 - pitch - rec * 0.3 + 0.08; T.lSy = -0.62; T.lE = -0.55; T.lSz = 0;
        T.handRx = rec * 0.5;
        T.torsoX = Math.max(-0.35, Math.min(0.35, -pitch * 0.35)) + (moving ? 0.04 : 0); T.headX = -pitch * 0.55; T.torsoY = 0.2;
      } else {
        // low-ready: pistol held down and forward
        T.rSx = moving ? -0.5 + Math.sin(ph) * amp * 0.25 : -0.4; T.rSy = 0.15; T.rE = -0.6; T.rSz = -0.05;
        if (s.sprint) { T.rSx = -0.9 + Math.sin(ph) * 0.6; T.rE = -1.4; T.rSy = 0.35; }
        T.handRx = -0.15;
      }
    }
    if (s.lookYaw !== undefined && !s.aiming) T.headY = Math.max(-1, Math.min(1, s.lookYaw));

    // ---- apply with smoothing
    const k = 1 - Math.exp(-(s.armed && s.aiming ? 22 : 14) * dt);
    const L = (key, t) => { const c = P[key] === undefined ? t : P[key]; const v = c + (t - c) * k; P[key] = v; return v; };
    this.hips.position.y = L('hipsY', T.hipsY);
    this.torso.rotation.set(L('torsoX', T.torsoX), L('torsoY', T.torsoY), 0);
    this.head.rotation.set(L('headX', T.headX), L('headY', T.headY), 0);
    const al = this.arms[0], ar = this.arms[1];
    al.sh.rotation.set(L('lSx', T.lSx), L('lSy', T.lSy), L('lSz', T.lSz)); al.el.rotation.x = L('lE', T.lE);
    ar.sh.rotation.set(L('rSx', T.rSx), L('rSy', T.rSy), L('rSz', T.rSz)); ar.el.rotation.x = L('rE', T.rE);
    ar.hand.rotation.x = L('handRx', T.handRx);
    const ll = this.legs[0], lr = this.legs[1];
    ll.hip.rotation.x = L('lH', T.lH); ll.knee.rotation.x = L('lK', T.lK); ll.ankle.rotation.x = L('lA', T.lA);
    lr.hip.rotation.x = L('rH', T.rH); lr.knee.rotation.x = L('rK', T.rK); lr.ankle.rotation.x = L('rA', T.rA);
  }
};
LW.Humanoid._texCache = {};
LW.Humanoid.textTexture = function (text, color) {
  const key = text + color;
  if (LW.Humanoid._texCache[key]) return LW.Humanoid._texCache[key];
  const t = LW.U.canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = color; g.font = 'bold 46px Oswald, Impact, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); });
  LW.Humanoid._texCache[key] = t; return t;
};

/* ---------------- actor base ---------------- */
LW.Actor = class {
  constructor(team) {
    this.team = team; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.radius = 0.35; this.height = 1.8; this.hitR = 0.3;
    this.health = 100; this.maxHealth = 100; this.alive = true; this.model = null;
    this.onGround = true; this.deadTime = 0;
  }
  get headY() { return this.pos.y + this.height - 0.15; }
  chest(out) { return out.set(this.pos.x, this.pos.y + 1.3, this.pos.z); }
  head(out) { return out.set(this.pos.x, this.pos.y + 1.65, this.pos.z); }
  takeDamage() { }
};

/* Ray vs actor (vertical capsule approximation). Returns {actor, t, y, head} or null */
LW.rayActors = function (actors, o, d, maxT, ignore) {
  let best = null, bestT = maxT;
  const dxz2 = d.x * d.x + d.z * d.z;
  for (let i = 0; i < actors.length; i++) {
    const a = actors[i];
    if (!a.alive || a === ignore || a.hidden) continue;
    const r = a.hitR;
    // 2D circle test in XZ
    const fx = o.x - a.pos.x, fz = o.z - a.pos.z;
    let t;
    if (dxz2 < 1e-6) { if (fx * fx + fz * fz > r * r) continue; t = 0; }
    else {
      const bq = fx * d.x + fz * d.z, c = fx * fx + fz * fz - r * r;
      const disc = bq * bq - dxz2 * c;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      t = (-bq - sq) / dxz2;
      if (t < 0) t = (-bq + sq) / dxz2;
      if (t < 0) continue;
      // test entry; if above/below try exit as well
      let y = o.y + d.y * t;
      const lo = a.pos.y + 0.05, hi = a.pos.y + a.height * (a.crouchScale || 1);
      if (y < lo || y > hi) {
        const t2 = (-bq + sq) / dxz2; const y2 = o.y + d.y * t2;
        if (!(y2 >= lo && y2 <= hi)) continue;
        t = t2;
      }
    }
    if (t < bestT) {
      bestT = t;
      const y = o.y + d.y * t;
      best = { actor: a, t, y, head: y > a.pos.y + a.height * (a.crouchScale || 1) - 0.32 };
    }
  }
  return best;
};

/* ---------------- civilians ---------------- */
LW.CIV_PALETTE = {
  skin: [0xf1c7a5, 0xe0ac87, 0xc68b62, 0x9c6a45, 0x6e4a32, 0x4b3021],
  shirt: [0x9b3d3d, 0x3d6e9b, 0xd9c79c, 0x4b7a4f, 0x7a4b7a, 0xe1e1e1, 0x2c2c2c, 0xc77a2c, 0x5f8f99, 0xb85b7a],
  pants: [0x2d3440, 0x3a3a3a, 0x5a4a3a, 0x1f2a44, 0x6a6a5a, 0x2b2b2b],
  hair: [0x1a120c, 0x3b2a1a, 0x6b4a2a, 0xb08a5a, 0x2a2a2a, 0x8a8a8a]
};
LW.randomCivilianLook = function (extra) {
  const P = LW.CIV_PALETTE, pick = LW.U.pick;
  const style = pick(['short', 'short', 'long', 'bun', 'bald']);
  return Object.assign({
    skin: pick(P.skin), shirt: pick(P.shirt), pants: pick(P.pants), hair: pick(P.hair), hairStyle: style,
    hat: Math.random() < 0.15 ? 'cap' : null, hatColor: pick(P.shirt), sleeves: Math.random() < 0.4 ? 'short' : 'long',
    jacket: Math.random() < 0.3 ? pick([0x3b3024, 0x23303b, 0x4a4a4a, 0x6b2f2f]) : null,
    glasses: Math.random() < 0.15, scale: 0.94 + Math.random() * 0.1, build: 0.92 + Math.random() * 0.16, shoes: pick([0x1a1a1a, 0x5a3a22, 0xdddddd])
  }, extra || {});
};

LW.Civilian = class extends LW.Actor {
  constructor(game, look, kind) {
    super('civilian');
    this.game = game; this.kind = kind || 'ped';
    this.model = new LW.Humanoid(look);
    game.scene.add(this.model.root);
    this.state = 'walk'; this.stateT = 0; this.path = null; this.pi = 0;
    this.speed = 0; this.targetSpeed = 1.4; this.fear = 0; this.threat = new THREE.Vector3();
    this.home = new THREE.Vector3(); this.witnessT = -1; this.calledCops = false;
    this.health = 40; this.maxHealth = 40; this.repathT = 0;
    this.model.stepCb = (run) => { if (this.game.player && this.pos.distanceToSquared(this.game.player.pos) < 300) LW.Audio.footstep(this.pos, run, 'hard'); };
  }
  place(x, y, z, yaw) { this.pos.set(x, y, z); this.home.set(x, y, z); this.yaw = yaw || 0; this.sync(); }
  sync() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  scare(from, level) {
    if (!this.alive) return;
    this.threat.copy(from); this.fear = Math.max(this.fear, level);
    if (this.kind === 'bank' || this.kind === 'teller') { this.state = 'cower'; this.stateT = 0; return; }
    if (this.state !== 'flee') { this.state = 'flee'; this.stateT = 0; this.path = null; this.repathT = 0; }
  }
  takeDamage(amount, src, hit, dir) {
    if (!this.alive) return;
    this.health -= amount;
    this.game.effects.blood(hit, dir);
    if (this.health <= 0) {
      this.alive = false; this.state = 'dead'; this.deadTime = 0;
      this.deathDir = Math.random() < 0.5 ? 1 : 1;
      if (src === this.game.player) { this.game.wanted.civilianKilled(this.pos); this.game.stats.civs++; }
      this.game.civilians.scareAll(this.pos, 30, 1);
    } else this.scare(src ? src.pos : this.pos, 1);
  }
  update(dt) {
    const g = this.game;
    this.stateT += dt;
    let moveSpeed = 0, anim = { speed: 0 };
    if (!this.alive) {
      this.deadTime += dt;
      this.model.animate(dt, { dead: true, deathDir: 1 });
      return;
    }
    const nav = g.nav;
    const P = g.player;
    // notice the player's weapon / crimes
    if (this.state !== 'flee' && this.state !== 'cower' && P && P.alive && !P.inVehicle) {
      const d2 = this.pos.distanceToSquared(P.pos);
      if (d2 < 15 * 15 && P.aiming && this.game.world.lineOfSight(this.pos.x, this.pos.y + 1.6, this.pos.z, P.pos.x, P.pos.y + 1.5, P.pos.z)) {
        this.scare(P.pos, 0.8); if (this.witnessT < 0) this.witnessT = 0;
      }
    }
    if (this.witnessT >= 0 && !this.calledCops) {
      this.witnessT += dt;
      if (this.witnessT > 7 && this.alive) { this.calledCops = true; g.wanted.reportCrime(P.pos, 1, 'A witness called 911'); }
    }

    if (this.state === 'walk') {
      if (!this.path || this.pi >= this.path.length) {
        const dest = g.city.randomSidewalkPoint();
        this.path = nav.findPath(this.pos.x, this.pos.z, dest.x, dest.z, 12000); this.pi = 1;
        if (!this.path || this.path.length < 2) { this.state = 'idle'; this.stateT = 0; this.path = null; }
      }
      moveSpeed = 1.3;
      if (Math.random() < dt * 0.02) { this.state = 'idle'; this.stateT = 0; }
    } else if (this.state === 'idle') {
      if (this.stateT > 3 + Math.random() * 4 && this.kind === 'ped') { this.state = 'walk'; this.stateT = 0; }
    } else if (this.state === 'flee') {
      moveSpeed = 4.6;
      this.repathT -= dt;
      if (!this.path || this.pi >= this.path.length || this.repathT <= 0) {
        this.repathT = 4;
        const ax = this.pos.x - this.threat.x, az = this.pos.z - this.threat.z;
        const l = Math.hypot(ax, az) || 1;
        const tx = this.pos.x + ax / l * 30 + (Math.random() - 0.5) * 12, tz = this.pos.z + az / l * 30 + (Math.random() - 0.5) * 12;
        this.path = nav.findPath(this.pos.x, this.pos.z, tx, tz, 8000); this.pi = 1;
      }
      if (this.stateT > 12) { this.state = 'cower'; this.stateT = 0; }
    } else if (this.state === 'cower') {
      if (this.kind === 'ped' && this.stateT > 10) { this.state = 'walk'; this.fear = 0; this.path = null; }
    }

    // follow path
    if (moveSpeed > 0 && this.path && this.pi < this.path.length) {
      const wp = this.path[this.pi];
      const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z; const d = Math.hypot(dx, dz);
      if (d < 0.6) this.pi++;
      else {
        this.yaw = LW.U.dampAngle(this.yaw, Math.atan2(dx, dz), 8, dt);
        this.speed = LW.U.damp(this.speed, moveSpeed, 5, dt);
        this.vel.x = Math.sin(this.yaw) * this.speed; this.vel.z = Math.cos(this.yaw) * this.speed;
      }
    } else { this.speed = LW.U.damp(this.speed, 0, 8, dt); this.vel.x *= 0.8; this.vel.z *= 0.8; }
    if (moveSpeed > 0) {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      g.separate(this, dt);
      g.world.resolveCylinder(this.pos, this.vel, this.radius, this.height, 0.4);
      this.pos.y = LW.U.damp(this.pos.y, g.world.groundHeight(this.pos.x, this.pos.z, 0.2, this.pos.y, 0.45), 20, dt);
    }
    anim.speed = this.speed; anim.sprint = this.speed > 3.5;
    anim.cower = this.state === 'cower';
    anim.handsUp = this.kind !== 'ped' && this.state === 'cower' && this.fear < 0.9 && false;
    this.sync();
    this.model.animate(dt, anim);
  }
};

LW.CivilianManager = class {
  constructor(game) {
    this.game = game; this.list = [];
  }
  spawnAll() {
    const g = this.game;
    // street pedestrians
    for (let i = 0; i < 14; i++) {
      const p = g.city.randomSidewalkPoint();
      const c = new LW.Civilian(g, LW.randomCivilianLook(), 'ped');
      c.place(p.x, 0.15, p.z, Math.random() * 6.28);
      c.state = Math.random() < 0.8 ? 'walk' : 'idle';
      this.list.push(c);
    }
    // bank staff and customers
    for (const s of g.bank.npcSpots) {
      const look = s.kind === 'teller'
        ? LW.randomCivilianLook({ shirt: 0xe8e6e0, tie: LW.U.pick([0x7a1f2b, 0x1f3a7a, 0x2b2b2b]), pants: 0x2b2b2b, jacket: null, hat: null, sleeves: 'long' })
        : LW.randomCivilianLook();
      const c = new LW.Civilian(g, look, s.kind === 'teller' ? 'teller' : 'bank');
      c.place(s.x, s.y, s.z, s.yaw);
      c.state = 'idle';
      this.list.push(c);
    }
    for (const c of this.list) g.actors.push(c);
  }
  scareAll(pos, radius, level) {
    const r2 = radius * radius;
    for (const c of this.list) if (c.alive && c.pos.distanceToSquared(pos) < r2) c.scare(pos, level);
  }
  scareBank() { for (const c of this.list) if (c.alive && (c.kind === 'bank' || c.kind === 'teller')) c.scare(c.pos, 1); }
  addFleeing(look, pos, yaw, threat) {
    const c = new LW.Civilian(this.game, look, 'ped');
    c.place(pos.x, pos.y, pos.z, yaw);
    this.list.push(c); this.game.actors.push(c);
    c.scare(threat, 1);
    return c;
  }
  update(dt) {
    const P = this.game.player.pos;
    for (const c of this.list) {
      // distant culling of animation work
      const d2 = c.pos.distanceToSquared(P);
      c.model.root.visible = d2 < 160 * 160;
      if (!c.alive && c.deadTime > 1.2) { if (c.model.deathT >= 1) continue; }
      c.update(d2 > 120 * 120 ? dt * 0.5 + 0.0001 : dt);
    }
  }
  dispose() {
    for (const c of this.list) this.game.scene.remove(c.model.root);
    this.list.length = 0;
  }
};
