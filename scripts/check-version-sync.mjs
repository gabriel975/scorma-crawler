/**
 * Fail CI when README.md Version badge drifts from package.json.
 * Run: node scripts/check-version-sync.mjs
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const m = readme.match(/\*\*Version:\*\*\s*`([^`]+)`/);
assert.ok(m, 'README.md missing **Version:** `x.y.z` badge');
assert.equal(
  m[1],
  pkg.version,
  `README version ${m[1]} does not match package.json ${pkg.version}`,
);
console.log(`version-sync: PASS (${pkg.version})`);
