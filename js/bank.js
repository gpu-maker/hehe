/* ==========================================================
   LAST WITHDRAWAL — bank.js
   Meridian Savings & Trust: neoclassical exterior, glass entrance with
   sliding doors, marble lobby, teller line, offices, break room,
   security room, vault with an animated vault door, cash, interior
   lighting, alarm beacons, interactive doors and pickups.
   ========================================================== */
window.LW = window.LW || {};

LW.BANK = { X0: -18, X1: 18, ZF: -26, ZB: -52, FLOOR: 0.75, CEIL: 6.25, TOP: 9.4 };

/* ---------------- interactive door ---------------- */
LW.Door = class {
  constructor(game, o) {
    // o: {x, z, width, axis:'x'|'z', hinge:-1|1, color, glass, kind:'swing'|'slide', locked, label}
    this.game = game; this.o = o; this.id = game.doors.length;
    this.kind = o.kind || 'swing';
    this.open = false; this.angle = 0; this.slide = 0;
    this.width = o.width; this.npcPassable = !o.npcLocked; this.locked = !!o.locked;
    const y0 = LW.BANK.FLOOR, h = o.height || 2.4;
    const W = game.world;
    const ax = o.axis === 'x';
    // collider for the closed door
    const t = 0.12;
    this.box = ax ? W.add(o.x - o.width / 2, y0, o.z - t, o.x + o.width / 2, y0 + h, o.z + t, { mat: o.glass ? 'glass' : 'wood', blocksSight: !o.glass, door: this })
      : W.add(o.x - t, y0, o.z - o.width / 2, o.x + t, y0 + h, o.z + o.width / 2, { mat: o.glass ? 'glass' : 'wood', blocksSight: !o.glass, door: this });
    const mat = o.glass ? game.city.mats.glass : new THREE.MeshStandardMaterial({ color: LW.U.C(o.color || 0x6b4a30), roughness: 0.55 });
    if (this.kind === 'slide') {
      this.panels = [];
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(ax ? o.width / 2 : 0.05, h, ax ? 0.05 : o.width / 2), mat);
        pane.renderOrder = 6;
        g.add(pane);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(ax ? o.width / 2 : 0.08, 0.08, ax ? 0.08 : o.width / 2), LW.Door.frameMat());
        frame.position.y = -h / 2 + 0.04; g.add(frame);
        const f2 = frame.clone(); f2.position.y = h / 2 - 0.04; g.add(f2);
        const hb = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.04 : 0.06, 1.2, ax ? 0.06 : 0.04), LW.Door.frameMat());
        hb.position.set(ax ? -s * (o.width / 4 - 0.1) : 0, 0, ax ? 0 : -s * (o.width / 4 - 0.1)); g.add(hb);
        g.position.set(o.x + (ax ? s * o.width / 4 : 0), y0 + h / 2, o.z + (ax ? 0 : s * o.width / 4));
        g.userData.base = g.position.clone(); g.userData.s = s;
        game.scene.add(g); this.panels.push(g);
      }
    } else {
      this.pivot = new THREE.Group();
      const hs = o.hinge || 1;
      this.pivot.position.set(o.x + (ax ? hs * o.width / 2 : 0), y0, o.z + (ax ? 0 : hs * o.width / 2));
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(ax ? o.width - 0.04 : 0.07, h - 0.02, ax ? 0.07 : o.width - 0.04), mat);
      leaf.position.set(ax ? -hs * o.width / 2 : 0, h / 2, ax ? 0 : -hs * o.width / 2);
      leaf.castShadow = true; leaf.receiveShadow = true;
      this.pivot.add(leaf);
      // panel detailing + handle
      const dmat = new THREE.MeshStandardMaterial({ color: LW.U.C(0x000000), roughness: 0.6, transparent: true, opacity: 0.15 });
      for (const yy of [0.65, 1.65]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(ax ? o.width * 0.6 : 0.09, 0.7, ax ? 0.09 : o.width * 0.6), dmat);
        p.position.set(leaf.position.x, yy, leaf.position.z); this.pivot.add(p);
      }
      const handle = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.14 : 0.16, 0.04, ax ? 0.16 : 0.14), LW.Door.frameMat(0xc9a24a));
      handle.position.set(ax ? -hs * (o.width - 0.15) : 0, 1.05, ax ? 0 : -hs * (o.width - 0.15)); this.pivot.add(handle);
      if (o.sign) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.14), new THREE.MeshBasicMaterial({ map: LW.Humanoid.textTexture(o.sign, '#f2e6c8'), transparent: true }));
        pl.position.set(leaf.position.x + (ax ? 0 : 0.045), 1.9, leaf.position.z + (ax ? 0.045 : 0));
        if (!ax) pl.rotation.y = Math.PI / 2;
        this.pivot.add(pl);
        const pl2 = pl.clone(); pl2.position.set(leaf.position.x - (ax ? 0 : 0.045), 1.9, leaf.position.z - (ax ? 0.045 : 0)); pl2.rotation.y += Math.PI; this.pivot.add(pl2);
      }
      game.scene.add(this.pivot);
    }
    this.center = new THREE.Vector3(o.x, y0 + 1, o.z);
    this.autoClose = 0;
  }
  static frameMat(c) { const k = c || 0x2b2b2b; LW.Door._fm = LW.Door._fm || {}; return LW.Door._fm[k] || (LW.Door._fm[k] = new THREE.MeshStandardMaterial({ color: LW.U.C(k), metalness: 0.8, roughness: 0.35 })); }
  setOpen(v, from) {
    if (v === this.open) return;
    if (v && this.locked) return;
    this.open = v;
    // open away from the opener
    if (v && this.kind === 'swing' && from) {
      const ax = this.o.axis === 'x';
      const side = ax ? Math.sign(from.z - this.o.z) : Math.sign(from.x - this.o.x);
      this.openDir = -(side || 1) * (this.o.hinge || 1) * (ax ? 1 : -1);
    }
    if (this.kind === 'slide') LW.Audio.slideDoor(this.center); else LW.Audio.door(this.center);
  }
  toggle(from) { this.setOpen(!this.open, from); this.autoClose = 0; }
  update(dt, actors) {
    if (this.kind === 'slide') {
      // automatic sliding doors open for anyone nearby
      let near = false;
      for (const a of actors) { if (!a.alive) continue; const dx = a.pos.x - this.o.x, dz = a.pos.z - this.o.z; if (dx * dx + dz * dz < 9 && Math.abs(a.pos.y - LW.BANK.FLOOR) < 2) { near = true; break; } }
      if (this.game.bank && this.game.bank.lockdown) near = near && this.game.wanted.stars > 0 ? true : near;
      this.setOpen(near);
      this.slide = LW.U.damp(this.slide, this.open ? 1 : 0, 6, dt);
      for (const p of this.panels) {
        const s = p.userData.s, b = p.userData.base;
        const d = this.slide * this.width / 2 * 0.95;
        if (this.o.axis === 'x') p.position.x = b.x + s * d; else p.position.z = b.z + s * d;
      }
      this.box.enabled = this.slide < 0.6;
      return;
    }
    const target = this.open ? (this.openDir || 1) * 1.6 : 0;
    this.angle = LW.U.damp(this.angle, target, 7, dt);
    this.pivot.rotation.y = this.angle;
    this.box.enabled = Math.abs(this.angle) < 0.5;
    // NPC-opened doors close themselves after a while
    if (this.open && this.npcOpened) { this.autoClose += dt; if (this.autoClose > 5) { let near = false; for (const a of actors) if (a.alive && a.pos.distanceToSquared(this.center) < 6) near = true; if (!near) { this.setOpen(false); this.npcOpened = false; } } }
  }
};

