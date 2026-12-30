import { h, clear, ui } from './dom.js';
import { ITEMS, itemName, gunStats } from '../data/items.js';
import { TEAM_COLORS } from './lobby.js';
import { formatTime } from './result.js';
import { T } from '../gen/cave.js';
import { bindLabel } from '../systems/keybinds.js';
import { RULES } from '../data/rules.js';
import { iconUrl } from '../gen/textures.js';
import { abilityHudSlots } from '../systems/abilities.js';
import { placeMapLabels } from './mapLabels.js';
import { mutatorById } from '../data/raidModifiers.js';
import { deepDiveExtractionMul, deepChainRewardMul } from '../data/deepDive.js';
import { playerJoinKey } from '../systems/raidEvents.js';
import {
  entityDefNumber, formatDefDr, readArmorHud, readMateArmor, ARMOR_SLOTS,
} from './armorUi.js';
import { isPhoneHudViewport, layoutRaidHud } from './raidHudLayout.js';
import { WEAPON_SLOTS } from '../systems/inventory.js';

/** Phone HUD, or short landscape laptops/tablets where center-stack banners must not cover location toasts. */
export function useHudTopBiomeBanner() {
  if (isPhoneHudViewport()) return true;
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth || 0;
  const h = window.innerHeight || 0;
  // Short landscape laptops (e.g. 1024×576): stack biome + raid-event in hud-top, not toast msgs.
  return w >= 901 && h > 520 && h <= 580;
}

