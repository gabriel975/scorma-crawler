/**
 * Phase 4 — Blueprint gating, material recipes, drops, sell values, save migration.
 * Run: node scripts/test-blueprints.mjs
 */
import './stub-location.mjs';
globalThis.localStorage = globalThis.localStorage || {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};
import assert from 'node:assert/strict';
import { ITEMS, makeItem, itemValue, recipeRequiresBlueprint, recipeIsUnlocked, blueprintIdForRecipe } from '../src/data/items.js';
import {
  RECIPES, BLUEPRINT_GATED_IDS, BLUEPRINT_TOTAL, countUnlockedBlueprints,
} from '../src/data/recipes.js';
import { ICONS } from '../src/gen/sprites.js';
import { CRAFT_CATS, craftCategoryForRecipe, traderSection, itemCategory } from '../src/data/categories.js';
import { rollContainer, rollBossDrop } from '../src/systems/loot.js';
import { migrateSave, SAVE_VERSION } from '../src/systems/save.js';
import { Rng } from '../src/systems/rng.js';

const failures = [];
function check(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push({ name, error: e.message || String(e) });
    console.error(`  ✗ ${name}: ${e.message || e}`);
  }
}

console.log('\n=== Phase 4 Blueprints ===\n');

check('301 recipes total', () => {
  assert.equal(RECIPES.length, 301, `got ${RECIPES.length}`);
});

check('115 Blueprint-gated recipes', () => {
  assert.equal(BLUEPRINT_TOTAL, 115, `BLUEPRINT_TOTAL=${BLUEPRINT_TOTAL}`);
  assert.equal(BLUEPRINT_GATED_IDS.length, 115);
});

check('186 unlocked by default (incl. 4 workbench hideout, not blueprint-gated)', () => {
  const unlocked = RECIPES.filter((r) => !recipeRequiresBlueprint(r));
  assert.equal(unlocked.length, 186, `got ${unlocked.length}`);
  const hideoutSupplies = ['r_field_dressing', 'r_restorative_tonic', 'r_emergency_kit', 'r_scouts_elixir'];
  for (const id of hideoutSupplies) {
    const r = RECIPES.find((x) => x.id === id);
    assert.ok(r && !recipeRequiresBlueprint(r), id);
    assert.ok(r.workbenchMin >= 2, id);
  }
});

check('Materials category: 17 recipes (15 unlocked, 2 Legendary gated)', () => {
  const mats = RECIPES.filter((r) => r.cat === 'Materials'
    || craftCategoryForRecipe(r, ITEMS[r.out.id]) === 'Materials');
  assert.equal(mats.length, 17, `materials=${mats.length}`);
  const gated = mats.filter((r) => recipeRequiresBlueprint(r));
  assert.equal(gated.length, 2);
  assert.ok(gated.some((r) => r.out.id === 'mat_titan'));
  assert.ok(gated.some((r) => r.out.id === 'mat_relic'));
  assert.ok(CRAFT_CATS.includes('Materials'));
});

check('no recipes for Common mats or Heart Seed', () => {
  for (const id of ['mat_scrap', 'mat_cloth', 'mat_bone', 'mat_fiber', 'mat_scrap_parts', 'mat_arcane_dust', 'quest_heart_seed']) {
    assert.ok(!RECIPES.some((r) => r.out.id === id), `${id} should not be craftable`);
  }
});

check('Hatch Key / Keys never Blueprint-gated', () => {
  const hatch = RECIPES.find((r) => r.out.id === 'key_hatch');
  assert.ok(hatch);
  assert.equal(recipeRequiresBlueprint(hatch), false);
  assert.ok(recipeIsUnlocked(hatch, []));
});

check('Epic gear gated; Epic materials NOT gated', () => {
  const epicGear = RECIPES.find((r) => ITEMS[r.out.id]?.tier === 'epic' && ITEMS[r.out.id]?.type !== 'material');
  assert.ok(epicGear);
  assert.equal(recipeRequiresBlueprint(epicGear), true);
  const epicMat = RECIPES.find((r) => r.out.id === 'mat_void');
  assert.ok(epicMat);
  assert.equal(recipeRequiresBlueprint(epicMat), false);
});

