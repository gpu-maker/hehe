/* ==========================================================
   LAST WITHDRAWAL — vehicles.js
   Procedural low-poly cars (sedan, hatch, SUV, van, taxi, police,
   getaway muscle car), arcade bicycle-model physics with drift,
   collision (static, car-car, pedestrians), damage/smoke/fire,
   head/brake/reverse lights, police light bars + emergency light
   pool, AI driving controller, ambient traffic.
   ========================================================== */
window.LW = window.LW || {};

LW.CAR_TYPES = {
  sedan:  { length: 4.6, width: 1.86, height: 1.45, wheelBase: 2.72, wheelR: 0.34, maxSpeed: 36, accel: 11, mass: 1.2, grip: 7, steer: 0.6, health: 100, profile: 'sedan' },
  hatch:  { length: 4.0, width: 1.76, height: 1.48, wheelBase: 2.5, wheelR: 0.32, maxSpeed: 33, accel: 11, mass: 1.0, grip: 7, steer: 0.62, health: 90, profile: 'hatch' },
  suv:    { length: 4.85, width: 2.0, height: 1.82, wheelBase: 2.85, wheelR: 0.4, maxSpeed: 32, accel: 10, mass: 1.6, grip: 6.5, steer: 0.55, health: 130, profile: 'suv' },
  van:    { length: 5.2, width: 2.05, height: 2.2, wheelBase: 3.2, wheelR: 0.38, maxSpeed: 28, accel: 8, mass: 1.9, grip: 6, steer: 0.5, health: 140, profile: 'van' },
  taxi:   { length: 4.6, width: 1.86, height: 1.45, wheelBase: 2.72, wheelR: 0.34, maxSpeed: 35, accel: 11, mass: 1.2, grip: 7, steer: 0.6, health: 100, profile: 'sedan', taxi: true },
  police: { length: 4.85, width: 1.92, height: 1.5, wheelBase: 2.85, wheelR: 0.36, maxSpeed: 40, accel: 14, mass: 1.45, grip: 7.5, steer: 0.6, health: 160, profile: 'sedan', police: true },
  muscle: { length: 4.8, width: 1.98, height: 1.32, wheelBase: 2.85, wheelR: 0.37, maxSpeed: 46, accel: 16, mass: 1.35, grip: 7.5, steer: 0.62, health: 190, profile: 'muscle' }
};
LW.CAR_COLORS = [0xb8261c, 0x2a4a8a, 0xdedede, 0x1d1d1f, 0x6a6e74, 0x2e5a3a, 0xc8a038, 0x7a2a5a, 0x3a6a8a, 0x8a5a2a, 0xa8b0b8, 0x4a1a1a];

