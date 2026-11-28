// A small synthesised soundscape: wind, a fire that answers the braziers, and three blunt cues.
// No files, no network; the context starts on the first click because browsers demand it.

export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.wind = null;
    this.fire = null;
    this.enabled = true;
  }

  start() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      this.enabled = false;
      return;
    }
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.wind = this.loopNoise(0.055, 260);
    this.fire = this.loopNoise(0.03, 900);
  }

  loopNoise(gain, cutoff) {
    const ctx = this.ctx;
    const frames = Math.floor(ctx.sampleRate * 3);
    const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06;
      data[i] = last * 6;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.value = gain;
    source.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    source.start();
    return { source, gain: g, filter };
  }

  setAmbience(night, blizzard, fireCount, heat) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.wind.gain.gain.setTargetAtTime(0.035 + night * 0.05 + blizzard * 0.12, now, 0.4);
    this.wind.filter.frequency.setTargetAtTime(220 + blizzard * 500, now, 0.6);
    this.fire.gain.gain.setTargetAtTime(Math.min(0.11, 0.02 + fireCount * 0.03 + heat * 0.03), now, 0.3);
  }

  blip(freq, length, type = 'square', gain = 0.06) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.6), now + length);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + length + 0.02);
  }

  dig(hard) {
    this.blip(180 - hard * 40, 0.09, 'triangle', 0.05);
  }

  place() {
    this.blip(240, 0.07, 'sine', 0.05);
  }

  feed() {
    this.blip(520, 0.16, 'sine', 0.045);
  }

  freeze() {
    this.blip(90, 0.7, 'sawtooth', 0.07);
  }

  win() {
    if (!this.ctx) return;
    [392, 523, 659].forEach((f, i) => {
      setTimeout(() => this.blip(f, 0.5, 'sine', 0.05), i * 160);
    });
  }
}
