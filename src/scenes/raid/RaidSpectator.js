// @ts-check
import {
  TIERS, resolveRaidMods, computeScore, rankFor, finalRewardMul, tierIndex,
  maxUnlockedTier, formatRaidModsLabel,
} from '../../data/raidModifiers.js';
import { setBlueprintChanceMul, setHealDropMul } from '../../systems/loot.js';
import { GAME_WIDTH, GAME_HEIGHT, TILE, TIER_COLORS, DEBUG, EDITOR } from '../../config.js';
import { generateLevel, T, isSolid, blocksSight } from '../../gen/cave.js';
import { generateTrainingLevel } from '../../gen/training.js';
import { TILE_IDX } from '../../gen/textures.js';
import { Vision } from '../../systems/vision.js';
import { Effects } from '../../systems/effects.js';
import { Rng, hashString } from '../../systems/rng.js';
import { save } from '../../systems/save.js';
import { recordRaidQuestEvents } from '../../systems/questTracker.js';
import { sfx } from '../../systems/sfx.js';
import { Inventory, EQUIP_SLOTS, crowbarItem, SAFE_SLOTS, equipFreeLoadoutLoaners, isFreeLoadoutPending } from '../../systems/inventory.js';
import { computeStats } from '../../systems/stats.js';
import { rollContainer, rollEnemyDrop, rollBossDrop, offeringSellValue, offeringQualityBand, rollOfferingReward } from '../../systems/loot.js';
import { ITEMS, itemName, makeItem, magicStats, itemDef, gunStats, throwFlightTexture } from '../../data/items.js';
import { findKey, spendKey, doorLabel, KEY_FOR_DOOR } from '../../systems/keys.js';
import { restoreDroneHpFull } from '../../systems/modUi.js';
import { BOSSES, ENEMIES, damageMultiplier, armorReduce, enemyDef } from '../../data/enemies.js';
import { BIOMES, resolveDeployMapId } from '../../data/biomes.js';
import { LORE } from '../../data/lore.js';
import { xpForLevel } from '../../data/attributes.js';
import { RULES, takeContainerLootXp } from '../../data/rules.js';
import { createQuestState, questHudText, applyQuestEvent, serializeQuest, applyQuestSnapshot } from '../../systems/quests.js';
import { getGenOverrides, getPresetRoomList } from '../../editor/store.js';
import { Player } from '../../entities/Player.js';
import { RemotePlayer } from '../../entities/RemotePlayer.js';
import { Enemy } from '../../entities/Enemy.js';
import { Projectile } from '../../entities/Projectile.js';
import { Hud } from '../../ui/hud.js';
import { Wheel } from '../../ui/wheel.js';
import { RaidInventory } from '../../ui/raidInventory.js';
import { RaidCrosshair } from '../../ui/raidCrosshair.js';
import { TEAM_COLORS } from '../../ui/lobby.js';
import { h, btn, ui, modal, itemSlot, closeTopOverlay, hasOverlay, toast } from '../../ui/dom.js';
import { resolveCombatPointer, RAID_UI_OVERLAY_SELECTOR } from '../../systems/raidCombatGate.js';
import { entityDefNumber } from '../../ui/armorUi.js';
import { app } from '../../app.js';
import { findPath, resetPathBudget } from '../../systems/pathfind.js';
import { updateSquads } from '../../systems/squadAI.js';
import { getBinds, phaserKeyCode, eventMatchesBind, bindLabel, reloadBinds } from '../../systems/keybinds.js';
import { ensureGameplayStats, scanReveals } from '../../systems/abilities.js';
import {
  keystoneOnKill, keystoneDamageMul, keystoneOnSpellHit, keystoneBreachMul,
  keystoneContainerNoiseMul, keystoneCarefulBonus, keystoneScavengerEye,
} from '../../systems/keystones.js';
import { buildWorldSnapshot, applyWorldSnapshot } from '../../systems/worldSnap.js';
import {
  PROP_SOLID, PROP_LIGHT, CONT_TEX, SEAL_GLYPHS, QUICK_CONT, FAMILY_TYPES,
} from './constants.js';

