// Pure Web Audio winter celesta & crystalline chime synthesizer (no external files)
export class WinterAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    this.noteIdx = 0;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.32;
    this.master.connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.04);
    }
  }

  toggleMute() {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  bell(freq, delay = 0, duration = 1.6, gainPeak = 0.22) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, t0);
    osc2.frequency.setValueAtTime(freq * 2.003, t0);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.16;

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.master);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + duration + 0.05);
    osc2.stop(t0 + duration + 0.05);
  }

  playBloom() {
    // Rising crystalline arpeggio as snowflakes lift off the card
    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
    chord.forEach((f, i) => this.bell(f, i * 0.14, 2.2, 0.16));
  }

  playChime(seed = null) {
    const idx = seed != null ? Math.abs(seed) % this.notes.length : this.noteIdx++ % this.notes.length;
    const base = this.notes[idx];
    this.bell(base, 0, 1.5, 0.2);
    this.bell(base * 1.5, 0.07, 1.2, 0.09);
  }

  playFlurry() {
    const cascade = [1567.98, 1318.51, 1174.66, 1046.5, 880.0, 1174.66, 1567.98];
    cascade.forEach((f, i) => this.bell(f, i * 0.055, 1.1, 0.11));
  }

  playFireworkBurst() {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;

    // Soft distant celebratory pop + sparkling high shimmer
    const bufSize = Math.floor(this.ctx.sampleRate * 0.55);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      const env = Math.exp(-i / (this.ctx.sampleRate * 0.14));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, t0);
    filter.frequency.exponentialRampToValueAtTime(320, t0 + 0.45);
    filter.Q.value = 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.24, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.52);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    noise.start(t0);

    // Shimmering champagne bell glints trailing the burst
    [1318.51, 1567.98, 2093.0].forEach((f, i) => this.bell(f, 0.06 + i * 0.065, 0.85, 0.055));
  }

  playMeltSpark() {
    // Delicate crystalline water-drop & warm sparkle chime when melting frost with your finger
    const freqs = [1174.66, 1318.51, 1567.98, 1760.0, 2093.0];
    const f = freqs[Math.floor(Math.random() * freqs.length)];
    this.bell(f, 0, 0.55, 0.08);
  }

  dispose() {
    try {
      this.ctx?.close();
    } catch {}
    this.ctx = null;
    this.master = null;
  }
}