LW.CarModels = {
  cache: {},
  mats: null,
  initMats(env) {
    if (this.mats) return this.mats;
    const C = LW.U.C;
    this.mats = {
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.28, envMap: env, envMapIntensity: 1.1 }),
      trim: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.65, envMap: env, envMapIntensity: 0.4 }),
      glass: new THREE.MeshStandardMaterial({ color: C(0x3a4c5c), metalness: 0.35, roughness: 0.04, envMap: env, envMapIntensity: 2.2, transparent: true, opacity: 0.72, depthWrite: false }),
      headOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.8) }),
      headOff: new THREE.MeshStandardMaterial({ color: C(0xd8dde0), metalness: 0.8, roughness: 0.15, envMap: env }),
      tailOff: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.02, 0.02) }),
      tailOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.1, 0.05) }),
      revOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) }),
      revOff: new THREE.MeshStandardMaterial({ color: C(0xbfbfbf), roughness: 0.3 }),
      redOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.15, 0.1) }),
      redOff: new THREE.MeshStandardMaterial({ color: C(0x5a0e0e), roughness: 0.3, transparent: true, opacity: 0.85 }),
      blueOn: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.6, 4.5) }),
      blueOff: new THREE.MeshStandardMaterial({ color: C(0x0e1e5a), roughness: 0.3, transparent: true, opacity: 0.85 }),
      beam: new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      policeText: new THREE.MeshStandardMaterial({ map: LW.Humanoid.textTexture('POLICE', '#0d1a3a'), transparent: true, roughness: 0.4 }),
      taxiText: new THREE.MeshBasicMaterial({ map: LW.Humanoid.textTexture('TAXI', '#1a1a1a'), transparent: true })
    };
    return this.mats;
  },
  extrude(points, depth, bevel) {
    const s = new THREE.Shape();
    s.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2);
    return g;
  },
  build(type, color) {
    const key = type + '|' + color;
    if (this.cache[key]) return this.cache[key];
    const c = LW.CAR_TYPES[type];
    const L = c.length, Wd = c.width, H = c.height, hl = L / 2;
    const paint = new LW.GeoBuilder(), trim = new LW.GeoBuilder(), glass = new LW.GeoBuilder();
    const head = new LW.GeoBuilder(), tail = new LW.GeoBuilder(), rev = new LW.GeoBuilder();
    const dark = 0x1a1b1d, chrome = 0xb8bcc0;
    const prof = c.profile;
    const body = color;
    const base = 0.3;
    let belt = 0.88, cabF, cabR, wsL, rwL;
    if (prof === 'sedan') { cabF = 0.55; cabR = -1.15; wsL = 0.75; rwL = 0.6; }
    else if (prof === 'hatch') { cabF = 0.55; cabR = -1.75; wsL = 0.7; rwL = 0.25; belt = 0.9; }
    else if (prof === 'suv') { cabF = 0.85; cabR = -2.2; wsL = 0.6; rwL = 0.12; belt = 1.05; }
    else if (prof === 'van') { cabF = 1.7; cabR = -2.5; wsL = 0.65; rwL = 0.05; belt = 1.1; }
    else { cabF = 0.35; cabR = -1.0; wsL = 0.85; rwL = 0.75; belt = 0.82; }
    // lower body profile (z along length, y up)
    let lower;
    if (prof === 'van') lower = [[-hl, base], [hl, base], [hl, belt - 0.2], [hl - 0.1, belt], [cabF + 0.2, belt + 0.05], [-hl + 0.05, belt + 0.05], [-hl, belt - 0.1]];
    else lower = [[-hl, base + 0.05], [-hl + 0.1, base], [hl - 0.1, base], [hl, base + 0.08], [hl, belt - 0.22], [hl - 0.12, belt - 0.08], [cabF + 0.05, belt], [cabR - 0.05, belt], [-hl + 0.15, belt - 0.02], [-hl, belt - 0.16]];
    paint.addGeom(this.extrude(lower, Wd - 0.1, 0.05), body, 0, 0, 0);
    // cabin glass
    const cw = Wd - 0.28;
    const cab = [[cabF, belt - 0.02], [cabF - wsL, H - 0.04], [cabR + rwL, H - 0.04], [cabR, belt - 0.02]];
    glass.addGeom(this.extrude(cab, cw, 0.02), 0xffffff, 0, 0, 0);
    // roof + pillars (paint)
    const roofLen = (cabF - wsL) - (cabR + rwL);
    paint.box(cw + 0.02, 0.06, roofLen + 0.1, body, 0, H - 0.02, (cabF - wsL + cabR + rwL) / 2);
    const pillar = (z0, y0, z1, y1, side) => {
      const len = Math.hypot(z1 - z0, y1 - y0), ang = Math.atan2(z1 - z0, y1 - y0);
      paint.box(0.07, len, 0.08, body, side * (cw / 2 + 0.005), (y0 + y1) / 2, (z0 + z1) / 2, 0, ang);
    };
    for (const s of [-1, 1]) {
      pillar(cabF, belt, cabF - wsL, H - 0.04, s);
      pillar(cabR, belt, cabR + rwL, H - 0.04, s);
      const bz = (cabF - wsL + cabR + rwL) / 2 + (prof === 'van' ? 0.6 : 0.1);
      paint.box(0.07, H - belt, 0.12, body, s * (cw / 2 + 0.005), (H + belt) / 2, bz);
      if (prof === 'suv' || prof === 'van') paint.box(0.07, H - belt, 0.12, body, s * (cw / 2 + 0.005), (H + belt) / 2, bz - 1.1);
    }
    // bumpers, grille, skirts, mirrors, handles, plates
    trim.box(Wd + 0.02, 0.22, 0.2, dark, 0, base + 0.12, hl + 0.02);
    trim.box(Wd + 0.02, 0.22, 0.2, dark, 0, base + 0.12, -hl - 0.02);
    trim.box(Wd * 0.5, 0.16, 0.05, 0x0c0c0c, 0, belt - 0.32, hl + 0.02);
    for (let i = 0; i < 4; i++) trim.box(Wd * 0.48, 0.012, 0.06, chrome, 0, belt - 0.39 + i * 0.04, hl + 0.03);
    trim.box(0.42, 0.11, 0.02, 0xe8e8e0, 0, base + 0.14, hl + 0.13); trim.box(0.42, 0.11, 0.02, 0xe8e8e0, 0, base + 0.14, -hl - 0.13);
    trim.box(0.04, 0.1, L * 0.55, dark, Wd / 2 - 0.03, base + 0.08, 0); trim.box(0.04, 0.1, L * 0.55, dark, -Wd / 2 + 0.03, base + 0.08, 0);
    for (const s of [-1, 1]) {
      trim.box(0.18, 0.1, 0.14, dark, s * (Wd / 2 + 0.06), belt + 0.08, cabF - 0.1);
      trim.box(0.025, 0.03, 0.14, chrome, s * (Wd / 2 - 0.035), belt - 0.12, cabF - 0.75);
      trim.box(0.025, 0.03, 0.14, chrome, s * (Wd / 2 - 0.035), belt - 0.12, cabR + 0.4);
      // wheel arches
      for (const wz of [c.wheelBase / 2, -c.wheelBase / 2]) trim.box(0.06, 0.12, c.wheelR * 2.4, 0x101010, s * (Wd / 2 - 0.02), base + c.wheelR + 0.06, wz);
      // door seams
      trim.box(0.01, belt - base - 0.12, 0.012, 0x0a0a0a, s * (Wd / 2 - 0.045), (belt + base) / 2 + 0.03, cabF - wsL * 0.25);
      trim.box(0.01, belt - base - 0.12, 0.012, 0x0a0a0a, s * (Wd / 2 - 0.045), (belt + base) / 2 + 0.03, (cabF - wsL + cabR + rwL) / 2);
    }
    // interior: seats, dash, steering wheel
    trim.box(cw - 0.1, 0.25, 0.5, 0x101010, 0, belt - 0.05, cabF - 0.15);
    for (const s of [-1, 1]) { trim.box(0.5, 0.18, 0.55, 0x2a2622, s * 0.4, 0.55, -0.1); trim.box(0.5, 0.6, 0.12, 0x2a2622, s * 0.4, 0.85, -0.4); }
    trim.box(cw - 0.2, 0.18, 0.55, 0x2a2622, 0, 0.55, cabR + 0.55);
    trim.addGeom(new THREE.TorusGeometry(0.17, 0.025, 4, 12), 0x111111, 0.4, belt + 0.1, cabF - 0.45, -0.9, 0, 0);
    // lights
    for (const s of [-1, 1]) {
      head.box(0.36, 0.13, 0.06, 0xffffff, s * (Wd / 2 - 0.3), belt - 0.18, hl + 0.005);
      tail.box(0.38, 0.13, 0.06, 0xffffff, s * (Wd / 2 - 0.28), belt - 0.18, -hl - 0.005);
      rev.box(0.1, 0.08, 0.05, 0xffffff, s * (Wd / 2 - 0.58), belt - 0.18, -hl - 0.01);
      trim.box(0.14, 0.07, 0.04, 0xe08a1a, s * (Wd / 2 - 0.12), base + 0.3, hl + 0.06);
    }
    // type specifics
    if (prof === 'muscle') {
      paint.box(0.5, 0.08, 1.0, body, 0, belt + 0.03, hl - 0.85);
      trim.box(0.36, 0.05, 0.06, 0x0a0a0a, 0, belt + 0.07, hl - 0.38);
      paint.box(Wd - 0.15, 0.05, 0.34, body, 0, belt + 0.25, -hl + 0.2); // spoiler
      trim.box(0.05, 0.22, 0.12, dark, Wd / 2 - 0.25, belt + 0.12, -hl + 0.2); trim.box(0.05, 0.22, 0.12, dark, -Wd / 2 + 0.25, belt + 0.12, -hl + 0.2);
      for (const s of [-0.18, 0.18]) { trim.box(0.14, 0.012, L - 0.2, 0xe8e8e8, s, belt + 0.006, 0); trim.box(0.14, 0.012, roofLen + 0.05, 0xe8e8e8, s, H + 0.015, (cabF - wsL + cabR + rwL) / 2); }
      trim.cyl(0.05, 0.05, 0.2, 8, chrome, 0.45, base + 0.08, -hl - 0.05, Math.PI / 2); trim.cyl(0.05, 0.05, 0.2, 8, chrome, -0.45, base + 0.08, -hl - 0.05, Math.PI / 2);
    }
    if (c.taxi) {
      trim.box(0.7, 0.22, 0.28, 0xfff2a0, 0, H + 0.13, (cabF - wsL + cabR + rwL) / 2);
      for (const s of [-1, 1]) trim.box(0.1, 0.12, L * 0.5, 0x111111, s * (Wd / 2 - 0.005), belt - 0.15, -0.2);
    }
    let lightbar = null;
    if (c.police) {
      // livery: white doors, push bar, light bar base
      for (const s of [-1, 1]) paint.box(0.02, belt - base - 0.1, 2.0, 0xf0f0f0, s * (Wd / 2 - 0.035), (belt + base) / 2 + 0.03, -0.2);
      paint.box(cw - 0.06, 0.04, roofLen * 0.6, 0xf0f0f0, 0, H + 0.03, (cabF - wsL + cabR + rwL) / 2);
      trim.box(Wd * 0.75, 0.08, 0.08, 0x111111, 0, base + 0.42, hl + 0.2);
      trim.box(Wd * 0.75, 0.08, 0.08, 0x111111, 0, base + 0.15, hl + 0.2);
      for (const s of [-0.5, 0.5]) trim.box(0.08, 0.35, 0.12, 0x111111, s, base + 0.3, hl + 0.16);
      trim.box(1.25, 0.08, 0.3, 0x151515, 0, H + 0.07, (cabF - wsL + cabR + rwL) / 2 + 0.25);
      trim.cyl(0.01, 0.01, 0.7, 4, 0x111111, -0.5, H + 0.35, cabR + rwL - 0.1);
      lightbar = { z: (cabF - wsL + cabR + rwL) / 2 + 0.25, y: H + 0.17 };
    }
    // wheel geometry
    const wb = new LW.GeoBuilder();
    const wr = c.wheelR, ww = prof === 'muscle' ? 0.3 : 0.24;
    wb.addGeom(new THREE.CylinderGeometry(wr, wr, ww, 14), 0x111111, 0, 0, 0, 0, 0, Math.PI / 2);
    wb.addGeom(new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, ww + 0.02, 10), c.police ? 0x222222 : prof === 'muscle' ? 0x9a9da0 : 0xb0b4b8, 0, 0, 0, 0, 0, Math.PI / 2);
    for (let i = 0; i < 5; i++) wb.box(ww + 0.04, wr * 0.9, 0.05, 0x2a2a2a, 0, 0, 0, 0, i * Math.PI / 5);
    wb.addGeom(new THREE.CylinderGeometry(wr * 0.15, wr * 0.15, ww + 0.05, 6), 0x777777, 0, 0, 0, 0, 0, Math.PI / 2);
    const out = { paint: paint.build(), trim: trim.build(), glass: glass.build(), head: head.build(), tail: tail.build(), rev: rev.build(), wheel: wb.build(), lightbar };
    this.cache[key] = out;
    return out;
  }
};

