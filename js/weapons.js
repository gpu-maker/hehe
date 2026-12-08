/* ==========================================================
   LAST WITHDRAWAL — weapons.js
   Glock 17-style pistol model (fictional game weapon), shared
   ballistics (world / actor / vehicle ray tests) and the player's
   weapon controller: ammo, fire rate, spread, recoil, reload.
   ========================================================== */
window.LW = window.LW || {};

LW.buildGlock = function () {
  // Built in natural gun space (barrel +Z, top +Y, origin at the grip), then
  // wrapped so it sits correctly in the rig's hand (arm axis = -Y).
  const outer = new THREE.Group();
  const gun = new THREE.Group();
  gun.rotation.x = Math.PI / 2;
  outer.add(gun);
  const slideMat = LW.buildGlock.slideMat || (LW.buildGlock.slideMat = new THREE.MeshStandardMaterial({ color: LW.U.C(0x26282b), metalness: 0.75, roughness: 0.32 }));
  const frameMat = LW.buildGlock.frameMat || (LW.buildGlock.frameMat = new THREE.MeshStandardMaterial({ color: LW.U.C(0x16171a), metalness: 0.1, roughness: 0.7 }));
  const darkMat = LW.buildGlock.darkMat || (LW.buildGlock.darkMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.5 }));
  const sightMat = LW.buildGlock.sightMat || (LW.buildGlock.sightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.4, 1.2) }));
  const box = (w, h, d, m, x, y, z, rx) => { const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); mesh.position.set(x, y, z); if (rx) mesh.rotation.x = rx; mesh.castShadow = true; gun.add(mesh); return mesh; };
  // slide (upper)
  const slide = new THREE.Group(); gun.add(slide);
  const sl = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.033, 0.19), slideMat); sl.position.set(0, 0.052, 0.058); sl.castShadow = true; slide.add(sl);
  const bevel = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.188), slideMat); bevel.position.set(0, 0.071, 0.058); slide.add(bevel);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.0315, 0.024, 0.003), darkMat); s.position.set(0, 0.052, -0.026 + i * 0.006); slide.add(s); } // rear serrations
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.04), darkMat); port.position.set(-0.0145, 0.058, 0.07); slide.add(port);
  const fs = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.007, 0.006), slideMat); fs.position.set(0, 0.076, 0.145); slide.add(fs);
  const fsd = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.003, 0.002), sightMat); fsd.position.set(0, 0.077, 0.142); slide.add(fsd);
  const rs = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.007, 0.006), slideMat); rs.position.set(0, 0.076, -0.028); slide.add(rs);
  const muzzleFace = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), darkMat); muzzleFace.rotation.x = Math.PI / 2; muzzleFace.position.set(0, 0.049, 0.154); slide.add(muzzleFace);
  // frame (lower), rail, trigger guard, trigger, grip, magazine
  box(0.028, 0.022, 0.165, frameMat, 0, 0.026, 0.05);
  box(0.022, 0.008, 0.05, frameMat, 0, 0.012, 0.11);                       // accessory rail
  box(0.02, 0.005, 0.055, frameMat, 0, -0.014, 0.05);                      // guard bottom
  box(0.02, 0.03, 0.005, frameMat, 0, 0.0, 0.078, 0.35);                    // guard front
  box(0.005, 0.022, 0.006, darkMat, 0, 0.005, 0.045, -0.25);                 // trigger
  const grip = box(0.029, 0.105, 0.048, frameMat, 0, -0.035, -0.005, -0.28); // grip, raked
  for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.0295, 0.012, 0.03), darkMat); t.position.set(0, -0.02 - i * 0.022, 0.0); grip.add(t); t.position.y = 0.03 - i * 0.022; t.material = darkMat; t.scale.set(1, 0.4, 1); }
  box(0.03, 0.02, 0.012, frameMat, 0, 0.02, -0.03);                         // beavertail
  const mag = new THREE.Group(); gun.add(mag);
  const mb = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.045), darkMat); mb.position.set(0, -0.083, -0.03); mb.rotation.x = -0.28; mag.add(mb);
  // muzzle anchor
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.05, 0.17); gun.add(muzzle);
  const eject = new THREE.Object3D(); eject.position.set(-0.02, 0.06, 0.07); gun.add(eject);
  // place in palm: grip sits in hand, barrel along arm axis
  outer.position.set(0, -0.085, 0.03);
  return { group: outer, gun, slide, mag, muzzle, eject };
};

