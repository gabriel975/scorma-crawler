// @ts-check
import { ITEMS, makeItem, recipeIsUnlocked, recipeRequiresBlueprint } from '../data/items.js';
import { depositToStash, canDepositToStash } from './stashCapacity.js';
import { getWorkbenchLevel } from './hideout.js';
import { maxBatchCraftQty } from '../data/hideout.js';

export function recipeWorkbenchLevel(recipe) {
  return recipe.workbenchMin || 0;
}

export function recipeCraftUnlocked(recipe, saveData) {
  if (!recipe) return false;
  const wb = getWorkbenchLevel(saveData);
  const need = recipeWorkbenchLevel(recipe);
  if (need > 0 && wb < need) return false;
  return recipeIsUnlocked(recipe, saveData?.unlockedBlueprints);
}

export function workbenchLockLabel(recipe) {
  const need = recipeWorkbenchLevel(recipe);
  if (need <= 0) return null;
  return `Requires Workbench level ${need}`;
}

function countInStash(stash, id) {
  let n = 0;
  for (const it of stash || []) {
    if (it?.id === id) n += it.qty || 1;
  }
  return n;
}

function cloneStash(stash) {
  return (stash || []).map((it) => (it ? { ...it } : null));
}

function takeFromStashCopy(stash, id, qty) {
  let left = qty;
  for (let i = stash.length - 1; i >= 0 && left > 0; i--) {
    const it = stash[i];
    if (!it || it.id !== id) continue;
    const take = Math.min(left, it.qty || 1);
    it.qty = (it.qty || 1) - take;
    left -= take;
    if (it.qty <= 0) stash.splice(i, 1);
  }
  return left <= 0;
}

/**
 * Max batch qty for a recipe given stash, workbench cap, and capacity.
 * @param {object} recipe
 * @param {object} saveData full save root
 * @param {number} maxSlots stash capacity
 */
export function maxCraftBatch(recipe, saveData, maxSlots) {
  if (!recipeCraftUnlocked(recipe, saveData)) return 0;
  const wbCap = maxBatchCraftQty(getWorkbenchLevel(saveData));
  let maxByMats = wbCap;
  for (const [id, per] of Object.entries(recipe.in)) {
    const have = countInStash(saveData.stash, id);
    maxByMats = Math.min(maxByMats, Math.floor(have / per));
  }
  if (maxByMats <= 0) return 0;
  let hi = maxByMats;
  let lo = 0;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (simulateBatchCraft(recipe, saveData, mid, maxSlots).ok) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Dry-run batch craft on a stash copy.
 * @returns {{ ok: boolean, reason?: string, stash?: object[] }}
 */
export function simulateBatchCraft(recipe, saveData, qty, maxSlots) {
  const q = Math.max(0, qty | 0);
  if (q <= 0) return { ok: false, reason: 'qty' };
  if (!recipeCraftUnlocked(recipe, saveData)) return { ok: false, reason: 'locked' };
  const wbCap = maxBatchCraftQty(getWorkbenchLevel(saveData));
  if (q > wbCap) return { ok: false, reason: 'workbench' };
  const stash = cloneStash(saveData.stash);
  for (const [id, per] of Object.entries(recipe.in)) {
    if (!takeFromStashCopy(stash, id, per * q)) return { ok: false, reason: 'materials' };
  }
  const outDef = ITEMS[recipe.out.id];
  if (!outDef) return { ok: false, reason: 'out' };
  const outQty = (recipe.out.qty || 1) * q;
  const outItem = makeItem(recipe.out.id, outQty);
  if (!canDepositToStash(stash, outItem, maxSlots)) return { ok: false, reason: 'stash_full' };
  depositToStash(stash, outItem, { force: false, maxSlots });
  return { ok: true, stash };
}

/**
 * Commit batch craft (mutates saveData.stash).
 */
export function executeBatchCraft(recipe, saveData, qty, maxSlots) {
  const sim = simulateBatchCraft(recipe, saveData, qty, maxSlots);
  if (!sim.ok) return sim;
  for (const [id, per] of Object.entries(recipe.in)) {
    let left = per * qty;
    saveData.stash = saveData.stash.filter((it) => {
      if (!it || left <= 0 || it.id !== id) return true;
      const take = Math.min(left, it.qty || 1);
      it.qty = (it.qty || 1) - take;
      left -= take;
      return it.qty > 0;
    });
  }
  const outItem = makeItem(recipe.out.id, (recipe.out.qty || 1) * qty);
  depositToStash(saveData.stash, outItem, { force: false, maxSlots });
  return { ok: true, item: outItem };
}

export { recipeRequiresBlueprint };