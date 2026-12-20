/**
 * Economy pricing audit for the Item & Weapon Rework.
 *
 * Independently recomputes the full material-chain cost of every craftable,
 * then asserts:
 *   - ITEMS[id].value === Math.round(0.9 * chain)  (keys use locked credit values)
 *   - value never exceeds chain (crafting is not a money printer)
 *   - drop-only keys match OBTAINABILITY credit values
 *   - Special-tier drop-only items sit ~1.5× their Legendary peers
 *   - traderBuyPrice is 1.5× base value
 *
 * Run: node scripts/test-economy-prices.mjs
 *
 * If items.js / recipes.js have not landed the rework exports yet, this script
 * exits non-zero with a clear "waiting on items" message.
 */
import './stub-location.mjs';
import assert from 'node:assert/strict';

const itemsMod = await import('../src/data/items.js');
const recipesMod = await import('../src/data/recipes.js');

const {
  ITEMS, traderBuyPrice, materialChainCost, applyEconomyFromRecipes,
} = itemsMod;
const { RECIPES } = recipesMod;

const KEY_VALUES = {
  key_supply: 600,
  key_hatch: 2650,
  key_armory: 3500,
  key_arcane: 3500,
  key_boss: 6500,
  key_master: 14000,
};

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

function waitingOnRework() {
  const reasons = [];
  if (typeof materialChainCost !== 'function') reasons.push('items.js must export materialChainCost');
  if (typeof traderBuyPrice !== 'function') reasons.push('items.js must export traderBuyPrice');
  if (!ITEMS?.gun_scrap_smg && !ITEMS?.kit_basic) reasons.push('ITEMS catalog missing');
  if (!Array.isArray(RECIPES) || RECIPES.length < 20) reasons.push('RECIPES look like the pre-rework list');
  if (!ITEMS?.mat_alloy) reasons.push('rework materials (mat_alloy etc.) not present');
  if (!RECIPES.some((r) => r.out?.id === 'ammo_heavy' || r.out?.id === 'gun_scrap_smg')) {
    reasons.push('rework recipes (ammo_heavy / gun_scrap_smg) not present');
  }
  return reasons;
}

const pending = waitingOnRework();
if (pending.length) {
  console.error('\n=== Economy price test: waiting on rework data ===');
  for (const r of pending) console.error(`  - ${r}`);
  console.error('Coordinator items.js + recipes.js have not landed yet.\n');
  process.exit(1);
}

if (typeof applyEconomyFromRecipes === 'function') {
  try { applyEconomyFromRecipes(RECIPES); } catch (e) {
    console.warn('applyEconomyFromRecipes warning:', e.message || e);
  }
}

const recipeByOut = new Map();
for (const r of RECIPES) {
  if (!r?.out?.id) continue;
  if (!recipeByOut.has(r.out.id)) recipeByOut.set(r.out.id, r);
}

/**
 * Independent full material-chain cost.
 * Materials use listed credit value. Craftable ingredients recurse into
 * their own chain (not 0.9× sell value). Returns { batch, perUnit }.
 */
function independentChain(id, memo = new Map(), stack = new Set()) {
  if (memo.has(id)) return memo.get(id);
  const d = ITEMS[id];
  if (!d) throw new Error(`unknown item ${id}`);
  if (d.type === 'material') {
    const v = Number(d.value) || 0;
    const rec = { batch: v, perUnit: v };
    memo.set(id, rec);
    return rec;
  }
  const recipe = recipeByOut.get(id);
  if (!recipe) {
    const v = Number(d.value) || 0;
    const rec = { batch: v, perUnit: v };
    memo.set(id, rec);
    return rec;
  }
  if (stack.has(id)) throw new Error(`recipe cycle at ${id}`);
  stack.add(id);
  let total = 0;
  for (const [ingId, qty] of Object.entries(recipe.in || {})) {
    total += independentChain(ingId, memo, stack).perUnit * Number(qty);
  }
  stack.delete(id);
  const outQty = Math.max(1, Number(recipe.out.qty) || 1);
  const rec = { batch: total, perUnit: total / outQty };
  memo.set(id, rec);
  return rec;
}

