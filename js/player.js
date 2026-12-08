/* ==========================================================
   LAST WITHDRAWAL — player.js
   The robber: detailed rig, responsive third-person locomotion
   (acceleration, sprint, strafe-while-aiming, jump, step-up),
   collision, shooting, interaction, vehicles, hiding, health.
   ========================================================== */
window.LW = window.LW || {};

LW.Player = class extends LW.Actor {
  constructor(game) {
    super('player');
    this.game = game;
    this.model = new LW.Humanoid({
      skin: 0xcf9f7e, jacket: 0x1f2226, shirt: 0x2a2c30, pants: 0x3b3e34, cargo: true, shoes: 0x141414,
      gloves: 0x101010, hood: true, hat: 'beanie', hatColor: 0x17181a, hatColor2: 0x2a2b2e, mask: 0x8c1d22, build: 1.05, scale: 1.0
    });
    game.scene.add(this.model.root);
    this.gun = LW.buildGlock();
    this.model.attachRight(this.gun.group);
    // duffel bag (appears once cash is collected)
    const b = new LW.GeoBuilder();
    b.addGeom(new THREE.CylinderGeometry(0.17, 0.17, 0.62, 10), 0x1a1c1f, 0, 0, 0, 0, 0, Math.PI / 2);
    b.box(0.64, 0.03, 0.05, 0x333333, 0, 0.16, 0.0);
    b.box(0.05, 0.36, 0.36, 0x26282c, -0.31, 0, 0); b.box(0.05, 0.36, 0.36, 0x26282c, 0.31, 0, 0);
    b.box(0.42, 0.04, 0.02, 0xc9a24a, 0, 0.12, 0.165);
    b.box(0.04, 0.7, 0.03, 0x111111, 0.12, 0.33, 0.12, 0, 0, -0.5);
    this.bag = new THREE.Mesh(b.build(), LW.getCharMaterial());
    this.bag.position.set(0, 0.3, -0.25); this.bag.rotation.z = 0.15; this.bag.castShadow = true;
    this.bag.visible = false;
    this.model.torso.add(this.bag);
    this.model.stepCb = (run) => { LW.Audio.footstep(this.pos, run, 'hard'); if (run && Math.random() < 0.5) game.effects.dust(this.pos, 1, 0.12); };
    this._v = new THREE.Vector3(); this._w = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.health = this.maxHealth = 100; this.alive = true;
    this.pos.set(0, 0.15, 0.8); this.vel.set(0, 0, 0); this.yaw = Math.PI; this.vy = 0;
    this.onGround = true; this.aiming = false; this.sprinting = false; this.aimHold = 0;
    this.inVehicle = false; this.vehicle = null; this.hidden = false; this.concealed = false;
    this.hasKeycard = false; this.cash = 0; this.lastShotT = -99; this.lastHurtT = -99; this.horizSpeed = 0;
    this.interactT = 0; this.currentInteract = null; this.deathCause = null;
    this.model.deathT = 0;
    if (this.model.root.parent !== this.game.scene) this.game.scene.add(this.model.root);
    this.model.root.position.copy(this.pos); this.model.root.rotation.set(0, this.yaw, 0);
    this.bag.visible = false; this.bag.scale.setScalar(1);
    this.gun.group.visible = true;
  }
  setCash(v) { this.cash = v; this.bag.visible = v > 0; this.bag.scale.setScalar(0.75 + Math.min(1, v / 860000) * 0.45); }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); this.game.ui.healthChanged(); }
  takeDamage(amount, src, point, dir, head) {
    if (!this.alive || this.game.state !== 'playing') return;
    if (this.game.debugGod) amount = 0;
    this.health -= amount; this.lastHurtT = this.game.time;
    if (point && dir) this.game.effects.blood(point, dir);
    LW.Audio.hurt();
    this.game.ui.damage(Math.min(1, amount / 25), src ? src.pos : null);
    this.game.camera3p.shake(0.35);
    this.game.ui.healthChanged();
    if (this.health <= 0) { this.health = 0; this.die('wasted'); }
  }
  die(cause) {
    if (!this.alive) return;
    this.alive = false; this.deathCause = cause;
    if (this.inVehicle) this.exitVehicle(true);
    this.game.lose(cause);
  }
  get isMoving() { return this.horizSpeed > 0.3; }

  update(dt) {
    const g = this.game, I = g.input, cam = g.camera3p;
    const W = g.world;
    if (!this.alive) {
      this.model.animate(dt, { dead: this.deathCause === 'wasted', handsUp: this.deathCause === 'busted', speed: 0 });
      return;
    }
    if (this.inVehicle) { this.updateInVehicle(dt); return; }
    const playing = g.state === 'playing';

    // ---------- input ----------
    let ix = 0, iz = 0;
    if (playing) {
      if (I.key('KeyW')) iz += 1; if (I.key('KeyS')) iz -= 1;
      if (I.key('KeyD')) ix += 1; if (I.key('KeyA')) ix -= 1;
    }
    const il = Math.hypot(ix, iz); if (il > 0) { ix /= il; iz /= il; }
    const wantAim = playing && I.mouse.right;
    this.aimHold = Math.max(0, this.aimHold - dt);
    this.aiming = (wantAim || this.aimHold > 0) && !g.weapon.reloading;
    this.sprinting = playing && I.key('ShiftLeft', 'ShiftRight') && iz > 0.2 && !wantAim && this.onGround;
    if (this.sprinting) this.aimHold = 0, this.aiming = false;
    const cy = cam.yaw;
    const fx = Math.sin(cy), fz = Math.cos(cy), rx = -Math.cos(cy), rz = Math.sin(cy);
    const speed = this.aiming ? 2.5 : this.sprinting ? 7.3 : 4.5;
    const dvx = (fx * iz + rx * ix) * speed, dvz = (fz * iz + rz * ix) * speed;

    // ---------- acceleration / deceleration ----------
    const accel = this.onGround ? (il > 0 ? 14 : 11) : 2.5;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (dvx - this.vel.x) * k;
    this.vel.z += (dvz - this.vel.z) * k;
    // ---------- jump + gravity ----------
    if (playing && I.pressed('Space') && this.onGround) { this.vy = 5.6; this.onGround = false; LW.Audio.footstep(this.pos, true, 'hard'); }
    this.vy -= 18 * dt;
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vy * dt;
    // ---------- collision ----------
    g.separate(this, dt);
    W.resolveCylinder(this.pos, this.vel, this.radius, this.height, 0.42);
    g.vehicles.pushActor(this, dt);
    const ground = W.groundHeight(this.pos.x, this.pos.z, 0.18, Math.max(prevY, this.pos.y), 0.45);
    if (this.pos.y <= ground) {
      if (!this.onGround && this.vy < -7) { this.game.camera3p.shake(0.2); g.effects.dust(this.pos, 4, 0.2); }
      if (!this.onGround && this.vy < -12) this.takeDamage((-this.vy - 12) * 6, null);
      this.pos.y = ground; this.vy = 0; this.onGround = true;
    } else if (this.onGround && this.pos.y - ground < 0.5 && this.vy <= 0) {
      this.pos.y = ground; this.vy = 0;            // stick to stairs/curbs when walking down
    } else this.onGround = false;
    const ceil = W.ceilingHeight(this.pos.x, this.pos.z, 0.2, this.pos.y + this.height);
    if (this.pos.y + this.height > ceil && this.vy > 0) { this.vy = 0; this.pos.y = ceil - this.height; }
    this.horizSpeed = Math.hypot(this.vel.x, this.vel.z);

    // ---------- facing ----------
    if (this.aiming || this.aimHold > 0) this.yaw = LW.U.dampAngle(this.yaw, cy, 26, dt);
    else if (this.horizSpeed > 0.4) this.yaw = LW.U.dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 11, dt);

    // ---------- weapon ----------
    const W8 = g.weapon;
    if (playing) {
      // click-buffered firing: a quick tap while not aiming still fires once the body turns to the crosshair
      if (I.mouse.leftPressed) this.shotBuffer = 0.3;
      this.shotBuffer = Math.max(0, (this.shotBuffer || 0) - dt);
      if ((I.mouse.left || this.shotBuffer > 0) && !this.sprinting) {
        if (!this.aiming) this.aimHold = 0.7;
        if (this.aiming && Math.abs(LW.U.angleDiff(this.yaw, cy)) < 0.35 && W8.cool <= 0) {
          if (W8.tryFire(this, cam.camera)) { this.lastShotT = g.time; this.aimHold = Math.max(this.aimHold, 0.9); }
          this.shotBuffer = 0;
        }
      } else if (I.mouse.left && this.sprinting) { this.sprinting = false; this.aimHold = 0.7; }
      if (I.pressed('KeyR')) W8.startReload();
    }
    W8.update(dt, this);

    // ---------- concealment ----------
    this.concealed = g.city.inHideSpot(this.pos.x, this.pos.z) && this.horizSpeed < 2.8 && g.time - this.lastShotT > 3 && !this.aiming;

    // ---------- animation ----------
    this.model.root.position.copy(this.pos);
    this.model.root.rotation.y = this.yaw;
    const localPitch = cam.pitch;
    this.model.animate(dt, {
      speed: this.horizSpeed, sprint: this.sprinting, airborne: !this.onGround, armed: true,
      aiming: this.aiming, pitch: localPitch, reload: W8.reloadProgress, recoil: W8.recoil
    });
  }

  updateInVehicle(dt) {
    const v = this.vehicle;
    this.pos.copy(v.pos); this.pos.y = v.pos.y + 0.2;
    this.model.animate(dt, { sit: true, speed: 0 });
    this.concealed = false;
    // steering hands toward wheel
    const ar = this.model.arms;
    ar[0].sh.rotation.set(-1.25, -0.3, 0.1); ar[0].el.rotation.x = -0.5;
    ar[1].sh.rotation.set(-1.25, 0.3, -0.1); ar[1].el.rotation.x = -0.5;
    this.game.weapon.update(dt, this);
  }

  enterVehicle(v) {
    if (v.dead) { this.game.ui.toast('That vehicle is wrecked.', 'red'); return; }
    if (v.driver && v.driver !== this) v.ejectDriver(this.pos);
    this.inVehicle = true; this.vehicle = v; this.hidden = true;
    this.vel.set(0, 0, 0); this.vy = 0; this.aiming = false; this.aimHold = 0;
    this.game.weapon.cancelReload();
    v.setDriver(this);
    v.seat.add(this.model.root);
    this.model.root.position.set(0, 0, 0); this.model.root.rotation.set(0, 0, 0);
    this.gun.group.visible = false;
    LW.Audio.carDoor(v.pos);
    this.game.onEnterVehicle(v);
  }
  exitVehicle(force) {
    const v = this.vehicle; if (!v) return;
    if (!force && Math.abs(v.speed) > 9) { this.game.ui.toast('Slow down to bail out!', 'red'); return; }
    const W = this.game.world;
    const f = v.forward(this._v), r = v.right(this._w);
    const tries = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    let placed = false;
    for (const [sr, sf] of tries) {
      const px = v.pos.x + r.x * sr * (v.cfg.width / 2 + 0.7) + f.x * sf * (v.cfg.length / 2 + 0.8);
      const pz = v.pos.z + r.z * sr * (v.cfg.width / 2 + 0.7) + f.z * sf * (v.cfg.length / 2 + 0.8);
      const test = new THREE.Vector3(px, v.pos.y + 0.3, pz);
      if (W.raycast(v.pos.x, v.pos.y + 1, v.pos.z, px - v.pos.x, 0, pz - v.pos.z, 1, null, {})) continue;
      const tv = new THREE.Vector3();
      W.resolveCylinder(test, tv, this.radius, this.height, 0.42);
      if (Math.hypot(test.x - px, test.z - pz) < 0.3) { this.pos.set(test.x, W.groundHeight(test.x, test.z, 0.2, test.y + 0.5, 0.8), test.z); placed = true; break; }
    }
    if (!placed) this.pos.set(v.pos.x, v.pos.y + 1.6, v.pos.z);
    v.setDriver(null);
    this.inVehicle = false; this.vehicle = null; this.hidden = false;
    this.game.scene.add(this.model.root);
    this.model.root.position.copy(this.pos);
    this.yaw = v.yaw; this.model.root.rotation.set(0, this.yaw, 0);
    this.gun.group.visible = true;
    this.vel.set(v.vel.x * 0.3, 0, v.vel.z * 0.3);
    LW.Audio.carDoor(v.pos);
    this.game.onExitVehicle(v);
  }
};
