/* ==========================================================
   LAST WITHDRAWAL — policeAI.js
   Police officers + bank guard: perception (vision cone, range,
   line of sight, hearing, concealment), finite state machine
   (patrol / investigate / arrest / chase / combat / search /
   return), A* navigation with door handling and unstick logic,
   burst-fire combat. Police cars: respond / pursue / ram /
   deploy / search. Dispatch & spawning.
   ========================================================== */
window.LW = window.LW || {};

LW.POLICE_LOOK = () => ({
  skin: LW.U.pick(LW.CIV_PALETTE.skin), shirt: 0x1f2c47, pants: 0x141b2a, shoes: 0x0d0d0d, hat: 'police', hatColor: 0x141b2b,
  vest: 0x1b1d22, badge: true, police: true, belt: 0x0f0f0f, backText: 'POLICE', sleeves: 'long', build: 1.04 + Math.random() * 0.06, scale: 0.98 + Math.random() * 0.06
});
LW.GUARD_LOOK = () => ({
  skin: LW.U.pick(LW.CIV_PALETTE.skin), shirt: 0x6a7078, pants: 0x23262b, shoes: 0x111111, hat: 'cap', hatColor: 0x2a2d33,
  security: true, badge: true, belt: 0x111111, backText: 'SECURITY', build: 1.1, scale: 1.0
});

