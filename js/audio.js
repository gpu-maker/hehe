/* ==========================================================
   LAST WITHDRAWAL — audio.js
   Fully procedural WebAudio sound design (no audio files needed).
   ========================================================== */
window.LW = window.LW || {};

LW.Audio = (function () {
  let ctx = null, master = null, sfxBus = null, ambBus = null, comp = null;
  let noiseBuf = null;
  let volume = 0.7;
  const listener = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
  // continuous voices
  let siren = null, engine = null, alarm = null, horn = null, ambience = null, tension = null;

  function ok() { return !!ctx && ctx.state !== 'closed'; }

  function init() {
    if (ctx) { resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5;
    master = ctx.createGain(); master.gain.value = volume;
    sfxBus = ctx.createGain(); ambBus = ctx.createGain(); ambBus.gain.value = 0.6;
    sfxBus.connect(comp); ambBus.connect(comp); comp.connect(master); master.connect(ctx.destination);
    // shared white-noise buffer
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startAmbience();
  }
  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  function suspendAll() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }
  function setListener(pos, rightX, rightZ) { listener.x = pos.x; listener.y = pos.y; listener.z = pos.z; listener.rx = rightX; listener.rz = rightZ; }

  // distance attenuation + stereo pan for a world position
  function spatial(pos, refDist, maxDist) {
    if (!pos) return { gain: 1, pan: 0 };
    const dx = pos.x - listener.x, dy = (pos.y || 0) - listener.y, dz = pos.z - listener.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > maxDist) return { gain: 0, pan: 0 };
    const g = refDist / (refDist + Math.max(0, dist - refDist) * 1.2);
    const pan = dist > 0.5 ? Math.max(-1, Math.min(1, (dx * listener.rx + dz * listener.rz) / dist)) : 0;
    return { gain: g * (1 - dist / maxDist * 0.3), pan: pan * 0.8 };
  }
  function outNode(pos, ref, max, bus) {
    const s = spatial(pos, ref, max);
    if (s.gain <= 0.001) return null;
    const g = ctx.createGain(); g.gain.value = s.gain;
    let last = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = s.pan; g.connect(p); last = p; }
    last.connect(bus || sfxBus);
    return g;
  }
  function noise(dest, t0, dur, type, freq, q, gain, attack, decayCurve) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + (attack || 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
    return f;
  }
  function tone(dest, t0, dur, type, f0, f1, gain, attack) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + (attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // ---------------- one-shots ----------------
  function gunshot(pos, isPlayer) {
    if (!ok()) return;
    const o = outNode(pos, isPlayer ? 6 : 8, 160); if (!o) return;
    const t = ctx.currentTime;
    noise(o, t, 0.09, 'highpass', 1800, 0.6, 0.9, 0.001);            // crack
    noise(o, t, 0.35, 'lowpass', 900, 0.8, 0.8, 0.002);              // body
    tone(o, t, 0.18, 'sine', 140, 45, 0.9, 0.001);                    // thump
    noise(o, t + 0.04, 0.6, 'bandpass', 500, 0.5, 0.12, 0.03);        // tail / reflection
  }
  function dryFire() { if (!ok()) return; const t = ctx.currentTime; tone(sfxBus, t, 0.04, 'square', 1800, 900, 0.12); noise(sfxBus, t, 0.03, 'highpass', 4000, 1, 0.15); }
  function reload(stage) {
    if (!ok()) return; const t = ctx.currentTime;
    if (stage === 0) { noise(sfxBus, t, 0.06, 'bandpass', 2500, 3, 0.25); tone(sfxBus, t, 0.05, 'square', 600, 300, 0.05); }
    else if (stage === 1) { noise(sfxBus, t, 0.05, 'bandpass', 3200, 4, 0.35); tone(sfxBus, t + 0.01, 0.04, 'triangle', 900, 500, 0.15); }
    else { noise(sfxBus, t, 0.04, 'bandpass', 4200, 5, 0.4); noise(sfxBus, t + 0.07, 0.05, 'bandpass', 3000, 5, 0.35); }
  }
  function shellDrop(pos) { if (!ok()) return; const o = outNode(pos, 2, 20); if (!o) return; const t = ctx.currentTime; tone(o, t, 0.08, 'sine', 4200 + Math.random() * 800, 3800, 0.05); tone(o, t + 0.09, 0.05, 'sine', 4600, 4100, 0.03); }
  function impact(pos, kind) {
    if (!ok()) return; const o = outNode(pos, 3, 50); if (!o) return; const t = ctx.currentTime;
    if (kind === 'metal') { tone(o, t, 0.25, 'triangle', 1400 + Math.random() * 600, 900, 0.15); noise(o, t, 0.05, 'highpass', 3000, 1, 0.3); }
    else if (kind === 'glass') { for (let i = 0; i < 4; i++) tone(o, t + i * 0.02, 0.2, 'sine', 3000 + Math.random() * 3000, 2500, 0.06); noise(o, t, 0.15, 'highpass', 5000, 1, 0.25); }
    else if (kind === 'flesh') { noise(o, t, 0.08, 'lowpass', 600, 1, 0.5); tone(o, t, 0.08, 'sine', 120, 70, 0.3); }
    else { noise(o, t, 0.06, 'bandpass', 1500, 1.2, 0.35); }
  }
  function footstep(pos, run, surface) {
    if (!ok()) return; const o = outNode(pos, 2, 25); if (!o) return; const t = ctx.currentTime;
    const f = surface === 'hard' ? 1300 : 800;
    noise(o, t, run ? 0.09 : 0.07, 'bandpass', f + Math.random() * 300, 1.4, run ? 0.16 : 0.09);
  }
  function hurt() { if (!ok()) return; const t = ctx.currentTime; noise(sfxBus, t, 0.12, 'lowpass', 500, 1, 0.5); tone(sfxBus, t, 0.2, 'sine', 90, 50, 0.5); }
  function hitmarker(kill) { if (!ok()) return; const t = ctx.currentTime; tone(sfxBus, t, 0.05, 'square', kill ? 900 : 1500, kill ? 600 : 1400, 0.05); }
  function cash() { if (!ok()) return; const t = ctx.currentTime; for (let i = 0; i < 6; i++) noise(sfxBus, t + i * 0.035, 0.05, 'bandpass', 3500 + i * 200, 2, 0.12); tone(sfxBus, t + 0.12, 0.25, 'sine', 1318, 1318, 0.08); tone(sfxBus, t + 0.2, 0.3, 'sine', 1760, 1760, 0.07); }
  function pickup() { if (!ok()) return; const t = ctx.currentTime; tone(sfxBus, t, 0.1, 'triangle', 880, 1320, 0.12); }
  function beep(hi) { if (!ok()) return; const t = ctx.currentTime; tone(sfxBus, t, 0.08, 'square', hi ? 1760 : 1100, hi ? 1760 : 1100, 0.06); }
  function uiClick() { if (!ok()) return; const t = ctx.currentTime; tone(sfxBus, t, 0.04, 'triangle', 1200, 900, 0.06); }
  function door(pos) { if (!ok()) return; const o = outNode(pos, 3, 30); if (!o) return; const t = ctx.currentTime; noise(o, t, 0.25, 'lowpass', 700, 1, 0.2, 0.02); tone(o, t + 0.2, 0.08, 'square', 220, 160, 0.05); }
  function slideDoor(pos) { if (!ok()) return; const o = outNode(pos, 3, 30); if (!o) return; const t = ctx.currentTime; noise(o, t, 0.5, 'bandpass', 400, 0.8, 0.08, 0.1); }
  function vault(pos) {
    if (!ok()) return; const o = outNode(pos, 6, 60); if (!o) return; const t = ctx.currentTime;
    for (let i = 0; i < 5; i++) { noise(o, t + i * 0.18, 0.1, 'bandpass', 2000, 4, 0.3); tone(o, t + i * 0.18, 0.06, 'square', 300, 200, 0.06); }
    noise(o, t + 1.0, 2.6, 'lowpass', 220, 1, 0.6, 0.4);
    tone(o, t + 1.0, 2.5, 'sawtooth', 55, 40, 0.15, 0.4);
    tone(o, t + 3.4, 0.6, 'sine', 70, 35, 0.6, 0.01);
  }
  function crash(pos, intensity) {
    if (!ok()) return; const o = outNode(pos, 6, 90); if (!o) return; const t = ctx.currentTime;
    const g = Math.min(1, 0.2 + intensity * 0.06);
    noise(o, t, 0.5, 'lowpass', 1200, 0.8, g, 0.002);
    noise(o, t, 0.25, 'highpass', 3000, 0.8, g * 0.5, 0.002);
    tone(o, t, 0.3, 'triangle', 900 + Math.random() * 500, 400, g * 0.25);
  }
  function carDoor(pos) { if (!ok()) return; const o = outNode(pos, 3, 30); if (!o) return; const t = ctx.currentTime; noise(o, t, 0.15, 'lowpass', 900, 1, 0.5); tone(o, t, 0.12, 'sine', 110, 60, 0.4); }
  function explosionSmall(pos) { if (!ok()) return; const o = outNode(pos, 8, 120); if (!o) return; const t = ctx.currentTime; noise(o, t, 1.2, 'lowpass', 500, 0.7, 1, 0.005); tone(o, t, 0.8, 'sine', 80, 30, 0.8); }
  function radio(pos) {
    if (!ok()) return; const o = outNode(pos, 3, 35); if (!o) return; const t = ctx.currentTime;
    noise(o, t, 0.12, 'bandpass', 2200, 2, 0.2);
    for (let i = 0; i < 6; i++) tone(o, t + 0.12 + i * 0.07, 0.06, 'square', 500 + Math.random() * 400, 500, 0.03);
    noise(o, t + 0.6, 0.1, 'bandpass', 2200, 2, 0.15);
  }
  function stinger(win) {
    if (!ok()) return; const t = ctx.currentTime;
    const notes = win ? [523, 659, 784, 1047] : [220, 207, 196, 147];
    notes.forEach((f, i) => { tone(sfxBus, t + i * 0.16, 0.9, win ? 'triangle' : 'sawtooth', f, f, 0.12, 0.02); });
    tone(sfxBus, t, 1.8, 'sine', win ? 130 : 55, win ? 130 : 41, 0.3, 0.05);
  }

  // ---------------- continuous voices ----------------
  function startAmbience() {
    // distant city rumble + occasional wind
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g = ctx.createGain(); g.gain.value = 0.07;
    src.connect(f); f.connect(g); g.connect(ambBus); src.start();
    const src2 = ctx.createBufferSource(); src2.buffer = noiseBuf; src2.loop = true; src2.playbackRate.value = 0.5;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 700; f2.Q.value = 0.4;
    const g2 = ctx.createGain(); g2.gain.value = 0.015;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.012;
    lfo.connect(lg); lg.connect(g2.gain); lfo.start();
    src2.connect(f2); f2.connect(g2); g2.connect(ambBus); src2.start();
    ambience = { g, g2 };
    // tension pad (heist music bed) — volume driven by wanted level
    const pad = ctx.createGain(); pad.gain.value = 0; pad.connect(ambBus);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 600; lp.connect(pad);
    const oscs = [55, 82.4, 110.5, 164.8].map((fr, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = fr; o.detune.value = (i - 1.5) * 6;
      const og = ctx.createGain(); og.gain.value = i === 0 ? 0.5 : 0.18; o.connect(og); og.connect(lp); o.start(); return o;
    });
    const pulse = ctx.createOscillator(); pulse.frequency.value = 2; const pg = ctx.createGain(); pg.gain.value = 0;
    pulse.connect(pg); pg.connect(pad.gain); pulse.start();
    tension = { pad, lp, pulse, pg, oscs };
  }
  function setTension(level, t) {
    if (!ok() || !tension) return;
    const now = ctx.currentTime;
    const target = level <= 0 ? 0 : 0.025 + level * 0.012;
    tension.pad.gain.setTargetAtTime(target, now, 0.8);
    tension.pg.gain.setTargetAtTime(level > 0 ? target * 0.6 : 0, now, 0.8);
    tension.pulse.frequency.setTargetAtTime(1.5 + level * 0.5, now, 1);
    tension.lp.frequency.setTargetAtTime(400 + level * 220, now, 1);
  }

  function setSiren(intensity, pos) {
    if (!ok()) return;
    if (!siren) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 700;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 702;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.35;
      const lg = ctx.createGain(); lg.gain.value = 380;
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = 0;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.connect(f); o2.connect(f); f.connect(g);
      if (p) { g.connect(p); p.connect(sfxBus); } else g.connect(sfxBus);
      o.start(); o2.start(); lfo.start();
      siren = { g, p, lfo };
    }
    let gain = 0, pan = 0;
    if (intensity > 0 && pos) { const s = spatial(pos, 12, 220); gain = s.gain * 0.09 * intensity; pan = s.pan; }
    siren.g.gain.setTargetAtTime(gain, ctx.currentTime, 0.15);
    if (siren.p) siren.p.pan.setTargetAtTime(pan, ctx.currentTime, 0.1);
  }

  function setEngine(on, rpm, throttle, isPolice) {
    if (!ok()) return;
    if (!engine) {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      const o2 = ctx.createOscillator(); o2.type = 'square';
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500; f.Q.value = 2;
      const g = ctx.createGain(); g.gain.value = 0;
      const g2 = ctx.createGain(); g2.gain.value = 0.35;
      o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(sfxBus);
      o.start(); o2.start();
      engine = { o, o2, f, g };
    }
    const now = ctx.currentTime;
    const base = 38 + rpm * 120;
    engine.o.frequency.setTargetAtTime(base, now, 0.05);
    engine.o2.frequency.setTargetAtTime(base * 0.5, now, 0.05);
    engine.f.frequency.setTargetAtTime(300 + rpm * 900 + throttle * 500, now, 0.05);
    engine.g.gain.setTargetAtTime(on ? 0.05 + throttle * 0.06 : 0, now, 0.08);
  }
  function setHorn(on) {
    if (!ok()) return;
    if (!horn) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 415;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 330;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1800;
      const g = ctx.createGain(); g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g); g.connect(sfxBus); o.start(); o2.start();
      horn = { g };
    }
    horn.g.gain.setTargetAtTime(on ? 0.06 : 0, ctx.currentTime, 0.02);
  }
  function setAlarm(on, pos) {
    if (!ok()) return;
    if (!alarm) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 950;
      const gate = ctx.createGain(); gate.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 3.2;
      const lg = ctx.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(gate.gain);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 3;
      const g = ctx.createGain(); g.gain.value = 0;
      o.connect(gate); gate.connect(f); f.connect(g); g.connect(sfxBus); o.start(); lfo.start();
      alarm = { g };
    }
    let gain = 0;
    if (on && pos) gain = spatial(pos, 10, 120).gain * 0.07;
    alarm.g.gain.setTargetAtTime(gain, ctx.currentTime, 0.2);
  }
  function stopLoops() {
    if (!ok()) return;
    setSiren(0); setEngine(false, 0, 0); setHorn(false); setAlarm(false); setTension(0);
  }

  return {
    init, resume, suspendAll, setVolume, setListener,
    gunshot, dryFire, reload, shellDrop, impact, footstep, hurt, hitmarker, cash, pickup, beep, uiClick,
    door, slideDoor, vault, crash, carDoor, explosionSmall, radio, stinger,
    setSiren, setEngine, setHorn, setAlarm, setTension, stopLoops,
    get ready() { return ok(); }
  };
})();
