import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Resolve and create a writable directory for test/screenshot artifacts.
 * Precedence:
 *  1. SCORMA_ARTIFACTS_DIR (explicit override)
 *  2. /opt/cursor/artifacts (when writable)
 *  3. <os.tmpdir()>/scorma-crawler-artifacts (portable fallback)
 */
export function resolveArtifactsDir(subdir = '') {
  const candidates = [];
  if (process.env.SCORMA_ARTIFACTS_DIR) {
    candidates.push(process.env.SCORMA_ARTIFACTS_DIR);
  }
  candidates.push('/opt/cursor/artifacts');
  candidates.push(path.join(os.tmpdir(), 'scorma-crawler-artifacts'));

  for (const base of candidates) {
    const dir = subdir ? path.join(base, subdir) : base;
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch (_) {
      // Try next candidate when directory is not writable (e.g. /opt/cursor outside Cursor VM).
    }
  }
  throw new Error('Unable to resolve a writable test artifacts directory');
}