LW.PoliceOfficer = class extends LW.Actor {
  constructor(game, kind, x, y, z, yaw, look) {
    super('police');
    this.game = game; this.kind = kind || 'officer';
    this.model = new LW.Humanoid(look || (this.kind === 'guard' ? LW.GUARD_LOOK() : LW.POLICE_LOOK()));
    this.gun = LW.buildGlock(); this.model.attachRight(this.gun.group);
    game.scene.add(this.model.root);
    this.pos.set(x, y, z); this.yaw = yaw || 0;
    this.home = new THREE.Vector3(x, y, z);
    this.health = this.maxHealth = this.kind === 'guard' ? 80 : 100;
    this.state = 'patrol'; this.stateT = 0;
    this.path = null; this.pi = 0; this.goal = new THREE.Vector3(); this.repathT = 0;
    this.patrol = null; this.patrolI = 0;
    this.seesPlayer = false; this.lastSawT = -99; this.perceiveT = Math.random() * 0.2; this.suspicion = 0;
    this.aimT = 0; this.burst = 0; this.fireCool = 0; this.shotsInMag = 15; this.reloadT = 0;
    this.strafeDir = 1; this.strafeT = 0; this.speed = 0; this.armed = this.kind !== 'guard';
    this.progressT = 0; this.lastProgPos = new THREE.Vector3(x, y, z);
    this.searchPts = 0; this.lookAround = 0; this.recoil = 0; this.arrestT = 0; this.voiceT = 0;
    this.spawned = false; this.vehicle = null;
    this.model.stepCb = (run) => { if (this.pos.distanceToSquared(game.player.pos) < 600) LW.Audio.footstep(this.pos, run, 'hard'); };
    this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); this._t = new THREE.Vector3();
    this.sync();
  }
  sync() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  setState(s) { if (this.state === s) return; this.state = s; this.stateT = 0; this.path = null; this.repathT = 0; }

  takeDamage(amount, src, point, dir, head) {
    if (!this.alive) return;
    const g = this.game;
    this.health -= amount;
    if (point && dir) g.effects.blood(point, dir);
    if (src === g.player) {
      g.wanted.copAssaulted(this.pos);
      g.wanted.sighting(g.player.pos);
      this.lastSawT = g.time; this.seesPlayer = true;
      if (this.state !== 'combat') this.setState('combat');
      this.aimT = Math.max(this.aimT, 0.25);
    }
    if (this.health <= 0) {
      this.alive = false; this.state = 'dead'; this.deadTime = 0;
      this.deathDir = 1;
      if (src === g.player) { g.stats.kills++; g.wanted.copKilled(this.pos); }
      // drop ammo
      g.dropAmmo(this.pos);
      g.civilians.scareAll(this.pos, 25, 1);
    }
  }

  /* ---------- perception ---------- */
  perceive() {
    const g = this.game, P = g.player, W = g.world;
    this.seesPlayer = false;
    if (!P.alive) return 0;
    const target = P.inVehicle ? P.vehicle.pos : P.pos;
    const dx = target.x - this.pos.x, dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const alert = g.wanted.stars > 0 || this.state === 'combat' || this.state === 'chase';
    let range = alert ? 55 : 30;
    if (P.inVehicle) range += 20;
    if (P.concealed) range = alert ? 6 : 4;
    if (dist > range) return 0;
    const fov = alert ? 1.75 : 1.15; // half-angle (rad)
    const ang = Math.abs(LW.U.angleDiff(this.yaw, Math.atan2(dx, dz)));
    if (ang > fov && dist > 3.5) return 0;
    const ey = this.pos.y + 1.65;
    const ty = P.inVehicle ? target.y + 1.0 : P.pos.y + 1.35;
    if (!W.lineOfSight(this.pos.x, ey, this.pos.z, target.x, ty, target.z)) {
      if (P.inVehicle || !W.lineOfSight(this.pos.x, ey, this.pos.z, target.x, P.pos.y + 1.7, target.z)) return 0;
    }
    this.seesPlayer = true;
    return 1 - dist / range;
  }

  canShootPlayer() {
    const P = this.game.player;
    const t = P.inVehicle ? P.vehicle.pos : P.pos;
    return this.game.world.lineOfSight(this.pos.x, this.pos.y + 1.5, this.pos.z, t.x, t.y + (P.inVehicle ? 0.9 : 1.3), t.z);
  }

  /* ---------- navigation ---------- */
  moveTo(x, z, speed, dt, stopDist) {
    const g = this.game;
    this.repathT -= dt;
    const gm = Math.hypot(this.goal.x - x, this.goal.z - z);
    if (!this.path || this.repathT <= 0 || gm > 2.5) {
      this.goal.set(x, 0, z);
      this.path = g.nav.findPath(this.pos.x, this.pos.z, x, z, 25000);
      this.pi = 1; this.repathT = 1.0 + Math.random() * 0.6;
    }
    if (!this.path || this.pi >= this.path.length) { this.speed = LW.U.damp(this.speed, 0, 8, dt); return true; }
    const wp = this.path[this.pi];
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z; const d = Math.hypot(dx, dz);
    const last = this.pi === this.path.length - 1;
    if (d < (last ? (stopDist || 0.6) : 0.7)) { this.pi++; if (this.pi >= this.path.length) return true; }
    this.faceYaw = Math.atan2(dx, dz);
    this.speed = LW.U.damp(this.speed, speed, 6, dt);
    this.vel.x = Math.sin(this.faceYaw) * this.speed; this.vel.z = Math.cos(this.faceYaw) * this.speed;
    this.openDoorsAhead();
    return false;
  }
  openDoorsAhead() {
    for (const d of this.game.doors) {
      if (d.kind !== 'swing' || d.open || d.locked) continue;
      const dx = d.o.x - this.pos.x, dz = d.o.z - this.pos.z;
      if (dx * dx + dz * dz < 2.6 && dx * this.vel.x + dz * this.vel.z > 0) { d.setOpen(true, this.pos); d.npcOpened = true; d.autoClose = 0; }
    }
  }
  checkStuck(dt) {
    this.progressT += dt;
    if (this.progressT > 1.6) {
      const moved = this.pos.distanceTo(this.lastProgPos);
      if (this.speed > 1 && moved < 0.6) {
        // unstick: random sidestep + force repath
        this.path = null; this.repathT = 0;
        const a = Math.random() * Math.PI * 2;
        this.pos.x += Math.cos(a) * 0.3; this.pos.z += Math.sin(a) * 0.3;
      }
      this.lastProgPos.copy(this.pos); this.progressT = 0;
    }
  }

  /* ---------- combat ---------- */
  shoot(dt) {
    const g = this.game, P = g.player;
    this.fireCool -= dt;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.shotsInMag = 15; return; }
    if (this.aimT < 0.45 || this.fireCool > 0) return;
    if (!this.canShootPlayer()) return;
    const target = P.inVehicle ? P.vehicle.pos : P.pos;
    this.model.root.updateMatrixWorld(true);
    const muzzle = this.gun.muzzle.getWorldPosition(this._v);
    const tp = this._t.set(target.x, target.y + (P.inVehicle ? 0.9 : 1.2), target.z);
    const dist = muzzle.distanceTo(tp);
    const stars = g.wanted.stars;
    let acc = 0.6 - dist * 0.012 - Math.min(0.3, P.horizSpeed * 0.045) + stars * 0.035 + (P.inVehicle ? 0.1 : 0);
    if (P.concealed) acc -= 0.25;
    if (g.time - P.lastHurtT < 0.7) acc -= 0.2; // grace window so damage is readable
    acc = LW.U.clamp(acc, 0.08, 0.7);
    const hitRoll = Math.random() < acc;
    if (!hitRoll) {
      const off = 0.7 + Math.random() * 1.2, a = Math.random() * Math.PI * 2;
      tp.x += Math.cos(a) * off; tp.y += (Math.random() - 0.3) * off; tp.z += Math.sin(a) * off;
    }
    const d = this._d.subVectors(tp, muzzle).normalize();
    const hit = LW.Ballistics.cast(g, muzzle, d, dist + 6, this, null);
    if (hit && hit.kind === 'actor' && hit.actor === P && !hitRoll) hit.actor = P; // stray rounds can still connect
    const dmg = (stars >= 4 ? 10 : 8) + Math.random() * 3;
    if (hit && hit.kind === 'actor' && hit.actor.team === 'police' && hit.actor !== this) { /* friendly fire is reduced */ hit.actor.health -= 2; g.effects.impact(hit.point, hit.normal, 'dust'); }
    else if (hit && hit.kind === 'actor') { hit.actor.takeDamage(dmg, this, hit.point, d, false); LW.Audio.impact(hit.point, 'flesh'); }
    else if (hit && hit.kind === 'vehicle' && hit.vehicle === P.vehicle) { hit.vehicle.takeDamage(dmg * 0.6, this, hit.point); g.effects.impact(hit.point, hit.normal, hit.glass ? 'glass' : 'metal'); LW.Audio.impact(hit.point, 'metal'); if (Math.random() < 0.35) P.takeDamage(dmg * 0.45, this, null, null); }
    else LW.Ballistics.apply(g, hit, d, dmg, this);
    g.effects.tracer(muzzle, hit ? hit.point : tp);
    g.effects.muzzle(muzzle, d, false);
    LW.Audio.gunshot(muzzle, false);
    this.recoil = 1;
    this.shotsInMag--;
    this.burst--;
    if (this.shotsInMag <= 0) { this.reloadT = 2.0; this.burst = 0; }
    if (this.burst > 0) this.fireCool = 0.28 + Math.random() * 0.12;
    else { this.burst = 2 + Math.floor(Math.random() * 3); this.fireCool = 0.9 + Math.random() * 0.8 - stars * 0.08; }
    g.onGunshot(muzzle, this);
  }

  /* ---------- main update ---------- */
  update(dt) {
    const g = this.game, P = g.player, Wd = g.wanted;
    this.stateT += dt;
    if (!this.alive) {
      this.deadTime += dt;
      if (this.model.deathT < 1) this.model.animate(dt, { dead: true, deathDir: 1 });
      return;
    }
    if (this.state === 'incar') return;
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.voiceT -= dt;
    // perception (staggered)
    this.perceiveT -= dt;
    if (this.perceiveT <= 0) {
      this.perceiveT = 0.18;
      const vis = this.perceive();
      if (this.seesPlayer) {
        if (Wd.stars > 0) {
          this.suspicion = 1;
          this.lastSawT = g.time; Wd.sighting(P.inVehicle ? P.vehicle.pos : P.pos, this);
        } else {
          // at zero stars police only react to criminal behaviour
          const crime = (P.aiming && !P.inVehicle && Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < 28) || g.time - P.lastShotT < 1.5 || (g.bank.insideBank(P.pos) && g.bank.alarm);
          if (this.kind === 'guard' && g.mission.restricted(P.pos)) { this.suspicion += 0.1 * (0.6 + vis * 1.4); this.watching = true; }
          else if (crime) this.suspicion += 0.5;
          else { this.suspicion = Math.max(0, this.suspicion - 0.05); this.watching = false; }
          if (this.suspicion >= 1) {
            this.lastSawT = g.time;
            if (this.kind === 'guard' && !crime) { g.mission.guardAlarm(this); }
            else Wd.reportCrime(P.pos, g.time - P.lastShotT < 1.5 ? 2 : 1, this.kind === 'guard' ? 'The guard hit the panic button!' : 'An officer spotted your weapon!');
            Wd.sighting(P.pos, this);
          }
        }
      } else { this.watching = false; if (Wd.stars === 0) this.suspicion = Math.max(0, this.suspicion - 0.04); }
    }
    const stars = Wd.stars;
    const sawRecently = g.time - this.lastSawT < 0.6;
    const tgt = P.inVehicle ? P.vehicle.pos : P.pos;
    const distP = Math.hypot(tgt.x - this.pos.x, tgt.z - this.pos.z);

    // ---------- state transitions ----------
    if (stars === 0) {
      if (['chase', 'combat', 'search', 'arrest', 'investigate'].includes(this.state) && this.state !== 'patrol' && this.state !== 'return') this.setState('return');
    } else if (this.kind === 'guard' && !g.bank.insideBank(tgt) && !sawRecently && this.state !== 'search') {
      if (this.state !== 'return') this.setState('return'); // guards don't leave the bank
    } else {
      if (sawRecently) {
        if (stars === 1 && !P.inVehicle && this.kind !== 'guard') this.setState('arrest');
        else this.setState(distP < (P.inVehicle ? 40 : 30) && this.armed ? 'combat' : 'chase');
      } else if (this.state === 'combat' || this.state === 'arrest') { this.setState('chase'); }
      else if (this.state === 'patrol' || this.state === 'return' || this.state === 'idle') this.setState(stars >= 2 ? 'chase' : 'investigate');
    }
    if (this.kind === 'guard' && stars > 0) this.armed = true;

    // ---------- behaviours ----------
    let moveSpeed = 0, aiming = false;
    this.vel.x *= 0.85; this.vel.z *= 0.85;
    const lk = Wd.lastKnown;
    switch (this.state) {
      case 'patrol': {
        if (this.patrol) {
          const p = this.patrol[this.patrolI];
          if (this.moveTo(p.x, p.z, 1.5, dt)) { this.patrolI = (this.patrolI + 1) % this.patrol.length; this.path = null; }
          moveSpeed = 1.5;
        } else {
          // idle at post, glance around
          this.lookAround += dt;
          this.faceYaw = this.home.yaw !== undefined ? this.home.yaw + Math.sin(this.lookAround * 0.4) * 0.8 : this.yaw;
          if (this.watching) this.faceYaw = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
        }
        break;
      }
      case 'investigate': {
        if (this.moveTo(lk.x, lk.z, 3.2, dt, 1.5)) {
          this.lookAround += dt; this.faceYaw = this.yaw + Math.sin(this.lookAround * 2) * 0.05 + dt * 1.2;
          if (this.stateT > 12) this.setState('search');
        } else moveSpeed = 3.2;
        aiming = stars > 0;
        break;
      }
      case 'arrest': {
        // approach with weapon drawn, shout, arrest if the player complies
        aiming = this.armed;
        this.faceYaw = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
        if (distP > 2.2) { this.moveTo(tgt.x, tgt.z, 2.6, dt, 1.8); moveSpeed = 2.6; }
        if (this.voiceT <= 0) { this.voiceT = 4; g.ui.toast('Officer: "Police! Freeze — hands where I can see them!"', 'blue'); }
        if (sawRecently && (P.aiming || g.time - P.lastShotT < 1)) Wd.reportCrime(P.pos, 2, 'Suspect is armed and dangerous!');
        else if (this.stateT > 12) Wd.reportCrime(P.pos, 2, 'Suspect is resisting arrest!');
        if (distP < 2.6 && !P.inVehicle && P.horizSpeed < 0.8 && !P.aiming) { this.arrestT += dt; if (this.arrestT > 2.2) g.player.die('busted'); }
        else this.arrestT = Math.max(0, this.arrestT - dt * 2);
        break;
      }
      case 'chase': {
        const tx = sawRecently ? tgt.x : lk.x, tz = sawRecently ? tgt.z : lk.z;
        const arrived = this.moveTo(tx, tz, 5.6, dt, 2);
        moveSpeed = 5.6;
        if (arrived && !sawRecently) this.setState('search');
        aiming = false;
        break;
      }
      case 'combat': {
        aiming = true;
        this.faceYaw = Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z);
        this.aimT += dt;
        this.strafeT -= dt;
        if (this.strafeT <= 0) { this.strafeT = 1.2 + Math.random() * 1.6; this.strafeDir = Math.random() < 0.5 ? -1 : 1; if (Math.random() < 0.3) this.strafeDir = 0; }
        const fx = Math.sin(this.faceYaw), fz = Math.cos(this.faceYaw);
        let mx = -fz * this.strafeDir * 1.8, mz = fx * this.strafeDir * 1.8;
        if (distP < 6) { mx -= fx * 2; mz -= fz * 2; }
        else if (distP > 18) { mx += fx * 3; mz += fz * 3; }
        // don't strafe into walls
        if (!g.nav.walkableAt(this.pos.x + mx * 0.5, this.pos.z + mz * 0.5)) { this.strafeDir *= -1; mx = mz = 0; }
        this.vel.x = mx; this.vel.z = mz;
        moveSpeed = Math.hypot(mx, mz);
        if (sawRecently) this.shoot(dt);
        else { this.aimT = 0; }
        break;
      }
      case 'search': {
        aiming = true;
        if (!this.searchTarget || this.moveTo(this.searchTarget.x, this.searchTarget.z, 2.8, dt, 1.2)) {
          const r = 6 + this.searchPts * 4;
          const inBank = g.bank.insideBank(lk) || this.kind === 'guard';
          this.searchTarget = inBank ? LW.U.pick(g.bank.searchPoints) : (g.nav.randomWalkableNear(lk.x, lk.z, Math.min(30, r)) || { x: lk.x, z: lk.z });
          this.searchPts++; this.path = null;
          // bias searches toward hiding spots near the last known position
          if (!inBank && Math.random() < 0.4) { const hs = g.city.hideSpots.filter(h => Math.hypot(h.x - lk.x, h.z - lk.z) < 35); if (hs.length) { const h = LW.U.pick(hs); this.searchTarget = g.nav.randomWalkableNear(h.x, h.z, 3) || this.searchTarget; } }
        }
        moveSpeed = 2.8;
        break;
      }
      case 'return': {
        this.searchPts = 0; this.searchTarget = null; this.aimT = 0;
        if (this.moveTo(this.home.x, this.home.z, 1.6, dt, 1)) this.setState('patrol');
        moveSpeed = 1.6;
        break;
      }
    }
    if (this.state !== 'combat') this.aimT = Math.max(0, this.aimT - dt);

    // ---------- integrate ----------
    if (moveSpeed > 0 || Math.abs(this.vel.x) + Math.abs(this.vel.z) > 0.05) {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      g.separate(this, dt);
      g.world.resolveCylinder(this.pos, this.vel, this.radius, this.height, 0.42);
      g.vehicles.pushActor(this, dt);
      this.checkStuck(dt);
    } else this.speed = LW.U.damp(this.speed, 0, 8, dt);
    this.pos.y = LW.U.damp(this.pos.y, g.world.groundHeight(this.pos.x, this.pos.z, 0.18, this.pos.y, 0.45), 18, dt);
    if (this.faceYaw !== undefined) this.yaw = LW.U.dampAngle(this.yaw, this.faceYaw, aiming ? 12 : 8, dt);
    this.sync();
    // aim pitch toward player
    const dy = (tgt.y + 1.2) - (this.pos.y + 1.45);
    const pitch = aiming ? Math.atan2(dy, Math.max(1, distP)) : 0;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.model.animate(dt, { speed: hs, sprint: hs > 4.5, armed: this.armed, aiming: aiming && this.armed, pitch, recoil: this.recoil, reload: this.reloadT > 0 ? 1 - this.reloadT / 2 : -1, lookYaw: this.watching ? LW.U.angleDiff(this.yaw, Math.atan2(tgt.x - this.pos.x, tgt.z - this.pos.z)) : undefined });
    this.gun.group.visible = this.armed;
  }
};