check('115 Blueprint items with icons + sell values', () => {
  const bps = Object.values(ITEMS).filter((d) => d.type === 'blueprint');
  assert.equal(bps.length, 115, `blueprints=${bps.length}`);
  for (const d of bps) {
    assert.ok(ICONS[d.icon], `missing icon ${d.icon} for ${d.id}`);
    assert.ok(d.dropOnly);
    assert.ok(d.recipeId);
    assert.ok(ITEMS[d.unlocks]);
    if (d.tier === 'epic') assert.equal(d.value, 6000, d.id);
    if (d.tier === 'legendary') assert.equal(d.value, 15000, d.id);
    assert.equal(traderSection(d), null, `${d.id} must not appear on trader`);
    assert.equal(itemCategory(d), 'blueprints');
  }
  // Base 50% sell rate → exact credits
  const epic = bps.find((d) => d.tier === 'epic');
  const leg = bps.find((d) => d.tier === 'legendary');
  assert.equal(Math.floor(itemValue(makeItem(epic.id)) * 0.5), 3000);
  assert.equal(Math.floor(itemValue(makeItem(leg.id)) * 0.5), 7500);
});

check('blueprint id maps 1:1 to gated recipes', () => {
  for (const rid of BLUEPRINT_GATED_IDS) {
    const bp = ITEMS[blueprintIdForRecipe(rid)];
    assert.ok(bp, `missing bp for ${rid}`);
    assert.equal(bp.recipeId, rid);
  }
});

check('raid containers/bosses can drop Blueprints', () => {
  const rng = new Rng(42);
  let epic = 0;
  let leg = 0;
  for (let i = 0; i < 400; i++) {
    for (const kind of ['main_big', 'weapon', 'breach', 'vault', 'supply', 'armory']) {
      const { items } = rollContainer(rng, { kind, biome: { id: 'tombs' }, quality: 2 });
      for (const it of items) {
        const d = ITEMS[it.id];
        if (d?.type !== 'blueprint') continue;
        if (d.tier === 'epic') epic++;
        if (d.tier === 'legendary') leg++;
      }
    }
    const boss = rollBossDrop(rng, { id: 'tombs' }, 0);
    for (const it of boss.items) {
      const d = ITEMS[it.id];
      if (d?.type !== 'blueprint') continue;
      if (d.tier === 'epic') epic++;
      if (d.tier === 'legendary') leg++;
    }
  }
  assert.ok(epic > 0, 'expected epic blueprint drops');
  assert.ok(leg > 0, 'expected legendary blueprint drops');
  console.log(`    (sampled drops: epic=${epic}, legendary=${leg})`);
});

check('legacy save migrates unlockedBlueprints to []', () => {
  const legacy = {
    version: 3,
    name: 'Legacy',
    credits: 12345,
    xp: 50,
    level: 4,
    stash: [{ uid: 'a', id: 'gun_scrap_smg', qty: 1 }],
    // no unlockedBlueprints field
  };
  const migrated = migrateSave({ ...legacy, stash: [...legacy.stash], loadout: {} });
  assert.deepEqual(migrated.unlockedBlueprints, []);
  assert.equal(countUnlockedBlueprints(migrated.unlockedBlueprints), 0);
  assert.equal(migrated.credits, 12345);
  assert.equal(migrated.stash[0].id, 'gun_scrap_smg');
  assert.equal(migrated.version, SAVE_VERSION);
});

check('recipeIsUnlocked respects learned set', () => {
  const gated = RECIPES.find((r) => recipeRequiresBlueprint(r));
  assert.ok(!recipeIsUnlocked(gated, []));
  assert.ok(recipeIsUnlocked(gated, [gated.id]));
});

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\ntest-blueprints: PASS\n');
