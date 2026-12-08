/* ==========================================================
   LAST WITHDRAWAL — missions.js
   Heist objective chain, world-space objective marker, the
   interaction system (tap / hold E), restricted-area stealth,
   getaway + safehouse win condition.
   ========================================================== */
window.LW = window.LW || {};

LW.Mission = class {
  constructor(game) {
    this.game = game;
    // objective marker
    const grp = new THREE.Group();
    const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, 0.35), transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 60, 12, 1, true), beamMat); beam.position.y = 30; grp.add(beam);
    const chev = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.4) }));
    chev.rotation.x = Math.PI; chev.position.y = 2.6; grp.add(chev);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.3, 0.35), transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; grp.add(ring);
    grp.renderOrder = 8;
    game.scene.add(grp);
    this.marker = grp; this.chev = chev; this.ring = ring; this.beam = beam;
    this.markerPos = new THREE.Vector3();
    this.reset();
  }
  reset() {
    this.stage = 'enter'; this.bagged = 0; this.totalCash = 0; this.holdT = 0; this.holdTarget = null;
    this.alarmTimer = -1; this.warnT = 0; this.safeHintT = 0;
    this.setObjective('Enter Meridian Savings & Trust', 'Walk in through the glass doors. Keep your weapon lowered.');
  }
  setObjective(text, sub) {
    this.objText = text; this.objSub = sub || '';
    this.game.ui.objective(text, sub);
  }
  restricted(p) {
    const b = this.game.bank;
    if (!b.insideBank(p) || b.alarm) return false;
    return p.z < -34.2 || (p.x < -10 && p.z < -33.5);
  }
  guardAlarm(guard) {
    const g = this.game;
    if (g.bank.alarm) return;
    g.bank.triggerAlarm();
    g.wanted.reportCrime(g.player.pos, 2, 'The guard caught you in a staff area — alarm raised!');
  }
  gotKeycard() {
    const g = this.game;
    g.player.hasKeycard = true; LW.Audio.pickup();
    g.ui.toast('Vault keycard acquired', 'green');
    this.stage = 'vault';
    this.setObjective('Open the vault', 'Use the keycard on the panel next to the vault door. Hold E.');
  }
  vaultOpened() {
    const g = this.game;
    this.stage = 'cash';
    g.ui.bigMessage('VAULT OPEN', 'A silent alarm just went out. Move fast.');
    setTimeout(() => {
      if (g.state !== 'playing') return;
      g.bank.triggerAlarm();
      g.wanted.reportCrime(g.bank.vaultCenter, 2, 'Silent alarm tripped — police dispatched to the bank!');
    }, 1800);
    this.setObjective('Bag the cash  (0/6)', 'Grab at least 3 stacks, then get out.');
  }
  collectCash(value, pos) {
    const g = this.game;
    this.bagged++; this.totalCash += value;
    g.player.setCash(this.totalCash);
    g.ui.cashChanged(this.totalCash);
    LW.Audio.cash();
    g.effects.billBurst(pos.clone().setY(pos.y + 0.2), g.player.pos.clone().setY(g.player.pos.y + 1.2), 10);
    if (this.stage === 'cash' || this.stage === 'escape') {
      if (this.bagged >= 3) { this.stage = 'escape'; this.setObjective(`Escape the bank  (${this.bagged}/6 bagged)`, this.bagged < 6 ? 'Grab more if you dare — or get out now.' : 'Vault cleaned out. Get out!'); }
      else this.setObjective(`Bag the cash  (${this.bagged}/6)`, `Grab at least ${3 - this.bagged} more.`);
    }
  }
  onEnterVehicle(v) {
    const g = this.game;
    if (this.stage === 'getaway' || this.stage === 'escape') {
      if (this.bagged >= 3) {
        this.stage = 'safehouse';
        this.setObjective('Lose the cops & reach the safehouse', 'Garage in the south-west — police must not see you go in.');
        if (g.wanted.stars >= 2 && g.wanted.seen) g.wanted.setMin(4, 'Police vehicles are joining the chase!');
        if (v.isGetaway) g.ui.toast('Getaway car: tuned engine, reinforced body.', 'green');
      }
    }
  }
  update(dt) {
    const g = this.game, P = g.player, b = g.bank;
    // ---------- stage progression ----------
    switch (this.stage) {
      case 'enter':
        this.markerPos.set(0, 0.75, -24.6);
        if (b.insideBank(P.pos)) { this.stage = 'keycard'; this.setObjective("Find the manager's vault keycard", 'The manager keeps it in the office. Stay out of the guard\'s sight in staff areas.'); }
        break;
      case 'keycard': this.markerPos.copy(b.keycard.pos).setY(b.keycard.pos.y - 0.8); break;
      case 'vault': this.markerPos.copy(b.keypadPos).setY(LW.BANK.FLOOR); break;
      case 'cash': {
        const pile = b.cashPiles.find(p => !p.taken);
        if (pile) this.markerPos.copy(pile.pos).setY(LW.BANK.FLOOR); else this.markerPos.copy(b.vaultCenter);
        break;
      }
      case 'escape':
        this.markerPos.set(0, 0.75, -24);
        if (!b.insideBank(P.pos) && !P.inVehicle) {
          this.stage = 'getaway';
          g.wanted.setMin(3, 'Backup has arrived at the bank!');
          this.setObjective('Reach the getaway car', 'East alley across the street. Break line of sight if they spot you.');
        }
        break;
      case 'getaway': {
        const gv = g.vehicles.getaway;
        if (gv) this.markerPos.copy(gv.pos);
        if (P.inVehicle) this.onEnterVehicle(P.vehicle);
        break;
      }
      case 'safehouse': {
        const sh = g.city.safehouse;
        this.markerPos.set(sh.x, 0.15, sh.z);
        const p = P.inVehicle ? P.vehicle.pos : P.pos;
        const inside = p.x > sh.x0 && p.x < sh.x1 && p.z > sh.z0 && p.z < sh.z1;
        if (inside) {
          const stopped = !P.inVehicle || Math.abs(P.vehicle.speed) < 3;
          if (g.wanted.seen && g.wanted.stars > 0) {
            this.safeHintT -= dt;
            if (this.safeHintT <= 0) { this.safeHintT = 3; g.ui.toast("They can see you! Lose them first — don't lead them to the safehouse.", 'red'); }
          } else if (stopped) { this.stage = 'done'; g.win(); }
          else if (this.safeHintT <= 0) { this.safeHintT = 2; g.ui.toast('Stop the car inside the garage.', 'green'); }
        }
        this.safeHintT -= dt;
        break;
      }
    }
    // ---------- marker animation ----------
    const t = g.time;
    const show = this.stage !== 'done' && g.state === 'playing';
    this.marker.visible = show;
    this.marker.position.copy(this.markerPos);
    this.chev.position.y = 2.6 + Math.sin(t * 3) * 0.15 + (this.stage === 'getaway' ? 1.2 : 0);
    this.chev.rotation.y = t * 2;
    this.ring.scale.setScalar(1 + Math.sin(t * 4) * 0.08);
    const dP = Math.hypot(this.markerPos.x - P.pos.x, this.markerPos.z - P.pos.z);
    this.beam.visible = dP > 12 && !b.insideBank(this.markerPos);
    g.ui.objectiveDistance(dP);

    // ---------- interactions ----------
    this.updateInteract(dt);
  }

  updateInteract(dt) {
    const g = this.game, P = g.player, I = g.input, ui = g.ui;
    if (g.state !== 'playing' || !P.alive) { ui.prompt(null); return; }
    if (P.inVehicle) {
      if (P.vehicle.dead || Math.abs(P.vehicle.speed) < 3) ui.prompt('F', P.vehicle.dead ? 'Bail out' : 'Exit vehicle', -1); else ui.prompt(null);
      if (I.pressed('KeyF')) P.exitVehicle();
      return;
    }
    // best interactable
    let best = null, bd = Infinity;
    const fwd = g.camera.getWorldDirection(this._f || (this._f = new THREE.Vector3()));
    for (const it of g.interactables) {
      if (it.enabled && !it.enabled()) continue;
      const dx = it.pos.x - P.pos.x, dy = it.pos.y - (P.pos.y + 1), dz = it.pos.z - P.pos.z;
      const d = Math.sqrt(dx * dx + dy * dy * 0.5 + dz * dz);
      if (d > it.radius) continue;
      const facing = (dx * fwd.x + dz * fwd.z) / Math.max(0.01, Math.hypot(dx, dz));
      const score = d - facing * 0.8;
      if (facing < -0.2 && d > 0.9) continue;
      if (score < bd) { bd = score; best = it; }
    }
    const veh = g.vehicles.nearestEnterable(P.pos, 1.6);
    if (best) {
      const usable = !best.canUse || best.canUse();
      const label = typeof best.label === 'function' ? best.label() : best.label;
      if (this.holdTarget !== best) { this.holdT = 0; this.holdTarget = best; }
      if (best.hold > 0 && usable) {
        if (I.key('KeyE')) {
          this.holdT += dt;
          ui.prompt('E', best.progressLabel && this.holdT > 0 ? best.progressLabel : label, this.holdT / best.hold);
          if (this.holdT >= best.hold) { this.holdT = 0; this.holdTarget = null; best.action(); }
          if (Math.random() < dt * 8) LW.Audio.beep(false);
        } else { this.holdT = Math.max(0, this.holdT - dt * 2); ui.prompt('E', label + '  (hold)', this.holdT / best.hold); }
      } else {
        ui.prompt('E', label, -1);
        if (I.pressed('KeyE')) { if (usable) best.action(); else { LW.Audio.dryFire(); ui.toast('You need the vault keycard.', 'red'); } }
      }
    } else if (veh) {
      const name = veh.isGetaway ? 'Get in the getaway car' : veh.driver === 'npc' ? 'Carjack' : veh.dead ? 'Wrecked' : veh.cfg.police ? 'Steal police cruiser' : 'Steal vehicle';
      ui.prompt('F', name, -1);
      this.holdTarget = null;
    } else { ui.prompt(null); this.holdTarget = null; }
    if (veh && I.pressed('KeyF') && !veh.dead) P.enterVehicle(veh);
  }
};
