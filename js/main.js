/* ==========================================================
   LAST WITHDRAWAL — main.js
   Boot, renderer (ACES filmic, sRGB, soft shadows, PMREM env),
   post-processing (bloom + colour grade + vignette + grain),
   input + pointer lock, game state machine, main loop,
   restart / win / lose, quality settings.
   ========================================================== */
window.LW = window.LW || {};

/* ---------------- input ---------------- */
LW.Input = class {
  constructor(game, canvas) {
    this.game = game; this.canvas = canvas;
    this.down = new Set(); this.justPressed = new Set();
    this.mouse = { left: false, right: false, leftPressed: false };
    this.locked = false; this.lockSupported = 'pointerLockElement' in document;
    window.addEventListener('keydown', (e) => {
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'KeyF'].includes(e.code) && game.state === 'playing') e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      if (!this.down.has(e.code)) this.justPressed.add(e.code);
      this.down.add(e.code);
      if (e.code === 'Escape') {
        if (game.state === 'playing') { if (this.locked && document.exitPointerLock) document.exitPointerLock(); game.pause(); }
        else if (game.state === 'paused' && performance.now() - game.pausedAt > 400 && !document.querySelector('#settings-screen.visible, #controls-screen.visible')) game.resume();
      }
      if (e.code === 'Tab' && game.state === 'playing') game.ui.toggleHint();
    });
    window.addEventListener('keyup', (e) => { this.down.delete(e.code); });
    window.addEventListener('blur', () => { this.down.clear(); this.mouse.left = this.mouse.right = false; });
    canvas.addEventListener('mousedown', (e) => {
      if (game.state === 'playing' && this.lockSupported && !this.locked && !game.noLock) { this.requestLock(); }
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) this.mouse.right = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; });
    window.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (game.state !== 'playing') return;
      if (!this.locked && !game.noLock) return;
      const dx = e.movementX || 0, dy = e.movementY || 0;
      if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return; // ignore browser jump glitches
      game.camera3p.onMouse(dx, dy, game.settings.sens, game.settings.invert);
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked && game.state === 'playing') game.pause();
      if (this.locked) game.ui.show('click-to-play', false);
    });
    document.addEventListener('pointerlockerror', () => { game.noLock = true; game.ui.toast('Mouse capture unavailable — move the mouse over the game to look around.', 'blue'); });
  }
  requestLock() {
    if (!this.lockSupported) { this.game.noLock = true; return; }
    try {
      const r = this.canvas.requestPointerLock();
      if (r && r.catch) r.catch(() => { this.game.noLock = true; });
    } catch (e) { this.game.noLock = true; }
  }
  key(...codes) { for (const c of codes) if (this.down.has(c)) return true; return false; }
  pressed(code) { return this.justPressed.has(code); }
  endFrame() { this.justPressed.clear(); this.mouse.leftPressed = false; }
};

