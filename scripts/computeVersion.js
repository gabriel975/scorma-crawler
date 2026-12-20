/**
 * Build-time semver for the bottom-left version badge.
 *
 * Baseline MAJOR.MINOR.PATCH comes from package.json. After a commit that
 * actually changes the "version" field, every subsequent commit adds +1 to
 * PATCH automatically (no bot commits, no per-PR manual bumps).
 *
 * Falls back to package.json's version when git history is unavailable.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_VERSION = '0.0.0';
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/;

/**
 * @param {string} raw
 * @returns {{ major: number, minor: number, patch: number } | null}
 */
export function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(SEMVER_RE);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
  };
}

/**
 * @param {{ major: number, minor: number, patch: number }} parts
 * @returns {string}
 */
export function formatSemver(parts) {
  return `${parts.major}.${parts.minor}.${parts.patch}`;
}

/**
 * Apply commit-count offset to a baseline semver.
 * @param {string} baseline
 * @param {number} commitsSinceAnchor
 * @returns {string}
 */
export function bumpPatchByCommits(baseline, commitsSinceAnchor) {
  const parts = parseSemver(baseline);
  if (!parts) return baseline || DEFAULT_VERSION;
  const n = Number(commitsSinceAnchor);
  const extra = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  return formatSemver({ ...parts, patch: parts.patch + extra });
}

/**
 * Read the "version" field from a package.json object or JSON string.
 * @param {unknown} pkg
 * @returns {string | null}
 */
export function readPackageVersion(pkg) {
  let data = pkg;
  if (typeof pkg === 'string') {
    try {
      data = JSON.parse(pkg);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object') return null;
  const v = /** @type {{ version?: unknown }} */ (data).version;
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/**
 * Find the newest commit that actually changed package.json's "version" value.
 * Prefers inspecting diffs so reformats / other package.json edits do not reset
 * the counter; falls back to pickaxe search when a custom runner is supplied.
 *
 * @param {{
 *   gitLogHashes?: () => string[],
 *   readVersionAt?: (ref: string) => string | null,
 * }} [deps]
 * @returns {string | null} commit hash, or null if none found
 */
export function findVersionAnchorCommit(deps = {}) {
  const gitLogHashes =
    deps.gitLogHashes ||
    (() => {
      const out = execGit([
        'log',
        '-G',
        '"version"\\s*:\\s*"',
        '--format=%H',
        '--',
        'package.json',
      ]);
      return out
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
    });

  const readVersionAt =
    deps.readVersionAt ||
    ((ref) => {
      try {
        return readPackageVersion(execGit(['show', `${ref}:package.json`]));
      } catch {
        return null;
      }
    });

  let hashes;
  try {
    hashes = gitLogHashes();
  } catch {
    return null;
  }
  if (!Array.isArray(hashes) || !hashes.length) return null;

  for (const hash of hashes) {
    const curr = readVersionAt(hash);
    if (!curr) continue;
    let prev = null;
    try {
      prev = readVersionAt(`${hash}^`);
    } catch {
      prev = null;
    }
    // Root commit (no parent) or a real version-value change.
    if (prev === null || curr !== prev) return hash;
  }
  return null;
}

/**
 * Count commits after anchor up to HEAD (exclusive of anchor).
 * @param {string} anchorHash
 * @param {{ revListCount?: (anchor: string) => number }} [deps]
 * @returns {number}
 */
export function countCommitsSinceAnchor(anchorHash, deps = {}) {
  if (!anchorHash) return 0;
  const revListCount =
    deps.revListCount ||
    ((anchor) => {
      const out = execGit(['rev-list', '--count', `${anchor}..HEAD`]);
      return Number(out.trim()) || 0;
    });
  try {
    const n = revListCount(anchorHash);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/**
 * Compute the live display version from a baseline + git anchor/commit count.
 * Pure: no I/O. Used by unit tests and by resolveLiveGameVersion.
 *
 * @param {{
 *   baseline: string,
 *   anchorHash?: string | null,
 *   commitsSinceAnchor?: number,
 * }} input
 * @returns {{ version: string, baseline: string, anchorHash: string | null, commitsSinceAnchor: number }}
 */
export function computeLiveVersion(input) {
  const baseline = (input.baseline && String(input.baseline).trim()) || DEFAULT_VERSION;
  const anchorHash = input.anchorHash || null;
  const commitsSinceAnchor =
    anchorHash == null
      ? 0
      : Number.isFinite(input.commitsSinceAnchor)
        ? Math.max(0, Math.floor(/** @type {number} */ (input.commitsSinceAnchor)))
        : 0;
  // No usable git anchor → show baseline as-is (safe fallback).
  if (!anchorHash) {
    return {
      version: parseSemver(baseline) ? formatSemver(parseSemver(baseline)) : baseline,
      baseline,
      anchorHash: null,
      commitsSinceAnchor: 0,
    };
  }
  return {
    version: bumpPatchByCommits(baseline, commitsSinceAnchor),
    baseline,
    anchorHash,
    commitsSinceAnchor,
  };
}

/**
 * Resolve the version string injected into the Vite bundle.
 *
 * @param {{
 *   env?: NodeJS.ProcessEnv,
 *   packageJsonPath?: string,
 *   readPackageJson?: () => unknown,
 *   findAnchor?: () => string | null,
 *   countSince?: (anchor: string) => number,
 * }} [opts]
 * @returns {string}
 */
export function resolveLiveGameVersion(opts = {}) {
  const env = opts.env || process.env;
  if (env.VITE_GAME_VERSION) return String(env.VITE_GAME_VERSION);

  const readPackageJson =
    opts.readPackageJson ||
    (() => {
      const path =
        opts.packageJsonPath ||
        join(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
      return JSON.parse(readFileSync(path, 'utf8'));
    });

  let baseline = DEFAULT_VERSION;
  try {
    baseline = readPackageVersion(readPackageJson()) || DEFAULT_VERSION;
  } catch {
    baseline = DEFAULT_VERSION;
  }

  const findAnchor = opts.findAnchor || (() => findVersionAnchorCommit());
  const countSince = opts.countSince || ((anchor) => countCommitsSinceAnchor(anchor));

  let anchorHash = null;
  let commitsSinceAnchor = 0;
  try {
    anchorHash = findAnchor();
    if (anchorHash) commitsSinceAnchor = countSince(anchorHash);
  } catch {
    anchorHash = null;
    commitsSinceAnchor = 0;
  }

  return computeLiveVersion({ baseline, anchorHash, commitsSinceAnchor }).version;
}

function execGit(args) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
