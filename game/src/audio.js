// Lantern Labyrinth — synthesised sound. No audio files: every chime, step
// and fanfare is a few oscillators shaped in code, so the game plays
// offline from static files exactly as it ships.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Browsers only allow audio after a gesture; call this from input. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, { type = 'sine', dur = 0.18, gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  click() { this.tone(660, { type: 'triangle', dur: 0.07, gain: 0.08 }); }
  step(alt) { this.tone(alt ? 150 : 128, { type: 'triangle', dur: 0.06, gain: 0.035 }); }
  bump() { this.tone(92, { type: 'sine', dur: 0.1, gain: 0.09, slide: -30 }); }
  ember(n) {
    const base = 740 + Math.min(n, 12) * 45;
    this.tone(base, { type: 'sine', dur: 0.22, gain: 0.13 });
    this.tone(base * 1.5, { type: 'sine', dur: 0.3, gain: 0.07, delay: 0.05 });
  }
  key() {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.tone(f, { type: 'triangle', dur: 0.34, gain: 0.12, delay: i * 0.09 }));
  }
  unlockPortal() {
    this.tone(196, { type: 'sawtooth', dur: 0.7, gain: 0.05, slide: 392 });
    [392, 587, 880].forEach((f, i) =>
      this.tone(f, { type: 'sine', dur: 0.6, gain: 0.09, delay: 0.12 + i * 0.1 }));
  }
  wisp() { this.tone(1180, { type: 'sine', dur: 0.42, gain: 0.1, slide: -720 }); }
  locked() { this.tone(220, { type: 'square', dur: 0.12, gain: 0.045 }); this.tone(185, { type: 'square', dur: 0.16, gain: 0.045, delay: 0.11 }); }
  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, { type: 'triangle', dur: 0.5, gain: 0.13, delay: i * 0.13 }));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