export class Hud {
  constructor(scene) {
    this.scene = scene;
    const root = h('div.hud');
    this.root = root;
    ui().appendChild(root);
    root.appendChild(h('div.vignette'));
    this.hurt = h('div.hurt');
    root.appendChild(this.hurt);
    this.miasmaFx = h('div.miasma-fx');
    root.appendChild(this.miasmaFx);

    // bottom-left bars
    this.droneEl = h('div.hud-drone', { style: { display: 'none' } });
    this.weightEl = h('div.weight');
    this.hpBar = bar('hp');
    this.defBadge = h('div.hud-def', 'DEF 0 · 0% DR');
    this.armorIcons = h('div.hud-armor-icons');
    this.setNameEl = h('div.hud-set', '');
    this.armorHud = h('div.hud-armor', this.defBadge, this.armorIcons, this.setNameEl);
    this.stamBar = bar('stam thin');
    this.manaBar = bar('mana thin');
    root.appendChild(h('div.hud-bl', this.droneEl, this.weightEl, this.hpBar.el, this.armorHud, this.stamBar.el, this.manaBar.el));

    // bottom-right: weapon row, then crowbar + quick-use grouped together (stays on-screen)
    this.weaponBox = h('div.weapon-box.primary');
    this.slot2 = h('div.weapon-box.alt.slot-sm');
    this.slot3 = h('div.weapon-box.alt.slot-sm');
    this.meleeIcon = h('div.melee-icon');
    this.quickRow = h('div.hud-quick');
    this.abilityRow = h('div.hud-abilities');
    root.appendChild(h('div.hud-br',
      h('div.weapon-row', this.slot3, this.slot2, this.weaponBox),
      h('div.hud-tools', this.meleeIcon, this.quickRow),
      this.abilityRow,
    ));

    // top-left minimap + modifiers (if any) + quests/objective
    this.mini = h('canvas.minimap', { width: 150, height: 150 });
    this.miniCtx = this.mini.getContext('2d');
    this.mapCanvas = document.createElement('canvas');
    this.modsEl = h('div.hud-mods', { style: { display: 'none' } }, '');
    this.wingEl = h('div.hud-wing', {
      style: {
        display: 'none', color: '#c8c4b8', fontSize: '11px', letterSpacing: '0.5px',
        textShadow: '1px 1px 0 #000', marginTop: '2px',
      },
    }, '');
    this.objEl = h('div.hud-obj', { style: { color: '#ddd', textShadow: '1px 1px 0 #000' } }, '');
    this.eventEl = h('div.hud-event', {
      style: {
        display: 'none', color: '#9fd0ff', fontSize: '11px', marginTop: '2px',
        textShadow: '1px 1px 0 #000',
      },
    }, '');
    this.hudMeta = h('div.hud-meta', this.modsEl, this.wingEl, this.objEl, this.eventEl);
    this.squad = h('div.squad');
    root.appendChild(h('div.hud-tl', this.mini, this.hudMeta, this.squad));
    this.deepTopEl = h('div.hud-deep-top', { style: { display: 'none' } }, '');

    // top-right hazard
    this.hazardEl = h('div.hazard', '');
    root.appendChild(h('div.hud-tr', this.hazardEl));

    // top center: countdown timer, boss bar directly under it
    this.timerEl = h('div.timer', '10:00');
    this.bossWrap = h('div.boss-under-timer', { style: { display: 'none' } });
    this.bossName = h('div.bossname', '');
    this.bossPhaseBadge = h('span.boss-phase', {
      style: {
        fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px',
        padding: '1px 6px', background: 'rgba(11,10,14,0.9)',
        border: '1px solid #ffd35a', color: '#ffd35a',
        textShadow: '1px 1px 0 #000',
      },
    }, 'PHASE 1');
    this.bossCoreTag = h('span.boss-core', {
      style: {
        display: 'none', fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px',
        padding: '1px 6px', background: 'rgba(255,190,40,0.2)',
        border: '1px solid #ffe066', color: '#ffe066',
        textShadow: '1px 1px 0 #000',
      },
    }, 'CORE EXPOSED!');
    this.bossDefTag = h('span.boss-def', {
      style: {
        fontSize: '10px', fontWeight: 'bold', letterSpacing: '1px',
        padding: '1px 6px', background: 'rgba(11,10,14,0.9)',
        border: '1px solid #9fa7b3', color: '#d8e0e8',
        textShadow: '1px 1px 0 #000',
      },
    }, '');
    this.bossHeader = h('div.boss-header', {
      style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' },
    }, this.bossName, this.bossPhaseBadge, this.bossCoreTag, this.bossDefTag);
    this.bossFill = h('div.fill');
    const notch65 = h('div.boss-notch', {
      style: {
        position: 'absolute', left: '65%', top: '0', bottom: '0', width: '2px',
        background: 'rgba(11,10,14,0.9)', boxShadow: '0 0 0 1px rgba(255,211,90,0.6)',
        pointerEvents: 'none', zIndex: '2',
      },
    });
    const notch30 = h('div.boss-notch', {
      style: {
        position: 'absolute', left: '30%', top: '0', bottom: '0', width: '2px',
        background: 'rgba(11,10,14,0.9)', boxShadow: '0 0 0 1px rgba(255,100,80,0.75)',
        pointerEvents: 'none', zIndex: '2',
      },
    });
    this.bossWrap.append(this.bossHeader, h('div.bossbar', this.bossFill, notch65, notch30));
    this.biomeBannerEl = h('div.biome-banner', { style: { display: 'none' } }, '');
    this.raidEventBannerEl = h('div.raid-event-banner', { style: { display: 'none' } });
    this.hudTop = h('div.hud-top', this.timerEl, this.deepTopEl, this.biomeBannerEl, this.raidEventBannerEl, this.bossWrap);
    root.appendChild(this.hudTop);

    this.msgs = h('div.msgs');
    root.appendChild(this.msgs);
    this.logEl = h('div.log');
    root.appendChild(this.logEl);
    this.promptEl = h('div.prompt', { style: { display: 'none' } });
    this.eventTouchWrap = h('div.raid-event-touch-inline');
    this.eventTouchFill = h('div.fill', { style: { height: '0%' } });
    this.eventTouchLabel = h('span', '');
    this.eventTouchBtn = h('button.raid-event-touch-btn', this.eventTouchFill, this.eventTouchLabel);
    this.eventTouchWrap.appendChild(this.eventTouchBtn);
    this.promptRow = h('div.prompt-row', { style: { display: 'none' } }, this.promptEl, this.eventTouchWrap);
    ui().appendChild(this.promptRow);
    this._eventTouch = { hold: false, tap: false, mode: 'tap', progress: 0 };
    this._bindRaidEventTouch();
    this.hintEl = h('div.hint', `${bindLabel('up')}${bindLabel('left')}${bindLabel('down')}${bindLabel('right')} move · ${bindLabel('sprint')} sprint · ${bindLabel('dodge')} dodge · ${bindLabel('interact')} interact · hold ${bindLabel('quickUse')} wheel · ${bindLabel('inventory')} inventory · ${bindLabel('map')} map`);
    root.appendChild(this.hintEl);
    setTimeout(() => this.hintEl && (this.hintEl.style.display = 'none'), 12000);
    this.bigMap = null;
    /** @type {number} raid-time stamp (legacy); wall clock drives the real throttle. */
    this.lastMini = -1;
    this.lastSlow = 0;
    /** @type {number} performance.now() of last minimap paint */
    this._lastMiniWall = 0;
    this._miniIntervalMs = 250;
    this._biomeBannerTimer = null;
    this._raidLayoutBound = () => this.scheduleRaidLayout();
    window.addEventListener('resize', this._raidLayoutBound);
    this.scheduleRaidLayout();
  }

  destroy() {
    window.removeEventListener('resize', this._raidLayoutBound);
    if (this._biomeBannerTimer) clearTimeout(this._biomeBannerTimer);
    this.root.remove();
    this.promptRow?.remove();
    if (this._raidEventBannerTimer) clearTimeout(this._raidEventBannerTimer);
  }

