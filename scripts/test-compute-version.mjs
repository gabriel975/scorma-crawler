/**
 * Unit tests for build-time semver (scripts/computeVersion.js).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseSemver,
  formatSemver,
  bumpPatchByCommits,
  readPackageVersion,
  findVersionAnchorCommit,
  countCommitsSinceAnchor,
  computeLiveVersion,
  resolveLiveGameVersion,
} from './computeVersion.js';

// --- parse / format ---
assert.deepEqual(parseSemver('1.12.2'), { major: 1, minor: 12, patch: 2 });
assert.deepEqual(parseSemver(' 0.0.0 '), { major: 0, minor: 0, patch: 0 });
assert.equal(parseSemver('nope'), null);
assert.equal(parseSemver('1.2'), null);
assert.equal(formatSemver({ major: 1, minor: 12, patch: 2 }), '1.12.2');

// --- baseline + N commits → PATCH + N ---
assert.equal(bumpPatchByCommits('1.12.2', 0), '1.12.2');
assert.equal(bumpPatchByCommits('1.12.2', 3), '1.12.5');
assert.equal(bumpPatchByCommits('1.0.0', 10), '1.0.10');
assert.equal(bumpPatchByCommits('2.5.0', 1), '2.5.1');
assert.equal(bumpPatchByCommits('1.12.2', -1), '1.12.2', 'negative counts ignored');
assert.equal(bumpPatchByCommits('1.12.2', 1.9), '1.12.3', 'floors fractional counts');

// --- computeLiveVersion pure helper ---
assert.deepEqual(computeLiveVersion({ baseline: '1.12.2', anchorHash: 'abc', commitsSinceAnchor: 0 }), {
  version: '1.12.2',
  baseline: '1.12.2',
  anchorHash: 'abc',
  commitsSinceAnchor: 0,
});
assert.equal(
  computeLiveVersion({ baseline: '1.12.2', anchorHash: 'abc', commitsSinceAnchor: 4 }).version,
  '1.12.6',
);

// Fallback without git anchor: baseline as-is (no inflated patch).
assert.deepEqual(computeLiveVersion({ baseline: '1.12.2', anchorHash: null, commitsSinceAnchor: 99 }), {
  version: '1.12.2',
  baseline: '1.12.2',
  anchorHash: null,
  commitsSinceAnchor: 0,
});

// --- minor bump reset: new baseline 1.13.0 + 0 commits stays 1.13.0; later +N patches ---
assert.equal(
  computeLiveVersion({ baseline: '1.13.0', anchorHash: 'minor-bump', commitsSinceAnchor: 0 }).version,
  '1.13.0',
);
assert.equal(
  computeLiveVersion({ baseline: '1.13.0', anchorHash: 'minor-bump', commitsSinceAnchor: 2 }).version,
  '1.13.2',
);

// --- findVersionAnchorCommit: only real version-value edits ---
const versions = {
  'aaaa': '1.12.2',
  'aaaa^': '1.0.0',
  'bbbb': '1.0.0',
  'bbbb^': '1.0.0', // package.json touched but version unchanged
  'cccc': '1.0.0',
  'cccc^': null, // root
};
const anchor = findVersionAnchorCommit({
  gitLogHashes: () => ['aaaa', 'bbbb', 'cccc'],
  readVersionAt: (ref) => (ref in versions ? versions[ref] : null),
});
assert.equal(anchor, 'aaaa', 'newest real version edit wins');

const onlyNoise = findVersionAnchorCommit({
  gitLogHashes: () => ['bbbb'],
  readVersionAt: (ref) => (ref in versions ? versions[ref] : null),
});
assert.equal(onlyNoise, null, 'version-value-unchanged commits are skipped');

const rootOnly = findVersionAnchorCommit({
  gitLogHashes: () => ['cccc'],
  readVersionAt: (ref) => (ref in versions ? versions[ref] : null),
});
assert.equal(rootOnly, 'cccc', 'root introduction of version counts');

assert.equal(
  findVersionAnchorCommit({
    gitLogHashes: () => {
      throw new Error('no git');
    },
  }),
  null,
  'git failure → null anchor',
);

assert.equal(countCommitsSinceAnchor('aaaa', { revListCount: () => 5 }), 5);
assert.equal(countCommitsSinceAnchor('aaaa', { revListCount: () => 0 }), 0);
assert.equal(countCommitsSinceAnchor('', { revListCount: () => 9 }), 0);
assert.equal(
  countCommitsSinceAnchor('aaaa', {
    revListCount: () => {
      throw new Error('fail');
    },
  }),
  0,
);

// --- resolveLiveGameVersion wiring ---
assert.equal(
  resolveLiveGameVersion({
    env: { VITE_GAME_VERSION: '9.9.9' },
    readPackageJson: () => ({ version: '1.12.2' }),
    findAnchor: () => 'deadbeef',
    countSince: () => 3,
  }),
  '9.9.9',
  'env override wins',
);

assert.equal(
  resolveLiveGameVersion({
    env: {},
    readPackageJson: () => ({ version: '1.12.2' }),
    findAnchor: () => 'deadbeef',
    countSince: () => 3,
  }),
  '1.12.5',
  'baseline + commitsSinceAnchor',
);

assert.equal(
  resolveLiveGameVersion({
    env: {},
    readPackageJson: () => ({ version: '1.13.0' }),
    findAnchor: () => 'minor',
    countSince: () => 0,
  }),
  '1.13.0',
  'minor bump reset at anchor commit',
);

assert.equal(
  resolveLiveGameVersion({
    env: {},
    readPackageJson: () => ({ version: '1.12.2' }),
    findAnchor: () => null,
    countSince: () => 99,
  }),
  '1.12.2',
  'fallback without git uses package.json version',
);

assert.equal(
  resolveLiveGameVersion({
    env: {},
    readPackageJson: () => {
      throw new Error('missing');
    },
    findAnchor: () => null,
    countSince: () => 0,
  }),
  '0.0.0',
  'missing package.json falls back to 0.0.0',
);

assert.equal(readPackageVersion({ version: '1.2.3' }), '1.2.3');
assert.equal(readPackageVersion('{"version":"4.5.6"}'), '4.5.6');
assert.equal(readPackageVersion({}), null);

// --- static wiring checks ---
const viteSrc = fs.readFileSync('vite.config.js', 'utf8');
assert.ok(viteSrc.includes("from './scripts/computeVersion.js'"), 'vite imports computeVersion');
assert.ok(viteSrc.includes('resolveLiveGameVersion'), 'vite calls resolveLiveGameVersion');
assert.ok(viteSrc.includes('VITE_GAME_VERSION'), 'vite defines VITE_GAME_VERSION');

const deploySrc = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
assert.ok(/fetch-depth:\s*0/.test(deploySrc), 'deploy workflow must fetch full git history');

const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
assert.ok(parseSemver(pkg.version), 'package.json version is semver');
{
  const v = parseSemver(pkg.version);
  assert.ok(
    v.major >= 3 || v.minor >= 10,
    `baseline should reflect shipped feature milestones, got ${pkg.version}`,
  );
}

// Live resolve against this repo should at least parse (git may or may not see the
// uncommitted version bump yet — either baseline or baseline+N is fine).
const live = resolveLiveGameVersion({ env: {} });
assert.ok(parseSemver(live), `live version should be semver, got ${live}`);
console.log('test-compute-version: live resolve →', live);

console.log('test-compute-version: ok');