function exportedChain(id) {
  const n = materialChainCost(id);
  if (typeof n !== 'number' || Number.isNaN(n)) {
    throw new Error(`materialChainCost(${id}) returned ${n}`);
  }
  return n;
}

function almostEqual(a, b, eps = 0.51) {
  return Math.abs(a - b) <= eps;
}

console.log('\n=== Economy prices ===\n');

check('materialChainCost matches independent recipe walk', () => {
  let checked = 0;
  for (const r of RECIPES) {
    const id = r.out.id;
    if (!ITEMS[id]) continue;
    const mine = independentChain(id);
    const theirs = exportedChain(id);
    const qty = Math.max(1, Number(r.out.qty) || 1);
    const matchesUnit = almostEqual(theirs, mine.perUnit);
    const matchesBatch = almostEqual(theirs, mine.batch);
    assert.ok(
      matchesUnit || matchesBatch,
      `${id}: materialChainCost ${theirs} vs independent unit ${mine.perUnit} / batch ${mine.batch} (qty ${qty})`,
    );
    checked++;
  }
  assert.ok(checked >= 40, `only walked ${checked} recipes`);
});

check('every non-key craftable value === round(0.9 * chain) and never > chain', () => {
  let checked = 0;
  const seen = new Set();
  for (const r of RECIPES) {
    const id = r.out.id;
    if (seen.has(id)) continue;
    seen.add(id);
    const d = ITEMS[id];
    assert.ok(d, `recipe ${r.id} missing output ${id}`);
    if (d.tier === 'special') {
      throw new Error(`Special ${id} must not be craftable`);
    }
    if (d.type === 'key') continue; // keys use locked credit values below
    if (d.type === 'material' || d.type === 'blueprint') continue; // fixed table / blueprint sell values
    const perUnit = independentChain(id).perUnit;
    assert.ok(perUnit > 0, `${id} chain cost should be > 0, got ${perUnit}`);
    const expected = Math.round(0.9 * perUnit);
    assert.equal(d.value, expected, `${id}: value ${d.value} !== round(0.9 * ${perUnit}) = ${expected}`);
    assert.ok(d.value <= perUnit + 1e-9, `${id}: value ${d.value} > chain ${perUnit}`);
    checked++;
  }
  assert.ok(checked >= 40, `only checked ${checked} craftables`);
});

check('locked key credit values', () => {
  for (const [id, value] of Object.entries(KEY_VALUES)) {
    assert.ok(ITEMS[id], `missing ${id}`);
    assert.equal(ITEMS[id].value, value, `${id} value`);
  }
});

check('Hatch Key is the only craftable key; its chain is 2 Alloy + 3 Circuit + 2 Crystal', () => {
  const hatchRecipes = RECIPES.filter((r) => r.out.id === 'key_hatch');
  assert.equal(hatchRecipes.length, 1, 'exactly one Hatch Key recipe');
  for (const id of ['key_supply', 'key_armory', 'key_arcane', 'key_boss', 'key_master']) {
    assert.ok(!RECIPES.some((r) => r.out.id === id), `${id} must be drop-only`);
  }
  const independent = independentChain('key_hatch');
  const exported = exportedChain('key_hatch');
  assert.ok(
    almostEqual(exported, independent.perUnit) || almostEqual(exported, independent.batch),
    `hatch chain export ${exported} vs independent ${independent.perUnit}`,
  );
  // Spec recipe: 2 Reinforced Alloy + 3 Circuit Core + 2 Mana Crystal = 2650
  assert.ok(almostEqual(independent.perUnit, 2650), `hatch chain should be 2650, got ${independent.perUnit}`);
  assert.equal(ITEMS.key_hatch.value, 2650);
});

