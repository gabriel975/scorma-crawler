// @ts-check
// Procedural raid music & ambience — no audio files.
import { sfx } from './sfx.js';
import { save } from './save.js';

const BIOME_PROFILES = {
  foundry: { base: 48, mod: 6, color: 'sawtooth', lfo: 0.4 },
  conservatory: { base: 220, mod: 12, color: 'sine', lfo: 0.15 },
  catacombs: { base: 72, mod: 4, color: 'triangle', lfo: 0.25 },
  observatory: { base: 110, mod: 8, color: 'sine', lfo: 0.35 },
};

class Music {
  constructor() {
    this.enabled = true;
    this.biome = null;
    this.bossPhase = 0;
    this.extracting = false;
    this._nodes = null;
    this._tick = 0;
    this._timer = null;
  }

  _ensureCtx() {
    sfx.init();
    return sfx.ctx;
  }

  _vol() {
    const s = /** @type {{ volumeMaster?: number, volumeMusic?: number }} */ (save.data?.settings || {});
    const master = typeof s.volumeMaster === 'number' ? s.volumeMaster : 1;
    const music = typeof s.volumeMusic === 'number' ? s.volumeMusic : 1;
    return (this.enabled ? 1 : 0) * master * music;
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
    if (this._nodes) {
      try {
        const { osc, gain, noise, ng } = this._nodes;
        gain?.gain?.setTargetAtTime?.(0, this._ensureCtx()?.currentTime || 0, 0.08);
        setTimeout(() => {
          osc?.stop?.();
          noise?.stop?.();
          try { osc?.disconnect?.(); noise?.disconnect?.(); gain?.disconnect?.(); ng?.disconnect?.(); } catch { /* ignore */ }
        }, 120);
      } catch { /* ignore */ }
      this._nodes = null;
    }
    this.biome = null;
    this.bossPhase = 0;
    this.extracting = false;
    this._tick = 0;
  }

  setVolumes() {
    if (!this._nodes?.gain) return;
    const v = this._vol() * (this.extracting ? 1.08 : 1);
    this._nodes.gain.gain.setTargetAtTime(Math.min(0.22, v * 0.18), this._ensureCtx().currentTime, 0.05);
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) this.stop();
    else if (this.biome) this.startBiome(this.biome);
    else this.setVolumes();
  }

  startBiome(biomeId) {
    const id = biomeId || 'foundry';
    if (this.biome === id && this._nodes) {
      this.setVolumes();
      return;
    }
    this.stop();
    this.biome = id;
    const ctx = this._ensureCtx();
    if (!ctx || !this.enabled) return;
    const prof = BIOME_PROFILES[id] || BIOME_PROFILES.foundry;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const noise = ctx.createBufferSource();
    const ng = ctx.createGain();
    const filt = ctx.createBiquadFilter();
    noise.buffer = sfx.noiseBuffer || ctx.createBuffer(1, 1, ctx.sampleRate);
    noise.loop = true;
    filt.type = 'lowpass';
    filt.frequency.value = id === 'conservatory' ? 1800 : 900;

    osc.type = /** @type {OscillatorType} */ (prof.color);
    osc.frequency.value = prof.base;
    gain.gain.value = 0;
    ng.gain.value = 0.04;

    osc.connect(gain);
    noise.connect(filt);
    filt.connect(ng);
    ng.connect(gain);
    gain.connect(sfx.musicBus || sfx.master);
    osc.start();
    noise.start();

    this._nodes = { osc, gain, noise, ng, filt, prof };
    this.setVolumes();
    this.setBossPhase(0);

    if (this._timer) clearInterval(this._timer);
    this._timer = setInterval(() => this._pulse(), 900);
  }

  _pulse() {
    if (!this._nodes || !this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    this._tick += 1;
    const { osc, prof, ng } = this._nodes;
    const t = ctx.currentTime;
    const biome = this.biome;
    osc.frequency.setTargetAtTime(prof.base + Math.sin(this._tick * prof.lfo) * prof.mod, t, 0.2);
    if (biome === 'foundry' && this._tick % 5 === 0) {
      ng.gain.setTargetAtTime(0.06, t, 0.01);
      ng.gain.setTargetAtTime(0.035, t + 0.08, 0.1);
    }
    if (biome === 'conservatory' && this._tick % 4 === 0) {
      ng.gain.setTargetAtTime(0.05, t, 0.02);
      ng.gain.setTargetAtTime(0.03, t + 0.12, 0.08);
    }
    if (biome === 'catacombs' && this._tick % 4 === 0) {
      sfx.play('miasma', { vol: 0.05 });
    }
    if (biome === 'observatory') {
      osc.frequency.setTargetAtTime(prof.base + this._tick % 7, t, 0.15);
    }
    this.setBossPhase(this.bossPhase);
  }

  setBossPhase(phase) {
    this.bossPhase = phase | 0;
    if (!this._nodes?.osc) return;
    const ctx = this._ensureCtx();
    const t = ctx.currentTime;
    const boost = this.bossPhase >= 3 ? 1.35 : this.bossPhase >= 2 ? 1.2 : this.bossPhase >= 1 ? 1.08 : 1;
    this._nodes.osc.frequency.setTargetAtTime((this._nodes.prof.base + 20 * this.bossPhase) * boost, t, 0.12);
    this.setVolumes();
  }

  setExtracting(on) {
    this.extracting = !!on;
    this.setVolumes();
  }
}

export const music = new Music();