/* ---------------- ballistics ---------------- */
LW.Ballistics = {
  _o: new THREE.Vector3(), _hit: {},
  /* Returns nearest hit along a ray: {kind:'world'|'actor'|'vehicle', t, point, normal, actor?, vehicle?, head?, box?} */
  cast(game, o, d, maxT, shooter, ignoreVehicle) {
    let best = null;
    const wh = game.world.raycast(o.x, o.y, o.z, d.x, d.y, d.z, maxT, (b) => b.tag !== 'bound' || true, this._hit);
    if (wh) best = { kind: 'world', t: wh.t, point: new THREE.Vector3(wh.x, wh.y, wh.z), normal: new THREE.Vector3(wh.nx, wh.ny, wh.nz), box: wh.box };
    const limit = best ? best.t : maxT;
    const ah = LW.rayActors(game.actors, o, d, limit, shooter);
    if (ah) best = { kind: 'actor', t: ah.t, point: o.clone().addScaledVector(d, ah.t), normal: d.clone().negate(), actor: ah.actor, head: ah.head };
    const vh = game.vehicles.raycast(o, d, best ? best.t : maxT, ignoreVehicle);
    if (vh) best = { kind: 'vehicle', t: vh.t, point: o.clone().addScaledVector(d, vh.t), normal: vh.normal, vehicle: vh.vehicle, glass: vh.glass };
    // ground plane
    if (d.y < -1e-4) {
      const tg = -o.y / d.y;
      if (tg > 0 && (!best || tg < best.t) && tg < maxT) best = { kind: 'world', t: tg, point: o.clone().addScaledVector(d, tg), normal: new THREE.Vector3(0, 1, 0), box: null };
    }
    return best;
  },
  /* resolves a hit: damage, effects, sounds */
  apply(game, hit, d, damage, shooter) {
    if (!hit) return null;
    const E = game.effects;
    if (hit.kind === 'actor') {
      const dmg = damage * (hit.head ? 3 : 1);
      hit.actor.takeDamage(dmg, shooter, hit.point, d, hit.head);
      LW.Audio.impact(hit.point, 'flesh');
      return { actor: hit.actor, head: hit.head, killed: !hit.actor.alive };
    }
    if (hit.kind === 'vehicle') {
      E.impact(hit.point, hit.normal, hit.glass ? 'glass' : 'metal');
      LW.Audio.impact(hit.point, hit.glass ? 'glass' : 'metal');
      hit.vehicle.takeDamage(damage * 0.35, shooter, hit.point);
      return { vehicle: hit.vehicle };
    }
    const mat = hit.box ? hit.box.mat : 'concrete';
    E.impact(hit.point, hit.normal, mat === 'metal' ? 'metal' : mat === 'glass' ? 'glass' : 'dust');
    LW.Audio.impact(hit.point, mat === 'metal' ? 'metal' : mat === 'glass' ? 'glass' : 'concrete');
    return null;
  }
};