/* ---------------- vehicle ---------------- */
LW.Vehicle = class {
  constructor(game, type, color, x, z, yaw) {
    this.game = game; this.type = type; this.cfg = LW.CAR_TYPES[type];
    this.color = color;
    const M = LW.CarModels.initMats(game.envMap), G = LW.CarModels.build(type, color);
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    const mk = (geo, mat, shadow) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!shadow; m.receiveShadow = !!shadow; this.body.add(m); return m; };
    mk(G.paint, M.paint, true); mk(G.trim, M.trim, true);
    const gl = mk(G.glass, M.glass, false); gl.renderOrder = 6;
    this.headMesh = mk(G.head, M.headOff); this.tailMesh = mk(G.tail, M.tailOff); this.revMesh = mk(G.rev, M.revOff);
    // wheels
    this.wheels = [];
    const c = this.cfg;
    for (const [sx, sz, front] of [[1, 1, true], [-1, 1, true], [1, -1, false], [-1, -1, false]]) {
      const piv = new THREE.Group(); piv.position.set(sx * (c.width / 2 - 0.12), c.wheelR, sz * c.wheelBase / 2);
      const w = new THREE.Mesh(G.wheel, M.trim); w.castShadow = true; piv.add(w);
      this.root.add(piv); this.wheels.push({ piv, mesh: w, front });
    }
    // police light bar + door text
    if (c.police) {
      const lb = G.lightbar;
      this.redMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.13, 0.24), M.redOff); this.redMesh.position.set(0.3, lb.y, lb.z);
      this.blueMesh = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.13, 0.24), M.blueOff); this.blueMesh.position.set(-0.3, lb.y, lb.z);
      this.body.add(this.redMesh); this.body.add(this.blueMesh);
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.28), M.policeText);
        t.position.set(s * (c.width / 2 - 0.02), 0.62, -0.2); t.rotation.y = s * Math.PI / 2; this.body.add(t);
      }
      this.grilleRed = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.04), M.redOff); this.grilleRed.position.set(0.25, 0.68, c.length / 2 + 0.03); this.body.add(this.grilleRed);
      this.grilleBlue = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.04), M.blueOff); this.grilleBlue.position.set(-0.25, 0.68, c.length / 2 + 0.03); this.body.add(this.grilleBlue);
    }
    if (c.taxi) { const t = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.16), M.taxiText); t.position.set(0, c.height + 0.13, -0.15 - 0.15); t.rotation.y = Math.PI; this.body.add(t); const t2 = t.clone(); t2.rotation.y = 0; t2.position.z += 0.3; this.body.add(t2); }
    // headlight beams (fake volumetric)
    const beamGeo = LW.Vehicle.beamGeo || (LW.Vehicle.beamGeo = (() => { const gg = new THREE.ConeGeometry(1.6, 9, 10, 1, true); gg.translate(0, -4.5, 0); gg.rotateX(-Math.PI / 2); return gg; })());
    this.beams = [];
    for (const s of [-1, 1]) { const b = new THREE.Mesh(beamGeo, M.beam); b.position.set(s * (c.width / 2 - 0.3), 0.72, c.length / 2 + 0.05); b.rotation.x = 0.06; b.visible = false; b.renderOrder = 7; this.body.add(b); this.beams.push(b); }
    // seat anchor
    this.seat = new THREE.Object3D(); this.seat.position.set(0.4, 0.02, -0.15); this.body.add(this.seat);
    this.passengerSeat = new THREE.Object3D(); this.passengerSeat.position.set(-0.4, 0.02, -0.15); this.body.add(this.passengerSeat);
    game.scene.add(this.root);
    // physics state
    this.pos = new THREE.Vector3(x, 0.15, z); this.yaw = yaw || 0; this.vel = new THREE.Vector3();
    this.speed = 0; this.yawRate = 0; this.steer = 0; this.throttle = 0; this.brake = 0; this.handbrake = false;
    this.health = c.health; this.maxHealth = c.health; this.dead = false; this.driver = null; this.npcDriverModel = null;
    this.siren = false; this.lightsOn = false; this.braking = false; this.reversing = false;
    this.wheelSpin = 0; this.pitch = 0; this.roll = 0; this.groundY = 0.15;
    this.ai = null; this.stuckT = 0; this.reverseT = 0; this.horn = false; this.lastCrash = 0;
    this.circles = [];
    const n = Math.max(2, Math.round(c.length / c.width));
    for (let i = 0; i < n; i++) this.circles.push(-c.length / 2 + c.width / 2 + i * (c.length - c.width) / (n - 1));
    this.radius = c.width / 2;
    this.boundR = Math.hypot(c.length / 2, c.width / 2);
    this.sync();
  }
  forward(out) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  right(out) { return out.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw)); }
  setDriver(d) {
    this.driver = d;
    this.lightsOn = !!d || this.lightsOn;
    if (d && this.npcDriverModel) this.npcDriverModel.root.visible = false;
  }
  addNpcDriver(look) {
    const h = new LW.Humanoid(look);
    h.animate(0.016, { sit: true });
    for (let i = 0; i < 20; i++) h.animate(0.05, { sit: true });
    h.arms[0].sh.rotation.set(-1.25, -0.3, 0.1); h.arms[0].el.rotation.x = -0.5;
    h.arms[1].sh.rotation.set(-1.25, 0.3, -0.1); h.arms[1].el.rotation.x = -0.5;
    this.seat.add(h.root);
    this.npcDriverModel = h; this.npcLook = look;
    this.driver = 'npc'; this.lightsOn = true;
  }
  ejectDriver(threat) {
    if (this.driver !== 'npc' && this.driver !== 'police') return;
    const g = this.game;
    const r = this.right(new THREE.Vector3());
    const p = this.pos.clone().addScaledVector(r, -(this.cfg.width / 2 + 0.8));
    p.y = g.world.groundHeight(p.x, p.z, 0.2, p.y + 1, 1);
    if (this.npcDriverModel) { this.seat.remove(this.npcDriverModel.root); this.npcDriverModel = null; }
    if (this.policeCrew) { g.police.deployCrew(this, threat); return; }
    else if (this.npcLook) g.civilians.addFleeing(this.npcLook, p, this.yaw, threat || this.pos);
    this.driver = null; this.ai = null;
    g.wanted.carjack(this.pos);
  }
  takeDamage(amount, src, point) {
    if (this.dead) return;
    this.health -= amount;
    if (this.health <= 0) {
      this.health = 0; this.dead = true; this.siren = false;
      LW.Audio.explosionSmall(this.pos);
      this.game.effects.sparks(this.pos.clone().setY(this.pos.y + 1), 30);
      this.game.effects.smoke(this.pos.clone().setY(this.pos.y + 1), 10, true);
      if (this.driver === 'npc') this.ejectDriver(src ? src.pos : this.pos);
      if (this.driver === this.game.player) this.game.ui.toast('Your ride is on fire — get out!', 'red');
      if (this.policeCrew && this.policeCrew.length) this.game.police.deployCrew(this, src ? src.pos : this.pos);
    }
    if (this.ai && this.ai.onDamaged) this.ai.onDamaged(src);
  }
  sync() {
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);
    this.body.rotation.set(this.pitch, 0, this.roll);
  }
  /* inputs: throttle -1..1, steer -1..1 (+left), brake 0..1, handbrake */
  physics(dt) {
    const c = this.cfg;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    let vF = this.vel.x * fx + this.vel.z * fz;
    let vR = this.vel.x * rx + this.vel.z * rz;
    let thr = this.dead ? 0 : this.throttle;
    const healthK = 0.55 + 0.45 * (this.health / this.maxHealth);
    this.braking = false; this.reversing = false;
    if (thr > 0) {
      if (vF < -0.5) { vF += Math.min(-vF, 22 * dt); this.braking = true; }
      else { const lim = c.maxSpeed * healthK; vF += c.accel * thr * dt * Math.max(0.12, 1 - (vF / lim) * (vF / lim)); }
    } else if (thr < 0) {
      if (vF > 0.5) { vF -= Math.min(vF, 24 * dt); this.braking = true; }
      else { vF = Math.max(-11, vF - c.accel * 0.6 * -thr * dt); this.reversing = true; }
    }
    if (this.brake > 0) { const b = 26 * this.brake * dt; vF = Math.abs(vF) < b ? 0 : vF - Math.sign(vF) * b; this.braking = true; }
    // drag + rolling resistance
    vF -= vF * 0.12 * dt + Math.sign(vF) * Math.min(Math.abs(vF), (thr === 0 ? 2.2 : 0.4) * dt);
    if (this.handbrake) { vF -= Math.sign(vF) * Math.min(Math.abs(vF), 7 * dt); this.braking = true; }
    // lateral grip (drift with handbrake)
    const grip = this.handbrake ? 1.4 : c.grip * (Math.abs(vF) > 25 ? 0.85 : 1);
    vR *= Math.exp(-grip * dt);
    // steering
    const sp = Math.abs(vF);
    const steerAngle = this.steer * c.steer * (1 / (1 + sp * 0.045));
    let targetYawRate = (vF / c.wheelBase) * Math.tan(steerAngle);
    if (this.handbrake && sp > 4) targetYawRate *= 1.6;
    this.yawRate = LW.U.damp(this.yawRate, targetYawRate, 10, dt);
    this.yaw += this.yawRate * dt;
    const nfx = Math.sin(this.yaw), nfz = Math.cos(this.yaw);
    this.vel.x = nfx * vF + (-nfz) * vR;
    this.vel.z = nfz * vF + nfx * vR;
    this.speed = vF;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    // visual dynamics
    this.wheelSpin += vF / c.wheelR * dt;
    const accelVis = (vF - (this._lastVF || 0)) / Math.max(dt, 1e-3); this._lastVF = vF;
    this.pitch = LW.U.damp(this.pitch, LW.U.clamp(-accelVis * 0.004, -0.05, 0.05), 6, dt);
    this.roll = LW.U.damp(this.roll, LW.U.clamp(-this.yawRate * vF * 0.004, -0.06, 0.06), 6, dt);
    // skid smoke
    if ((Math.abs(vR) > 5 || (this.handbrake && sp > 8)) && Math.random() < 0.6) {
      const r = this._sv || (this._sv = new THREE.Vector3());
      for (const s of [-1, 1]) { r.set(this.pos.x - nfx * c.wheelBase / 2 + nfz * s * c.width / 2 * -1, this.pos.y + 0.1, this.pos.z - nfz * c.wheelBase / 2 + nfx * s * c.width / 2); this.game.effects.dust(r, 1, 0.35); }
    }
  }
  collideStatic(dt) {
    const W = this.game.world, c = this.cfg;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const r = this.radius;
    const gy = this.pos.y;
    let impact = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const off of this.circles) {
        const cx = this.pos.x + fx * off, cz = this.pos.z + fz * off;
        const list = W.query(cx - r, cz - r, cx + r, cz + r);
        for (const b of list) {
          if (b.maxY <= gy + 0.42 || b.minY >= gy + c.height) continue;
          const px = cx < b.minX ? b.minX : cx > b.maxX ? b.maxX : cx;
          const pz = cz < b.minZ ? b.minZ : cz > b.maxZ ? b.maxZ : cz;
          let dx = cx - px, dz = cz - pz; const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          let nx, nz, pen;
          if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = r - d; }
          else { const l = cx - b.minX, rr = b.maxX - cx, n = cz - b.minZ, f = b.maxZ - cz; const m = Math.min(l, rr, n, f); if (m === l) { nx = -1; nz = 0; pen = l + r; } else if (m === rr) { nx = 1; nz = 0; pen = rr + r; } else if (m === n) { nx = 0; nz = -1; pen = n + r; } else { nx = 0; nz = 1; pen = f + r; } }
          this.pos.x += nx * pen; this.pos.z += nz * pen;
          const vn = this.vel.x * nx + this.vel.z * nz;
          if (vn < 0) {
            impact = Math.max(impact, -vn);
            this.vel.x -= 1.25 * vn * nx; this.vel.z -= 1.25 * vn * nz;
            this.vel.x *= 0.92; this.vel.z *= 0.92;
            // glancing blows rotate the car a little
            const side = (this.vel.x * -fz + this.vel.z * fx);
            this.yawRate += Math.sign(off) * side * 0.02;
          }
        }
      }
    }
    if (impact > 0) this.speed = this.vel.x * fx + this.vel.z * fz;
    if (impact > 4) this.onCrash(impact);
  }
  onCrash(impact) {
    const g = this.game;
    if (g.time - this.lastCrash < 0.3) return;
    this.lastCrash = g.time;
    LW.Audio.crash(this.pos, impact);
    if (impact > 8) { g.effects.sparks(this.pos.clone().setY(this.pos.y + 0.6), Math.min(20, impact | 0)); this.takeDamage((impact - 6) * 2.2, null); }
    if (this.driver === g.player) { g.camera3p.shake(Math.min(0.8, impact * 0.04)); if (impact > 16) g.player.takeDamage((impact - 16) * 1.5, null); }
  }
  updateGround(dt) {
    const g = this.game.world.groundHeight(this.pos.x, this.pos.z, 0.6, this.pos.y + 0.05, 0.36);
    this.groundY = g;
    this.pos.y = LW.U.damp(this.pos.y, g, 14, dt);
  }
  updateVisuals(dt, t) {
    const M = LW.CarModels.mats;
    for (const w of this.wheels) {
      w.mesh.rotation.x = this.wheelSpin;
      if (w.front) w.piv.rotation.y = this.steer * this.cfg.steer * 0.8;
    }
    const lit = this.lightsOn && !this.dead;
    this.headMesh.material = lit ? M.headOn : M.headOff;
    this.tailMesh.material = (this.braking && !this.dead) || (lit && this.braking) ? M.tailOn : lit ? M.tailOff : M.tailOff;
    this.revMesh.material = this.reversing && !this.dead ? M.revOn : M.revOff;
    const beam = lit && this.driver;
    if (this.beams[0].visible !== !!beam) { this.beams[0].visible = this.beams[1].visible = !!beam; }
    if (this.redMesh) {
      const on = this.siren && !this.dead;
      const ph = (t * 7) % 2;
      const flashA = on && ph < 1 && (t * 14 % 1 < 0.6), flashB = on && ph >= 1 && (t * 14 % 1 < 0.6);
      this.redMesh.material = flashA ? M.redOn : M.redOff;
      this.blueMesh.material = flashB ? M.blueOn : M.blueOff;
      this.grilleRed.material = flashB ? M.redOn : M.redOff;
      this.grilleBlue.material = flashA ? M.blueOn : M.blueOff;
      this.flashA = flashA; this.flashB = flashB;
    }
    // damage effects
    if (this.health < this.maxHealth * 0.35 || this.dead) {
      const hood = this._hood || (this._hood = new THREE.Vector3());
      hood.set(this.pos.x + Math.sin(this.yaw) * this.cfg.length * 0.35, this.pos.y + 1.0, this.pos.z + Math.cos(this.yaw) * this.cfg.length * 0.35);
      if (Math.random() < dt * (this.dead ? 14 : 6)) this.game.effects.smoke(hood, 1, this.dead || this.health < this.maxHealth * 0.15);
      if (this.dead && Math.random() < dt * 25) this.game.effects.fire(hood);
    }
    this.sync();
  }
};

