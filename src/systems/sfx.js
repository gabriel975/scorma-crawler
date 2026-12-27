// @ts-check
// Procedural sound effects via WebAudio: no audio files needed.
import { save } from './save.js';

class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.enabled = true;
    this.lastPlayed = {};
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.makeNoise();
    this.applyVolumeSettings();
  }

  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _readVolume(kind) {
    const s = /** @type {{ volumeMaster?: number, volumeMusic?: number, volumeSfx?: number }} */ (save.data?.settings || {});
    const master = typeof s.volumeMaster === 'number' ? s.volumeMaster : 1;
    const bus = kind === 'music'
      ? (typeof s.volumeMusic === 'number' ? s.volumeMusic : 1)
      : (typeof s.volumeSfx === 'number' ? s.volumeSfx : 1);
    return { master, bus };
  }

  volumeScale(kind = 'sfx') {
    const { master, bus } = this._readVolume(kind);
    return this.enabled ? master * bus : 0;
  }

  applyVolumeSettings() {
    if (!this.master) return;
    const { master } = this._readVolume('sfx');
  /** Master once; per-bus sliders on sfxBus/musicBus (notes do not multiply bus again). */
    this.master.gain.value = this.enabled ? master * 0.38 : 0;
    if (this.sfxBus) this.sfxBus.gain.value = this.enabled ? this._readVolume('sfx').bus : 0;
    if (this.musicBus) this.musicBus.gain.value = this.enabled ? this._readVolume('music').bus : 0;
  }

  setEnabled(on) {
    this.enabled = on;
    this.applyVolumeSettings();
  }

  /** Directional SFX at world coordinates (listener = player). */
  playAt(name, worldX, worldY, listenerX, listenerY, opts = {}) {
    const dx = worldX - listenerX;
    const dy = worldY - listenerY;
    const dist = Math.hypot(dx, dy);
    const maxDist = opts.maxDist ?? 420;
    const falloff = Math.max(0.06, 1 - dist / maxDist);
    const pan = Math.max(-1, Math.min(1, dx / 280));
    this.play(name, { ...opts, vol: (opts.vol ?? 1) * falloff, pan });
  }

  /** Directional SFX at a world point; listener is usually the local player. */
  playWorld(name, worldX, worldY, scene, opts = {}) {
    const me = scene?.me;
    if (me && typeof me.x === 'number' && typeof me.y === 'number' && !me.dead) {
      this.playAt(name, worldX, worldY, me.x, me.y, opts);
      return;
    }
    this.play(name, opts);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 1.0;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  gate(name, ms) {
    const now = performance.now();
    if (this.lastPlayed[name] && now - this.lastPlayed[name] < ms) return false;
    this.lastPlayed[name] = now;
    return true;
  }

  _connectOutput(node, pan = 0) {
    if (!this.sfxBus) return node.connect(this.master);
    if (Math.abs(pan) < 0.01) return node.connect(this.sfxBus);
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    node.connect(p);
    p.connect(this.sfxBus);
    return p;
  }

  /**
   * @param {{ type?: string, freq?: number, end?: number, dur?: number, vol?: number, delay?: number, curve?: string, pan?: number }} [opts]
   */
  tone({ type = 'square', freq = 440, end = freq, dur = 0.1, vol = 0.3, delay = 0, curve = 'exp', pan } = {}) {
    pan = pan ?? this._playPan ?? 0;
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = /** @type {OscillatorType} */ (type);
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + dur);
    else o.frequency.linearRampToValueAtTime(end, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    this._connectOutput(g, pan);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /**
   * @param {{ dur?: number, vol?: number, freq?: number, q?: number, type?: string, delay?: number, end?: number, pan?: number }} [opts]
   */
  noise({ dur = 0.2, vol = 0.3, freq = 1000, q = 1, type = 'lowpass', delay = 0, end, pan } = {}) {
    pan = pan ?? this._playPan ?? 0;
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = /** @type {BiquadFilterType} */ (type);
    f.frequency.setValueAtTime(freq, t);
    if (end) f.frequency.exponentialRampToValueAtTime(Math.max(40, end), t + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f);
    f.connect(g);
    this._connectOutput(g, pan);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name, opts = {}) {
    if (!this.ctx || !this.enabled) return;
    this._playPan = opts.pan ?? 0;
    const v = (opts.vol ?? 1);
    switch (name) {
      case 'pistol':
        if (!this.gate(name, 40)) return;
        this.noise({ dur: 0.07, vol: 0.28 * v, freq: 2600, end: 500 });
        this.tone({ type: 'square', freq: 600, end: 150, dur: 0.06, vol: 0.14 * v });
        break;
      case 'pistol_sup':
        if (!this.gate(name, 40)) return;
        this.noise({ dur: 0.06, vol: 0.12 * v, freq: 900, end: 300 });
        break;
      case 'rifle':
        if (!this.gate(name, 50)) return;
        this.noise({ dur: 0.1, vol: 0.32 * v, freq: 2000, end: 300 });
        this.tone({ type: 'sawtooth', freq: 420, end: 90, dur: 0.09, vol: 0.16 * v });
        break;
      case 'shotgun':
        if (!this.gate(name, 80)) return;
        this.noise({ dur: 0.22, vol: 0.45 * v, freq: 1500, end: 120 });
        this.tone({ type: 'sawtooth', freq: 220, end: 40, dur: 0.18, vol: 0.25 * v });
        break;
      case 'flame':
        if (!this.gate(name, 90)) return;
        this.noise({ dur: 0.2, vol: 0.12 * v, freq: 900, q: 0.6 });
        break;
      case 'launcher':
        this.tone({ type: 'triangle', freq: 300, end: 120, dur: 0.18, vol: 0.25 * v });
        this.noise({ dur: 0.15, vol: 0.2 * v, freq: 800, end: 200 });
        break;
      case 'cast_charge':
        this.tone({ type: 'sine', freq: 220, end: 880, dur: 0.3, vol: 0.1 * v, curve: 'lin' });
        break;
      case 'lightning':
        if (!this.gate(name, 60)) return;
        this.noise({ dur: 0.18, vol: 0.3 * v, freq: 3000, end: 800, type: 'highpass' });
        this.tone({ type: 'sawtooth', freq: 1800, end: 200, dur: 0.14, vol: 0.14 * v });
        break;
      case 'fire':
        if (!this.gate(name, 80)) return;
        this.noise({ dur: 0.3, vol: 0.22 * v, freq: 700, end: 200, q: 0.8 });
        break;
      case 'ice':
        if (!this.gate(name, 60)) return;
        this.tone({ type: 'triangle', freq: 1400, end: 2200, dur: 0.12, vol: 0.14 * v, curve: 'lin' });
        this.noise({ dur: 0.1, vol: 0.1 * v, freq: 4000, type: 'highpass' });
        break;
      case 'shatter':
        this.noise({ dur: 0.25, vol: 0.3 * v, freq: 5000, end: 1500, type: 'bandpass', q: 1.5 });
        [2200, 2900, 3600].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f * 0.6, dur: 0.1, vol: 0.1 * v, delay: i * 0.03 }));
        break;
      case 'void':
        if (!this.gate(name, 60)) return;
        this.tone({ type: 'sine', freq: 90, end: 40, dur: 0.35, vol: 0.3 * v });
        this.tone({ type: 'sawtooth', freq: 600, end: 100, dur: 0.2, vol: 0.08 * v });
        break;
      case 'earth':
        this.noise({ dur: 0.35, vol: 0.35 * v, freq: 300, end: 60 });
        this.tone({ type: 'triangle', freq: 80, end: 40, dur: 0.3, vol: 0.3 * v });
        break;
      case 'nature':
        [330, 440, 550].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f * 1.2, dur: 0.18, vol: 0.1 * v, delay: i * 0.05, curve: 'lin' }));
        break;
      case 'blink':
        this.tone({ type: 'sine', freq: 1200, end: 300, dur: 0.15, vol: 0.18 * v });
        this.noise({ dur: 0.12, vol: 0.1 * v, freq: 3000, end: 600, type: 'bandpass', q: 3 });
        break;
      case 'melee':
        if (!this.gate(name, 60)) return;
        this.noise({ dur: 0.1, vol: 0.2 * v, freq: 1200, end: 300, type: 'bandpass', q: 1.2 });
        break;
      case 'melee_hit':
        if (!this.gate(name, 40)) return;
        this.tone({ type: 'square', freq: 160, end: 60, dur: 0.08, vol: 0.2 * v });
        this.noise({ dur: 0.08, vol: 0.25 * v, freq: 800, end: 200 });
        break;
      case 'eshoot':
        if (!this.gate(name, 50)) return;
        this.noise({ dur: 0.07, vol: 0.14 * v, freq: 1600, end: 500 });
        this.tone({ type: 'square', freq: 330, end: 120, dur: 0.06, vol: 0.08 * v });
        break;
      case 'hit':
        if (!this.gate(name, 25)) return;
        this.tone({ type: 'square', freq: 220, end: 90, dur: 0.05, vol: 0.14 * v });
        break;
      case 'hit_crit':
        if (!this.gate(name, 30)) return;
        this.tone({ type: 'square', freq: 520, end: 880, dur: 0.07, vol: 0.16 * v, curve: 'lin' });
        this.noise({ dur: 0.05, vol: 0.1 * v, freq: 2400, end: 900, type: 'highpass' });
        break;
      case 'hit_kill':
        if (!this.gate(name, 40)) return;
        this.tone({ type: 'triangle', freq: 330, end: 120, dur: 0.12, vol: 0.18 * v });
        this.tone({ type: 'square', freq: 660, end: 990, dur: 0.08, vol: 0.12 * v, delay: 0.04 });
        break;
      case 'hit_armor':
        if (!this.gate(name, 25)) return;
        this.tone({ type: 'triangle', freq: 900, end: 500, dur: 0.05, vol: 0.12 * v });
        this.tone({ type: 'square', freq: 420, end: 280, dur: 0.04, vol: 0.1 * v });
        break;
      case 'hurt':
        this.tone({ type: 'sawtooth', freq: 180, end: 50, dur: 0.25, vol: 0.3 * v });
        this.noise({ dur: 0.2, vol: 0.2 * v, freq: 600 });
        break;
      case 'shield_hit':
        if (!this.gate(name, 40)) return;
        this.tone({ type: 'sine', freq: 700, end: 350, dur: 0.1, vol: 0.18 * v });
        break;
      case 'shield_break':
        this.noise({ dur: 0.3, vol: 0.3 * v, freq: 4000, end: 800, type: 'highpass' });
        this.tone({ type: 'sine', freq: 500, end: 120, dur: 0.3, vol: 0.2 * v });
        break;
      case 'explode':
        if (!this.gate(name, 60)) return;
        this.noise({ dur: 0.5, vol: 0.5 * v, freq: 700, end: 60 });
        this.tone({ type: 'triangle', freq: 90, end: 30, dur: 0.4, vol: 0.4 * v });
        break;
      case 'pickup':
        this.tone({ type: 'square', freq: 660, end: 990, dur: 0.08, vol: 0.12 * v, curve: 'lin' });
        this.tone({ type: 'square', freq: 990, end: 1320, dur: 0.1, vol: 0.1 * v, delay: 0.07, curve: 'lin' });
        break;
      case 'coin':
        this.tone({ type: 'square', freq: 1046, end: 1046, dur: 0.05, vol: 0.12 * v });
        this.tone({ type: 'square', freq: 1568, end: 1568, dur: 0.12, vol: 0.12 * v, delay: 0.05 });
        break;
      case 'heal':
        [523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f, dur: 0.12, vol: 0.18 * v, delay: i * 0.07 }));
        break;
      case 'cell':
        [392, 784, 1176].forEach((f, i) => this.tone({ type: 'sine', freq: f, end: f * 1.1, dur: 0.14, vol: 0.14 * v, delay: i * 0.05 }));
        break;
      case 'item':
        [392, 523, 659, 784, 1046].forEach((f, i) => this.tone({ type: 'square', freq: f, end: f, dur: 0.16, vol: 0.14 * v, delay: i * 0.08 }));
        break;
      case 'door':
        this.noise({ dur: 0.25, vol: 0.3 * v, freq: 300, end: 80 });
        this.tone({ type: 'triangle', freq: 120, end: 60, dur: 0.2, vol: 0.2 * v });
        break;
      case 'lock':
        this.tone({ type: 'square', freq: 140, end: 70, dur: 0.18, vol: 0.25 * v });
        this.noise({ dur: 0.12, vol: 0.25 * v, freq: 400 });
        break;
      case 'chest':
        this.noise({ dur: 0.15, vol: 0.2 * v, freq: 500, end: 150 });
        [523, 784].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f, dur: 0.12, vol: 0.12 * v, delay: 0.1 + i * 0.08 }));
        break;
      case 'breach':
        if (!this.gate(name, 200)) return;
        this.noise({ dur: 0.3, vol: 0.4 * v, freq: 900, end: 100 });
        this.tone({ type: 'square', freq: 110, end: 50, dur: 0.2, vol: 0.25 * v });
        break;
      case 'collapse':
        this.noise({ dur: 0.9, vol: 0.5 * v, freq: 500, end: 40 });
        this.tone({ type: 'triangle', freq: 70, end: 25, dur: 0.8, vol: 0.4 * v });
        break;
      case 'roar':
        this.tone({ type: 'sawtooth', freq: 60, end: 140, dur: 0.6, vol: 0.4 * v, curve: 'lin' });
        this.tone({ type: 'sawtooth', freq: 90, end: 50, dur: 0.9, vol: 0.3 * v, delay: 0.3 });
        this.noise({ dur: 0.8, vol: 0.25 * v, freq: 300, end: 100 });
        break;
      case 'death':
        this.tone({ type: 'sawtooth', freq: 300, end: 40, dur: 0.9, vol: 0.35 * v });
        this.noise({ dur: 0.7, vol: 0.3 * v, freq: 800, end: 100 });
        break;
      case 'dodge':
        this.noise({ dur: 0.16, vol: 0.22 * v, freq: 400, end: 2500, type: 'bandpass', q: 2 });
        break;
      case 'step':
        if (!this.gate(name, 200)) return;
        this.noise({ dur: 0.05, vol: 0.06 * v, freq: 500, end: 150 });
        break;
      case 'reload':
        this.tone({ type: 'square', freq: 400, end: 300, dur: 0.05, vol: 0.1 * v });
        this.tone({ type: 'square', freq: 500, end: 700, dur: 0.06, vol: 0.1 * v, delay: 0.18 });
        break;
      case 'empty':
        this.tone({ type: 'square', freq: 500, end: 500, dur: 0.03, vol: 0.08 * v });
        break;
      case 'alert':
        this.tone({ type: 'square', freq: 880, end: 1100, dur: 0.1, vol: 0.12 * v, curve: 'lin' });
        break;
      case 'extract_tick':
        this.tone({ type: 'sine', freq: 880, end: 880, dur: 0.06, vol: 0.1 * v });
        break;
      case 'extract':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f, dur: 0.22, vol: 0.2 * v, delay: i * 0.1 }));
        break;
      case 'portal':
        this.tone({ type: 'sine', freq: 200, end: 1600, dur: 0.6, vol: 0.15 * v, curve: 'lin' });
        this.noise({ dur: 0.5, vol: 0.1 * v, freq: 2000, end: 6000, type: 'bandpass', q: 2 });
        break;
      case 'siren':
        this.tone({ type: 'sawtooth', freq: 300, end: 600, dur: 0.5, vol: 0.12 * v, curve: 'lin' });
        this.tone({ type: 'sawtooth', freq: 600, end: 300, dur: 0.5, vol: 0.12 * v, delay: 0.5, curve: 'lin' });
        break;
      case 'generator':
        this.noise({ dur: 0.6, vol: 0.25 * v, freq: 200, end: 900 });
        this.tone({ type: 'sawtooth', freq: 50, end: 120, dur: 0.7, vol: 0.2 * v, curve: 'lin' });
        break;
      case 'levelup':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone({ type: 'square', freq: f, end: f, dur: 0.18, vol: 0.16 * v, delay: i * 0.08 }));
        break;
      case 'codex':
        [784, 1046, 1568].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f, dur: 0.15, vol: 0.14 * v, delay: i * 0.08 }));
        break;
      case 'ui':
        this.tone({ type: 'square', freq: 880, end: 880, dur: 0.04, vol: 0.08 * v });
        break;
      case 'select':
        this.tone({ type: 'square', freq: 660, end: 660, dur: 0.06, vol: 0.1 * v });
        this.tone({ type: 'square', freq: 1320, end: 1320, dur: 0.1, vol: 0.1 * v, delay: 0.06 });
        break;
      case 'deny':
        this.tone({ type: 'square', freq: 200, end: 150, dur: 0.15, vol: 0.15 * v });
        break;
      case 'buy':
        [784, 1046, 1318].forEach((f, i) => this.tone({ type: 'square', freq: f, end: f, dur: 0.1, vol: 0.14 * v, delay: i * 0.06 }));
        break;
      case 'craft':
        this.noise({ dur: 0.1, vol: 0.2 * v, freq: 2000, end: 500 });
        [659, 880, 1318].forEach((f, i) => this.tone({ type: 'triangle', freq: f, end: f, dur: 0.12, vol: 0.14 * v, delay: 0.1 + i * 0.07 }));
        break;
      case 'miasma':
        if (!this.gate(name, 900)) return;
        this.noise({ dur: 0.8, vol: 0.08 * v, freq: 300, end: 150, q: 0.5 });
        break;
      case 'revive':
        [392, 523, 659, 784].forEach((f, i) => this.tone({ type: 'sine', freq: f, end: f, dur: 0.2, vol: 0.16 * v, delay: i * 0.1 }));
        break;
      case 'descend':
        this.tone({ type: 'triangle', freq: 180, end: 90, dur: 0.35, vol: 0.16 * v });
        this.noise({ dur: 0.25, vol: 0.12 * v, freq: 400, end: 1200, type: 'bandpass', q: 1.2 });
        break;
      default:
        break;
    }
  }
}

export const sfx = new Sfx();
