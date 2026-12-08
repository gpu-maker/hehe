/* ==========================================================
   LAST WITHDRAWAL — city.js
   Procedural Meridian City: environment (sky, sun, fog), roads,
   sidewalks, textured buildings with lit windows and storefronts,
   streetlights, trees, signs, props, alleys, parking lots,
   the police station, the safehouse, collision + minimap data.
   ========================================================== */
window.LW = window.LW || {};

LW.CITY = {
  ROADS_X: [-100, -40, 40, 100],
  ROADS_Z: [-100, -10, 70],
  ROAD_W: 14, SIDEWALK: 4, BOUND: 150, CURB: 0.15
};

/* ---------------- procedural textures ---------------- */
LW.Tex = (function () {
  const T = {};
  function noise(g, w, h, base, amp, count, size) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < count; i++) {
      const v = Math.floor(Math.random() * amp);
      g.fillStyle = `rgba(${v > amp / 2 ? 255 : 0},${v > amp / 2 ? 255 : 0},${v > amp / 2 ? 255 : 0},${Math.random() * 0.035})`;
      const s = Math.random() * size + 1;
      g.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
  }
  T.grunge = () => { const t = LW.U.canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#ececec', 2, 5000, 3); for (let i = 0; i < 30; i++) { const r = 10 + Math.random() * 30; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(0,0,0,0.028)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  T.tiles = () => { const t = LW.U.canvasTex(256, 256, (g, w, h) => { noise(g, w, h, '#d9d6cf', 2, 4000, 2); g.strokeStyle = 'rgba(60,55,50,0.35)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  T.marble = () => { const t = LW.U.canvasTex(256, 256, (g, w, h) => { for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { g.fillStyle = (x + y) % 2 ? '#efe9dd' : '#8a8172'; g.fillRect(x * 128, y * 128, 128, 128); } g.globalAlpha = 0.08; for (let i = 0; i < 40; i++) { g.strokeStyle = '#555'; g.lineWidth = Math.random() * 2; g.beginPath(); g.moveTo(Math.random() * w, Math.random() * h); for (let k = 0; k < 4; k++) g.lineTo(Math.random() * w, Math.random() * h); g.stroke(); } g.globalAlpha = 1; g.strokeStyle = 'rgba(40,35,30,0.4)'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  T.asphalt = () => { const t = LW.U.canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#3a3a3c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = 30 + Math.random() * 60; g.fillStyle = `rgba(${v},${v},${v + 2},${0.25 + Math.random() * 0.4})`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); } g.strokeStyle = 'rgba(20,20,20,0.5)'; g.lineWidth = 1.2; for (let i = 0; i < 8; i++) { g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); } for (let i = 0; i < 10; i++) { const r = 20 + Math.random() * 50; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, 'rgba(0,0,0,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h); g.fillStyle = gr; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  // facade: 8 bays x 8 floors; returns {map, emissive}
  T.facade = (style, seed) => {
    const rnd = LW.U.seeded(seed);
    const lit = [];
    for (let i = 0; i < 64; i++) lit.push(rnd());
    const draw = (emissive) => (g, w, h) => {
      const bw = w / 8, bh = h / 8;
      if (emissive) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
      else if (style === 'brick') {
        g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? -8 : 0; x < w; x += 16) { const v = 180 + Math.floor(rnd() * 50); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 1, y + 1, 14, 6); }
      } else if (style === 'office') {
        g.fillStyle = '#9aa3ad'; g.fillRect(0, 0, w, h);
      } else { g.fillStyle = '#e2e0da'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); } }
      for (let fy = 0; fy < 8; fy++) for (let bx = 0; bx < 8; bx++) {
        const L = lit[fy * 8 + bx];
        const on = L > 0.55, warm = L > 0.7;
        let x0, y0, ww, hh;
        if (style === 'office') { x0 = bx * bw + 3; y0 = fy * bh + 6; ww = bw - 6; hh = bh - 12; }
        else if (style === 'brick') { x0 = bx * bw + bw * 0.22; y0 = fy * bh + bh * 0.2; ww = bw * 0.56; hh = bh * 0.58; }
        else { x0 = bx * bw + 4; y0 = fy * bh + bh * 0.3; ww = bw - 8; hh = bh * 0.42; }
        if (emissive) {
          if (on) {
            const c = warm ? [255, 196, 120] : L > 0.62 ? [190, 215, 255] : [255, 236, 200];
            const k = 0.55 + (L % 0.1) * 4;
            const gr = g.createLinearGradient(0, y0, 0, y0 + hh);
            gr.addColorStop(0, `rgba(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0},1)`); gr.addColorStop(1, `rgba(${c[0] * k * 0.6 | 0},${c[1] * k * 0.6 | 0},${c[2] * k * 0.6 | 0},1)`);
            g.fillStyle = gr; g.fillRect(x0, y0, ww, hh);
            if (L > 0.9) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x0, y0, ww * 0.4, hh); } // curtain
          }
        } else {
          if (style !== 'office') { g.fillStyle = 'rgba(40,40,40,0.9)'; g.fillRect(x0 - 2, y0 - 2, ww + 4, hh + 4); }
          const gr = g.createLinearGradient(x0, y0, x0 + ww, y0 + hh);
          gr.addColorStop(0, style === 'office' ? '#3c5468' : '#2c3640'); gr.addColorStop(1, style === 'office' ? '#18232e' : '#11171d');
          g.fillStyle = gr; g.fillRect(x0, y0, ww, hh);
          g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x0, y0, ww * 0.35, hh);
          if (style === 'brick') { g.fillStyle = '#8a8a8a'; g.fillRect(x0 - 3, y0 + hh + 1, ww + 6, 4); g.fillStyle = 'rgba(30,30,30,0.9)'; g.fillRect(x0 + ww / 2 - 1, y0, 2, hh); }
          if (style === 'office') { g.fillStyle = '#7d8691'; g.fillRect(bx * bw, fy * bh, bw, 3); g.fillRect(bx * bw, fy * bh, 3, bh); }
          if (style === 'concrete') { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(bx * bw, fy * bh + bh - 2, bw, 2); }
        }
      }
    };
    const map = LW.U.canvasTex(512, 512, draw(false));
    const em = LW.U.canvasTex(512, 512, draw(true));
    map.wrapS = map.wrapT = em.wrapS = em.wrapT = THREE.RepeatWrapping;
    return { map, em };
  };
  T.signs = (labels) => {
    const colors = ['#ff4fa3', '#4ff3ff', '#ffbf3f', '#7dff6a', '#ff5a3c', '#c07bff', '#ffffff', '#ffe15a'];
    return LW.U.canvasTex(1024, 512, (g, w, h) => {
      g.fillStyle = '#0c0c10'; g.fillRect(0, 0, w, h);
      labels.forEach((txt, i) => {
        const cx = (i % 4) * 256, cy = Math.floor(i / 4) * 64;
        const col = colors[i % colors.length];
        g.fillStyle = '#101016'; g.fillRect(cx + 2, cy + 2, 252, 60);
        g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(cx + 6, cy + 6, 244, 52);
        g.font = `bold ${txt.length > 12 ? 26 : 36}px Oswald, Impact, Arial Narrow, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.shadowColor = col; g.shadowBlur = 12; g.fillStyle = col; g.fillText(txt, cx + 128, cy + 34);
        g.shadowBlur = 0; g.fillStyle = '#ffffff'; g.globalAlpha = 0.6; g.fillText(txt, cx + 128, cy + 34); g.globalAlpha = 1;
      });
    });
  };
  // shop interior seen through glass: warm light, shelves, silhouettes, mullions (tiles every 4 m)
  T.shopInterior = () => { const t = LW.U.canvasTex(256, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff2d8'); gr.addColorStop(0.35, '#e8b878'); gr.addColorStop(1, '#5a3a22');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,250,230,0.9)'; g.fillRect(i * 44 + 6, 4, 28, 4); }
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { g.fillStyle = `hsla(${(i * 47 + r * 90) % 360},45%,${35 + (i % 3) * 10}%,0.85)`; g.fillRect(i * 28 + 4, 70 + r * 40, 22, 26); g.fillStyle = 'rgba(40,25,15,0.8)'; g.fillRect(0, 96 + r * 40, w, 4); }
    g.fillStyle = 'rgba(20,14,10,0.75)';
    [[60, 150], [170, 160]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.fillRect(x - 13, y + 10, 26, 60); });
    g.fillStyle = 'rgba(30,30,30,0.95)'; g.fillRect(0, 0, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(126, 0, 4, h);
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  T.radial = (inner, outer) => LW.U.canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  return T;
})();

/* world-projected UVs for merged static geometry */
LW.worldUV = function (geom, s) {
  const p = geom.attributes.position.array, n = geom.attributes.normal.array, uv = geom.attributes.uv.array;
  for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
    const ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2]);
    if (ay >= ax && ay >= az) { uv[j] = p[i] * s; uv[j + 1] = p[i + 2] * s; }
    else if (ax >= az) { uv[j] = p[i + 2] * s; uv[j + 1] = p[i + 1] * s; }
    else { uv[j] = p[i] * s; uv[j + 1] = p[i + 1] * s; }
  }
  geom.attributes.uv.needsUpdate = true;
};

/* ---------------- environment ---------------- */
LW.buildEnvironment = function (game) {
  const scene = game.scene, C = LW.U.C;
  const fogColor = new THREE.Color(0x5b5470).convertSRGBToLinear();
  scene.fog = new THREE.FogExp2(fogColor, 0.0054);
  scene.background = fogColor.clone();
  // sky dome
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x0f1a3a) }, mid: { value: new THREE.Color(0x4b4a7a) },
      horizon: { value: new THREE.Color(0xf09a6a) }, sunDir: { value: new THREE.Vector3(-0.55, 0.12, 0.83).normalize() },
      sunCol: { value: new THREE.Color(0xffc27a) }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `
      uniform vec3 top, mid, horizon, sunDir, sunCol; varying vec3 vDir;
      vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        float h = vDir.y;
        vec3 col = mix(toLin(horizon), toLin(mid), smoothstep(-0.02, 0.22, h));
        col = mix(col, toLin(top), smoothstep(0.2, 0.75, h));
        col = mix(col, toLin(vec3(0.33,0.30,0.40)), smoothstep(0.0, -0.15, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        col += toLin(sunCol) * (pow(s, 600.0) * 6.0 + pow(s, 12.0) * 0.45 + pow(s, 3.0) * 0.12);
        // stars
        vec3 q = floor(vDir * 380.0); float st = fract(sin(dot(q, vec3(12.9898,78.233,45.164))) * 43758.5453);
        col += vec3(step(0.9975, st) * smoothstep(0.25, 0.6, h) * 0.6);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMat);
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky); game.sky = sky;

  // lights
  const hemi = new THREE.HemisphereLight(0x8f9cd6, 0x3a2e2a, 0.55);
  scene.add(hemi);
  const amb = new THREE.AmbientLight(0x3a3550, 0.25); scene.add(amb);
  const sun = new THREE.DirectionalLight(0xffb27a, 1.9);
  sun.position.set(-55, 36, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 300;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(sun); scene.add(sun.target);
  game.sun = sun; game.sunOffset = new THREE.Vector3(-55, 36, 80);
  game.hemi = hemi;

  // reflection environment from the sky
  try {
    const pm = new THREE.PMREMGenerator(game.renderer);
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat.clone());
    envSky.material.uniforms = skyMat.uniforms;
    envScene.add(envSky);
    // a few bright "city light" blobs so reflections are not uniform
    const blobMat = new THREE.MeshBasicMaterial({ color: 0xffd8a0 });
    for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(6, 2 + Math.random() * 8, 6), blobMat); const a = Math.random() * 6.28; b.position.set(Math.cos(a) * 60, 2, Math.sin(a) * 60); envScene.add(b); }
    game.envMap = pm.fromScene(envScene, 0.02).texture;
    pm.dispose();
  } catch (e) { game.envMap = null; }
};

/* ---------------- the city ---------------- */
LW.City = class {
  constructor(game) {
    this.game = game;
    this.mapRects = [];       // for minimap
    this.sidewalkPts = [];    // pedestrian waypoints
    this.parkingSpots = [];   // parked car spots {x,z,yaw}
    this.hideSpots = [];      // {x,z,r}
    this.streetLights = [];
    this.roadNodes = []; this.roadEdges = [];
    this.trafficRoutes = [];
    this.policeStation = null; this.safehouse = null; this.getawaySpot = null;
  }

  makeMaterials() {
    const g = this.game, C = LW.U.C;
    const env = g.envMap;
    const grunge = LW.Tex.grunge(), tiles = LW.Tex.tiles(), marble = LW.Tex.marble(), asphalt = LW.Tex.asphalt();
    this.tex = { grunge, tiles, marble, asphalt };
    const M = this.mats = {};
    M.std = new THREE.MeshStandardMaterial({ vertexColors: true, map: grunge, roughness: 0.88, metalness: 0.0 });
    M.tiles = new THREE.MeshStandardMaterial({ vertexColors: true, map: tiles, roughness: 0.92 });
    M.marble = new THREE.MeshStandardMaterial({ vertexColors: true, map: marble, roughness: 0.25, metalness: 0.05, envMap: env, envMapIntensity: 0.6 });
    M.asphalt = new THREE.MeshStandardMaterial({ vertexColors: true, map: asphalt, roughness: 0.82 });
    M.metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.75, envMap: env, envMapIntensity: 0.8 });
    M.emissive = new THREE.MeshBasicMaterial({ vertexColors: true });
    M.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const shopTex = LW.Tex.shopInterior();
    M.shopGlass = new THREE.MeshStandardMaterial({ vertexColors: true, map: shopTex, roughness: 0.06, metalness: 0.5, emissive: new THREE.Color(1, 0.85, 0.65), emissiveMap: shopTex, emissiveIntensity: 0.75, envMap: env, envMapIntensity: 1.2 });
    M.winGlass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.85, envMap: env, envMapIntensity: 1.6, emissive: C(0x3a2a18), emissiveIntensity: 0.6 });
    M.glass = new THREE.MeshStandardMaterial({ color: C(0x8fb4c8), roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.32, envMap: env, envMapIntensity: 1.4, depthWrite: false });
    M.wood = new THREE.MeshStandardMaterial({ vertexColors: true, map: grunge, roughness: 0.6, metalness: 0.0 });
    M.foliage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    this.signLabels = ['DINER', 'PHARMACY', 'PAWN SHOP', 'LAUNDROMAT', 'CAFE', 'BAR', 'LIQUOR', 'DELI', 'BARBER', 'PIZZA', 'HOTEL', 'GYM', 'BOOKS', 'TATTOO', 'ARCADE', 'NOODLES',
      'MERIDIAN PD', 'SAFE STORAGE', 'PARKING', 'MOTEL', 'GROCERY', 'CINEMA', 'JEWELRY', 'TACOS', 'HARDWARE', 'DRY CLEAN', 'PHONES', 'BURGERS', 'FLOWERS', 'BAKERY', 'TAXI', 'OPEN 24H'];
    const signTex = LW.Tex.signs(this.signLabels);
    M.sign = new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 1.6, roughness: 0.5 });
    this.facades = ['brick', 'office', 'concrete'].map((s, i) => {
      const t = LW.Tex.facade(s, 1234 + i * 77);
      return new THREE.MeshStandardMaterial({ vertexColors: true, map: t.map, emissiveMap: t.em, emissive: new THREE.Color(1, 0.92, 0.8), emissiveIntensity: 1.25, roughness: s === 'office' ? 0.25 : 0.85, metalness: s === 'office' ? 0.4 : 0, envMap: s === 'office' ? env : null, envMapIntensity: 0.9 });
    });
    // batches
    this.B = { std: new LW.GeoBuilder(), tiles: new LW.GeoBuilder(), marble: new LW.GeoBuilder(), asphalt: new LW.GeoBuilder(), metal: new LW.GeoBuilder(), emissive: new LW.GeoBuilder(), paint: new LW.GeoBuilder(), shopGlass: new LW.GeoBuilder(), winGlass: new LW.GeoBuilder(), glass: new LW.GeoBuilder(), wood: new LW.GeoBuilder(), foliage: new LW.GeoBuilder(), sign: new LW.GeoBuilder(), f0: new LW.GeoBuilder(), f1: new LW.GeoBuilder(), f2: new LW.GeoBuilder() };
  }

  /* finalize all batches into meshes */
  flush() {
    const g = this.game;
    const spec = {
      std: [this.mats.std, true, true, 0.25], tiles: [this.mats.tiles, false, true, 0.3], marble: [this.mats.marble, false, true, 0.25],
      asphalt: [this.mats.asphalt, false, true, 0.08], metal: [this.mats.metal, true, true, 0.5], emissive: [this.mats.emissive, false, false, null],
      paint: [this.mats.paint, false, true, null], shopGlass: [this.mats.shopGlass, false, true, 0.25], winGlass: [this.mats.winGlass, false, true, null], glass: [this.mats.glass, false, false, null],
      wood: [this.mats.wood, true, true, 0.5], foliage: [this.mats.foliage, true, true, null], sign: [this.mats.sign, false, false, null],
      f0: [this.facades[0], true, true, null], f1: [this.facades[1], true, true, null], f2: [this.facades[2], true, true, null]
    };
    for (const k in this.B) {
      const b = this.B[k]; if (b.empty) continue;
      const geo = b.build();
      if (spec[k][3]) LW.worldUV(geo, spec[k][3]);
      const m = new THREE.Mesh(geo, spec[k][0]);
      m.castShadow = spec[k][1]; m.receiveShadow = spec[k][2];
      m.matrixAutoUpdate = false; m.updateMatrix();
      if (k === 'glass') m.renderOrder = 5;
      g.scene.add(m);
    }
  }

  build() {
    const g = this.game, W = g.world, C = LW.CITY;
    this.makeMaterials();
    const B = this.B;
    // ground
    const groundGeo = new THREE.PlaneGeometry(700, 700); groundGeo.rotateX(-Math.PI / 2);
    const asphaltTex = this.tex.asphalt.clone(); asphaltTex.needsUpdate = true; asphaltTex.repeat.set(70, 70); asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: asphaltTex, color: LW.U.C(0xb0b0b0), roughness: 0.85 }));
    ground.receiveShadow = true; g.scene.add(ground);

    this.blocksX = this.spans(C.ROADS_X); this.blocksZ = this.spans(C.ROADS_Z);
    this.buildRoadMarkings();
    for (let xi = 0; xi < this.blocksX.length; xi++)
      for (let zi = 0; zi < this.blocksZ.length; zi++) this.buildBlock(xi, zi);
    this.buildStreetFurniture();
    this.buildIntersections();
    this.buildPerimeter();
    this.buildSkyline();
    this.buildRoadGraph();
    this.buildTrafficRoutes();
  }

  // slab spans between road edges: [{s0,s1,l0,l1}] slab extents & lot extents
  spans(roads) {
    const C = LW.CITY, hw = C.ROAD_W / 2, out = [];
    const edges = [-C.BOUND].concat(roads, [C.BOUND]);
    for (let i = 0; i < edges.length - 1; i++) {
      const a = edges[i], b = edges[i + 1];
      const s0 = i === 0 ? a : a + hw, s1 = i === edges.length - 2 ? b : b - hw;
      const l0 = i === 0 ? s0 : s0 + C.SIDEWALK, l1 = i === edges.length - 2 ? s1 : s1 - C.SIDEWALK;
      out.push({ s0, s1, l0, l1, edgeLo: i === 0, edgeHi: i === edges.length - 2 });
    }
    return out;
  }

  buildRoadMarkings() {
    const C = LW.CITY, P = this.B.paint, hw = C.ROAD_W / 2;
    const Y = 0.012, white = 0xd8d8d0, yellow = 0xd9a62a;
    const isNearRoad = (v, roads) => roads.some(r => Math.abs(v - r) < hw + 1);
    // roads along X (constant z)
    for (const z of C.ROADS_Z) {
      for (let x = -C.BOUND; x < C.BOUND; x += 1) {
        if (isNearRoad(x + 0.5, C.ROADS_X)) continue;
        P.box(1.02, 0.01, 0.12, yellow, x + 0.5, Y, z - 0.12); P.box(1.02, 0.01, 0.12, yellow, x + 0.5, Y, z + 0.12);
      }
      for (let x = -C.BOUND; x < C.BOUND; x += 6) {
        if (isNearRoad(x + 1.5, C.ROADS_X) || isNearRoad(x, C.ROADS_X) || isNearRoad(x + 3, C.ROADS_X)) continue;
        P.box(3, 0.01, 0.12, white, x + 1.5, Y, z - 3.6); P.box(3, 0.01, 0.12, white, x + 1.5, Y, z + 3.6);
      }
      this.mapRects.push({ x0: -C.BOUND, z0: z - hw, x1: C.BOUND, z1: z + hw, type: 'road' });
    }
    for (const x of C.ROADS_X) {
      for (let z = -C.BOUND; z < C.BOUND; z += 1) {
        if (isNearRoad(z + 0.5, C.ROADS_Z)) continue;
        P.box(0.12, 0.01, 1.02, yellow, x - 0.12, Y, z + 0.5); P.box(0.12, 0.01, 1.02, yellow, x + 0.12, Y, z + 0.5);
      }
      for (let z = -C.BOUND; z < C.BOUND; z += 6) {
        if (isNearRoad(z + 1.5, C.ROADS_Z) || isNearRoad(z, C.ROADS_Z) || isNearRoad(z + 3, C.ROADS_Z)) continue;
        P.box(0.12, 0.01, 3, white, x - 3.6, Y, z + 1.5); P.box(0.12, 0.01, 3, white, x + 3.6, Y, z + 1.5);
      }
      this.mapRects.push({ x0: x - hw, z0: -C.BOUND, x1: x + hw, z1: C.BOUND, type: 'road' });
    }
  }

  buildIntersections() {
    const C = LW.CITY, P = this.B.paint, hw = C.ROAD_W / 2, B = this.B, W = this.game.world;
    for (const x of C.ROADS_X) for (const z of C.ROADS_Z) {
      // crosswalk stripes on all four sides
      for (let i = -5; i <= 5; i++) {
        const o = i * 1.2;
        P.box(0.6, 0.01, 3, 0xe0e0d8, x + o, 0.012, z - hw - 1.8); P.box(0.6, 0.01, 3, 0xe0e0d8, x + o, 0.012, z + hw + 1.8);
        P.box(3, 0.01, 0.6, 0xe0e0d8, x - hw - 1.8, 0.012, z + o); P.box(3, 0.01, 0.6, 0xe0e0d8, x + hw + 1.8, 0.012, z + o);
      }
      // stop lines
      P.box(6.6, 0.01, 0.35, 0xe8e8e0, x - 3.5, 0.012, z - hw - 3.6); P.box(6.6, 0.01, 0.35, 0xe8e8e0, x + 3.5, 0.012, z + hw + 3.6);
      P.box(0.35, 0.01, 6.6, 0xe8e8e0, x - hw - 3.6, 0.012, z + 3.5); P.box(0.35, 0.01, 6.6, 0xe8e8e0, x + hw + 3.6, 0.012, z - 3.5);
      // traffic lights on two opposite corners
      [[-1, -1], [1, 1]].forEach(([sx, sz]) => {
        const px = x + sx * (hw + 1.2), pz = z + sz * (hw + 1.2);
        B.metal.cyl(0.11, 0.13, 6.2, 8, 0x2b2e33, px, 0.15 + 3.1, pz);
        // arm over the road
        B.metal.box(0.12, 0.12, 5, 0x2b2e33, px, 6.1, pz - sz * 2.5);
        B.metal.box(5, 0.12, 0.12, 0x2b2e33, px - sx * 2.5, 6.1, pz);
        const heads = [[px, pz - sz * 4.5, 0], [px - sx * 4.5, pz, Math.PI / 2]];
        heads.forEach(([hx, hz, ry], k) => {
          B.std.box(0.38, 1.05, 0.32, 0x1c1d20, hx, 5.5, hz, ry);
          const col = k === 0 ? [0x330a0a, 0x2a2a0a, 0x22ff77] : [0xff2a1e, 0x2a2a0a, 0x0a2a14];
          [0, 1, 2].forEach((j) => B.emissive.box(0.2, 0.2, 0.36, col[j] === 0x22ff77 || col[j] === 0xff2a1e ? col[j] : 0x161616, hx, 5.85 - j * 0.32, hz, ry));
        });
        W.addBox(px, 3, pz, 0.3, 6, 0.3, { mat: 'metal', blocksSight: false });
        // street name sign
        B.std.box(1.6, 0.3, 0.04, 0x1d6b3a, px, 4.2, pz, 0); B.std.box(0.04, 0.3, 1.6, 0x1d6b3a, px, 4.5, pz);
      });
      // stop sign on the remaining corners for flavour
      const ssx = x + (hw + 1.2), ssz = z - (hw + 1.2);
      B.metal.cyl(0.04, 0.04, 2.4, 6, 0x9a9a9a, ssx, 1.35, ssz);
      B.std.addGeom(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 8), 0xb3151a, ssx, 2.4, ssz + 0.03, Math.PI / 2, 0, Math.PI / 8);
      B.std.addGeom(new THREE.CylinderGeometry(0.31, 0.31, 0.035, 8), 0xffffff, ssx, 2.4, ssz + 0.035, Math.PI / 2, 0, Math.PI / 8);
      B.std.addGeom(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 8), 0xc0181d, ssx, 2.4, ssz + 0.04, Math.PI / 2, 0, Math.PI / 8);
    }
  }

  buildBlock(xi, zi) {
    const g = this.game, W = g.world, C = LW.CITY, B = this.B;
    const bx = this.blocksX[xi], bz = this.blocksZ[zi];
    const curb = C.CURB;
    // slab (sidewalk + lot)
    B.tiles.box(bx.s1 - bx.s0, curb, bz.s1 - bz.s0, 0xd4d0c8, (bx.s0 + bx.s1) / 2, curb / 2, (bz.s0 + bz.s1) / 2);
    // curb edge strip
    const cx = (bx.s0 + bx.s1) / 2, cz = (bz.s0 + bz.s1) / 2;
    B.std.box(bx.s1 - bx.s0 + 0.02, 0.155, 0.25, 0x9d9a94, cx, curb / 2, bz.s0 + 0.12);
    B.std.box(bx.s1 - bx.s0 + 0.02, 0.155, 0.25, 0x9d9a94, cx, curb / 2, bz.s1 - 0.12);
    B.std.box(0.25, 0.155, bz.s1 - bz.s0 + 0.02, 0x9d9a94, bx.s0 + 0.12, curb / 2, cz);
    B.std.box(0.25, 0.155, bz.s1 - bz.s0 + 0.02, 0x9d9a94, bx.s1 - 0.12, curb / 2, cz);
    W.add(bx.s0, -1, bz.s0, bx.s1, curb, bz.s1, { nav: false, blocksSight: false, tag: 'slab' });
    this.mapRects.push({ x0: bx.s0, z0: bz.s0, x1: bx.s1, z1: bz.s1, type: 'sidewalk' });
    // sidewalk waypoints (band 2m in from slab edge)
    const sw = [];
    for (let x = bx.s0 + 2; x <= bx.s1 - 2; x += 6) { if (!bz.edgeLo) sw.push({ x, z: bz.s0 + 2 }); if (!bz.edgeHi) sw.push({ x, z: bz.s1 - 2 }); }
    for (let z = bz.s0 + 2; z <= bz.s1 - 2; z += 6) { if (!bx.edgeLo) sw.push({ x: bx.s0 + 2, z }); if (!bx.edgeHi) sw.push({ x: bx.s1 - 2, z }); }
    this.sidewalkPts.push(...sw);

    const lot = { x0: bx.l0, x1: bx.l1, z0: bz.l0, z1: bz.l1 };
    const key = xi + ',' + zi;
    if (key === '2,1') { this.bankLot = lot; this.buildBankGrounds(lot); return; }
    if (key === '2,2') { this.buildPark(lot); return; }
    if (key === '1,2') { this.buildParkingLot(lot, true); return; }
    if (key === '4,2') { this.buildPoliceStation(lot); return; }
    if (key === '0,3') { this.buildSafehouseBlock(lot); return; }
    if (key === '3,1') { this.buildAlleyBlock(lot, true); return; }
    this.buildGenericBlock(lot, xi * 7 + zi * 13);
  }

  /* ---------- building ---------- */
  building(x0, z0, x1, z1, h, style, opts) {
    opts = opts || {};
    const g = this.game, W = g.world, B = this.B, C = LW.CITY;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, base = C.CURB;
    const tints = { brick: [0xa4553f, 0x8a4a3a, 0xb36a4a, 0x7a5040, 0x9b6b5b], office: [0xc8d4e0, 0xa8b8c8, 0xd8dde4, 0x9fb0b8], concrete: [0xc9c2b4, 0xb0aaa0, 0xd8cfc0, 0xa8b0a8, 0xc4b49a] };
    const tint = opts.tint || LW.U.pick(tints[style]);
    const fi = style === 'brick' ? 0 : style === 'office' ? 1 : 2;
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const off = Math.floor(Math.random() * 8) / 8;
    const dims = [d, d, 0, 0, w, w];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (dims[f] === 0) { uv.setXY(i, 0.01, 0.99); continue; }
      uv.setXY(i, uv.getX(i) * dims[f] / 32 + off, uv.getY(i) * h / 28);
    }
    B['f' + fi].addGeom(geo, tint, cx, base + h / 2, cz);
    // roof cap + parapet
    const roofY = base + h;
    B.std.box(w - 0.4, 0.2, d - 0.4, 0x5a5856, cx, roofY + 0.05, cz);
    const pc = opts.parapet || 0x6f6a64;
    B.std.box(w + 0.3, 0.9, 0.35, pc, cx, roofY + 0.45, z0); B.std.box(w + 0.3, 0.9, 0.35, pc, cx, roofY + 0.45, z1);
    B.std.box(0.35, 0.9, d, pc, x0, roofY + 0.45, cz); B.std.box(0.35, 0.9, d, pc, x1, roofY + 0.45, cz);
    // ground-floor base band
    B.std.box(w + 0.15, 0.6, d + 0.15, 0x3e3b38, cx, base + 0.3, cz);
    // floor ledges on brick/concrete buildings
    if (style !== 'office') for (let y = 3.5 * 2; y < h - 1; y += 3.5 * 3) B.std.box(w + 0.2, 0.18, d + 0.2, 0x8c867e, cx, base + y, cz);
    else { for (let x = x0 + 4; x < x1 - 1; x += 4) { B.metal.box(0.18, h, 0.18, 0x5c6670, x, base + h / 2, z0 - 0.05); B.metal.box(0.18, h, 0.18, 0x5c6670, x, base + h / 2, z1 + 0.05); } }
    // rooftop clutter
    const rnd = Math.random;
    const nAC = Math.floor(w * d / 150) + 1;
    for (let i = 0; i < nAC; i++) {
      const ax = x0 + 2 + rnd() * (w - 4), az = z0 + 2 + rnd() * (d - 4);
      B.metal.box(1.6, 1.0, 1.2, 0x9a9da0, ax, roofY + 0.6, az);
      B.std.cyl(0.4, 0.4, 0.06, 10, 0x2a2a2a, ax, roofY + 1.12, az);
    }
    if (h > 18 && rnd() < 0.5) {
      const tx = x0 + 3 + rnd() * (w - 6), tz = z0 + 3 + rnd() * (d - 6);
      for (const [lx, lz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) B.wood.box(0.15, 2.4, 0.15, 0x4a3a2a, tx + lx, roofY + 1.2, tz + lz);
      B.wood.cyl(1.4, 1.4, 2.6, 10, 0x6b4a32, tx, roofY + 3.7, tz);
      B.std.addGeom(new THREE.ConeGeometry(1.55, 1.0, 10), 0x3a3634, tx, roofY + 5.5, tz);
    }
    if (rnd() < 0.35) B.metal.cyl(0.05, 0.08, 6, 5, 0x777777, x0 + 1.5, roofY + 3, z0 + 1.5);
    if (opts.billboard) {
      const bbx = cx, bbz = opts.billboard.z;
      B.metal.box(0.2, 4, 0.2, 0x333333, bbx - 3, roofY + 2, bbz); B.metal.box(0.2, 4, 0.2, 0x333333, bbx + 3, roofY + 2, bbz);
      this.sign(bbx, roofY + 4.8, bbz + (opts.billboard.face || 1) * 0.15, 9, 2.4, opts.billboard.label, opts.billboard.face || 1, 'z');
    }
    // collider
    W.add(x0, base, z0, x1, base + h + 1, z1, { mat: 'concrete', tag: 'building' });
    this.mapRects.push({ x0, z0, x1, z1, type: opts.mapType || 'building', h });
    // storefronts on sides facing streets
    if (opts.shops) for (const side of opts.shops) this.storefront(x0, z0, x1, z1, side);
    return { x0, z0, x1, z1, h };
  }

  sign(x, y, z, w, h, labelIndex, face, axis) {
    // atlas cell
    const col = labelIndex % 4, row = Math.floor(labelIndex / 4);
    const u0 = col / 4, u1 = (col + 1) / 4, v1 = 1 - row / 8, v0 = 1 - (row + 1) / 8;
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
    let ry = 0;
    if (axis === 'z') ry = face > 0 ? 0 : Math.PI; else ry = face > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.B.sign.addGeom(geo, 0xffffff, x, y, z, 0, ry, 0);
    // backing box
    if (axis === 'z') this.B.std.box(w + 0.2, h + 0.2, 0.2, 0x151515, x, y, z - face * 0.12);
    else this.B.std.box(0.2, h + 0.2, w + 0.2, 0x151515, x - face * 0.12, y, z);
  }

  storefront(x0, z0, x1, z1, side) {
    const B = this.B, base = LW.CITY.CURB;
    const horiz = side === 'n' || side === 's';
    const len = horiz ? x1 - x0 : z1 - z0;
    const nShops = Math.max(1, Math.floor(len / 9));
    const seg = len / nShops;
    const awnCols = [0x8a2a2a, 0x2a5a8a, 0x2a6a3a, 0x8a6a2a, 0x5a2a6a, 0x333333];
    for (let i = 0; i < nShops; i++) {
      const c = (horiz ? x0 : z0) + seg * (i + 0.5);
      const face = side === 's' || side === 'e' ? 1 : -1;
      const edge = side === 'n' ? z0 : side === 's' ? z1 : side === 'w' ? x0 : x1;
      const out = edge + face * 0.12;
      const gw = seg - 1.6;
      if (horiz) {
        B.shopGlass.box(gw, 2.6, 0.1, 0x30302c, c, base + 1.75, out);
        B.metal.box(gw + 0.2, 0.15, 0.2, 0x2a2a2a, c, base + 3.1, out);
        B.metal.box(0.15, 2.9, 0.2, 0x2a2a2a, c - gw / 2, base + 1.7, out); B.metal.box(0.15, 2.9, 0.2, 0x2a2a2a, c + gw / 2, base + 1.7, out);
        B.metal.box(0.08, 2.6, 0.16, 0x2a2a2a, c, base + 1.75, out);
        // awning
        B.std.box(gw + 0.4, 0.12, 1.6, LW.U.pick(awnCols), c, base + 3.55, out + face * 0.75, 0, -face * 0.25);
        this.game.world.addBox(c, base + 4.0, out + face * 0.75, gw + 0.4, 1.2, 1.6, { nav: false, blocksSight: false, tag: 'awning' });
        this.sign(c, base + 4.35, edge + face * 0.25, Math.min(5, gw), 1.2, Math.floor(Math.random() * 16), face, 'z');
      } else {
        B.shopGlass.box(0.1, 2.6, gw, 0x30302c, out, base + 1.75, c);
        B.metal.box(0.2, 0.15, gw + 0.2, 0x2a2a2a, out, base + 3.1, c);
        B.metal.box(0.2, 2.9, 0.15, 0x2a2a2a, out, base + 1.7, c - gw / 2); B.metal.box(0.2, 2.9, 0.15, 0x2a2a2a, out, base + 1.7, c + gw / 2);
        B.std.box(1.6, 0.12, gw + 0.4, LW.U.pick(awnCols), out + face * 0.75, base + 3.55, c, 0, 0, face * 0.25);
        this.game.world.addBox(out + face * 0.75, base + 4.0, c, 1.6, 1.2, gw + 0.4, { nav: false, blocksSight: false, tag: 'awning' });
        this.sign(edge + face * 0.25, base + 4.35, c, Math.min(5, gw), 1.2, Math.floor(Math.random() * 16), face, 'x');
      }
    }
  }

  /* ---------- block types ---------- */
  buildGenericBlock(lot, seed) {
    const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0;
    const alleyX = w > 34, alleyZ = d > 44;
    const xs = alleyX ? [[lot.x0, (lot.x0 + lot.x1) / 2 - 3], [(lot.x0 + lot.x1) / 2 + 3, lot.x1]] : [[lot.x0, lot.x1]];
    const zs = alleyZ ? [[lot.z0, (lot.z0 + lot.z1) / 2 - 3], [(lot.z0 + lot.z1) / 2 + 3, lot.z1]] : [[lot.z0, lot.z1]];
    const styles = ['brick', 'office', 'concrete'];
    const isEdgeX = lot.x0 <= -LW.CITY.BOUND + 1 || lot.x1 >= LW.CITY.BOUND - 1;
    const isEdgeZ = lot.z0 <= -LW.CITY.BOUND + 1 || lot.z1 >= LW.CITY.BOUND - 1;
    xs.forEach((xr, i) => zs.forEach((zr, j) => {
      // occasionally a small lot
      if (Math.random() < 0.12 && !(isEdgeX || isEdgeZ)) { this.buildParkingLot({ x0: xr[0], x1: xr[1], z0: zr[0], z1: zr[1] }, false); return; }
      const style = styles[(seed + i * 3 + j * 5 + Math.floor(Math.random() * 3)) % 3];
      const h = style === 'office' ? 21 + Math.floor(Math.random() * 6) * 3.5 : 10.5 + Math.floor(Math.random() * 5) * 3.5;
      const shops = [];
      // shops on faces adjacent to streets (not alleys, not map edge)
      if (zr[0] === lot.z0 && lot.z0 > -LW.CITY.BOUND + 1) shops.push('n');
      if (zr[1] === lot.z1 && lot.z1 < LW.CITY.BOUND - 1) shops.push('s');
      if (xr[0] === lot.x0 && lot.x0 > -LW.CITY.BOUND + 1) shops.push('w');
      if (xr[1] === lot.x1 && lot.x1 < LW.CITY.BOUND - 1) shops.push('e');
      const bb = Math.random() < 0.18 ? { label: 18 + Math.floor(Math.random() * 14), z: zr[1] - 1, face: 1 } : null;
      this.building(xr[0], zr[0], xr[1], zr[1], h, style, { shops: style === 'office' ? shops.slice(0, 1) : shops, billboard: bb });
    }));
    if (alleyX || alleyZ) this.alleyDressing(lot, alleyX, alleyZ);
  }

  alleyDressing(lot, ax, az) {
    const B = this.B, W = this.game.world, base = LW.CITY.CURB;
    const mx = (lot.x0 + lot.x1) / 2, mz = (lot.z0 + lot.z1) / 2;
    B.asphalt.box(ax ? 6 : 0.01, 0.02, az ? lot.z1 - lot.z0 : 0.01, 0x55524e, mx, base + 0.01, mz);
    if (az) B.asphalt.box(lot.x1 - lot.x0, 0.02, 6, 0x55524e, mx, base + 0.012, mz);
    const spots = [];
    if (ax) spots.push([mx + 1.8, lot.z0 + 8], [mx - 1.8, lot.z1 - 9]);
    if (az) spots.push([lot.x0 + 9, mz - 1.8], [lot.x1 - 9, mz + 1.8]);
    spots.forEach(([x, z]) => this.dumpster(x, z, ax && !az ? Math.PI / 2 : 0));
    // fire escapes, crates, puddles
    for (let i = 0; i < 4; i++) {
      const x = ax ? mx + (Math.random() < 0.5 ? -2.3 : 2.3) : lot.x0 + 4 + Math.random() * (lot.x1 - lot.x0 - 8);
      const z = ax ? lot.z0 + 4 + Math.random() * (lot.z1 - lot.z0 - 8) : mz + (Math.random() < 0.5 ? -2.3 : 2.3);
      if (Math.abs(z - mz) < 3.5 && Math.abs(x - mx) < 3.5) continue;
      B.wood.box(0.9, 0.8, 0.9, 0x8a6a42, x, base + 0.4, z, Math.random());
      W.addBox(x, base + 0.4, z, 0.9, 0.8, 0.9, { mat: 'wood' });
    }
    this.mapRects.push({ x0: ax ? mx - 3 : lot.x0, z0: az ? mz - 3 : lot.z0, x1: ax ? mx + 3 : lot.x1, z1: az ? mz + 3 : lot.z1, type: 'alley' });
    if (ax) this.noProp(mx - 3, lot.z0 - 6, mx + 3, lot.z1 + 6);
    if (az) this.noProp(lot.x0 - 6, mz - 3, lot.x1 + 6, mz + 3);
  }

  dumpster(x, z, ry) {
    const B = this.B, W = this.game.world, base = LW.CITY.CURB;
    const col = LW.U.pick([0x2f5a3a, 0x2a4a6a, 0x5a3a2a]);
    const cs = Math.cos(ry), sn = Math.sin(ry);
    B.metal.box(2.0, 1.2, 1.1, col, x, base + 0.7, z, ry);
    B.metal.box(2.05, 0.1, 1.2, 0x1a1a1a, x, base + 1.33, z, ry, 0.1);
    B.std.box(1.8, 0.15, 0.9, 0x111111, x, base + 0.08, z, ry);
    const wdt = Math.abs(cs) * 2 + Math.abs(sn) * 1.1, dpt = Math.abs(sn) * 2 + Math.abs(cs) * 1.1;
    W.addBox(x, base + 0.7, z, wdt, 1.4, dpt, { mat: 'metal' });
    this.hideSpots.push({ x, z, r: 2.4 });
    // trash bags
    B.std.sphere(0.35, 6, 4, 0x151515, x + cs * 1.3, base + 0.3, z + sn * 1.3 + 0.3, 1, 0.8, 1);
    B.std.sphere(0.3, 6, 4, 0x1d1d22, x + cs * 1.4 - 0.3, base + 0.25, z + sn * 1.4 - 0.2, 1, 0.8, 1);
  }

  buildParkingLot(lot, big) {
    const B = this.B, W = this.game.world, base = LW.CITY.CURB;
    const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0, cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2;
    B.asphalt.box(w, 0.03, d, 0x6a6764, cx, base + 0.01, cz);
    this.mapRects.push({ x0: lot.x0, z0: lot.z0, x1: lot.x1, z1: lot.z1, type: 'lot' });
    // rows of bays facing z
    const rows = Math.max(1, Math.floor((d - 6) / 13));
    for (let r = 0; r < rows; r++) {
      const rz = lot.z0 + 4 + r * 13;
      for (let x = lot.x0 + 3; x + 2.8 < lot.x1 - 2; x += 2.9) {
        B.paint.box(0.1, 0.01, 5, 0xdedede, x, base + 0.035, rz + 2.5);
        if (Math.random() < (big ? 0.55 : 0.4)) this.parkingSpots.push({ x: x + 1.45, z: rz + 2.6, yaw: r % 2 ? 0 : Math.PI });
      }
      // wheel stops
    }
    // light poles
    for (let i = 0; i < (big ? 4 : 2); i++) {
      const lx = lot.x0 + w * (0.25 + 0.5 * (i % 2)), lz = lot.z0 + d * (big ? (i < 2 ? 0.3 : 0.7) : 0.5);
      this.streetlight(lx, lz, 0, true);
    }
    // ticket booth on big lot
    if (big) {
      B.std.box(2.2, 2.6, 2.2, 0xd8d0b8, lot.x1 - 4, base + 1.3, lot.z0 + 4);
      B.shopGlass.box(2.3, 1, 2.3, 0x222222, lot.x1 - 4, base + 1.8, lot.z0 + 4);
      B.std.box(2.6, 0.2, 2.6, 0x8a2a2a, lot.x1 - 4, base + 2.7, lot.z0 + 4);
      this.game.world.addBox(lot.x1 - 4, base + 1.3, lot.z0 + 4, 2.2, 2.6, 2.2, {});
      this.sign(lot.x1 - 4, base + 3.4, lot.z0 + 4 + 1.2, 2.6, 0.65, 18, 1, 'z');
    }
  }

  buildPark(lot) {
    const B = this.B, W = this.game.world, base = LW.CITY.CURB;
    const w = lot.x1 - lot.x0, d = lot.z1 - lot.z0, cx = (lot.x0 + lot.x1) / 2, cz = (lot.z0 + lot.z1) / 2;
    B.std.box(w, 0.08, d, 0x4f7a3a, cx, base + 0.03, cz);
    this.mapRects.push({ x0: lot.x0, z0: lot.z0, x1: lot.x1, z1: lot.z1, type: 'park' });
    // cross paths
    B.tiles.box(4, 0.1, d, 0xcfc6b0, cx, base + 0.04, cz);
    B.tiles.box(w, 0.1, 4, 0xcfc6b0, cx, base + 0.041, cz);
    // fountain
    B.std.cyl(4.2, 4.4, 0.7, 16, 0x9a958c, cx, base + 0.35, cz);
    B.std.cyl(3.7, 3.7, 0.1, 16, 0x2a5a7a, cx, base + 0.62, cz);
    B.std.cyl(0.5, 0.7, 2.0, 8, 0x9a958c, cx, base + 1.3, cz);
    B.std.cyl(1.4, 1.2, 0.3, 10, 0x9a958c, cx, base + 2.2, cz);
    W.addBox(cx, base + 0.4, cz, 8.4, 0.8, 8.4, { blocksSight: false });
    W.addBox(cx, base + 1.2, cz, 1.4, 2.4, 1.4, {});
    // statue-like monument
    // trees + bushes around
    const trees = [];
    for (let i = 0; i < 22; i++) {
      const x = lot.x0 + 3 + Math.random() * (w - 6), z = lot.z0 + 3 + Math.random() * (d - 6);
      if (Math.abs(x - cx) < 4 || Math.abs(z - cz) < 4) continue;
      trees.push([x, z]);
    }
    this.parkTrees = trees;
    for (let i = 0; i < 10; i++) {
      const x = lot.x0 + 2 + Math.random() * (w - 4), z = lot.z0 + 2 + Math.random() * (d - 4);
      if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3) continue;
      B.foliage.addGeom(new THREE.IcosahedronGeometry(1.1, 0), LW.U.pick([0x3e6b2e, 0x4a7a34, 0x355f28]), x, base + 0.6, z, 0, Math.random(), 0, 1.4, 0.8, 1.4);
      this.hideSpots.push({ x, z, r: 1.6 });
    }
    // benches along paths
    for (const [bx, bz, ry] of [[cx - 3, cz - 12, Math.PI / 2], [cx + 3, cz + 12, -Math.PI / 2], [cx - 12, cz + 3, Math.PI], [cx + 12, cz - 3, 0], [cx - 3, cz + 20, Math.PI / 2], [cx + 3, cz - 20, -Math.PI / 2]]) this.bench(bx, bz, ry);
    // lamps
    for (const [lx, lz] of [[cx - 3, cz - 6], [cx + 3, cz + 6], [cx - 6, cz + 3], [cx + 6, cz - 3], [cx - 3, cz + 22], [cx + 3, cz - 22]]) this.parkLamp(lx, lz);
  }

  buildAlleyBlock(lot, getaway) {
    // two buildings separated by a N-S alley; getaway car waits in the alley
    const mx = (lot.x0 + lot.x1) / 2;
    const zMid = (lot.z0 + lot.z1) / 2;
    this.building(lot.x0, lot.z0, mx - 4, zMid - 1, 17.5, 'brick', { shops: ['n', 'w'] });
    this.building(lot.x0, zMid + 1, mx - 4, lot.z1, 14, 'concrete', { shops: ['s', 'w'] });
    this.building(mx + 4, lot.z0, lot.x1, lot.z1 - 16, 24.5, 'brick', { shops: ['n', 'e'], billboard: { label: 19, z: lot.z0 + 2, face: -1 } });
    this.building(mx + 4, lot.z1 - 14, lot.x1, lot.z1, 10.5, 'concrete', { shops: ['s', 'e'] });
    const B = this.B, base = LW.CITY.CURB;
    B.asphalt.box(8, 0.02, lot.z1 - lot.z0, 0x4d4a47, mx, base + 0.01, (lot.z0 + lot.z1) / 2);
    B.asphalt.box(4, 0.02, 2, 0x4d4a47, mx - 6, base + 0.012, zMid);
    this.mapRects.push({ x0: mx - 4, z0: lot.z0, x1: mx + 4, z1: lot.z1, type: 'alley' });
    this.noProp(mx - 4, lot.z0 - 6, mx + 4, lot.z1 + 6);
    this.dumpster(mx - 2.6, lot.z0 + 12, Math.PI / 2);
    this.dumpster(mx + 2.6, lot.z1 - 26, Math.PI / 2);
    this.dumpster(mx - 2.6, zMid + 6, Math.PI / 2);
    // overhead string lights in the alley
    for (let z = lot.z0 + 6; z < lot.z1 - 4; z += 5) {
      this.B.emissive.box(7.6, 0.03, 0.03, 0x332a20, mx, base + 6.2 + Math.sin(z) * 0.1, z);
      for (let x = -3.2; x <= 3.2; x += 1.6) this.B.emissive.sphere(0.07, 4, 3, 0xffc27a, mx + x, base + 6.05, z);
    }
    this.getawaySpot = { x: mx, z: zMid + 12, yaw: Math.PI };
    this.lightPool(mx, zMid + 12, 5, 0xffb070, 0.35);
  }

  buildPoliceStation(lot) {
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    const cx = (lot.x0 + lot.x1) / 2;
    const st = this.building(lot.x0 + 6, lot.z0 + 2, lot.x1, lot.z0 + 26, 14, 'concrete', { tint: 0xd9d4c8, mapType: 'police' });
    // blue band + sign
    B.std.box(st.x1 - st.x0 + 0.2, 0.8, st.z1 - st.z0 + 0.2, 0x1d3f8a, (st.x0 + st.x1) / 2, base + 4.2, (st.z0 + st.z1) / 2);
    this.sign(st.x0 - 0.15, base + 6, (st.z0 + st.z1) / 2, 8, 1.6, 16, -1, 'x');
    B.shopGlass.box(0.12, 3, 6, 0x30302c, st.x0 - 0.08, base + 1.7, (st.z0 + st.z1) / 2);
    // flag pole
    B.metal.cyl(0.06, 0.08, 9, 6, 0xcccccc, st.x0 - 4, base + 4.5, st.z0 + 3);
    B.std.box(0.02, 1.0, 1.6, 0x2a4a9a, st.x0 - 4, base + 8.3, st.z0 + 3.85);
    W.addBox(st.x0 - 4, base + 4.5, st.z0 + 3, 0.2, 9, 0.2, { blocksSight: false });
    // police parking lot
    const plot = { x0: lot.x0, x1: lot.x1, z0: lot.z0 + 28, z1: lot.z1 };
    B.asphalt.box(plot.x1 - plot.x0, 0.03, plot.z1 - plot.z0, 0x5e5b58, (plot.x0 + plot.x1) / 2, base + 0.01, (plot.z0 + plot.z1) / 2);
    this.noProp(plot.x0 - 6, plot.z0, plot.x0, plot.z1);
    this.policeStation = { x: st.x0 - 3, z: (st.z0 + st.z1) / 2, lot: plot };
    this.policeParking = [];
    for (let i = 0; i < 5; i++) { const x = plot.x0 + 5 + i * 5.5; B.paint.box(0.12, 0.01, 5.2, 0xffffff, x - 2.7, base + 0.035, plot.z0 + 5); this.policeParking.push({ x, z: plot.z0 + 5, yaw: 0 }); }
    this.mapRects.push({ x0: plot.x0, z0: plot.z0, x1: plot.x1, z1: plot.z1, type: 'lot' });
    this.streetlight(plot.x0 + 8, plot.z1 - 6, 0, true); this.streetlight(plot.x1 - 8, plot.z1 - 6, 0, true);
  }

  buildSafehouseBlock(lot) {
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    // filler buildings
    this.building(lot.x0, lot.z0, lot.x1, lot.z0 + 15, 17.5, 'brick', { shops: ['n', 'e'] });
    this.building(lot.x0, lot.z1 - 20, lot.x1 - 12, lot.z1, 21, 'concrete', {});
    // garage: walls with an open bay door facing east (towards road x=-100)
    const gx0 = lot.x0 + 8, gx1 = lot.x1 - 6, gz0 = lot.z0 + 22, gz1 = lot.z0 + 40, h = 6.5;
    const wallC = 0x7a6a5a, t = 0.4;
    const doorZ0 = (gz0 + gz1) / 2 - 3.6, doorZ1 = (gz0 + gz1) / 2 + 3.6;
    const wall = (x0, z0, x1, z1, col) => { B.std.box(x1 - x0, h, z1 - z0, col || wallC, (x0 + x1) / 2, base + h / 2, (z0 + z1) / 2); W.add(x0, base, z0, x1, base + h, z1, {}); };
    wall(gx0, gz0, gx1, gz0 + t); wall(gx0, gz1 - t, gx1, gz1); wall(gx0, gz0, gx0 + t, gz1);
    wall(gx1 - t, gz0, gx1, doorZ0); wall(gx1 - t, doorZ1, gx1, gz1);
    B.std.box(t, 1.4, doorZ1 - doorZ0, wallC, gx1 - t / 2, base + h - 0.7, (doorZ0 + doorZ1) / 2);
    W.add(gx1 - t, base + h - 1.4, doorZ0, gx1, base + h, doorZ1, {});
    // rolled-up shutter
    B.metal.box(0.6, 0.6, doorZ1 - doorZ0, 0x555a5e, gx1 - 0.3, base + h - 1.7, (doorZ0 + doorZ1) / 2);
    // roof
    B.std.box(gx1 - gx0 + 0.6, 0.4, gz1 - gz0 + 0.6, 0x4a4542, (gx0 + gx1) / 2, base + h + 0.2, (gz0 + gz1) / 2);
    W.add(gx0, base + h, gz0, gx1, base + h + 0.4, gz1, {});
    B.std.box(gx1 - gx0 - 1, 0.05, gz1 - gz0 - 1, 0x3a3836, (gx0 + gx1) / 2, base + 0.02, (gz0 + gz1) / 2);
    // interior dressing: workbench, shelves, lamp
    B.wood.box(4, 0.9, 1, 0x6b4a32, gx0 + 3, base + 0.45, gz0 + 1); W.addBox(gx0 + 3, base + 0.45, gz0 + 1, 4, 0.9, 1, {});
    B.metal.box(0.5, 2.4, 3, 0x555555, gx0 + 0.8, base + 1.2, gz1 - 3); W.addBox(gx0 + 0.8, base + 1.2, gz1 - 3, 0.5, 2.4, 3, {});
    B.emissive.box(2.5, 0.08, 0.3, 0xfff0d0, (gx0 + gx1) / 2, base + h - 0.15, (gz0 + gz1) / 2);
    this.sign(gx1 + 0.25, base + h + 0.9, (gz0 + gz1) / 2, 5, 1.1, 17, 1, 'x');
    this.mapRects.push({ x0: gx0, z0: gz0, x1: gx1, z1: gz1, type: 'safehouse' });
    this.noProp(gx1, doorZ0 - 2, lot.x1 + 6, doorZ1 + 2);
    this.safehouse = { x0: gx0 + 1, x1: gx1 - 0.5, z0: gz0 + 1, z1: gz1 - 1, x: (gx0 + gx1) / 2 + 1, z: (gz0 + gz1) / 2, door: { x: gx1 + 2, z: (gz0 + gz1) / 2 } };
    this.safehouseLight = new THREE.PointLight(0xffe0b0, 1.2, 16, 2);
    this.safehouseLight.position.set((gx0 + gx1) / 2, base + h - 1, (gz0 + gz1) / 2);
    this.game.scene.add(this.safehouseLight);
    // driveway
    B.asphalt.box(lot.x1 - gx1 + 1, 0.02, doorZ1 - doorZ0 + 2, 0x55524e, (gx1 + lot.x1) / 2 + 2, base + 0.012, (doorZ0 + doorZ1) / 2);
    this.hideSpots.push({ x: (gx0 + gx1) / 2, z: (gz0 + gz1) / 2, r: 6 });
    // rest of lot: small parking
    this.buildParkingLot({ x0: lot.x1 - 11, x1: lot.x1, z0: lot.z1 - 20, z1: lot.z1 }, false);
  }

  buildBankGrounds(lot) {
    // bank building itself is created in bank.js; here: plaza + rear parking lot
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    const cx = (lot.x0 + lot.x1) / 2;
    this.noProp(-12, -26, 12, -17);
    this.noProp(lot.x0, lot.z0 - 6, lot.x1, lot.z0 + 2);
    // rear parking lot behind the bank
    const rear = { x0: lot.x0, x1: lot.x1, z0: lot.z0, z1: -56 };
    B.asphalt.box(rear.x1 - rear.x0, 0.03, rear.z1 - rear.z0, 0x5f5c59, cx, base + 0.01, (rear.z0 + rear.z1) / 2);
    for (let x = rear.x0 + 3; x < rear.x1 - 3; x += 3) { B.paint.box(0.1, 0.01, 5, 0xdedede, x, base + 0.035, rear.z0 + 5); if (Math.random() < 0.4) this.parkingSpots.push({ x: x + 1.5, z: rear.z0 + 5, yaw: Math.PI }); }
    this.mapRects.push({ x0: rear.x0, z0: rear.z0, x1: rear.x1, z1: rear.z1, type: 'lot' });
    this.dumpster(lot.x1 - 3, rear.z1 - 3, 0);
    this.dumpster(lot.x0 + 3, rear.z1 - 3, 0);
    this.streetlight(cx - 12, rear.z0 + 14, 0, true); this.streetlight(cx + 12, rear.z0 + 14, 0, true);
    // side hedges
    for (const sx of [-1, 1]) {
      for (let z = -50; z < -28; z += 3) {
        B.foliage.addGeom(new THREE.IcosahedronGeometry(0.9, 0), 0x3e6630, cx + sx * 22, base + 0.6, z, 0, z, 0, 1.2, 0.9, 1.2);
      }
      W.add(cx + sx * 22 - 1, base, -51, cx + sx * 22 + 1, base + 1.3, -28, { blocksSight: false });
      this.hideSpots.push({ x: cx + sx * 22, z: -40, r: 2.2 });
    }
  }

  /* ---------- street furniture ---------- */
  streetlight(x, z, ry, lot) {
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    const h = 7.2;
    B.metal.cyl(0.09, 0.13, h, 8, 0x30343a, x, base + h / 2, z);
    B.metal.cyl(0.22, 0.25, 0.5, 8, 0x30343a, x, base + 0.25, z);
    const ax = Math.sin(ry), az = Math.cos(ry);
    if (lot) {
      B.metal.box(0.6, 0.25, 1.1, 0x2a2d32, x, base + h, z);
      B.emissive.box(0.45, 0.05, 0.9, 0xfff0d0, x, base + h - 0.14, z);
      this.streetLights.push({ x, z, y: base + h });
    } else {
      B.metal.box(0.1, 0.1, 2.2, 0x30343a, x + ax * 1.0, base + h - 0.1, z + az * 1.0, ry);
      B.metal.box(0.5, 0.22, 1.0, 0x2a2d32, x + ax * 2.1, base + h - 0.15, z + az * 2.1, ry);
      B.emissive.box(0.38, 0.05, 0.8, 0xfff0d0, x + ax * 2.1, base + h - 0.28, z + az * 2.1, ry);
      this.streetLights.push({ x: x + ax * 2.1, z: z + az * 2.1, y: base + h });
    }
    W.addBox(x, base + h / 2, z, 0.28, h, 0.28, { mat: 'metal', blocksSight: false });
  }
  parkLamp(x, z) {
    const B = this.B, base = LW.CITY.CURB;
    B.metal.cyl(0.06, 0.08, 3.6, 6, 0x222222, x, base + 1.8, z);
    B.emissive.sphere(0.25, 8, 6, 0xffe6b8, x, base + 3.75, z);
    B.metal.cyl(0.3, 0.05, 0.12, 6, 0x222222, x, base + 4.0, z);
    this.game.world.addBox(x, base + 1.8, z, 0.2, 3.6, 0.2, { blocksSight: false });
    this.streetLights.push({ x, z, y: base + 3.8, small: true });
  }
  bench(x, z, ry) {
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    const s = Math.sin(ry), c = Math.cos(ry);
    B.wood.box(1.8, 0.07, 0.5, 0x7a5232, x, base + 0.48, z, ry);
    B.wood.box(1.8, 0.4, 0.07, 0x7a5232, x - s * 0.24, base + 0.78, z - c * 0.24, ry, -0.15);
    B.metal.box(0.08, 0.48, 0.5, 0x222222, x + c * 0.8, base + 0.24, z - s * 0.8, ry);
    B.metal.box(0.08, 0.48, 0.5, 0x222222, x - c * 0.8, base + 0.24, z + s * 0.8, ry);
    const w = Math.abs(c) * 1.8 + Math.abs(s) * 0.5, d = Math.abs(s) * 1.8 + Math.abs(c) * 0.5;
    W.addBox(x, base + 0.45, z, w, 0.9, d, { blocksSight: false, mat: 'wood' });
  }
  hydrant(x, z) {
    const B = this.B, base = LW.CITY.CURB;
    B.metal.cyl(0.13, 0.15, 0.6, 8, 0xb8261c, x, base + 0.3, z);
    B.metal.sphere(0.14, 8, 4, 0xb8261c, x, base + 0.62, z);
    B.metal.cyl(0.05, 0.05, 0.38, 6, 0xb8261c, x, base + 0.42, z, 0, 0, Math.PI / 2);
    this.game.world.addBox(x, base + 0.35, z, 0.35, 0.7, 0.35, { blocksSight: false, mat: 'metal' });
  }
  trashcan(x, z) {
    const B = this.B, base = LW.CITY.CURB;
    B.metal.cyl(0.3, 0.26, 0.95, 10, 0x2d4a3a, x, base + 0.48, z);
    B.metal.cyl(0.33, 0.33, 0.06, 10, 0x1d1d1d, x, base + 0.97, z);
    this.game.world.addBox(x, base + 0.5, z, 0.6, 1.0, 0.6, { blocksSight: false, mat: 'metal' });
  }
  newsbox(x, z, ry) {
    const B = this.B, base = LW.CITY.CURB;
    B.metal.box(0.5, 1.0, 0.45, LW.U.pick([0x2a5a9a, 0xb8261c, 0xd8b42a]), x, base + 0.5, z, ry);
    B.shopGlass.box(0.4, 0.25, 0.47, 0x222222, x, base + 0.75, z, ry);
    this.game.world.addBox(x, base + 0.5, z, 0.55, 1.0, 0.55, { blocksSight: false, mat: 'metal' });
  }
  busStop(x, z, ry) {
    const B = this.B, base = LW.CITY.CURB, W = this.game.world;
    const s = Math.sin(ry), c = Math.cos(ry);
    B.metal.box(4, 0.1, 1.6, 0x2a2d32, x, base + 2.6, z, ry);
    for (const k of [-1.9, 1.9]) B.metal.box(0.08, 2.6, 0.08, 0x2a2d32, x + c * k - s * 0.7, base + 1.3, z - s * k - c * 0.7, ry);
    B.glass.box(4, 2.0, 0.05, 0xffffff, x - s * 0.75, base + 1.4, z - c * 0.75, ry);
    B.emissive.box(1.4, 1.9, 0.08, 0xdfe8ff, x + c * 1.4 - s * 0.72, base + 1.4, z - s * 1.4 - c * 0.72, ry);
    B.wood.box(2.6, 0.08, 0.45, 0x6a4a32, x - s * 0.4, base + 0.5, z - c * 0.4, ry);
    const w = Math.abs(c) * 4 + Math.abs(s) * 0.2, d = Math.abs(s) * 4 + Math.abs(c) * 0.2;
    W.addBox(x - s * 0.75, base + 1.3, z - c * 0.75, w, 2.6, d, { blocksSight: false, mat: 'glass' });
  }
  noProp(x0, z0, x1, z1) { (this.noProps || (this.noProps = [])).push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) }); }
  lightPool(x, z, r, color, alpha) { (this.pools || (this.pools = [])).push({ x, z, r, color, alpha }); }

  buildStreetFurniture() {
    const C = LW.CITY, hw = C.ROAD_W / 2, B = this.B;
    const nearX = (v) => C.ROADS_X.some(r => Math.abs(v - r) < hw + 6);
    const nearZ = (v) => C.ROADS_Z.some(r => Math.abs(v - r) < hw + 6);
    const trees = this.parkTrees ? this.parkTrees.slice() : [];
    const np = this.noProps || [];
    const blockedAt = (x, z) => np.some(r => x > r.x0 - 1.5 && x < r.x1 + 1.5 && z > r.z0 - 1.5 && z < r.z1 + 1.5);
    let k = 0;
    // along roads parallel to X
    for (const z of C.ROADS_Z) for (const side of [-1, 1]) {
      const sz = z + side * (hw + 0.8);
      for (let x = -C.BOUND + 8; x < C.BOUND - 4; x += 4) {
        if (nearX(x)) continue;
        k++;
        if (blockedAt(x, sz)) continue;
        if (k % 6 === 0) this.streetlight(x, sz, side > 0 ? Math.PI : 0, false);
        else if (k % 6 === 3) trees.push([x, sz + side * 0.6]);
        else if (k % 23 === 1) this.hydrant(x, sz);
        else if (k % 29 === 5) this.trashcan(x, sz + side * 0.2);
        else if (k % 37 === 7) this.newsbox(x, sz + side * 1.2, 0);
        else if (k % 41 === 11) this.bench(x, z + side * (hw + 3.2), side > 0 ? 0 : Math.PI);
        // parking lane spots
        if (k % 3 === 0 && Math.random() < 0.3 && !nearX(x + 3) && !nearX(x - 3)) this.parkingSpots.push({ x, z: z + side * 5.4, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2, street: true });
      }
    }
    for (const x of C.ROADS_X) for (const side of [-1, 1]) {
      const sx = x + side * (hw + 0.8);
      for (let z = -C.BOUND + 8; z < C.BOUND - 4; z += 4) {
        if (nearZ(z)) continue;
        k++;
        if (blockedAt(sx, z)) continue;
        if (k % 6 === 0) this.streetlight(sx, z, side > 0 ? -Math.PI / 2 : Math.PI / 2, false);
        else if (k % 6 === 3) trees.push([sx + side * 0.6, z]);
        else if (k % 23 === 1) this.hydrant(sx, z);
        else if (k % 29 === 5) this.trashcan(sx + side * 0.2, z);
        else if (k % 43 === 9) this.newsbox(sx + side * 1.2, z, Math.PI / 2);
        if (k % 3 === 0 && Math.random() < 0.3 && !nearZ(z + 3) && !nearZ(z - 3)) this.parkingSpots.push({ x: x + side * 5.4, z, yaw: side > 0 ? Math.PI : 0, street: true });
      }
    }
    // bus stops
    this.busStop(20, 1 + 2.2, Math.PI); this.busStop(-60, -21 - 2.2 + 4.5, 0); this.busStop(33 + 2.5, 30, -Math.PI / 2);
    this.buildTrees(trees);
    this.buildLightPools();
  }

  buildTrees(list) {
    const g = this.game, W = g.world, base = LW.CITY.CURB, n = list.length;
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.2, 3.2, 6); trunkGeo.translate(0, 1.6, 0);
    const crownGeo = new THREE.IcosahedronGeometry(1.7, 0);
    const crown2 = new THREE.IcosahedronGeometry(1.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: LW.U.C(0x5a3f2a), roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, n);
    const crowns = new THREE.InstancedMesh(crownGeo, leafMat, n);
    const crownsB = new THREE.InstancedMesh(crown2, leafMat, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const greens = [0x4b7a34, 0x3f6e2e, 0x5a8a3a, 0x6b8a2e, 0x8a7a2a, 0x3a6a3a];
    list.forEach(([x, z], i) => {
      const sc = 0.85 + Math.random() * 0.4;
      p.set(x, base, z); s.set(sc, sc, sc); q.identity(); m.compose(p, q, s); trunks.setMatrixAt(i, m);
      e.set(Math.random(), Math.random() * 6, Math.random()); q.setFromEuler(e);
      p.set(x, base + 3.6 * sc, z); s.set(sc * 1.1, sc * 0.9, sc * 1.1); m.compose(p, q, s); crowns.setMatrixAt(i, m);
      p.set(x + 0.5 * sc, base + 4.6 * sc, z - 0.3 * sc); s.setScalar(sc); m.compose(p, q, s); crownsB.setMatrixAt(i, m);
      const c = LW.U.C(LW.U.pick(greens)).clone();
      crowns.setColorAt(i, c); crownsB.setColorAt(i, c.clone().multiplyScalar(1.15));
      W.addBox(x, base + 1.5, z, 0.4, 3, 0.4, { blocksSight: false, mat: 'wood' });
    });
    for (const im of [trunks, crowns, crownsB]) { im.castShadow = true; im.receiveShadow = true; g.scene.add(im); }
  }

  buildLightPools() {
    const g = this.game;
    const tex = LW.Tex.radial('rgba(255,200,130,0.9)', 'rgba(255,170,90,0)');
    const list = this.streetLights.map(l => ({ x: l.x, z: l.z, r: l.small ? 3.5 : 6.5 })).concat(this.pools || []);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.38, polygonOffset: true, polygonOffsetFactor: -6 });
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const m = new THREE.Matrix4();
    list.forEach((l, i) => { m.makeScale(l.r * 2, 1, l.r * 2); m.setPosition(l.x, 0.17, l.z); im.setMatrixAt(i, m); });
    im.renderOrder = 3; g.scene.add(im);
    // glow sprites on lamp heads
    const glowTex = LW.Tex.radial('rgba(255,225,170,0.85)', 'rgba(255,180,90,0)');
    const sgeo = new THREE.PlaneGeometry(1, 1);
    const smat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.glowMesh = new THREE.InstancedMesh(sgeo, smat, this.streetLights.length);
    this.glowMesh.frustumCulled = false; this.glowMesh.renderOrder = 4;
    this.streetLights.forEach((l, i) => { m.makeScale(1.6, 1.6, 1.6); m.setPosition(l.x, l.y - 0.3, l.z); this.glowMesh.setMatrixAt(i, m); });
    g.scene.add(this.glowMesh);
  }
  // billboard the glow quads toward the camera (cheap: shared rotation)
  updateGlows(camera) {
    if (!this.glowMesh) return;
    if (!this._gm) { this._gm = new THREE.Matrix4(); this._gq = new THREE.Quaternion(); this._gs = new THREE.Vector3(); this._gp = new THREE.Vector3(); this._frame = 0; }
    if ((this._frame++ & 3) !== 0) return;
    this._gq.copy(camera.quaternion);
    this.streetLights.forEach((l, i) => { const s = l.small ? 1.3 : 2.0; this._gs.set(s, s, s); this._gp.set(l.x, l.y - 0.3, l.z); this._gm.compose(this._gp, this._gq, this._gs); this.glowMesh.setMatrixAt(i, this._gm); });
    this.glowMesh.instanceMatrix.needsUpdate = true;
  }

  buildPerimeter() {
    const C = LW.CITY, W = this.game.world, B = this.B, hw = C.ROAD_W / 2;
    const b = C.BOUND;
    W.add(-b - 5, -1, -b - 5, b + 5, 30, -b, { tag: 'bound' });
    W.add(-b - 5, -1, b, b + 5, 30, b + 5, { tag: 'bound' });
    W.add(-b - 5, -1, -b, -b, 30, b, { tag: 'bound' });
    W.add(b, -1, -b, b + 5, 30, b, { tag: 'bound' });
    // road-closed barricades at road ends
    const barricade = (x, z, alongX) => {
      for (let i = -2; i <= 2; i++) {
        const px = alongX ? x : x + i * 2.6, pz = alongX ? z + i * 2.6 : z;
        B.std.box(alongX ? 0.4 : 2.4, 0.9, alongX ? 2.4 : 0.4, 0xd8d8d8, px, 0.45, pz);
        for (let s = 0; s < 3; s++) B.paint.box(alongX ? 0.42 : 0.35, 0.18, alongX ? 0.35 : 0.42, 0xd2301c, px, 0.6, pz + (alongX ? (s - 1) * 0.8 : 0) + 0.0001 * s + (alongX ? 0 : 0));
        B.emissive.sphere(0.08, 4, 3, 0xff9a2a, px, 0.98, pz);
      }
    };
    for (const z of C.ROADS_Z) { barricade(-b + 1, z, true); barricade(b - 1, z, true); }
    for (const x of C.ROADS_X) { barricade(x, -b + 1, false); barricade(x, b - 1, false); }
  }

  buildSkyline() {
    // distant silhouettes beyond the playable area, fog makes them read as a skyline
    const geo = new LW.GeoBuilder();
    const rnd = LW.U.seeded(99);
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + rnd() * 0.05;
      const r = 210 + rnd() * 120;
      const w = 15 + rnd() * 30, h = 25 + rnd() * 90;
      geo.box(w, h, w, LW.U.pick([0x2a2a3a, 0x30303f, 0x262636, 0x34344a]), Math.cos(a) * r, h / 2, Math.sin(a) * r, a);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissiveMap: this.facades[2].emissiveMap, emissive: new THREE.Color(0.9, 0.8, 0.6), emissiveIntensity: 0.6 });
    const g = geo.build();
    LW.worldUV(g, 1 / 30);
    const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.updateMatrix();
    this.game.scene.add(m);
  }

  buildRoadGraph() {
    const C = LW.CITY;
    const xs = [-C.BOUND + 4].concat(C.ROADS_X, [C.BOUND - 4]);
    const zs = [-C.BOUND + 4].concat(C.ROADS_Z, [C.BOUND - 4]);
    const nodes = this.roadNodes, idx = {};
    // intersections + road ends
    for (const x of C.ROADS_X) for (const z of zs) { idx[x + ',' + z] = nodes.length; nodes.push({ x, z, adj: [] }); }
    for (const z of C.ROADS_Z) for (const x of xs) { const k = x + ',' + z; if (idx[k] === undefined) { idx[k] = nodes.length; nodes.push({ x, z, adj: [] }); } }
    const link = (a, b) => { if (a === undefined || b === undefined) return; nodes[a].adj.push(b); nodes[b].adj.push(a); };
    for (const x of C.ROADS_X) for (let i = 0; i < zs.length - 1; i++) link(idx[x + ',' + zs[i]], idx[x + ',' + zs[i + 1]]);
    for (const z of C.ROADS_Z) for (let i = 0; i < xs.length - 1; i++) link(idx[xs[i] + ',' + z], idx[xs[i + 1] + ',' + z]);
  }
  nearestRoadNode(x, z) {
    let best = 0, bd = Infinity;
    this.roadNodes.forEach((n, i) => { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; best = i; } });
    return best;
  }
  roadPath(a, b) {
    const N = this.roadNodes, dist = new Array(N.length).fill(Infinity), prev = new Array(N.length).fill(-1), done = new Array(N.length).fill(false);
    dist[a] = 0;
    for (;;) {
      let u = -1, bd = Infinity;
      for (let i = 0; i < N.length; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; }
      if (u < 0 || u === b) break;
      done[u] = true;
      for (const v of N[u].adj) { const d = dist[u] + Math.hypot(N[u].x - N[v].x, N[u].z - N[v].z); if (d < dist[v]) { dist[v] = d; prev[v] = u; } }
    }
    const out = []; for (let i = b; i !== -1; i = prev[i]) out.push(N[i]); out.reverse();
    return out;
  }
  // closest point on any road centreline
  nearestRoadPoint(x, z) {
    const C = LW.CITY; let best = null, bd = Infinity;
    for (const rz of C.ROADS_Z) { const d = Math.abs(z - rz); if (d < bd) { bd = d; best = { x: LW.U.clamp(x, -C.BOUND + 4, C.BOUND - 4), z: rz }; } }
    for (const rx of C.ROADS_X) { const d = Math.abs(x - rx); if (d < bd) { bd = d; best = { x: rx, z: LW.U.clamp(z, -C.BOUND + 4, C.BOUND - 4) }; } }
    return best;
  }

  buildTrafficRoutes() {
    const loops = [
      [[-40, -10], [40, -10], [40, -100], [-40, -100]],
      [[-100, -100], [100, -100], [100, 70], [-100, 70]],
      [[-100, -10], [-100, 70], [-40, 70], [-40, -10]],
      [[40, -10], [40, 70], [100, 70], [100, -10]],
      [[-40, 70], [40, 70], [40, -10], [-40, -10]]
    ];
    for (const loop of loops) {
      const pts = [];
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i], b = loop[(i + 1) % loop.length];
        const dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]);
        // right-hand lane offset: right of travel direction = (-dz, dx)
        const rx = -dz * 2.6, rz = dx * 2.6;
        pts.push({ x: a[0] + dx * 9 + rx, z: a[1] + dz * 9 + rz });
        pts.push({ x: b[0] - dx * 9 + rx, z: b[1] - dz * 9 + rz });
      }
      this.trafficRoutes.push(pts);
    }
  }

  randomSidewalkPoint() { return LW.U.pick(this.sidewalkPts); }
  inHideSpot(x, z) { for (const h of this.hideSpots) if ((h.x - x) ** 2 + (h.z - z) ** 2 < h.r * h.r) return true; return false; }
};