/* ---------------- police car AI ---------------- */
LW.PoliceCarAI = class {
  constructor(game, v) {
    this.game = game; this.v = v; this.state = 'respond'; this.stateT = 0;
    this.route = null; this.ri = 0; this.repathT = 0; this.seesT = -99; this.perceiveT = 0;
  }
  setState(s) { if (this.state !== s) { this.state = s; this.stateT = 0; this.route = null; } }
  perceive() {
    const g = this.game, P = g.player, v = this.v;
    const t = P.inVehicle ? P.vehicle.pos : P.pos;
    const d = Math.hypot(t.x - v.pos.x, t.z - v.pos.z);
    const range = P.concealed ? 5 : P.inVehicle ? 80 : 55;
    if (d > range) return false;
    if (!g.world.lineOfSight(v.pos.x, v.pos.y + 1.3, v.pos.z, t.x, t.y + 1.0, t.z)) return false;
    return true;
  }
  followRoute(tx, tz, speed, dt) {
    const g = this.game, v = this.v, city = g.city;
    this.repathT -= dt;
    if (!this.route || this.repathT <= 0) {
      const a = city.nearestRoadNode(v.pos.x, v.pos.z), b = city.nearestRoadNode(tx, tz);
      this.route = city.roadPath(a, b); this.ri = 0; this.repathT = 2.5;
      // skip the first node if we're already past it
      if (this.route.length > 1) {
        const n0 = this.route[0], n1 = this.route[1];
        const along = (v.pos.x - n0.x) * (n1.x - n0.x) + (v.pos.z - n0.z) * (n1.z - n0.z);
        if (along > 0) this.ri = 1;
      }
    }
    let px = tx, pz = tz;
    if (this.route && this.ri < this.route.length) {
      const n = this.route[this.ri];
      if (Math.hypot(n.x - v.pos.x, n.z - v.pos.z) < 9) this.ri++;
      if (this.ri < this.route.length) { px = this.route[this.ri].x; pz = this.route[this.ri].z; }
    }
    return LW.driveToward(v, px, pz, speed, dt);
  }
  update(dt) {
    const g = this.game, v = this.v, P = g.player, Wd = g.wanted;
    if (v.dead || v.driver !== 'police') return;
    this.stateT += dt;
    this.perceiveT -= dt;
    if (this.perceiveT <= 0) {
      this.perceiveT = 0.25;
      if (Wd.stars > 0 && this.perceive()) { this.seesT = g.time; Wd.sighting(P.inVehicle ? P.vehicle.pos : P.pos, this); }
    }
    const sees = g.time - this.seesT < 1.0;
    const tgt = P.inVehicle ? P.vehicle.pos : P.pos;
    const lk = Wd.lastKnown;
    v.siren = Wd.stars > 0;
    if (Wd.stars === 0) { this.setState('leave'); }
    switch (this.state) {
      case 'respond': {
        const d = this.followRoute(lk.x, lk.z, 30, dt);
        if (sees && P.inVehicle) this.setState('pursuit');
        else if ((sees && !P.inVehicle && Math.hypot(tgt.x - v.pos.x, tgt.z - v.pos.z) < 30) || Math.hypot(lk.x - v.pos.x, lk.z - v.pos.z) < 22) this.setState('deploy');
        else if (this.stateT > 60) this.setState('deploy');
        void d;
        break;
      }
      case 'pursuit': {
        if (!P.inVehicle) { if (Math.hypot(tgt.x - v.pos.x, tgt.z - v.pos.z) < 35) this.setState('deploy'); else this.setState('respond'); break; }
        const pv = P.vehicle;
        const dist = Math.hypot(pv.pos.x - v.pos.x, pv.pos.z - v.pos.z);
        if (sees) {
          const lead = Math.min(1.2, dist / 30);
          const tx = pv.pos.x + pv.vel.x * lead, tz = pv.pos.z + pv.vel.z * lead;
          if (g.world.lineOfSight(v.pos.x, v.pos.y + 0.8, v.pos.z, tx, 0.8, tz)) LW.driveToward(v, tx, tz, dist < 15 ? 44 : 40, dt);
          else this.followRoute(tx, tz, 34, dt);
          // blocked/stopped player: box them in and deploy
          if (dist < 9 && Math.abs(pv.speed) < 2 && this.stateT > 3) this.setState('deploy');
        } else {
          this.followRoute(lk.x, lk.z, 30, dt);
          if (Math.hypot(lk.x - v.pos.x, lk.z - v.pos.z) < 15) this.setState('search');
        }
        break;
      }
      case 'search': {
        if (!this.searchPt || Math.hypot(this.searchPt.x - v.pos.x, this.searchPt.z - v.pos.z) < 12 || this.stateT > 25) {
          const n = g.city.roadNodes[g.city.nearestRoadNode(lk.x + (Math.random() - 0.5) * 120, lk.z + (Math.random() - 0.5) * 120)];
          this.searchPt = { x: n.x, z: n.z }; this.stateT = 0; this.route = null;
        }
        this.followRoute(this.searchPt.x, this.searchPt.z, 16, dt);
        if (sees) this.setState(P.inVehicle ? 'pursuit' : 'deploy');
        break;
      }
      case 'deploy': {
        v.throttle = 0; v.brake = 1; v.steer = 0;
        if (Math.abs(v.speed) < 2) g.police.deployCrew(v, tgt);
        break;
      }
      case 'leave': {
        if (!this.exitPt) { const nodes = g.city.roadNodes.filter(n => Math.abs(n.x) > 140 || Math.abs(n.z) > 140); this.exitPt = LW.U.pick(nodes); }
        this.followRoute(this.exitPt.x, this.exitPt.z, 14, dt);
        if (Wd.stars > 0) { this.exitPt = null; this.setState('respond'); }
        break;
      }
    }
  }
  onDamaged(src) { if (src === this.game.player) this.game.wanted.copAssaulted(this.v.pos); }
};

