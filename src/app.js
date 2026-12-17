// Screen flow: Title -> Stash (tabs) -> Raid (solo) or Lobby -> Raid -> Result -> Stash.
import { save } from './systems/save.js';
import { closeAllUi } from './ui/dom.js';
import { showMenu } from './ui/menu.js';
import { showStash, detachStash } from './ui/stash.js';
import { showLobby } from './ui/lobby.js';
import { showResult } from './ui/result.js';
import { clearNet } from './net/net.js';
import { randomSeed } from './systems/rng.js';
import { BIOMES } from './data/biomes.js';

export const app = {
  game: null,
  current: null,

  init(game) {
    this.game = game;
  },

  menu() {
    detachStash();
    closeAllUi();
    this.stopRaid();
    showMenu();
  },

  stash(tab = 'loadout') {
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

  // Start a solo raid from the stash.
  soloRaid(biomeId) {
    const seed = randomSeed();
    const hasBoss = Math.random() < 0.2;
    this.startRaid({ biome: BIOMES[biomeId], seed, hasBoss, net: null, roster: [{ id: 'me', name: save.data.name, team: 1, index: 0 }], myId: 'me' });
  },

  startRaid(cfg) {
    closeAllUi();
    this.stopRaid();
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

  leaveMultiplayer() {
    clearNet();
  },
};
