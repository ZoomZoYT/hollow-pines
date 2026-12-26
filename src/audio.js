// Procedural Web Audio API horror & gorilla locomotion sound engine
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.unlocked = false;

    this.windGain = null;
    this.mineGain = null;
    this.heartbeatTimer = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.72;
    this.master.connect(this.ctx.destination);

    // Pre-generate 2s white noise buffer
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this._startAmbience();
    this.unlocked = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.72, this.ctx.currentTime, 0.04);
    }
  }

  _startAmbience() {
    if (!this.ctx) return;

    // Forest eerie wind
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 2.6;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.14;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 140;
    lfo.connect(lfoGain).connect(windFilter.frequency);
    lfo.start();

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.08;
    windSrc.connect(windFilter).connect(this.windGain).connect(this.master);
    windSrc.start();

    // Deep subterranean mine drone
    const drone = this.ctx.createOscillator();
    drone.type = 'sawtooth';
    drone.frequency.value = 46;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 110;
    this.mineGain = this.ctx.createGain();
    this.mineGain.gain.value = 0.015;
    drone.connect(droneFilter).connect(this.mineGain).connect(this.master);
    drone.start();
  }

  updateAmbience(dt, inMine, inSafeHub, threatLevel) {
    if (!this.unlocked || !this.ctx) return;
    const now = this.ctx.currentTime;
    const targetWind = inSafeHub ? 0.035 : inMine ? 0.025 : 0.09 + threatLevel * 0.06;
    const targetMine = inMine ? 0.12 : 0.015 + threatLevel * 0.045;
    this.windGain.gain.setTargetAtTime(targetWind, now, 0.25);
    this.mineGain.gain.setTargetAtTime(targetMine, now, 0.25);

    // Dynamic heartbeat when The Hollow is near or chasing
    if (threatLevel > 0.12) {
      const interval = Math.max(0.32, 1.05 - threatLevel * 0.72);
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        this._playHeartbeat(Math.min(0.65, threatLevel * 0.65));
      }
    } else {
      this.heartbeatTimer = 0.2;
    }
  }

  _playHeartbeat(vol) {
    const t = this.ctx.currentTime;
    const beat = (offset, freq, amp) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + offset);
      osc.frequency.exponentialRampToValueAtTime(34, t + offset + 0.14);
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(amp, t + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.16);
      osc.connect(gain).connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.17);
    };
    beat(0, 68, vol);
    beat(0.18, 56, vol * 0.72);
  }

  // Gorilla Tag signature hand-slap sound tuned per surface
  playSlap(surface = 'grass', intensity = 0.7) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.55, 0.18 + intensity * 0.26);

    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const nGain = this.ctx.createGain();

    if (surface === 'wood') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165 + Math.random() * 35, t);
      osc.frequency.exponentialRampToValueAtTime(72, t + 0.09);
      filter.type = 'bandpass';
      filter.frequency.value = 680;
    } else if (surface === 'stone') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125 + Math.random() * 25, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      filter.type = 'highpass';
      filter.frequency.value = 1100;
    } else if (surface === 'metal') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(290 + Math.random() * 55, t);
      osc.frequency.exponentialRampToValueAtTime(118, t + 0.14);
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      filter.Q.value = 3.0;
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(98 + Math.random() * 18, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
      filter.type = 'lowpass';
      filter.frequency.value = 520;
    }

    oscGain.gain.setValueAtTime(vol * 0.65, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(oscGain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.13);

    nGain.gain.setValueAtTime(vol * 0.42, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    noise.connect(filter).connect(nGain).connect(this.master);
    noise.start(t);
    noise.stop(t + 0.08);
  }

  playJump() {
    this.playSlap('wood', 0.9);
  }

  playFlashlightClick(on) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1200 : 720, t);
    osc.frequency.exponentialRampToValueAtTime(on ? 1800 : 400, t + 0.035);
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playFusePickup(count) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const base = 360 + count * 52;
    [base, base * 1.25, base * 1.5].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + i * 0.06);
      g.gain.setValueAtTime(0.001, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.18, t + i * 0.06 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.06 + 0.28);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.06);
      osc.stop(t + i * 0.06 + 0.3);
    });
  }

  playGateUnlock() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [220, 277, 330, 440].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t + i * 0.14);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1000;
      g.gain.setValueAtTime(0.14, t + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 0.55);
      osc.connect(flt).connect(g).connect(this.master);
      osc.start(t + i * 0.14);
      osc.stop(t + i * 0.14 + 0.6);
    });
  }

  playMonsterStep(dist) {
    if (!this.unlocked || !this.ctx || this.muted || dist > 38) return;
    const vol = Math.max(0.02, (1 - dist / 38) * 0.42);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(76, t);
    osc.frequency.exponentialRampToValueAtTime(24, t + 0.18);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  playMonsterSpot() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(260, t);
    osc1.frequency.exponentialRampToValueAtTime(790, t + 0.18);
    osc1.frequency.exponentialRampToValueAtTime(140, t + 0.72);
    osc2.frequency.setValueAtTime(266, t);
    osc2.frequency.exponentialRampToValueAtTime(610, t + 0.22);
    osc2.frequency.exponentialRampToValueAtTime(98, t + 0.72);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 620;
    flt.Q.value = 1.6;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    osc1.connect(flt);
    osc2.connect(flt);
    flt.connect(g).connect(this.master);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.8);
    osc2.stop(t + 0.8);
  }

  playMonsterPatrolCall(dist) {
    if (!this.unlocked || !this.ctx || this.muted || dist > 55) return;
    const vol = Math.max(0.03, (1 - dist / 55) * 0.2);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(135, t + 0.9);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 460;
    flt.Q.value = 4;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    osc.connect(flt).connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 1.1);
  }

  playJumpScare() {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.55, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    noise.connect(nGain).connect(this.master);
    noise.start(t);
    noise.stop(t + 0.88);

    [110, 147, 523, 740].forEach((f) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.linearRampToValueAtTime(f * 0.52, t + 0.8);
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
      osc.connect(g).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.88);
    });
  }

  playKeyClick(pitch = 680) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.42, t + 0.045);
    g.gain.setValueAtTime(0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.06);
  }
}
