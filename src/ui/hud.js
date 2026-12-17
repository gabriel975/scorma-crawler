import { h, clear, ui } from './dom.js';
import { ITEMS, itemName, gunStats } from '../data/items.js';
import { TEAM_COLORS } from './lobby.js';
import { formatTime } from './result.js';
import { T } from '../gen/cave.js';
import { bindLabel } from '../systems/keybinds.js';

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
    this.hpBar = bar('hp');
    this.shieldBar = bar('shield thin');
    this.stamBar = bar('stam thin');
    this.manaBar = bar('mana thin');
    root.appendChild(h('div.hud-bl', this.hpBar.el, this.shieldBar.el, this.stamBar.el, this.manaBar.el));

    // bottom-right weapon
    this.weaponBox = h('div.weapon-box');
    this.altBox = h('div.weapon-box.alt');
    this.weightEl = h('div.weight');
    this.meleeEl = h('div.weight');
    root.appendChild(h('div.hud-br', this.altBox, this.weaponBox, this.meleeEl, this.weightEl));

    // top-left minimap
    this.mini = h('canvas.minimap', { width: 150, height: 150 });
    this.miniCtx = this.mini.getContext('2d');
    this.mapCanvas = document.createElement('canvas');
    root.appendChild(h('div.hud-tl', this.mini));
    this.squad = h('div.squad');
    root.appendChild(this.squad);

    // top-right timer
    this.timerEl = h('div.timer', '0:00');
    this.hazardEl = h('div.hazard', '');
    this.objEl = h('div.small', { style: { color: '#ddd', textShadow: '1px 1px 0 #000' } }, '');
    root.appendChild(h('div.hud-tr', this.timerEl, this.hazardEl, this.objEl));

    // top center boss bar
    this.bossWrap = h('div.hud-top', { style: { display: 'none' } });
    this.bossName = h('div.bossname', '');
    this.bossFill = h('div.fill');
    this.bossWrap.append(this.bossName, h('div.bossbar', this.bossFill));
    root.appendChild(this.bossWrap);

    this.msgs = h('div.msgs');
    root.appendChild(this.msgs);
    this.logEl = h('div.log');
    root.appendChild(this.logEl);
    this.promptEl = h('div.prompt', { style: { display: 'none' } });
    root.appendChild(this.promptEl);
    this.hintEl = h('div.hint', `${bindLabel('up')}${bindLabel('left')}${bindLabel('down')}${bindLabel('right')} move · ${bindLabel('sprint')} sprint · ${bindLabel('dodge')} dodge · ${bindLabel('interact')} interact · hold ${bindLabel('quickUse')} wheel · ${bindLabel('inventory')} inventory · ${bindLabel('map')} map`);
    root.appendChild(this.hintEl);
    setTimeout(() => this.hintEl && (this.hintEl.style.display = 'none'), 12000);
    this.bigMap = null;
    this.lastMini = 0;
  }

  destroy() {
    this.root.remove();
  }

  update(p, raid) {
    const s = p.stats;
    this.hpBar.set(p.hp / s.hp, `HP ${Math.ceil(p.hp)}/${s.hp}`);
    this.shieldBar.set(p.shieldMax ? p.shield / p.shieldMax : 0, p.shieldMax ? `SHIELD ${Math.ceil(p.shield)}/${p.shieldMax}` : 'NO SHIELD');
    this.stamBar.set(p.stamina / s.stamina, '');
    this.manaBar.set(p.mana / s.mana, `MANA ${Math.floor(p.mana)}`);
    this.hurt.style.boxShadow = `inset 0 0 160px rgba(220,40,40,${Math.min(0.9, p.hurtFlash * 1.2 + (p.hp < s.hp * 0.3 ? 0.25 + Math.sin(raid.time_ * 6) * 0.1 : 0))})`;
    this.miasmaFx.style.background = p.inMiasma ? 'radial-gradient(ellipse at center, transparent 30%, rgba(120,60,180,0.55) 100%)' : 'none';

    if (raid.time_ - (this.lastSlow || 0) < 0.1) {
      if (raid.time_ - this.lastMini > 0.25) this.updateMaps(raid, p);
      return;
    }
    this.lastSlow = raid.time_;
    const w = p.weapon();
    clear(this.weaponBox);
    if (w) {
      const d = ITEMS[w.id];
      this.weaponBox.appendChild(h('div.wn', { style: { color: tierCol(d.tier) } }, itemName(w)));
      if (d.type === 'gun') {
        const gs = gunStats(w);
        const reserve = p.inv.ammoCount(gs.ammo);
        this.weaponBox.appendChild(h('div.ammo', p.reloading ? h('span', 'RELOADING') : `${w.mag ?? 0} `, h('span', `/ ${reserve}`)));
      } else if (d.type === 'magic') {
        const cd = p.cooldowns[w.uid] || 0;
        this.weaponBox.appendChild(h('div.ammo', cd > 0 ? h('span', `cooldown ${cd.toFixed(1)}s`) : p.casting ? h('span', 'CASTING') : h('span', `${d.element} · ${Math.round(ITEMS[w.id].stats.mana)} mana`)));
      }
    } else this.weaponBox.appendChild(h('div.wn.muted', 'No weapon'));
    const alt = p.otherWeapon();
    clear(this.altBox);
    this.altBox.style.display = alt ? '' : 'none';
    if (alt) this.altBox.appendChild(h('div.wn.small', { style: { color: tierCol(ITEMS[alt.id].tier) } }, itemName(alt), ITEMS[alt.id].type === 'gun' ? h('span.muted', ` ${alt.mag ?? 0}`) : ''));
    const weight = p.inv.totalWeight();
    const cap = p.inv.weightCap();
    this.weightEl.className = 'weight' + (weight > cap ? ' over' : '');
    this.weightEl.textContent = `${weight.toFixed(1)}/${cap} kg · ${p.inv.bag.length}/${p.inv.slots()} slots${weight > cap ? ' · OVERWEIGHT' : ''}`;
    this.meleeEl.textContent = p.inv.eq.melee ? `${bindLabel('melee')}: ${itemName(p.inv.eq.melee)}` : `${bindLabel('melee')}: no melee tool`;

    this.timerEl.textContent = formatTime(raid.time_);
    this.hazardEl.textContent = raid.hazardText || '';
    this.objEl.textContent = raid.objectiveText || '';

    if (raid.boss && raid.bossVisible) {
      this.bossWrap.style.display = '';
      this.bossName.textContent = raid.boss.def.name;
      this.bossFill.style.width = `${Math.max(0, (raid.boss.hp / raid.boss.maxHp) * 100)}%`;
    } else this.bossWrap.style.display = 'none';

    if (raid.time_ - this.lastMini > 0.25) this.updateMaps(raid, p);
    // squad list
    clear(this.squad);
    for (const o of raid.remotePlayers()) {
      const col = TEAM_COLORS[(o.team || 1) - 1];
      this.squad.appendChild(h('div.mate', { style: { borderLeft: `3px solid ${col}` } },
        h('span', o.name), h('span.muted', o.team === p.team ? '' : ' (rival)'), o.downed ? h('span.red', ' DOWNED') : o.dead ? h('span.muted', ' dead') : o.extracted ? h('span.green', ' extracted') : '',
        h('div.mbar', { style: { width: `${Math.max(0, o.hp / Math.max(1, o.hpMax || 100)) * 100}%` } }),
        h('div.msh', { style: { width: `${o.shieldMax ? (o.shield / o.shieldMax) * 100 : 0}%` } })));
    }
  }

  updateMaps(raid, p) {
    this.lastMini = raid.time_;
    this.drawMap(this.miniCtx, 150, raid, p, 1);
    if (this.bigMap) this.drawMap(this.bigMap.ctx, 480, raid, p, 2);
  }

  drawMap(ctx, size, raid, p, zoom) {
    const lvl = raid.level;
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
        else if (t === T.WATER) { r = waterRgb[0]; g = waterRgb[1]; b = waterRgb[2]; }
        else if (t === T.VAULT_FLOOR) { r = 90; g = 70; b = 120; }
        else if (t === T.VAULT_DOOR) { r = 255; g = 211; b = 90; }
        else if (t === T.CRACK) { r = accentRgb[0]; g = accentRgb[1]; b = accentRgb[2]; }
        else if (t === T.PAD) { r = 90; g = 150; b = 110; }
        if (raid.miasma && raid.miasma[i]) { r = 120; g = 60; b = 180; }
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
      }
    if (this.mapCanvas.width !== lvl.w) { this.mapCanvas.width = lvl.w; this.mapCanvas.height = lvl.h; }
    this.mapCanvas.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.mapCanvas, 0, 0, lvl.w, lvl.h, 0, 0, lvl.w * scale, lvl.h * scale);
    const dot = (tx, ty, color, r = 2) => {
      ctx.fillStyle = color;
      ctx.fillRect(tx * scale - r, ty * scale - r, r * 2, r * 2);
    };
    // Extraction markers
    for (const e of raid.extractPoints) {
      if (e.type === 'lift') continue;
      const col = e.type === 'waypoint' ? '#ffd35a' : e.type === 'hatch' ? '#7fd0ff' : '#8d899c';
      dot(e.tx, e.ty, col, 2 * zoom);
      if (e.active) { ctx.strokeStyle = col; ctx.strokeRect(e.tx * scale - 4, e.ty * scale - 4, 8, 8); }
    }
    for (const o of raid.remotePlayers()) if (!o.dead && !o.extracted && (o.team === p.team || raid.revealRivals)) dot(o.x / 16, o.y / 16, TEAM_COLORS[(o.team || 1) - 1], 2 * zoom);
    if (raid.boss && raid.bossVisible) dot(raid.boss.x / 16, raid.boss.y / 16, '#e03b3b', 3 * zoom);
    // facing wedge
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
    const c = h('canvas', { width: 480, height: 480, style: { position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', boxShadow: '0 0 0 3px #3a3546, 0 0 0 5px #000', imageRendering: 'pixelated' } });
    const legend = h('div', { style: { position: 'absolute', left: '50%', top: 'calc(50% + 250px)', transform: 'translateX(-50%)', background: 'rgba(11,10,14,0.9)', padding: '4px 10px', fontSize: '11px', whiteSpace: 'nowrap' } },
      h('span', { style: { color: '#ffd35a' } }, '■ waypoint  '), h('span', { style: { color: '#7fd0ff' } }, '■ escape hatch  '), h('span', { style: { color: '#c87838' } }, '■ jammed door  '), h('span', { style: { color: '#ffd35a' } }, '■ vault door'));
    const el = h('div', { style: { position: 'absolute', inset: 0 } }, c, legend);
    this.root.appendChild(el);
    this.bigMap = { el, ctx: c.getContext('2d') };
    this.lastMini = -1;
  }

  prompt(text, progress = null) {
    if (!text) {
      this.promptEl.style.display = 'none';
      return;
    }
    this.promptEl.style.display = '';
    this.promptEl.innerHTML = text;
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

function hexToRgb(hex) {
  if (!hex || typeof hex !== 'string') return null;
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
