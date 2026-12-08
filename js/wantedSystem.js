/* ==========================================================
   LAST WITHDRAWAL — wantedSystem.js
   Five-star heat system. Police only know the player's position
   through sightings, gunfire they hear, and radio reports.
   Losing line of sight starts a search; stay hidden long enough
   and the police lose track of you.
     1★ nearby police investigate     2★ active pursuit
     3★ additional officers           4★ police vehicles join
     5★ maximum response
   ========================================================== */
window.LW = window.LW || {};

LW.WantedSystem = class {
  constructor(game) { this.game = game; this.reset(); }
  reset() {
    this.heat = 0; this.lastKnown = new THREE.Vector3(); this.lastSeenT = -99; this.searchT = 0;
    this.maxStars = 0; this.everWanted = false; this.status = 'clear'; this._prevStars = 0; this.radioT = 0;
    this.chaseT = 0;
  }
  get stars() { return Math.max(0, Math.min(5, Math.floor(this.heat + 1e-6))); }
  get seen() { return this.game.time - this.lastSeenT < 1.4; }
  get searchDuration() { return [0, 12, 17, 23, 30, 38][this.stars]; }
  setMin(stars, msg) {
    if (this.heat < stars) { this.heat = stars; if (msg) this.game.ui.toast(msg, 'red'); }
    this._changed();
  }
  addHeat(x) { this.heat = Math.min(5.99, this.heat + x); this._changed(); }
  _changed() {
    const s = this.stars;
    if (s > this.maxStars) this.maxStars = s;
    if (s !== this._prevStars) {
      if (s > this._prevStars) {
        this.game.ui.wantedChanged(s, true);
        LW.Audio.beep(true);
        const msgs = [null, 'Police are investigating', 'Police are in pursuit', 'Backup is en route', 'Police vehicles are joining the chase', 'MAXIMUM RESPONSE'];
        if (msgs[s]) this.game.ui.bigMessage('★'.repeat(s), msgs[s]);
      } else this.game.ui.wantedChanged(s, false);
      this._prevStars = s;
      this.everWanted = this.everWanted || s > 0;
    }
  }
  /* a crime was reported by radio / panic button: police learn the position */
  reportCrime(pos, minStars, msg) {
    this.lastKnown.copy(pos);
    this.lastSeenT = Math.max(this.lastSeenT, this.game.time - 0.5);
    this.searchT = 0;
    if (this.stars < minStars) this.setMin(minStars, msg);
    const g = this.game;
    // nearby officers respond
    if (this.stars >= 1) for (const o of g.police.officers) {
      if (!o.alive || o.state === 'incar') continue;
      const d = o.pos.distanceTo(pos);
      if (d < (this.stars >= 2 ? 160 : 80) && (o.state === 'patrol' || o.state === 'return')) o.setState(this.stars >= 2 ? 'chase' : 'investigate');
    }
  }
  sighting(pos) {
    this.lastKnown.copy(pos); this.lastSeenT = this.game.time; this.searchT = 0;
  }
  copAssaulted(pos) { this.setMin(2, 'Assaulting an officer!'); this.lastKnown.copy(this.game.player.pos); this.lastSeenT = this.game.time; }
  copKilled(pos) { this.setMin(3, 'Officer down!'); this.addHeat(0.55); }
  civilianKilled(pos) { this.setMin(2, 'Civilian casualty reported!'); this.addHeat(0.3); this.lastKnown.copy(this.game.player.pos); this.lastSeenT = this.game.time; }
  carjack(pos) {
    const g = this.game;
    for (const o of g.police.officers) {
      if (!o.alive) continue;
      if (o.pos.distanceTo(pos) < 40 && g.world.lineOfSight(o.pos.x, o.pos.y + 1.6, o.pos.z, pos.x, pos.y + 1.2, pos.z)) { this.reportCrime(pos, Math.max(1, this.stars), 'Grand theft auto witnessed!'); return; }
    }
    g.civilians.scareAll(pos, 15, 0.8);
  }
  clear() {
    if (this.heat <= 0) return;
    this.heat = 0; this._changed(); this.searchT = 0;
    this.game.ui.toast('You lost the police.', 'green');
    this.game.ui.bigMessage('EVADED', 'The police lost your trail');
    this.game.police.standDown();
    LW.Audio.beep(false);
  }
  update(dt) {
    const g = this.game, P = g.player;
    const s = this.stars;
    if (s === 0) { this.status = 'clear'; this.searchT = 0; this.chaseT = 0; LW.Audio.setTension(0); return; }
    if (this.seen) {
      this.status = 'seen'; this.searchT = 0;
      // sustained pursuits escalate
      this.chaseT += dt;
      if (P.inVehicle && s >= 3 && this.chaseT > 8 && s < 4) this.setMin(4, 'Police vehicles are joining the chase!');
    } else {
      this.status = 'search';
      this.chaseT = Math.max(0, this.chaseT - dt);
      this.searchT += dt * (P.concealed ? 1.6 : 1) * (P.inVehicle && Math.abs(P.vehicle.speed) > 20 ? 1.15 : 1);
      if (this.searchT >= this.searchDuration) this.clear();
    }
    LW.Audio.setTension(this.stars);
    // periodic radio chatter while hunted
    this.radioT -= dt;
    if (this.radioT <= 0 && this.status === 'search' && s >= 2) {
      this.radioT = 9 + Math.random() * 6;
      const lines = ['Dispatch: "Suspect last seen near ' + this.area(this.lastKnown) + '."', 'Dispatch: "All units, keep eyes open — suspect is armed."', 'Unit 14: "No visual. Checking alleys."', 'Dispatch: "Set up a perimeter around ' + this.area(this.lastKnown) + '."'];
      g.ui.toast(LW.U.pick(lines), 'blue');
    }
  }
  area(p) {
    if (Math.abs(p.x) < 30 && p.z < -18 && p.z > -92) return 'Meridian Savings & Trust';
    if (Math.abs(p.x) < 30 && p.z > 0 && p.z < 60) return 'Founders Park';
    const ns = p.z < -50 ? 'north' : p.z > 40 ? 'south' : 'central';
    const ew = p.x < -50 ? 'west' : p.x > 50 ? 'east' : '';
    return (ns + (ew ? '-' + ew : '') + ' Meridian');
  }
  /* fraction of the search timer remaining (UI) */
  get searchFrac() { return this.stars > 0 && this.status === 'search' ? 1 - this.searchT / this.searchDuration : 0; }
};
