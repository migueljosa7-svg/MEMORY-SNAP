class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => { });
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, duration, type = 'sine', gainPeak = 0.14) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  flip() {
    this._tone(320, 560, 0.11, 'triangle', 0.12);
  }

  match() {
    this._tone(440, 660, 0.14, 'sine', 0.14);
    setTimeout(() => this._tone(660, 880, 0.18, 'sine', 0.14), 80);
  }

  damage() {
    this._tone(190, 75, 0.24, 'sawtooth', 0.16);
  }

  snapCut() {
    this._tone(520, 65, 0.45, 'sawtooth', 0.22);
    setTimeout(() => this._tone(120, 38, 0.5, 'square', 0.18), 60);
  }

  win() {
    this._tone(523.25, 659.25, 0.16, 'triangle', 0.14);
    setTimeout(() => this._tone(659.25, 783.99, 0.16, 'triangle', 0.14), 110);
    setTimeout(() => this._tone(783.99, 1046.5, 0.28, 'triangle', 0.16), 220);
  }
}

window.soundEngine = new SoundEngine();