/* ---------------- player weapon ---------------- */
LW.PlayerWeapon = class {
  constructor(game) {
    this.game = game;
    this.magSize = 17; this.reset();
    this._d = new THREE.Vector3(); this._o = new THREE.Vector3(); this._t = new THREE.Vector3(); this._m = new THREE.Vector3(); this._r = new THREE.Vector3();
  }
  reset() { this.mag = 17; this.reserve = 68; this.cool = 0; this.reloadT = -1; this.recoil = 0; this.bloom = 0; this.shots = 0; this.hits = 0; this.slideKick = 0; }
  get reloading() { return this.reloadT >= 0; }
  get reloadProgress() { return this.reloadT >= 0 ? this.reloadT / 1.55 : -1; }
  addAmmo(n) { this.reserve = Math.min(170, this.reserve + n); this.game.ui.ammoChanged(); }
  startReload() {
    if (this.reloading || this.mag >= this.magSize || this.reserve <= 0) return;
    this.reloadT = 0; this._stage = 0; LW.Audio.reload(0);
  }
  spread(player) {
    const moving = Math.min(1, player.horizSpeed / 5);
    return (player.aiming ? 0.006 : 0.03) + moving * 0.018 + this.bloom * 0.03 + (player.onGround ? 0 : 0.03);
  }
  tryFire(player, camera) {
    if (this.cool > 0 || this.reloading) return false;
    if (this.mag <= 0) { LW.Audio.dryFire(); this.cool = 0.25; if (this.reserve > 0) this.startReload(); return false; }
    this.mag--; this.cool = 0.16; this.shots++;
    this.game.stats.shots++;
    const g = this.game, model = player.model;
    // muzzle world position/direction
    model.root.updateMatrixWorld(true);
    const muzzle = player.gun.muzzle.getWorldPosition(this._m);
    // aim ray from camera centre with spread
    const cd = camera.getWorldDirection(this._d);
    const sp = this.spread(player);
    const up = camera.up, right = this._r.crossVectors(cd, up).normalize();
    const u2 = this._t.crossVectors(right, cd).normalize();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * sp;
    cd.addScaledVector(right, Math.cos(a) * r).addScaledVector(u2, Math.sin(a) * r).normalize();
    const camPos = this._o.copy(camera.position);
    // skip the segment between camera and player
    const skip = Math.max(0, camPos.distanceTo(player.pos) - 0.5);
    camPos.addScaledVector(cd, skip);
    const aimHit = LW.Ballistics.cast(g, camPos, cd, 220, player, player.vehicle);
    const target = aimHit ? aimHit.point.clone() : camPos.clone().addScaledVector(cd, 220);
    // actual bullet from the muzzle
    const bd = target.clone().sub(muzzle); const len = bd.length(); bd.divideScalar(len || 1);
    const hit = LW.Ballistics.cast(g, muzzle, bd, len + 0.5, player, player.vehicle);
    const res = LW.Ballistics.apply(g, hit, bd, 34, player);
    const end = hit ? hit.point : target;
    g.effects.tracer(muzzle, end);
    g.effects.muzzle(muzzle, bd, true);
    player.gun.eject.getWorldPosition(this._t);
    const rightVec = new THREE.Vector3(-Math.cos(player.yaw), 0, Math.sin(player.yaw));
    g.effects.shell(this._t, rightVec);
    LW.Audio.gunshot(muzzle, true);
    g.camera3p.kick(0.022 + (player.aiming ? 0 : 0.01), (Math.random() - 0.5) * 0.012);
    g.camera3p.shake(0.12);
    this.recoil = 1; this.bloom = Math.min(1, this.bloom + 0.35); this.slideKick = 1;
    if (res && res.actor) { this.hits++; g.stats.hits++; g.ui.hitmarker(res.killed); LW.Audio.hitmarker(res.killed); }
    g.onGunshot(muzzle, player);
    g.ui.ammoChanged();
    if (this.mag === 0 && this.reserve > 0) setTimeout(() => this.startReload(), 250);
    return true;
  }
  update(dt, player) {
    this.cool = Math.max(0, this.cool - dt);
    this.recoil = Math.max(0, this.recoil - dt * 7);
    this.bloom = Math.max(0, this.bloom - dt * 2.2);
    this.slideKick = Math.max(0, this.slideKick - dt * 18);
    if (player && player.gun) {
      player.gun.slide.position.z = -this.slideKick * 0.025;
      const r = this.reloadProgress;
      player.gun.mag.visible = !(r > 0.2 && r < 0.55);
    }
    if (this.reloading) {
      this.reloadT += dt;
      const r = this.reloadProgress;
      if (this._stage === 0 && r > 0.22) { this._stage = 1; this.dropMag(player); }
      if (this._stage === 1 && r > 0.6) { this._stage = 2; LW.Audio.reload(1); }
      if (this._stage === 2 && r > 0.85) { this._stage = 3; LW.Audio.reload(2); this.slideKick = 1; }
      if (r >= 1) {
        const need = this.magSize - this.mag, take = Math.min(need, this.reserve);
        this.mag += take; this.reserve -= take; this.reloadT = -1;
        this.game.ui.ammoChanged();
      }
    }
  }
  dropMag(player) {
    if (!player || !player.gun) return;
    const p = player.gun.mag.getWorldPosition(this._t);
    this.game.effects.shell(p, new THREE.Vector3(0, -0.3, 0));
  }
  cancelReload() { this.reloadT = -1; }
};