/* ---------------- driving controller for AI ---------------- */
LW.driveToward = function (v, tx, tz, desired, dt, opts) {
  const dx = tx - v.pos.x, dz = tz - v.pos.z;
  const dist = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz);
  let diff = LW.U.angleDiff(v.yaw, bearing);
  // reverse-out manoeuvre when stuck
  if (v.reverseT > 0) {
    v.reverseT -= dt;
    v.throttle = -1; v.steer = -Math.sign(diff || 1) * 1; v.brake = 0; v.handbrake = false;
    return dist;
  }
  // obstacle feelers
  const W = v.game.world;
  const f = 4 + Math.abs(v.speed) * 0.6;
  const filt = LW.driveToward.filter;
  let avoid = 0;
  for (const side of [-1, 1]) {
    const a = v.yaw + side * 0.35;
    const h = W.raycast(v.pos.x, v.pos.y + 0.8, v.pos.z, Math.sin(a), 0, Math.cos(a), f, filt, LW.driveToward._h);
    if (h) avoid -= side * (1 - h.t / f);
  }
  let steer = LW.U.clamp(diff * 2.0, -1, 1) + avoid * 1.2;
  v.steer = LW.U.damp(v.steer, LW.U.clamp(steer, -1, 1), 10, dt);
  const turnK = LW.U.clamp(1 - Math.abs(diff) * 0.7, 0.25, 1);
  let target = desired * turnK;
  if (opts && opts.arrive && dist < opts.arrive) target = Math.min(target, dist * 0.8);
  const vF = v.speed;
  if (Math.abs(diff) > 2.2 && dist < 25 && vF < 6) { v.throttle = -1; v.steer = -Math.sign(diff); v.brake = 0; }
  else if (vF < target - 0.5) { v.throttle = 1; v.brake = 0; }
  else if (vF > target + 2) { v.throttle = 0; v.brake = LW.U.clamp((vF - target) / 8, 0.2, 1); }
  else { v.throttle = 0.3; v.brake = 0; }
  v.handbrake = false;
  // stuck detection
  if (v.throttle > 0.5 && Math.abs(vF) < 1) { v.stuckT += dt; if (v.stuckT > 1.3) { v.stuckT = 0; v.reverseT = 1.1; } }
  else v.stuckT = Math.max(0, v.stuckT - dt);
  return dist;
};
LW.driveToward.filter = (b) => b.maxY > 0.6 && b.tag !== 'slab';
LW.driveToward._h = {};

