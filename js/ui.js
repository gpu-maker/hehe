/* ==========================================================
   LAST WITHDRAWAL — ui.js
   HUD (health, cash, ammo, wanted stars, objectives, prompts,
   crosshair, hit markers, damage direction, toasts), rotating
   minimap, menus (main / pause / settings / controls / end).
   ========================================================== */
window.LW = window.LW || {};

LW.DEFAULT_SETTINGS = { quality: 'high', post: true, shadows: true, fov: 70, sens: 1.0, invert: false, volume: 0.7, shake: true, fps: false };

LW.UI = class {
  constructor(game) {
    this.game = game;
    const $ = (id) => document.getElementById(id);
    this.$ = $;
    this.el = {
      hud: $('hud'), obj: $('objective-panel'), objText: $('objective-text'), objSub: $('objective-sub'),
      stars: $('wanted-stars'), wstatus: $('wanted-status'), cash: $('cash-value'), cashBox: $('cash-display'),
      hpFill: $('hp-fill'), hpGhost: $('hp-ghost'), hpVal: $('hp-value'), vehRow: $('veh-row'), vehFill: $('veh-fill'), speed: $('speed-value'),
      mag: $('ammo-mag'), reserve: $('ammo-reserve'), pips: $('ammo-pips'), reloadHint: $('reload-hint'), weapon: $('weapon-panel'),
      cross: $('crosshair'), hit: $('hitmarker'), prompt: $('interact-prompt'), promptKey: $('interact-key'), promptText: $('interact-text'),
      promptProg: $('interact-progress'), toasts: $('toasts'), big: $('big-message'), dmg: $('damage-vignette'), hide: $('hide-vignette'),
      flash: $('flash-overlay'), hint: $('controls-hint'), fps: $('fps-counter'), minimap: $('minimap')
    };
    this.mm = this.el.minimap.getContext('2d');
    for (let i = 0; i < 5; i++) { const s = document.createElement('div'); s.className = 'star'; this.el.stars.appendChild(s); }
    this.starEls = Array.from(this.el.stars.children);
    for (let i = 0; i < 17; i++) this.el.pips.appendChild(document.createElement('i'));
    this.pipEls = Array.from(this.el.pips.children);
    this.dmgAlpha = 0; this.hitT = 0; this.bigT = 0; this.objDist = 0; this.fpsAcc = 0; this.fpsN = 0; this.hintT = 14;
    this.promptState = '';
    this.returnTo = 'main-menu';
    this.loadSettings();
    this.bindMenus();
    document.querySelector('.minimap-n').style.display = 'none';
  }

  /* ---------------- settings ---------------- */
  loadSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem('lw_settings') || '{}'); } catch (e) { s = {}; }
    this.game.settings = Object.assign({}, LW.DEFAULT_SETTINGS, s);
    if (!window.LW_POST_AVAILABLE) this.game.settings.post = false;
  }
  saveSettings() { try { localStorage.setItem('lw_settings', JSON.stringify(this.game.settings)); } catch (e) { } }
  syncSettingsForm() {
    const s = this.game.settings, $ = this.$;
    $('set-quality').value = s.quality; $('set-post').checked = s.post; $('set-post').disabled = !window.LW_POST_AVAILABLE;
    $('set-shadows').checked = s.shadows; $('set-fov').value = s.fov; $('set-sens').value = s.sens;
    $('set-invert').checked = s.invert; $('set-volume').value = s.volume; $('set-shake').checked = s.shake; $('set-fps').checked = s.fps;
    $('val-fov').textContent = s.fov + '°'; $('val-sens').textContent = (+s.sens).toFixed(2); $('val-vol').textContent = Math.round(s.volume * 100) + '%';
  }
  bindMenus() {
    const g = this.game, $ = this.$;
    const click = (id, fn) => $(id).addEventListener('click', (e) => { e.stopPropagation(); LW.Audio.uiClick(); fn(e); });
    click('btn-start', () => g.start());
    click('btn-menu-controls', () => this.openOverlay('controls-screen', 'main-menu'));
    click('btn-menu-settings', () => this.openOverlay('settings-screen', 'main-menu'));
    click('btn-resume', () => g.resume());
    click('btn-pause-controls', () => this.openOverlay('controls-screen', 'pause-menu'));
    click('btn-pause-settings', () => this.openOverlay('settings-screen', 'pause-menu'));
    click('btn-pause-restart', () => g.restart());
    click('btn-pause-quit', () => g.toMenu());
    click('btn-end-restart', () => g.restart());
    click('btn-end-menu', () => g.toMenu());
    $('click-to-play').addEventListener('click', () => g.resume());
    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); LW.Audio.uiClick(); this.closeOverlay(); }));
    click('btn-settings-reset', () => { g.settings = Object.assign({}, LW.DEFAULT_SETTINGS); if (!window.LW_POST_AVAILABLE) g.settings.post = false; this.syncSettingsForm(); this.saveSettings(); g.applySettings(); });
    const bind = (id, key, conv) => $(id).addEventListener('input', (e) => {
      const t = e.target; g.settings[key] = t.type === 'checkbox' ? t.checked : conv ? conv(t.value) : t.value;
      this.syncSettingsForm(); this.saveSettings(); g.applySettings();
    });
    bind('set-quality', 'quality'); bind('set-post', 'post'); bind('set-shadows', 'shadows');
    bind('set-fov', 'fov', Number); bind('set-sens', 'sens', Number); bind('set-invert', 'invert');
    bind('set-volume', 'volume', Number); bind('set-shake', 'shake'); bind('set-fps', 'fps');
    $('set-quality').addEventListener('change', (e) => { g.settings.quality = e.target.value; this.saveSettings(); g.applySettings(); });
    this.syncSettingsForm();
  }
  show(id, on) { this.$(id).classList.toggle('visible', !!on); }
  openOverlay(id, from) { this.returnTo = from; this.show(from, false); this.syncSettingsForm(); this.show(id, true); }
  closeOverlay() { this.show('controls-screen', false); this.show('settings-screen', false); this.show(this.returnTo, true); }
  hideAllScreens() { ['main-menu', 'pause-menu', 'controls-screen', 'settings-screen', 'end-screen', 'click-to-play', 'loading-screen'].forEach(id => this.show(id, false)); }
  setHud(on) { this.el.hud.classList.toggle('hidden', !on); }

  /* ---------------- HUD events ---------------- */
  objective(text, sub) {
    this.el.objText.textContent = text; this.objSubBase = sub || ''; this.el.objSub.textContent = this.objSubBase;
    this.el.obj.classList.remove('flash'); void this.el.obj.offsetWidth; this.el.obj.classList.add('flash');
  }
  objectiveDistance(d) {
    const v = Math.round(d);
    if (v === this.objDist) return; this.objDist = v;
    this.el.objSub.textContent = (this.objSubBase ? this.objSubBase + '  ·  ' : '') + v + ' m';
  }
  toast(msg, color) {
    const el = document.createElement('div');
    el.className = 'toast ' + (color || '');
    el.textContent = msg;
    this.el.toasts.appendChild(el);
    while (this.el.toasts.children.length > 5) this.el.toasts.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 450); }, 4200);
  }
  bigMessage(title, sub) {
    this.el.big.innerHTML = '';
    const t = document.createElement('div'); t.textContent = title; this.el.big.appendChild(t);
    if (sub) { const s = document.createElement('small'); s.textContent = sub; this.el.big.appendChild(s); }
    this.el.big.classList.add('on'); this.bigT = 2.6;
  }
  prompt(key, text, progress) {
    const st = key ? key + text + (progress >= 0 ? Math.round(progress * 50) : '') : '';
    if (st === this.promptState) return;
    this.promptState = st;
    if (!key) { this.el.prompt.classList.remove('on'); return; }
    this.el.promptKey.textContent = key; this.el.promptText.textContent = text;
    this.el.prompt.classList.add('on');
    const showP = progress !== undefined && progress > 0;
    this.el.promptProg.classList.toggle('on', showP);
    if (showP) this.el.promptProg.firstElementChild.style.width = Math.min(100, progress * 100) + '%';
  }
  ammoChanged() {
    const w = this.game.weapon;
    this.el.mag.textContent = w.mag; this.el.reserve.textContent = w.reserve;
    this.el.mag.classList.toggle('low', w.mag <= 4);
    this.pipEls.forEach((p, i) => p.classList.toggle('empty', i >= w.mag));
    this.el.reloadHint.classList.toggle('on', w.mag === 0 && !w.reloading);
    this.el.reloadHint.textContent = w.reserve > 0 ? 'PRESS R TO RELOAD' : 'NO AMMO';
  }
  healthChanged() {
    const P = this.game.player, f = Math.max(0, P.health / P.maxHealth);
    this.el.hpFill.style.width = (f * 100) + '%'; this.el.hpGhost.style.width = (f * 100) + '%';
    this.el.hpVal.textContent = Math.ceil(P.health);
    this.el.hpFill.classList.toggle('low', f < 0.3);
  }
  cashChanged(v) {
    this.el.cash.textContent = v.toLocaleString('en-US');
    this.el.cashBox.classList.remove('bump'); void this.el.cashBox.offsetWidth; this.el.cashBox.classList.add('bump');
  }
  wantedChanged(stars, up) {
    this.starEls.forEach((s, i) => { s.classList.toggle('on', i < stars); if (up && i === stars - 1) { s.classList.add('pop'); setTimeout(() => s.classList.remove('pop'), 300); } });
  }
  damage(a, from) { this.dmgAlpha = Math.min(0.9, this.dmgAlpha + 0.35 + a * 0.4); }
  hitmarker(kill) { this.hitT = kill ? 0.45 : 0.22; this.el.hit.classList.toggle('kill', !!kill); }
  showEnd(win, title, sub, stats) {
    const $ = this.$;
    $('end-title').textContent = title;
    $('end-title').classList.toggle('win', win);
    $('end-sub').textContent = sub;
    const box = $('end-stats'); box.innerHTML = '';
    stats.forEach(([k, v]) => { const d = document.createElement('div'); const vv = document.createElement('div'); vv.className = 'v'; vv.textContent = v; const kk = document.createElement('div'); kk.className = 'k'; kk.textContent = k; d.appendChild(vv); d.appendChild(kk); box.appendChild(d); });
    this.show('end-screen', true);
  }
  resetHud() {
    this.toastsClear();
    this.wantedChanged(0, false);
    this.el.cash.textContent = '0';
    this.healthChanged(); this.ammoChanged();
    this.dmgAlpha = 0; this.hintT = 14; this.el.hint.classList.remove('faded');
    this.prompt(null); this.el.big.classList.remove('on');
  }
  toastsClear() { this.el.toasts.innerHTML = ''; }

  /* ---------------- per-frame ---------------- */
  update(dt) {
    const g = this.game, P = g.player, W = g.wanted, el = this.el;
    // damage vignette & low health pulse
    const low = P.alive && P.health < 30 ? 0.25 + Math.sin(g.time * 5) * 0.1 : 0;
    this.dmgAlpha = Math.max(low, this.dmgAlpha - dt * 1.2);
    el.dmg.style.opacity = this.dmgAlpha.toFixed(3);
    el.hide.style.opacity = P.concealed && W.stars > 0 ? '1' : P.concealed ? '0.5' : '0';
    // hit marker
    if (this.hitT > 0) { this.hitT -= dt; el.hit.style.opacity = Math.min(1, this.hitT * 6).toFixed(2); } else el.hit.style.opacity = '0';
    // big message fade
    if (this.bigT > 0) { this.bigT -= dt; if (this.bigT <= 0) el.big.classList.remove('on'); }
    // crosshair
    const showCross = !P.inVehicle && P.alive && g.state === 'playing';
    el.cross.classList.toggle('hidden-ch', !showCross);
    if (showCross) {
      const spread = g.weapon.spread(P);
      const px = 6 + spread * 420;
      el.cross.style.setProperty('--s', px.toFixed(1) + 'px');
      el.cross.style.opacity = P.aiming ? '1' : '0.55';
    }
    // wanted status
    const s = W.stars;
    let status = '', cls = '';
    if (s > 0) {
      if (W.status === 'seen') { status = 'SPOTTED'; cls = 'seen'; }
      else { status = 'SEARCHING  ' + Math.ceil(W.searchDuration - W.searchT) + 's'; cls = 'search'; }
    } else if (P.concealed) { status = 'HIDDEN'; }
    else if (g.police.guard && g.police.guard.alive && g.police.guard.watching && g.police.guard.suspicion > 0.05) { status = 'GUARD SUSPICIOUS ' + Math.round(g.police.guard.suspicion * 100) + '%'; cls = 'seen'; }
    if (status !== this._ws) { this._ws = status; el.wstatus.textContent = status; el.wstatus.className = cls; }
    const flash = s > 0 && W.status === 'search';
    if (flash !== this._flash) { this._flash = flash; this.starEls.forEach(st => st.classList.toggle('flash', flash)); }
    // weapon panel
    el.weapon.classList.toggle('reloading', g.weapon.reloading);
    el.weapon.style.opacity = P.inVehicle ? '0.35' : '1';
    // vehicle panel
    const v = P.inVehicle ? P.vehicle : null;
    el.vehRow.classList.toggle('on', !!v);
    if (v) { el.vehFill.style.width = (v.health / v.maxHealth * 100).toFixed(0) + '%'; el.speed.textContent = Math.round(Math.abs(v.speed) * 3.6) + ' km/h'; }
    // controls hint fades out after a while
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) el.hint.classList.add('faded'); }
    // fps
    if (g.settings.fps) {
      this.fpsAcc += dt; this.fpsN++;
      if (this.fpsAcc > 0.5) { el.fps.textContent = Math.round(this.fpsN / this.fpsAcc) + ' FPS · ' + g.renderer.info.render.calls + ' calls'; this.fpsAcc = 0; this.fpsN = 0; }
    } else if (el.fps.textContent) el.fps.textContent = '';
    this.drawMinimap();
  }
  toggleHint() { this.el.hint.classList.toggle('faded'); this.hintT = 0; }

  /* ---------------- minimap ---------------- */
  buildMapCanvas() {
    const city = this.game.city;
    const S = 2, size = 300 * S;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const c = cv.getContext('2d');
    const tx = (x) => (x + 150) * S, tz = (z) => (z + 150) * S;
    c.fillStyle = '#1a1e24'; c.fillRect(0, 0, size, size);
    const colors = { sidewalk: '#2b3038', road: '#3d434c', building: '#565e6b', lot: '#33383f', park: '#2f4a2c', alley: '#3a3f47', bank: '#b38a3a', police: '#2a4a8a', safehouse: '#3a8a4a' };
    const order = ['sidewalk', 'road', 'lot', 'park', 'alley', 'building', 'police', 'safehouse', 'bank'];
    for (const type of order) for (const r of city.mapRects) {
      if (r.type !== type) continue;
      c.fillStyle = colors[type];
      c.fillRect(tx(r.x0), tz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S);
      if (type === 'building' || type === 'bank' || type === 'police' || type === 'safehouse') { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1; c.strokeRect(tx(r.x0), tz(r.z0), (r.x1 - r.x0) * S, (r.z1 - r.z0) * S); }
    }
    // road centre lines
    c.strokeStyle = 'rgba(220,180,60,0.35)'; c.lineWidth = 1;
    for (const z of LW.CITY.ROADS_Z) { c.beginPath(); c.moveTo(0, tz(z)); c.lineTo(size, tz(z)); c.stroke(); }
    for (const x of LW.CITY.ROADS_X) { c.beginPath(); c.moveTo(tx(x), 0); c.lineTo(tx(x), size); c.stroke(); }
    c.font = 'bold 14px Oswald, sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,0.8)';
    c.fillText('$', tx(0), tz(-38)); c.fillText('PD', tx(city.policeStation.x + 18), tz(city.policeStation.z));
    this.mapCanvas = cv; this.mapS = S;
  }
  drawMinimap() {
    const g = this.game, c = this.mm, P = g.player, cam = g.camera3p;
    if (!this.mapCanvas) this.buildMapCanvas();
    const W = 220, H = 220, cx = W / 2, cy = H / 2;
    const zoom = P.inVehicle ? 0.85 : 1.25; // px per metre
    const S = this.mapS;
    const pp = P.inVehicle ? P.vehicle.pos : P.pos;
    const yaw = cam.yaw;
    const rot = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw));
    c.save();
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#121519'; c.fillRect(0, 0, W, H);
    c.translate(cx, cy); c.rotate(rot); c.scale(zoom / S, zoom / S);
    c.drawImage(this.mapCanvas, -(pp.x + 150) * S, -(pp.z + 150) * S);
    c.restore();
    const toMap = (x, z) => {
      const dx = (x - pp.x) * zoom, dz = (z - pp.z) * zoom;
      const cs = Math.cos(rot), sn = Math.sin(rot);
      return [cx + dx * cs - dz * sn, cy + dx * sn + dz * cs];
    };
    const R = 104;
    const clampEdge = (p) => { const dx = p[0] - cx, dy = p[1] - cy, d = Math.hypot(dx, dy); if (d > R) return [cx + dx / d * R, cy + dy / d * R, true]; return [p[0], p[1], false]; };
    // hide spots while wanted
    if (g.wanted.stars > 0) for (const h of g.city.hideSpots) { const p = toMap(h.x, h.z); if (Math.hypot(p[0] - cx, p[1] - cy) < R) { c.fillStyle = 'rgba(120,170,255,0.35)'; c.beginPath(); c.arc(p[0], p[1], 3, 0, 7); c.fill(); } }
    // vehicles of interest
    const gv = g.vehicles.getaway;
    if (gv && P.vehicle !== gv) { const p = clampEdge(toMap(gv.pos.x, gv.pos.z)); c.fillStyle = '#5fe08a'; c.fillRect(p[0] - 4, p[1] - 4, 8, 8); }
    // safehouse
    const sh = g.city.safehouse; { const p = clampEdge(toMap(sh.x, sh.z)); c.fillStyle = '#5fe08a'; c.beginPath(); c.moveTo(p[0], p[1] - 6); c.lineTo(p[0] + 6, p[1]); c.lineTo(p[0] + 4, p[1]); c.lineTo(p[0] + 4, p[1] + 5); c.lineTo(p[0] - 4, p[1] + 5); c.lineTo(p[0] - 4, p[1]); c.lineTo(p[0] - 6, p[1]); c.closePath(); c.fill(); }
    // police
    const blink = (g.time * 4 | 0) % 2;
    for (const o of g.police.officers) {
      if (!o.alive || o.state === 'incar') continue;
      const p = toMap(o.pos.x, o.pos.z); if (Math.hypot(p[0] - cx, p[1] - cy) > R) continue;
      // vision cone when hunting
      if (g.wanted.stars > 0 || o.kind === 'guard') {
        c.fillStyle = o.seesPlayer ? 'rgba(255,60,60,0.25)' : 'rgba(255,255,255,0.08)';
        const a = -Math.PI / 2 + rot + Math.atan2(Math.cos(o.yaw), Math.sin(o.yaw)) + Math.PI / 2 - Math.PI / 2;
        const ang = Math.atan2(Math.cos(o.yaw), Math.sin(o.yaw)) + rot;
        c.beginPath(); c.moveTo(p[0], p[1]); c.arc(p[0], p[1], 16, ang - 0.6, ang + 0.6); c.closePath(); c.fill();
        void a;
      }
      c.fillStyle = o.kind === 'guard' ? '#c0c0c0' : g.wanted.stars > 0 ? (blink ? '#ff3b3b' : '#3b8bff') : '#6aa0ff';
      c.beginPath(); c.arc(p[0], p[1], 3.5, 0, 7); c.fill();
    }
    for (const v of g.police.cars.concat(g.vehicles.list.filter(v => v.cfg.police && !g.police.cars.includes(v)))) {
      if (v.dead) continue;
      const p = toMap(v.pos.x, v.pos.z); if (Math.hypot(p[0] - cx, p[1] - cy) > R) continue;
      c.fillStyle = v.siren ? (blink ? '#3b8bff' : '#ff3b3b') : '#4a6aa0';
      c.fillRect(p[0] - 4, p[1] - 4, 8, 8);
    }
    // objective
    const m = g.mission.markerPos;
    if (g.mission.stage !== 'done') { const p = clampEdge(toMap(m.x, m.z)); c.fillStyle = '#f2b33d'; c.strokeStyle = '#000'; c.lineWidth = 1.5; c.beginPath(); c.arc(p[0], p[1], 5, 0, 7); c.fill(); c.stroke(); }
    // north marker on the rim
    { const p = clampEdge(toMap(pp.x, pp.z - 1000)); c.fillStyle = '#f2b33d'; c.font = 'bold 12px Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', p[0], p[1]); }
    // player arrow (points in facing direction relative to camera)
    const fy = P.inVehicle ? P.vehicle.yaw : P.yaw;
    const rel = LW.U.angleDiff(yaw, fy);
    c.save(); c.translate(cx, cy); c.rotate(-rel);
    c.fillStyle = '#ffffff'; c.strokeStyle = '#000'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(0, -8); c.lineTo(6, 6); c.lineTo(0, 3); c.lineTo(-6, 6); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // wanted ring
    if (g.wanted.stars > 0) { c.strokeStyle = g.wanted.status === 'seen' ? (blink ? 'rgba(255,59,59,0.8)' : 'rgba(59,139,255,0.8)') : 'rgba(143,184,255,0.5)'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy, 108, 0, 7); c.stroke(); }
  }
};