  showRaidEventAnnouncement(text) {
    if (!text) return;
    const el = this.raidEventBannerEl;
    if (!el) {
      this.message(text, 'big');
      return;
    }
    if (this._raidEventBannerTimer) clearTimeout(this._raidEventBannerTimer);
    el.textContent = text;
    el.style.display = 'block';
    el.classList.remove('fade');
    el.style.opacity = '1';
    el.style.visibility = 'visible';
    this.scheduleRaidLayout();
    this._raidEventBannerTimer = setTimeout(() => {
      el.style.display = 'none';
      el.classList.remove('fade');
      this._raidEventBannerTimer = null;
      this.scheduleRaidLayout();
    }, 3200);
  }

  _bindRaidEventTouch() {
    const btn = this.eventTouchBtn;
    if (!btn) return;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._eventTouch.hold = true;
      if (this._eventTouch.mode === 'tap') this._eventTouch.tap = true;
    };
    const up = () => { this._eventTouch.hold = false; };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  }

  setRaidEventTouch(opts) {
    if (!this.eventTouchWrap) return;
    const phone = isPhoneHudViewport();
    const visible = phone && !!opts?.visible;
    this.eventTouchWrap.classList.toggle('is-active', visible);
    if (!visible) {
      this._eventTouch.hold = false;
      this._eventTouch.tap = false;
      this._eventTouch.progress = 0;
      this.eventTouchFill.style.height = '0%';
      return;
    }
    this._eventTouch.mode = opts.mode === 'hold' ? 'hold' : 'tap';
    this.eventTouchLabel.textContent = opts.label || (this._eventTouch.mode === 'hold' ? 'Claim' : 'Trade');
    const p = opts.progress != null ? opts.progress : this._eventTouch.progress;
    this.eventTouchFill.style.height = `${Math.round(Math.max(0, Math.min(1, p)) * 100)}%`;
  }

  consumeRaidEventTouch() {
    const out = {
      hold: !!this._eventTouch.hold,
      just: !!this._eventTouch.tap,
    };
    this._eventTouch.tap = false;
    return out;
  }

  scheduleRaidLayout() {
    layoutRaidHud(this);
    if (this._raidLayoutRaf) cancelAnimationFrame(this._raidLayoutRaf);
    this._raidLayoutRaf = requestAnimationFrame(() => {
      this._raidLayoutRaf = 0;
      layoutRaidHud(this);
    });
  }

  showBiomeBanner(name) {
    if (!name) return;
    if (!useHudTopBiomeBanner()) {
      this.message(name, 'big');
      return;
    }
    if (!this.biomeBannerEl) return;
    if (this._biomeBannerTimer) clearTimeout(this._biomeBannerTimer);
    this.biomeBannerEl.textContent = name;
    this.biomeBannerEl.style.display = 'block';
    this.biomeBannerEl.classList.remove('fade');
    this.biomeBannerEl.style.opacity = '1';
    this.biomeBannerEl.style.visibility = 'visible';
    this._biomeBannerTimer = setTimeout(() => {
      this.biomeBannerEl.style.display = 'none';
      this.biomeBannerEl.classList.remove('fade');
      this.biomeBannerEl.style.opacity = '';
      this.biomeBannerEl.style.visibility = '';
      this.biomeBannerEl.textContent = '';
      this.scheduleRaidLayout();
    }, 3200);
    this.scheduleRaidLayout();
  }

  /** Wall-clock throttle so slow raid.time_ (heavy frames) cannot leave the minimap blank. */
  _shouldPaintMaps() {
    const now = (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
    if (now - this._lastMiniWall >= this._miniIntervalMs) {
      this._lastMiniWall = now;
      return true;
    }
    return false;
  }

  fillWeaponSlot(el, item, { active = false, bind = '' } = {}) {
    clear(el);
    if (!item) {
      el.appendChild(h('div.wn.muted', '—'));
      if (bind) el.appendChild(h('div.wbind', bind));
      return;
    }
    const d = ITEMS[item.id];
    el.appendChild(h('div.wn', { style: { color: tierCol(d.tier) } }, itemName(item)));
    if (d.type === 'gun') {
      const gs = gunStats(item);
      const reserve = this.scene.me?.inv?.ammoCount?.(gs.ammo) ?? 0;
      el.appendChild(h('div.ammo', this.scene.me?.reloading && active ? h('span', 'RELOADING') : `${item.mag ?? 0} `, h('span', `/ ${reserve}`)));
    } else if (d.type === 'magic') {
      const cd = this.scene.me?.cooldowns?.[item.uid] || 0;
      el.appendChild(h('div.ammo', cd > 0 ? h('span', `cooldown ${cd.toFixed(1)}s`) : this.scene.me?.casting && active ? h('span', 'CASTING') : h('span', `${d.element}`)));
    } else if (d.type === 'melee') {
      el.appendChild(h('div.ammo', h('span', 'melee')));
    }
    if (bind) el.appendChild(h('div.wbind', bind));
  }

  update(p, raid) {
    const s = p.stats;
    this.hpBar.set(p.hp / s.hp, `HP ${Math.ceil(p.hp)}/${s.hp}`);
    this.renderArmorHud(p);
    this.stamBar.set(p.stamina / s.stamina, `STAM ${Math.floor(p.stamina)}`);
    this.manaBar.set(p.mana / s.mana, `MANA ${Math.floor(p.mana)}`);
    this.hurt.style.boxShadow = `inset 0 0 160px rgba(220,40,40,${Math.min(0.9, p.hurtFlash * 1.2 + (p.hp < s.hp * 0.3 ? 0.25 + Math.sin(raid.time_ * 6) * 0.1 : 0))})`;
    this.miasmaFx.style.background = p.inMiasma ? 'radial-gradient(ellipse at center, transparent 30%, rgba(120,60,180,0.55) 100%)' : 'none';

    if (raid.time_ - (this.lastSlow || 0) < 0.1) {
      if (this._shouldPaintMaps()) this.updateMaps(raid, p);
      return;
    }
    this.lastSlow = raid.time_;

    if (raid.deepDive?.active && this.deepTopEl) {
      const haul = raid.deepHaulCredits?.() ?? 0;
      const depth = raid.deepDive.depth || 1;
      const est = deepDiveExtractionMul(raid.mods, depth, 0);
      const depthMul = deepChainRewardMul(depth);
      this.deepTopEl.style.display = 'block';
      this.deepTopEl.textContent = `Depth ${depth} · ~${est.toFixed(2)}×`;
      this.deepTopEl.title = `Deep Dive · Haul ~${haul} cr · depth ×${depthMul.toFixed(2)} · +score bonus at extract (see raid log)`;
      this.root.classList.add('hud-deep-active');
    } else if (this.deepTopEl) {
      this.deepTopEl.style.display = 'none';
      this.deepTopEl.textContent = '';
      this.root.classList.remove('hud-deep-active');
    }

    const slots = p.weaponSlots();
    const active = p.activeSlot;
    const weaponOrder = p.activeSlot === 'crowbar'
      ? ['crowbar', ...WEAPON_SLOTS]
      : [...WEAPON_SLOTS];
    const inactiveWeaponOrder = weaponOrder.filter((s) => s !== p.activeSlot);
    const heldUid = p.heldQuickUid || null;
    const holdingCrowbar = active === 'crowbar' && !heldUid;
    const holdingWeapon = !holdingCrowbar && !heldUid;
    if (holdingCrowbar) {
      this.fillWeaponSlot(this.weaponBox, p.inv.eq.weapon1 || null, { active: false, bind: bindLabel('weapon1') });
      this.fillWeaponSlot(this.slot2, p.inv.eq.weapon2 || null, { bind: bindLabel('weapon2') });
      this.fillWeaponSlot(this.slot3, p.inv.eq.weapon3 || null, { bind: bindLabel('weapon3') });
      this.weaponBox.dataset.touchSelect = 'weapon1';
      this.slot2.dataset.touchSelect = inactiveWeaponOrder[0] || 'weapon2';
      this.slot3.dataset.touchSelect = inactiveWeaponOrder[1] || 'weapon3';
    } else {
      this.fillWeaponSlot(this.weaponBox, slots.active, { active: holdingWeapon, bind: bindLabel(active) });
      this.fillWeaponSlot(this.slot2, slots.second, { bind: bindLabel(slots.secondBind) });
      this.fillWeaponSlot(this.slot3, slots.third, { bind: bindLabel(slots.thirdBind) });
    }
    this.weaponBox.dataset.touchSelect = holdingCrowbar ? 'weapon1' : active;
    this.slot2.dataset.touchSelect = inactiveWeaponOrder[0] || '';
    this.slot3.dataset.touchSelect = inactiveWeaponOrder[1] || '';

    // Crowbar: V to wield, F to bash — always available
    clear(this.meleeIcon);
    this.meleeIcon.classList.toggle('held', holdingCrowbar);
    const crowbar = ITEMS.melee_crowbar;
    this.meleeIcon.appendChild(h('img', { src: iconUrl(crowbar.icon, 2), alt: crowbar.name }));
    this.meleeIcon.appendChild(h('span.melee-key', `${bindLabel('crowbar')}/${bindLabel('melee')}`));

    // Quick-use slots (keys 4–9 for first six; slots 7+ are wheel-only)
    clear(this.quickRow);
    const qSlots = p.inv.activeQuickSlots();
    this.quickRow.className = 'hud-quick' + (qSlots.length > 6 ? ' many' : '');
    const qBinds = ['quick1', 'quick2', 'quick3', 'quick4', 'quick5', 'quick6'];
    for (let i = 0; i < qSlots.length; i++) {
      const it = p.inv.eq[qSlots[i]];
      const box = h('div.quick-slot', { cls: it && it.uid === heldUid ? 'held' : '' });
      box.dataset.touchQuick = String(i);
      if (it) {
        const d = ITEMS[it.id];
        box.appendChild(h('img', { src: iconUrl(d.icon, 2), alt: itemName(it) }));
        if ((it.charges ?? it.qty) > 1) box.appendChild(h('span.qty', String(it.charges ?? it.qty)));
      } else {
        box.appendChild(h('span.muted', '·'));
      }
      box.appendChild(h('span.qbind', i < 6 ? bindLabel(qBinds[i]) : 'Q'));
      this.quickRow.appendChild(box);
    }

    clear(this.abilityRow);
    const abSlots = abilityHudSlots(p);
    for (let ai = 0; ai < abSlots.length; ai++) {
      const slot = abSlots[ai];
      const box = h('div.ability-slot' + (slot.noMana ? '.nomana' : '') + (!slot.id ? '.empty' : ''));
      box.dataset.touchAbility = String(ai);
      const label = slot.def ? (slot.def.short || slot.def.name) : '—';
      box.appendChild(h('div.ab-name', label));
      if (slot.cd > 0) {
        const sweep = Math.max(0, Math.min(1, slot.cd / Math.max(0.01, slot.cdMax)));
        box.appendChild(h('div.ab-cd', { style: { height: `${Math.round(sweep * 100)}%` } }));
        box.appendChild(h('span.ab-cdt', slot.cd.toFixed(0)));
      } else if (slot.mana) {
        box.appendChild(h('span.ab-mana', String(slot.mana)));
      }
      box.appendChild(h('span.ab-bind', bindLabel(slot.bind)));
      this.abilityRow.appendChild(box);
    }

    const weight = p.inv.totalWeight();
    const cap = p.inv.weightCap();
    this.weightEl.className = 'weight' + (weight > cap ? ' over' : '');
    this.weightEl.textContent = `${weight.toFixed(1)}/${cap} kg · ${p.inv.bagCount()}/${p.inv.slots()} slots${weight > cap ? ' · OVERWEIGHT' : ''}`;

    if (this.droneEl) {
      const dr = p.drone;
      if (dr && dr.hp > 0) {
        this.droneEl.style.display = '';
        clear(this.droneEl);
        const mods = (dr.item?.modules || []).filter(Boolean);
        const parts = [`HP ${Math.ceil(dr.hp)}/${dr.maxHp}`];
        const droneDef = entityDefNumber(dr);
        if (droneDef > 0) parts.push(formatDefDr(droneDef));
        for (const id of mods) {
          if (id === 'drone_mod_turret') parts.push(`Turret ${dr.item?.turretAmmo ?? 0}`);
          else if (id === 'drone_mod_collector') parts.push(`Loot ${(dr.item?.collector || []).length}`);
          else if (id === 'drone_mod_shield') parts.push(ITEMS[id]?.name?.replace(' Module', '') || 'Bulwark');
          else parts.push(ITEMS[id]?.name?.replace(' Module', '') || id);
        }
        this.droneEl.textContent = `DRONE · ${parts.join(' · ')}`;
      } else {
        this.droneEl.style.display = 'none';
        this.droneEl.textContent = '';
      }
    }

    // Countdown from raid duration (default 10:00)
    const duration = RULES.raid.duration ?? 600;
    const left = Math.max(0, duration - raid.time_);
    this.timerEl.textContent = formatTime(left);
    const warn = left <= (RULES.raid.warnRemaining ?? 120) && left > 0;
    this.timerEl.className = 'timer' + (warn ? ' warn' : '') + (left <= 0 ? ' dead' : '');

    if (this.modsEl) {
      const mutNames = (raid.mods?.mutators || []).map((id) => mutatorById(id)?.name).filter(Boolean);
      if (mutNames.length) {
        this.modsEl.style.display = '';
        this.modsEl.textContent = mutNames.join(', ');
        this.modsEl.title = mutNames.join(', ');
      } else {
        this.modsEl.style.display = 'none';
        this.modsEl.textContent = '';
        this.modsEl.title = '';
      }
      this.root.classList.toggle('hud-mods-active', mutNames.length > 0);
    }
    this.hazardEl.textContent = raid.hazardText || '';
    this.objEl.textContent = raid.objectiveText || '';
    if (this.wingEl) {
      const label = raid.wingHudText || '';
      if (label) {
        this.wingEl.style.display = '';
        this.wingEl.textContent = label;
      } else {
        this.wingEl.style.display = 'none';
        this.wingEl.textContent = '';
      }
    }

    this.updateBoss(raid.boss, raid.bossVisible);

    if (this._shouldPaintMaps()) this.updateMaps(raid, p);
    clear(this.squad);
    const phoneSquad = document.getElementById('ui')?.classList.contains('hud-phone-layout');
    for (const o of raid.remotePlayers()) {
      const col = TEAM_COLORS[(o.team || 1) - 1];
      const armor = readMateArmor(o);
      const mdefText = phoneSquad
        ? `DEF ${Math.round(armor.def)} · ${armor.condition}`
        : `${armor.label} · ${armor.condition}`;
      this.squad.appendChild(h('div.mate', { style: { borderLeft: `3px solid ${col}` } },
        h('span', o.name), h('span.muted', o.team === p.team ? '' : ' (rival)'), o.downed ? h('span.red', ' DOWNED') : o.dead ? h('span.muted', ' dead') : o.extracted ? h('span.green', ' extracted') : '',
        h('div.mbar', { style: { width: `${Math.max(0, o.hp / Math.max(1, o.hpMax || 100)) * 100}%` } }),
        h('div.mdef', mdefText)));
    }

    this.scheduleRaidLayout();
  }

  renderArmorHud(p) {
    const hud = readArmorHud(p);
    this.defBadge.textContent = hud.label;
    clear(this.armorIcons);
    for (const piece of hud.pieces) {
      const cell = h('div.armor-ico' + (piece.broken ? '.broken' : '') + (piece.empty ? '.empty' : ''));
      if (!piece.empty) {
        cell.appendChild(h('img', { src: iconUrl(piece.icon, 2), alt: piece.name }));
        cell.appendChild(h('div.dur-bar', h('div.fill', { style: { width: `${Math.round(piece.ratio * 100)}%` } })));
        if (piece.broken) cell.appendChild(h('span.broken-tag', 'Broken'));
      } else {
        cell.appendChild(h('span.muted', ARMOR_SLOTS.includes(piece.slot) ? piece.slot[0].toUpperCase() : '·'));
      }
      this.armorIcons.appendChild(cell);
    }
    this.setNameEl.textContent = hud.setName ? `Set: ${hud.setName}` : '';
    this.setNameEl.style.display = hud.setName ? '' : 'none';
  }

  updateBoss(boss, visible) {
    if (!boss || !visible) {
      this.bossWrap.style.display = 'none';
      this.root.classList.remove('hud-boss-active');
      return;
    }
    this.bossWrap.style.display = '';
    this.root.classList.add('hud-boss-active');
    this.bossName.textContent = boss.def?.name || boss.type || 'BOSS';
    const phase = Math.max(1, Math.min(3, boss.bossPhase || 1));
    const phaseCol = phase >= 3 ? '#ff4d4d' : phase === 2 ? '#ff9248' : '#ffd35a';
    const archonNames = { 1: 'Intact Sanctum', 2: 'Shield Conduits', 3: 'Fractured Citadel' };
    const isArchon = boss.type === 'aethelgard' || boss.type === 'observatory_archon';
    this.bossPhaseBadge.textContent = isArchon
      ? (archonNames[phase] || `PHASE ${phase}`)
      : `PHASE ${phase}`;
    this.bossPhaseBadge.style.color = phaseCol;
    this.bossPhaseBadge.style.borderColor = phaseCol;
    this.bossCoreTag.style.display = boss.coreExposed ? '' : 'none';
    const maxHp = Math.max(1, boss.maxHp || 1);
    this.bossFill.style.width = `${Math.max(0, Math.min(100, (boss.hp / maxHp) * 100))}%`;
    const bossDef = entityDefNumber(boss);
    if (this.bossDefTag) {
      this.bossDefTag.textContent = formatDefDr(bossDef);
      this.bossDefTag.style.display = '';
    }
  }

  updateMaps(raid, p) {
    this.lastMini = raid?.time_ ?? this.lastMini;
    this._lastMiniWall = (typeof performance !== 'undefined' && performance.now)
      ? performance.now()
      : Date.now();
    this.drawMap(this.miniCtx, 150, raid, p, 1);
    if (this.bigMap) this.drawMap(this.bigMap.ctx, 480, raid, p, 2);
  }

  drawMap(ctx, size, raid, p, zoom) {
    const lvl = raid.level;
    if (!lvl?.w || !lvl?.h || !raid.explored || !p) return;
    const scale = size / Math.max(lvl.w, lvl.h);
    const pal = raid.biome?.palette;
    const floorRgb = hexToRgb(pal?.floor?.[0]) || [60, 56, 72];
    const wallRgb = hexToRgb(pal?.wallTop) || [28, 26, 34];
    const waterRgb = hexToRgb(pal?.water) || [30, 60, 80];
    const accentRgb = hexToRgb(pal?.accent) || [200, 120, 60];
    const bg = hexToRgb(pal?.bg) || [11, 10, 14];
    ctx.fillStyle = `rgba(${bg[0]},${bg[1]},${bg[2]},0.92)`;
    ctx.fillRect(0, 0, size, size);
    const img = ctx.createImageData(lvl.w, lvl.h);
    const data = img.data;
    for (let y = 0; y < lvl.h; y++)
      for (let x = 0; x < lvl.w; x++) {
        const i = y * lvl.w + x;
        if (!raid.explored[i]) continue;
        const t = lvl.grid[i];
        const o = i * 4;
        let r = floorRgb[0], g = floorRgb[1], b = floorRgb[2];
        if (t === T.WALL) { r = wallRgb[0]; g = wallRgb[1]; b = wallRgb[2]; }
        else if (t === T.WATER) {
          const slagRgb = hexToRgb(pal?.slag);
          const lavaRgb = hexToRgb(pal?.lava);
          const voidRgb = hexToRgb(pal?.void);
          const liquid = raid.biome?.liquid;
          const use = liquid === 'slag' && slagRgb ? slagRgb
            : liquid === 'lava' && lavaRgb ? lavaRgb
              : liquid === 'void' && voidRgb ? voidRgb
                : waterRgb;
          r = use[0]; g = use[1]; b = use[2];
        }
        else if (t === T.VAULT_FLOOR) { r = 90; g = 70; b = 120; }
        else if (t === T.VAULT_DOOR) { r = 255; g = 211; b = 90; }
        else if (t === T.CRACK) { r = accentRgb[0]; g = accentRgb[1]; b = accentRgb[2]; }
        else if (t === T.PAD) { r = 90; g = 150; b = 110; }
        if (raid.miasma && raid.miasma[i]) { r = 120; g = 60; b = 180; }
        if (lvl.genMode === 'rooms' && t !== T.WALL && t !== T.WATER && t !== T.VAULT_DOOR && t !== T.CRACK) {
          const wing = wingIdAt(lvl, x, y);
          if (wing === 'outer') { r = Math.round(r * 0.45 + 168 * 0.55); g = Math.round(g * 0.45 + 142 * 0.55); b = Math.round(b * 0.45 + 108 * 0.55); }
          else if (wing === 'inner') { r = Math.round(r * 0.45 + 92 * 0.55); g = Math.round(g * 0.45 + 128 * 0.55); b = Math.round(b * 0.45 + 158 * 0.55); }
          else if (wing === 'sanctum') { r = Math.round(r * 0.45 + 132 * 0.55); g = Math.round(g * 0.45 + 96 * 0.55); b = Math.round(b * 0.45 + 158 * 0.55); }
        }
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
      }
    if (this.mapCanvas.width !== lvl.w || this.mapCanvas.height !== lvl.h) {
      this.mapCanvas.width = lvl.w;
      this.mapCanvas.height = lvl.h;
    }
    this.mapCanvas.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mapCanvas, 0, 0, lvl.w, lvl.h, 0, 0, lvl.w * scale, lvl.h * scale);
    const dot = (tx, ty, color, r = 2) => {
      ctx.fillStyle = color;
      ctx.fillRect(tx * scale - r, ty * scale - r, r * 2, r * 2);
    };
    if (raid.raidEvent && raid.raidEvent.phase === 'active' && raid.raidEvent.tx != null) {
      const ev = raid.raidEvent;
      const joinKey = playerJoinKey(raid.roster, raid.myId, raid.solo);
      const dim = raid.isRaidEventDimmedForLocal?.(joinKey);
      const col = ev.type === 'supply_drop' ? (dim ? 'rgba(255,211,90,0.35)' : '#ffd35a') : (dim ? 'rgba(127,208,255,0.35)' : '#7fd0ff');
      const tx = ev.tx;
      const ty = ev.ty;
      ctx.fillStyle = col;
      if (ev.type === 'supply_drop') {
        const s = 3 * zoom;
        ctx.beginPath();
        ctx.moveTo(tx * scale, ty * scale - s);
        ctx.lineTo(tx * scale + s, ty * scale);
        ctx.lineTo(tx * scale, ty * scale + s);
        ctx.lineTo(tx * scale - s, ty * scale);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(tx * scale, ty * scale, 3 * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const e of raid.extractPoints) {
      if (e.type === 'lift') continue;
      const col = e.type === 'waypoint' ? '#ffd35a' : e.type === 'hatch' ? '#7fd0ff' : '#8d899c';
      dot(e.tx, e.ty, col, 2 * zoom);
      if (e.active) { ctx.strokeStyle = col; ctx.strokeRect(e.tx * scale - 4, e.ty * scale - 4, 8, 8); }
    }
    for (const o of raid.remotePlayers()) if (!o.dead && !o.extracted && (o.team === p.team || raid.revealRivals)) dot(o.x / 16, o.y / 16, TEAM_COLORS[(o.team || 1) - 1], 2 * zoom);
    if (raid.boss && raid.bossVisible) dot(raid.boss.x / 16, raid.boss.y / 16, '#e03b3b', 3 * zoom);
    // Landmark names stay on the full map; wing names are omitted.
    if (zoom >= 2) {
      ctx.save();
      const shown = this.bigMap?.canvas?.clientWidth || size;
      const fontSize = zoom >= 2 ? Math.max(12, Math.min(22, Math.round(12 * size / Math.max(shown, 1)))) : 12;
      ctx.font = `${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const labels = [];
      for (const room of lvl.placedRooms || []) {
        if (!room.landmarkName) continue;
        labels.push({
          name: room.landmarkName,
          cx: (room.x + room.w / 2) * scale,
          cy: (room.y + room.h / 2) * scale,
        });
      }
      const placed = placeMapLabels(labels, {
        width: size,
        height: size,
        fontSize,
        measure: (name) => ctx.measureText(name).width,
      });
      for (const box of placed) {
        ctx.fillStyle = 'rgba(8,7,10,0.78)';
        ctx.fillRect(box.x, box.y, box.w, box.h);
        const tx = box.x + box.w / 2;
        const ty = box.y + box.h / 2;
        ctx.fillStyle = '#000';
        ctx.fillText(box.name, tx + 1, ty + 1);
        ctx.fillStyle = '#f0e6cc';
        ctx.fillText(box.name, tx, ty);
      }
      ctx.restore();
    }
    const px = p.x / 16;
    const py = p.y / 16;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(px * scale, py * scale);
    ctx.arc(px * scale, py * scale, 7 * zoom, p.aim - 0.5, p.aim + 0.5);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    dot(px, py, '#ffffff', 2 * zoom);
  }

  toggleBigMap() {
    if (this.bigMap) {
      this.bigMap.el.remove();
      this.bigMap = null;
      return;
    }
    const c = h('canvas', { width: 480, height: 480 });
    const legend = h('div.raid-big-map-legend', {},
      h('span', { style: { color: '#ffd35a' } }, '■ waypoint  '), h('span', { style: { color: '#7fd0ff' } }, '■ escape hatch  '), h('span', { style: { color: '#c87838' } }, '■ jammed door  '), h('span', { style: { color: '#ffd35a' } }, '■ vault door  '), h('span', { style: { color: '#ffd35a' } }, '◆ supply  '), h('span', { style: { color: '#7fd0ff' } }, '● merchant'));
    const el = h('div.raid-big-map', {}, c, legend);
    this.root.appendChild(el);
    this.bigMap = { el, ctx: c.getContext('2d'), canvas: c };
    this.lastMini = -1;
    this._lastMiniWall = 0;
  }

  prompt(text, progress = null) {
    if (!text) {
      this.promptEl.style.display = 'none';
      if (this.promptRow) this.promptRow.style.display = 'none';
      this.setRaidEventTouch({ visible: false });
      return;
    }
    if (this.promptRow) this.promptRow.style.display = '';
    this.promptEl.style.display = '';
    this.promptEl.innerHTML = text;
    this.scheduleRaidLayout();
    if (progress != null) this.promptEl.appendChild(h('div.progress', h('div.fill', { style: { width: `${Math.round(progress * 100)}%` } })));
  }

  message(text, cls = '') {
    const m = h('div.msg', { cls }, text);
    this.msgs.appendChild(m);
    setTimeout(() => m.remove(), 3200);
    while (this.msgs.children.length > 4) this.msgs.firstChild.remove();
  }

  log(text) {
    const m = h('div', text);
    this.logEl.appendChild(m);
    setTimeout(() => m.remove(), 5000);
    while (this.logEl.children.length > 6) this.logEl.firstChild.remove();
    this.scheduleRaidLayout();
  }
}

function bar(cls) {
  const fill = h('div.fill');
  const txt = h('span.txt');
  const el = h('div.bar', { cls }, fill, txt);
  return { el, set(p, label) { fill.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`; txt.textContent = label; } };
}

function tierCol(t) {
  return { common: '#e6e4dc', uncommon: '#5ad36a', rare: '#4aa3ff', epic: '#b76bff', legendary: '#ffb02e' }[t] || '#fff';
}

function wingIdAt(lvl, x, y) {
  for (const room of lvl.placedRooms || []) {
    if (x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h) {
      return room.wingId || null;
    }
  }
  const bands = lvl.wings?.bands;
  if (!bands) return null;
  for (const id of ['outer', 'inner', 'sanctum']) {
    const b = bands[id];
    if (b && x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1) return id;
  }
  return null;
}

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}
