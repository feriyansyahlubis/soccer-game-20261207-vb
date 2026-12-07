// Derby Kampung — audio.js
// Synthesised sound effects with plain WebAudio (no audio files, no network).
// Whistle, kick thump, bounce tick, crowd cheer and a goal horn. One job: sound.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.cheerGain = null;
  }

  // Must be called from a user gesture at least once.
  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, vol, lowpass) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  kick(power = 0.5) {
    this._tone(140 + power * 60, 0.09, 'sine', 0.35 + power * 0.3, 55);
    this._noise(0.05, 0.12, 900);
  }

  bounce() {
    this._tone(220, 0.05, 'triangle', 0.12, 140);
  }

  whistle(long = false) {
    const d = long ? 0.55 : 0.22;
    this._tone(2350, d, 'square', 0.1);
    this._tone(2480, d, 'square', 0.07);
    if (long) {
      setTimeout(() => this._tone(2350, 0.4, 'square', 0.1), 650);
      setTimeout(() => this._tone(2480, 0.4, 'square', 0.07), 650);
    }
  }

  goalHorn() {
    this._tone(392, 0.5, 'sawtooth', 0.16, 392);
    this._tone(523, 0.5, 'sawtooth', 0.14, 523);
    this._tone(659, 0.7, 'sawtooth', 0.12, 659);
    this.cheer(1.6);
  }

  cheer(dur = 1.2) {
    this._noise(dur, 0.28, 1400);
    this._noise(dur * 0.7, 0.16, 3200);
  }

  click() {
    this._tone(660, 0.05, 'sine', 0.12);
  }
}