/* ---------------- manager / dispatch ---------------- */
LW.PoliceManager = class {
  constructor(game) { this.game = game; this.officers = []; this.cars = []; this.spawnT = 0; this.carSpawnT = 0; this._v = new THREE.Vector3(); }
  addOfficer(kind, x, y, z, yaw) {
    const o = new LW.PoliceOfficer(this.game, kind, x, y, z, yaw);
    o.home.yaw = yaw;
    this.officers.push(o); this.game.actors.push(o);
    return o;
  }
  spawnInitial() {
    const g = this.game;
    // foot patrol around the bank block
    const ring = [{ x: -31, z: -19 }, { x: 31, z: -19 }, { x: 31, z: -91 }, { x: -31, z: -91 }];
    const a = this.addOfficer('officer', -31, 0.15, -40, 0); a.patrol = ring; a.patrolI = 0;
    const b = this.addOfficer('officer', 31, 0.15, -60, Math.PI); b.patrol = ring.slice().reverse(); b.patrolI = 1;
    // a pair across the park
    const c = this.addOfficer('officer', -20, 0.15, 30, 0); c.patrol = [{ x: -24, z: 4 }, { x: 24, z: 4 }, { x: 24, z: 56 }, { x: -24, z: 56 }];
    // station officers on duty
    const st = g.city.policeStation;
    this.addOfficer('officer', st.x - 2, 0.15, st.z - 2, -Math.PI / 2);
    this.addOfficer('officer', st.x - 2, 0.15, st.z + 2, -Math.PI / 2);
    // bank guard
    const gs = g.bank.guardSpot;
    this.guard = this.addOfficer('guard', gs.x, gs.y, gs.z, gs.yaw);
    this.guard.patrol = [{ x: 10, z: -29 }, { x: 10, z: -32.5 }, { x: -6, z: -32.5 }, { x: -10, z: -28 }, { x: 4, z: -27.5 }];
    for (const o of this.officers) o.spawned = false;
  }
  clear() {
    const g = this.game;
    for (const o of this.officers) g.scene.remove(o.model.root);
    this.officers.length = 0;
    this.cars.length = 0;
    this.guard = null;
  }
  activeCount() { let n = 0; for (const o of this.officers) if (o.alive && o.state !== 'incar' && o.kind !== 'guard') n++; return n; }
  activeCars() { let n = 0; for (const v of this.cars) if (!v.dead && v.ai && v.ai.state !== 'leave' && v.driver === 'police') n++; return n; }
  visibleToPlayer(x, y, z) {
    const g = this.game, cam = g.camera;
    const d = this._v.set(x - cam.position.x, y - cam.position.y, z - cam.position.z);
    const len = d.length(); d.divideScalar(len);
    const f = cam.getWorldDirection(new THREE.Vector3());
    if (d.dot(f) < 0.45) return false;
    return g.world.lineOfSight(cam.position.x, cam.position.y, cam.position.z, x, y, z);
  }
  findFootSpawn(center) {
    const g = this.game;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, r = 45 + Math.random() * 40;
      const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
      if (Math.abs(x) > 140 || Math.abs(z) > 140) continue;
      if (!g.nav.walkableAt(x, z)) continue;
      if (g.bank.insideBank({ x, z, y: 1 })) continue;
      if (this.visibleToPlayer(x, 1.5, z)) continue;
      return { x, z };
    }
    return null;
  }
  findCarSpawn() {
    const g = this.game, P = g.player.pos;
    const nodes = g.city.roadNodes.filter(n => { const d = Math.hypot(n.x - P.x, n.z - P.z); return d > 85 && d < 200; });
    for (let i = 0; i < 10 && nodes.length; i++) {
      const n = LW.U.pick(nodes);
      if (this.visibleToPlayer(n.x, 1, n.z)) continue;
      if (g.vehicles.list.some(v => v.pos.distanceToSquared(this._v.set(n.x, 0, n.z)) < 49)) continue;
      return n;
    }
    return null;
  }
  spawnCar(node) {
    const g = this.game, lk = g.wanted.lastKnown;
    const v = g.vehicles.spawn('police', 0x15171b, node.x, node.z, Math.atan2(lk.x - node.x, lk.z - node.z));
    v.driver = 'police'; v.lightsOn = true; v.siren = true;
    v.policeCrew = [LW.POLICE_LOOK(), LW.POLICE_LOOK()];
    // visible crew in seats
    v.crewModels = [];
    for (const [i, seat] of [[0, v.seat], [1, v.passengerSeat]]) {
      const h = new LW.Humanoid(v.policeCrew[i]);
      for (let k = 0; k < 20; k++) h.animate(0.05, { sit: true });
      seat.add(h.root); v.crewModels.push(h);
    }
    v.ai = new LW.PoliceCarAI(g, v);
    this.cars.push(v);
    return v;
  }
  deployCrew(v, threat) {
    const g = this.game;
    if (!v.policeCrew || !v.policeCrew.length) return;
    const r = v.right(new THREE.Vector3()), f = v.forward(new THREE.Vector3());
    v.policeCrew.forEach((look, i) => {
      const side = i === 0 ? -1 : 1;
      let x = v.pos.x + r.x * side * (v.cfg.width / 2 + 0.7) - f.x * 0.3, z = v.pos.z + r.z * side * (v.cfg.width / 2 + 0.7) - f.z * 0.3;
      if (!g.nav.walkableAt(x, z)) { const p = g.nav.randomWalkableNear(x, z, 3) || { x: v.pos.x - f.x * 3.5, z: v.pos.z - f.z * 3.5 }; x = p.x; z = p.z; }
      const o = new LW.PoliceOfficer(g, 'officer', x, g.world.groundHeight(x, z, 0.2, 2, 2.5), z, v.yaw, look);
      o.spawned = true; o.home.set(x, o.pos.y, z); o.home.yaw = v.yaw;
      o.setState(g.wanted.stars >= 2 ? 'chase' : 'investigate');
      this.officers.push(o); g.actors.push(o);
    });
    v.policeCrew = null;
    if (v.crewModels) { for (const h of v.crewModels) h.root.parent && h.root.parent.remove(h.root); v.crewModels = null; }
    v.driver = null; v.ai = null; v.throttle = 0; v.brake = 1;
    v.siren = g.wanted.stars > 0; v.deployedCar = true;
    LW.Audio.carDoor(v.pos); LW.Audio.radio(v.pos);
  }
  standDown() {
    for (const o of this.officers) if (o.alive && o.state !== 'incar') o.setState('return');
  }
  update(dt) {
    const g = this.game, Wd = g.wanted, P = g.player;
    const stars = Wd.stars;
    for (const o of this.officers) {
      const far = o.pos.distanceToSquared(P.pos) > 170 * 170;
      o.model.root.visible = !far;
      if (far && stars === 0 && o.state === 'patrol' && !o.patrol) continue;
      o.update(dt);
    }
    // dispatch reinforcements
    const footTarget = [0, 2, 4, 7, 9, 11][stars];
    const carTarget = [0, 0, 0, 0, 2, 4][stars];
    this.spawnT -= dt; this.carSpawnT -= dt;
    if (stars >= 2 && this.spawnT <= 0 && this.activeCount() < footTarget) {
      this.spawnT = 5 - stars * 0.5;
      const p = this.findFootSpawn(Wd.lastKnown);
      if (p) {
        const o = this.addOfficer('officer', p.x, g.world.groundHeight(p.x, p.z, 0.2, 2, 2.5), p.z, 0);
        o.spawned = true; o.setState('chase');
      }
    }
    if (stars >= 4 && this.carSpawnT <= 0 && this.activeCars() < carTarget) {
      this.carSpawnT = 6 - stars * 0.6;
      const n = this.findCarSpawn();
      if (n) { this.spawnCar(n); g.ui.toast('Dispatch: "All units, suspect vehicle heading ' + this.heading() + '!"', 'blue'); }
    }
    // remove dead bodies far away and despawn spawned units after the heat dies down
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i];
      const d2 = o.pos.distanceToSquared(P.pos);
      const gone = (!o.alive && o.deadTime > 20 && d2 > 60 * 60) || (o.spawned && stars === 0 && d2 > 80 * 80 && !this.visibleToPlayer(o.pos.x, o.pos.y + 1, o.pos.z));
      if (gone) { g.scene.remove(o.model.root); this.officers.splice(i, 1); const ai = g.actors.indexOf(o); if (ai >= 0) g.actors.splice(ai, 1); }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i];
      const d2 = v.pos.distanceToSquared(P.pos);
      if (stars === 0 && d2 > 110 * 110 && !this.visibleToPlayer(v.pos.x, v.pos.y + 1, v.pos.z) && P.vehicle !== v) { g.vehicles.remove(v); this.cars.splice(i, 1); }
    }
  }
  heading() {
    const P = this.game.player; const v = P.inVehicle ? P.vehicle.vel : P.vel;
    if (Math.hypot(v.x, v.z) < 1) return 'downtown';
    const a = Math.atan2(v.x, -v.z) * 180 / Math.PI;
    const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
    return dirs[(Math.round(((a + 360) % 360) / 45)) % 8];
  }
};