/* ---------------- colour grading shader ---------------- */
LW.GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVignette: { value: 0.32 }, uDamage: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uVignette, uDamage; uniform vec2 uRes; varying vec2 vUv;
    vec3 toSRGB(vec3 c){ c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 d = uv - 0.5; float r2 = dot(d, d);
      // subtle chromatic aberration toward the edges
      float ca = 0.0016 + uDamage * 0.006;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + d * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - d * ca).b;
      // split toning: cool shadows, warm highlights
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * vec3(0.92, 0.98, 1.10), smoothstep(0.25, 0.0, l) * 0.55);
      col = mix(col, col * vec3(1.06, 1.0, 0.92), smoothstep(0.35, 0.9, l) * 0.35);
      // contrast + saturation in display space
      col = toSRGB(col);
      col = (col - 0.5) * 1.07 + 0.5;
      float g = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(g), col, 1.1 - uDamage * 0.6);
      col += vec3(0.008, 0.006, 0.014); // lifted blacks
      // vignette
      col *= 1.0 - smoothstep(0.18, 0.85, r2 * 1.7) * uVignette;
      col = mix(col, col * vec3(1.0, 0.4, 0.4), uDamage * smoothstep(0.05, 0.6, r2 * 2.0));
      // film grain
      col += (hash(uv * uRes) - 0.5) * 0.022;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`
};

/* ---------------- game ---------------- */
LW.Game = class {
  constructor() {
    LW.game = this;
    this.state = 'loading'; this.time = 0; this.realTime = 0; this.timeScale = 1;
    this.actors = []; this.interactables = []; this.doors = []; this.pickups = [];
    this.stats = { shots: 0, hits: 0, kills: 0, civs: 0, start: 0 };
    this.noLock = false;
  }
  init(progress) {
    // renderer
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false }); }
    catch (e) { throw new Error('WebGL is not available in this browser.'); }
    this.renderer = renderer;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.getElementById('game-root').appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.12, 1200);
    this.scene.add(this.camera);
    this.ui = new LW.UI(this);

    LW.buildEnvironment(this);
    this.world = new LW.CollisionWorld(8);
    this.city = new LW.City(this);
    this.city.build();
    progress(0.85, 'Building the bank…');
    this.bank = new LW.Bank(this);
    this.bank.build();
    this.city.flush();
    // navigation grid (1 m cells) with doors
    this.nav = new LW.NavGrid(-155, -155, 310, 1);
    this.nav.build(this.world, 0.35);
    this.nav.doorPassable = (id) => id === 999 ? this.bank.vaultDoorObj.npcPassable : (this.doors[id] ? this.doors[id].npcPassable : true);
    progress(0.92, 'Waking up the city…');
    // door interactions
    for (const d of this.doors) {
      if (d.kind !== 'swing') continue;
      this.interactables.push({ pos: d.center, radius: 2.0, hold: 0, label: () => d.open ? 'Close door' : 'Open door', enabled: () => true, action: () => d.toggle(this.player.pos) });
    }
    this.effects = new LW.Effects(this.scene);
    this.camera3p = new LW.ThirdPersonCamera(this, this.camera);
    this.player = new LW.Player(this);
    this.weapon = new LW.PlayerWeapon(this);
    this.vehicles = new LW.VehicleManager(this);
    this.civilians = new LW.CivilianManager(this);
    this.police = new LW.PoliceManager(this);
    this.wanted = new LW.WantedSystem(this);
    this.mission = new LW.Mission(this);
    this.input = new LW.Input(this, renderer.domElement);
    this.ammoPickupGeo = (() => { const b = new LW.GeoBuilder(); b.box(0.22, 0.12, 0.14, 0x4a5a32, 0, 0.06, 0); b.box(0.1, 0.02, 0.05, 0xd8c060, 0, 0.13, 0); return b.build(); })();
    this.populate();
    this.setupPost();
    this.applySettings();
    window.addEventListener('resize', () => this.onResize());
    this.onResize();
    // warm up shaders so the first frame of gameplay doesn't hitch
    try { renderer.compile(this.scene, this.camera); } catch (e) { /* ignore */ }
    this.clock = new THREE.Clock();
    this.state = 'menu';
    this.ui.setHud(false);
    this.ui.hideAllScreens();
    this.ui.show('main-menu', true);
    this.ui.healthChanged(); this.ui.ammoChanged();
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    loop();
  }
  populate() {
    this.actors.length = 0;
    this.actors.push(this.player);
    this.vehicles.spawnAll();
    this.civilians.spawnAll();
    this.police.spawnInitial();
  }

  /* ---------------- post-processing ---------------- */
  setupPost() {
    this.composer = null;
    if (!window.LW_POST_AVAILABLE) return;
    try {
      const r = this.renderer, size = r.getDrawingBufferSize(new THREE.Vector2());
      const isGL2 = r.capabilities.isWebGL2;
      const opts = { type: isGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: true }; // stencil => 24-bit depth (no z-fighting)
      let rt;
      if (isGL2 && THREE.WebGLMultisampleRenderTarget) { rt = new THREE.WebGLMultisampleRenderTarget(size.x, size.y, opts); rt.samples = 4; this.msaaRT = rt; }
      else rt = new THREE.WebGLRenderTarget(size.x, size.y, opts);
      const comp = new THREE.EffectComposer(r, rt);
      comp.addPass(new THREE.RenderPass(this.scene, this.camera));
      this.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.5, 0.42, 0.9);
      comp.addPass(this.bloom);
      this.grade = new THREE.ShaderPass(LW.GradeShader);
      comp.addPass(this.grade);
      this.composer = comp;
    } catch (e) { console.warn('Post-processing disabled:', e); this.composer = null; }
  }
  applySettings() {
    const s = this.settings, r = this.renderer;
    const q = { low: [0.75, 1024], medium: [1, 1024], high: [Math.min(window.devicePixelRatio, 1.5), 2048], ultra: [Math.min(window.devicePixelRatio, 2), 4096] }[s.quality] || [1, 2048];
    r.setPixelRatio(q[0]);
    const sun = this.sun;
    if (sun.shadow.mapSize.x !== q[1]) { sun.shadow.mapSize.set(q[1], q[1]); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    if (r.shadowMap.enabled !== !!s.shadows) {
      r.shadowMap.enabled = !!s.shadows;
      this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.needsUpdate = true); });
    }
    this.camera3p.fovBase = s.fov;
    LW.Audio.setVolume(s.volume);
    this.usePost = !!(s.post && this.composer);
    if (this.composer && this.msaaRT) this.msaaRT.samples = s.quality === 'low' || s.quality === 'medium' ? 0 : 4;
    this.onResize();
  }
  onResize() {
    const w = window.innerWidth, h = window.innerHeight, r = this.renderer;
    r.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const db = r.getDrawingBufferSize(new THREE.Vector2());
    if (this.composer) { this.composer.setPixelRatio ? this.composer.setPixelRatio(1) : null; this.composer.setSize(db.x, db.y); this.grade.uniforms.uRes.value.set(db.x, db.y); }
    if (this.effects) this.effects.setScale(db.y / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
  }

  /* ---------------- state transitions ---------------- */
  start() {
    LW.Audio.init(); LW.Audio.resume();
    LW.Audio.setVolume(this.settings.volume);
    if (this.started) this.resetWorld();
    this.started = true;
    this.ui.hideAllScreens();
    this.ui.setHud(true);
    this.ui.resetHud();
    this.state = 'playing';
    this.stats.start = this.time;
    this.camera3p.reset(this.player.yaw);
    this.input.requestLock();
    this.ui.bigMessage('LAST WITHDRAWAL', 'Meridian Savings & Trust closes at 8 PM.');
    this.mission.setObjective(this.mission.objText, this.mission.objSub);
  }
  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused'; this.pausedAt = performance.now();
    this.ui.show('pause-menu', true);
    LW.Audio.suspendAll();
  }
  resume() {
    if (this.state !== 'paused') return;
    this.ui.hideAllScreens();
    this.state = 'playing';
    LW.Audio.resume();
    this.input.requestLock();
    this.input.down.clear();
  }
  restart() {
    this.ui.hideAllScreens();
    this.resetWorld();
    this.state = 'menu';
    this.start();
  }
  toMenu() {
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.hideAllScreens();
    this.resetWorld();
    this.state = 'menu';
    this.ui.setHud(false);
    this.ui.show('main-menu', true);
    LW.Audio.resume(); LW.Audio.stopLoops();
  }
  resetWorld() {
    this.timeScale = 1;
    if (this.player.inVehicle) { const v = this.player.vehicle; v.seat.remove(this.player.model.root); this.player.inVehicle = false; this.player.vehicle = null; }
    this.effects.clear();
    LW.Audio.stopLoops();
    this.police.clear();
    this.vehicles.clear();
    this.civilians.dispose();
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.pickups.length = 0;
    this.bank.reset();
    this.wanted.reset();
    this.weapon.reset();
    this.player.reset();
    this.mission.reset();
    this.populate();
    this.stats = { shots: 0, hits: 0, kills: 0, civs: 0, start: this.time };
    this.ui.resetHud();
    this.started = true;
  }
  endGame(win, title, sub) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    if (document.pointerLockElement) document.exitPointerLock();
    const t = this.time - this.stats.start;
    const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
    const acc = this.stats.shots ? Math.round(this.stats.hits / this.stats.shots * 100) + '%' : '—';
    this.ui.setHud(false);
    this.ui.showEnd(win, title, sub, [
      ['Cash secured', '$' + (win ? this.mission.totalCash : 0).toLocaleString('en-US')], ['Time', mm + ':' + String(ss).padStart(2, '0')], ['Max wanted', '★'.repeat(this.wanted.maxStars) || '—'],
      ['Shots fired', this.stats.shots], ['Accuracy', acc], ['Officers down', this.stats.kills]
    ]);
    LW.Audio.stopLoops();
    LW.Audio.stinger(win);
  }
  win() {
    const cash = this.mission.totalCash;
    this.ui.bigMessage('HEIST COMPLETE', '');
    this.player.vel.set(0, 0, 0);
    setTimeout(() => this.endGame(true, 'CLEAN GETAWAY', `You walked away with $${cash.toLocaleString('en-US')}. Meridian City will be talking about this one for years.`), 1200);
  }
  lose(cause) {
    this.timeScale = 0.3;
    LW.Audio.stopLoops();
    const busted = cause === 'busted';
    setTimeout(() => { this.timeScale = 1; this.endGame(false, busted ? 'BUSTED' : 'WASTED', busted ? 'You were arrested. The cash goes into evidence.' : 'Meridian PD put you down. The heist is over.'); }, 1700);
  }

  /* ---------------- shared gameplay hooks ---------------- */
  separate(a, dt) {
    for (const b of this.actors) {
      if (b === a || !b.alive || b.hidden) continue;
      const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z;
      const r = a.radius + b.radius;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r || Math.abs(a.pos.y - b.pos.y) > 1.5) continue;
      const d = Math.sqrt(d2) || 0.01;
      const push = (r - d) * (a === this.player ? 0.3 : 0.6);
      a.pos.x += dx / d * push; a.pos.z += dz / d * push;
    }
  }
  onGunshot(pos, shooter) {
    const W = this.wanted;
    this.civilians.scareAll(pos, shooter === this.player ? 45 : 30, 1);
    if (shooter !== this.player) return;
    // police hear gunfire
    let heard = false;
    for (const o of this.police.officers) {
      if (!o.alive || o.state === 'incar') continue;
      const d = o.pos.distanceTo(pos);
      if (d < 75) { heard = true; if (o.state === 'patrol' || o.state === 'return') { o.setState('investigate'); } }
    }
    for (const v of this.police.cars) if (!v.dead && v.pos.distanceTo(pos) < 90) heard = true;
    if (heard) {
      const fuzz = 6;
      if (W.stars === 0) W.reportCrime(this.tmpV().set(pos.x + (Math.random() - 0.5) * fuzz, pos.y, pos.z + (Math.random() - 0.5) * fuzz), 1, 'Shots fired — police are responding!');
      else if (!W.seen) { W.lastKnown.set(pos.x + (Math.random() - 0.5) * fuzz, pos.y, pos.z + (Math.random() - 0.5) * fuzz); W.searchT *= 0.5; }
    }
    // gunfire inside the bank: a teller hits the panic button
    if (this.bank.insideBank(pos) && !this.bank.alarm && !this._panicPending) {
      this._panicPending = true;
      setTimeout(() => { this._panicPending = false; if (this.state !== 'playing' || this.bank.alarm) return; this.bank.triggerAlarm(); W.reportCrime(this.player.pos, 2, 'A teller hit the panic button!'); }, 2500);
    }
  }
  tmpV() { return this._tv || (this._tv = new THREE.Vector3()); }
  dropAmmo(pos) {
    const m = new THREE.Mesh(this.ammoPickupGeo, LW.getCharMaterial());
    m.position.set(pos.x + 0.4, pos.y + 0.05, pos.z); this.scene.add(m);
    this.pickups.push({ mesh: m, pos: m.position, amount: 17, t: 0 });
  }
  onEnterVehicle(v) { this.mission.onEnterVehicle(v); }
  onExitVehicle(v) { LW.Audio.setEngine(false, 0, 0); }

  /* ---------------- per-frame ---------------- */
  updatePlayerVehicle(dt) {
    const P = this.player, v = P.vehicle, I = this.input;
    if (!P.inVehicle || !v) return;
    const playing = this.state === 'playing';
    let thr = 0, st = 0;
    if (playing) {
      if (I.key('KeyW', 'ArrowUp')) thr += 1; if (I.key('KeyS', 'ArrowDown')) thr -= 1;
      if (I.key('KeyA', 'ArrowLeft')) st += 1; if (I.key('KeyD', 'ArrowRight')) st -= 1;
    }
    v.throttle = thr; v.brake = 0;
    v.steer = LW.U.damp(v.steer, st, st === 0 ? 8 : 5, dt);
    v.handbrake = playing && I.key('Space');
    v.lightsOn = true;
    const hornOn = playing && I.key('KeyH');
    LW.Audio.setHorn(hornOn);
    if (hornOn) this.civilians.scareAll(v.pos, 12, 0.5);
    const sp = Math.abs(v.speed);
    const gearSpan = v.cfg.maxSpeed / 4.5;
    const rpm = v.dead ? 0 : Math.min(1, (sp % gearSpan) / gearSpan * 0.7 + 0.25 + (thr ? 0.1 : 0));
    LW.Audio.setEngine(!v.dead, rpm, Math.abs(thr), false);
    if (v.dead && Math.random() < dt * 2) P.takeDamage(4, null);
    // run over pedestrians handled by pushActor; scare people in the way
    if (sp > 8) for (const c of this.civilians.list) if (c.alive && c.pos.distanceToSquared(v.pos) < 64) c.scare(v.pos, 1);
  }
  updatePickups(dt) {
    const P = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.t += dt; p.mesh.rotation.y += dt * 2;
      p.mesh.position.y = (p.baseY === undefined ? (p.baseY = p.mesh.position.y) : p.baseY) + Math.sin(p.t * 3) * 0.05 + 0.1;
      if (!P.inVehicle && P.alive && Math.hypot(P.pos.x - p.pos.x, P.pos.z - p.pos.z) < 1.3 && Math.abs(P.pos.y - p.baseY) < 1.5) {
        this.weapon.addAmmo(p.amount); LW.Audio.pickup(); this.ui.toast('+' + p.amount + ' rounds', 'green');
        this.scene.remove(p.mesh); this.pickups.splice(i, 1);
      } else if (p.t > 90) { this.scene.remove(p.mesh); this.pickups.splice(i, 1); }
    }
  }
  frame() {
    if (this.debugHold) return;
    const rdt = Math.min(0.05, this.clock.getDelta());
    this.realTime += rdt;
    const st = this.state;
    const dt = (st === 'paused') ? 0 : rdt * this.timeScale;
    if (st === 'playing' || st === 'ended' || st === 'menu') {
      this.time += dt;
      this.simulate(dt, st);
    }
    // camera
    if (st === 'menu') this.camera3p.menuOrbit(rdt, this.realTime);
    else if (st !== 'paused') this.camera3p.update(rdt);
    // shadow camera follows the focus point (texel-snapped to avoid shimmer)
    const focus = st === 'menu' ? this.tmpV().set(0, 0, -30) : (this.player.inVehicle ? this.player.vehicle.pos : this.player.pos);
    const texel = 120 / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.position.set(fx + this.sunOffset.x, this.sunOffset.y, fz + this.sunOffset.z);
    this.sun.target.position.set(fx, 0, fz); this.sun.target.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);
    this.city.updateGlows(this.camera);
    // audio listener
    const cam = this.camera;
    const rx = -Math.cos(this.camera3p.yaw), rz = Math.sin(this.camera3p.yaw);
    LW.Audio.setListener(cam.position, rx, rz);
    if (st === 'playing' || st === 'ended') this.ui.update(rdt);
    // render
    if (this.usePost) {
      this.grade.uniforms.uTime.value = this.realTime % 100;
      const P = this.player;
      this.grade.uniforms.uDamage.value = st === 'playing' ? Math.max(0, Math.min(0.8, (0.35 - P.health / P.maxHealth) * 2)) : 0;
      this.composer.render(rdt);
    } else this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }
  simulate(dt, st) {
    const P = this.player;
    if (st === 'playing' || st === 'ended') {
      P.update(dt);
      this.updatePlayerVehicle(dt);
    }
    this.vehicles.update(dt, this.time);
    this.civilians.update(dt);
    this.police.update(dt);
    for (const d of this.doors) d.update(dt, this.actors);
    this.bank.update(dt, this.time);
    if (st === 'playing') {
      this.wanted.update(dt);
      this.mission.update(dt);
      this.updatePickups(dt);
      // passive regeneration up to 40 HP when out of combat
      if (P.alive && P.health < 40 && this.time - P.lastHurtT > 6) { P.health = Math.min(40, P.health + dt * 3); this.ui.healthChanged(); }
    } else if (st === 'menu') { this.mission.marker.visible = false; }
    this.effects.update(dt);
  }
};

/* ---------------- boot ---------------- */
LW.boot = function (progress) {
  const game = new LW.Game();
  game.init(progress);
  progress(1, 'Ready');
  // debug hooks (used by automated tests; harmless in play)
  LW.debug = {
    tp(x, z, y) { game.player.pos.set(x, y === undefined ? game.world.groundHeight(x, z, 0.2, 1.5, 0.5) : y, z); game.player.vel.set(0, 0, 0); game.camera3p.first = true; },
    god(on) { game.debugGod = on !== false; },
    keycard() { game.bank.keycard.taken = true; game.bank.keycard.grp.visible = false; game.mission.gotKeycard(); },
    stars(n) { game.wanted.setMin(n); game.wanted.sighting(game.player.pos); },
    // deterministic stepping for automated tests: hold the RAF loop, simulate with fixed dt
    hold(on) { game.debugHold = on !== false; },
    step(sec, keys, mouse) {
      const I = game.input; const dt = 1 / 30;
      (keys || []).forEach(k => I.down.add(k));
      if (mouse) Object.assign(I.mouse, mouse);
      const n = Math.round(sec / dt);
      for (let i = 0; i < n; i++) {
        if (i === 0) (keys || []).forEach(k => I.justPressed.add(k));
        game.time += dt; game.simulate(dt, game.state); game.camera3p.update(dt); game.ui.update(dt); I.endFrame();
        if (mouse && mouse.left) I.mouse.leftPressed = false;
      }
      (keys || []).forEach(k => I.down.delete(k));
      if (mouse) { I.mouse.left = false; I.mouse.right = mouse.keepRight ? true : false; }
    },
    render() { game.debugHold = false; game.frame(); game.debugHold = true; },
    renderCam(px, py, pz, tx, ty, tz, fov) {
      const c = game.camera; c.position.set(px, py, pz); c.fov = fov || 50; c.updateProjectionMatrix(); c.lookAt(tx, ty, tz);
      game.sky.position.copy(c.position);
      if (game.usePost) game.composer.render(0.016); else game.renderer.render(game.scene, c);
    }
  };
};
