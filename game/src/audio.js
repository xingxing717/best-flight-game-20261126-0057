// Procedural engine sound: a sawtooth hum whose pitch follows the throttle and
// a looped noise buffer for wind. No audio files, no network — all WebAudio.
export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.osc = null;
    this.osc2 = null;
    this.wind = null;
    this.windGain = null;
    this.muted = false;
    this.started = false;
  }

  ensure() {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.14;
      this.master.connect(this.ctx.destination);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.connect(this.master);
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'sawtooth';
      this.osc.frequency.value = 52;
      this.osc.connect(filter);
      this.osc.start();
      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'square';
      this.osc2.frequency.value = 26;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.osc2.connect(g2);
      g2.connect(filter);
      this.osc2.start();
      // Wind: two seconds of white noise, looped.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.wind = this.ctx.createBufferSource();
      this.wind.buffer = buf;
      this.wind.loop = true;
      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 800;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      this.wind.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      this.wind.start();
      this.started = true;
    } catch {
      // Audio is garnish; a game that cannot make sound still flies.
      this.started = false;
    }
  }

  setState(speed01, throttle) {
    if (!this.started || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.osc.frequency.setTargetAtTime(46 + throttle * 68 + speed01 * 22, t, 0.1);
    this.osc2.frequency.setTargetAtTime(23 + throttle * 34, t, 0.1);
    this.windGain.gain.setTargetAtTime(speed01 * speed01 * 0.5, t, 0.2);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.14, this.ctx.currentTime, 0.05);
    }
  }
}