/* ---------------- ambient traffic ---------------- */
LW.TrafficAI = class {
  constructor(v, route, idx) { this.v = v; this.route = route; this.i = idx; this.wait = 0; this.panic = 0; this.honkT = 0; }
  update(dt) {
    const v = this.v, g = v.game;
    if (v.driver !== 'npc' || v.dead) return;
    const wp = this.route[this.i];
    const d = Math.hypot(wp.x - v.pos.x, wp.z - v.pos.z);
    if (d < 6) this.i = (this.i + 1) % this.route.length;
    let desired = this.panic > 0 ? 20 : 11;
    this.panic = Math.max(0, this.panic - dt);
    // look ahead for cars / people
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const look = 7 + Math.abs(v.speed) * 1.1;
    let block = Infinity;
    this.ignoreT = Math.max(0, (this.ignoreT || 0) - dt);
    for (const o of g.vehicles.list) {
      if (o === v || this.ignoreT > 0) continue;
      const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
      const ahead = dx * fx + dz * fz; if (ahead < 0 || ahead > look) continue;
      const lat = Math.abs(dx * -fz + dz * fx); if (lat > 2.2) continue;
      block = Math.min(block, ahead - v.cfg.length / 2 - o.cfg.length / 2);
    }
    for (const a of g.actors) {
      if (!a.alive || a.hidden) continue;
      const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z;
      const ahead = dx * fx + dz * fz; if (ahead < 0 || ahead > look) continue;
      const lat = Math.abs(dx * -fz + dz * fx); if (lat > 1.8) continue;
      block = Math.min(block, ahead - v.cfg.length / 2 - 0.5);
      if (a === g.player && ahead < 8 && this.honkT <= 0) { this.honkT = 4; v.honk = 0.4; }
    }
    this.honkT -= dt;
    if (block < 12) desired = Math.min(desired, Math.max(0, (block - 2.5) * 1.2));
    // deadlock breaker: after waiting a while, creep forward ignoring other cars
    if (desired < 1) { this.blockedT = (this.blockedT || 0) + dt; if (this.blockedT > 5) { this.blockedT = 0; this.ignoreT = 2.5; if (this.honkT <= 0) { this.honkT = 3; } } }
    else this.blockedT = 0;
    if (this.wait > 0) { this.wait -= dt; desired = 0; }
    LW.driveToward(v, wp.x, wp.z, desired, dt);
    if (desired === 0) { v.throttle = 0; v.brake = 1; v.reverseT = 0; v.stuckT = 0; }
  }
  onDamaged() { this.panic = 12; }
};

