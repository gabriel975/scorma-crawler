/**
 * Concatenate RaidScene.js + src/scenes/raid/* for static source guards
 * after the RaidScene controller split.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAID_DIR = path.join(ROOT, 'src/scenes/raid');

export function readRaidSources(root = ROOT) {
  const files = [
    path.join(root, 'src/scenes/RaidScene.js'),
    ...fs.readdirSync(path.join(root, 'src/scenes/raid'))
      .filter((f) => f.endsWith('.js'))
      .sort()
      .map((f) => path.join(root, 'src/scenes/raid', f)),
  ];
  return files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
}

export { ROOT, RAID_DIR };
