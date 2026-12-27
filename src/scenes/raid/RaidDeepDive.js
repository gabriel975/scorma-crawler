// @ts-check
import { randomSeed } from '../../systems/rng.js';
import { app } from '../../app.js';
import { sfx } from '../../systems/sfx.js';
import { h, btn, modal, toast } from '../../ui/dom.js';
import {
  buildDeepDiveRaidSetup, canDescendFurther, estimateDeepHaul, isDeepDiveUnlocked,
} from '../../data/deepDive.js';
import { bossChanceWithTier, baseBossChance } from '../../data/raidModifiers.js';
import { save } from '../../systems/save.js';
import { Inventory } from '../../systems/inventory.js';

/** Deep-dive chain: extract vs descend, carry state across depth restarts. */
export const RaidDeepDive = {
  initDeepDiveFromCfg() {
    const dd = this.cfg?.deepDive;
    if (!dd?.active) {
      this.deepDive = null;
      return;
    }
    this.deepDive = {
      active: true,
      depth: dd.depth || 1,
      chainRewardMul: dd.chainRewardMul || 1,
      baseSeed: dd.baseSeed ?? this.seed,
      accKills: dd.accKills || 0,
      accCredits: dd.accCredits || 0,
    };
  },

  deepHaulCredits() {
    const me = this.me;
    if (!me) return 0;
    return estimateDeepHaul(me.inv, me.credits);
  },

  /** @param {string} type */
  offerDeepDiveExtract(type) {
    if (!this.deepDive?.active || this.me?.dead || this.me?.extracted) return;
    if (this.net && !this.isAuthority) {
      toast('Waiting for host to choose Extract or Descend…');
      return;
    }
    const canDescend = canDescendFurther(this.deepDive.depth);
    const body = h('div.col',
      h('p', `Depth ${this.deepDive.depth} · Haul ~${this.deepHaulCredits()} credits`),
      h('p.small.muted', canDescend
        ? 'Extract to bank everything now, or descend for a harder floor and a higher reward multiplier.'
        : 'Maximum depth reached — extract to bank your haul.'),
    );
    const buttons = [
      ['Extract & Bank', () => {
        this.extractLocal(type);
      }, 'primary'],
    ];
    if (canDescend) {
      buttons.push(['Descend Deeper', () => this.beginDeepDescent(), 'danger']);
    }
    buttons.push(['Cancel', () => {}, 'ghost']);
    modal('Deep Dive Exit', [body], buttons);
  },

  serializeDeepCarry() {
    const out = {};
    const pack = (p) => ({
      inv: p.inv.serialize(),
      credits: p.credits || 0,
      kills: p.kills || 0,
      xp: p.xp || 0,
      hp: p.hp,
    });
    if (this.me) out[this.myId] = pack(this.me);
    return out;
  },

  beginDeepDescent() {
    if (!this.deepDive?.active || !canDescendFurther(this.deepDive.depth)) return;
    if (this.net && !this.isAuthority) return;
    const nextDepth = this.deepDive.depth + 1;
    const carry = this.serializeDeepCarry();
    const accKills = (this.deepDive.accKills || 0) + (this.me?.kills || 0);
    const accCredits = (this.deepDive.accCredits || 0) + (this.me?.credits || 0);
    const seed = randomSeed();
    const built = buildDeepDiveRaidSetup({
      biomeId: this.biome.id,
      depth: nextDepth,
      seed,
      raidTiers: save.data.raidTiers,
    });
    const hasBoss = Math.random() < bossChanceWithTier(baseBossChance(this.biome.id), built.mods);
    const nextCfg = {
      ...this.cfg,
      seed,
      hasBoss,
      tier: built.setup.tier,
      mutators: built.setup.mutators,
      deepDiveCarry: carry,
      deepDive: {
        active: true,
        depth: nextDepth,
        chainRewardMul: built.chainRewardMul,
        baseSeed: this.deepDive.baseSeed,
        accKills,
        accCredits,
      },
    };
    sfx.play('portal');
    if (this.net) {
      this.net.broadcast({
        t: 'deepDescend',
        seed,
        hasBoss,
        tier: built.setup.tier,
        mutators: built.setup.mutators,
        deepDive: nextCfg.deepDive,
        carry,
      });
    }
    this.restartRaidWithCfg(nextCfg);
  },

  /** @param {any} m */
  applyDeepDescendNet(m) {
    if (!m || this.finished) return;
    // Each client keeps their own raid inventory; host message only carries shared seed/mods.
    const localCarry = this.serializeDeepCarry();
    const nextCfg = {
      ...this.cfg,
      seed: m.seed,
      hasBoss: m.hasBoss,
      tier: m.tier,
      mutators: m.mutators,
      deepDive: m.deepDive,
      deepDiveCarry: { ...localCarry, ...(m.carry || {}) },
    };
    this.restartRaidWithCfg(nextCfg);
  },

  restartRaidWithCfg(nextCfg) {
    this.finished = true;
    this.shutdownRaid();
    this.scene.stop();
    app.startRaid(nextCfg);
  },

  applyDeepCarryToPlayer() {
    const carry = this.cfg?.deepDiveCarry?.[this.myId];
    if (!carry || !this.me) return;
    this.me.inv = new Inventory(carry.inv, {
      slots: this.me.stats.slots,
      weight: this.me.stats.weight,
      ammoWeight: this.me.stats.ammoWeight,
    });
    this.me.credits = carry.credits || 0;
    this.me.kills = carry.kills || 0;
    this.me.xp = carry.xp || 0;
    if (typeof carry.hp === 'number' && carry.hp > 0) this.me.hp = Math.min(carry.hp, this.me.stats.hp);
    this.me.onEquipChanged?.();
  },
};