/* ---------------- manager ---------------- */
LW.VehicleManager = class {
  constructor(game) {
    this.game = game; this.list = [];
    this._v = new THREE.Vector3(); this._l = new THREE.Vector3(); this._d = new THREE.Vector3();
    // headlight spot lights for the player's car + emergency light pool
    this.spots = [];
    for (let i = 0; i < 2; i++) {
      const s = new THREE.SpotLight(0xfff0d8, 0, 38, 0.5, 0.5, 1.6);
      game.scene.add(s); game.scene.add(s.target); this.spots.push(s);
    }
    this.emergency = [new THREE.PointLight(0xff2010, 0, 22, 2), new THREE.PointLight(0x2050ff, 0, 22, 2)];
    for (const l of this.emergency) game.scene.add(l);
  }
  spawn(type, color, x, z, yaw) { const v = new LW.Vehicle(this.game, type, color, x, z, yaw); v.pos.y = this.game.world.groundHeight(x, z, 0.6, 1, 2); v.sync(); this.list.push(v); return v; }
  spawnAll() {
    const g = this.game, city = g.city;
    // getaway muscle car
    const gs = city.getawaySpot;
    this.getaway = this.spawn('muscle', 0x1e2a3a, gs.x, gs.z, gs.yaw);
    this.getaway.isGetaway = true;
    // parked civilians
    const spots = city.parkingSpots.slice().sort(() => Math.random() - 0.5);
    let n = 0;
    for (const s of spots) {
      if (n >= 26) break;
      if (Math.hypot(s.x - gs.x, s.z - gs.z) < 8) continue;
      if (Math.abs(s.x) < 18 && s.z > -19 && s.z < -1) continue; // keep the street in front of the bank clear
      if (this.list.some(o => Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < 5.5)) continue;
      const type = LW.U.pick(['sedan', 'sedan', 'hatch', 'suv', 'suv', 'van', 'taxi']);
      this.spawn(type, type === 'taxi' ? 0xf2c31a : LW.U.pick(LW.CAR_COLORS), s.x, s.z, s.yaw + (Math.random() - 0.5) * 0.06);
      n++;
    }
    // parked police: station + one near the bank
    for (const p of city.policeParking.slice(0, 3)) { const v = this.spawn('police', 0x15171b, p.x, p.z, p.yaw); v.policeParked = true; }
    const pc = this.spawn('police', 0x15171b, -34.6, -55, 0); pc.policeParked = true; pc.lightsOn = true;
    // ambient traffic with drivers
    city.trafficRoutes.forEach((route, ri) => {
      const count = ri === 1 ? 3 : 2;
      for (let k = 0; k < count; k++) {
        const idx = (k * Math.floor(route.length / count) + ri) % route.length;
        const a = route[idx], b = route[(idx + 1) % route.length];
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
        if (Math.hypot(x, z + 10) < 25) continue; // keep the bank street calm at start
        const type = LW.U.pick(['sedan', 'hatch', 'suv', 'van', 'taxi', 'sedan']);
        const v = this.spawn(type, type === 'taxi' ? 0xf2c31a : LW.U.pick(LW.CAR_COLORS), x, z, Math.atan2(b.x - a.x, b.z - a.z));
        v.addNpcDriver(LW.randomCivilianLook());
        v.ai = new LW.TrafficAI(v, route, (idx + 1) % route.length);
      }
    });
  }
  remove(v) {
    const i = this.list.indexOf(v); if (i >= 0) this.list.splice(i, 1);
    this.game.scene.remove(v.root);
  }
  clear() { for (const v of this.list.slice()) this.remove(v); this.getaway = null; }

  /* push an actor out of every vehicle (and hurt them if hit hard) */
  pushActor(a, dt) {
    const g = this.game;
    for (const v of this.list) {
      const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z;
      if (dx * dx + dz * dz > (v.boundR + 1) * (v.boundR + 1)) continue;
      if (a.pos.y > v.pos.y + v.cfg.height) continue;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      let lz = dx * fx + dz * fz, lx = dx * -fz + dz * fx; // lx along car-right
      const hx = v.cfg.width / 2 + a.radius, hz = v.cfg.length / 2 + a.radius;
      if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
      const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
      let nx, nz;
      if (px < pz) { lx = Math.sign(lx) * hx; nx = -fz * Math.sign(dx * -fz + dz * fx); nz = fx * Math.sign(dx * -fz + dz * fx); }
      else { lz = Math.sign(lz) * hz; nx = fx * Math.sign(dx * fx + dz * fz); nz = fz * Math.sign(dx * fx + dz * fz); }
      a.pos.x = v.pos.x + -fz * lx + fx * lz; a.pos.z = v.pos.z + fx * lx + fz * lz;
      const closing = v.vel.x * nx + v.vel.z * nz;
      if (closing > 5 && a.alive && v.driver) {
        const dmg = (closing - 4) * 9;
        a.vel.x = v.vel.x * 0.8 + nx * 3; a.vel.z = v.vel.z * 0.8 + nz * 3;
        if (a.vy !== undefined) a.vy = 3;
        a.takeDamage(dmg, v.driver === g.player ? g.player : null, a.pos.clone().setY(a.pos.y + 1), new THREE.Vector3(nx, 0.3, nz));
        if (v.driver === g.player && a.team === 'police') g.wanted.copAssaulted(a.pos);
        LW.Audio.crash(a.pos, 4);
        v.vel.multiplyScalar(0.9);
      }
    }
  }
  /* bullet ray vs car OBBs */
  raycast(o, d, maxT, ignore) {
    let best = null;
    for (const v of this.list) {
      if (v === ignore) continue;
      const dx = o.x - v.pos.x, dz = o.z - v.pos.z;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      // local ray: x = right, z = forward
      const ox = dx * -fz + dz * fx, oz = dx * fx + dz * fz, oy = o.y - v.pos.y;
      const lx = d.x * -fz + d.z * fx, lz = d.x * fx + d.z * fz, ly = d.y;
      const hx = v.cfg.width / 2, hz = v.cfg.length / 2;
      let tmin = 0, tmax = best ? best.t : maxT, ax = -1, sg = 0;
      const slab = (o1, d1, lo, hi, axis) => {
        if (Math.abs(d1) < 1e-9) return o1 >= lo && o1 <= hi;
        let t1 = (lo - o1) / d1, t2 = (hi - o1) / d1, s = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; s = 1; }
        if (t1 > tmin) { tmin = t1; ax = axis; sg = s; }
        if (t2 < tmax) tmax = t2;
        return tmin <= tmax;
      };
      if (!slab(ox, lx, -hx, hx, 0)) continue;
      if (!slab(oy, ly, 0.25, v.cfg.height, 1)) continue;
      if (!slab(oz, lz, -hz, hz, 2)) continue;
      if (tmin <= 0) continue;
      let nx = 0, ny = 0, nz = 0;
      if (ax === 0) { nx = -fz * sg; nz = fx * sg; } else if (ax === 1) ny = sg; else { nx = fx * sg; nz = fz * sg; }
      const hy = oy + ly * tmin;
      best = { t: tmin, vehicle: v, normal: new THREE.Vector3(nx, ny, nz), glass: hy > v.cfg.height * 0.62 };
    }
    return best;
  }
  nearestEnterable(p, maxD) {
    let best = null, bd = maxD;
    for (const v of this.list) {
      const dx = p.x - v.pos.x, dz = p.z - v.pos.z;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const lz = Math.abs(dx * fx + dz * fz) - v.cfg.length / 2, lx = Math.abs(dx * -fz + dz * fx) - v.cfg.width / 2;
      const d = Math.hypot(Math.max(0, lx), Math.max(0, lz));
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }
  update(dt, t) {
    const g = this.game, P = g.player;
    const list = this.list;
    for (const v of list) {
      if (v.ai) v.ai.update(dt);
      const active = v.driver || v.vel.lengthSq() > 0.01 || Math.abs(v.yawRate) > 0.01;
      if (!active) { v.speed = 0; v.updateVisuals(dt, t); continue; }
      if (!v.driver) { v.throttle = 0; v.steer *= 0.9; v.brake = 0.6; v.handbrake = false; }
      v.physics(dt);
      v.collideStatic(dt);
      v.updateGround(dt);
    }
    // car vs car
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const rr = a.boundR + b.boundR;
        if (dx * dx + dz * dz > rr * rr) continue;
        this.collidePair(a, b);
      }
    }
    for (const v of list) v.updateVisuals(dt, t);
    // assign headlight spots to the player's car
    const pv = P.inVehicle ? P.vehicle : null;
    for (let i = 0; i < 2; i++) {
      const s = this.spots[i];
      if (pv && !pv.dead) {
        const f = pv.forward(this._v), r = pv.right(this._l);
        const side = i ? 1 : -1;
        s.position.set(pv.pos.x + f.x * pv.cfg.length / 2 + r.x * side * 0.6, pv.pos.y + 0.75, pv.pos.z + f.z * pv.cfg.length / 2 + r.z * side * 0.6);
        s.target.position.set(s.position.x + f.x * 20, pv.pos.y - 0.5, s.position.z + f.z * 20);
        s.target.updateMatrixWorld();
        s.intensity = 2.2;
      } else s.intensity = 0;
    }
    // emergency light pool: nearest siren car
    let near = null, nd = 160 * 160;
    for (const v of list) if (v.siren && !v.dead) { const d = v.pos.distanceToSquared(P.pos); if (d < nd) { nd = d; near = v; } }
    if (near) {
      const r = near.right(this._v);
      this.emergency[0].position.set(near.pos.x - r.x * 0.6, near.pos.y + 2.1, near.pos.z - r.z * 0.6);
      this.emergency[1].position.set(near.pos.x + r.x * 0.6, near.pos.y + 2.1, near.pos.z + r.z * 0.6);
      this.emergency[0].intensity = near.flashA ? 3.2 : 0.1;
      this.emergency[1].intensity = near.flashB ? 3.6 : 0.1;
      LW.Audio.setSiren(1, near.pos);
    } else { this.emergency[0].intensity = this.emergency[1].intensity = 0; LW.Audio.setSiren(0); }
  }
  collidePair(a, b) {
    const fa = this._v.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)), fb = this._l.set(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const ra = a.radius, rb = b.radius;
    for (const oa of a.circles) for (const ob of b.circles) {
      const ax = a.pos.x + fa.x * oa, az = a.pos.z + fa.z * oa, bx = b.pos.x + fb.x * ob, bz = b.pos.z + fb.z * ob;
      let dx = bx - ax, dz = bz - az; const d2 = dx * dx + dz * dz, rr = ra + rb;
      if (d2 >= rr * rr || d2 < 1e-8) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = rr - d;
      const ma = a.cfg.mass * (a.driver ? 1 : 1.4), mb = b.cfg.mass * (b.driver ? 1 : 1.4), tot = ma + mb;
      a.pos.x -= nx * pen * mb / tot; a.pos.z -= nz * pen * mb / tot;
      b.pos.x += nx * pen * ma / tot; b.pos.z += nz * pen * ma / tot;
      const rv = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
      if (rv < 0) {
        const j = -(1.3) * rv / (1 / ma + 1 / mb);
        a.vel.x -= j / ma * nx; a.vel.z -= j / ma * nz;
        b.vel.x += j / mb * nx; b.vel.z += j / mb * nz;
        a.yawRate += (Math.random() - 0.5) * -rv * 0.05; b.yawRate += (Math.random() - 0.5) * -rv * 0.05;
        if (-rv > 4) { a.onCrash(-rv); b.onCrash(-rv); if (b.ai && b.ai.onDamaged) b.ai.onDamaged(a.driver === this.game.player ? this.game.player : null); if (a.ai && a.ai.onDamaged) a.ai.onDamaged(b.driver === this.game.player ? this.game.player : null); }
      }
    }
  }
};
