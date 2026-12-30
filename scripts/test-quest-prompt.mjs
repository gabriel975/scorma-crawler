import './stub-location.mjs';
import assert from 'assert';
import { readRaidSources } from './readRaidSources.mjs';

// Static guard: questPrompt must not reference bare E (was a live crash near power switches).
const src = readRaidSources();
// Methods live in raid controller objects: `  questPrompt(near) { ... },`
const fn = src.match(/questPrompt\(near\)\s*\{[\s\S]*?\n  \},?/)?.[0];
assert.ok(fn, 'questPrompt method not found');
assert.ok(fn.includes('pressInteract('), 'questPrompt must use pressInteract() for tap prompts');
assert.ok(!/\$\{E\}/.test(fn), 'questPrompt must not use unbound ${E} templates');

// Simulate the old crash shape: template uses E without binding → ReferenceError.
function brokenPrompt() {
  return `Press <b>${E}</b> to engage the power switch`; // eslint-disable-line no-undef
}
assert.throws(() => brokenPrompt(), ReferenceError);

// Cover other quest interactable prompt strings still present
for (const needle of [
  'engage the power switch',
  'gather a heart seed',
  'plant a heart seed',
  'light seal',
]) {
  assert.ok(fn.includes(needle), `missing quest prompt for: ${needle}`);
}

console.log('test-quest-prompt ok');
