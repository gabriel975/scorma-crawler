/**
 * Regression: overhead enemy/drone "DEF N" Phaser Texts were removed.
 * They reused Texts destroyed by scene.stop and crashed with:
 *   Uncaught TypeError: Cannot read properties of null (reading 'drawImage')
 *   at Phaser updateText → setText → drawBars
 *
 * HP bars + defense mechanics remain. This test locks removal and that
 * drawBars still paints bars without allocating DEF Texts.
 *
 * Run: node scripts/test-def-tags-pool.mjs
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isLiveGameObject } from '../src/systems/animJuice.js';
import { entityDefNumber } from '../src/ui/armorUi.js';
import { applyArmorDr } from '../src/systems/defense.js';

function makeGfx(scene) {
  const calls = { clear: 0, rects: [] };
  return {
    scene,
    destroyed: false,
    calls,
    clear() {
      if (!this.scene?.sys || this.destroyed) throw new TypeError('stale barsGfx');
      calls.clear += 1;
    },
    fillStyle() {},
    fillRect(x, y, w, h) { calls.rects.push({ x, y, w, h }); },
    lineStyle() {},
    beginPath() {},
    arc() {},
    strokePath() {},
    destroy() {
      this.scene = undefined;
      this.destroyed = true;
    },
  };
}

/** Mirror post-removal drawBars (HP bars only, no DEF Texts). */
function makeRaidHarness() {
  /** @type {any} */
  const scene = {
    barsGfx: null,
    enemies: new Map(),
    me: null,
    time_: 10,
    sys: {},
    textsCreated: 0,
    add: {
      text() {
        scene.textsCreated += 1;
        throw new Error('drawBars must not create DEF Texts');
      },
    },
    drawReloadRing() {},
    drawBars() {
      const g = this.barsGfx;
      if (!isLiveGameObject(g)) return;
      g.clear();
      for (const e of this.enemies.values()) {
        if (e.dead || !e.visible) continue;
        if (e.hp >= e.maxHp && this.time_ - e.lastHit > 3) continue;
        const size = (e.def && typeof e.def === 'object' ? e.def.size : 16) || 16;
        const w = Math.max(10, Math.min(24, size));
        const x = e.x - w / 2;
        const y = e.y - size / 2 - 4;
        g.fillStyle(0x000000, 0.7);
        g.fillRect(x - 1, y - 1, w + 2, 3);
        g.fillStyle(0xe03b3b, 1);
        g.fillRect(x, y, Math.max(0, w * (e.hp / e.maxHp)), 1);
        if (e.frozen > 0) {
          g.fillStyle(0xa8e8ff, 0.5);
          g.fillRect(x, y + 2, w, 1);
        }
      }
      const dr = this.me?.drone;
      if (dr && dr.hp > 0 && dr.maxHp > 0) {
        const w = 14;
        const x = dr.x - w / 2;
        const y = dr.y + 8;
        g.fillStyle(0x000000, 0.75);
        g.fillRect(x - 1, y - 1, w + 2, 3);
        g.fillStyle(0x6be0a0, 1);
        g.fillRect(x, y, Math.max(0, w * (dr.hp / dr.maxHp)), 1);
      }
      this.drawReloadRing(g);
    },
  };
  scene.barsGfx = makeGfx(scene);
  return scene;
}

let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed += 1;
  console.log('  ✓', msg);
}

console.log('source: DEF overhead labels removed');
{
  const src = readFileSync(new URL('../src/scenes/RaidScene.js', import.meta.url), 'utf8');
  ok(!src.includes('_defTags'), 'no _defTags pool');
  ok(!src.includes('overheadDefTag'), 'no overheadDefTag helper');
  ok(!src.includes('clearDefTags'), 'no clearDefTags helper');
  ok(!/setText\(`DEF /.test(src), 'no DEF setText in RaidScene');
  ok(src.includes('drawBars()'), 'drawBars still exists for HP bars');
  ok(src.includes('isLiveGameObject'), 'barsGfx guarded with isLiveGameObject');

  const atm = readFileSync(new URL('../src/scenes/raid/RaidAtmosphere.js', import.meta.url), 'utf8');
  ok(/while \(this\.pool\.length\)/.test(atm), 'atmosphere pool skips destroyed Images');
}

console.log('defense mechanics unchanged');
{
  ok(entityDefNumber({ defense: 40 }) === 40, 'enemy.defense still readable');
  ok(entityDefNumber({ def: 20 }) === 20, 'drone numeric def still readable');
  const reduced = applyArmorDr(100, 100, 0);
  ok(reduced < 100, 'DEF still reduces damage');
}

console.log('drawBars paints HP bars without DEF Texts');
{
  const raid = makeRaidHarness();
  raid.enemies.set('t1', {
    x: 100, y: 80, hp: 10, maxHp: 40, lastHit: 9.5, dead: false, visible: true,
    defense: 70, def: { size: 16 },
  });
  raid.enemies.set('boss', {
    x: 140, y: 80, hp: 50, maxHp: 200, lastHit: 10, dead: false, visible: true,
    defense: 120, def: { size: 44 },
  });
  raid.me = { drone: { x: 120, y: 90, hp: 30, maxHp: 40, def: 40 } };
  raid.drawBars();
  ok(raid.textsCreated === 0, 'no Text objects created');
  ok(raid.barsGfx.calls.clear === 1, 'barsGfx cleared once');
  ok(raid.barsGfx.calls.rects.length >= 4, 'enemy + drone HP bar rects drawn');
}

console.log('consecutive raid frames: stale barsGfx is skipped');
{
  const raid = makeRaidHarness();
  raid.enemies.set('t1', {
    x: 1, y: 1, hp: 1, maxHp: 2, lastHit: 10, dead: false, visible: true,
    defense: 5, def: { size: 16 },
  });
  raid.drawBars();
  raid.barsGfx.destroy();
  raid.drawBars();
  ok(true, 'second raid with destroyed barsGfx does not throw');
  raid.barsGfx = makeGfx(raid);
  raid.drawBars();
  ok(raid.barsGfx.calls.clear === 1, 'fresh barsGfx works after recreate');
  ok(raid.textsCreated === 0, 'still no DEF Texts across raids');
}

console.log(`test-def-tags-pool: PASS (${passed} checks)`);
