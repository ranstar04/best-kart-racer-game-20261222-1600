// audio.js — every sound is synthesized with WebAudio: engine hum that
// follows speed, countdown beeps, pickup chimes, boosts and the fanfare.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensureStarted() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // A sawtooth through a lowpass makes a cheerful little engine.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 520;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  setEngine(speedRatio, drifting) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const freq = 62 + speedRatio * 210 + (drifting ? 26 : 0);
    this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + speedRatio * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.045 + speedRatio * 0.05, t, 0.09);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  countdown(final) { this.tone(final ? 880 : 440, final ? 0.42 : 0.18, 'square', 0.12); }
  pickup() { this.tone(660, 0.1, 'triangle', 0.18); this.tone(990, 0.16, 'triangle', 0.18, null, 0.08); }
  boost() { this.tone(220, 0.45, 'sawtooth', 0.12, 880); }
  driftReady(tier) { this.tone(tier > 1 ? 1320 : 1040, 0.12, 'triangle', 0.14); }
  shield() { this.tone(520, 0.3, 'sine', 0.16, 780); }
  launch() { this.tone(900, 0.35, 'sawtooth', 0.1, 300); }
  spin() { this.tone(700, 0.5, 'square', 0.12, 140); }
  bump() { this.tone(120, 0.12, 'triangle', 0.2, 70); }
  lap() { this.tone(784, 0.14, 'triangle', 0.16); this.tone(1046, 0.2, 'triangle', 0.16, null, 0.12); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, 'triangle', 0.18, null, i * 0.16));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.engineGain) this.engineGain.gain.value = 0;
    return this.muted;
  }
}