/* ---------------- bank ---------------- */
LW.Bank = class {
  constructor(game) {
    this.game = game;
    this.npcSpots = []; this.cashPiles = []; this.beacons = [];
    this.alarm = false; this.vaultOpen = false; this.vaultAngle = 0; this.lockdown = false;
  }
  build() {
    const g = this.game, B = g.city.B, W = g.world, K = LW.BANK;
    const F = K.FLOOR, CE = K.CEIL;
    const stone = 0xd9d0bf, stoneDark = 0xb9af9c, trim = 0xefe7d6;
    const wallIn = 0xe6dcc6, wood = 0x5a3a24;
    const wall = (x0, z0, x1, z1, col, y0, y1, opts) => {
      y0 = y0 === undefined ? F : y0; y1 = y1 === undefined ? CE : y1;
      B.std.box(x1 - x0, y1 - y0, z1 - z0, col || wallIn, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      return W.add(x0, y0, z0, x1, y1, z1, Object.assign({ mat: 'concrete' }, opts || {}));
    };
    const wains = (x0, z0, x1, z1) => B.wood.box(Math.max(0.02, x1 - x0), 1.15, Math.max(0.02, z1 - z0), wood, (x0 + x1) / 2, F + 0.575, (z0 + z1) / 2);

    // ---------- foundations, floor, steps ----------
    B.std.box(37, F - 0.15, 27, stoneDark, 0, (F + 0.15) / 2, (K.ZF + K.ZB) / 2);
    B.marble.box(35, 0.02, 25.5, 0xffffff, 0, F + 0.01, (K.ZF + K.ZB) / 2);
    W.add(K.X0, 0, K.ZB, K.X1, F, K.ZF, { nav: false, blocksSight: false, tag: 'floor' });
    // porch + steps
    B.std.box(24, F - 0.15, 2.2, stone, 0, (F + 0.15) / 2, -25.1);
    W.add(-12, 0, -26.2, 12, F, -24, { nav: false, blocksSight: false });
    B.std.box(22, 0.2, 1.2, stone, 0, 0.45, -23.4); W.add(-11, 0, -24, 11, 0.55, -22.8, { nav: false, blocksSight: false });
    B.std.box(22, 0.2, 1.2, stone, 0, 0.25, -22.2); W.add(-11, 0, -22.8, 11, 0.35, -21.6, { nav: false, blocksSight: false });
    B.std.box(22.2, 0.03, 3.6, 0x8a8478, 0, 0.56, -23.4); // step nosing shadow line
    // ---------- exterior shell ----------
    const T = K.TOP;
    // back (with rear exit opening x[14,15.5]), sides, front with entrance opening x[-3,3]
    const vis = (x0, z0, x1, z1, y0, y1) => B.std.box(x1 - x0, y1 - y0, z1 - z0, stone, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    vis(K.X0, K.ZB, 14, K.ZB + 0.5, 0.15, T); vis(15.5, K.ZB, K.X1, K.ZB + 0.5, 0.15, T); vis(14, K.ZB, 15.5, K.ZB + 0.5, F + 2.4, T);
    vis(K.X0, K.ZB + 0.5, K.X0 + 0.5, K.ZF, 0.15, T); vis(K.X1 - 0.5, K.ZB + 0.5, K.X1, K.ZF, 0.15, T);
    vis(K.X0 + 0.5, K.ZF - 0.5, -3, K.ZF, 0.15, T); vis(3, K.ZF - 0.5, K.X1 - 0.5, K.ZF, 0.15, T); vis(-3, K.ZF - 0.5, 3, K.ZF, F + 3.4, T);
    // interior plaster faces
    B.std.box(14.4, CE - F, 0.04, wallIn, -10.25, (F + CE) / 2, K.ZF - 0.52);
    B.std.box(14.4, CE - F, 0.04, wallIn, 10.25, (F + CE) / 2, K.ZF - 0.52);
    B.std.box(6, CE - F - 3.4, 0.04, wallIn, 0, (F + 3.4 + CE) / 2, K.ZF - 0.52);
    B.std.box(0.04, CE - F, 25, wallIn, K.X0 + 0.52, (F + CE) / 2, (K.ZF + K.ZB) / 2);
    B.std.box(0.04, CE - F, 25, wallIn, K.X1 - 0.52, (F + CE) / 2, (K.ZF + K.ZB) / 2);
    this._rebuildShellColliders();
    // interior ceiling + roof
    B.std.box(35, 0.3, 25, 0xf2ece0, 0, CE + 0.15, (K.ZF + K.ZB) / 2);
    W.add(K.X0, CE, K.ZB, K.X1, CE + 0.3, K.ZF, { nav: false });
    B.std.box(36.2, 0.4, 26.2, 0x6f6a62, 0, T, (K.ZF + K.ZB) / 2);
    W.add(K.X0, CE + 0.3, K.ZB, K.X1, T + 0.2, K.ZF, { nav: false });
    // cornice and entablature
    B.std.box(37.4, 0.6, 27.4, trim, 0, T - 0.7, (K.ZF + K.ZB) / 2);
    B.std.box(37.8, 0.25, 27.8, trim, 0, T - 0.25, (K.ZF + K.ZB) / 2);
    B.std.box(36.6, 0.35, 26.6, stoneDark, 0, F + 0.2, (K.ZF + K.ZB) / 2);
    // portico: columns, plinths, architrave, pediment
    const colZ = -24.9;
    for (const x of [-10, -6.4, 6.4, 10]) {
      B.std.box(1.3, 0.5, 1.3, trim, x, F + 0.25, colZ);
      B.std.addGeom(new THREE.CylinderGeometry(0.48, 0.55, 6.6, 12), stone, x, F + 3.8, colZ);
      B.std.box(1.25, 0.4, 1.25, trim, x, F + 7.3, colZ);
      W.addBox(x, F + 3.5, colZ, 1.1, 7, 1.1, { mat: 'concrete' });
    }
    B.std.box(23.5, 1.1, 1.8, trim, 0, F + 8.05, colZ - 0.1);
    B.std.box(24, 0.25, 2.2, stoneDark, 0, F + 8.72, colZ - 0.1);
    W.add(-12, F + 7.2, -26.1, 12, F + 8.9, -23.9, {});
    const ped = new THREE.CylinderGeometry(1, 1, 1, 3); // triangular prism
    B.std.addGeom(ped, trim, 0, F + 8.85 + 1.0, colZ - 0.2, -Math.PI / 2, 0, 0, 12.4, 2.0, 2.0);
    B.std.addGeom(ped, stoneDark, 0, F + 8.85 + 0.95, colZ - 0.15, -Math.PI / 2, 0, 0, 11.4, 2.05, 1.8);
    // sign over the entablature
    const signTex = LW.Humanoid.textTexture('MERIDIAN SAVINGS & TRUST', '#3a2f22');
    const signTex2 = LW.U.canvasTex(1024, 96, (c, w, h) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, w, h); c.fillStyle = '#4a3c2a'; c.font = 'bold 66px Oswald, Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MERIDIAN  SAVINGS  &  TRUST', w / 2, h / 2 + 4); });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.0), new THREE.MeshStandardMaterial({ map: signTex2, transparent: true, roughness: 0.4, metalness: 0.6, color: 0xffffff, emissive: 0x332211, emissiveIntensity: 0.3 }));
    signMesh.position.set(0, F + 8.05, colZ + 0.81);
    g.scene.add(signMesh);
    void signTex;
    // entrance surround + glass
    B.std.box(7.2, 0.5, 0.8, trim, 0, F + 3.65, K.ZF - 0.2);
    B.std.box(0.5, 3.4, 0.8, trim, -3.3, F + 1.7, K.ZF - 0.2); B.std.box(0.5, 3.4, 0.8, trim, 3.3, F + 1.7, K.ZF - 0.2);
    B.glass.box(1.5, 3.3, 0.06, 0xffffff, -2.25, F + 1.68, K.ZF - 0.25); B.glass.box(1.5, 3.3, 0.06, 0xffffff, 2.25, F + 1.68, K.ZF - 0.25);
    B.metal.box(0.08, 3.4, 0.1, 0x2b2b2b, -1.5, F + 1.7, K.ZF - 0.25); B.metal.box(0.08, 3.4, 0.1, 0x2b2b2b, 1.5, F + 1.7, K.ZF - 0.25);
    B.metal.box(6, 0.12, 0.12, 0x2b2b2b, 0, F + 3.35, K.ZF - 0.25);
    W.add(-3, F, K.ZF - 0.3, -1.5, F + 3.4, K.ZF - 0.2, { mat: 'glass', blocksSight: false });
    W.add(1.5, F, K.ZF - 0.3, 3, F + 3.4, K.ZF - 0.2, { mat: 'glass', blocksSight: false });
    // front windows (visual recesses + glass + lit interior glow)
    for (const x of [-14.5, -9, 9, 14.5]) this.window(x, K.ZF - 0.52, 'z', 2.6, 3.4);
    for (const z of [-30, -36, -46]) { this.window(K.X0 - 0.02, z, 'x', 2.6, 3.4); this.window(K.X1 + 0.02, z, 'x', 2.6, 3.4); }
    // exterior lanterns + ATM
    for (const x of [-4.2, 4.2]) { B.metal.box(0.3, 0.5, 0.3, 0x1d1d1d, x, F + 2.7, K.ZF - 0.7); B.emissive.box(0.22, 0.36, 0.22, 0xffd9a0, x, F + 2.7, K.ZF - 0.72); g.city.lightPool(x, K.ZF - 2, 3, 0xffd9a0, 0.4); }
    B.metal.box(1.1, 1.8, 0.4, 0x3a3d42, -12, F + 0.9, K.ZF - 0.7); B.emissive.box(0.6, 0.4, 0.05, 0x5ab4ff, -12, F + 1.35, K.ZF - 0.92); B.metal.box(0.6, 0.06, 0.25, 0x222222, -12, F + 0.95, K.ZF - 0.95);
    W.addBox(-12, F + 0.9, K.ZF - 0.7, 1.1, 1.8, 0.5, { mat: 'metal' });
    // cameras on corners
    for (const x of [-17.6, 17.6]) { B.metal.box(0.2, 0.2, 0.5, 0xdadada, x, 6.5, K.ZF - 0.7); B.metal.box(0.05, 0.4, 0.05, 0x333333, x, 6.8, K.ZF - 0.5); }
    // flags
    for (const x of [-13.5, 13.5]) {
      B.metal.cyl(0.05, 0.07, 8, 6, 0xd0d0d0, x, 4.15, -22.3);
      B.std.box(0.02, 1.1, 1.8, x < 0 ? 0x1d3f8a : 0x8a1d2a, x, 7.4, -21.38);
      W.addBox(x, 4, -22.3, 0.2, 8, 0.2, { blocksSight: false });
    }
    // planters on the plaza
    for (const x of [-15, 15]) { B.std.box(2.2, 0.8, 1.2, 0x8a8278, x, 0.55, -22.6); B.foliage.addGeom(new THREE.IcosahedronGeometry(0.7, 0), 0x3f6b2e, x - 0.5, 1.2, -22.6, 0, 0, 0, 1, 0.8, 1); B.foliage.addGeom(new THREE.IcosahedronGeometry(0.6, 0), 0x4a7a34, x + 0.5, 1.15, -22.6); W.addBox(x, 0.55, -22.6, 2.2, 1.1, 1.2, { blocksSight: false }); }
    for (let x = -10; x <= 10; x += 2.5) { if (Math.abs(x) < 4) continue; B.metal.cyl(0.12, 0.14, 0.9, 8, 0x3a3a3a, x, 0.6, -21.2); W.addBox(x, 0.6, -21.2, 0.3, 0.9, 0.3, { blocksSight: false }); }

    // ---------- interior partitions ----------
    // z = -34 line: manager office front wall (door x[-15.5,-14]), counter x[-10,10], staff wall x[10,17.5] door x[13,14.5]
    wall(-17.5, -34.15, -15.5, -33.85); wall(-14, -34.15, -10, -33.85);
    wall(-15.5, -34.15, -14, -33.85, wallIn, F + 2.4, CE);
    wall(10, -34.15, 13, -33.85); wall(14.5, -34.15, 17.5, -33.85); wall(13, -34.15, 14.5, -33.85, wallIn, F + 2.4, CE);
    // manager office east wall x=-10 from -34 to -40
    wall(-10.15, -40, -9.85, -34);
    // z = -40 line: wall full width, door at x[12.5,14]
    wall(-17.5, -40.15, 12.5, -39.85); wall(14, -40.15, 17.5, -39.85); wall(12.5, -40.15, 14, -39.85, wallIn, F + 2.4, CE);
    // z = -43 line: break room door x[-12,-10.5], vault opening x[-1.8,1.8], security door x[10,11.5]
    const vz = -43;
    wall(-17.5, vz - 0.15, -12, vz + 0.15); wall(-10.5, vz - 0.15, -7.4, vz + 0.15); wall(-12, vz - 0.15, -10.5, vz + 0.15, wallIn, F + 2.4, CE);
    // vault front wall (thick steel-faced) with round opening x[-1.8,1.8]
    wall(-7.4, vz - 0.6, -1.9, vz + 0.15, 0x9a9890); wall(1.9, vz - 0.6, 7.4, vz + 0.15, 0x9a9890);
    wall(-1.9, vz - 0.6, 1.9, vz + 0.15, 0x9a9890, F + 3.4, CE);
    wall(7.4, vz - 0.15, 10, vz + 0.15); wall(11.5, vz - 0.15, 17.5, vz + 0.15); wall(10, vz - 0.15, 11.5, vz + 0.15, wallIn, F + 2.4, CE);
    // vault side walls
    wall(-7.4, K.ZB + 0.5, -6.8, vz - 0.6, 0x8d8a82); wall(6.8, K.ZB + 0.5, 7.4, vz - 0.6, 0x8d8a82);
    // vault interior steel lining
    B.metal.box(13.5, 0.04, 7.8, 0x6e6c68, 0, F + 0.02, (vz - 0.6 + K.ZB + 0.5) / 2);
    B.metal.box(0.05, CE - F, 7.8, 0x8f8d88, -6.77, (F + CE) / 2, (vz - 0.6 + K.ZB + 0.5) / 2);
    B.metal.box(0.05, CE - F, 7.8, 0x8f8d88, 6.77, (F + CE) / 2, (vz - 0.6 + K.ZB + 0.5) / 2);
    B.metal.box(13.5, CE - F, 0.05, 0x8f8d88, 0, (F + CE) / 2, K.ZB + 0.53);
    // deposit boxes on vault side walls
    for (const sx of [-1, 1]) for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) {
      B.metal.box(0.06, 0.32, 0.6, r % 2 === c % 2 ? 0xb8b29a : 0xa8a28a, sx * 6.72, F + 0.6 + r * 0.38, -44.6 - c * 0.68);
      B.metal.box(0.08, 0.04, 0.08, 0x333333, sx * 6.69, F + 0.6 + r * 0.38, -44.6 - c * 0.68);
    }
    // break room / security dividers to back wall
    // security room west wall = vault east wall (x=7.4). break room east wall = vault west wall.

    // wainscot strips
    wains(-17.45, -33.9, -17.4, -26.1); wains(17.4, -33.9, 17.45, -26.1);
    wains(-17.4, -26.55, -3.2, -26.5); wains(3.2, -26.55, 17.4, -26.5);
    // baseboards + crown molding in lobby
    B.std.box(35, 0.25, 0.08, 0xf5efe2, 0, CE - 0.15, -26.6); B.std.box(35, 0.25, 0.08, 0xf5efe2, 0, CE - 0.15, -33.75);

    // ---------- lobby dressing ----------
    // interior columns
    for (const x of [-12, 12]) for (const z of [-29, -32]) {
      B.std.box(0.9, 0.3, 0.9, trim, x, F + 0.15, z);
      B.std.addGeom(new THREE.CylinderGeometry(0.34, 0.38, CE - F - 0.6, 10), 0xe8dfcc, x, (F + CE) / 2, z);
      B.std.box(0.9, 0.3, 0.9, trim, x, CE - 0.15, z);
      W.addBox(x, (F + CE) / 2, z, 0.8, CE - F, 0.8, {});
    }
    // carpet runner
    B.std.box(4, 0.015, 7.5, 0x6a1f24, 0, F + 0.02, -30);
    B.std.box(4.3, 0.012, 7.8, 0xc9a24a, 0, F + 0.015, -30);
    // teller counter
    B.wood.box(20, 1.1, 1.0, 0x4a2c1a, 0, F + 0.55, -34.4);
    B.marble.box(20.3, 0.08, 1.2, 0xe8e0d0, 0, F + 1.14, -34.4);
    B.metal.box(20, 0.06, 0.06, 0xc9a24a, 0, F + 0.95, -33.88);
    W.add(-10, F, -34.95, 10, F + 1.15, -33.85, { mat: 'wood', blocksSight: false });
    // bullet-resistant glass above counter with brass posts
    B.glass.box(20, 1.25, 0.04, 0xffffff, 0, F + 1.82, -34.6);
    for (let x = -10; x <= 10; x += 4) B.metal.box(0.08, 1.3, 0.08, 0xc9a24a, x, F + 1.82, -34.6);
    W.add(-10, F + 1.15, -34.7, 10, F + 2.45, -34.5, { mat: 'glass', blocksSight: false });
    // teller stations
    for (const x of [-6, 0, 6]) {
      B.std.box(0.55, 0.38, 0.06, 0x111111, x, F + 1.42, -34.9, 0); B.emissive.box(0.48, 0.3, 0.02, 0x7ab0ff, x, F + 1.42, -34.86);
      B.std.box(0.08, 0.15, 0.08, 0x222222, x, F + 1.2, -34.95);
      B.std.box(0.5, 0.03, 0.18, 0x222222, x - 0.1, F + 1.19, -34.6);
      B.std.box(1.6, 0.8, 0.6, 0x3a2416, x, F + 0.4, -36.2); W.addBox(x, F + 0.4, -36.2, 1.6, 0.8, 0.6, { blocksSight: false });
      this.chair(x, -36.9, 0);
      B.emissive.box(0.4, 0.1, 0.02, 0x88ff88, x, F + 2.62, -34.55);
      this.npcSpots.push({ kind: 'teller', x, y: F, z: -35.6, yaw: 0 });
    }
    // waiting benches
    for (const x of [-7, 7]) { this.benchIn(x, -27.6, Math.PI); }
    // check-writing table
    B.marble.box(2.4, 0.06, 1.0, 0xe8e0d0, -14, F + 1.1, -30.5); B.std.box(0.3, 1.05, 0.3, 0x4a2c1a, -14, F + 0.55, -30.5);
    W.addBox(-14, F + 0.55, -30.5, 2.4, 1.1, 1.0, { blocksSight: false });
    B.std.box(0.3, 0.02, 0.2, 0xffffff, -14.6, F + 1.14, -30.4); B.std.box(0.3, 0.02, 0.2, 0xf0f0e0, -13.5, F + 1.14, -30.7);
    // info desk
    B.wood.box(2.6, 1.05, 0.9, 0x4a2c1a, 14, F + 0.52, -30.8); B.marble.box(2.8, 0.06, 1.0, 0xe8e0d0, 14, F + 1.07, -30.8);
    W.addBox(14, F + 0.52, -30.8, 2.6, 1.05, 0.9, { blocksSight: false });
    // queue stanchions with ropes
    for (let i = 0; i < 4; i++) {
      for (const x of [-1.3, 1.3]) { B.metal.cyl(0.04, 0.04, 0.95, 6, 0xc9a24a, x, F + 0.48, -31.2 + i * 1.2); B.metal.cyl(0.16, 0.18, 0.05, 10, 0xc9a24a, x, F + 0.03, -31.2 + i * 1.2); }
      if (i < 3) for (const x of [-1.3, 1.3]) B.std.box(0.05, 0.05, 1.15, 0x8a1f24, x, F + 0.88, -30.6 + i * 1.2);
    }
    // plants
    for (const [x, z] of [[-16.6, -27], [16.6, -27], [-16.6, -33], [16.6, -33]]) this.plant(x, z);
    // wall clock + paintings
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 20), new THREE.MeshStandardMaterial({ map: LW.U.canvasTex(128, 128, (c) => { c.fillStyle = '#f5f0e5'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#2a2a2a'; c.lineWidth = 5; c.stroke(); c.lineWidth = 3; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; c.beginPath(); c.moveTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); c.lineTo(64 + Math.cos(a) * 57, 64 + Math.sin(a) * 57); c.stroke(); } c.lineWidth = 4; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 28, 64 - 18); c.stroke(); c.beginPath(); c.moveTo(64, 64); c.lineTo(60, 20); c.stroke(); }) }));
    clock.rotation.x = Math.PI / 2; clock.position.set(0, F + 4.2, -33.8); g.scene.add(clock);
    for (const [x, z, ry, col] of [[-17.4, -30, Math.PI / 2, '#5a7a9a'], [17.4, -30, -Math.PI / 2, '#9a7a4a']]) {
      const tex = LW.U.canvasTex(128, 96, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, col); gr.addColorStop(0.6, '#e8d8b0'); gr.addColorStop(1, '#4a5a3a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(40,50,30,0.8)'; c.beginPath(); c.moveTo(0, 70); c.lineTo(40, 45); c.lineTo(80, 62); c.lineTo(128, 40); c.lineTo(128, 96); c.lineTo(0, 96); c.fill(); });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
      p.position.set(x + (ry > 0 ? 0.08 : -0.08), F + 2.8, z); p.rotation.y = ry; g.scene.add(p);
      B.wood.box(0.06, 1.8, 2.6, 0xb08a3a, x + (ry > 0 ? 0.03 : -0.03), F + 2.8, z);
    }
    // ceiling light panels + chandeliers
    for (const x of [-8, 0, 8]) for (const z of [-28.5, -31.5]) B.emissive.box(2.2, 0.06, 0.9, 0xfff3dc, x, CE - 0.02, z);
    for (const x of [-4, 4]) for (const z of [-37, -41.5]) B.emissive.box(1.6, 0.06, 0.6, 0xfff3dc, x, CE - 0.02, z);
    for (const x of [-13.5]) for (const z of [-37]) B.emissive.box(1.4, 0.06, 0.6, 0xfff3dc, x, CE - 0.02, z);
    for (const x of [-12, 12]) for (const z of [-47]) B.emissive.box(1.4, 0.06, 0.6, 0xfff3dc, x, CE - 0.02, z);
    for (const x of [-3, 3]) B.emissive.box(1.2, 0.06, 1.2, 0xe8f0ff, x, CE - 0.02, -47.5);
    // velvet logo on floor
    B.std.cyl(1.4, 1.4, 0.012, 24, 0xc9a24a, 0, F + 0.03, -27.6);
    B.std.cyl(1.2, 1.2, 0.014, 24, 0x2a2a3a, 0, F + 0.032, -27.6);

    // ---------- teller back area ----------
    B.metal.box(1.2, 1.8, 0.6, 0x7a7a7a, 16.6, F + 0.9, -37.5, Math.PI / 2); W.addBox(16.6, F + 0.9, -37.5, 0.6, 1.8, 1.2, {});
    B.metal.box(0.6, 1.4, 0.8, 0x4a4a4a, 9, F + 0.7, -39.3); W.addBox(9, F + 0.7, -39.3, 0.6, 1.4, 0.8, {}); // small safe
    // ---------- manager office ----------
    B.wood.box(2.4, 0.08, 1.2, 0x4a2c1a, -13.8, F + 0.78, -38.3); B.wood.box(2.3, 0.72, 0.08, 0x3a2416, -13.8, F + 0.38, -38.85);
    B.wood.box(0.08, 0.74, 1.1, 0x3a2416, -14.95, F + 0.38, -38.3); B.wood.box(0.08, 0.74, 1.1, 0x3a2416, -12.65, F + 0.38, -38.3);
    W.addBox(-13.8, F + 0.4, -38.3, 2.4, 0.82, 1.2, { blocksSight: false, mat: 'wood' });
    B.std.box(0.5, 0.35, 0.05, 0x111111, -13.4, F + 1.05, -38.7); B.emissive.box(0.44, 0.28, 0.02, 0x9ad0ff, -13.4, F + 1.05, -38.67);
    B.std.cyl(0.08, 0.1, 0.25, 8, 0x2a2a2a, -14.6, F + 0.95, -38.6); B.emissive.sphere(0.07, 6, 4, 0xfff0c0, -14.6, F + 1.12, -38.6);
    this.chair(-13.8, -39.3, 0); this.chair(-14.4, -37.2, Math.PI); this.chair(-13.0, -37.2, Math.PI);
    B.wood.box(2.6, 2.2, 0.4, 0x4a2c1a, -16.2, F + 1.1, -39.6); W.addBox(-16.2, F + 1.1, -39.6, 2.6, 2.2, 0.4, {});
    for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) B.std.box(0.06 + Math.random() * 0.03, 0.32, 0.24, LW.U.pick([0x8a2a2a, 0x2a4a8a, 0x2a6a3a, 0xc9a24a, 0x333333]), -17.2 + j * 0.24, F + 0.35 + i * 0.52, -39.55);
    B.metal.box(0.6, 1.3, 0.6, 0x6a6e74, -17, F + 0.65, -34.8); W.addBox(-17, F + 0.65, -34.8, 0.6, 1.3, 0.6, {});
    this.plant(-10.8, -34.8);
    B.std.box(3, 0.015, 2.2, 0x2a3a5a, -13.8, F + 0.02, -37.8);
    // ---------- hallway ----------
    B.std.box(0.25, 0.6, 0.25, 0xb8261c, -9.7, F + 1.2, -40.4); // extinguisher
    B.emissive.box(0.6, 0.2, 0.04, 0x30ff60, 15.2, F + 2.7, -42.8); // exit sign
    // ---------- break room (x[-17.5,-7.4], z[-51.5,-43]) ----------
    B.wood.box(2, 0.06, 1.2, 0xa07a52, -13, F + 0.78, -47); B.metal.cyl(0.06, 0.06, 0.76, 6, 0x333333, -13, F + 0.38, -47);
    W.addBox(-13, F + 0.4, -47, 2, 0.8, 1.2, { blocksSight: false });
    this.chair(-13, -46, Math.PI); this.chair(-13, -48, 0); this.chair(-14.4, -47, Math.PI / 2);
    B.metal.box(0.9, 2, 0.8, 0xdedede, -16.9, F + 1, -50.8); W.addBox(-16.9, F + 1, -50.8, 0.9, 2, 0.8, {}); // fridge
    B.wood.box(3, 0.95, 0.7, 0x6a4a32, -9.5, F + 0.47, -51); B.marble.box(3.1, 0.05, 0.75, 0x9a9a9a, -9.5, F + 0.97, -51);
    W.addBox(-9.5, F + 0.47, -51, 3, 0.95, 0.7, {});
    B.std.box(0.35, 0.45, 0.35, 0x1a1a1a, -10.3, F + 1.22, -51.1); B.emissive.box(0.08, 0.04, 0.01, 0xff3030, -10.3, F + 1.35, -50.92);
    B.std.box(2.2, 0.45, 0.9, 0x3a4a6a, -16.8, F + 0.4, -45.5, Math.PI / 2); B.std.box(0.25, 0.5, 2.2, 0x3a4a6a, -17.2, F + 0.75, -45.5);
    W.addBox(-16.9, F + 0.4, -45.5, 1.0, 0.8, 2.2, { blocksSight: false });
    // ---------- security room (x[7.4,17.5], z[-51.5,-43]) ----------
    B.std.box(3.4, 0.08, 0.9, 0x3a3a3a, 12.5, F + 0.8, -50.9); W.addBox(12.5, F + 0.4, -50.9, 3.4, 0.84, 0.9, {});
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      B.std.box(0.9, 0.55, 0.1, 0x111111, 11.5 + i * 1, F + 1.5 + j * 0.6, -51.3);
      B.emissive.box(0.8, 0.46, 0.02, LW.U.pick([0x4a7a8a, 0x5a8a7a, 0x6a8aa0]), 11.5 + i * 1, F + 1.5 + j * 0.6, -51.24);
    }
    this.chair(12.5, -50, Math.PI);
    B.metal.box(1.8, 2, 0.5, 0x4a5a4a, 8.3, F + 1, -47.5, Math.PI / 2); W.addBox(8.2, F + 1, -47.5, 0.5, 2, 1.8, {});
    // ---------- vault contents ----------
    const vcz = -47.5;
    B.metal.box(12.6, 0.06, 0.8, 0x6a6a6a, 0, F + 0.9, -50.6); B.metal.box(12.6, 0.06, 0.8, 0x6a6a6a, 0, F + 1.8, -50.6);
    for (let x = -6; x <= 6; x += 2) B.metal.box(0.06, 2.4, 0.8, 0x555555, x, F + 1.2, -50.6);
    W.add(-6.3, F, -51.0, 6.3, F + 2.4, -50.2, {});
    // gold bars on shelf (static flavour)
    for (let i = 0; i < 10; i++) B.metal.box(0.28, 0.08, 0.12, 0xd8a832, -5.5 + i * 0.25, F + 1.87, -50.6 + (i % 2) * 0.14);
    // cash carts (collision)
    for (const x of [-3.4, 3.4]) { B.metal.box(1.6, 0.06, 0.9, 0x8a8a8a, x, F + 0.6, vcz); for (const [dx, dz] of [[-0.7, -0.4], [0.7, -0.4], [-0.7, 0.4], [0.7, 0.4]]) B.metal.cyl(0.03, 0.03, 0.6, 5, 0x555555, x + dx, F + 0.3, vcz + dz); W.addBox(x, F + 0.35, vcz, 1.6, 0.7, 0.9, { blocksSight: false }); }
    B.metal.box(1.2, 0.06, 1.2, 0x8a8a8a, 0, F + 0.6, -45.6); W.addBox(0, F + 0.35, -45.6, 1.2, 0.7, 1.2, { blocksSight: false });
    // cash piles: on carts, table, shelves
    const piles = [[-3.4, F + 0.63, vcz, 160000], [3.4, F + 0.63, vcz, 160000], [0, F + 0.63, -45.6, 120000], [-4, F + 0.93, -50.6, 140000], [0, F + 0.93, -50.6, 140000], [4, F + 0.93, -50.6, 140000]];
    piles.forEach(([x, y, z, v]) => this.cashPile(x, y, z, v));
    // vault lights
    B.emissive.box(0.4, 0.4, 0.04, 0xff2a1e, 2.6, F + 2.4, vz + 0.2);

    // ---------- vault door ----------
    this.buildVaultDoor(vz);
    // ---------- doors ----------
    g.doors = g.doors || [];
    const D = (o) => { const d = new LW.Door(g, o); g.doors.push(d); return d; };
    this.frontDoor = D({ x: 0, z: K.ZF - 0.25, width: 3, axis: 'x', kind: 'slide', glass: true, height: 3.3 });
    this.officeDoor = D({ x: -14.75, z: -34, width: 1.5, axis: 'x', hinge: 1, sign: 'MANAGER' });
    this.staffDoor = D({ x: 13.75, z: -34, width: 1.5, axis: 'x', hinge: -1, sign: 'STAFF ONLY' });
    this.backDoor = D({ x: 13.25, z: -40, width: 1.5, axis: 'x', hinge: 1 });
    this.breakDoor = D({ x: -11.25, z: -43, width: 1.5, axis: 'x', hinge: 1, sign: 'BREAK ROOM' });
    this.secDoor = D({ x: 10.75, z: -43, width: 1.5, axis: 'x', hinge: -1, sign: 'SECURITY', color: 0x4a4a4e });
    this.rearDoor = D({ x: 14.75, z: K.ZB + 0.25, width: 1.5, axis: 'x', hinge: 1, color: 0x5a5e62, sign: 'EXIT' });
    // door frames
    for (const d of g.doors) if (d.kind === 'swing') { const o = d.o; B.wood.box(o.width + 0.2, 0.12, 0.36, 0x3a2416, o.x, F + 2.46, o.z); B.wood.box(0.1, 2.4, 0.36, 0x3a2416, o.x - o.width / 2 - 0.05, F + 1.2, o.z); B.wood.box(0.1, 2.4, 0.36, 0x3a2416, o.x + o.width / 2 + 0.05, F + 1.2, o.z); }
    // rear steps down to the lot
    B.std.box(3, F - 0.15, 1.6, stoneDark, 14.75, (F + 0.15) / 2, K.ZB - 0.8); W.add(13.25, 0, K.ZB - 1.6, 16.25, 0.45, K.ZB, { nav: false, blocksSight: false });

    // ---------- lights ----------
    const L = (x, y, z, c, i, d) => { const l = new THREE.PointLight(c, i, d, 2); l.position.set(x, y, z); g.scene.add(l); return l; };
    this.lights = [L(-6, CE - 0.8, -30, 0xffe6c4, 1.5, 22), L(7, CE - 0.8, -30.5, 0xffe6c4, 1.3, 20), L(-1, CE - 1.0, -40, 0xffe2bc, 1.1, 20), L(0, CE - 1.2, -47.5, 0xdfe8ff, 1.3, 13)];
    this.alarmLight = L(0, CE - 0.6, -41.5, 0xff2010, 0, 26);
    // alarm beacons
    this.beaconOff = new THREE.MeshStandardMaterial({ color: LW.U.C(0x551410), roughness: 0.4 });
    this.beaconOn = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.25, 0.15) });
    for (const [x, z] of [[-16.8, -26.9], [16.8, -26.9], [0, -33.7], [-9.9, -41.5], [16.9, -41.5], [0, -51.2]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.22, 8), this.beaconOff);
      m.position.set(x, CE - 0.5, z); g.scene.add(m); this.beacons.push(m);
    }
    // interactables
    this.keycard = this.addKeycard(-13.2, F + 0.84, -38.1);
    this.medkit(-9.5, F + 1.05, -50.9);
    this.medkit(14.2, F + 0.88, -50.9);
    this.ammoBox(13.4, F + 0.84, -50.7);
    this.ammoBox(-16.2, F + 0.95, -34.8 - 0.2);
    // minimap footprint
    g.city.mapRects.push({ x0: K.X0, z0: K.ZB, x1: K.X1, z1: K.ZF, type: 'bank' });
    // guard spawn
    this.guardSpot = { x: 10, y: F, z: -29, yaw: -Math.PI / 2 };
    // customers
    this.npcSpots.push({ kind: 'bank', x: -0.4, y: F, z: -31.5, yaw: Math.PI }, { kind: 'bank', x: 0.3, y: F, z: -30.2, yaw: Math.PI }, { kind: 'bank', x: -14, y: F, z: -29.6, yaw: Math.PI }, { kind: 'bank', x: 7, y: F, z: -28.6, yaw: Math.PI / 2 });
    // nav "rooms" for searching
    this.searchPoints = [{ x: 0, z: -29 }, { x: -13, z: -37 }, { x: 5, z: -37 }, { x: 0, z: -41.5 }, { x: -12, z: -47 }, { x: 12, z: -47 }, { x: 0, z: -47 }];
    this.vaultCenter = new THREE.Vector3(0, F, -47.5);
  }

  _rebuildShellColliders() {
    const W = this.game.world, K = LW.BANK;
    W.add(K.X0, 0.15, K.ZB, 14, K.TOP, K.ZB + 0.5, {});
    W.add(15.5, 0.15, K.ZB, K.X1, K.TOP, K.ZB + 0.5, {});
    W.add(14, K.FLOOR + 2.4, K.ZB, 15.5, K.TOP, K.ZB + 0.5, {});
    W.add(K.X0, 0.15, K.ZB, K.X0 + 0.5, K.TOP, K.ZF, {});
    W.add(K.X1 - 0.5, 0.15, K.ZB, K.X1, K.TOP, K.ZF, {});
    W.add(K.X0, 0.15, K.ZF - 0.5, -3, K.TOP, K.ZF, {});
    W.add(3, 0.15, K.ZF - 0.5, K.X1, K.TOP, K.ZF, {});
    W.add(-3, K.FLOOR + 3.4, K.ZF - 0.5, 3, K.TOP, K.ZF, {});
  }

  window(x, z, axis, w, h) {
    const B = this.game.city.B, F = LW.BANK.FLOOR;
    const y = F + 1.2 + h / 2;
    if (axis === 'z') {
      B.std.box(w + 0.5, h + 0.5, 0.15, 0xefe7d6, x, y, z - 0.05);
      B.winGlass.box(w, h, 0.1, 0x6a7a88, x, y, z - 0.1);
      B.std.box(w + 0.8, 0.2, 0.4, 0xefe7d6, x, y - h / 2 - 0.3, z - 0.15);
      B.metal.box(0.06, h, 0.12, 0x2a2a2a, x, y, z - 0.16); B.metal.box(w, 0.06, 0.12, 0x2a2a2a, x, y + 0.4, z - 0.16);
    } else {
      const s = x < 0 ? -1 : 1;
      B.std.box(0.15, h + 0.5, w + 0.5, 0xefe7d6, x + s * 0.05, y, z);
      B.winGlass.box(0.1, h, w, 0x6a7a88, x + s * 0.1, y, z);
      B.std.box(0.4, 0.2, w + 0.8, 0xefe7d6, x + s * 0.15, y - h / 2 - 0.3, z);
      B.metal.box(0.12, h, 0.06, 0x2a2a2a, x + s * 0.16, y, z); B.metal.box(0.12, 0.06, w, 0x2a2a2a, x + s * 0.16, y + 0.4, z);
    }
  }
  chair(x, z, ry) {
    const B = this.game.city.B, F = LW.BANK.FLOOR;
    const s = Math.sin(ry), c = Math.cos(ry);
    B.std.box(0.5, 0.08, 0.5, 0x222226, x, F + 0.48, z, ry);
    B.std.box(0.5, 0.55, 0.07, 0x222226, x - s * 0.24, F + 0.8, z - c * 0.24, ry);
    B.metal.cyl(0.03, 0.03, 0.44, 5, 0x555555, x, F + 0.22, z);
    B.metal.cyl(0.25, 0.25, 0.03, 5, 0x333333, x, F + 0.02, z);
    this.game.world.addBox(x, F + 0.45, z, 0.5, 0.9, 0.5, { blocksSight: false });
  }
  benchIn(x, z, ry) {
    const B = this.game.city.B, F = LW.BANK.FLOOR, W = this.game.world;
    B.wood.box(3, 0.1, 0.6, 0x4a2c1a, x, F + 0.48, z); B.std.box(3, 0.08, 0.5, 0x6a1f24, x, F + 0.55, z);
    B.wood.box(3, 0.6, 0.08, 0x4a2c1a, x, F + 0.85, z + (ry === Math.PI ? 0.3 : -0.3));
    for (const dx of [-1.4, 1.4]) B.metal.box(0.06, 0.46, 0.5, 0xc9a24a, x + dx, F + 0.23, z);
    W.addBox(x, F + 0.45, z, 3, 0.9, 0.7, { blocksSight: false });
  }
  plant(x, z) {
    const B = this.game.city.B, F = LW.BANK.FLOOR;
    B.std.cyl(0.3, 0.22, 0.6, 8, 0x4a3a2e, x, F + 0.3, z);
    B.foliage.addGeom(new THREE.IcosahedronGeometry(0.5, 0), 0x3a6a2e, x, F + 1.0, z, 0, 0, 0, 1, 1.4, 1);
    B.foliage.addGeom(new THREE.IcosahedronGeometry(0.35, 0), 0x4a7a34, x + 0.1, F + 1.5, z, 0.3);
    this.game.world.addBox(x, F + 0.5, z, 0.6, 1.0, 0.6, { blocksSight: false });
  }
  buildVaultDoor(vz) {
    const g = this.game, F = LW.BANK.FLOOR;
    const steel = new THREE.MeshStandardMaterial({ color: LW.U.C(0xb4b6b8), metalness: 0.9, roughness: 0.28, envMap: g.envMap, envMapIntensity: 1.2 });
    const dark = new THREE.MeshStandardMaterial({ color: LW.U.C(0x55585c), metalness: 0.85, roughness: 0.4, envMap: g.envMap });
    const brass = new THREE.MeshStandardMaterial({ color: LW.U.C(0xd4a540), metalness: 0.95, roughness: 0.25, envMap: g.envMap });
    // frame ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.18, 8, 32), dark);
    ring.position.set(0, F + 1.75, vz + 0.18); g.scene.add(ring);
    const R = 1.6;
    this.vaultPivot = new THREE.Group();
    this.vaultPivot.position.set(R, F + 1.75, vz - 0.15);
    const door = new THREE.Group(); door.position.x = -R; this.vaultPivot.add(door);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 32), steel);
    disc.rotation.x = Math.PI / 2; disc.castShadow = true; door.add(disc);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.82, R * 0.82, 0.62, 32), dark);
    face.rotation.x = Math.PI / 2; door.add(face);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 8), steel);
      bolt.rotation.z = a + Math.PI / 2; bolt.position.set(Math.cos(a) * (R - 0.05), Math.sin(a) * (R - 0.05), 0); door.add(bolt);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16), brass); hub.rotation.x = Math.PI / 2; hub.position.z = 0.4; door.add(hub);
    this.wheel = new THREE.Group(); this.wheel.position.z = 0.5; door.add(this.wheel);
    const wr = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 6, 24), brass); this.wheel.add(wr);
    for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.07), brass); sp.rotation.z = i * Math.PI / 3; this.wheel.add(sp); for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), brass); k.position.set(Math.cos(i * Math.PI / 3) * 0.75 * s, Math.sin(i * Math.PI / 3) * 0.75 * s, 0); this.wheel.add(k); } }
    // hinge cylinders
    for (const y of [-0.9, 0.9]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.5, 10), dark); h.position.set(R + 0.05, y, -0.1); door.add(h); }
    g.scene.add(this.vaultPivot);
    // collider for closed vault door
    this.vaultBox = g.world.add(-1.9, F, vz - 0.6, 1.9, F + 3.4, vz + 0.15, { mat: 'metal', door: { id: g.doors ? g.doors.length + 100 : 100 } });
    this.vaultDoorObj = { id: 999, npcPassable: false };
    this.vaultBox.door = this.vaultDoorObj;
    // keypad panel
    const panel = new THREE.Group();
    const pb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.08), dark); panel.add(pb);
    this.keypadScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.2, 0.1) }));
    this.keypadScreen.position.set(0, 0.17, 0.045); panel.add(this.keypadScreen);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.02), steel); k.position.set(-0.09 + c * 0.09, 0.02 - r * 0.075, 0.045); panel.add(k); }
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0x111111 })); slot.position.set(0, -0.3, 0.05); panel.add(slot);
    panel.position.set(2.6, F + 1.45, vz + 0.2); g.scene.add(panel);
    this.keypadPos = new THREE.Vector3(2.6, F + 1.3, vz + 0.9);
    this.vaultLight = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.2, 0.1) }));
    this.vaultLight.position.set(2.6, F + 1.85, vz + 0.22); g.scene.add(this.vaultLight);
  }

  cashPile(x, y, z, value) {
    const g = this.game;
    const b = new LW.GeoBuilder();
    const stacks = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < stacks; i++) {
      const sx = (i % 3 - 1) * 0.2, sz = (Math.floor(i / 3) % 2 - 0.5) * 0.12, sy = Math.floor(i / 6) * 0.07;
      b.box(0.17, 0.065, 0.08, 0x6f9a62, sx, sy + 0.033, sz, (Math.random() - 0.5) * 0.2);
      b.box(0.04, 0.068, 0.082, 0xe8d8a0, sx, sy + 0.033, sz);
    }
    const mesh = new THREE.Mesh(b.build(), LW.getCharMaterial());
    mesh.position.set(x, y, z); mesh.castShadow = true; g.scene.add(mesh);
    const pile = { mesh, value, taken: false, pos: new THREE.Vector3(x, y, z) };
    this.cashPiles.push(pile);
    g.interactables.push({
      pos: pile.pos, radius: 1.6, hold: 0.9, label: () => `Bag the cash  $${(value / 1000).toFixed(0)}K`, enabled: () => !pile.taken && this.vaultAngle > 0.9,
      action: () => { pile.taken = true; mesh.visible = false; g.mission.collectCash(value, pile.pos); }
    });
    return pile;
  }
  addKeycard(x, y, z) {
    const g = this.game;
    const grp = new THREE.Group();
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.006, 0.055), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0.2, 0.6, 1), emissiveIntensity: 1.2, roughness: 0.3 }));
    grp.add(card);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: LW.Tex.radial('rgba(120,200,255,0.9)', 'rgba(120,200,255,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(0.5, 0.5, 0.5); grp.add(glow);
    grp.position.set(x, y, z); g.scene.add(grp);
    const kc = { grp, taken: false, pos: new THREE.Vector3(x, y, z) };
    g.interactables.push({
      pos: kc.pos, radius: 1.8, hold: 0, label: () => 'Take the vault keycard', enabled: () => !kc.taken,
      action: () => { kc.taken = true; grp.visible = false; g.mission.gotKeycard(); }
    });
    g.interactables.push({
      pos: this.keypadPos, radius: 1.8, hold: 2.6, label: () => g.player.hasKeycard ? 'Override vault lock' : 'Vault locked — keycard required',
      enabled: () => !this.vaultOpen, canUse: () => g.player.hasKeycard,
      action: () => this.openVault(), progressLabel: 'Bypassing time lock…'
    });
    return kc;
  }
  medkit(x, y, z) {
    const g = this.game;
    const b = new LW.GeoBuilder();
    b.box(0.36, 0.2, 0.24, 0xe8e8e8, 0, 0.1, 0); b.box(0.2, 0.06, 0.02, 0xd02020, 0, 0.12, 0.125); b.box(0.06, 0.16, 0.02, 0xd02020, 0, 0.12, 0.125); b.box(0.12, 0.03, 0.03, 0x444444, 0, 0.215, 0);
    const m = new THREE.Mesh(b.build(), LW.getCharMaterial()); m.position.set(x, y, z); g.scene.add(m);
    const it = { taken: false };
    (this.items || (this.items = [])).push({ it, m });
    g.interactables.push({ pos: new THREE.Vector3(x, y, z), radius: 1.6, hold: 0, label: () => 'First aid kit  +60 HP', enabled: () => !it.taken && g.player.health < g.player.maxHealth, action: () => { it.taken = true; m.visible = false; g.player.heal(60); LW.Audio.pickup(); g.ui.toast('+60 health', 'green'); } });
  }
  ammoBox(x, y, z) {
    const g = this.game;
    const b = new LW.GeoBuilder();
    b.box(0.34, 0.18, 0.18, 0x4a5a32, 0, 0.09, 0); b.box(0.12, 0.03, 0.05, 0x222222, 0, 0.195, 0); b.box(0.2, 0.06, 0.005, 0xd8c060, 0, 0.1, 0.092);
    const m = new THREE.Mesh(b.build(), LW.getCharMaterial()); m.position.set(x, y, z); g.scene.add(m);
    const it = { taken: false };
    (this.items || (this.items = [])).push({ it, m });
    g.interactables.push({ pos: new THREE.Vector3(x, y, z), radius: 1.6, hold: 0, label: () => '9mm ammunition  +34', enabled: () => !it.taken, action: () => { it.taken = true; m.visible = false; g.weapon.addAmmo(34); LW.Audio.pickup(); g.ui.toast('+34 rounds 9mm', 'green'); } });
  }

  openVault() {
    if (this.vaultOpen) return;
    this.vaultOpen = true; this.vaultT = 0;
    this.keypadScreen.material.color.setRGB(0.2, 2, 0.4);
    this.vaultLight.material.color.setRGB(0.2, 2.5, 0.4);
    LW.Audio.vault(this.vaultCenter);
    this.game.mission.vaultOpened();
  }
  triggerAlarm() {
    if (this.alarm) return;
    this.alarm = true;
    for (const b of this.beacons) b.material = this.beaconOn;
    this.game.civilians.scareBank();
  }
  reset() {
    this.alarm = false; this.vaultOpen = false; this.vaultAngle = 0; this.vaultT = 0; this.lockdown = false;
    for (const p of this.cashPiles) { p.taken = false; p.mesh.visible = true; }
    this.keycard.taken = false; this.keycard.grp.visible = true;
    for (const i of this.items || []) { i.it.taken = false; i.m.visible = true; }
    this.vaultPivot.rotation.y = 0; this.wheel.rotation.z = 0;
    this.vaultBox.enabled = true; this.vaultDoorObj.npcPassable = false;
    this.keypadScreen.material.color.setRGB(2, 0.2, 0.1); this.vaultLight.material.color.setRGB(2.5, 0.2, 0.1);
    this.alarmLight.intensity = 0;
    for (const b of this.beacons) b.material = this.beaconOff;
    for (const d of this.game.doors) { d.open = false; d.angle = 0; d.slide = 0; d.npcOpened = false; if (d.pivot) d.pivot.rotation.y = 0; d.box.enabled = true; }
    LW.Audio.setAlarm(false);
  }
  insideBank(p) { const K = LW.BANK; return p.x > K.X0 && p.x < K.X1 && p.z > K.ZB && p.z < K.ZF && p.y > 0.5; }
  update(dt, t) {
    if (this.vaultOpen) {
      this.vaultT += dt;
      const k = LW.U.clamp((this.vaultT - 1.0) / 2.6, 0, 1);
      this.wheel.rotation.z = -Math.min(1, this.vaultT / 1.0) * Math.PI * 2;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.vaultAngle = e;
      this.vaultPivot.rotation.y = e * 1.75;
      if (k > 0.35) { this.vaultBox.enabled = false; this.vaultDoorObj.npcPassable = true; }
      if (k > 0 && k < 1 && Math.random() < 0.3) this.game.effects.dust(new THREE.Vector3(0, LW.BANK.FLOOR, -43), 1, 0.25);
    }
    if (this.alarm) {
      const p = (Math.sin(t * 9) + 1) * 0.5;
      this.alarmLight.intensity = p * 2.2;
      for (let i = 0; i < this.beacons.length; i++) this.beacons[i].rotation.y = t * 8 + i;
      LW.Audio.setAlarm(true, this.alarmPos || (this.alarmPos = new THREE.Vector3(0, 4, -38)));
    }
    if (this.keycard && !this.keycard.taken) this.keycard.grp.rotation.y = t * 2;
  }
};
