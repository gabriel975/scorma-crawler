// Screen flow: Title -> Lobby (top nav tabs) -> Raid -> Result -> Lobby.
import { save } from './systems/save.js';
import { closeAllUi } from './ui/dom.js';
import { showMenu } from './ui/menu.js';
import { showStash, detachStash } from './ui/stash.js';
import { showLobby } from './ui/lobby.js';
import { showHub3d, closeHub3d } from './ui/hub3d.js';
import { showResult } from './ui/result.js';
import { clearNet } from './net/net.js';
import { randomSeed } from './systems/rng.js';
import { BIOMES } from './data/biomes.js';
import {
  normalizeRaidSetup, resolveRaidMods, baseBossChance, bossChanceWithTier,
} from './data/raidModifiers.js';

export const app = {
  game: null,
  current: null,

  init(game) {
    this.game = game;
  },

  menu() {
    closeHub3d();
    detachStash();
    closeAllUi();
    this.stopRaid();
    showMenu();
  },

  stash(tab = 'lobby') {
    closeHub3d();
    detachStash();
    closeAllUi();
    this.stopRaid();
    showStash(tab);
  },

  lobby(mode, code = '') {
    closeHub3d();
    detachStash();
    closeAllUi();
    this.stopRaid();
    showLobby(mode, code);
  },

  hub3d() {
    closeHub3d();
    detachStash();
    closeAllUi();
    this.stopRaid();
    showHub3d();
  },

  // Start a solo raid / training session from the stash.
  soloRaid(biomeId, opts = {}) {
    const training = biomeId === 'training' || !!opts.training;
    const seed = randomSeed();
    const setup = normalizeRaidSetup({
      tier: opts.tier,
      mutators: opts.mutators,
      seed,
      training,
    });
    const mods = resolveRaidMods(setup);
    const hasBoss = training ? false : Math.random() < bossChanceWithTier(baseBossChance(biomeId), mods);
    this.startRaid({
      biome: BIOMES[biomeId],
      seed,
      hasBoss,
      tier: setup.tier,
      mutators: setup.mutators,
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
