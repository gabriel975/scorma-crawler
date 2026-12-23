import './stub-location.mjs';
import assert from 'assert';
import { readRaidSources } from './readRaidSources.mjs';

// Static guard: questPrompt must define E locally (was a live crash near power switches).
const src = readRaidSources();
// Methods live in raid controller objects: `  questPrompt(near) { ... },`
const fn = src.match(/questPrompt\(near\)\s*\{[\s\S]*?\n  \},?/)?.[0];
assert.ok(fn, 'questPrompt method not found');
assert.ok(/const E\s*=/.test(fn), 'questPrompt must define const E = ...');

// Simulate the old crash shape: template uses E without binding → ReferenceError.
function brokenPrompt() {
  return `Press <b>${E}</b> to engage the power switch`; // eslint-disable-line no-undef
}
assert.throws(() => brokenPrompt(), ReferenceError);

// Fixed shape used by questPrompt
function fixedPrompt(interactKey = () => 'E') {
  const E = interactKey() || 'E';
  return `Press <b>${E}</b> to engage the power switch`;
}
assert.strictEqual(fixedPrompt(), 'Press <b>E</b> to engage the power switch');
assert.strictEqual(fixedPrompt(() => 'F'), 'Press <b>F</b> to engage the power switch');

// Cover other quest interactable prompt strings still present
for (const needle of [
  'engage the power switch',
  'gather a heart seed',
  'plant a heart seed',
  'to light seal',
]) {
  assert.ok(fn.includes(needle), `missing quest prompt for: ${needle}`);
}

console.log('test-quest-prompt ok');