/** Extracted from RaidScene — methods keep `this` as the Phaser scene. */
export const RaidSpectator = {
  livingSpectateTargets() {
    // Alive or downed teammates (not extracted / not fully dead).
    return [...this.remote.values()].filter((r) => !r.dead && !r.extracted);
  },

  spectateTarget() {
    const list = this.livingSpectateTargets();
    if (!list.length) return this.me;
    if (this.spectateIndex < 0 || this.spectateIndex >= list.length) this.spectateIndex = 0;
    return list[this.spectateIndex] || list[0] || this.me;
  },

  cycleSpectate(dir = 1) {
    const list = this.livingSpectateTargets();
    if (list.length < 1) return;
    this.spectateIndex = (this.spectateIndex + dir + list.length * 10) % list.length;
    this.refreshSpectateHud();
    const t = this.spectateTarget();
    if (t) this.ghostPos = { x: t.x, y: t.y };
  },

  handleSpectateInput(dt = 0.016) {
    // Free-roaming ghost movement with WASD / arrows (ignores walls; vision still comes only from alive allies).
    const k = this.keys || {};
    const c = this.cursors || {};
    let mx = 0;
    let my = 0;
    if (k.left?.isDown || c.left?.isDown) mx -= 1;
    if (k.right?.isDown || c.right?.isDown) mx += 1;
    if (k.up?.isDown || c.up?.isDown) my -= 1;
    if (k.down?.isDown || c.down?.isDown) my += 1;
    if (mx || my) {
      if (!this.ghostPos) {
        const t = this.spectateTarget();
        this.ghostPos = { x: t ? t.x : this.me.x, y: t ? t.y : this.me.y };
      }
      const len = Math.hypot(mx, my) || 1;
      const speed = 220;
      const maxW = (this.level?.w || 100) * TILE;
      const maxH = (this.level?.h || 100) * TILE;
      this.ghostPos.x = Math.max(0, Math.min(maxW, this.ghostPos.x + (mx / len) * speed * dt));
      this.ghostPos.y = Math.max(0, Math.min(maxH, this.ghostPos.y + (my / len) * speed * dt));
    }
    const p = this.input.activePointer;
    if (p.leftButtonDown() && !this._specClickL) {
      this._specClickL = true;
      this.cycleSpectate(-1);
    } else if (!p.leftButtonDown()) this._specClickL = false;
    if (p.rightButtonDown() && !this._specClickR) {
      this._specClickR = true;
      this.cycleSpectate(1);
    } else if (!p.rightButtonDown()) this._specClickR = false;
    // Auto-switch if current target is gone
    const list = this.livingSpectateTargets();
    const cur = list[this.spectateIndex];
    if (!cur || cur.dead && !cur.downed || cur.extracted) {
      this.spectateIndex = 0;
      this.refreshSpectateHud();
      const t = this.spectateTarget();
      if (t) this.ghostPos = { x: t.x, y: t.y };
    }
  },

  refreshSpectateHud() {
    this.spectateHud?.remove();
    this.spectateHud = null;
    document.querySelectorAll('#ui .spectate-hud').forEach((el) => el.remove());
    const shell = ui();
    shell?.classList?.toggle('raid-spectating', !!this.spectating);
    if (!this.spectating) return;
    const t = this.spectateTarget();
    const name = t?.name || '—';
    const el = h('div.spectate-hud',
      h('div.spectate-title', 'GHOST SPECTATING'),
      h('div.spectate-name', name),
      h('div.muted.small', 'WASD move · click snap to ally'),
      btn('Leave', () => this.leaveSpectateToParty(), 'small danger'),
    );
    el.style.bottom = 'auto';
    ui().appendChild(el);
    this.spectateHud = el;
    this.hud?.scheduleRaidLayout?.();
  },

  showDeathSummaryPanel(result) {
    this.deathPanel?.remove();
    const panel = h('div.death-panel',
      h('h3', 'You died'),
      h('div.small.muted', result.cause || 'Lost in the dark'),
      h('div.small', `XP +${result.xp || 0} · Deaths recorded`),
      result.lostItems?.length
        ? h('div.small', `Lost ${result.lostItems.length} item${result.lostItems.length === 1 ? '' : 's'} (safe pocket kept)`)
        : h('div.small', 'Safe pocket kept'),
      btn('Dismiss', () => { this.deathPanel?.remove(); this.deathPanel = null; }, 'small'),
    );
    panel.style.bottom = 'auto';
    ui().appendChild(panel);
    this.deathPanel = panel;
    this.hud?.scheduleRaidLayout?.();
  },

  anyoneStillInRaid() {
    if ([...this.remote.values()].some((r) => !r.extracted && (!r.dead || r.downed))) return true;
    if (this.me && !this.me.extracted && (!this.me.dead || this.me.downed)) return true;
    return false;
  },

  checkSpectateRaidEnd() {
    if (this.finished || this.solo) return;
    if (!this.spectating && !(this.me?.dead && !this.me?.downed)) return;
    const others = this.livingSpectateTargets();
    if (others.length) return;
    // Nobody left alive/downed — end raid with normal flow (already applied death result).
    this.leaveSpectateRaidEnded();
  },

  leaveSpectateToParty() {
    if (this.finished) return;
    this.finished = true;
    this.spectating = false;
    this.spectateHud?.remove();
    this.spectateHud = null;
    ui()?.classList?.remove('raid-spectating');
    document.querySelectorAll('#ui .spectate-hud').forEach((el) => el.remove());
    this.deathPanel?.remove();
    this.deathPanel = null;
    this.shutdownRaid();
    // Stay in party; unlock lobby on host.
    if (this.net?.isHost) {
      this.net.resetReadyFlags?.();
      this.net.unlockLobby?.();
    } else {
      this.net?.send?.({ t: 'ready', ready: false });
    }
    app.endRaidToParty?.(this._deathResult || {
      outcome: 'died', biome: this.biome, kills: this.me?.kills || 0, credits: 0, xp: 0,
      levelsGained: 0, keptItems: [], lostItems: [], time: this.time_, multiplayer: true,
    });
    this.scene.stop();
  },

  leaveSpectateRaidEnded() {
    if (this.finished) return;
    this.finished = true;
    this.spectating = false;
    this.spectateHud?.remove();
    this.deathPanel?.remove();
    this.shutdownRaid();
    if (this.net?.isHost) {
      this.net.resetReadyFlags?.();
      this.net.unlockLobby?.();
    }
    app.endRaidToParty?.(this._deathResult || {
      outcome: 'died', biome: this.biome, kills: this.me?.kills || 0, credits: 0, xp: 0,
      levelsGained: 0, keptItems: [], lostItems: [], time: this.time_, multiplayer: true,
      cause: 'raid ended',
    });
    this.scene.stop();
  },

  enterSpectate() {
    if (this.solo || this.finished) return;
    this.spectating = true;
    this.spectateIndex = 0;
    this.raidInv?.hide();
    this.wheel?.hide();
    this.hud.root.style.display = '';
    this.refreshSpectateHud();
    const t = this.spectateTarget();
    if (t?.avatar?.body) this.cameras.main.startFollow(t.avatar.body, true, 0.15, 0.15);
  }
};
