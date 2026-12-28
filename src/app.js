// Screen flow: Title -> Lobby (top nav tabs) -> Raid -> Result -> Lobby.
import { save } from './systems/save.js';
import { closeAllUi } from './ui/dom.js';
import { showMenu } from './ui/menu.js';
import { showStash, detachStash } from './ui/stash.js';
import { showLobby } from './ui/lobby.js';
import { showResult } from './ui/result.js';
import { clearNet } from './net/net.js';
import { randomSeed } from './systems/rng.js';
import { BIOMES, getBiome } from './data/biomes.js';
import {
  normalizeRaidSetup, resolveRaidMods, baseBossChance, bossChanceWithTier,
} from './data/raidModifiers.js';
import { buildDeepDiveRaidSetup } from './data/deepDive.js';
import { stopHideout, resetGameViewport } from './ui/hideout/hideoutBridge.js';
import { refreshRenderQuality } from './systems/renderQuality.js';

export const app = {
  game: null,
  current: null,

  init(game) {
    this.game = game;
  },

  menu() {
    detachStash();
    stopHideout();
    closeAllUi();
    this.stopRaid();
    showMenu();
  },

  stash(tab = 'lobby') {
    detachStash();
    closeAllUi();
    this.stopRaid();
    showStash(tab);
  },

  lobby(mode, code = '') {
    detachStash();
    closeAllUi();
    this.stopRaid();
    showLobby(mode, code);
  },

  // Start a solo raid / training session from the stash.
  soloRaid(biomeId, opts = {}) {
    const training = biomeId === 'training' || !!opts.training;
    const seed = randomSeed();
    let deepDive = null;
    let setup;
    if (!training && opts.deepDive) {
      const built = buildDeepDiveRaidSetup({
        biomeId, depth: 1, seed, raidTiers: save.data.raidTiers,
      });
      setup = built.setup;
      deepDive = {
        active: true, depth: 1, chainRewardMul: built.chainRewardMul,
        baseSeed: seed, accKills: 0, accCredits: 0,
      };
    } else {
      setup = normalizeRaidSetup({
        tier: opts.tier,
        mutators: opts.mutators,
        seed,
        training,
        raidTiers: save.data.raidTiers,
        biomeId,
      });
    }
    const mods = resolveRaidMods(setup);
    const hasBoss = training ? false : Math.random() < bossChanceWithTier(baseBossChance(biomeId), mods);
    this.startRaid({
      biome: getBiome(biomeId),
      seed,
      hasBoss,
      tier: setup.tier,
      mutators: setup.mutators,
      deepDive,
      net: null,
      roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }],
      myId: 'me',
      training,
      trainingMonsters: !!opts.trainingMonsters,
      trainingFriendlyFire: false,
      trainingSnapshot: training ? JSON.stringify(save.data.loadout) : null,
    });
  },

  startRaid(cfg) {
    detachStash();
    stopHideout();
    resetGameViewport();
    closeAllUi();
    this.stopRaid();
    const training = !!cfg.training || cfg.biome?.id === 'training';
    if (training && !cfg.trainingSnapshot) {
      cfg.trainingSnapshot = JSON.stringify(save.data.loadout);
    }
    // Raids are co-op only: force a single team unless this is Training Ground.
    if (!training && cfg.roster) {
      cfg.roster = cfg.roster.map((r) => ({ ...r, team: 1 }));
    }
    this.current = cfg;
    this.game.scene.start('Raid', cfg);
    resetGameViewport();
    refreshRenderQuality({ reason: 'raid-start', force: true });
  },

  stopRaid() {
    const raid = this.game?.scene.getScene('Raid');
    if (raid && this.game.scene.isActive('Raid')) {
      raid.shutdownRaid?.();
      this.game.scene.stop('Raid');
    }
  },

  // Called by the raid scene when the local player extracts or dies.
  endRaid(result) {
    closeAllUi();
    showResult(result);
  },

  /** Multiplayer: keep the PeerJS room and open lobby. */
  endRaidToParty(result) {
    closeAllUi();
    showResult({ ...result, multiplayer: true });
  },

  returnToParty(tab = 'lobby') {
    detachStash();
    closeAllUi();
    this.stopRaid();
    showStash(tab);
  },

  leaveMultiplayer() {
    clearNet();
  },
};
