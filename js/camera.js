/* ==========================================================
   LAST WITHDRAWAL — camera.js
   Smooth third-person camera: mouse orbit, over-the-shoulder aim,
   sprint FOV, collision (no clipping through walls), trauma shake,
   recoil kick, vehicle chase cam with auto-follow, menu orbit.
   ========================================================== */
window.LW = window.LW || {};

LW.ThirdPersonCamera = class {
  constructor(game, camera) {
    this.game = game; this.camera = camera;
    this.yaw = Math.PI; this.pitch = -0.08;
    this.dist = 3.9; this.shoulder = 0.55; this.fovBase = 70;
    this.trauma = 0; this.kickP = 0; this.kickY = 0;
    this.pivot = new THREE.Vector3(); this.cur = new THREE.Vector3(); this.desired = new THREE.Vector3();
    this.lastMouseT = -10; this.vehYawOffset = 0; this.first = true;
    this._hit = {}; this._t = 0;
    this.camY = 0;
  }
  reset(yaw) { this.yaw = yaw; this.pitch = -0.08; this.first = true; this.trauma = 0; this.kickP = this.kickY = 0; }
  onMouse(dx, dy, sens, invert) {
    const s = 0.0022 * sens;
    this.yaw -= dx * s;
    this.pitch -= dy * s * (invert ? -1 : 1);
    this.pitch = LW.U.clamp(this.pitch, -1.2, 0.9);
    this.lastMouseT = this.game.time;
  }
  shake(a) { if (this.game.settings.shake) this.trauma = Math.min(1, this.trauma + a); }
  kick(p, y) { this.kickP += p; this.kickY += y; }

  update(dt) {
    const g = this.game, P = g.player, cam = this.camera, W = g.world;
    this._t += dt;
    // recoil kick recovers over time; it is applied to the real aim angles
    if (this.kickP > 0 || Math.abs(this.kickY) > 0) {
      const take = Math.min(1, dt * 14);
      this.pitch = LW.U.clamp(this.pitch + this.kickP * take, -1.2, 0.9);
      this.yaw += this.kickY * take;
      this.kickP *= (1 - take); this.kickY *= (1 - take);
      if (this.kickP < 1e-4) this.kickP = 0; if (Math.abs(this.kickY) < 1e-4) this.kickY = 0;
    }
    let targetDist, targetShoulder, targetFov, pivotY, pitch = this.pitch, yaw = this.yaw;
    const inVeh = P.inVehicle && P.vehicle;
    if (inVeh) {
      const v = P.vehicle;
      // auto-align behind the car unless the player recently moved the mouse
      if (g.time - this.lastMouseT > 1.4 && Math.abs(v.speed) > 2) {
        const behindYaw = v.speed < -1 ? v.yaw + Math.PI : v.yaw;
        this.yaw = LW.U.dampAngle(this.yaw, behindYaw, 2.5, dt);
        this.pitch = LW.U.damp(this.pitch, -0.2, 2, dt);
      }
      yaw = this.yaw; pitch = this.pitch;
      const sp = Math.abs(v.speed);
      targetDist = 7.2 + sp * 0.055 + (v.cfg.length - 4.5) * 0.6; targetShoulder = 0; targetFov = this.fovBase + Math.min(14, sp * 0.35);
      this.pivot.set(v.pos.x, v.pos.y + 1.7 + v.cfg.height * 0.25, v.pos.z);
    } else {
      const aiming = P.aiming;
      targetDist = aiming ? 1.85 : P.sprinting ? 4.4 : 3.9;
      targetShoulder = aiming ? 0.72 : 0.55;
      targetFov = aiming ? this.fovBase - 18 : P.sprinting ? this.fovBase + 6 : this.fovBase;
      // smooth vertical follow (stairs, jumps) but tight horizontal tracking
      this.camY = this.first ? P.pos.y : LW.U.damp(this.camY, P.pos.y, P.onGround ? 14 : 6, dt);
      pivotY = this.camY + (aiming ? 1.58 : 1.62);
      this.pivot.set(P.pos.x, pivotY, P.pos.z);
      if (!P.alive) { targetDist = 5.5; targetShoulder = 0; this.pitch = LW.U.damp(this.pitch, -0.5, 1.5, dt); this.yaw += dt * 0.15; }
    }
    const kz = this.first ? 1 : 1 - Math.exp(-12 * dt);
    this.dist = LW.U.lerp(this.dist, targetDist, kz);
    this.shoulder = LW.U.lerp(this.shoulder, targetShoulder, kz);
    cam.fov = LW.U.lerp(cam.fov, targetFov, this.first ? 1 : 1 - Math.exp(-8 * dt));
    cam.updateProjectionMatrix();

    // camera basis from yaw/pitch
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const fx = Math.sin(yaw) * cp, fy = sp, fz = Math.cos(yaw) * cp;   // forward
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);                     // right (horizontal)
    // shoulder-offset pivot, then pull back along -forward
    const sx = this.pivot.x + rx * this.shoulder, sz = this.pivot.z + rz * this.shoulder, sy = this.pivot.y;
    let ox = this.pivot.x, oy = this.pivot.y, oz = this.pivot.z;
    // collision from head to shoulder point first
    let shoulderX = sx, shoulderZ = sz;
    if (this.shoulder > 0.01) {
      const h = W.raycast(ox, oy, oz, rx, 0, rz, this.shoulder + 0.2, null, this._hit);
      if (h) { const d = Math.max(0, h.t - 0.25); shoulderX = ox + rx * d; shoulderZ = oz + rz * d; }
    }
    let d = this.dist;
    const hit = W.raycast(shoulderX, sy, shoulderZ, -fx, -fy, -fz, d + 0.3, null, this._hit);
    if (hit) d = Math.max(0.35, hit.t - 0.3);
    // vehicles block too (except our own)
    if (inVeh) d = Math.max(2.5, d);
    this.desired.set(shoulderX - fx * d, sy - fy * d, shoulderZ - fz * d);
    // keep above ground / floor
    const floor = W.groundHeight(this.desired.x, this.desired.z, 0.1, this.desired.y, 0.5) + 0.25;
    if (this.desired.y < floor) this.desired.y = floor;
    if (this.first || inVeh === false) this.cur.copy(this.desired);
    else this.cur.lerp(this.desired, 1 - Math.exp(-18 * dt));
    if (this.first) this.first = false;
    cam.position.copy(this.cur);
    // look target
    cam.up.set(0, 1, 0);
    cam.lookAt(this.cur.x + fx, this.cur.y + fy, this.cur.z + fz);
    // trauma shake
    if (this.trauma > 0) {
      const s = this.trauma * this.trauma, t = this._t * 30;
      cam.rotation.x += (Math.sin(t * 1.1) + Math.sin(t * 2.3)) * 0.012 * s;
      cam.rotation.y += (Math.sin(t * 1.7 + 1) + Math.sin(t * 2.9)) * 0.012 * s;
      cam.rotation.z += Math.sin(t * 1.3 + 2) * 0.01 * s;
      this.trauma = Math.max(0, this.trauma - dt * 1.6);
    }
    // sprint head-bob
    if (!inVeh && P.sprinting && P.onGround) cam.position.y += Math.sin(this._t * 14) * 0.03;
  }

  // slow cinematic orbit for the main menu backdrop
  menuOrbit(dt, t) {
    const cam = this.camera;
    const a = Math.sin(t * 0.06) * 0.6;
    cam.position.set(Math.sin(a) * 30 + 6, 7.5 + Math.sin(t * 0.1) * 1.2, -2 + Math.cos(a) * 6);
    cam.fov = 55; cam.updateProjectionMatrix();
    cam.lookAt(Math.sin(a) * 6 - 4, 5.5, -32);
  }
};