check('no Special-tier crafting recipes', () => {
  for (const r of RECIPES) {
    const out = ITEMS[r.out.id];
    if (!out) continue;
    assert.notEqual(out.tier, 'special', `Special recipe ${r.id} → ${r.out.id}`);
  }
});

function legendaryPeers(special) {
  const all = Object.values(ITEMS).filter((d) => d.tier === 'legendary' && d.type === special.type);
  if (!all.length) return [];
  if (special.type === 'gun') {
    const sameAmmo = all.filter((d) => d.stats?.ammo === special.stats?.ammo);
    return sameAmmo.length ? sameAmmo : all;
  }
  if (special.type === 'kit') {
    return all.filter((d) => d.id !== 'kit_basic');
  }
  if (special.type === 'shield') {
    const core = all.filter((d) => /core|aegis/i.test(d.name) || String(d.id).includes('core') || String(d.id).includes('aegis'));
    return core.length ? core : all;
  }
  return all;
}

function peerValue(peers) {
  const vals = peers.map((p) => Number(p.value) || 0).filter((v) => v > 0);
  if (!vals.length) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

check('drop-only Specials ≈ 1.5× Legendary peer value', () => {
  const specials = Object.values(ITEMS).filter((d) => d.tier === 'special' && d.id !== 'kit_basic');
  assert.ok(specials.length >= 8, `expected Special roster, got ${specials.length}`);
  const samples = [];
  for (const s of specials) {
    const peers = legendaryPeers(s);
    const peer = peerValue(peers);
    assert.ok(peer > 0, `${s.id} has no Legendary peer of type ${s.type}`);
    const ratio = s.value / peer;
    samples.push(`${s.id}=${s.value} / ${peer.toFixed(0)} = ${ratio.toFixed(2)}`);
    assert.ok(
      ratio >= 1.35 && ratio <= 1.70,
      `${s.id}: Special ${s.value} vs Legendary peer ${peer.toFixed(1)} ratio ${ratio.toFixed(2)} (want ~1.5)`,
    );
  }
  console.log('    ' + samples.slice(0, 8).join(' · '));
});

check('traderBuyPrice is 1.5× base value', () => {
  let checked = 0;
  for (const d of Object.values(ITEMS)) {
    if (!d || !(d.value > 0) || d.fixed) continue;
    const buy1 = traderBuyPrice(d, 1);
    const expect1 = Math.max(1, Math.round(d.value * 1.5));
    assert.equal(buy1, expect1, `${d.id} buy ${buy1} vs ${expect1}`);
    const buy3 = traderBuyPrice(d, 3);
    const expect3 = Math.max(1, Math.round(d.value * 1.5 * 3));
    assert.equal(buy3, expect3, `${d.id} x3 buy ${buy3} vs ${expect3}`);
    checked++;
  }
  assert.ok(checked >= 50, `only checked ${checked} priced items`);
});

check('sample craftable economy snapshot', () => {
  const samples = [
    'c_bandage', 'ammo_light', 'ammo_heavy', 'gun_scrap_smg', 'kit_shadow_0', 'key_hatch',
  ];
  const lines = [];
  for (const id of samples) {
    const d = ITEMS[id];
    if (!d) continue;
    const chain = recipeByOut.has(id) ? independentChain(id).perUnit : d.value;
    lines.push(`${id}: value=${d.value} chain=${Number(chain).toFixed(2)} buy=${traderBuyPrice(d, 1)}`);
  }
  console.log('    ' + lines.join('\n    '));
  assert.ok(lines.length >= 4, 'expected sample items to exist');
});

console.log('\n=== Summary ===');
if (failures.length) {
  console.error(`\n${failures.length} failure(s):`);
  for (const f of failures) console.error(` - ${f.name}: ${f.error}`);
  process.exit(1);
}
console.log('All economy price checks passed.\n');
